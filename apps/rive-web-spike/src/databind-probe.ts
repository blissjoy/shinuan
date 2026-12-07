/**
 * SHINUAN-SPIKE-RIVE-DATABINDING-01（#139）Web 端 Data Binding 最小實驗頁。
 *
 * 直接以 `@rive-app/webgl2` 載入 `databind_probe.riv`（autoBind 綁定預設 ViewModel 實例 ProbeVM/Default），
 * 透過 `viewModelInstance.number('coreAnimIndex')` 寫入與讀回；不經 `@shinuan/cat-rive-web`，也不使用
 * 已標示 deprecated 之 State Machine Inputs API。供 e2e（databind-probe.spec.ts）驅動。
 */

import { Rive, RuntimeLoader } from '@rive-app/webgl2';
import wasmUrl from '@rive-app/webgl2/rive.wasm?url';
import runtimePackage from '@rive-app/webgl2/package.json';

const ARTBOARD = 'DatabindProbeRoot';
const STATE_MACHINE = 'ProbeSM';
const PROPERTY = 'coreAnimIndex';

const canvas = document.getElementById('probe') as HTMLCanvasElement;
const statusEl = document.getElementById('status') as HTMLElement;

const pageErrors: string[] = [];
const warnings: string[] = [];
window.addEventListener('error', (e) => pageErrors.push(`error: ${e.message}`));
window.addEventListener('unhandledrejection', (e) => pageErrors.push(`unhandledrejection: ${String(e.reason)}`));
const origWarn = console.warn.bind(console);
console.warn = (...a: unknown[]) => {
  warnings.push(a.map(String).join(' '));
  origWarn(...a);
};
const origError = console.error.bind(console);
console.error = (...a: unknown[]) => {
  pageErrors.push(`console.error: ${a.map(String).join(' ')}`);
  origError(...a);
};

const nextFrame = (): Promise<number> => new Promise((r) => requestAnimationFrame(r));
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

interface Diagnostics {
  readonly runtimeVersion: string;
  readonly artboard: string | undefined;
  readonly stateMachineNames: readonly string[];
  readonly viewModelBound: boolean;
  readonly initialValue: number | null;
}

let riveInstance: Rive | null = null;
let advanceCount = 0;

function numberProp() {
  const vmi = riveInstance?.viewModelInstance;
  if (!vmi) throw new Error('viewModelInstance 為 null（autoBind 未綁定預設 ViewModel 實例）');
  const p = vmi.number(PROPERTY);
  if (!p) throw new Error(`ViewModel 缺少 Number 屬性 ${PROPERTY}`);
  return p;
}

async function boot(): Promise<Diagnostics> {
  // 保留繪圖緩衝區以便讀取畫素；Rive 以模板緩衝實作 Clipping Path，故一併要求 stencil。
  canvas.getContext('webgl2', { preserveDrawingBuffer: true, stencil: true, depth: true, alpha: true, antialias: false });
  RuntimeLoader.setWasmUrl(wasmUrl);
  const res = await fetch('/_riv/databind_probe.riv', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`.riv 下載失敗 HTTP ${res.status}`);
  const buffer = await res.arrayBuffer();
  await new Promise<void>((resolve, reject) => {
    riveInstance = new Rive({
      buffer,
      canvas,
      artboard: ARTBOARD,
      stateMachine: STATE_MACHINE,
      autoplay: true,
      autoBind: true,
      onLoad: () => resolve(),
      onLoadError: (e) => reject(new Error(`Rive 載入失敗：${String((e as { data?: unknown } | undefined)?.data ?? e)}`)),
      onAdvance: () => {
        advanceCount++;
      },
    });
  });
  riveInstance!.resizeDrawingSurfaceToCanvas();
  const diag: Diagnostics = {
    runtimeVersion: (runtimePackage as { version: string }).version,
    artboard: riveInstance!.activeArtboard,
    stateMachineNames: riveInstance!.stateMachineNames,
    viewModelBound: riveInstance!.viewModelInstance !== null,
    initialValue: riveInstance!.viewModelInstance?.number(PROPERTY)?.value ?? null,
  };
  statusEl.dataset['state'] = 'ready';
  statusEl.textContent = `就緒：${diag.artboard} / ${diag.stateMachineNames.join(',')}`;
  return diag;
}

const ready: Promise<Diagnostics> = boot().then(
  (d) => d,
  (e: unknown) => {
    statusEl.dataset['state'] = 'error';
    statusEl.textContent = `錯誤：${e instanceof Error ? e.message : String(e)}`;
    throw e;
  },
);
ready.catch(() => undefined);

/** 寫入 `coreAnimIndex`，回傳立即讀回值。 */
function write(value: number): number {
  const p = numberProp();
  p.value = value;
  return p.value;
}

function read(): number {
  return numberProp().value;
}

/** 等待狀態機轉場並重繪：至少 `frames` 次 advance 之後再多等 `extraMs`。 */
async function settle(frames = 6, extraMs = 150): Promise<void> {
  const target = advanceCount + frames;
  const t0 = performance.now();
  while (advanceCount < target && performance.now() - t0 < 3000) await sleep(16);
  await sleep(extraMs);
  await nextFrame();
}

/**
 * 等待「RIVE 啟動標誌」播畢、實驗內容出現：標誌期間整張畫布為不透明黑底，
 * 內容幀則背景透明（alpha=0）。以左上角區域出現透明像素判定。逾時拋錯。
 */
async function waitContent(timeoutMs = 20000): Promise<number> {
  const t0 = performance.now();
  const c = document.createElement('canvas');
  c.width = canvas.width;
  c.height = canvas.height;
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  while (performance.now() - t0 < timeoutMs) {
    await nextFrame();
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(canvas, 0, 0);
    // 取畫布右上角 16x16（任一狀態色塊皆不覆蓋 256 座標系之此區域外緣）
    const d = ctx.getImageData(c.width - 16, 0, 16, 16).data;
    let transparent = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]! < 255) transparent++;
    if (transparent > 200) return performance.now() - t0;
  }
  throw new Error(`${timeoutMs} ms 內未偵測到實驗內容幀（RIVE 標誌未結束？）`);
}

/** 擷取畫布（先鋪白底再輸出 PNG data URL）。 */
async function capture(): Promise<string> {
  await nextFrame();
  const c = document.createElement('canvas');
  c.width = canvas.width;
  c.height = canvas.height;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(canvas, 0, 0);
  return c.toDataURL('image/png');
}

declare global {
  interface Window {
    __probe: unknown;
  }
}

window.__probe = {
  ready,
  write,
  read,
  settle,
  waitContent,
  capture,
  getAdvanceCount: () => advanceCount,
  getWarnings: () => [...warnings],
  getPageErrors: () => [...pageErrors],
  canvasSize: () => ({ width: canvas.width, height: canvas.height }),
};
