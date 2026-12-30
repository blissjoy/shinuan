/**
 * 主執行緒端：每次製作開一個 `stage-worker.ts`，完成、失敗或取消都立即結束它，不留下資產池。
 * 任何非取消的失敗都由呼叫端退回主執行緒做法，因此這裡只回報原因，不細分錯誤階段。
 */
import { CompositingError } from './kitten-compositor';
import type { StageRenderInput, StageRenderResult } from './stage-render';

export type StageWorkerReply = { readonly ok: true; readonly result: StageRenderResult } | { readonly ok: false; readonly error: string };

/** 送出後多久沒有收到結果就放棄 Worker（毫秒）。Worker 只在做完時回覆一次，沒有中途進度可判斷。 */
export const STAGE_WORKER_TIMEOUT_MS = 30_000;

/** 開發伺服器與正式 build 的素材網址相對於網站根目錄；Worker 的基準網址不同，先轉成絕對網址。 */
function absoluteUrls(files: Readonly<Record<string, string>>): Record<string, string> {
  return Object.fromEntries(Object.entries(files).map(([file, url]) => [file, new URL(url, location.href).href]));
}

/**
 * 在 Worker 製作舞台用圖。`signal` 中止時結束 Worker，並以 `cancelled` 階段的 {@link CompositingError} 失敗；
 * 超過 {@link STAGE_WORKER_TIMEOUT_MS} 沒有結果時也會結束 Worker，並以一般錯誤失敗。
 */
export function renderStageInWorker(input: StageRenderInput, signal: AbortSignal): Promise<StageRenderResult> {
  return new Promise((resolve, reject) => {
    if (typeof Worker === 'undefined') throw new Error('不支援 Web Worker');
    const message: StageRenderInput = { ...input, partFiles: absoluteUrls(input.partFiles), sideFiles: absoluteUrls(input.sideFiles) };
    // Vite 只認得這種寫法；網址與選項都不可抽成變數。
    const worker = new Worker(new URL('./stage-worker.ts', import.meta.url), { type: 'module' });
    const finish = (): void => {
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      worker.terminate();
    };
    const fail = (error: unknown): void => {
      finish();
      reject(error);
    };
    const onAbort = (): void => fail(new CompositingError('cancelled', '已取消製作舞台圖'));
    const timer = setTimeout(() => fail(new Error(`Worker 超過 ${STAGE_WORKER_TIMEOUT_MS / 1000} 秒沒有回應`)), STAGE_WORKER_TIMEOUT_MS);
    signal.addEventListener('abort', onAbort);
    worker.onmessage = ({ data }: MessageEvent<StageWorkerReply>) => {
      if (!data.ok) return fail(new Error(data.error));
      finish();
      resolve(data.result);
    };
    worker.onerror = (event) => {
      // 會退回主執行緒重做，不讓瀏覽器再印一次未處理錯誤。
      event.preventDefault();
      fail(new Error(`Worker 載入或執行失敗：${event.message || '未提供原因'}`));
    };
    worker.onmessageerror = () => fail(new Error('Worker 回傳的資料無法讀取'));
    try {
      worker.postMessage(message);
    } catch (e) {
      fail(e);
    }
  });
}
