/**
 * 階段 C 補驗（#122 C1／C4／C6＋33 槽可見換圖：正面 24 槽＋9 張線稿）：電腦端驅動（Samsung S21 實機，experimental backend）。
 *
 * 由 spike-c.ts 的子命令 `c1`／`c4`／`c6`／`slots17` 呼叫；寫入、讀回、截圖與像素差異皆輸出到 `--out/<子目錄>/result.json`。
 * 判定口徑：Number／Boolean 讀回一致；畫面變化以「相鄰截圖在舞台區域的像素差異比例」與 idle 雜訊底線比較；
 * Android Runtime（@rive-app/react-native 0.5.18）沒有 statechange 事件可訂閱，故以讀回值＋像素差異＋截圖佐證。
 */

import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import pngjs from 'pngjs';
import { INJECT_SLOT_NAMES, VM_PROPERTIES, VARIANT_IDS } from '../src/contract';
import {
  BUILD_DIR,
  GuardError,
  LogcatWatcher,
  PACKAGE,
  adb,
  adbPath,
  argValue,
  artboardRectToPx,
  assertRectInImage,
  deviceInfo,
  loadAndWait,
  lockPortrait,
  pidOf,
  restoreRotation,
  RotationLockError,
  screencap,
  sendCommand,
  serial,
  sleep,
  writeJson,
  type Rect,
  type RotationLockRecord,
  type SpikeEvent,
} from './spike-c-lib';

const { PNG } = pngjs;
type Img = InstanceType<typeof PNG>;

const OUT = argValue('out') ?? join(BUILD_DIR, 'evidence');

function readPng(p: string): Img {
  return PNG.sync.read(readFileSync(p));
}

// ---------------------------------------------------------------------------
// PO D8：測試時暫鎖直向、判定區依 STAGE_RECT 換算、fail-fast
// ---------------------------------------------------------------------------

/** 本次執行的環境紀錄（寫入 result.json 的 `testEnvironment`）。 */
interface RunCtx {
  screenshot: { w: number; h: number; orientation: 'portrait' | 'landscape' | 'square' } | null;
  stage: Rect | null;
  /** 實際使用的判定區：artboard 座標與換算後的像素。 */
  rois: Record<string, { artboard: Rect; px: Rect }>;
}
let runCtx: RunCtx = { screenshot: null, stage: null, rois: {} };

/** 貓頭部判定區（artboard 1024×1024 座標；由 R1 橫向舞台 2400×421 之像素 ROI 反推）。 */
const HEAD_ROI_ARTBOARD: Rect = { x: 193, y: 139, w: 757, h: 802 };
/** 貓雙眼判定區（artboard 座標，同上來源；眼睛錨點 eye_L/R (418,395)/(606,395)）。 */
const EYE_ROI_ARTBOARD: Rect = { x: 305, y: 321, w: 414, h: 158 };

function setPx(img: Img, x: number, y: number, rgb: [number, number, number]): void {
  if (x < 0 || y < 0 || x >= img.width || y >= img.height) return;
  const i = (y * img.width + x) * 4;
  img.data[i] = rgb[0];
  img.data[i + 1] = rgb[1];
  img.data[i + 2] = rgb[2];
  img.data[i + 3] = 255;
}

function orientationOf(w: number, h: number): 'portrait' | 'landscape' | 'square' {
  return h > w ? 'portrait' : h < w ? 'landscape' : 'square';
}

/** 依 App 回報的 STAGE_RECT 與截圖尺寸換算 artboard 判定區；超出截圖或面積為 0 即丟 GuardError（D8-3）。 */
function roiPx(name: string, img: Img, roi: Rect): Rect {
  if (!stage) throw new GuardError('未取得 STAGE_RECT，無法換算判定區', { label: name });
  const px = artboardRectToPx(stage, img.width, img.height, roi, name);
  runCtx.rois[name] = { artboard: roi, px };
  return px;
}

/** 截圖方向須為直向（高>寬），且 STAGE_RECT 須落在截圖內；否則 fail-fast（D8-3）。 */
function checkLayout(dir: string): void {
  const p = join(OUT, dir, 'orientation-check.png');
  screencap(p);
  const img = readPng(p);
  const orientation = orientationOf(img.width, img.height);
  runCtx.screenshot = { w: img.width, h: img.height, orientation };
  runCtx.stage = stage ? { ...stage } : null;
  if (orientation !== 'portrait') throw new GuardError(`截圖方向不符預期（預期直向，實測 ${img.width}x${img.height} ${orientation}）`, { imageSize: { w: img.width, h: img.height }, orientation });
  if (!stage) throw new GuardError('未取得 STAGE_RECT', {});
  assertRectInImage({ x: Math.round(stage.x), y: Math.round(stage.y), w: Math.round(stage.w), h: Math.round(stage.h) }, img.width, img.height, 'STAGE_RECT', { stage });
}

/**
 * 包裝一次驗收：開跑前記下並鎖定直向，結束（含例外）一律還原並讀回；原值／鎖定值／還原結果、截圖尺寸與方向、判定區寫入 result.json。
 * GuardError 時於 result.json 寫入 verdict FAIL 與原因。
 */
async function guarded(dir: string, fn: () => Promise<void>): Promise<void> {
  runCtx = { screenshot: null, stage: null, rois: {} };
  stage = null;
  let rot: RotationLockRecord | null = null;
  let err: unknown = null;
  try {
    rot = await lockPortrait();
    await fn();
  } catch (e) {
    err = e;
    if (e instanceof RotationLockError) rot = e.record; // 已於 lockPortrait 內還原
  } finally {
    if (rot) await restoreRotation(rot);
  }
  const resultPath = join(OUT, dir, 'result.json');
  let result: Record<string, unknown> = {};
  try {
    result = JSON.parse(readFileSync(resultPath, 'utf8')) as Record<string, unknown>;
  } catch {
    result = { case: dir, verdict: 'FAIL／需人工判讀' };
  }
  if (err instanceof RotationLockError) {
    result.verdict = 'FAIL（鎖定讀回失敗（PO D9-1），已中止驗收）';
    result.failFast = { reason: err.message, lockedReadBack: err.record.lockedReadBack };
  } else if (err instanceof GuardError) {
    result.verdict = 'FAIL（fail-fast：判定區／截圖方向檢核未過，PO D8-3）';
    result.failFast = { reason: err.message, details: err.details };
  } else if (err) {
    result.verdict = 'FAIL／需人工判讀';
    result.error = String(err instanceof Error ? err.stack ?? err.message : err).slice(0, 600);
  }
  if (rot && rot.restoredMatchesOriginal !== true) {
    result.verdict = err instanceof RotationLockError ? 'FAIL（鎖定讀回失敗（PO D9-1），且旋轉設定未能還原）' : 'FAIL（旋轉設定未能還原）';
    result.restoreFailed = true;
  }
  // 佐證圖：於直向截圖上框出判定區（紅＝頭部、綠＝雙眼、藍＝STAGE_RECT）
  try {
    if (runCtx.screenshot && Object.keys(runCtx.rois).length > 0) {
      const img = readPng(join(OUT, dir, 'orientation-check.png'));
      const box = (r: Rect, rgb: [number, number, number]) => {
        for (let t = 0; t < 4; t++) {
          for (let x = r.x; x < r.x + r.w; x++) for (const y of [r.y + t, r.y + r.h - 1 - t]) setPx(img, x, y, rgb);
          for (let y = r.y; y < r.y + r.h; y++) for (const x of [r.x + t, r.x + r.w - 1 - t]) setPx(img, x, y, rgb);
        }
      };
      if (runCtx.stage) box({ x: Math.round(runCtx.stage.x), y: Math.round(runCtx.stage.y), w: Math.round(runCtx.stage.w), h: Math.round(runCtx.stage.h) }, [0, 0, 255]);
      for (const [name, v] of Object.entries(runCtx.rois)) box(v.px, name.includes('head') ? [255, 0, 0] : [0, 200, 0]);
      writeFileSync(join(OUT, dir, 'roi-overlay.png'), PNG.sync.write(img));
      result.roiOverlay = `${dir}/roi-overlay.png`;
    }
  } catch (e) {
    result.roiOverlay = `UNAVAILABLE：${String(e).slice(0, 120)}`;
  }
  result.rotation = rot
    ? { original: rot.original, lockedReadBack: rot.lockedReadBack, restoredReadBack: rot.restored, restoredMatchesOriginal: rot.restoredMatchesOriginal }
    : 'UNAVAILABLE：鎖定直向失敗';
  result.rotationLock = rot ?? 'UNAVAILABLE：鎖定直向失敗';
  result.testEnvironment = { ...runCtx, note: 'PO D8：判定區依 artboard 座標 × Fit.Contain 置中換算至 STAGE_RECT；超出截圖／面積 0／方向非直向即 FAIL' };
  writeJson(resultPath, result);
  if (err) throw err;
}

