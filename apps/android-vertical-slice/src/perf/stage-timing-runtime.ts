/**
 * 舞台分段計時之 App 單例（綁定真實時鐘、計時器與 `[ShinuanVS]` logcat 輸出）。
 * 不 import react-native；`globalThis` 之 performance／setInterval 在 Hermes 與 Node 皆存在。
 */
import { logEvent } from '../debug/deeplink';
import { createEventLoopMonitor, createStageTimingRecorder } from './stage-timing';

export const perfNow = (): number => {
  const p = (globalThis as { performance?: { now?: () => number } }).performance;
  return typeof p?.now === 'function' ? p.now() : Date.now();
};

const g = globalThis as unknown as {
  setInterval: (fn: () => void, ms: number) => unknown;
  clearInterval: (h: unknown) => void;
};

export const STAGE_TIMING = createStageTimingRecorder({
  now: perfNow,
  createMonitor: () =>
    createEventLoopMonitor({
      now: perfNow,
      setInterval: (fn, ms) => g.setInterval(fn, ms),
      clearInterval: (h) => g.clearInterval(h),
    }),
  log: logEvent,
});

/**
 * #212 PR-3：R1 啟動讀檔／存檔／時鐘取樣／誕生提交之計時與計數（App 單例；`read` 的 `r1` 區段來源）。
 * 純記錄、不輸出 log；數值為毫秒（perfNow 差值）。
 */
export interface R1TimingState {
  sessionLoad: 'corrupt' | 'new-player' | 'restored' | 'load-failed' | null;
  sessionLoadMs: number | null;
  sessionSaveCount: number;
  sessionSaveFailed: number;
  sessionSaveLastMs: number | null;
  clockSampleCount: number;
  clockSampleLastMs: number | null;
  litterLastMs: number | null;
}

export const R1_TIMING: R1TimingState = {
  sessionLoad: null,
  sessionLoadMs: null,
  sessionSaveCount: 0,
  sessionSaveFailed: 0,
  sessionSaveLastMs: null,
  clockSampleCount: 0,
  clockSampleLastMs: null,
  litterLastMs: null,
};
