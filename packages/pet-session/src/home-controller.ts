/**
 * Home Tier 1 互動純邏輯（純 TS，不 import react-native；計時器以依賴注入，Node 可測）。
 *
 * 純前端暫態：互動時長與連戳哈氣數值引用 Game Core 常數（單一來源），不寫存檔。coreAnimIndex 對照：0 idle、3 睡覺、4 吃、5 摸頭。
 *
 * 重複觸發策略（決定）：動作播放中（pet／eat 計時進行中）再次 pet／eat 一律「忽略」，不重啟計時，
 *   也不給 feedback；播完回 idle 後才可再次觸發。喝水只動 feedback，重複觸發會「重啟」feedback 計時。
 * 睡眠中 pet／eat／water 被忽略並給 feedback「睡覺中，先叫醒牠」（同樣 FEEDBACK_MS 後清除）。
 * sleep 於 pet／eat 播放中觸發：取消該動作計時並直接進入睡眠。
 * 連戳哈氣（D-263-37）：不再由 App 重寫窗口邏輯。點身體下半部（摸背 back 或尾巴 tail）走 `interact('poke')`（Game Core `PokePet`），
 *   其餘走 `interact('pet')`（`PetCat`）；是否哈氣完全依 engine 回傳的行為決策（`hiss`）。哈氣表現（4 秒、中斷進行中動畫）為純前端動畫。
 * 餵食走 `interact('eat')`（`FeedPet(free_basic_kibble)`）、喝水走 `interact('water')`（`DrinkWater(free_fresh_water)`）；
 * 沒有互動時的姿勢（#338）：`setBasePose` 交入 Game Core 決策換算的姿勢；互動、哈氣或手動睡眠進行中先記住，結束後套用最新姿勢。
 *   舞台未提供 `applyPose` 或尚未收到姿勢時，回到站立待機。
 *   interact 回 `ok:false`（儲存失敗／時鐘回撥／存檔版本較新）時該次互動不播動畫，只顯示提示。未提供 interact 時只做動畫（測試用）。
 */

import type { TouchRegion } from '@shinuan/cat-rive-bridge';
import { BEHAVIOR_CONSTANTS } from '@shinuan/game-core';
import type { NeedsAndCoins, SessionActionResult } from './game-session';
import type { HomePose } from './home-pose';

export const PET_MS = BEHAVIOR_CONSTANTS.INTERACTION_DURATION_PET_MS;
export const EAT_MS = BEHAVIOR_CONSTANTS.INTERACTION_DURATION_EAT_MS;
export const WATER_MS = BEHAVIOR_CONSTANTS.INTERACTION_DURATION_WATER_MS;
export const SLEEP_BLOCK_MS = 2000;
export const HISS_MS = BEHAVIOR_CONSTANTS.NEGATIVE_REACTION_DURATION_MS;
/** 互動失敗提示（儲存失敗、時鐘回撥）的顯示時間。 */
export const NOTICE_MS = 3000;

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
  /** 沒有互動時正在顯示的姿勢；互動、哈氣或手動睡眠中為 undefined。 */
  readonly pose?: HomePose | undefined;
}

export type InteractKind = 'pet' | 'poke' | 'eat' | 'water';
export type InteractOutcome =
  | { readonly ok: true; /** engine 行為決策為哈氣（turn_back_angry＋hiss）。 */ readonly hiss: boolean }
  | { readonly ok: false; readonly message: string };

/** Game Session 結果 → 首頁控制器用的精簡結果（哈氣依 engine 回傳的行為決策）。 */
export function outcomeFromSession(r: SessionActionResult): InteractOutcome {
  if (!r.ok) return { ok: false, message: r.message };
  const b = r.result.viewModel.behavior;
  return { ok: true, hiss: b.animationId === 'turn_back_angry' && b.soundId === 'hiss' };
}

/** 首頁需求與積分文字列（整數，無條件捨去）。 */
export function formatNeedsLine(n: NeedsAndCoins): string {
  const f = (v: number): number => Math.floor(v);
  return `飢餓 ${f(n.hunger)}　口渴 ${f(n.hydration)}　心情 ${f(n.mood)}　健康 ${f(n.health)}　積分 ${f(n.coins)}`;
}

