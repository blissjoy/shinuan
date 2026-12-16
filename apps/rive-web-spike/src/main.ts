/**
 * SHINUAN-SPIKE-RIVE-WEB 驗證頁。
 * 只透過 `@shinuan/cat-rive-web` 載入 `.riv`；本檔僅負責頁面、控制面板、URL 參數與量測，不含轉接邏輯。
 */

import wasmUrl from '@rive-app/webgl2/rive.wasm?url';
import runtimePackage from '@rive-app/webgl2/package.json';
import { CAT_MAIN_VM_PROPERTIES, mapViewModelToRiveInputs, type CatMainSMInputs } from '@shinuan/cat-rive-bridge';
import {
  createCatRiveWeb,
  type CatRiveDiagnostics,
  type CatRiveWebHandle,
  parseRivManifest,
  verifyRivAgainstManifest,
  type SlotImageSet,
  type VmWriteResult,
} from '@shinuan/cat-rive-web';

type InputWriteResult = VmWriteResult;
import { loadModeA, loadModeB, loadModeRaw, type InjectMode, type SlotSourceTimings } from './slot-sources';
import { VARIANTS, getVariant } from './variants';

type ViewModelArg = Parameters<typeof mapViewModelToRiveInputs>[0];
type LocalArg = NonNullable<Parameters<typeof mapViewModelToRiveInputs>[1]>;

const CORE_ANIM_NAMES = ['idle', 'walk', 'sit', 'sleep', 'eat', 'pet'] as const;

const params = new URLSearchParams(location.search);
const variantId = params.get('variant') ?? VARIANTS[0]!.id;
const mode: InjectMode = params.get('mode') === 'B' ? 'B' : params.get('mode') === 'RAW' ? 'RAW' : 'A';
const skipSlots = new Set((params.get('skipSlot') ?? '').split(',').map((s) => s.trim()).filter(Boolean));
const corruptSlots = new Set((params.get('corruptSlot') ?? '').split(',').map((x) => x.trim()).filter(Boolean));
const fallbackTransparent = params.get('fallback') === '1';
const resolution: 512 | 1024 = params.get('res') === '1024' ? 1024 : 512;
const preserve = params.get('preserve') === '1';
const noPanel = params.get('panel') === '0';
const sizeParam = Number(params.get('size') ?? '512');
if (Number.isFinite(sizeParam) && sizeParam >= 64) {
  for (const id of ['stage', 'cat']) {
    const el = document.getElementById(id)!;
    el.style.width = `${sizeParam}px`;
    el.style.height = `${sizeParam}px`;
  }
}
const bg = params.get('bg');
if (bg) document.getElementById('stage')!.style.background = `#${bg.replace('#', '')}`;

const state: { -readonly [K in keyof CatMainSMInputs]: CatMainSMInputs[K] } = {
  coreAnimIndex: 0,
  isSleeping: false,
  isHealthCritical: false,
  tailStateIndex: 0,
  eyelidExprIndex: 0,
  mouthExprIndex: 0,
  blinkTrigger: false,
  lookX: 0,
  lookY: 0,
  turnDir: 0,
  petTilt: 0,
  localMotionIndex: 0,
};

function readParamInto(): void {
  for (const spec of CAT_MAIN_VM_PROPERTIES) {
    const raw = params.get(spec.name);
    if (raw === null) continue;
    const key = spec.name as keyof CatMainSMInputs;
    if (spec.type === 'Number') (state as Record<string, unknown>)[key] = Number(raw);
    else (state as Record<string, unknown>)[key] = raw === '1' || raw === 'true';
  }
}
readParamInto();

// --- 錯誤與主控台收集（供 e2e 與持續運作斷言） ---
const pageErrors: string[] = [];
window.addEventListener('error', (e) => pageErrors.push(`error: ${e.message}`));
window.addEventListener('unhandledrejection', (e) => pageErrors.push(`unhandledrejection: ${String(e.reason)}`));
const origError = console.error.bind(console);
console.error = (...a: unknown[]) => {
  pageErrors.push(`console.error: ${a.map(String).join(' ')}`);
  origError(...a);
};

