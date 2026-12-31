/**
 * 舞台製圖 Worker：收一次 {@link StageRenderInput}，回一次 {@link StageWorkerReply}，之後由主執行緒結束。
 * 製圖內容全部在 `stage-render.ts`；這裡只接上瀏覽器的下載與編解碼。
 */
import { decodePng, encodePng, fetchBytes } from './browser-codec';
import { CompositingError } from './kitten-compositor';
import { renderStageImages, type StageRenderInput } from './stage-render';
import type { StageWorkerReply } from './stage-worker-client';

/** 網頁套件只載入 DOM 型別，這裡列出用到的 Worker 介面。 */
interface StageWorkerScope {
  onmessage: ((event: { readonly data: StageRenderInput }) => void) | null;
  postMessage(reply: StageWorkerReply, transfer?: Transferable[]): void;
}
const scope = self as unknown as StageWorkerScope;

async function render(input: StageRenderInput): Promise<void> {
  try {
    const result = await renderStageImages(input, { fetchBytes, decodePng, encodePng, now: () => performance.now() });
    // 移轉而不複製；同一塊記憶體不可重複列出。
    const buffers = new Set([...result.slots, ...result.faceSlots, ...result.sideSlots].map((s) => s.pngBytes.buffer as ArrayBuffer));
    scope.postMessage({ ok: true, result }, [...buffers]);
  } catch (e) {
    // Promise 內的錯誤不會觸發主執行緒的 `onerror`，必須自行回報，否則主執行緒會一直等。
    const message = e instanceof Error ? e.message : String(e);
    scope.postMessage({ ok: false, error: e instanceof CompositingError ? `${e.phase}：${message}` : message });
  }
}

scope.onmessage = ({ data }) => void render(data);