/** 舞台區域（預設：扣除上方資訊列與下方按鈕列的中間 84%）；之後以 App 回報的 STAGE_RECT 覆蓋。 */
let stage: Rect | null = null;

function stageOf(img: Img): Rect {
  if (stage) return { x: Math.max(0, Math.round(stage.x)), y: Math.max(0, Math.round(stage.y)), w: Math.min(img.width, Math.round(stage.w)), h: Math.min(img.height, Math.round(stage.h)) };
  return { x: 0, y: Math.round(img.height * 0.08), w: img.width, h: Math.round(img.height * 0.84) };
}

/** 兩張截圖在舞台區域內「任一通道差 > thresh」的像素比例（0..1）。 */
function diffFrac(a: string, b: string, thresh = 24, region?: Rect): number {
  const A = readPng(a);
  const B = readPng(b);
  if (A.width !== B.width || A.height !== B.height) return 1;
  const r = region ?? stageOf(A);
  assertRectInImage(r, A.width, A.height, region ? 'diffFrac 區域' : 'diffFrac 舞台區域');
  let n = 0;
  let total = 0;
  for (let y = r.y; y < Math.min(A.height, r.y + r.h); y++) {
    for (let x = r.x; x < Math.min(A.width, r.x + r.w); x++) {
      const i = (y * A.width + x) * 4;
      total++;
      if (Math.abs(A.data[i]! - B.data[i]!) > thresh || Math.abs(A.data[i + 1]! - B.data[i + 1]!) > thresh || Math.abs(A.data[i + 2]! - B.data[i + 2]!) > thresh) n++;
    }
  }
  return total === 0 ? 1 : n / total;
}

/** 區域內「深色像素」（亮度<60，瞳孔）數量；對貓 idle 呼吸造成的數 px 位移不敏感（只要區域涵蓋雙眼）。 */
function darkCount(p: string, r: Rect): number {
  const A = readPng(p);
  assertRectInImage(r, A.width, A.height, 'darkCount 區域');
  let n = 0;
  for (let y = r.y; y < Math.min(A.height, r.y + r.h); y++) {
    for (let x = r.x; x < Math.min(A.width, r.x + r.w); x++) {
      const i = (y * A.width + x) * 4;
      if (0.299 * A.data[i]! + 0.587 * A.data[i + 1]! + 0.114 * A.data[i + 2]! < 60) n++;
    }
  }
  return n;
}

/** 區域內深色像素（亮度<60）的水平重心 x；無深色像素回傳 NaN。水平注視／轉頭時瞳孔重心會位移，與呼吸（主要垂直）較無關。 */
function darkCentroidX(p: string, r: Rect): number {
  const A = readPng(p);
  assertRectInImage(r, A.width, A.height, 'darkCentroidX 區域');
  let n = 0;
  let sx = 0;
  for (let y = r.y; y < Math.min(A.height, r.y + r.h); y++) {
    for (let x = r.x; x < Math.min(A.width, r.x + r.w); x++) {
      const i = (y * A.width + x) * 4;
      if (0.299 * A.data[i]! + 0.587 * A.data[i + 1]! + 0.114 * A.data[i + 2]! < 60) {
        n++;
        sx += x;
      }
    }
  }
  return n === 0 ? Number.NaN : sx / n;
}

const pct = (f: number) => Number((f * 100).toFixed(4));

function shot(dir: string, name: string): string {
  const rel = join(dir, name);
  screencap(join(OUT, rel));
  return rel;
}
const abs = (rel: string) => join(OUT, rel);

let tagSeq = 0;
const nextTag = (p: string) => `${p}${Date.now()}_${++tagSeq}`;

interface SetResult {
  name: string;
  type: string;
  mode: string;
  requested: number | boolean | null;
  applied: number | boolean | null;
  rule: string | null;
  readBack: number | boolean | null;
  ok: boolean;
  error: string | null;
}

async function vmSet(w: LogcatWatcher, name: string, value: string | number | boolean | undefined, mode: 'raw' | 'host' = 'raw'): Promise<SetResult> {
  const tag = nextTag('s');
  const from = w.mark();
  sendCommand(value === undefined ? { cmd: 'vmtrig', name, tag } : { cmd: 'vmset', name, value, mode, tag });
  const e = await w.waitFor((x) => x.event === 'VM_SET' && x.data.tag === tag, 15_000, from);
  return e.data as unknown as SetResult;
}

async function vmGet(w: LogcatWatcher, name: string): Promise<number | boolean | null> {
  const tag = nextTag('g');
  const from = w.mark();
  sendCommand({ cmd: 'vmget', name, tag });
  const e = await w.waitFor((x) => x.event === 'VM_GET' && x.data.tag === tag, 15_000, from);
  return e.data.ok ? (e.data.value as number | boolean) : null;
}

async function prepare(w: LogcatWatcher, dir: string): Promise<{ pid: number | null; loadOk: boolean }> {
  // 冷啟動以載入 Metro 最新 JS bundle，狀態可重現
  adb(['shell', `am force-stop ${PACKAGE}`], { allowFail: true });
  await sleep(1000);
  adb(['shell', `am start -n ${PACKAGE}/.MainActivity`], { allowFail: true });
  await sleep(9000);
  // 確保處於 SpikeC 模式（App 可能停在 Databind Probe 畫面）
  sendCommand({ cmd: 'spikec-mode' });
  await sleep(2000);
  const r = await loadAndWait(w, { variant: 'cream_tabby' });
  await sleep(2500);
  const from = w.mark();
  sendCommand({ cmd: 'rect', tag: nextTag('r') });
  const rect = await w.waitFor((e) => e.event === 'STAGE_RECT', 8000, from).catch(() => null);
  if (rect) stage = { x: Number(rect.data.x), y: Number(rect.data.y), w: Number(rect.data.w), h: Number(rect.data.h) };
  writeJson(join(OUT, dir, 'env.json'), { device: deviceInfo(), serial: serial(), stage, backend: w.events.find((e) => e.event === 'LOAD_BEGIN')?.data.backend ?? null, load: r.fileOk.event });
  const loadOk = r.fileOk.event === 'LOAD_FILE_OK' && r.ready?.event === 'VIEW_READY';
  if (!loadOk) throw new Error(`SpikeC 載入失敗（不繼續補驗）：${JSON.stringify(r.fileOk.data).slice(0, 300)}`);
  checkLayout(dir); // D8-3：截圖須為直向，STAGE_RECT 須在截圖內
  return { pid: pidOf(), loadOk };
}