// --- 量測 ---
interface LoadMetrics {
  readonly navigationToScriptMs: number;
  readonly rivFetchMs: number;
  readonly slotSource: SlotSourceTimings;
  /** `createCatRiveWeb` 從呼叫到 `onLoad`（含 wasm 初始化、解碼 17 張圖、解析 .riv）。 */
  readonly riveLoadMs: number;
  /** 自 `createCatRiveWeb` 呼叫起算，到第一次 `onAdvance`（首幀）。 */
  readonly firstAdvanceMs: number | null;
  /** 自頁面導覽起算，到第一次 `onAdvance`。 */
  readonly firstAdvanceFromNavMs: number | null;
  readonly totalPageReadyMs: number;
  /** 自頁面導覽起點（performance.timeOrigin）到就緒。 */
  readonly readyFromNavMs: number;
  /** 自 `createCatRiveWeb` 呼叫起算，到畫布首次出現貓咪內容（透明背景）；僅 `preserve=1` 時量測，否則為 `null`。 */
  readonly firstContentMs: number | null;
}

let handle: CatRiveWebHandle | null = null;
let advanceCount = 0;
let firstAdvanceAt: number | null = null;
let createStartedAt = 0;
let metrics: LoadMetrics | null = null;
let slotTimings: SlotSourceTimings | null = null;
let lastWrite: InputWriteResult | null = null;
let firstContentAt: number | null = null;
const stateChangeEvents: Array<{ tMs: number; data: unknown }> = [];

const canvas = document.getElementById('cat') as HTMLCanvasElement;
const statusEl = document.createElement('div');
statusEl.id = 'status';

function setStatus(stateName: 'loading' | 'ready' | 'error', text: string): void {
  statusEl.dataset['state'] = stateName;
  statusEl.textContent = text;
  document.body.dataset['state'] = stateName;
}

async function boot(): Promise<CatRiveDiagnostics> {
  const bootStart = performance.now();
  setStatus('loading', '載入中…');
  if (preserve) // 僅量測畫素時使用：保留繪圖緩衝區以便讀取。須同時要求 stencil（Rive 以模板緩衝實作 Clipping Path）。
  canvas.getContext('webgl2', { preserveDrawingBuffer: true, stencil: true, depth: true, alpha: true, antialias: false });

  const f0 = performance.now();
  // #120 R-3／ADR-004 P-10：先讀 manifest，載入帶版本號（內容雜湊）檔名，並以 SHA-256／size fail-closed 核對。
  const manifestRes = await fetch('/_riv/shinuan_cat_core.manifest.json', { cache: 'no-cache' });
  if (!manifestRes.ok) throw new Error(`manifest 下載失敗 HTTP ${manifestRes.status}`);
  const manifest = parseRivManifest(await manifestRes.json());
  const rivRes = await fetch(`/_riv/${manifest.versionedFile}`, { cache: 'no-cache' });
  if (!rivRes.ok) throw new Error(`.riv 下載失敗 HTTP ${rivRes.status}`);
  const rivBytes = new Uint8Array(await rivRes.arrayBuffer());
  await verifyRivAgainstManifest(manifest, rivBytes);
  const rivFetchMs = performance.now() - f0;

  getVariant(variantId);
  const src = mode === 'RAW' ? await loadModeRaw(skipSlots) : mode === 'A' ? await loadModeA(variantId, skipSlots, resolution) : await loadModeB(variantId, skipSlots, resolution, params.get('cold') !== '1');
  slotTimings = src.timings;
  // 負向測試：把指定槽位的 PNG 位元組換成無效資料，驗證診斷
  const sources = { ...src.set.sources };
  for (const slot of corruptSlots) {
    const key = slot as keyof typeof sources;
    if (sources[key]) sources[key] = { pngBytes: new Uint8Array([1, 2, 3, 4]), origin: `${sources[key]!.origin}（刻意損毀）` };
  }
  const slotImages: SlotImageSet = { sources, fallbackTransparentForMissing: fallbackTransparent };

  createStartedAt = performance.now();
  handle = await createCatRiveWeb({
    canvas,
    rivBytes,
    slotImages,
    runtimeOptions: { wasmUrl, version: runtimePackage.version },
    onAdvance: () => {
      advanceCount += 1;
      if (firstAdvanceAt === null) firstAdvanceAt = performance.now();
    },
  });
  const loadedAt = performance.now();
  handle.instance.resizeDrawingSurfaceToCanvas?.();
  // AC-3：統計 Runtime `statechange` 事件（Runtime／RML 不提供 State 名稱，只計次數與原始 data）
  (handle.instance as unknown as { on(type: string, cb: (e: { data?: unknown }) => void): void }).on('statechange', (e) => {
    stateChangeEvents.push({ tMs: performance.now(), data: e?.data === undefined ? null : JSON.parse(JSON.stringify(e.data)) });
  });
  lastWrite = handle.writeProperties({ ...state }, { strict: false });
  state.blinkTrigger = false;

  metrics = {
    navigationToScriptMs: bootStart - 0,
    rivFetchMs,
    slotSource: src.timings,
    riveLoadMs: loadedAt - createStartedAt,
    firstAdvanceMs: null,
    firstAdvanceFromNavMs: null,
    totalPageReadyMs: loadedAt - bootStart,
    readyFromNavMs: loadedAt,
    firstContentMs: null,
  };
  setStatus('ready', `就緒：${variantId} / 模式 ${mode}`);
  if (preserve) void watchFirstContent();
  return handle.diagnostics;
}

