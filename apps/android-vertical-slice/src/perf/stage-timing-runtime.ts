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