function logHealth(raw: readonly string[], pidBefore: number | null, pidAfter: number | null) {
  // 範圍限定於 App 本身：該行 PID 欄位＝App PID，或內文含 com.shinuan／ReactNativeJS／Rive。
  // 其他程序（例如 Google Play 服務 NearbyMediums，PID 不同）的例外只另列計數，不計入 App。
  const mine = (l: string) => {
    const m = /^\s*\d\d-\d\d\s+[\d:.]+\s+(\d+)\s+\d+\s/.exec(l);
    const pidCol = m ? Number(m[1]) : null;
    return (pidCol !== null && (pidCol === pidBefore || pidCol === pidAfter)) || /com\.shinuan|ReactNativeJS|ShinuanSpikeC|RiveRuntime|app\.rive/.test(l);
  };
  const unsupportedAll = raw.filter((l) => /UnsupportedOperationException/.test(l));
  const unsupported = unsupportedAll.filter(mine).length;
  const fatal = raw.filter((l) => /FATAL EXCEPTION|Fatal signal|AndroidRuntime.*FATAL|ANR in com\.shinuan/.test(l)).length;
  return { unsupportedOperationException: unsupported, unsupportedOperationExceptionOtherProcesses: unsupportedAll.length - unsupported, otherProcessSamples: unsupportedAll.filter((l) => !mine(l)).slice(0, 2).map((l) => l.slice(0, 160)), crashFatal: fatal, pidBefore, pidAfter, pidSame: pidBefore !== null && pidBefore === pidAfter };
}

/** idle 雜訊底線：相同狀態下連續 3 張截圖兩兩差異的最大值。 */
async function noiseFloor(dir: string): Promise<{ maxFrac: number; shots: string[] }> {
  const shots: string[] = [];
  for (let i = 0; i < 3; i++) {
    shots.push(shot(dir, `noise-${i}.png`));
    await sleep(400);
  }
  const d = [diffFrac(abs(shots[0]!), abs(shots[1]!)), diffFrac(abs(shots[1]!), abs(shots[2]!)), diffFrac(abs(shots[0]!), abs(shots[2]!))];
  return { maxFrac: Math.max(...d), shots };
}

/** C1 blinkTrigger 連拍張數（門檻不變，只調整取樣覆蓋）。 */
/** C1 眨眼改螢幕錄影取樣：錄影秒數、觸發前靜止秒數、取樣 fps。 */
const BLINK_REC_SEC = 14;
const BLINK_IDLE_SEC = 3;
const BLINK_FPS = 15;
/** 連續觸發次數：單張 screencap 約 1 秒，須讓觸發期間（count×150ms）涵蓋整段連拍（D8 實測：count=24 只涵蓋前 4 張，眨眼常漏拍）。 */
const BLINK_TRIGGER_COUNT = 40;

/** C6 點擊錄影：idle 靜止秒數沿用 BLINK_IDLE_SEC；錄影總秒數（idle＋60 次點擊約 20～35 秒，上限 180 秒）。 */
const TAP_REC_SEC = 50;

/** 螢幕錄影逐格取樣（C1、C6 共用）：影片縮放為與截圖相同尺寸，再依 ROI 裁切，逐格計深色像素數。 */
function sampleVideoDark(videoPath: string, framesDir: string, ref: { width: number; height: number }, roi: Rect): { dark: number[]; ffmpegFrames: number; readFrames: number } {
  // PO D11／PIT-011：取樣前清空專用影格目錄，確認 PNG 數為 0，只讀本次 ffmpeg 產生的影格（清空或建立失敗即 FAIL）。
  try {
    rmSync(framesDir, { recursive: true, force: true });
    mkdirSync(framesDir, { recursive: true });
  } catch (e) {
    throw new Error('清空／建立影格目錄失敗：' + String((e as Error).message));
  }
  const leftover = readdirSync(framesDir).filter((n) => n.toLowerCase().endsWith('.png')).length;
  if (leftover !== 0) throw new Error(`清空影格目錄後仍有 ${leftover} 個 PNG，無法確保只讀本次影格`);
  const ff = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', videoPath, '-vf', `fps=${BLINK_FPS},scale=${ref.width}:${ref.height},crop=${roi.w}:${roi.h}:${roi.x}:${roi.y}`, join(framesDir, 'f%03d.png')], { encoding: 'utf8' });
  if (ff.status !== 0) throw new Error('ffmpeg 擷取影格失敗：' + String(ff.stderr).slice(0, 300));
  const files = readdirSync(framesDir).filter((n) => n.endsWith('.png')).sort();
  const ffmpegFrames = files.length; // 目錄剛清空，PNG 數即本次 ffmpeg 產生數
  const dark = files.map((n) => {
    const A = readPng(join(framesDir, n));
    return darkCount(join(framesDir, n), { x: 0, y: 0, w: A.width, h: A.height });
  });
  if (dark.length !== ffmpegFrames || ffmpegFrames === 0) throw new Error(`影格數不一致或為 0：ffmpeg 產生 ${ffmpegFrames}、實際讀取 ${dark.length}`);
  return { dark, ffmpegFrames, readFrames: dark.length };
}

const changedThreshold =(noise: number) => Math.max(0.0005, noise * 2);

// ---------------------------------------------------------------------------
// C1：14 個 VM 屬性逐一寫入
// ---------------------------------------------------------------------------

const C1_VALUES: Record<string, number | boolean> = {
  coreAnimIndex: 2,
  isSleeping: true,
  isHealthCritical: true,
  tailStateIndex: 3,
  eyelidExprIndex: 1,
  mouthExprIndex: 2,
  lookX: 0.5,
  lookY: -0.5,
  turnDir: 0.75,
  petTilt: -0.25,
  localMotionIndex: 1,
};

