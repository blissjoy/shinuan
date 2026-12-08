/**
 * SHINUAN-RIVE-DATABIND-S21-2B（#170）階段 1：Android 實機擴充版 Data Binding probe 驅動程式（電腦端）。
 *
 * 前置：S21 已連線、解鎖、Awake；已安裝含 `res/raw/databind_probe_ext.riv` 與 `DatabindProbeExt.tsx` 的 debug APK；
 * Metro 已啟動並 `adb reverse tcp:8081 tcp:8081`；`experimental` backend（本腳本不切換 backend，也不使用 Emulator）。
 *
 * 用法（Repo 根目錄）：
 *   corepack pnpm spike:databind-ext:android run --serial <序號> --out <證據目錄>
 *   corepack pnpm spike:databind-ext:android selftest      # 不使用 adb，僅驗證純函式
 *
 * 流程：產生 17 張高對比 PNG 並 push → 冷啟動 `dbx-mode` → 等 LOAD_OK／VIEW_READY → 依序執行 7 項探針，
 * 每步以深層連結下指令、等 Logcat 寫入事件、`screencap` 後以色塊像素數判定畫面 → 掃描 Logcat。
 * 方塊顏色（assets/rive/databind-probe-ext-rml/scene.rml）：紅＝num&lt;0、綠＝num&gt;=6、藍＝num!=1、黃＝flag、紫＝fire 閃爍、青＝num==5（500 ms 過渡）、橘＝blend 位移。
 * 證據（PNG、logcat 全文、result.json）寫入 `--out`。
 */

import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import pngjs from 'pngjs';
import { DEVICE_BASE_DIR, SLOT_NAMES, slotUniqueName } from '../src/contract';
import { BUILD_DIR, PACKAGE, adb, adbPath, argValue, deviceInfo, ensureDir, pidOf, screencap, sendCommand, serial, sleep, writeJson } from './spike-c-lib';

const { PNG } = pngjs;

export const DBX_LOG_PREFIX = '[ShinuanDbxExt]';
export const PROBE_DEVICE_DIR = `${DEVICE_BASE_DIR}/probe-ext`;

type Rgb = readonly [number, number, number];
export const COLORS = {
  red: [0xe5, 0x39, 0x35],
  green: [0x43, 0xa0, 0x47],
  blue: [0x1e, 0x88, 0xe5],
  yellow: [0xfd, 0xd8, 0x35],
  purple: [0x8e, 0x24, 0xaa],
  cyan: [0x00, 0xac, 0xc1],
  orange: [0xff, 0x6f, 0x00],
} as const satisfies Record<string, Rgb>;
export type ColorName = keyof typeof COLORS;
const COLOR_NAMES = Object.keys(COLORS) as ColorName[];

/** 色塊視為「亮起」之最少像素數（40x40 方塊於 S21 約數萬像素；Blend 32x32 較小）與「熄滅」之最大像素數。 */
export const ON_MIN_PIXELS = 3000;
export const OFF_MAX_PIXELS = 300;

export interface DbxEvent {
  readonly event: string;
  readonly data: Record<string, unknown>;
}

export function parseDbxLogLine(line: string): DbxEvent | null {
  const k = line.indexOf(DBX_LOG_PREFIX);
  if (k < 0) return null;
  const rest = line.slice(k + DBX_LOG_PREFIX.length + 1);
  const sp = rest.indexOf(' ');
  const event = sp < 0 ? rest : rest.slice(0, sp);
  let data: Record<string, unknown> = {};
  if (sp >= 0) {
    const payload = rest.slice(sp + 1);
    try {
      const parsed: unknown = JSON.parse(payload);
      data = typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : { unparsed: payload };
    } catch {
      data = { unparsed: payload };
    }
  }
  return { event, data };
}

export function scanFatal(lines: readonly string[]): { unsupportedOperation: number; fatalException: number; androidRuntime: number; fatalSignal: number } {
  const count = (re: RegExp) => lines.filter((l) => re.test(l)).length;
  return {
    unsupportedOperation: count(/UnsupportedOperationException/),
    fatalException: count(/FATAL EXCEPTION/),
    androidRuntime: count(/E AndroidRuntime/),
    fatalSignal: count(/Fatal signal \d+/),
  };
}