function currentMetrics(): LoadMetrics | null {
  if (!metrics) return null;
  return {
    ...metrics,
    firstAdvanceMs: firstAdvanceAt === null ? null : firstAdvanceAt - createStartedAt,
    firstAdvanceFromNavMs: firstAdvanceAt === null ? null : firstAdvanceAt,
    firstContentMs: firstContentAt === null ? null : firstContentAt - createStartedAt,
  };
}

// --- 對外 API（Playwright 與人工除錯） ---
function requireHandle(): CatRiveWebHandle {
  if (!handle) throw new Error('尚未就緒');
  return handle;
}

function apply(partial: Partial<CatMainSMInputs>): InputWriteResult {
  const h = requireHandle();
  Object.assign(state, partial);
  const fire = state.blinkTrigger;
  const result = h.writeProperties({ ...state }, { strict: false });
  lastWrite = result;
  if (fire) state.blinkTrigger = false;
  syncPanel();
  return result;
}

function readInputs(): Record<string, number | boolean | null> {
  return requireHandle().readProperties();
}

function applyViewModel(vm: ViewModelArg, local: LocalArg = {}): { mapped: CatMainSMInputs; write: InputWriteResult } {
  const mapped = mapViewModelToRiveInputs(vm, local);
  const inputs: CatMainSMInputs = {
    coreAnimIndex: mapped.coreAnimIndex,
    isSleeping: mapped.isSleeping,
    isHealthCritical: mapped.isHealthCritical,
    tailStateIndex: mapped.tailStateIndex,
    eyelidExprIndex: mapped.eyelidExprIndex,
    mouthExprIndex: mapped.mouthExprIndex,
    blinkTrigger: mapped.blinkTrigger,
    lookX: mapped.lookX,
    lookY: mapped.lookY,
    turnDir: mapped.turnDir,
    petTilt: mapped.petTilt,
    localMotionIndex: mapped.localMotionIndex,
  };
  return { mapped: inputs, write: apply(inputs) };
}