async function c1Inner(): Promise<void> {
  const dir = 'c1';
  const w = new LogcatWatcher();
  w.start();
  await sleep(500);
  const rows: Array<Record<string, unknown>> = [];
  let pre: { pid: number | null; loadOk: boolean };
  let noise: Awaited<ReturnType<typeof noiseFloor>>;
  let blink: Record<string, unknown> = {};
  let pidAfter: number | null = null;
  try {
    pre = await prepare(w, dir);
    const rawFrom = w.rawMark();
    noise = await noiseFloor(dir);
    const thr = changedThreshold(noise.maxFrac);
    for (const spec of VM_PROPERTIES) {
      if (spec.type === 'Trigger') continue;
      const base = shot(dir, `${spec.name}-0-before.png`);
      const value = C1_VALUES[spec.name]!;
      const r = await vmSet(w, spec.name, value, 'raw');
      await sleep(1200);
      const after = shot(dir, `${spec.name}-1-written.png`);
      const restoreVal = spec.type === 'Boolean' ? false : 0;
      const rr = await vmSet(w, spec.name, restoreVal, 'raw');
      await sleep(600);
      const d = diffFrac(abs(base), abs(after));
      rows.push({
        name: spec.name,
        type: spec.type,
        written: r.requested,
        readBack: r.readBack,
        readBackMatch: r.ok,
        restoreReadBack: rr.readBack,
        restoreOk: rr.ok,
        error: r.error ?? rr.error,
        screenDiffPct: pct(d),
        screenChanged: d > thr,
        screenshots: [base, after],
      });
    }
    // Trigger：blinkTrigger（畫面效果判定）。只比對貓頭部裁切區（眼眶收合僅影響此區）。
    // 先量頭部區 idle 雜訊底（6 張、兩兩最大差），再以 vmtrig count=220／intervalMs=150 連續觸發並同時連拍。
    // 頭部區（橫向舊像素 x1069-1380,y270-600，現改 artboard 換算）實測 idle 呼吸擺動雜訊達 19%，無法鑑別；眨眼只影響眼眶，故進一步縮至雙眼區（貓頭部內）。
    // 逐像素差異對呼吸位移（數 px）過敏，改以「雙眼區深色像素數（瞳孔）」判定：眨眼收合眼眶時瞳孔深色像素會明顯減少，與數 px 位移無關。
    // PO D8-2：判定區不寫死像素；以雙眼區 artboard 座標依 STAGE_RECT 換算（直向、橫向皆適用），超出截圖即 FAIL
    const head: Rect = roiPx('c1-eyeRoi', readPng(abs(noise.shots[0]!)), EYE_ROI_ARTBOARD);
    const base = shot(dir, 'blinkTrigger-0-before.png');
    // 螢幕錄影取樣（約 ${BLINK_FPS} fps）：adb screencap 單張約 1 秒，眨眼僅數百 ms，逐張連拍不可靠（見 README §5.5）。
    // 錄影起始後先靜止 BLINK_IDLE_SEC 秒（idle 取樣），再送 blinkTrigger，錄影結束後以 ffmpeg 僅裁切雙眼區並逐格計深色像素。
    const devVid = '/sdcard/shinuan_c1_blink.mp4';
    adb(['shell', `rm -f ${devVid}`], { allowFail: true });
    const rec = spawn(adbPath(), ['-s', serial(), 'shell', `screenrecord --time-limit ${BLINK_REC_SEC} ${devVid}`], { stdio: 'ignore' });
    await sleep(BLINK_IDLE_SEC * 1000);
    const trigTag = nextTag('s');
    const trigFrom = w.mark();
    sendCommand({ cmd: 'vmtrig', name: 'blinkTrigger', count: BLINK_TRIGGER_COUNT, intervalMs: 150, tag: trigTag });
    const trigEv = await w.waitFor((x) => x.event === 'VM_SET' && x.data.tag === trigTag, 45_000, trigFrom);
    const trig = trigEv.data as unknown as SetResult;
    await new Promise<void>((r) => {
      const t = setTimeout(r, BLINK_REC_SEC * 1000 + 15_000);
      rec.on('close', () => {
        clearTimeout(t);
        r();
      });
    });
    await sleep(1500);
    adb(['pull', devVid, join(OUT, dir, 'blink-record.mp4')], { timeoutMs: 120_000 });
    const imgRef = readPng(abs(noise.shots[0]!));
    const framesDir = join(OUT, dir, 'blink-frames');
    // 影片先縮放成與截圖相同尺寸，再依同一 ROI 裁切（ROI 仍由 artboard 座標換算）
    const blinkSample = sampleVideoDark(join(OUT, dir, 'blink-record.mp4'), framesDir, imgRef, head);
    const frameDark = blinkSample.dark;
    const frameFiles = frameDark.map((_, i) => i);
    const skip = Math.round(BLINK_FPS * 0.7); // 略過錄影起始的不穩定格
    const idleN = Math.round(BLINK_FPS * (BLINK_IDLE_SEC - 0.5)) - skip; // 觸發前 idle 格
    const idleDark = frameDark.slice(skip, skip + idleN);
    const burstDark = frameDark.slice(Math.round(BLINK_FPS * (BLINK_IDLE_SEC + 0.3)));
    const idleMin = Math.min(...idleDark);
    const idleMax = Math.max(...idleDark);
    const headNoise = idleMax - idleMin;
    const headThr = Math.max(1, headNoise * 2);
    await sleep(500);
    const dropMax = idleMin - Math.min(...burstDark); // 相對 idle 最小值的最大減少量（保守）
    const diffs = burstDark.map((d) => Math.abs(d - (idleMin + idleMax) / 2) / Math.max(1, (idleMin + idleMax) / 2));
    const headThrFinal = headThr;
    blink = {
      name: 'blinkTrigger',
      type: 'Trigger',
      triggerOk: trig.ok,
      error: trig.error,
      method: `vmtrig count=${BLINK_TRIGGER_COUNT} intervalMs=150；改以 screenrecord 錄影（${BLINK_REC_SEC} 秒，前 ${BLINK_IDLE_SEC} 秒靜止）＋ffmpeg ${BLINK_FPS}fps 裁切雙眼區逐格取樣（adb screencap 單張約 1 秒會漏掉數百 ms 的眨眼）；比對區＝貓雙眼區（artboard 座標 x305,y321,w414,h158 依 STAGE_RECT 換算；實際像素見 headRegion）的深色像素數（亮度<60）；idle 格取最小／最大；門檻＝max(1, 2×idle 範圍)；判定＝觸發後任一格相對 idle 最小值的減少量（dropMax）>門檻，判準與門檻公式不變`,
      headRegion: head,
      idleDarkCounts: idleDark,
      burstDarkCounts: burstDark,
      idleRangePx: headNoise,
      thresholdPx: headThrFinal,
      dropMaxPx: dropMax,
      maxDiffPct: pct(Math.max(...diffs)),
      noiseFloorPct: pct(noise.maxFrac),
      screenChanged: dropMax > headThrFinal,
      screenshots: [base],
      video: `${dir}/blink-record.mp4`,
      frames: frameFiles.length,
      ffmpegFrames: blinkSample.ffmpegFrames,
      readFrames: blinkSample.readFrames,
    };
    const raw = w.raw.slice(rawFrom);
    pidAfter = pidOf();
    const health = logHealth(raw, pre.pid, pidAfter);
    const numBool = rows;
    const allOk = pre.loadOk && numBool.length === 11 && numBool.every((r) => r.readBackMatch === true && r.restoreOk === true) && trig.ok && blink.screenChanged === true && health.unsupportedOperationException === 0 && health.crashFatal === 0 && health.pidSame;
    const result = {
      case: 'C1',
      verdict: allOk ? 'PASS（開發自測，不等於獨立 QA 驗收）' : 'FAIL／需人工判讀',
      loadOk: pre.loadOk,
      backend: 'experimental（由 LOAD_BEGIN 事件回報，見 env.json）',
      noiseFloorPct: pct(noise.maxFrac),
      changedThresholdPct: pct(thr),
      numberBooleanRows: numBool,
      trigger: blink,
      logcat: health,
      note: '畫面變化門檻＝max(0.05%, 2×idle 雜訊)；部分屬性（例如 lookX/lookY 微小位移）畫面差異可能低於門檻，以 screenChanged 欄位如實呈現，不影響讀回判定。',
    };
    writeJson(join(OUT, dir, 'result.json'), result);
    writeFileSync(join(OUT, dir, 'logcat-full.txt'), raw.join('\n'));
    writeFileSync(join(OUT, dir, 'table.md'), ['| 名稱 | 型別 | 寫入值 | 讀回值 | 讀回一致 | 畫面差異% | 畫面變化 |', '| --- | --- | --- | --- | --- | --- | --- |', ...numBool.map((r) => `| ${r.name} | ${r.type} | ${String(r.written)} | ${String(r.readBack)} | ${r.readBackMatch} | ${r.screenDiffPct} | ${r.screenChanged} |`), `| blinkTrigger | Trigger | trigger | （無讀回，畫面判定） | ${trig.ok} | ${blink.maxDiffPct} | ${blink.screenChanged} |`].join('\n') + '\n');
    console.log(JSON.stringify({ verdict: result.verdict, logcat: health, rows: numBool.map((r) => [r.name, r.written, r.readBack, r.readBackMatch, r.screenDiffPct, r.screenChanged]), blink: [blink.maxDiffPct, blink.screenChanged] }, null, 1));
  } finally {
    w.stop();
  }
}

// ---------------------------------------------------------------------------
// C4：動作（coreAnimIndex／tailStateIndex）
// ---------------------------------------------------------------------------