export function scanNativeRive(lines: readonly string[]): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const re = /^\d\d-\d\d\s+[\d:.]+\s+\d+\s+\d+\s+([VDIWEF])\s+(Rive\S*)\s*:/;
  for (const line of lines) {
    const m = re.exec(line);
    if (!m) continue;
    if (m[1] === 'E' || m[1] === 'F') errors.push(line);
    else if (m[1] === 'W') warnings.push(line);
  }
  return { errors, warnings };
}

/** Logcat 換圖交叉核對（沿用 spike-c.ts 的格式）。 */
export function assetLogFromRaw(raw: readonly string[]): { registered: string[]; failed: string[]; registering: string[]; decodeFailures: number } {
  const registered: string[] = [];
  const failed: string[] = [];
  const registering: string[] = [];
  let decodeFailures = 0;
  for (const line of raw) {
    let m = /AssetLoader.*Image '([^']+)' registered/.exec(line);
    if (m) registered.push(m[1]!);
    m = /AssetLoader.*Failed to (?:load|update) asset '([^']+)'/.exec(line);
    if (m) failed.push(m[1]!);
    m = /AssetLoader.*Registering IMAGE asset '([^']+)'/.exec(line);
    if (m) registering.push(m[1]!);
    if (/Failed to decode image|decodeToRGBA returned null/.test(line)) decodeFailures++;
  }
  return { registered, failed, registering, decodeFailures };
}

type Img = { width: number; height: number; data: Uint8Array | Buffer };
export type BBox = readonly [number, number, number, number];

export function colorStats(png: Img, rgb: Rgb, tol = 14): { count: number; bbox: BBox | null } {
  let count = 0;
  let x0 = png.width;
  let y0 = png.height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const o = (y * png.width + x) * 4;
      if (Math.abs(png.data[o]! - rgb[0]) <= tol && Math.abs(png.data[o + 1]! - rgb[1]) <= tol && Math.abs(png.data[o + 2]! - rgb[2]) <= tol) {
        count++;
        if (x < x0) x0 = x;
        if (y < y0) y0 = y;
        if (x > x1) x1 = x;
        if (y > y1) y1 = y;
      }
    }
  }
  return { count, bbox: count > 0 ? [x0, y0, x1, y1] : null };
}

export function pixelAt(png: Img, x: number, y: number): [number, number, number] {
  const o = (y * png.width + x) * 4;
  return [png.data[o]!, png.data[o + 1]!, png.data[o + 2]!];
}

export interface Lit {
  readonly red: boolean;
  readonly green: boolean;
  readonly blue: boolean;
  readonly yellow: boolean;
  readonly purple: boolean;
  readonly cyan: boolean;
}

/** 依 scene.rml 的條件，由 num／flag 推得各色塊應有的亮起狀態（purple 為瞬時閃爍，預期恆為 false）。 */
export function expectedLit(num: number, flag: boolean): Lit {
  return { red: num < 0, green: num >= 6, blue: num !== 1, yellow: flag, purple: false, cyan: num === 5 };
}

export function judgeLit(counts: Record<ColorName, number>, want: Lit): { ok: boolean; mismatches: string[] } {
  const mismatches: string[] = [];
  for (const k of Object.keys(want) as Array<keyof Lit>) {
    const c = counts[k];
    if (want[k] ? c < ON_MIN_PIXELS : c > OFF_MAX_PIXELS) mismatches.push(`${k}：像素 ${c}（預期${want[k] ? '亮' : '熄'}）`);
  }
  return { ok: mismatches.length === 0, mismatches };
}

/** 兩點線性插值之最大偏差（以端點間距為單位）。 */
export function maxLinearDeviation(points: ReadonlyArray<{ v: number; x: number }>, v0: number, v1: number): number {
  const a = points.find((p) => p.v === v0);
  const b = points.find((p) => p.v === v1);
  if (!a || !b) return Number.POSITIVE_INFINITY;
  const span = b.x - a.x;
  if (span === 0) return Number.POSITIVE_INFINITY;
  return Math.max(...points.map((p) => Math.abs((a.x + ((p.v - v0) / (v1 - v0)) * span - p.x) / span)));
}

class Watcher {
  private proc: ReturnType<typeof spawn> | null = null;
  private buf = '';
  readonly raw: string[] = [];
  readonly events: DbxEvent[] = [];