/** 以 rAF 取樣 `durationMs`，回報平均與最低 FPS。 */
function measureFps(durationMs: number): Promise<{ frames: number; durationMs: number; avgFps: number; minFps: number; minFps1sWindow: number; maxFrameMs: number; advances: number }> {
  return new Promise((resolve) => {
    const stamps: number[] = [];
    const adv0 = advanceCount;
    const tick = (t: number): void => {
      stamps.push(t);
      if (t - stamps[0]! >= durationMs) {
        const frames = stamps.length - 1;
        const span = stamps[stamps.length - 1]! - stamps[0]!;
        let maxDelta = 0;
        for (let i = 1; i < stamps.length; i++) maxDelta = Math.max(maxDelta, stamps[i]! - stamps[i - 1]!);
        let minWin = Infinity;
        let wStart = 0;
        for (let i = 1; i < stamps.length; i++) {
          if (stamps[i]! - stamps[wStart]! >= 1000) {
            minWin = Math.min(minWin, (i - wStart) / ((stamps[i]! - stamps[wStart]!) / 1000));
            wStart = i;
          }
        }
        resolve({
          frames,
          durationMs: span,
          avgFps: frames / (span / 1000),
          minFps: 1000 / maxDelta,
          minFps1sWindow: Number.isFinite(minWin) ? minWin : frames / (span / 1000),
          maxFrameMs: maxDelta,
          advances: advanceCount - adv0,
        });
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

// --- 畫面差異偵測（需 ?preserve=1） ---
const probe = document.createElement('canvas');
probe.width = 128;
probe.height = 64;
const probeCtx = probe.getContext('2d', { willReadFrequently: true })!;
function snapshotEyeRegion(): Uint8ClampedArray {
  const k = canvas.width / 1024;
  probeCtx.clearRect(0, 0, 128, 64);
  probeCtx.drawImage(canvas, 300 * k, 330 * k, 424 * k, 140 * k, 0, 0, 128, 64);
  return probeCtx.getImageData(0, 0, 128, 64).data;
}
function meanAbsDiff(a: Uint8ClampedArray, b: Uint8ClampedArray): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) s += Math.abs(a[i]! - b[i]!);
  return s / a.length;
}

/** 眼部快照中的深色像素數（瞳孔＋線稿）；眨眼／閉眼時瞳孔被裁切，數量會下降。 */
function darkPixels(d: Uint8ClampedArray): number {
  let n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]! > 200 && d[i]! + d[i + 1]! + d[i + 2]! < 150) n++;
  return n;
}

/**
 * 偵測「首次出現貓咪內容」：Runtime 2.52.0 載入後會先播放約 2 秒的 RIVE 標誌動畫（黑底、不透明），
 * 之後才繪製 `.riv` 內容（透明背景）。以「畫布出現透明像素」判定內容幀。需 `preserve=1`。
 */
async function watchFirstContent(): Promise<void> {
  const p = document.createElement('canvas');
  p.width = 64;
  p.height = 64;
  const ctx = p.getContext('2d', { willReadFrequently: true })!;
  const limit = performance.now() + 20_000;
  while (performance.now() < limit) {
    await nextFrame();
    ctx.clearRect(0, 0, 64, 64);
    ctx.drawImage(canvas, 0, 0, canvas.width, canvas.height, 0, 0, 64, 64);
    const d = ctx.getImageData(0, 0, 64, 64).data;
    let transparent = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]! < 20) transparent++;
    if (transparent > 64 * 64 * 0.2) {
      firstContentAt = performance.now();
      resolveContent();
      return;
    }
  }
  rejectContent(new Error('20 秒內未偵測到貓咪內容幀'));
}

/** 擷取目前畫布（需 `?preserve=1`）：先鋪 `bgHex` 底色再輸出 PNG data URL。 */
async function capture(bgHex: string): Promise<string> {
  if (!preserve) throw new Error('capture 需要 ?preserve=1');
  await nextFrame(); // 於 rAF 回呼內讀取，避免讀到合成器換緩衝後的內容
  const c = document.createElement('canvas');
  c.width = canvas.width;
  c.height = canvas.height;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(canvas, 0, 0);
  return c.toDataURL('image/png');
}

