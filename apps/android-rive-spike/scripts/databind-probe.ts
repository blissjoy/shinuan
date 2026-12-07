/**
 * SHINUAN-SPIKE-RIVE-DATABINDING-01（#139）Android 實機 Data Binding 實測驅動程式（電腦端）。
 *
 * 前置（由 Manager／PO 確認後才可執行；本腳本內任何 adb 動作都只在 `run` 子命令執行時發生）：
 *   - Samsung S21 已連線且解鎖、螢幕 Awake（`dumpsys power` mWakefulness=Awake）；
 *   - 已安裝含 `res/raw/databind_probe.riv` 與 `DatabindProbe.tsx` 的 debug APK，Metro 已啟動並 `adb reverse tcp:8081 tcp:8081`；
 *   - 預設 `experimental` backend（本腳本不切換 backend）。
 *
 * 用法（Repo 根目錄）：
 *   corepack pnpm exec tsx apps/android-rive-spike/scripts/databind-probe.ts run --serial <序號> --out <證據目錄>
 *   corepack pnpm exec tsx apps/android-rive-spike/scripts/databind-probe.ts selftest      # 不使用 adb，僅驗證本檔純函式
 *
 * 流程：深層連結 `shinuanspike://c?cmd=db-mode` 切到 Databind Probe → 等 LOAD_OK／VIEW_READY（再等 RIVE 標誌播畢）→
 * 依序 `db-set` 0,1,2,3,4,5,2,4,0,3（寫入並讀回，Logcat 事件 DB_SET）→ 每步 `screencap`，以色塊像素數客觀判定畫面切換 →
 * 掃描 Logcat：UnsupportedOperationException、FATAL EXCEPTION、AndroidRuntime、Fatal signal 須為 0 筆；PID 前後不變。
 * 證據（PNG、logcat 全文、result.json）寫入 `--out`（正式交付時為 Dropbox `...\dev\evidence\`）。
 */

import { spawn } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import pngjs from 'pngjs';
import { BUILD_DIR, PACKAGE, adb, adbPath, argValue, deviceInfo, ensureDir, pidOf, screencap, sendCommand, serial, sleep, writeJson } from './spike-c-lib';

const { PNG } = pngjs;

export const DB_LOG_PREFIX = '[ShinuanDatabind]';
export const SEQUENCE = [0, 1, 2, 3, 4, 5, 2, 4, 0, 3] as const;

/** 與 assets/rive/databind-probe-rml/scene.rml 一致的六個狀態顏色。 */
export const STATE_RGB: ReadonlyArray<readonly [number, number, number]> = [
  [0xe5, 0x39, 0x35],
  [0x43, 0xa0, 0x47],
  [0x1e, 0x88, 0xe5],
  [0xfd, 0xd8, 0x35],
  [0x8e, 0x24, 0xaa],
  [0x00, 0xac, 0xc1],
];

export interface DbEvent {
  readonly event: string;
  readonly data: Record<string, unknown>;
}