async function c4Inner(): Promise<void> {
  const dir = 'c4';
  const w = new LogcatWatcher();
  w.start();
  await sleep(500);
  try {
    const pre = await prepare(w, dir);
    const rawFrom = w.rawMark();
    await vmSet(w, 'coreAnimIndex', 0, 'host');
    await sleep(1500);
    const noise = await noiseFloor(dir);
    const thr = changedThreshold(noise.maxFrac);

    // 1) coreAnimIndex 0..5 × 3 輪（相鄰寫入值不同，且 5→0 亦為切換）
    const rounds: Array<Record<string, unknown>> = [];
    // 根因（R2 B1）：舊法以「單張截圖 vs 前一動作單張截圖」比對，各動作為循環動畫，單張差異取決於取樣當下的動畫相位，
    // 相位相近時（如 index 0/1/5 與其前一動作）低於雜訊門檻而偶發判為未變化。
    // 修正（不放寬門檻）：每個動作 burst 取樣 BURST_N 張，與前一動作 burst 的「全部兩兩組合」取最小差異；
    // 最小兩兩差異仍 > 原門檻 max(0.05%, 2×idle 雜訊) 才算畫面確實切換（比單張比對更嚴格，且與動畫相位無關）。
    const BURST_N = 5;
    const takeBurst = async (name: string): Promise<string[]> => {
      const out: string[] = [];
      for (let k = 0; k < BURST_N; k++) {
        out.push(shot(dir, `${name}-b${k}.png`));
        await sleep(250);
      }
      return out;
    };
    const roiImg = readPng(abs(noise.shots[0]!));
    // PO D6：移除 R5 實驗性核心 ROI，恢復全畫面比對
    const roiDiff = (a: string, b: string) => diffFrac(a, b);
    const minPairDiff = (A: string[], B: string[]): number => {
      let m = Number.POSITIVE_INFINITY;
      for (const a of A) for (const b of B) m = Math.min(m, roiDiff(abs(a), abs(b)));
      return m;
    };
    // 門檻（同一統計量的虛無假設）：在 idle 連續取兩組 burst，以相同的「最小兩兩差異」量測 idle 對 idle；
    // 門檻＝max(0.05%, 2×該值)，與原公式 max(0.05%, 2×idle 雜訊) 同形，只是雜訊量測改為與受測統計量一致
    // （單次 3 張截圖的雜訊會受取樣當下呼吸/眨眼相位影響而在 0.15%～1.9% 間浮動，導致門檻不穩定）。
    await vmSet(w, 'coreAnimIndex', 0, 'host');
    await sleep(1500);
    const idleA = await takeBurst('noise-burst-a');
    await sleep(800);
    const idleB = await takeBurst('noise-burst-b');
    // R3 B1：最小值會低估 idle 雜訊；改取 idle 對 idle 全部兩兩差異（A×B 25 組＋A、B 各自組內 10 組）的「最大值」作為雜訊上界，
    // 再乘安全係數 1.2（下限 0.05%，PO D4）。小於此上界的切換結果不會進入 PASS。
    const pairDiffs = (A: string[], B: string[]): number[] => {
      const out: number[] = [];
      for (const a of A) for (const b of B) out.push(roiDiff(abs(a), abs(b)));
      return out;
    };
    const withinDiffs = (A: string[]): number[] => {
      const out: number[] = [];
      for (let x = 0; x < A.length; x++) for (let y = x + 1; y < A.length; y++) out.push(roiDiff(abs(A[x]!), abs(A[y]!)));
      return out;
    };
    const nullAll = [...pairDiffs(idleA, idleB), ...withinDiffs(idleA), ...withinDiffs(idleB)];
    const nullPair = Math.min(...nullAll);
    const nullMax = Math.max(...nullAll);
    const thrBurst = Math.max(0.0005, nullMax * 1.2);
    // 第 1 輪 index 0 的前一狀態：先前已寫 0（idle），重寫 0 並非切換；故先切到 5（非 idle）取 burst 作為「前一動作」，
    // 使 3 輪 × 6 動作的每次寫入都是相鄰值不同的真正切換（不放寬門檻）。
    await vmSet(w, 'coreAnimIndex', 5, 'host');
    await sleep(1800);
    let prevBurst = await takeBurst('core-pre-i5');
    for (let round = 1; round <= 3; round++) {
      for (let i = 0; i <= 5; i++) {
        const r = await vmSet(w, 'coreAnimIndex', i, 'host');
        await sleep(1800);
        const bst = await takeBurst(`core-r${round}-i${i}`);
        const s = bst[0]!;
        const d = minPairDiff(prevBurst, bst);
        prevBurst = bst;
        const idleRef = i === 0 ? null : abs(`${dir}/core-r${round}-i0-b0.png`);
        rounds.push({
          round,
          index: i,
          written: r.applied,
          readBack: r.readBack,
          readBackMatch: r.ok,
          diffVsPrevPct: pct(d),
          diffVsIdleOfRoundPct: idleRef ? pct(roiDiff(idleRef, abs(s))) : null,
          screenChanged: d > thrBurst,
          screenshot: s,
        });
      }
    }

    // 2) 非法／保留值：先切到 sleep(3)，宿主 host 模式寫入 6、14、-1 後應回退 idle(0)
    const invalid: Array<Record<string, unknown>> = [];
    for (const v of [6, 14, -1]) {
      await vmSet(w, 'coreAnimIndex', 3, 'host');
      await sleep(1800);
      const before = shot(dir, `invalid-${v}-0-sleep.png`);
      const r = await vmSet(w, 'coreAnimIndex', v, 'host');
      await sleep(1800);
      const after = shot(dir, `invalid-${v}-1-after.png`);
      const idleRef = abs(`${dir}/core-r1-i0-b0.png`);
      invalid.push({
        value: v,
        mode: 'host',
        requested: r.requested,
        applied: r.applied,
        rule: r.rule,
        readBack: r.readBack,
        fallbackToIdle: r.readBack === 0 && r.rule === 'fallback-idle(0)',
        diffVsSleepPct: pct(diffFrac(abs(before), abs(after))),
        diffVsIdleRefPct: pct(diffFrac(idleRef, abs(after))),
        screenshots: [before, after],
      });
    }
    // 對照：raw 模式（不經宿主正規化）直接把 Runtime 寫入非法值，只記錄實際行為（不 crash）
    const rawInvalid: Array<Record<string, unknown>> = [];
    for (const v of [6, 14, -1]) {
      const r = await vmSet(w, 'coreAnimIndex', v, 'raw');
      await sleep(1500);
      const s = shot(dir, `invalid-raw-${v}.png`);
      rawInvalid.push({ value: v, mode: 'raw', readBack: r.readBack, ok: r.ok, error: r.error, screenshot: s, pidAlive: pidOf() !== null });
    }
    await vmSet(w, 'coreAnimIndex', 0, 'host');

    // 3) tailStateIndex 0..7 與主動作平行：主動作固定為 walk(1)
    await vmSet(w, 'coreAnimIndex', 1, 'host');
    await sleep(1500);
    const tails: Array<Record<string, unknown>> = [];
    let prevTail = shot(dir, 'tail-base-walk.png');
    for (let t = 0; t <= 7; t++) {
      const r = await vmSet(w, 'tailStateIndex', t, 'raw');
      await sleep(1500);
      const s = shot(dir, `tail-${t}.png`);
      const main = await vmGet(w, 'coreAnimIndex');
      tails.push({ tailStateIndex: t, readBack: r.readBack, readBackMatch: r.ok, coreAnimIndexStill: main, mainUnaffected: main === 1, diffVsPrevPct: pct(diffFrac(abs(prevTail), abs(s))), screenshot: s });
      prevTail = s;
    }
    await vmSet(w, 'tailStateIndex', 0, 'raw');
    await vmSet(w, 'coreAnimIndex', 0, 'host');

    const raw = w.raw.slice(rawFrom);
    const health = logHealth(raw, pre.pid, pidOf());
    const coreOk = rounds.length === 18 && rounds.every((r) => r.readBackMatch === true);
    const coreVisible = rounds.every((r) => r.screenChanged === true);
    // PO D6：顯著動作 index 2/3/4（3 輪共 9/9）必過自動視覺；index 0/1/5 僅歸檔截圖與差異數值供目視佐證，不阻擋
    const significantRuns = rounds.filter((r) => [2, 3, 4].includes(r.index as number));
    const coreSignificantVisual9of9 = significantRuns.length === 9 && significantRuns.every((r) => r.screenChanged === true);
    const invalidOk = invalid.every((r) => r.fallbackToIdle === true);
    const tailOk = tails.length === 8 && tails.every((r) => r.readBackMatch === true && r.mainUnaffected === true);
    const verdict = pre.loadOk && coreOk && coreSignificantVisual9of9 && invalidOk && tailOk && health.crashFatal === 0 && health.unsupportedOperationException === 0 && health.pidSame;
    const result = {
      case: 'C4',
      verdict: verdict ? 'PASS（開發自測，不等於獨立 QA 驗收）' : 'FAIL／需人工判讀',
      coreReadBack18of18: coreOk,
      coreSignificantVisual9of9,
      coreAllScreenChanged18of18: coreVisible,
      visualCriterionNote: 'PO D6：PASS 需 18/18 讀回＋顯著動作 coreAnimIndex 2/3/4（3 輪共 9/9）自動視覺 > burstThresholdPct；coreAnimIndex 0/1/5 因直向 idle 呼吸／頭部微擺幅度高於動作差，僅歸檔 burst 截圖並記錄 diffVsPrevPct 供目視佐證，不納入自動像素門檻阻擋項',
      noiseFloorPct: pct(noise.maxFrac),
      changedThresholdPct: pct(thr),
      burstScope: { region: '全畫面', imageSize: { w: roiImg.width, h: roiImg.height }, note: '45 組 idle 上界 × 1.2（PO D4／D6）；共用 changedThreshold 不變（noise×2）' },
      burstNullMinPairPct: pct(nullPair),
      burstNullMaxPairPct: pct(nullMax),
      burstMinChangedDiffPct: pct(Math.min(...rounds.map((r) => Number(r.diffVsPrevPct) / 100))),
      burstThresholdPct: pct(thrBurst),
      burstMethod: `全畫面每動作 ${BURST_N} 張 burst，與前一動作 burst 的全部兩兩組合取最小差異 > burstThresholdPct（idle 對 idle 全部兩兩差異［A×B＋組內］的最大值之 1.2 倍，下限 0.05%）`,
      statechangeEvent: 'UNAVAILABLE：@rive-app/react-native 0.5.18 的 JS API 無 statechange 事件，改以讀回值＋像素差異＋截圖佐證',
      coreAnimIndexRuns: rounds,
      invalidHost: invalid,
      invalidRawRuntimeBehavior: rawInvalid,
      tailStateIndex: tails,
      logcat: health,
    };
    writeJson(join(OUT, dir, 'result.json'), result);
    writeFileSync(join(OUT, dir, 'logcat-full.txt'), raw.join('\n'));
    console.log(JSON.stringify({ verdict: result.verdict, coreOk, coreSignificantVisual9of9, coreVisible, invalid: invalid.map((r) => [r.value, r.readBack, r.fallbackToIdle]), tails: tails.map((r) => [r.tailStateIndex, r.readBack, r.mainUnaffected, r.diffVsPrevPct]), core: rounds.map((r) => [r.round, r.index, r.readBack, r.diffVsPrevPct, r.screenChanged]), logcat: health }, null, 1));
  } finally {
    w.stop();
  }
}