const nextFrame = (): Promise<number> => new Promise((r) => requestAnimationFrame(r));
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** 自呼叫時起 `durationMs` 內，每個 rAF 記錄眼部區域與起始快照的平均絕對差（需 `?preserve=1`）；`action` 於起始快照後立即執行。 */
async function trackEyeDiff(durationMs: number, action?: () => void) {
  if (!preserve) throw new Error('trackEyeDiff 需要 ?preserve=1');
  await nextFrame();
  const s0 = snapshotEyeRegion();
  let prev = s0;
  const t0 = performance.now();
  action?.();
  const samples: Array<{ tMs: number; diff: number; delta: number; dark: number }> = [];
  while (performance.now() - t0 < durationMs) {
    await nextFrame();
    const cur = snapshotEyeRegion();
    samples.push({ tMs: performance.now() - t0, diff: meanAbsDiff(s0, cur), delta: meanAbsDiff(prev, cur), dark: darkPixels(cur) });
    prev = cur;
  }
  return {
    samples,
    maxDiff: Math.max(...samples.map((x) => x.diff)),
    maxDelta: Math.max(...samples.map((x) => x.delta)),
    darkMin: Math.min(...samples.map((x) => x.dark)),
    darkMax: Math.max(...samples.map((x) => x.dark)),
  };
}

/**
 * Input 寫入 → 眼部畫素出現可辨變化的延遲（需 `?preserve=1`）。
 * 以眼部深色像素數判定：寫入 `eyelidExprIndex=2`（閉眼）後，深色像素數低於中性基準最小值的 60% 即視為已反映。
 * 延遲＝寫入呼叫起點到「讀回畫素偵測到變化的那個 rAF」；包含 Runtime 前進一格與合成時間，偵測精度受 rAF 週期限制。
 */
async function measureInputLatency(runs: number) {
  if (!preserve) throw new Error('measureInputLatency 需要 ?preserve=1（保留繪圖緩衝區以讀取畫素）');
  const results: number[] = [];
  const notDetected: number[] = [];
  apply({ eyelidExprIndex: 0, isSleeping: false, coreAnimIndex: 0 });
  await sleep(1000);
  let baseMin = Infinity;
  const nEnd = performance.now() + 1500;
  while (performance.now() < nEnd) {
    await nextFrame();
    baseMin = Math.min(baseMin, darkPixels(snapshotEyeRegion()));
  }
  const threshold = baseMin * 0.6;
  for (let r = 0; r < runs; r++) {
    apply({ eyelidExprIndex: 0 });
    await sleep(1200);
    const t0 = performance.now();
    apply({ eyelidExprIndex: 2 });
    let found: number | null = null;
    while (performance.now() - t0 < 3000) {
      await nextFrame();
      if (darkPixels(snapshotEyeRegion()) < threshold) {
        found = performance.now() - t0;
        break;
      }
    }
    if (found === null) notDetected.push(r);
    else results.push(found);
  }
  apply({ eyelidExprIndex: 0 });
  results.sort((x, y) => x - y);
  return {
    runs,
    baselineDarkMin: baseMin,
    threshold,
    detected: results.length,
    notDetectedRuns: notDetected,
    latenciesMs: results,
    medianMs: results.length ? results[Math.floor(results.length / 2)]! : null,
    maxMs: results.length ? results[results.length - 1]! : null,
  };
}

