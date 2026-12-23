/**
 * Home Tier 1 互動純邏輯（純 TS，不 import react-native；計時器以依賴注入，Node 可測）。
 *
 * 純前端暫態：互動時長與連戳哈氣數值引用 Game Core 常數（單一來源），不寫存檔。coreAnimIndex 對照：0 idle、3 睡覺、4 吃、5 摸頭。
 *
 * 重複觸發策略（決定）：動作播放中（pet／eat 計時進行中）再次 pet／eat 一律「忽略」，不重啟計時，
 *   也不給 feedback；播完回 idle 後才可再次觸發。喝水只動 feedback，重複觸發會「重啟」feedback 計時。
 * 睡眠中 pet／eat／water 被忽略並給 feedback「睡覺中，先叫醒牠」（同樣 FEEDBACK_MS 後清除）。
 * sleep 於 pet／eat 播放中觸發：取消該動作計時並直接進入睡眠。
 * 連戳哈氣（D-262-16、D-262-18，數值一律引用 Game Core BEHAVIOR_CONSTANTS，D-263-05，App 不重述）：
 *   點身體下半部（摸背 back 或尾巴 tail）都算一次戳，點頭不算；
 *   10 秒內第 4 次（超過 3 次）戳 → 哈氣 4 秒（取代該次摸摸，hissing=true、core 0），
 *   冷卻截止＝觸發時刻＋4＋15 秒（中斷不縮短）。動畫播放中的連點也計數，觸發時中斷進行中動畫；
 *   睡覺中被擋、哈氣中與冷卻中的戳不計。
 */

import type { TouchRegion } from '@shinuan/cat-rive-bridge';
import { BEHAVIOR_CONSTANTS } from '@shinuan/game-core';
export const PET_MS = BEHAVIOR_CONSTANTS.INTERACTION_DURATION_PET_MS;
export const EAT_MS = BEHAVIOR_CONSTANTS.INTERACTION_DURATION_EAT_MS;
export const WATER_MS = BEHAVIOR_CONSTANTS.INTERACTION_DURATION_WATER_MS;
export const SLEEP_BLOCK_MS = 2000;
export const POKE_WINDOW_MS = BEHAVIOR_CONSTANTS.POKE_WINDOW_MS;
export const POKE_TRIGGER_MIN_EXCLUSIVE = BEHAVIOR_CONSTANTS.POKE_TRIGGER_MIN_EXCLUSIVE;
export const HISS_MS = BEHAVIOR_CONSTANTS.NEGATIVE_REACTION_DURATION_MS;
/** 哈氣結束後起算的冷卻。 */
export const HISS_COOLDOWN_MS = BEHAVIOR_CONSTANTS.NEGATIVE_COOLDOWN_MS;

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
  readonly hissing?: boolean | undefined;
  readonly region?: TouchRegion | undefined;
}

export type HomeActionName = 'pet' | 'eat' | 'sleep' | 'wake' | 'water';

export interface HomeControllerDeps {
  apply: (index: number, region?: TouchRegion) => Promise<unknown>;
  setSleeping: (value: boolean) => Promise<unknown>;
  /** 哈氣狀態交給舞台（mouth 4／tail 4／暫停生命動畫）；未提供則只更新 HomeState。 */
  setHissing?: (value: boolean) => Promise<unknown>;
  /** 可注入時鐘（毫秒），預設 Date.now；僅供連戳計數與冷卻。 */
  now?: () => number;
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
  const now = deps.now ?? Date.now;
  let tailPokes: number[] = [];
  let hissCooldownUntil = -Infinity;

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

  const startHiss = async (): Promise<void> => {
    tailPokes = [];
    // 冷卻截止自觸發起算（4s 哈氣＋15s），被睡覺等中斷亦不縮短（同 Game Core negativeCooldownEndsAt）。
    hissCooldownUntil = now() + HISS_MS + HISS_COOLDOWN_MS;
    // 連戳可能落在摸摸／吃飯動畫播放中：中斷該動畫，舞台主軌先回 idle 再進哈氣。
    const interrupted = state.coreAnimIndex !== ANIM_IDLE;
    if (actionTimer !== null) deps.clearTimer(actionTimer);
    actionTimer = null;
    emit({ coreAnimIndex: ANIM_IDLE, hissing: true, region: undefined });
    if (interrupted) void enqueue(() => deps.apply(ANIM_IDLE));
    const h = deps.setTimer(() => {
      if (actionTimer !== h) return;
      actionTimer = null;
      emit({ hissing: false });
      void enqueue(async () => { await deps.setHissing?.(false); });
    }, HISS_MS);
    actionTimer = h;
    await enqueue(async () => { await deps.setHissing?.(true); });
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
      // 點身體下半部（摸背 back 或尾巴 tail）都算一次戳（D-262-18），點頭不算；
      // 每次都計數（同 Game Core 逐次計 PokePet），動畫播放中的連點也算；
      // 哈氣中與冷卻中不記錄（同 Game Core behavior-engine「4s 動畫＋15s 冷卻期間之 Poke 不記錄」）。
      if ((region === 'tail' || region === 'back') && state.hissing !== true && now() >= hissCooldownUntil) {
        const t = now();
        tailPokes = tailPokes.filter((x) => t - x <= POKE_WINDOW_MS); // 閉區間，同 Game Core [now - 10s, now]
        tailPokes.push(t);
        if (tailPokes.length > POKE_TRIGGER_MIN_EXCLUSIVE) {
          await startHiss();
          return;
        }
      }
      await playTimed(ANIM_PET, PET_MS, region);
    },
    async eat() {
      if (disposed || blockedBySleep()) return;
      await playTimed(ANIM_EAT, EAT_MS);
    },
    async sleep() {
      if (disposed || state.isSleeping) return;
      const wasHissing = state.hissing === true;
      clearAction();
      const generation = ++transition;
      emit({ coreAnimIndex: ANIM_SLEEP, isSleeping: true, region: undefined, ...(wasHissing ? { hissing: false } : {}) });
      await enqueue(async () => {
        if (wasHissing) await deps.setHissing?.(false);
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
        if (!disposed) await deps.setHissing?.(state.hissing === true);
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