// ---------------------------------------------------------------------------
// C6：觸控與手勢
// ---------------------------------------------------------------------------

function inputSwipe(x1: number, y1: number, x2: number, y2: number, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const p = spawn(adbPath(), ['-s', serial(), 'shell', `input swipe ${Math.round(x1)} ${Math.round(y1)} ${Math.round(x2)} ${Math.round(y2)} ${ms}`], { stdio: 'ignore' });
    p.on('close', () => resolve());
  });
}

function touchWrites(w: LogcatWatcher, from: number): Array<Record<string, unknown>> {
  return w.events
    .slice(from)
    .filter((e) => e.event === 'TOUCH_WRITE')
    .map((e) => e.data);
}

type Write = { name: string; requested: number | null; applied: number | null; rule: string | null; readBack: number | null; ok: boolean };
function flatWrites(evs: Array<Record<string, unknown>>): Write[] {
  return evs.flatMap((e) => (e.writes as Write[]) ?? []);
}

async function c6Inner(): Promise<void> {
  const dir = 'c6';
  const w = new LogcatWatcher();
  w.start();
  await sleep(500);
  try {
    const pre = await prepare(w, dir);
    if (!stage) throw new Error('未取得 STAGE_RECT，無法換算觸控座標');
    const rawFrom = w.rawMark();
    const cx = stage.x + stage.w / 2;
    const cy = stage.y + stage.h / 2;
    const noise = await noiseFloor(dir);
    const thr = changedThreshold(noise.maxFrac);
    const base = shot(dir, 'base.png');
    // D3：貓頭部 ROI（與 C1 同一區）；水平拖曳可用全舞台或頭部 ROI 任一達門檻；眨眼用雙眼區深色像素數
    // PO D8-2：判定區以 artboard 座標依 STAGE_RECT 換算，不寫死像素；超出截圖／面積 0 即 FAIL
    const baseImg = readPng(abs(base));
    const headRoi: Rect = roiPx('c6-headRoi', baseImg, HEAD_ROI_ARTBOARD);
    const eyeRoi: Rect = roiPx('c6-eyeRoi', baseImg, EYE_ROI_ARTBOARD);
    const roiNoise = Math.max(
      diffFrac(abs(noise.shots[0]!), abs(noise.shots[1]!), 24, headRoi),
      diffFrac(abs(noise.shots[1]!), abs(noise.shots[2]!), 24, headRoi),
      diffFrac(abs(noise.shots[0]!), abs(noise.shots[2]!), 24, headRoi),
    );
    const roiThr = changedThreshold(roiNoise);
    const idleShots: string[] = [];
    for (let i = 0; i < 6; i++) {
      idleShots.push(shot(dir, `tap-idle-${i}.png`));
      await sleep(250);
    }
    const idleCx = idleShots.map((s) => darkCentroidX(abs(s), eyeRoi));
    const idleCxMean = idleCx.reduce((a, b) => a + b, 0) / idleCx.length;
    const cxThr = Math.max(1, (Math.max(...idleCx) - Math.min(...idleCx)) * 2);

    // 1) 點擊（舞台中心）：預期觸發 blinkTrigger。PO D10：改與 C1 相同的 screenrecord＋ffmpeg 逐格取樣。
    // 錄影順序：先錄「idle 靜止段＋整段點擊」並結束，再開始 c6 全程錄影（拖曳段），兩支不同時進行。
    const tapVid = '/sdcard/shinuan_c6_tap.mp4';
    adb(['shell', `rm -f ${tapVid}`], { allowFail: true });
    const tapRec = spawn(adbPath(), ['-s', serial(), 'shell', `screenrecord --time-limit ${TAP_REC_SEC} ${tapVid}`], { stdio: 'ignore' });
    await sleep(BLINK_IDLE_SEC * 1000);
    let from = w.mark();
    // 連續 60 次點擊（間隔約 150ms，由裝置端 shell 迴圈送出，每次點擊皆走 tap → blinkTrigger）
    const tx = Math.round(cx);
    const ty = Math.round(cy);
    const tapper = spawn(adbPath(), ['-s', serial(), 'shell', `i=0; while [ $i -lt 60 ]; do input tap ${tx} ${ty}; sleep 0.15; i=$((i+1)); done`], { stdio: 'ignore' });
    await new Promise<void>((r) => {
      tapper.on('close', () => r());
      setTimeout(r, 60_000);
    });
    await sleep(500);
    const tapEv = touchWrites(w, from);
    await new Promise<void>((r) => {
      const t = setTimeout(r, TAP_REC_SEC * 1000 + 15_000);
      tapRec.on('close', () => {
        clearTimeout(t);
        r();
      });
    });
    await sleep(1500);
    adb(['pull', tapVid, join(OUT, dir, 'tap-record.mp4')], { timeoutMs: 120_000 });
    const tapSample = sampleVideoDark(join(OUT, dir, 'tap-record.mp4'), join(OUT, dir, 'tap-frames'), baseImg, eyeRoi);
    const tapDarkAll = tapSample.dark;
    const tSkip = Math.round(BLINK_FPS * 0.7);
    const tIdleN = Math.round(BLINK_FPS * (BLINK_IDLE_SEC - 0.5)) - tSkip;
    const idleDark = tapDarkAll.slice(tSkip, tSkip + tIdleN); // idle 與點擊取自同一支錄影
    const tapDark = tapDarkAll.slice(Math.round(BLINK_FPS * (BLINK_IDLE_SEC + 0.3)));
    const idleMin = Math.min(...idleDark);
    const eyeThr = Math.max(1, (Math.max(...idleDark) - idleMin) * 2);
    const tapDrop = idleMin - Math.min(...tapDark);
    const tap = {
      events: tapEv,
      blinkTriggered: flatWrites(tapEv).some((x) => x.name === 'blinkTrigger' && x.ok),
      method: `D3／D8／D10：screenrecord 錄影（${TAP_REC_SEC} 秒；前 ${BLINK_IDLE_SEC} 秒靜止後連續 60 次點擊）＋ffmpeg ${BLINK_FPS}fps 逐格取樣（與 C1 共用 sampleVideoDark）；雙眼區 ROI（artboard 座標 x305,y321,w414,h158 依 STAGE_RECT 換算，實際像素見 eyeRoi）深色像素數；idle 與點擊取自同一支錄影；門檻＝max(1,2×idle 範圍)；判定＝點擊後任一格相對 idle 最小值最大減少量>門檻`,
      eyeRoi,
      recordSec: TAP_REC_SEC,
      idleRangePx: Math.max(...idleDark) - idleMin,
      idleDarkCounts: idleDark,
      burstDarkCounts: tapDark,
      thresholdPx: eyeThr,
      dropMaxPx: tapDrop,
      screenChanged: tapDrop > eyeThr,
      video: `${dir}/tap-record.mp4`,
      frames: tapDarkAll.length,
      ffmpegFrames: tapSample.ffmpegFrames,
      readFrames: tapSample.readFrames,
    };

    // 螢幕錄影（背景，拖曳段；與點擊錄影依序、不重疊）
    const devVideo = '/sdcard/shinuan_c6.mp4';
    const rec = spawn(adbPath(), ['-s', serial(), 'shell', `screenrecord --time-limit 170 ${devVideo}`], { stdio: 'ignore' });

    // 2) 拖曳：每段在拖曳進行中連拍，結束後再拍一張
    const drags: Array<Record<string, unknown>> = [];
    const defs: Array<{ name: string; dx: number; dy: number; expectClamp: boolean }> = [
      { name: 'right-in-range', dx: 0.15, dy: 0, expectClamp: false },
      { name: 'left-in-range', dx: -0.15, dy: 0, expectClamp: false },
      { name: 'down-in-range', dx: 0, dy: 0.12, expectClamp: false },
      { name: 'up-in-range', dx: 0, dy: -0.12, expectClamp: false },
      { name: 'right-overshoot', dx: 0.45, dy: 0, expectClamp: true },
      { name: 'left-overshoot', dx: -0.45, dy: 0, expectClamp: true },
    ];
    for (const d of defs) {
      from = w.mark();
      const sw = inputSwipe(cx, cy, cx + d.dx * stage.w, cy + d.dy * stage.h, 4500);
      await sleep(900);
      const mid = [shot(dir, `drag-${d.name}-mid0.png`)];
      await sleep(400);
      mid.push(shot(dir, `drag-${d.name}-mid1.png`));
      mid.push(shot(dir, `drag-${d.name}-mid2.png`)); // 拖曳拉長為 4.5 秒並多取 1 張中段截圖：單張 screencap 約 1 秒，增加取樣覆蓋，判準與門檻不變
      await sw;
      await sleep(900);
      const end = shot(dir, `drag-${d.name}-end.png`);
      const evs = touchWrites(w, from);
      const ws = flatWrites(evs);
      const maxAbs = (n: string) => Math.max(0, ...ws.filter((x) => x.name === n && x.applied !== null).map((x) => Math.abs(x.applied!)));
      const maxReq = (n: string) => Math.max(0, ...ws.filter((x) => x.name === n && x.requested !== null).map((x) => Math.abs(x.requested!)));
      const clampHits = ws.filter((x) => x.rule === 'clamp[-1,1]').length;
      const middiffs = mid.map((m) => diffFrac(abs(base), abs(m)));
      const roiDiffs = mid.map((m) => diffFrac(abs(base), abs(m), 24, headRoi));
      const horizontal = d.dx !== 0 && d.dy === 0;
      const fullChanged = Math.max(...middiffs) > thr;
      const cxShifts = [...mid, end].map((m) => Math.abs(darkCentroidX(abs(m), eyeRoi) - idleCxMean));
      const cxShiftMax = Math.max(0, ...cxShifts.filter((v) => !Number.isNaN(v)));
      const roiChanged = Math.max(...roiDiffs) > roiThr || cxShiftMax > cxThr;
      drags.push({
        horizontal,
        gatedByVisible: horizontal,
        fullStageChanged: fullChanged,
        headRoiChanged: roiChanged,
        headRoiDiffPct: roiDiffs.map(pct),
        eyeCentroidShiftPxMax: Number(cxShiftMax.toFixed(2)),
        eyeCentroidThresholdPx: Number(cxThr.toFixed(2)),
        headRoiThresholdPct: pct(roiThr),
        name: d.name,
        writes: ws.length,
        readBackAllOk: ws.length > 0 && ws.every((x) => x.ok),
        maxAbsRequested: { lookX: maxReq('lookX'), lookY: maxReq('lookY'), petTilt: maxReq('petTilt'), turnDir: maxReq('turnDir') },
        maxAbsApplied: { lookX: maxAbs('lookX'), lookY: maxAbs('lookY'), petTilt: maxAbs('petTilt'), turnDir: maxAbs('turnDir') },
        withinContract: ws.every((x) => x.applied === null || Math.abs(x.applied) <= 1),
        clampHits,
        clampExpectedAndHit: d.expectClamp ? clampHits > 0 : null,
        midDiffPct: middiffs.map(pct),
        screenChanged: fullChanged || roiChanged,
        screenshots: [...mid, end],
        sampleEvents: evs.slice(0, 2).concat(evs.slice(-2)),
      });
    }

    // 3) 超界輸入（直接寫入，host 模式）：必須 clamp 至 [-1,1]
    const direct: SetResult[] = [];
    for (const [n, v] of [['lookX', 5], ['lookX', -5], ['lookY', 3], ['lookY', -3], ['turnDir', 9], ['turnDir', -9], ['petTilt', 2], ['petTilt', -2]] as Array<[string, number]>) {
      direct.push(await vmSet(w, n, v, 'host'));
    }
    await sleep(800);
    const clampShot = shot(dir, 'clamp-direct.png');
    for (const n of ['lookX', 'lookY', 'turnDir', 'petTilt']) await vmSet(w, n, 0, 'host');

    await sleep(500);
    adb(['shell', 'pkill -2 screenrecord'], { allowFail: true }); // 正常結束錄影（SIGINT）以寫出完整 mp4
    await new Promise<void>((r) => {
      rec.on('close', () => r());
      setTimeout(r, 20_000);
    });
    let video: string | null = null;
    try {
      adb(['pull', devVideo, join(OUT, dir, 'c6-screenrecord.mp4')], { timeoutMs: 120_000 });
      video = `${dir}/c6-screenrecord.mp4`;
    } catch (e) {
      video = `UNAVAILABLE：${String(e).slice(0, 120)}`;
    }

    const raw = w.raw.slice(rawFrom);
    const health = logHealth(raw, pre.pid, pidOf());
    const directOk = direct.every((r) => r.ok && typeof r.readBack === 'number' && Math.abs(r.readBack) === 1 && r.rule === 'clamp[-1,1]');
    const dragOk = drags.every((d) => d.readBackAllOk === true && d.withinContract === true && (d.clampExpectedAndHit === null || d.clampExpectedAndHit === true));
    // D3：僅水平拖曳（lookX/petTilt/turnDir）的畫面位移為必要條件；純垂直（lookY）改以讀回一致＋clamp＋錄影佐證
    const hDrags = drags.filter((d) => d.horizontal === true);
    const dragVisible = hDrags.filter((d) => d.screenChanged === true).length;
    const verdict = pre.loadOk && tap.blinkTriggered && tap.screenChanged && dragVisible === hDrags.length && dragOk && directOk && health.crashFatal === 0 && health.unsupportedOperationException === 0 && health.pidSame;
    const result = {
      case: 'C6',
      verdict: verdict ? 'PASS（開發自測，不等於獨立 QA 驗收）' : 'FAIL／需人工判讀',
      stageRectPx: stage,
      conversion: '宿主換算：lookX/lookY=（觸點-舞台中心）/（舞台寬或高/4）；petTilt=turnDir=（觸點水平位移）/（舞台寬/4）；點擊（<24px、<600ms）觸發 blinkTrigger；放開時 lookX/lookY/petTilt/turnDir 歸 0；寫入前一律 hostNormalize（clamp [-1,1]）',
      noiseFloorPct: pct(noise.maxFrac),
      changedThresholdPct: pct(thr),
      tap,
      drags,
      dragsWithVisibleChange: `${dragVisible}/${hDrags.length}（水平拖曳必要條件；垂直拖曳不計入）`,
      lookYNote: 'D3：.riv lookY 動畫位移幅度極小，純垂直拖曳不以全畫面像素差作 PASS 條件，改以讀回一致＋clamp[-1,1]＋c6-screenrecord.mp4 認定；供後續資產優化。',
      directOutOfRange: direct,
      clampShot,
      video,
      logcat: health,
    };
    writeJson(join(OUT, dir, 'result.json'), result);
    writeFileSync(join(OUT, dir, 'logcat-full.txt'), raw.join('\n'));
    console.log(JSON.stringify({ verdict: result.verdict, tap: [tap.blinkTriggered, tap.idleRangePx, tap.dropMaxPx, tap.thresholdPx, tap.screenChanged], drags: drags.map((d) => [d.name, d.writes, d.readBackAllOk, d.maxAbsRequested, d.maxAbsApplied, d.clampHits, d.midDiffPct, d.screenChanged]), direct: direct.map((r) => [r.name, r.requested, r.applied, r.readBack, r.rule]), video, logcat: health }, null, 1));
  } finally {
    w.stop();
  }
}

