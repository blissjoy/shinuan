/**
 * `window.__vs`：Playwright 與人工除錯用之唯讀診斷 API（不提供任何改變流程或寫入 Rive Input 的方法）。
 * 畫布像素驗證由 E2E 以瀏覽器截圖在測試端計算（頁面內不讀取 WebGL 像素）。
 */
import { COMPOSE_LOG, POOL_TIMINGS } from '../compositing/compose-service';
import { STAGE_STATS, liveStageCount } from '../rive-stage/stage-controller';
import { sessionHost } from '../platform/session-host';
import { VS_DEBUG } from './vs-debug';

export function exposeDebugApi(): void {
  (window as unknown as { __vs: unknown }).__vs = {
    getFlowState: () => VS_DEBUG.flow,
    getStage: () => VS_DEBUG.stage,
    getStageStats: () => ({ ...STAGE_STATS, live: liveStageCount() }),
    getComposeLog: () => COMPOSE_LOG.slice(),
    getPoolTimings: () => POOL_TIMINGS,
    getAdvanceCount: () => VS_DEBUG.advanceCount,
    getBootInfo: () => VS_DEBUG.boot,
    /** 待領養胎全部欄位（唯讀；未啟用 R1 或沒有時為 null）。 */
    getPendingLitter: () => VS_DEBUG.flow?.session?.record.activePendingLitter ?? null,
    /** 目前的 Game Core 狀態（唯讀複本；沒有已領養的貓時為 null）。 */
    getGameSnapshot: () => {
      const engine = sessionHost.getSession()?.getEngine();
      if (engine === undefined) return null;
      const { behavior, display } = engine.getViewModel();
      return JSON.parse(JSON.stringify({ state: engine.getState(), behavior, display })) as unknown;
    },
    getSessionLog: () => VS_DEBUG.sessionLog.slice(),
    getR1Record: () => VS_DEBUG.flow?.session?.record ?? null,
  };
}