/** 解析單行 Logcat 中 `[ShinuanDatabind] <事件> <JSON>`；無前綴回傳 null；payload 非一般物件時 data 為 `{ unparsed }`。 */
export function parseDbLogLine(line: string): DbEvent | null {
  const k = line.indexOf(DB_LOG_PREFIX);
  if (k < 0) return null;
  const rest = line.slice(k + DB_LOG_PREFIX.length + 1);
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

/** Logcat 致命訊號掃描：回傳各類別命中行數。 */
export function scanFatal(lines: readonly string[]): { unsupportedOperation: number; fatalException: number; androidRuntime: number; fatalSignal: number } {
  const count = (re: RegExp) => lines.filter((l) => re.test(l)).length;
  return {
    unsupportedOperation: count(/UnsupportedOperationException/),
    fatalException: count(/FATAL EXCEPTION/),
    androidRuntime: count(/\bAndroidRuntime\b.*(?:E\/|\bE\b)|E AndroidRuntime/),
    fatalSignal: count(/Fatal signal \d+/),
  };
}

/** 計算 PNG 中與指定 RGB 相近（每通道差 ≤ tol）之像素數與外接框。 */
export function colorStats(png: { width: number; height: number; data: Uint8Array | Buffer }, rgb: readonly [number, number, number], tol = 14): { count: number; bbox: [number, number, number, number] | null } {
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

/** 兩張同尺寸 PNG 差異超過 16/255 的像素比例。 */
export function changedRatio(a: { width: number; height: number; data: Uint8Array | Buffer }, b: { width: number; height: number; data: Uint8Array | Buffer }): number {
  if (a.width !== b.width || a.height !== b.height) throw new Error('PNG 尺寸不同');
  let changed = 0;
  const n = a.width * a.height;
  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const d = Math.max(Math.abs(a.data[o]! - b.data[o]!), Math.abs(a.data[o + 1]! - b.data[o + 1]!), Math.abs(a.data[o + 2]! - b.data[o + 2]!));
    if (d > 16) changed++;
  }
  return changed / n;
}

class DbWatcher {
  private proc: ReturnType<typeof spawn> | null = null;
  private buf = '';
  readonly raw: string[] = [];
  readonly events: DbEvent[] = [];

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
        const ev = parseDbLogLine(line);
        if (ev) this.events.push(ev);
      }
    });
  }

  async waitFor(pred: (e: DbEvent) => boolean, timeoutMs: number, from = 0): Promise<DbEvent> {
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

function readPngFile(p: string) {
  const png = PNG.sync.read(readFileSync(p));
  return { width: png.width, height: png.height, data: png.data };
}

async function run(): Promise<number> {
  const out = argValue('out') ?? join(BUILD_DIR, '..', 'databind-probe', 'evidence');
  ensureDir(out);

  // 前置檢核：裝置在線且螢幕 Awake（不符即中止，不以 Emulator 或任何方式繞過）
  const state = adb(['get-state']).trim();
  const power = adb(['shell', 'dumpsys power | grep -m1 mWakefulness']).trim();
  const info = deviceInfo();
  console.log(`裝置狀態：${state}｜${power}｜${info.model ?? '?'}`);
  if (state !== 'device' || !/mWakefulness=Awake/.test(power)) {
    console.error('✗ 裝置未就緒（須 get-state=device 且 mWakefulness=Awake）；請通知 PO 解鎖並保持螢幕常亮');
    return 2;
  }
  if (!/SM-G998|G9980|S21/i.test(`${info.model} ${adb(['shell', 'getprop ro.product.name']).trim()}`)) {
    console.error(`✗ 裝置型號 ${info.model} 非 Samsung S21（SM-G998x）；不得以其他裝置混充`);
    return 2;
  }

  const w = new DbWatcher();
  w.start();
  await sleep(500);
  const result: Record<string, unknown> = { device: info, powerState: power, startedAt: new Date().toISOString(), sequence: [...SEQUENCE] };
  const failures: string[] = [];
  try {
    const mark0 = w.events.length;
    adb(['shell', `am start -a android.intent.action.VIEW -d 'shinuanspike://c?cmd=db-mode' ${PACKAGE}`]);
    const loadOk = await w.waitFor((e) => e.event === 'LOAD_OK' || e.event === 'LOAD_ERROR', 40_000, mark0);
    result.load = loadOk;
    if (loadOk.event !== 'LOAD_OK') throw new Error(`載入失敗：${JSON.stringify(loadOk.data)}`);
    if (loadOk.data.backend !== 'experimental') failures.push(`backend=${String(loadOk.data.backend)}（須為 experimental）`);
    const view = await w.waitFor((e) => e.event === 'VIEW_READY' || e.event === 'VIEW_READY_ERROR', 20_000, mark0).catch(() => null);
    result.viewReady = view;
    if (!view || view.event !== 'VIEW_READY') failures.push('未收到 VIEW_READY');
    await sleep(5000); // Rive 免費方案之 RIVE 啟動標誌（約 2 秒）播畢
    const pid0 = pidOf();
    result.pidBefore = pid0;

    const steps: Array<Record<string, unknown>> = [];
    const shots: Array<{ png: ReturnType<typeof readPngFile>; value: number }> = [];
    for (const [i, v] of SEQUENCE.entries()) {
      const tag = `s${i}`;
      const from = w.events.length;
      sendCommand({ cmd: 'db-set', v, tag });
      const ev = await w.waitFor((e) => e.event === 'DB_SET' && e.data.tag === tag, 15_000, from);
      await sleep(1000);
      const file = join(out, `step${String(i).padStart(2, '0')}_v${v}.png`);
      screencap(file);
      const png = readPngFile(file);
      shots.push({ png, value: v });
      const own = colorStats(png, STATE_RGB[v]!);
      const others = STATE_RGB.map((rgb, k) => ({ k, c: k === v ? 0 : colorStats(png, rgb).count })).filter((o) => o.c > 0);
      const stepOk = ev.data.ok === true && ev.data.readBack === v && ev.data.written === v && own.count > 1500 && others.every((o) => o.c < 200);
      if (!stepOk) failures.push(`step ${i} v${v}：DB_SET=${JSON.stringify(ev.data)} 目標色像素 ${own.count} 其他色 ${JSON.stringify(others)}`);
      steps.push({ step: i, value: v, dbSet: ev.data, targetColorPixels: own.count, targetBBox: own.bbox, otherColorPixels: others, ok: stepOk, screenshot: file });
    }
    result.steps = steps;

    // 不同值之間須有客觀像素差異；同值重現差異趨近 0
    const pairs: Array<{ a: number; b: number; changedRatio: number }> = [];
    const first = new Map<number, (typeof shots)[number]>();
    for (const s of shots) if (!first.has(s.value)) first.set(s.value, s);
    for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) {
      const r = changedRatio(first.get(a)!.png, first.get(b)!.png);
      pairs.push({ a, b, changedRatio: r });
      if (r < 0.02) failures.push(`v${a} vs v${b} 差異比例 ${r} 過低`);
    }
    const repeats = [
      { v: 2, r: changedRatio(shots[2]!.png, shots[6]!.png) },
      { v: 0, r: changedRatio(shots[0]!.png, shots[8]!.png) },
    ];
    for (const rp of repeats) if (rp.r > 0.005) failures.push(`同值 ${rp.v} 重現差異 ${rp.r} 過高`);
    result.pairs = pairs;
    result.repeats = repeats;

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
  writeFileSync(join(out, 'logcat-databind-events.jsonl'), w.events.map((e) => JSON.stringify(e)).join('\n') + '\n');
  const fatal = scanFatal(w.raw);
  result.fatalScan = fatal;
  result.riveErrorEvents = w.events.filter((e) => e.event === 'RIVE_ERROR' || e.event === 'LOAD_ERROR');
  if (fatal.unsupportedOperation + fatal.fatalException + fatal.androidRuntime + fatal.fatalSignal > 0) failures.push(`Logcat 致命訊號：${JSON.stringify(fatal)}`);
  if ((result.riveErrorEvents as unknown[]).length > 0) failures.push('出現 RIVE_ERROR／LOAD_ERROR 事件');
  result.failures = failures;
  result.verdict = failures.length === 0 ? 'PASS（開發自測，不等於獨立 QA 驗收）' : 'FAIL';
  result.finishedAt = new Date().toISOString();
  writeJson(join(out, 'result.json'), result);
  console.log(JSON.stringify({ verdict: result.verdict, failures, fatal }, null, 2));
  return failures.length === 0 ? 0 : 1;
}

function selftest(): number {
  const e = parseDbLogLine('12-07 17:00:00.000 1 2 I ReactNativeJS: [ShinuanDatabind] DB_SET {"tag":"s0","written":3,"readBack":3,"ok":true}');
  const ok =
    e?.event === 'DB_SET' &&
    e.data.readBack === 3 &&
    parseDbLogLine('no prefix') === null &&
    parseDbLogLine('[ShinuanDatabind] X not-json')?.data.unparsed === 'not-json' &&
    scanFatal(['E AndroidRuntime: FATAL EXCEPTION: main', 'java.lang.UnsupportedOperationException: x']).unsupportedOperation === 1;
  console.log(ok ? 'selftest ok' : 'selftest FAIL');
  return ok ? 0 : 1;
}

const cmd = process.argv[2];
if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  if (cmd === 'run') {
    run().then(
      (code) => {
        process.exitCode = code;
      },
      (e: unknown) => {
        console.error(e);
        process.exitCode = 1;
      },
    );
  } else if (cmd === 'selftest') process.exitCode = selftest();
  else {
    console.error('用法：tsx apps/android-rive-spike/scripts/databind-probe.ts <run|selftest> [--serial <序號>] [--out <證據目錄>]');
    process.exitCode = 2;
  }
}