/** 顯示內容沒變就沿用舊物件，避免放養時每秒整頁重繪。 */
export function keepShownNeeds(prev: NeedsAndCoins | null, next: NeedsAndCoins): NeedsAndCoins {
  return prev !== null && formatNeedsLine(prev) === formatNeedsLine(next) ? prev : next;
}

export type HomeActionName = 'pet' | 'eat' | 'sleep' | 'wake' | 'water';

export interface HomeControllerDeps {
  apply: (index: number, region?: TouchRegion) => Promise<unknown>;
  setSleeping: (value: boolean) => Promise<unknown>;
  /** 哈氣狀態交給舞台（mouth 4／tail 4／暫停生命動畫）；未提供則只更新 HomeState。 */
  setHissing?: (value: boolean) => Promise<unknown>;
  /** 套用沒互動時的姿勢；null＝離開該姿勢（清除局部動作與睡姿，回到站立）。 */
  applyPose?: (pose: HomePose | null) => Promise<unknown>;
  /** 互動結算入口（App 接 Game Session；#325 橋接亦經同一入口）。未提供時只做動畫。 */
  interact?: (kind: InteractKind) => Promise<InteractOutcome>;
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
  /** 更新沒互動時的姿勢；內容相同時不重寫舞台。 */
  setBasePose(pose: HomePose): void;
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

  let basePose: HomePose | null = null;
  /** 舞台目前停在姿勢上，播動作前須先離開。 */
  let poseOnStage = false;
  const isFree = (): boolean => state.coreAnimIndex === ANIM_IDLE && actionTimer === null && !state.isSleeping && state.hissing !== true;
  const leavePose = async (): Promise<void> => {
    if (!poseOnStage) return;
    poseOnStage = false;
    await deps.applyPose?.(null);
  };
  /** 回到沒互動時的樣子；排隊期間若又開始互動就不寫。 */
  const rest = async (): Promise<void> => {
    if (basePose === null || deps.applyPose === undefined) {
      await deps.apply(ANIM_IDLE);
      return;
    }
    if (!isFree()) return;
    poseOnStage = true;
    await deps.applyPose(basePose);
  };
  const restState = (): Partial<HomeState> => (basePose !== null && deps.applyPose !== undefined ? { pose: basePose } : {});

  const playTimed = async (index: number, ms: number, region?: TouchRegion): Promise<void> => {
    if (state.coreAnimIndex !== ANIM_IDLE || actionTimer !== null) return; // 播放中：忽略
    emit({ coreAnimIndex: index, region, pose: undefined });
    const h = deps.setTimer(() => {
      if (actionTimer !== h) return;
      actionTimer = null;
      emit({ coreAnimIndex: ANIM_IDLE, region: undefined, ...restState() });
      void enqueue(rest);
    }, ms);
    actionTimer = h;
    await enqueue(async () => {
      await leavePose();
      await (region ? deps.apply(index, region) : deps.apply(index));
    });
  };

  const startHiss = async (): Promise<void> => {
    // 連戳可能落在摸摸／吃飯動畫播放中：中斷該動畫，舞台主軌先回 idle 再進哈氣。
    const interrupted = state.coreAnimIndex !== ANIM_IDLE;
    if (actionTimer !== null) deps.clearTimer(actionTimer);
    actionTimer = null;
    emit({ coreAnimIndex: ANIM_IDLE, hissing: true, region: undefined, pose: undefined });
    if (interrupted) void enqueue(() => deps.apply(ANIM_IDLE));
    const h = deps.setTimer(() => {
      if (actionTimer !== h) return;
      actionTimer = null;
      emit({ hissing: false, ...restState() });
      void enqueue(async () => {
        await deps.setHissing?.(false);
        if (basePose !== null && deps.applyPose !== undefined) await rest();
      });
    }, HISS_MS);
    actionTimer = h;
    await enqueue(async () => {
      await leavePose();
      await deps.setHissing?.(true);
    });
  };

