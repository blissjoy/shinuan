/**
 * SHINUAN-RIVE-DATABIND-MIGRATE-2A（#169）Web 端擴充版 Data Binding probe 頁。
 *
 * 直接以 `@rive-app/webgl2` 載入 `databind_probe_ext.riv`（autoBind 綁定 ProbeExtVM/Default），以
 * `viewModelInstance.number/boolean/trigger` 寫入（不使用 deprecated 之 State Machine Inputs API），
 * 並由 assetLoader 記錄 17 個 referenced 資產之 `name`／`uniqueFilename`（驗證發佈加浮水印後 assetId 1..17 未漂移）。
 * 供 e2e（databind-probe-ext.spec.ts）驅動。
 */

import { Rive, RuntimeLoader, decodeImage } from '@rive-app/webgl2';
import wasmUrl from '@rive-app/webgl2/rive.wasm?url';
import runtimePackage from '@rive-app/webgl2/package.json';

const ARTBOARD = 'DatabindProbeExtRoot';
const STATE_MACHINE = 'ProbeExtSM';
/** Artboard 256 座標之方塊中心（與 assets/rive/databind-probe-ext-rml/scene.rml 一致）。 */
const BLOCKS = { lt: [36, 36], gte: [100, 36], ne: [164, 36], bool: [228, 36], trig: [36, 116], dur: [100, 116] } as const;
const BLEND_ROW_Y = 204;

/** 1×1 全透明 PNG：供 referenced 槽位注入（圖層 opacity 0，僅驗證資產請求與 uniqueFilename）。 */
const TRANSPARENT_PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4AWMAAQAABQABNtCI3QAAAABJRU5ErkJggg=='),
  (c) => c.charCodeAt(0),
);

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

interface AssetRecord {
  readonly name: string;
  readonly uniqueFilename: string;
  readonly isImage: boolean;
  readonly injected: boolean;
}

let riveInstance: Rive | null = null;
let advanceCount = 0;
const assets: AssetRecord[] = [];

function vmi() {
  const v = riveInstance?.viewModelInstance;
  if (!v) throw new Error('viewModelInstance 為 null（autoBind 未綁定預設 ViewModel 實例）');
  return v;
}

async function boot() {
  canvas.getContext('webgl2', { preserveDrawingBuffer: true, stencil: true, depth: true, alpha: true, antialias: false });
  RuntimeLoader.setWasmUrl(wasmUrl);
  const res = await fetch('/_riv/databind_probe_ext.riv', { cache: 'no-cache' });
  if (!res.ok) throw new Error(`.riv 下載失敗 HTTP ${res.status}`);
  const buffer = await res.arrayBuffer();
  const img = await decodeImage(TRANSPARENT_PNG);
  await new Promise<void>((resolve, reject) => {
    riveInstance = new Rive({
      buffer,
      canvas,
      artboard: ARTBOARD,
      stateMachine: STATE_MACHINE,
      autoplay: true,
      autoBind: true,
      assetLoader: (asset) => {
        const rec = { name: asset.name, uniqueFilename: asset.uniqueFilename, isImage: asset.isImage };
        if (asset.isImage) {
          (asset as unknown as { setRenderImage(i: unknown): void }).setRenderImage(img);
          assets.push({ ...rec, injected: true });
          return true;
        }
        assets.push({ ...rec, injected: false });
        return false;
      },
      onLoad: () => resolve(),
      onLoadError: (e) => reject(new Error(`Rive 載入失敗：${String((e as { data?: unknown } | undefined)?.data ?? e)}`)),
      onAdvance: () => {
        advanceCount++;
      },
    });
  });
  riveInstance!.resizeDrawingSurfaceToCanvas();
  const r = riveInstance!;
  const viewModels: string[] = [];
  for (let i = 0; i < r.viewModelCount; i++) viewModels.push(r.viewModelByIndex(i)?.name ?? '');
  const v = r.viewModelInstance;
  const diag = {
    runtimeVersion: (runtimePackage as { version: string }).version,
    artboard: r.activeArtboard,
    stateMachineNames: r.stateMachineNames,
    viewModelBound: v !== null,
    viewModelName: v?.viewModelName ?? null,
    properties: (v?.properties ?? []).map((p) => ({ name: p.name, type: String(p.type) })),
    viewModels,
    initial: { num: v?.number('num')?.value ?? null, flag: v?.boolean('flag')?.value ?? null, blend: v?.number('blend')?.value ?? null },
  };
  statusEl.dataset['state'] = 'ready';
  statusEl.textContent = `就緒：${diag.artboard} / ${diag.stateMachineNames.join(',')}`;
  return diag;
}

