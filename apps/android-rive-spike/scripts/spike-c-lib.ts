/**
 * 階段 C 電腦端共用工具：adb 呼叫、深層連結指令、Logcat 結果讀取、截圖、dumpsys 解析。
 *
 * 所有 adb 指令一律帶 `-s <序號>`（序號由 `--serial` 或環境變數 `ANDROID_SERIAL` 指定，未指定即中止），
 * 避免誤操作同時連線的其他手機。
 */

import { execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { LOG_PREFIX } from '../src/contract';

export const APP_DIR = resolve(import.meta.dirname, '..');
export const REPO_ROOT = resolve(APP_DIR, '..', '..');
export const BUILD_DIR = join(APP_DIR, 'build', 'spike-c');
export const DEVICE_STAGE_DIR = join(BUILD_DIR, 'device');
export const PACKAGE = 'com.shinuan.rivespike';
export const ACTIVITY = `${PACKAGE}/.MainActivity`;

export function argValue(name: string, argv: readonly string[] = process.argv): string | undefined {
  const i = argv.indexOf(`--${name}`);
  if (i < 0) return undefined;
  const v = argv[i + 1];
  if (v === undefined || v.startsWith('--')) throw new Error(`--${name} 缺少值`);
  return v;
}

export function adbPath(): string {
  const explicit = process.env.ADB;
  if (explicit) return explicit;
  const home = process.env.ANDROID_HOME ?? process.env.ANDROID_SDK_ROOT;
  if (home) {
    const p = join(home, 'platform-tools', process.platform === 'win32' ? 'adb.exe' : 'adb');
    if (existsSync(p)) return p;
  }
  return 'adb';
}

export function serial(): string {
  const s = argValue('serial') ?? process.env.ANDROID_SERIAL;
  if (!s) throw new Error('請以 --serial <序號> 或環境變數 ANDROID_SERIAL 指定裝置（所有 adb 指令一律加 -s）');
  return s;
}

export function adb(args: readonly string[], opts: { encoding?: 'utf8' | 'buffer'; timeoutMs?: number; allowFail?: boolean } = {}): string {
  try {
    return execFileSync(adbPath(), ['-s', serial(), ...args], {
      encoding: 'utf8',
      timeout: opts.timeoutMs ?? 60_000,
      maxBuffer: 64 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (e) {
    if (opts.allowFail) return String((e as { stdout?: string }).stdout ?? '');
    throw e;
  }
}

export function adbBuffer(args: readonly string[], timeoutMs = 60_000): Buffer {
  return execFileSync(adbPath(), ['-s', serial(), ...args], { timeout: timeoutMs, maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
}

export function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export function ensureDir(p: string): void {
  mkdirSync(p, { recursive: true });
}

export function writeJson(path: string, data: unknown): void {
  ensureDir(dirname(path));
  writeFileSync(path, JSON.stringify(data, null, 2) + '\n');
}

export function writeCsv(path: string, header: readonly string[], rows: ReadonlyArray<ReadonlyArray<unknown>>): void {
  ensureDir(dirname(path));
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  writeFileSync(path, [header.join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n') + '\n');
}

/** 深層連結指令：`am start -a VIEW -d shinuanspike://c?...`（App 已開啟時走 onNewIntent，不重建 Activity）。 */
export function sendCommand(params: Record<string, string | number | boolean | undefined>): void {
  const q = Object.entries(params)
    .filter(([, v]) => v !== undefined)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  // adb shell 會經過裝置端 sh，以單引號包住整個 URL 避免 & 被解讀
  adb(['shell', `am start -a android.intent.action.VIEW -d 'shinuanspike://c?${q}' ${PACKAGE}`]);
}

export interface SpikeEvent {
  readonly event: string;
  readonly data: Record<string, unknown>;
  readonly line: string;
}

/**
 * 解析單行 Logcat；不含 LOG_PREFIX 回傳 null。
 * payload 非「非 null、非陣列的一般物件」（含非法 JSON）時，data 一律為 `{ unparsed: <原始字串> }`。
 */
export function parseSpikeLogLine(line: string): SpikeEvent | null {
  const k = line.indexOf(LOG_PREFIX);
  if (k < 0) return null;
  const rest = line.slice(k + LOG_PREFIX.length + 1);
  const sp = rest.indexOf(' ');
  const event = sp < 0 ? rest : rest.slice(0, sp);
  let data: Record<string, unknown> = {};
  if (sp >= 0) {
    const payload = rest.slice(sp + 1);
    try {
      const parsed: unknown = JSON.parse(payload);
      data =
        typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
          ? (parsed as Record<string, unknown>)
          : { unparsed: payload };
    } catch {
      data = { unparsed: payload };
    }
  }
  return { event, data, line };
}

/**
 * 持續讀取 Logcat（只取 ReactNativeJS 與 Rive 相關 tag），解析 `[ShinuanSpikeC] <事件> <JSON>`。
 * 另保留全部原始行，供負向測試（例如 AssetLoader 的註冊／失敗紀錄）判讀。
 */
export class LogcatWatcher {
  private proc: ChildProcess | null = null;
  private buf = '';
  readonly events: SpikeEvent[] = [];
  readonly raw: string[] = [];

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
        this.onLine(line);
      }
    });
  }

  private onLine(line: string): void {
    this.raw.push(line);
    const ev = parseSpikeLogLine(line);
    if (ev) this.events.push(ev);
  }

  /** 等待第一個符合條件的事件（從 `fromIndex` 起算）。 */
  async waitFor(pred: (e: SpikeEvent) => boolean, timeoutMs = 20_000, fromIndex = 0): Promise<SpikeEvent> {
    const t0 = Date.now();
    for (;;) {
      for (let i = fromIndex; i < this.events.length; i++) {
        const e = this.events[i]!;
        if (pred(e)) return e;
      }
      if (Date.now() - t0 > timeoutMs) throw new Error(`等待 Logcat 事件逾時（${timeoutMs} ms）`);
      await sleep(50);
    }
  }

  mark(): number {
    return this.events.length;
  }

  rawMark(): number {
    return this.raw.length;
  }

  stop(): void {
    this.proc?.kill();
    this.proc = null;
  }
}

/** 載入指定外觀並等待 RiveView 就緒，回傳該次載入的全部事件。 */
export async function loadAndWait(
  w: LogcatWatcher,
  params: { variant: string; skip?: string; absent?: string; corrupt?: string; keyMode?: 'unique' | 'name'; sm?: string; artboard?: string; expectRivSha?: string },
  timeoutMs = 30_000,
): Promise<{ runId: string; fileOk: SpikeEvent; ready: SpikeEvent | null; events: SpikeEvent[]; rawFrom: number }> {
  const runId = `r${Date.now()}`;
  const from = w.mark();
  const rawFrom = w.rawMark();
  sendCommand({ cmd: 'load', runId, ...params });
  const fileOk = await w.waitFor((e) => (e.event === 'LOAD_FILE_OK' || e.event === 'LOAD_FILE_ERROR') && e.data.runId === runId, timeoutMs, from);
  let ready: SpikeEvent | null = null;
  if (fileOk.event === 'LOAD_FILE_OK') {
    ready = await w.waitFor((e) => (e.event === 'VIEW_READY' || e.event === 'VIEW_READY_ERROR') && e.data.runId === runId, timeoutMs, from).catch(() => null);
  }
  const events = w.events.slice(from).filter((e) => e.data.runId === runId);
  return { runId, fileOk, ready, events, rawFrom };
}

/**
 * `CatMainVM` 屬性能力探測：送出單一 `probe` 命令（不帶任何屬性名稱或數值），
 * 等待 App 回報 `VM_PROBE_DONE`，回傳該次的 12 筆 `VM_PROBE` 事件（含寫入值與讀回值）。
 */
export async function probeVmProperties(w: LogcatWatcher, timeoutMs = 15_000): Promise<{ total: number; events: SpikeEvent[] }> {
  const tag = `p${Date.now()}`;
  const from = w.mark();
  sendCommand({ cmd: 'probe', tag });
  const done = await w.waitFor((e) => e.event === 'VM_PROBE_DONE' && e.data.tag === tag, timeoutMs, from);
  const events = w.events.slice(from).filter((e) => e.event === 'VM_PROBE' && e.data.tag === tag);
  return { total: Number(done.data.total), events };
}

export function screencap(path: string): string {
  ensureDir(dirname(path));
  const png = adbBuffer(['exec-out', 'screencap', '-p']);
  writeFileSync(path, png);
  return path;
}

// ---------------------------------------------------------------------------
// PO D8：測試時暫鎖直向（App 與 Manifest 不改）與判定區換算
// ---------------------------------------------------------------------------

/** 判定區／截圖方向等 fail-fast 檢核失敗（PO D8-3）：由驗收腳本包裝層捕捉並寫入 result.json，該項判 FAIL。 */
export class GuardError extends Error {
  constructor(
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'GuardError';
  }
}

export interface RotationSnapshot {
  /** 讀到的原值；系統未設定時為 null（還原時改以 settings delete）。 */
  accelerometerRotation: string | null;
  userRotation: string | null;
}

export interface RotationLockRecord {
  original: RotationSnapshot;
  lockedTo: { accelerometerRotation: '0'; userRotation: '0' };
  lockedReadBack: RotationSnapshot;
  restored: RotationSnapshot | null;
  restoredMatchesOriginal: boolean | null;
}

function readRotationSetting(key: 'accelerometer_rotation' | 'user_rotation'): string | null {
  const v = adb(['shell', `settings get system ${key}`], { allowFail: true }).trim();
  return v === '' || v === 'null' ? null : v;
}

export function readRotation(): RotationSnapshot {
  return { accelerometerRotation: readRotationSetting('accelerometer_rotation'), userRotation: readRotationSetting('user_rotation') };
}

/** 鎖定直向後讀回不是 0（或鎖定途中失敗）：PO D9-1，該項直接 FAIL 並中止；record 為完整旋轉紀錄（已還原）。 */
export class RotationLockError extends Error {
  constructor(
    message: string,
    readonly record: RotationLockRecord,
  ) {
    super(message);
    this.name = 'RotationLockError';
  }
}

/** 記下原值後關閉自動旋轉並固定直向（user_rotation=0），讀回兩者須皆為 '0'，否則還原並丟 RotationLockError（PO D9-1）。 */
export async function lockPortrait(): Promise<RotationLockRecord> {
  const rec: RotationLockRecord = { original: readRotation(), lockedTo: { accelerometerRotation: '0', userRotation: '0' }, lockedReadBack: { accelerometerRotation: null, userRotation: null }, restored: null, restoredMatchesOriginal: null };
  try {
    adb(['shell', 'settings put system accelerometer_rotation 0']);
    adb(['shell', 'settings put system user_rotation 0']);
    await sleep(2500);
    rec.lockedReadBack = readRotation();
  } catch (e) {
    await restoreRotation(rec); // 鎖定途中失敗也還原
    throw new RotationLockError(`鎖定讀回失敗（PO D9-1）：鎖定過程例外 ${String(e).slice(0, 200)}`, rec);
  }
  if (rec.lockedReadBack.accelerometerRotation !== '0' || rec.lockedReadBack.userRotation !== '0') {
    await restoreRotation(rec);
    throw new RotationLockError(
      `鎖定讀回失敗（PO D9-1）：accelerometer_rotation=${rec.lockedReadBack.accelerometerRotation}、user_rotation=${rec.lockedReadBack.userRotation}，預期皆為 0`,
      rec,
    );
  }
  return rec;
}

/** 還原原值（先還原 user_rotation，再還原 accelerometer_rotation）並讀回確認；失敗不丟例外，結果記錄於回傳值。 */
export async function restoreRotation(rec: RotationLockRecord): Promise<void> {
  const put = (key: string, v: string | null) => adb(['shell', v === null ? `settings delete system ${key}` : `settings put system ${key} ${v}`], { allowFail: true });
  put('user_rotation', rec.original.userRotation);
  put('accelerometer_rotation', rec.original.accelerometerRotation);
  await sleep(1500);
  rec.restored = readRotation();
  rec.restoredMatchesOriginal = rec.restored.accelerometerRotation === rec.original.accelerometerRotation && rec.restored.userRotation === rec.original.userRotation;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Rive artboard（ShinuanCatRoot）畫布尺寸：1024 × 1024（PHASE-B-RIVE-COMPOSITOR-CONTRACT）。 */
export const ARTBOARD_SIZE = 1024;

/**
 * 將 artboard 座標的矩形換算為截圖像素。App 以 `Fit.Contain`、預設置中對齊（`apps/android-rive-spike/src/SpikeC.tsx` RiveView）：
 * scale = min(stage.w, stage.h) / 1024；artboard 左上 = (stage.x + (stage.w − 1024·scale)/2, stage.y + (stage.h − 1024·scale)/2)；
 * px = 左上 + artboard 座標 × scale。判定區超出截圖或面積為 0 時丟出 GuardError（PO D8-3）。
 */
export function artboardRectToPx(stage: Rect, imgW: number, imgH: number, roi: Rect, label: string): Rect {
  const scale = Math.min(stage.w, stage.h) / ARTBOARD_SIZE;
  const ox = stage.x + (stage.w - ARTBOARD_SIZE * scale) / 2;
  const oy = stage.y + (stage.h - ARTBOARD_SIZE * scale) / 2;
  const x1 = Math.round(ox + roi.x * scale);
  const y1 = Math.round(oy + roi.y * scale);
  const x2 = Math.round(ox + (roi.x + roi.w) * scale);
  const y2 = Math.round(oy + (roi.y + roi.h) * scale);
  const px: Rect = { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
  assertRectInImage(px, imgW, imgH, label, { artboardRoi: roi, stage, scale, artboardOrigin: { x: ox, y: oy } });
  return px;
}

export function assertRectInImage(r: Rect, imgW: number, imgH: number, label: string, extra: Record<string, unknown> = {}): void {
  const area = r.w * r.h;
  if (!(r.w > 0 && r.h > 0) || area <= 0) throw new GuardError(`判定區 ${label} 面積為 0（w=${r.w}, h=${r.h}）`, { label, rect: r, imageSize: { w: imgW, h: imgH }, ...extra });
  if (r.x < 0 || r.y < 0 || r.x + r.w > imgW || r.y + r.h > imgH) {
    throw new GuardError(`判定區 ${label} 超出截圖範圍（rect=${JSON.stringify(r)}，截圖 ${imgW}x${imgH}）`, { label, rect: r, imageSize: { w: imgW, h: imgH }, ...extra });
  }
}

export function pidOf(): number | null {
  const out = adb(['shell', `pidof ${PACKAGE}`], { allowFail: true }).trim();
  const n = Number(out.split(/\s+/)[0]);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export interface MemInfo {
  readonly totalPssKb: number | null;
  readonly nativeHeapPssKb: number | null;
  readonly javaHeapPssKb: number | null;
  readonly graphicsPssKb: number | null;
  readonly totalRssKb: number | null;
  readonly raw: string;
}

/** `dumpsys meminfo <pkg>` 解析（App Summary 區段）。 */
export function meminfo(): MemInfo {
  const raw = adb(['shell', `dumpsys meminfo ${PACKAGE}`]);
  const num = (re: RegExp) => {
    const m = re.exec(raw);
    return m ? Number(m[1]) : null;
  };
  return {
    totalPssKb: num(/TOTAL PSS:\s+(\d+)/) ?? num(/^\s*TOTAL\s+(\d+)/m),
    nativeHeapPssKb: num(/Native Heap:\s+(\d+)/),
    javaHeapPssKb: num(/Java Heap:\s+(\d+)/),
    graphicsPssKb: num(/Graphics:\s+(\d+)/),
    totalRssKb: num(/TOTAL RSS:\s+(\d+)/),
    raw,
  };
}

export interface FrameStats {
  readonly windowMs: number;
  readonly frames: number;
  readonly avgFps: number;
  readonly minFpsPerSecond: number | null;
  readonly perSecond: number[];
  readonly jankyFrames: number | null;
}

/**
 * 以 `dumpsys gfxinfo <pkg>` 的「Total frames rendered」量測一段時間內 App 視窗實際完成的影格數。
 * Rive 新 Runtime 以 TextureView 繪製，每次紋理更新都會觸發 App 視窗重繪，因此 HWUI 影格可代表 Rive 影格。
 * 先 reset，之後約每秒取樣一次累計影格數：平均 FPS＝總影格／實際經過時間；最低 FPS＝各取樣區間 FPS 的最小值。
 * （`framestats` 只保留最近約 120 個影格，不適合 30 秒視窗，故不採用。）
 *
 * 限制（N-11）：這是**間接指標**。量到的是 App 視窗（HWUI）完成的影格數，不是 Rive 內部的繪製影格；
 * 只要視窗有任何重繪（例如其他 View 更新）也會被計入，因此不能等同「Rive 的 FPS」。
 * 取樣時間點有誤差：每次 `adb shell dumpsys` 讀取有數十到數百毫秒延遲，每秒區間的 FPS 因此帶有抖動；
 * 平均值以實際經過時間（`windowMs`）計算以降低誤差，但「每秒最低 FPS」仍會被取樣誤差放大或縮小。
 * 結論只應引用為「相對量級」，不作為 Rive 影格率的精確量測。
 */
export async function measureFps(windowMs: number): Promise<FrameStats> {
  const read = (): number | null => {
    const raw = adb(['shell', `dumpsys gfxinfo ${PACKAGE} | grep -m1 "Total frames rendered"`], { allowFail: true });
    const m = /Total frames rendered:\s+(\d+)/.exec(raw);
    return m ? Number(m[1]) : null;
  };
  adb(['shell', `dumpsys gfxinfo ${PACKAGE} reset`]);
  const t0 = Date.now();
  let prevT = t0;
  let prevN = read() ?? 0;
  const startN = prevN;
  const perSecond: number[] = [];
  while (Date.now() - t0 < windowMs) {
    await sleep(Math.max(0, 1000 - ((Date.now() - t0) % 1000)));
    const n = read();
    const t = Date.now();
    if (n === null) continue;
    perSecond.push(((n - prevN) * 1000) / Math.max(1, t - prevT));
    prevN = n;
    prevT = t;
  }
  const raw = adb(['shell', `dumpsys gfxinfo ${PACKAGE} | grep -m1 "Janky frames"`], { allowFail: true });
  const janky = /Janky frames:\s+(\d+)/.exec(raw);
  const frames = prevN - startN;
  const elapsed = Math.max(1, prevT - t0);
  return {
    windowMs: elapsed,
    frames,
    avgFps: (frames * 1000) / elapsed,
    minFpsPerSecond: perSecond.length ? Math.min(...perSecond) : null,
    perSecond: perSecond.map((v) => Math.round(v * 10) / 10),
    jankyFrames: janky ? Number(janky[1]) : null,
  };
}

export function deviceInfo(): Record<string, string> {
  const prop = (k: string) => adb(['shell', `getprop ${k}`]).trim();
  return {
    model: prop('ro.product.model'),
    androidRelease: prop('ro.build.version.release'),
    sdk: prop('ro.build.version.sdk'),
    oneUi: prop('ro.build.version.oneui'),
    abi: prop('ro.product.cpu.abi'),
    buildFingerprint: prop('ro.build.fingerprint'),
    displayRefresh: adb(['shell', 'dumpsys display | grep -m1 -o "fps=[0-9.]*"'], { allowFail: true }).trim(),
  };
}