  const blockedBySleep = (): boolean => {
    if (!state.isSleeping) return false;
    showFeedback(SLEEPING_BLOCK_FEEDBACK, SLEEP_BLOCK_MS);
    return true;
  };

  /** 結算一次互動；失敗只顯示提示並回 null（該次互動不生效，不播動畫）。 */
  const settle = async (kind: InteractKind): Promise<InteractOutcome | null> => {
    if (deps.interact === undefined) return { ok: true, hiss: false };
    let r: InteractOutcome;
    try {
      r = await deps.interact(kind);
    } catch (e) {
      r = { ok: false, message: e instanceof Error ? e.message : String(e) };
    }
    if (disposed) return null;
    if (!r.ok) {
      showFeedback(r.message, NOTICE_MS);
      return null;
    }
    return r;
  };

  return {
    getState: () => state,
    async pet(region) {
      if (disposed || blockedBySleep()) return;
      // 點身體下半部（摸背 back 或尾巴 tail）走 PokePet，點頭走 PetCat；哈氣與否完全依 Game Core 行為決策（D-263-37）。
      const poke = region === 'tail' || region === 'back';
      if (!poke && (state.coreAnimIndex !== ANIM_IDLE || actionTimer !== null)) return; // 摸頭播放中：忽略，不結算（連戳則逐次結算）
      const r = await settle(poke ? 'poke' : 'pet');
      if (r === null || disposed) return;
      if (poke && r.ok && r.hiss && state.hissing !== true) {
        await startHiss();
        return;
      }
      await playTimed(ANIM_PET, PET_MS, region);
    },
    async eat() {
      if (disposed || blockedBySleep()) return;
      if (state.coreAnimIndex !== ANIM_IDLE || actionTimer !== null) return; // 播放中：忽略，不結算
      if ((await settle('eat')) === null || disposed) return;
      await playTimed(ANIM_EAT, EAT_MS);
    },
    async sleep() {
      if (disposed || state.isSleeping) return;
      const wasHissing = state.hissing === true;
      clearAction();
      const generation = ++transition;
      emit({ coreAnimIndex: ANIM_SLEEP, isSleeping: true, region: undefined, pose: undefined, ...(wasHissing ? { hissing: false } : {}) });
      await enqueue(async () => {
        if (wasHissing) await deps.setHissing?.(false);
        await leavePose();
        await deps.apply(ANIM_SLEEP);
        if (!disposed && transition === generation) await deps.setSleeping(true);
      });
    },
    async wake() {
      if (disposed || !state.isSleeping) return;
      clearAction();
      const generation = ++transition;
      emit({ coreAnimIndex: ANIM_IDLE, isSleeping: false, ...restState() });
      await enqueue(async () => {
        await deps.setSleeping(false);
        if (!disposed && transition === generation && state.coreAnimIndex === ANIM_IDLE) await rest();
      });
    },
    async water() {
      if (disposed || blockedBySleep()) return;
      if ((await settle('water')) === null || disposed) return;
      showFeedback(WATER_FEEDBACK, WATER_MS); // 只出現 feedback，不借用 eat，coreAnimIndex 不變
    },
    syncStage() {
      return enqueue(async () => {
        poseOnStage = false; // 舞台剛重建，沒有任何姿勢
        if (state.pose !== undefined) {
          await rest();
          return;
        }
        const { coreAnimIndex, region, isSleeping } = state;
        await deps.apply(coreAnimIndex, region);
        if (!disposed) await deps.setHissing?.(state.hissing === true);
        if (!disposed) await deps.setSleeping(isSleeping);
      });
    },
    setBasePose(pose) {
      if (disposed || basePose?.key === pose.key) return;
      basePose = pose;
      if (deps.applyPose === undefined || !isFree()) return;
      emit({ pose });
      void enqueue(rest);
    },
    dispose() {
      disposed = true;
      clearAction();
      clearFeedbackTimer();
    },
  };
}