const ready = boot().then(
  (d) => d,
  (e: unknown) => {
    statusEl.dataset['state'] = 'error';
    statusEl.textContent = `錯誤：${e instanceof Error ? e.message : String(e)}`;
    throw e;
  },
);
ready.catch(() => undefined);

/** 寫入 Number／Boolean 屬性並立即讀回。 */
function set(name: 'num' | 'blend' | 'flag', value: number | boolean): number | boolean {
  if (name === 'flag') {
    const p = vmi().boolean(name);
    if (!p) throw new Error(`缺少 Boolean 屬性 ${name}`);
    p.value = value as boolean;
    return p.value;
  }
  const p = vmi().number(name);
  if (!p) throw new Error(`缺少 Number 屬性 ${name}`);
  p.value = value as number;
  return p.value;
}

function read(name: 'num' | 'blend' | 'flag'): number | boolean {
  if (name === 'flag') return vmi().boolean(name)!.value;
  return vmi().number(name)!.value;
}

function fire(): void {
  const t = vmi().trigger('fire');
  if (!t) throw new Error('缺少 Trigger 屬性 fire');
  t.trigger();
}

const probeCanvas = document.createElement('canvas');
const probeCtx = probeCanvas.getContext('2d', { willReadFrequently: true })!;

/** 讀取目前畫面（白底合成）：方塊中心 RGB 與橘塊 x 質心（Artboard 座標）。 */
function readPixels() {
  probeCanvas.width = canvas.width;
  probeCanvas.height = canvas.height;
  probeCtx.fillStyle = '#ffffff';
  probeCtx.fillRect(0, 0, canvas.width, canvas.height);
  probeCtx.drawImage(canvas, 0, 0);
  const k = canvas.width / 256;
  const blocks: Record<string, [number, number, number]> = {};
  for (const [name, [x, y]] of Object.entries(BLOCKS)) {
    const d = probeCtx.getImageData(Math.round(x * k), Math.round(y * k), 1, 1).data;
    blocks[name] = [d[0]!, d[1]!, d[2]!];
  }
  const row = probeCtx.getImageData(0, Math.round(BLEND_ROW_Y * k), canvas.width, 1).data;
  let sx = 0;
  let n = 0;
  for (let x = 0; x < canvas.width; x++) {
    const o = x * 4;
    if (Math.abs(row[o]! - 0xff) <= 24 && Math.abs(row[o + 1]! - 0x6f) <= 24 && row[o + 2]! <= 24) {
      sx += x;
      n++;
    }
  }
  return { blocks, blendX: n ? (sx / n + 0.5) / k : null };
}

/** 於 rAF 回呼內連續取樣 `durationMs`；`action` 於第一個樣本後立即執行。 */
async function sample(durationMs: number, action?: 'fire' | { name: 'num' | 'blend' | 'flag'; value: number | boolean }) {
  await nextFrame();
  const out: Array<{ tMs: number } & ReturnType<typeof readPixels>> = [];
  const t0 = performance.now();
  out.push({ tMs: 0, ...readPixels() });
  if (action === 'fire') fire();
  else if (action) set(action.name, action.value);
  while (performance.now() - t0 < durationMs) {
    await nextFrame();
    out.push({ tMs: performance.now() - t0, ...readPixels() });
  }
  return out;
}

/** 等待狀態機轉場並重繪。 */
async function settle(frames = 8, extraMs = 200): Promise<void> {
  const target = advanceCount + frames;
  const t0 = performance.now();
  while (advanceCount < target && performance.now() - t0 < 3000) await sleep(16);
  await sleep(extraMs);
  await nextFrame();
}

/** 等待 RIVE 啟動標誌播畢（標誌為不透明黑底；內容幀背景透明）。 */
async function waitContent(timeoutMs = 20000): Promise<number> {
  const t0 = performance.now();
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d', { willReadFrequently: true })!;
  while (performance.now() - t0 < timeoutMs) {
    await nextFrame();
    c.width = canvas.width;
    c.height = canvas.height;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(canvas, 0, 0);
    const d = ctx.getImageData(c.width - 8, c.height - 8, 8, 8).data;
    let transparent = 0;
    for (let i = 3; i < d.length; i += 4) if (d[i]! < 255) transparent++;
    if (transparent > 48) return performance.now() - t0;
  }
  throw new Error(`${timeoutMs} ms 內未偵測到實驗內容幀（RIVE 標誌未結束？）`);
}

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
    __probeExt: unknown;
  }
}

window.__probeExt = {
  ready,
  set,
  read,
  fire,
  readPixels,
  sample,
  settle,
  waitContent,
  capture,
  getAssets: () => assets.slice(),
  getAdvanceCount: () => advanceCount,
  getWarnings: () => [...warnings],
  getPageErrors: () => [...pageErrors],
};
