/**
 * Home Tier 1 互動純邏輯（純 TS，不 import react-native；計時器以依賴注入，Node 可測）。
 *
 * 純前端暫態：不接 Game Core、不寫存檔。coreAnimIndex 對照：0 idle、3 睡覺、4 吃、5 摸頭。
 *
 * 重複觸發策略（決定）：動作播放中（pet／eat 計時進行中）再次 pet／eat 一律「忽略」，不重啟計時，
 *   也不給 feedback；播完回 idle 後才可再次觸發。喝水只動 feedback，重複觸發會「重啟」feedback 計時。
 * 睡眠中 pet／eat／water 被忽略並給 feedback「睡覺中，先叫醒牠」（同樣 FEEDBACK_MS 後清除）。
 * sleep 於 pet／eat 播放中觸發：取消該動作計時並直接進入睡眠。
 */

import type { TouchRegion } from '@shinuan/cat-rive-bridge';
export const PET_MS = 1500;
export const EAT_MS = 2000;
export const WATER_MS = 2000;
export const SLEEP_BLOCK_MS = 2000;

export const ANIM_IDLE = 0;
export const ANIM_SLEEP = 3;
export const ANIM_EAT = 4;
export const ANIM_PET = 5;

export const WATER_FEEDBACK = '喝水中… 💧';
export const SLEEPING_BLOCK_FEEDBACK = '睡覺中，先叫醒牠';

export interface HomeState {
  readonly coreAnimIndex: number;
  readonly isSleeping: boolean;
  readonly feedback: string | null;
  readonly region?: TouchRegion | undefined;
}

export type HomeActionName = 'pet' | 'eat' | 'sleep' | 'wake' | 'water';

export interface HomeControllerDeps {
  apply: (index: number, region?: TouchRegion) => Promise<unknown>;
  setSleeping: (value: boolean) => Promise<unknown>;
  setTimer: (fn: () => void, ms: number) => unknown;
  clearTimer: (handle: unknown) => void;
  onChange: (state: HomeState) => void;
}

export interface HomeController {
  getState(): HomeState;
  pet(region?: TouchRegion): Promise<void>;
  eat(): Promise<void>;
  sleep(): Promise<void>;
  wake(): Promise<void>;
  water(): Promise<void>;
  syncStage(): Promise<void>;
  dispose(): void;
}

export function createHomeController(deps: HomeControllerDeps): HomeController {
  let state: HomeState = { coreAnimIndex: ANIM_IDLE, isSleeping: false, feedback: null };
  let actionTimer: unknown = null;
  let feedbackTimer: unknown = null;
  let disposed = false;
  let transition = 0;

  const emit = (patch: Partial<HomeState>): void => {
    state = { ...state, ...patch };
    deps.onChange(state);
  };

  const clearAction = (): void => {
    if (actionTimer !== null) deps.clearTimer(actionTimer);
    actionTimer = null;
  };
  const clearFeedbackTimer = (): void => {
    if (feedbackTimer !== null) deps.clearTimer(feedbackTimer);
    feedbackTimer = null;
  };

  const showFeedback = (text: string, ms: number): void => {
    clearFeedbackTimer();
    emit({ feedback: text });
    const h = deps.setTimer(() => {
      if (feedbackTimer !== h) return;
      feedbackTimer = null;
      emit({ feedback: null });
    }, ms);
    feedbackTimer = h;
  };

  const safe = async (p: () => Promise<unknown>): Promise<void> => {
    try {
      await p();
    } catch (e) {
      if (!disposed) showFeedback(`動作失敗：${e instanceof Error ? e.message : String(e)}`, SLEEP_BLOCK_MS);
    }
  };

  // Dispatch the first write immediately. A later command cannot reach the
  // native VM until the previous write and its readback have settled.
  let pending: Promise<void> | null = null;
  const enqueue = (write: () => Promise<unknown>): Promise<void> => {
    const run = () => disposed ? Promise.resolve() : safe(write);
    const job = pending ? pending.then(run) : run();
    pending = job;
    return job.finally(() => {
      if (pending === job) pending = null;
    });
  };

  const playTimed = async (index: number, ms: number, region?: TouchRegion): Promise<void> => {
    if (state.coreAnimIndex !== ANIM_IDLE || actionTimer !== null) return; // 播放中：忽略
    emit({ coreAnimIndex: index, region });
    const h = deps.setTimer(() => {
      if (actionTimer !== h) return;
      actionTimer = null;
      emit({ coreAnimIndex: ANIM_IDLE, region: undefined });
      void enqueue(() => deps.apply(ANIM_IDLE));
    }, ms);
    actionTimer = h;
    await enqueue(() => region ? deps.apply(index, region) : deps.apply(index));
  };

  const blockedBySleep = (): boolean => {
    if (!state.isSleeping) return false;
    showFeedback(SLEEPING_BLOCK_FEEDBACK, SLEEP_BLOCK_MS);
    return true;
  };

  return {
    getState: () => state,
    async pet(region) {
      if (disposed || blockedBySleep()) return;
      await playTimed(ANIM_PET, PET_MS, region);
    },
    async eat() {
      if (disposed || blockedBySleep()) return;
      await playTimed(ANIM_EAT, EAT_MS);
    },
    async sleep() {
      if (disposed || state.isSleeping) return;
      clearAction();
      const generation = ++transition;
      emit({ coreAnimIndex: ANIM_SLEEP, isSleeping: true, region: undefined });
      await enqueue(async () => {
        await deps.apply(ANIM_SLEEP);
        if (!disposed && transition === generation) await deps.setSleeping(true);
      });
    },
    async wake() {
      if (disposed || !state.isSleeping) return;
      clearAction();
      const generation = ++transition;
      emit({ coreAnimIndex: ANIM_IDLE, isSleeping: false });
      await enqueue(async () => {
        await deps.setSleeping(false);
        if (!disposed && transition === generation && state.coreAnimIndex === ANIM_IDLE) await deps.apply(ANIM_IDLE);
      });
    },
    async water() {
      if (disposed || blockedBySleep()) return;
      showFeedback(WATER_FEEDBACK, WATER_MS); // 只出現 feedback，不借用 eat，coreAnimIndex 不變
    },
    syncStage() {
      return enqueue(async () => {
        const { coreAnimIndex, region, isSleeping } = state;
        await deps.apply(coreAnimIndex, region);
        if (!disposed) await deps.setSleeping(isSleeping);
      });
    },
    dispose() {
      disposed = true;
      clearAction();
      clearFeedbackTimer();
    },
  };
}