// ---------------------------------------------------------------------------
// slots17：以正式 shinuan_cat_core.riv 在 SpikeC 實機驗證 33 槽「可見換圖」（子命令名 slots17 沿用）
// ---------------------------------------------------------------------------

async function slots17Inner(): Promise<void> {
  const dir = 'slots17';
  const w = new LogcatWatcher();
  w.start();
  await sleep(500);
  try {
    adb(['shell', `am force-stop ${PACKAGE}`], { allowFail: true });
    await sleep(1000);
    adb(['shell', `am start -n ${PACKAGE}/.MainActivity`], { allowFail: true });
    await sleep(9000);
    sendCommand({ cmd: 'spikec-mode' });
    await sleep(2000);
    const pidBefore = pidOf();
    const shots: Record<string, string> = {};
    const per: Record<string, unknown> = {};
    const loadEvents = async (name: string, params: Parameters<typeof loadAndWait>[1]) => {
      const r = await loadAndWait(w, params);
      await sleep(3000);
      const s = shot(dir, `${name}.png`);
      shots[name] = s;
      const rawSlice = w.raw.slice(r.rawFrom);
      const registered = rawSlice.map((l) => /AssetLoader.*Image '([^']+)' registered/.exec(l)?.[1]).filter((x): x is string => !!x);
      const decodeFail = rawSlice.filter((l) => /Failed to decode image|decodeToRGBA returned null|Failed to (load|update) asset/.test(l)).length;
      const summary = r.events.find((e: SpikeEvent) => e.event === 'SLOT_SUMMARY')?.data ?? null;
      per[name] = { summary, registeredCount: registered.length, uniqueRegistered: new Set(registered).size, registered, decodeFailures: decodeFail, fileLoad: r.fileOk.event, viewReady: r.ready?.event ?? null };
    };
    // 負向對照：鍵值為資產名稱（33 張註冊但畫面不套用），作為「未換圖」基準
    await loadEvents('name-keys-no-apply', { variant: 'cream_tabby', keyMode: 'name' });
    // D8-3：取得 STAGE_RECT 並檢核截圖方向（須直向）與舞台區域在截圖內
    const rectFrom = w.mark();
    sendCommand({ cmd: 'rect', tag: nextTag('r') });
    const rectEv = await w.waitFor((e) => e.event === 'STAGE_RECT', 8000, rectFrom).catch(() => null);
    if (rectEv) stage = { x: Number(rectEv.data.x), y: Number(rectEv.data.y), w: Number(rectEv.data.w), h: Number(rectEv.data.h) };
    checkLayout(dir);
    for (const v of VARIANT_IDS) await loadEvents(`unique-${v}`, { variant: v });
    const noApply = abs(shots['name-keys-no-apply']!);
    const diffs = Object.fromEntries(VARIANT_IDS.map((v) => [v, pct(diffFrac(noApply, abs(shots[`unique-${v}`]!)))]));
    const variantDiffs = { cream_vs_blue_gold: pct(diffFrac(abs(shots['unique-cream_tabby']!), abs(shots['unique-hetero_blue_gold']!))), cream_vs_tortoiseshell: pct(diffFrac(abs(shots['unique-cream_tabby']!), abs(shots['unique-tortoiseshell']!))) };
    const raw = w.raw;
    const health = logHealth(raw, pidBefore, pidOf());
    const allSlotsOk = VARIANT_IDS.every((v) => {
      const p = per[`unique-${v}`] as { registeredCount: number; uniqueRegistered: number; decodeFailures: number; summary: { loaded?: number; rivShaOk?: boolean } | null };
      return p.uniqueRegistered === INJECT_SLOT_NAMES.length && p.decodeFailures === 0 && p.summary?.loaded === INJECT_SLOT_NAMES.length && p.summary?.rivShaOk === true;
    });
    const visible = VARIANT_IDS.every((v) => (diffs[v] as number) > 1);
    const result = {
      case: 'slots17',
      verdict: allSlotsOk && visible && health.crashFatal === 0 ? 'PASS（開發自測，不等於獨立 QA 驗收）' : 'FAIL／需人工判讀',
      logcatAllSlots: allSlotsOk,
      visibleSwapVsNoApplyBaselineDiffPct: diffs,
      variantToVariantDiffPct: variantDiffs,
      perLoad: per,
      screenshots: shots,
      logcat: health,
    };
    writeJson(join(OUT, dir, 'result.json'), result);
    writeFileSync(join(OUT, dir, 'logcat-full.txt'), raw.join('\n'));
    console.log(JSON.stringify({ verdict: result.verdict, allSlotsOk, diffs, variantDiffs, health }, null, 1));
  } finally {
    w.stop();
  }
}

// PO D8：C1／C4／C6／slots17 開跑前暫鎖直向，結束（含失敗）還原；判定區 fail-fast
export const c1 = (): Promise<void> => guarded('c1', c1Inner);
export const c4 = (): Promise<void> => guarded('c4', c4Inner);
export const c6 = (): Promise<void> => guarded('c6', c6Inner);
export const slots17 = (): Promise<void> => guarded('slots17', slots17Inner);