  start(): void {
    adb(['logcat', '-c']);
    this.proc = spawn(adbPath(), ['-s', serial(), 'logcat', '-v', 'threadtime'], { stdio: ['ignore', 'pipe', 'ignore'] });
    this.proc.stdout?.setEncoding('utf8');
    this.proc.stdout?.on('data', (chunk: string) => {
      this.buf += chunk;
      let i: number;
      while ((i = this.buf.indexOf('\n')) >= 0) {
        const line = this.buf.slice(0, i).replace(/\r$/, '');
        this.buf = this.buf.slice(i + 1);
        this.raw.push(line);
        const ev = parseDbxLogLine(line);
        if (ev) this.events.push(ev);
      }
    });
  }

  async waitFor(pred: (e: DbxEvent) => boolean, timeoutMs: number, from = 0): Promise<DbxEvent> {
    const t0 = Date.now();
    for (;;) {
      for (let i = from; i < this.events.length; i++) if (pred(this.events[i]!)) return this.events[i]!;
      if (Date.now() - t0 > timeoutMs) throw new Error(`等待 Logcat 事件逾時（${timeoutMs} ms）`);
      await sleep(50);
    }
  }

  stop(): void {
    this.proc?.kill();
    this.proc = null;
  }
}

function readPngFile(p: string): Img {
  const png = PNG.sync.read(readFileSync(p));
  return { width: png.width, height: png.height, data: png.data };
}

/** 17 張高對比純色 PNG（64x64），推送至裝置 `probe-ext/<slot>.png`。 */
function pushSlotPngs(stageDir: string): Array<{ slot: string; rgb: Rgb }> {
  ensureDir(stageDir);
  const palette: Rgb[] = [
    [255, 0, 255], [0, 255, 0], [255, 0, 0], [0, 0, 255], [255, 255, 0], [0, 255, 255], [255, 128, 0], [128, 0, 255], [0, 0, 0],
    [255, 255, 255], [0, 128, 0], [128, 0, 0], [0, 0, 128], [128, 128, 0], [0, 128, 128], [255, 0, 128], [128, 255, 0],
  ];
  const used: Array<{ slot: string; rgb: Rgb }> = [];
  adb(['shell', `mkdir -p '${PROBE_DEVICE_DIR}'`]);
  for (const [i, slot] of SLOT_NAMES.entries()) {
    const rgb = palette[i]!;
    const png = new PNG({ width: 64, height: 64 });
    for (let p = 0; p < 64 * 64; p++) {
      png.data[p * 4] = rgb[0];
      png.data[p * 4 + 1] = rgb[1];
      png.data[p * 4 + 2] = rgb[2];
      png.data[p * 4 + 3] = 255;
    }
    const file = join(stageDir, `${slot}.png`);
    writeFileSync(file, PNG.sync.write(png));
    adb(['push', file, `${PROBE_DEVICE_DIR}/`], { timeoutMs: 60_000 });
    used.push({ slot, rgb });
  }
  return used;
}

type StepRecord = Record<string, unknown>;