/** 持續運作：每 `sampleMs` 記錄一次記憶體與 advance 數，結束回傳摘要（Chromium 專屬 `performance.memory`）。 */
async function soak(durationMs: number, sampleMs: number, exercise = true) {
  const perfMem = (): number | null => (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null;
  const samples: Array<{ tMs: number; jsHeapBytes: number | null; advances: number; pageErrors: number }> = [];
  const t0 = performance.now();
  const errs0 = pageErrors.length;
  let step = 0;
  while (performance.now() - t0 < durationMs) {
    samples.push({ tMs: performance.now() - t0, jsHeapBytes: perfMem(), advances: advanceCount, pageErrors: pageErrors.length - errs0 });
    if (exercise) {
      // 輪流切換主動作並偶爾眨眼，模擬持續互動
      const seq: Partial<CatMainSMInputs>[] = [
        { coreAnimIndex: 1, tailStateIndex: 3, turnDir: 1 },
        { coreAnimIndex: 0, tailStateIndex: 0, turnDir: -1, blinkTrigger: true },
        { coreAnimIndex: 5, eyelidExprIndex: 1, petTilt: 0.5 },
        { coreAnimIndex: 3, isSleeping: true, eyelidExprIndex: 2 },
        { coreAnimIndex: 0, isSleeping: false, eyelidExprIndex: 0, petTilt: 0, turnDir: 0 },
      ];
      apply(seq[step % seq.length]!);
      step += 1;
    }
    await sleep(sampleMs);
  }
  samples.push({ tMs: performance.now() - t0, jsHeapBytes: perfMem(), advances: advanceCount, pageErrors: pageErrors.length - errs0 });
  return { durationMs: performance.now() - t0, samples, errorsDuringSoak: pageErrors.slice(errs0), invalidWrites: lastWrite?.ok === false };
}

// --- 控制面板 ---
const panelHandlers: Array<() => void> = [];
function syncPanel(): void {
  for (const h of panelHandlers) h();
}

function buildPanel(): void {
  const panel = document.getElementById('panel')!;
  panel.append(statusEl);
  if (noPanel) return;

  const variantBox = document.createElement('fieldset');
  variantBox.innerHTML = `<legend>外觀／注入模式（以 URL 參數切換並重新載入）</legend>`;
  const selV = document.createElement('select');
  for (const v of VARIANTS) selV.add(new Option(`${v.label} (${v.id})`, v.id, false, v.id === variantId));
  const selM = document.createElement('select');
  selM.add(new Option('模式 A：Node 預合成 PNG', 'A', false, mode === 'A'));
  selM.add(new Option('模式 B：瀏覽器內合成', 'B', false, mode === 'B'));
  selM.add(new Option('RAW：CLI 同源灰階母片（對照用）', 'RAW', false, mode === 'RAW'));
  const reload = (): void => {
    const p = new URLSearchParams(location.search);
    p.set('variant', selV.value);
    p.set('mode', selM.value);
    location.search = p.toString();
  };
  selV.onchange = reload;
  selM.onchange = reload;
  variantBox.append(selV, ' ', selM);
  panel.append(variantBox);

  const poseBox = document.createElement('fieldset');
  poseBox.innerHTML = '<legend>專用姿勢一鍵驗收（batch-08 + batch-09）</legend>';
  const presets: ReadonlyArray<{ label: string; patch: Partial<CatMainSMInputs> }> = [
    { label: '回站立 (idle)', patch: { coreAnimIndex: 0, localMotionIndex: 0, isSleeping: false, eyelidExprIndex: 0, tailStateIndex: 0, turnDir: 0 } },
    { label: '側面蜷縮趴睡 (sleep)', patch: { coreAnimIndex: 3, localMotionIndex: 0, isSleeping: true, eyelidExprIndex: 2, tailStateIndex: 6, turnDir: 0 } },
    { label: '往右騰空飛跳 (jump R)', patch: { coreAnimIndex: 0, localMotionIndex: 3, isSleeping: false, eyelidExprIndex: 0, tailStateIndex: 1, turnDir: 1 } },
    { label: '往左騰空飛跳 (jump L)', patch: { coreAnimIndex: 0, localMotionIndex: 3, isSleeping: false, eyelidExprIndex: 0, tailStateIndex: 1, turnDir: -1 } },
    { label: '翻肚撒嬌 (belly_roll)', patch: { coreAnimIndex: 0, localMotionIndex: 5, isSleeping: false, eyelidExprIndex: 1, tailStateIndex: 1, turnDir: 0 } },
  ];
  for (const preset of presets) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.style.margin = '2px 4px 2px 0';
    btn.textContent = preset.label;
    btn.onclick = () => apply(preset.patch);
    poseBox.append(btn);
  }
  panel.append(poseBox);

  const box = document.createElement('fieldset');
  box.innerHTML = '<legend>CatMainVM 12 屬性</legend>';
  const addRange = (name: keyof CatMainSMInputs, min: number, max: number, step: number, labels?: readonly string[]): void => {
    const row = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'range';
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.id = `in-${name}`;
    const out = document.createElement('span');
    const refresh = (): void => {
      const v = state[name] as number;
      input.value = String(v);
      out.textContent = ` ${v}${labels?.[v] ? ` (${labels[v]})` : ''}`;
    };
    input.oninput = () => {
      apply({ [name]: Number(input.value) } as Partial<CatMainSMInputs>);
    };
    panelHandlers.push(refresh);
    refresh();
    row.append(`${name} `, input, out);
    box.append(row);
  };
  const addCheck = (name: 'isSleeping' | 'isHealthCritical'): void => {
    const row = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = `in-${name}`;
    input.onchange = () => {
      apply({ [name]: input.checked } as Partial<CatMainSMInputs>);
    };
    panelHandlers.push(() => (input.checked = state[name]));
    input.checked = state[name];
    row.append(input, ` ${name}`);
    box.append(row);
  };
  addRange('coreAnimIndex', 0, 5, 1, CORE_ANIM_NAMES);
  addRange('tailStateIndex', 0, 7, 1, ['neutral', 'question_mark', 'question_mark_tremble', 'slow_sway', 'fast_whip', 'tucked_drooped', 'curled_sleep', 'puffed_alert']);
  addRange('eyelidExprIndex', 0, 4, 1, ['neutral', 'happy_squint', 'sleep_closed', 'angry_brow', 'sad_droopy']);
  addRange('mouthExprIndex', 0, 3, 1, ['smile', 'blep_tongue', 'eat_open', 'grumpy_frown']);
  addRange('lookX', -1, 1, 0.05);
  addRange('lookY', -1, 1, 0.05);
  addRange('turnDir', -1, 1, 0.05);
  addRange('petTilt', -1, 1, 0.05);
  addRange('localMotionIndex', 0, 5, 1, ['none', 'run_chase', 'jump_prep', 'jump_air', 'land_squash', 'belly_roll']);
  addCheck('isSleeping');
  addCheck('isHealthCritical');
  const blink = document.createElement('button');
  blink.id = 'btn-blink';
  blink.textContent = 'blinkTrigger（Fire）';
  blink.onclick = () => {
    apply({ blinkTrigger: true });
  };
  box.append(blink);
  panel.append(box);

  const diag = document.createElement('pre');
  diag.id = 'diag';
  panel.append(diag);
  const refreshDiag = (): void => {
    diag.textContent = handle ? JSON.stringify({ inputs: readInputs(), lastWriteOk: lastWrite?.ok, errors: lastWrite?.errors }, null, 1) : '';
  };
  panelHandlers.push(refreshDiag);
}