async function run(): Promise<number> {
  const out = argValue('out') ?? join(BUILD_DIR, '..', 'databind-probe-ext', 'evidence');
  ensureDir(out);
  const state = adb(['get-state']).trim();
  const power = adb(['shell', 'dumpsys power | grep -m1 mWakefulness']).trim();
  const info = deviceInfo();
  console.log(`裝置狀態：${state}｜${power}｜${info.model ?? '?'}`);
  if (state !== 'device' || !/mWakefulness=Awake/.test(power)) {
    console.error('✗ 裝置未就緒（須 get-state=device 且 mWakefulness=Awake）');
    return 2;
  }
  if (!/SM-G998|G9980|S21/i.test(`${info.model} ${adb(['shell', 'getprop ro.product.name']).trim()}`)) {
    console.error(`✗ 裝置型號 ${info.model} 非 Samsung S21（SM-G998x）；不得以其他裝置混充`);
    return 2;
  }

  const slotColors = pushSlotPngs(join(BUILD_DIR, '..', 'databind-probe-ext', 'slots'));
  adb(['shell', `am force-stop ${PACKAGE}`]);
  await sleep(1000);

  const w = new Watcher();
  w.start();
  await sleep(500);
  const result: Record<string, unknown> = { device: info, powerState: power, startedAt: new Date().toISOString(), slotColors };
  const failures: string[] = [];
  const items: Record<string, StepRecord[]> = {};
  const add = (item: string, rec: StepRecord) => (items[item] ??= []).push(rec);
  let curNum = 0;
  let curFlag = false;
  let shotNo = 0;

  const shot = async (label: string, settleMs: number) => {
    if (settleMs > 0) await sleep(settleMs);
    const file = join(out, `s${String(shotNo++).padStart(2, '0')}_${label}.png`);
    screencap(file);
    const png = readPngFile(file);
    const counts = {} as Record<ColorName, number>;
    const bboxes = {} as Record<ColorName, BBox | null>;
    for (const c of COLOR_NAMES) {
      const s = colorStats(png, COLORS[c]);
      counts[c] = s.count;
      bboxes[c] = s.bbox;
    }
    return { file, png, counts, bboxes };
  };
  const cmd = async (params: Record<string, string | number>, evName: string, tag: string) => {
    const from = w.events.length;
    sendCommand({ ...params, tag });
    return w.waitFor((e) => e.event === evName && e.data.tag === tag, 15_000, from);
  };

  try {
    const mark0 = w.events.length;
    adb(['shell', `am start -a android.intent.action.VIEW -d 'shinuanspike://c?cmd=dbx-mode' ${PACKAGE}`]);
    const loadOk = await w.waitFor((e) => e.event === 'LOAD_OK' || e.event === 'LOAD_ERROR', 60_000, mark0);
    result.load = loadOk;
    if (loadOk.event !== 'LOAD_OK') throw new Error(`載入失敗：${JSON.stringify(loadOk.data)}`);
    if (loadOk.data.backend !== 'experimental') failures.push(`backend=${String(loadOk.data.backend)}（須為 experimental）`);
    const view = await w.waitFor((e) => e.event === 'VIEW_READY' || e.event === 'VIEW_READY_ERROR', 20_000, mark0).catch(() => null);
    result.viewReady = view;
    if (!view || view.event !== 'VIEW_READY' || view.data.ok !== true) failures.push(`VIEW_READY 失敗：${JSON.stringify(view)}`);
    await sleep(5000); // Rive 免費方案之 RIVE 啟動標誌播畢
    const pid0 = pidOf();
    result.pidBefore = pid0;

    /** 寫入 num 並判定四個 num 驅動色塊（紅／綠／藍／青）與 flag 黃塊（多 Layer 共讀同一 num）。 */
    const numStep = async (item: string, v: number, label: string, settleMs = 900) => {
      const tag = `${label}`;
      const ev = await cmd({ cmd: 'dbx-set', prop: 'num', v }, 'DBX_SET', tag);
      curNum = v;
      const s = await shot(label, settleMs);
      const verdict = judgeLit(s.counts, expectedLit(curNum, curFlag));
      const ok = ev.data.ok === true && verdict.ok;
      if (!ok) failures.push(`[${item}] ${label} num=${v}：DBX_SET=${JSON.stringify(ev.data)} ${verdict.mismatches.join('；')}`);
      add(item, { label, prop: 'num', written: v, readBack: ev.data.readBack, counts: s.counts, expected: expectedLit(curNum, curFlag), ok, screenshot: s.file });
      return s;
    };

    // 基準（num=0, flag=false）
    const base = await shot('base', 0);
    const baseVerdict = judgeLit(base.counts, expectedLit(0, false));
    add('baseline', { counts: base.counts, ok: baseVerdict.ok, mismatches: baseVerdict.mismatches, screenshot: base.file });
    if (!baseVerdict.ok) failures.push(`基準畫面不符：${baseVerdict.mismatches.join('；')}`);

    // 項目 1：Boolean VM 屬性條件（flag：寫入、讀回、畫面黃塊；兩輪）
    for (const [i, v] of [true, false, true, false].entries()) {
      const tag = `flag${i}`;
      const ev = await cmd({ cmd: 'dbx-flag', v: v ? 1 : 0 }, 'DBX_FLAG', tag);
      curFlag = v;
      const s = await shot(tag, 800);
      const verdict = judgeLit(s.counts, expectedLit(curNum, curFlag));
      const ok = ev.data.ok === true && ev.data.readBack === v && verdict.ok;
      if (!ok) failures.push(`[1-boolean] ${tag} flag=${v}：${JSON.stringify(ev.data)} ${verdict.mismatches.join('；')}`);
      add('1-boolean', { label: tag, written: v, readBack: ev.data.readBack, yellowPixels: s.counts.yellow, ok, screenshot: s.file });
    }

    // 項目 2：Trigger VM 屬性條件（fire 觸發紫色閃爍；每輪最多重試 3 次擷取閃爍畫面；另測 AND 條件之負向）
    for (const round of [0, 1]) {
      let seen = false;
      const attempts: StepRecord[] = [];
      for (let a = 0; a < 3 && !seen; a++) {
        const tag = `fire${round}_${a}`;
        await sleep(1500); // 等上一次閃爍結束回到 rest
        const ev = await cmd({ cmd: 'dbx-fire' }, 'DBX_FIRE', tag);
        const s = await shot(tag, 0);
        const purple = s.counts.purple;
        attempts.push({ tag, fireOk: ev.data.ok, purplePixels: purple, screenshot: s.file });
        if (ev.data.ok !== true) break;
        seen = purple >= ON_MIN_PIXELS;
      }
      add('2-trigger', { round, seen, attempts });
      if (!seen) failures.push(`[2-trigger] 第 ${round} 輪 3 次嘗試皆未擷取到紫色閃爍：${JSON.stringify(attempts)}`);
    }
    await sleep(1500);
    const restShot = await shot('fire_rest', 0);
    const restOk = restShot.counts.purple <= OFF_MAX_PIXELS;
    add('2-trigger', { label: 'rest-after-flash', purplePixels: restShot.counts.purple, ok: restOk, screenshot: restShot.file });
    if (!restOk) failures.push(`[2-trigger] 閃爍後未回到 rest：紫 ${restShot.counts.purple}`);
    // 負向：flag=true 或 num=2 時，fire 不得引發閃爍（3 條件同轉換為 AND）
    await cmd({ cmd: 'dbx-flag', v: 1 }, 'DBX_FLAG', 'negf_on');
    curFlag = true;
    await cmd({ cmd: 'dbx-fire' }, 'DBX_FIRE', 'neg_flag_fire');
    const negFlag = await shot('neg_flag_fire', 0);
    await cmd({ cmd: 'dbx-flag', v: 0 }, 'DBX_FLAG', 'negf_off');
    curFlag = false;
    await sleep(1500);
    await cmd({ cmd: 'dbx-set', prop: 'num', v: 2 }, 'DBX_SET', 'negn_on');
    curNum = 2;
    await cmd({ cmd: 'dbx-fire' }, 'DBX_FIRE', 'neg_num_fire');
    const negNum = await shot('neg_num2_fire', 0);
    await cmd({ cmd: 'dbx-set', prop: 'num', v: 0 }, 'DBX_SET', 'negn_off');
    curNum = 0;
    const negOk = negFlag.counts.purple <= OFF_MAX_PIXELS && negNum.counts.purple <= OFF_MAX_PIXELS;
    add('2-trigger', { label: 'negative-and-conditions', flagTruePurple: negFlag.counts.purple, num2Purple: negNum.counts.purple, ok: negOk, screenshots: [negFlag.file, negNum.file] });
    if (!negOk) failures.push(`[2-trigger] AND 條件負向失敗：flag=true 紫 ${negFlag.counts.purple}；num=2 紫 ${negNum.counts.purple}`);
    await sleep(1500);

    // 項目 3：BlendState1DViewModel（blend 多點寫入；橘塊 x 與 blend 線性對應）
    const blendPts: Array<{ v: number; x: number }> = [];
    for (const [i, v] of [-1, -0.5, 0, 0.5, 1, 0.25, -1, 0].entries()) {
      const tag = `blend${i}`;
      const ev = await cmd({ cmd: 'dbx-set', prop: 'blend', v }, 'DBX_SET', tag);
      const s = await shot(tag, 700);
      const bb = s.bboxes.orange;
      const cx = bb ? (bb[0] + bb[2]) / 2 : null;
      const ok = ev.data.ok === true && cx !== null && s.counts.orange > 500;
      if (cx !== null) blendPts.push({ v, x: cx });
      if (!ok) failures.push(`[3-blend] ${tag} blend=${v}：${JSON.stringify(ev.data)} 橘像素 ${s.counts.orange}`);
      add('3-blend', { label: tag, written: v, readBack: ev.data.readBack, orangePixels: s.counts.orange, orangeCenterX: cx, ok, screenshot: s.file });
    }
    const dev = maxLinearDeviation(blendPts.filter((p) => p.v !== 0 || true), -1, 1);
    const span = (blendPts.find((p) => p.v === 1)?.x ?? 0) - (blendPts.find((p) => p.v === -1)?.x ?? 0);
    const mono = [-1, -0.5, 0, 0.5, 1].map((v) => blendPts.find((p) => p.v === v)?.x ?? Number.NaN);
    const monotonic = mono.every((x, i) => i === 0 || x > mono[i - 1]!);
    // 判準對齊 Web 版 databind-probe-ext.spec.ts：錨點（-1／0／1）須落在設計位置，中間值須嚴格落於相鄰錨點之間（Rive 1D 混合非線性，不要求線性）；全序列單調。
    const xAt = (v: number) => blendPts.find((p) => p.v === v)?.x ?? Number.NaN;
    const tol = Math.abs(span) * 0.03;
    const anchorsOk = Math.abs(xAt(0) - (xAt(-1) + xAt(1)) / 2) <= tol;
    const midOk = xAt(-0.5) > xAt(-1) + tol && xAt(-0.5) < xAt(0) - tol && xAt(0.5) > xAt(0) + tol && xAt(0.5) < xAt(1) - tol && xAt(0.25) > xAt(0) + tol && xAt(0.25) < xAt(0.5);
    const repeatOk = blendPts.filter((p) => p.v === -1).every((p) => Math.abs(p.x - xAt(-1)) <= 2) && blendPts.filter((p) => p.v === 0).every((p) => Math.abs(p.x - xAt(0)) <= 2);
    const blendOk = monotonic && anchorsOk && midOk && repeatOk && span > 200;
    add('3-blend', { summary: true, maxLinearDeviationObserved: dev, spanPx: span, monotonic, anchorsOk, midOk, repeatOk, note: '中間值非線性（-0.5 對應約 x=96／0.5 約 x=160，與 Web 版同為「介於相鄰錨點之間」之判準），已如實記錄', ok: blendOk });
    if (!blendOk) failures.push(`[3-blend] 混合位移不符：單調 ${monotonic}、錨點 ${anchorsOk}、中間值 ${midOk}、重複一致 ${repeatOk}、跨距 ${span}px`);

    // 項目 4＋6＋5：比較運算子邊界值（亦同時驗證 5 個 Layer 共讀同一 num 的同步結果）
    const cmpSeq = [0, -1, -0.01, 0, 0.99, 1, 1.01, 5.99, 6, 6.01, 5.99, 0];
    for (const [i, v] of cmpSeq.entries()) await numStep('4-comparators', v, `cmp${String(i).padStart(2, '0')}_n${v}`);

    // 項目 6：多 Layer 共讀 num（兩個以上 Layer 同時依同一 num 變化；擷取多 Layer 同時亮起之畫面）
    for (const v of [-1, 6, 5, 0]) {
      const s = await numStep('6-multilayer', v, `multi_n${v}`, 1200);
      const lit = (Object.keys(expectedLit(v, false)) as Array<keyof Lit>).filter((k) => expectedLit(v, false)[k]);
      add('6-multilayer', { num: v, simultaneouslyLit: lit, screenshot: s.file });
    }

    // 項目 5：非零 duration 過渡（Dur Layer：num==5，500 ms）。起始（灰）→ 過渡中（立即擷取）→ 完成（青）；至多 3 輪取得過渡中畫面
    let transitionSeen = false;
    for (let a = 0; a < 3; a++) {
      await cmd({ cmd: 'dbx-set', prop: 'num', v: 0 }, 'DBX_SET', `dur_reset${a}`);
      curNum = 0;
      const start = await shot(`dur${a}_start`, 1500);
      const ev = await cmd({ cmd: 'dbx-set', prop: 'num', v: 5 }, 'DBX_SET', `dur_go${a}`);
      curNum = 5;
      const mid = await shot(`dur${a}_mid`, 0);
      const end = await shot(`dur${a}_end`, 1500);
      const bb = end.bboxes.cyan;
      let midRgb: [number, number, number] | null = null;
      let startRgb: [number, number, number] | null = null;
      let endRgb: [number, number, number] | null = null;
      if (bb) {
        const cx = Math.round((bb[0] + bb[2]) / 2);
        const cy = Math.round((bb[1] + bb[3]) / 2);
        startRgb = pixelAt(start.png, cx, cy);
        midRgb = pixelAt(mid.png, cx, cy);
        endRgb = pixelAt(end.png, cx, cy);
      }
      // 過渡中：中心像素之 R 通道介於灰（189）與青（0）之間，且既非起始灰也非完成青
      const midIsBetween = midRgb !== null && midRgb[0] > 15 && midRgb[0] < 175;
      const startGray = start.counts.cyan <= OFF_MAX_PIXELS;
      const endCyan = end.counts.cyan >= ON_MIN_PIXELS;
      const stateOk = ev.data.ok === true && startGray && endCyan;
      // 該次 ok 須同時取得過渡中畫面（證明使用非零 duration）
      const ok = stateOk && midIsBetween;
      add('5-duration', { attempt: a, startCyanPixels: start.counts.cyan, midCyanPixels: mid.counts.cyan, endCyanPixels: end.counts.cyan, startRgb, midRgb, endRgb, midIsBetween, stateOk, ok, screenshots: [start.file, mid.file, end.file] });
      if (!stateOk) failures.push(`[5-duration] 第 ${a} 輪：起始灰=${startGray} 完成青=${endCyan}（青像素 ${start.counts.cyan} → ${end.counts.cyan}）`);
      if (ok) {
        transitionSeen = true;
        break;
      }
    }
    add('5-duration', { summary: true, transitionFrameCaptured: transitionSeen, ok: transitionSeen, note: transitionSeen ? '已擷取過渡中畫面（中心像素 R 介於灰與青之間）' : '未擷取到過渡中畫面（3 輪皆失敗），無法證明非零 duration，判失敗' });
    if (!transitionSeen) failures.push('[5-duration] 3 輪皆未取得過渡中畫面（或起訖狀態不符），非零 duration 無證據，判 FAIL');
    await cmd({ cmd: 'dbx-set', prop: 'num', v: 0 }, 'DBX_SET', 'final_reset');
    curNum = 0;

    // 項目 7：17 槽 assetId／uniqueName 注入（Logcat 於收尾統一核對；此處只留最終整體畫面與讀回）
    const finalShot = await shot('final', 800);
    add('7-assets', { label: 'final-screen', counts: finalShot.counts, screenshot: finalShot.file });
    const readTag = 'final_read';
    const rd = await cmd({ cmd: 'dbx-read' }, 'DBX_READ', readTag);
    add('baseline', { label: 'final-read', data: rd.data });

    const pid1 = pidOf();
    result.pidAfter = pid1;
    if (pid0 === null || pid1 !== pid0) failures.push(`PID 前後不同（${pid0} → ${pid1}），疑似崩潰重啟`);
  } catch (e) {
    failures.push(`例外：${e instanceof Error ? e.message : String(e)}`);
  } finally {
    await sleep(500);
    w.stop();
  }

  writeFileSync(join(out, 'logcat-full.txt'), w.raw.join('\n') + '\n');
  writeFileSync(join(out, 'logcat-dbx-events.jsonl'), w.events.map((e) => JSON.stringify(e)).join('\n') + '\n');
  const fatal = scanFatal(w.raw);
  const nativeRive = scanNativeRive(w.raw);
  const assets = assetLogFromRaw(w.raw);
  const expectedKeys = SLOT_NAMES.map((s) => slotUniqueName(s));
  const notRegistered = expectedKeys.filter((k) => !assets.registered.includes(k));
  const unexpectedRegistered = [...new Set(assets.registered)].filter((k) => !expectedKeys.includes(k));
  const formatRecognized = assets.registered.length >= 17 && assets.registering.length >= 17;
  const uniqueRegistered = new Set(assets.registered);
  const exactly17Unique = assets.registered.length === 17 && uniqueRegistered.size === 17;
  const assetsOk = formatRecognized && exactly17Unique && notRegistered.length === 0 && unexpectedRegistered.length === 0 && assets.failed.length === 0 && assets.decodeFailures === 0;
  add('7-assets', {
    summary: true,
    expectedKeys,
    registeredCount: assets.registered.length,
    registeringCount: assets.registering.length,
    notRegistered,
    unexpectedRegistered,
    failedLoad: assets.failed,
    decodeFailures: assets.decodeFailures,
    formatRecognized,
    ok: assetsOk,
    visualEvidence: 'N/A：databind_probe_ext.riv 的 17 個 Image 於 scene.rml 設為 opacity=0、scale=0.02，畫面不可見，無法以截圖呈現換圖；僅有 Logcat registered 證據',
  });
  if (!assetsOk) failures.push(`[7-assets] registered=${assets.registered.length} registering=${assets.registering.length} 未註冊=${JSON.stringify(notRegistered)} 多餘=${JSON.stringify(unexpectedRegistered)} 恰17且唯一=${exactly17Unique} 載入失敗=${JSON.stringify(assets.failed)} 解碼失敗=${assets.decodeFailures}`);
  result.fatalScan = fatal;
  result.nativeRive = { errorCount: nativeRive.errors.length, warningCount: nativeRive.warnings.length, errors: nativeRive.errors, warnings: nativeRive.warnings };
  if (nativeRive.errors.length > 0) failures.push(`原生 Rive 錯誤 ${nativeRive.errors.length} 筆（tag Rive、等級 E／F）`);
  if (fatal.unsupportedOperation + fatal.fatalException + fatal.androidRuntime + fatal.fatalSignal > 0) failures.push(`Logcat 致命訊號：${JSON.stringify(fatal)}`);
  const riveErrorEvents = w.events.filter((e) => e.event === 'RIVE_ERROR' || e.event === 'LOAD_ERROR');
  result.riveErrorEvents = riveErrorEvents;
  if (riveErrorEvents.length > 0) failures.push('出現 RIVE_ERROR／LOAD_ERROR 事件');
  result.items = items;
  result.failures = failures;
  result.verdict = failures.length === 0 ? 'PASS（開發自測，不等於獨立 QA 驗收）' : 'FAIL';
  result.finishedAt = new Date().toISOString();
  writeJson(join(out, 'result.json'), result);
  console.log(JSON.stringify({ verdict: result.verdict, failures, fatal }, null, 2));
  return failures.length === 0 ? 0 : 1;
}