buildPanel();

let resolveContent: () => void = () => undefined;
let rejectContent: (e: Error) => void = () => undefined;
const contentReady = new Promise<void>((res, rej) => {
  resolveContent = res;
  rejectContent = rej;
});
contentReady.catch(() => undefined);

const ready: Promise<CatRiveDiagnostics> = boot().then(
  (d) => {
    syncPanel();
    return d;
  },
  (e: unknown) => {
    setStatus('error', `載入失敗：${e instanceof Error ? e.message : String(e)}`);
    throw e;
  },
);
ready.catch(() => undefined);

declare global {
  interface Window {
    __spike: unknown;
  }
}

window.__spike = {
  params: { variantId, mode, resolution, skipSlots: [...skipSlots], corruptSlots: [...corruptSlots], fallbackTransparent, preserve },
  ready,
  contentReady,
  getDiagnostics: () => requireHandle().diagnostics,
  getMetrics: currentMetrics,
  getSlotTimings: () => slotTimings,
  getLastWrite: () => lastWrite,
  getAdvanceCount: () => advanceCount,
  getPageErrors: () => pageErrors.slice(),
  getStateChangeEvents: () => stateChangeEvents.slice(),
  resetStateChangeEvents: () => {
    stateChangeEvents.length = 0;
  },
  getState: () => ({ ...state }),
  readInputs,
  apply,
  applyViewModel,
  measureFps,
  capture,
  measureInputLatency,
  trackEyeDiff: (durationMs: number, partial?: Partial<CatMainSMInputs>) =>
    trackEyeDiff(durationMs, partial ? () => void apply(partial) : undefined),
  soak,
  /** 除錯用：取得底層 Rive 實例（驗證頁專用，不屬於轉接層公開 API）。 */
  getInstance: () => handle?.instance,
  dispose: () => handle?.dispose(),
  runtimeVersion: runtimePackage.version,
};