function selftest(): number {
  const e = parseDbxLogLine('12-08 17:00:00.000 1 2 I ReactNativeJS: [ShinuanDbxExt] DBX_SET {"tag":"s0","written":3,"readBack":3,"ok":true}');
  const lit = expectedLit(5, false);
  const ok =
    e?.event === 'DBX_SET' &&
    e.data.readBack === 3 &&
    parseDbxLogLine('no prefix') === null &&
    lit.cyan && lit.blue && !lit.red && !lit.green &&
    expectedLit(6, true).green && expectedLit(1, false).blue === false && expectedLit(-0.01, false).red &&
    maxLinearDeviation([{ v: -1, x: 10 }, { v: 0, x: 20 }, { v: 1, x: 30 }], -1, 1) === 0 &&
    assetLogFromRaw(["D AssetLoader: Image 'slot_head-1' registered"]).registered[0] === 'slot_head-1' &&
    scanFatal(['E AndroidRuntime: FATAL EXCEPTION: main', 'java.lang.UnsupportedOperationException: x']).unsupportedOperation === 1;
  console.log(ok ? 'selftest ok' : 'selftest FAIL');
  return ok ? 0 : 1;
}

const sub = process.argv[2];
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (sub === 'run') {
    run().then(
      (code) => {
        process.exitCode = code;
      },
      (e: unknown) => {
        console.error(e);
        process.exitCode = 1;
      },
    );
  } else if (sub === 'setup') {
    // 安裝 debug APK（-r 覆蓋安裝）並建立 Metro 反向埠；不使用裸 adb。
    const apk = resolve('apps/android-rive-spike/android/app/build/outputs/apk/debug/app-debug.apk');
    console.log(adb(['install', '-r', apk], { timeoutMs: 180_000 }));
    console.log(adb(['reverse', 'tcp:8081', 'tcp:8081']));
    console.log(adb(['reverse', '--list']));
  } else if (sub === 'selftest') process.exitCode = selftest();
  else {
    console.error('用法：tsx apps/android-rive-spike/scripts/databind-probe-ext.ts <run|selftest> [--serial <序號>] [--out <證據目錄>]');
    process.exitCode = 2;
  }
}

void mkdirSync;
