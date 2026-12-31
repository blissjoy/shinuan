/**
 * #323 PR-2：App 端的 Game Session（純 TS，可在 Node 測試；不 import react-native）。
 *
 * 持有 `GameEngine`、同步 Clock 持有者與「單一寫入者佇列」：
 * - 時鐘：呼叫端先（非同步）取樣，再把樣本傳入本模組；樣本同時寫入同步 Clock 持有者並作為指令 `timestamp`，
 *   時間只有一個來源。本模組與 Game Core 內都不讀系統時間。
 * - 序列化：取樣後的 dispatch＋存檔排入同一佇列，避免兩次取樣先後亂序而製造人為時鐘回撥。
 * - 例外（D-263-36、38）：存檔寫入失敗→`replaceState(prev)` 回滾並回 SAVE_FAILED；時鐘回撥被拒→回 CLOCK_ROLLBACK 且不寫；
 *   回前景 `advanceTo` 一次補算並寫回（不設上限、不限制時間調快，D-263-37）。
 * - 懸浮窗橋接（#325 PR-2c）：`runBridge` 把「讀時鐘狀態→夾值／重建→結算」整段排進同一佇列，不與畫面端互動交錯。
 */
import { createGameEngine, homeStayMs, shouldReturnHome } from '@shinuan/game-core';
import type { Clock, GameEngine, RandomGenerator } from '@shinuan/game-core';
import {
  ADOPTED_STORAGE_KEY,
  serializeAdoptedV2,
  type AdoptedGameConfig,
  type AdoptedGameState,
  type AsyncKeyValueStorage,
  type SaveClockSample,
} from './adopted-save';
import type { KittenView } from '@shinuan/adoption-flow';
import { mapLandedToCommand } from '@shinuan/motion-physics/orchestration';

export const SAVE_FAILED_MESSAGE = '儲存失敗，請再試一次';
export const CLOCK_ROLLBACK_MESSAGE = '手機時間異常，暫時無法互動';
/** 小幅時鐘倒退的夾值上限（D-263-20、契約 §7.3 第 2 點）；超過才視為真正回撥。 */
export const CLOCK_CLAMP_MS = 5000;

/** `eat`／`water`：把免費飼料／水補滿碗（§8.C.4）；`empty_*`：倒掉；`clean_litter_box`：清理貓砂盆（§8.C.5）。 */
export type InteractionKind = 'pet' | 'poke' | 'play' | 'eat' | 'water' | 'empty_food' | 'empty_water' | 'lock_door' | 'unlock_door' | 'clean_litter_box';
export const EAT_ITEM_ID = 'free_basic_kibble';
export const WATER_ITEM_ID = 'free_fresh_water';

/** 型別由 game-core 推導（D-263-38）。 */
export type GameSessionCommand = Parameters<GameEngine['dispatch']>[0];
export type GameSessionEngineResult = ReturnType<GameEngine['dispatch']>;
export type GameSessionOutcome = GameSessionEngineResult['outcomes'][number];

export interface NeedsAndCoins {
  readonly hunger: number;
  readonly hydration: number;
  readonly mood: number;
  readonly health: number;
  /** 積分（整數；無條件捨去僅供顯示）。 */
  readonly coins: number;
}

export type SessionActionResult =
  | {
      readonly ok: true;
      readonly result: GameSessionEngineResult;
      /** 首筆指令結果（供 UI 判斷 executed／rejected／ignored；advance 時為 null）。 */
      readonly outcome: GameSessionOutcome | null;
      readonly needsAndCoins: NeedsAndCoins;
      /** 僅回前景補算：補算成功但寫回失敗（記憶體保留補算結果）。 */
      readonly saveFailed: boolean;
    }
  | {
      readonly ok: false;
      readonly kind: 'CLOCK_ROLLBACK' | 'SAVE_FAILED' | 'ENGINE_ERROR';
      readonly message: string;
      readonly needsAndCoins: NeedsAndCoins;
    };

export type GameSessionEvents = GameSessionEngineResult['events'];

/** 丟玩具時貓在家或在外；型別由 game-core 推導（D-263-38）。 */
export type ToyLocation = Extract<GameSessionCommand, { readonly type: 'PlayToy' }>['location'];
type ToyThrown = Extract<GameSessionEvents[number], { readonly type: 'ToyThrown' }>;
/** 丟玩具當下貓的狀況：在家醒著、在家睡覺、在外面。 */
export type ToySituation = ToyThrown['situation'];

export type ToyThrowResult =
  | (Extract<SessionActionResult, { readonly ok: true }> & Pick<ToyThrown, 'joined' | 'situation'> & { readonly stay?: HomeStay })
  | Extract<SessionActionResult, { readonly ok: false }>;

export interface GameSessionOptions {
  readonly config: AdoptedGameConfig;
  readonly initialState: AdoptedGameState;
  /** 存檔外層顯示用資料（與 v1 相同的 name／kitten）。 */
  readonly kitten: KittenView;
  readonly kv: AsyncKeyValueStorage;
  /** 執行期隨機數（依 D-263-10 / ADR 提案由呼叫端決定種子）。 */
  readonly rng: RandomGenerator;
  /** 建立當下已取得的第一筆時鐘樣本。 */
  readonly initialSample: SaveClockSample;
  readonly log?: (message: string) => void;
  /** 結算成立（未回滾）的事件；貓咪日記由此記錄。 */
  readonly onEvents?: (events: GameSessionEvents) => void;
}

/** 環境可行性（D-263-61 P-2 A）；型別由 game-core 推導（D-263-38）。 */
export type SessionAffordances = NonNullable<Parameters<GameEngine['setAffordances']>[0]>;

/** `called`：玩家叫回；`self_feeding`：回家吃喝。型別由 game-core 推導（D-263-38）。 */
export type HomeReturnReason = Parameters<GameEngine['recordHomeReturn']>[1];

/** 貓回家的時刻與在家停留的毫秒數（§8.B.4 第 6 點）；停留自 `returnedAt` 起算。 */
export interface HomeStay {
  readonly returnedAt: number;
  readonly stayMs: number;
}

/** 懸浮窗橋接在佇列內可用的操作；只在 `runBridge` 的工作執行期間有效。橋接只開放 `pet`／`poke`（D-263-17）。 */
export interface BridgeOps {
  /** 觸碰結算：與 `applyInteraction` 同一路徑（需求、積分、每日上限、存檔、失敗回滾）。 */
  applyInteraction(kind: 'pet' | 'poke', sample: SaveClockSample, gesture?: 'double_tap'): Promise<SessionActionResult>;
  /** 落地：`TriggerLanding`；不逐次寫存檔，跨日結算時寫一次。[afterDrag]：玩家拖曳放下。 */
  applyLanding(dropHeightRatio: number, sample: SaveClockSample, afterDrag?: boolean): Promise<SessionActionResult>;
  /** 推進時間；不逐次寫存檔，只在本次推進發生跨日結算時寫一次（D-263-82 Q1），寫入失敗於下次再試。 */
  advanceForBridge(sample: SaveClockSample): Promise<SessionActionResult>;
  /** 只重建行為決策狀態（契約 §7.3 第 3 點），寵物狀態不變。 */
  resetBehaviorRuntime(): void;
}

export interface GameSession {
  /** `gesture` 只用於摸頭。 */
  applyInteraction(kind: InteractionKind, sample: SaveClockSample, gesture?: 'double_tap', affordances?: SessionAffordances): Promise<SessionActionResult>;
  /** 丟玩具（PRD §8.D）：只判定貓答不答應並存檔，不套用陪玩；貓開始玩時另以 `applyInteraction('play')` 套用一次。從外面答應回家時附 `stay`。 */
  throwToy(sample: SaveClockSample, location: ToyLocation, affordances?: SessionAffordances): Promise<ToyThrowResult>;
  advanceToForeground(sample: SaveClockSample, affordances?: SessionAffordances): Promise<SessionActionResult>;
  /** 前景定時推進（P-7 T1）：只推進記憶體狀態，不寫存檔；經同一佇列並更新時鐘樣本。 */
  advanceInMemory(sample: SaveClockSample, affordances?: SessionAffordances): Promise<SessionActionResult>;
  /** 首頁跳躍結束（#333）：以高度 0 的落地結束 Game Core 的跳躍決策，不觸發掉落反應；不寫存檔。[afterDrag]：玩家拖曳放下，Game Core 接著先站再走。 */
  finishJump(sample: SaveClockSample, affordances?: SessionAffordances, afterDrag?: boolean): Promise<SessionActionResult>;
  /** 貓走到目的地，或到不了（§8.B.5）：由 Game Core 決定接下來做什麼；不寫存檔。 */
  reachDestination(sample: SaveClockSample, reached: boolean, affordances?: SessionAffordances): Promise<SessionActionResult>;
  /** 玩家點地板（§8.B.5）：貓要不要過來由 Game Core 決定；不寫存檔。 */
  tapFloor(sample: SaveClockSample, affordances?: SessionAffordances): Promise<SessionActionResult>;
  /**
   * 在單一寫入者佇列內執行一次橋接處理。`affordances` 只在這次處理期間有效，結束後回到缺省（全部不可），
   * 避免叫回家後 Game Core 仍決定跳台而等不到落地回報。
   */
  runBridge<T>(affordances: SessionAffordances, job: (ops: BridgeOps) => Promise<T>): Promise<T>;
  /** 補算到現在並判定這個時段要不要自己出門（§8.B.4）；存檔成功才算數，失敗即還原並回 false。 */
  checkOuting(sample: SaveClockSample, overlayPermitted: boolean): Promise<boolean>;
  /** 吃完後能不能再出門（§8.B.4 第 6 點）：補算到現在，不擲機率也不用掉時段；存檔失敗即還原並回 false。 */
  canGoOutAgain(sample: SaveClockSample, overlayPermitted: boolean): Promise<boolean>;
  /** 貓自己出門且真的到了桌面：累計「好奇」。存檔失敗時保留在記憶體，由下一次存檔補上。 */
  recordWentOut(sample: SaveClockSample): Promise<void>;
  /** 放養開始：清掉上一次的「該回家」。 */
  beginOuting(): Promise<void>;
  /** 放養開始後已有自己吃喝，貓該回家（§8.B.4 第 6 點）；維持到下次放養開始。 */
  needsReturnHome(): boolean;
  /** 記錄貓已回家，用掉的時段依原因而定（§8.B.4 第 7 點）。存檔失敗時保留在記憶體，由下一次存檔補上，仍回傳停留時間；時鐘回撥或已停用為 null。 */
  recordHomeReturn(sample: SaveClockSample, how: HomeReturnReason): Promise<HomeStay | null>;
  /** 換成其他分頁已存檔的同一隻貓狀態（只有網頁使用）；不寫存檔，行為決策狀態重新建立。 */
  replaceFromSave(state: AdoptedGameState): Promise<void>;
  /**
   * 停用此 session（重置、換貓）：之後不再寫存檔；回傳的 Promise 於進行中的工作結束後完成，
   * 呼叫端等它完成再清除存檔，避免舊貓被寫回。
   */
  close(): Promise<void>;
  getNeedsAndCoins(): NeedsAndCoins;
  getEngine(): GameEngine;
  /** 最近一次時鐘樣本的時區。 */
  getTimezoneOffsetMinutes(): number;
}

export function toNeedsAndCoins(state: AdoptedGameState): NeedsAndCoins {
  const p = state.pet;
  return {
    hunger: p.needs.hunger,
    hydration: p.needs.hydration,
    mood: p.needs.mood,
    health: p.health,
    coins: Math.floor(p.coins),
  };
}

export function commandFor(kind: InteractionKind, timestamp: number, gesture?: 'double_tap'): GameSessionCommand {
  switch (kind) {
    case 'pet':
      return { type: 'PetCat', timestamp, ...(gesture !== undefined && { gesture }) };
    case 'poke':
      return { type: 'PokePet', timestamp };
    case 'eat':
      return { type: 'FillBowl', timestamp, bowl: 'food', itemId: EAT_ITEM_ID };
    case 'water':
      return { type: 'FillBowl', timestamp, bowl: 'water', itemId: WATER_ITEM_ID };
    case 'play':
      return { type: 'PlayWithPet', timestamp };
    case 'lock_door':
    case 'unlock_door':
      return { type: 'SetHomeDoor', timestamp, locked: kind === 'lock_door' };
    case 'empty_food':
      return { type: 'EmptyBowl', timestamp, bowl: 'food' };
    case 'empty_water':
      return { type: 'EmptyBowl', timestamp, bowl: 'water' };
    case 'clean_litter_box':
      return { type: 'CleanLitterBox', timestamp };
  }
}

const hasDayRollover = (r: GameSessionEngineResult): boolean => r.events.some((ev) => ev.type === 'DayRolledOver');

export function createGameSession(opts: GameSessionOptions): GameSession {
  let last: SaveClockSample | null = opts.initialSample;
  // 同步 Clock 持有者：未取樣前呼叫即拋錯，不退回系統時間。
  const clock: Clock = {
    now: () => {
      if (last === null) throw new Error('game-session: clock not sampled');
      return last.wallMs;
    },
    getTimezoneOffsetMinutes: () => {
      if (last === null) throw new Error('game-session: clock not sampled');
      return last.timezoneOffsetMinutes;
    },
  };
  const engine = createGameEngine({ clock, rng: opts.rng, config: opts.config, initialState: opts.initialState });
  const log = opts.log ?? (() => undefined);

  // 單一寫入者佇列：前一筆（無論成敗）結束後才執行下一筆。
  let tail: Promise<unknown> = Promise.resolve();
  const enqueue = <T>(job: () => Promise<T>): Promise<T> => {
    const run = tail.then(job, job);
    tail = run.catch(() => undefined);
    return run;
  };

  let closed = false;
  /** 橋接推進跨日後存檔失敗：下次橋接處理再試，或由任何一次成功存檔補上。 */
  let rolloverSavePending = false;
  let returnHome = false;
  /** 結算成立（未回滾）後呼叫。 */
  const settled = (result: GameSessionEngineResult): void => {
    if (shouldReturnHome(result.events)) returnHome = true;
    opts.onEvents?.(result.events);
  };
  const persist = async (state: AdoptedGameState): Promise<void> => {
    if (closed) throw new Error('session 已停用');
    await opts.kv.setItem(ADOPTED_STORAGE_KEY, serializeAdoptedV2({ name: state.pet.name, kitten: opts.kitten, gameState: state }));
    rolloverSavePending = false;
  };

  const fail = (kind: 'CLOCK_ROLLBACK' | 'SAVE_FAILED' | 'ENGINE_ERROR', message: string): SessionActionResult => ({
    ok: false,
    kind,
    message,
    needsAndCoins: toNeedsAndCoins(engine.getState()),
  });

  /**
   * 畫面端取樣後、排到執行前，懸浮窗橋接可能已把時間推進到稍後；相差 `CLOCK_CLAMP_MS` 以內以已知時間結算，
   * 不誤判為時鐘回撥。只能在佇列內呼叫。
   */
  const clampSample = (sample: SaveClockSample): SaveClockSample => {
    const known = Math.max(engine.getState().pet.lastSimulatedAt, engine.getBehaviorState().lastEvaluatedAt ?? -Infinity);
    return known > sample.wallMs && known - sample.wallMs <= CLOCK_CLAMP_MS ? { ...sample, wallMs: known } : sample;
  };

  /** 事件中的回家時刻與停留時間；沒有回家為 null。 */
  const stayOf = (events: GameSessionEvents): HomeStay | null => {
    const back = events.find((ev) => ev.type === 'PetReturnedHome');
    return back === undefined ? null : { returnedAt: back.timestamp, stayMs: homeStayMs(engine.getState().pet, back.timestamp) };
  };

  /** 互動結算本體；只能在佇列內呼叫。 */
  const settleInteraction = async (command: GameSessionCommand, sample: SaveClockSample): Promise<SessionActionResult> => {
    const prev = engine.getState();
    last = sample;
    let result: GameSessionEngineResult;
    try {
      result = engine.dispatch(command);
    } catch (e) {
      log(`game-session: dispatch 失敗（${e instanceof Error ? e.message : String(e)}）`);
      engine.replaceState(prev);
      return fail('ENGINE_ERROR', SAVE_FAILED_MESSAGE);
    }
    const outcome = result.outcomes[0] ?? null;
    if (outcome !== null && (outcome.rollbackTick || outcome.reason === 'CLOCK_OR_DATE_ROLLBACK')) {
      // 時鐘回撥：互動不生效、不寫存檔（狀態在回撥 Tick 內不變）。
      return fail('CLOCK_ROLLBACK', CLOCK_ROLLBACK_MESSAGE);
    }
    const stopped = closed; // 排隊期間已停用：不是存檔失敗，回空訊息、不記錯誤
    try {
      await persist(result.state);
    } catch (e) {
      if (stopped) {
        engine.replaceState(prev);
        return fail('SAVE_FAILED', '');
      }
      log(`game-session: 存檔失敗，回滾（${e instanceof Error ? e.message : String(e)}）`);
      engine.replaceState(prev);
      return fail('SAVE_FAILED', SAVE_FAILED_MESSAGE);
    }
    settled(result);
    return { ok: true, result, outcome, needsAndCoins: toNeedsAndCoins(result.state), saveFailed: false };
  };

  /** 橋接推進／落地本體；只能在佇列內呼叫。 */
  const settleForBridge = async (label: string, sample: SaveClockSample, run: () => GameSessionEngineResult): Promise<SessionActionResult> => {
    const prev = engine.getState();
    last = sample;
    let result: GameSessionEngineResult;
    try {
      result = run();
    } catch (e) {
      log(`game-session: ${label}失敗（${e instanceof Error ? e.message : String(e)}）`);
      engine.replaceState(prev);
      return fail('ENGINE_ERROR', SAVE_FAILED_MESSAGE);
    }
    if (sample.wallMs < prev.pet.lastSimulatedAt || result.events.some((ev) => ev.type === 'ClockRollbackDetected')) {
      return fail('CLOCK_ROLLBACK', CLOCK_ROLLBACK_MESSAGE);
    }
    settled(result);
    if (hasDayRollover(result)) rolloverSavePending = true;
    let saveFailed = false;
    if (rolloverSavePending) {
      try {
        await persist(result.state);
      } catch (e) {
        log(`game-session: 跨日存檔失敗，下次再試（${e instanceof Error ? e.message : String(e)}）`);
        saveFailed = true;
      }
    }
    return { ok: true, result, outcome: result.outcomes[0] ?? null, needsAndCoins: toNeedsAndCoins(result.state), saveFailed };
  };

  /** 出門判定：`save` 為真時存檔成功才算數，失敗即還原並回 false。 */
  const settleOuting = (raw: SaveClockSample, judge: (nowMs: number) => { readonly go: boolean; readonly save: boolean; readonly events: GameSessionEvents }): Promise<boolean> =>
    enqueue(async () => {
      const sample = clampSample(raw);
      const prev = engine.getState();
      last = sample;
      try {
        const { go, save, events } = judge(sample.wallMs);
        if (save) await persist(engine.getState());
        opts.onEvents?.(events);
        return go;
      } catch (e) {
        log(`game-session: 出門判定未完成，還原（${e instanceof Error ? e.message : String(e)}）`);
        engine.replaceState(prev);
        return false;
      }
    });

  const bridgeOps: BridgeOps = {
    applyInteraction: (kind, sample, gesture) => settleInteraction(commandFor(kind, sample.wallMs, gesture), sample),
    applyLanding: (dropHeightRatio, sample, afterDrag = false) =>
      settleForBridge('落地', sample, () =>
        engine.dispatch({
          ...mapLandedToCommand({ type: 'Landed', platformId: null, dropHeightRatio, source: 'fall' }, sample.wallMs),
          ...(afterDrag && { afterDrag }),
        }),
      ),
    advanceForBridge: (sample) => settleForBridge('橋接推進', sample, () => engine.advanceTo(sample.wallMs)),
    resetBehaviorRuntime: () => engine.replaceState(engine.getState()),
  };

  return {
    getEngine: () => engine,
    getTimezoneOffsetMinutes: () => (last ?? opts.initialSample).timezoneOffsetMinutes,
    getNeedsAndCoins: () => toNeedsAndCoins(engine.getState()),

    runBridge: (affordances, job) =>
      enqueue(async () => {
        try {
          engine.setAffordances(affordances);
          return await job(bridgeOps);
        } finally {
          engine.setAffordances(undefined);
        }
      }),

    checkOuting: (raw, overlayPermitted) =>
      settleOuting(raw, (nowMs) => {
        const { kind, result } = engine.checkOuting(nowMs, overlayPermitted);
        return { go: kind === 'go', save: kind !== 'clock_rollback', events: result.events };
      }),
    canGoOutAgain: (raw, overlayPermitted) =>
      settleOuting(raw, (nowMs) => {
        const prev = engine.getState();
        const { kind, result } = engine.checkOutingAgain(nowMs, overlayPermitted);
        return { go: kind === 'go', save: engine.getState() !== prev, events: result.events };
      }),

    beginOuting: () =>
      enqueue(async () => {
        returnHome = false;
      }),
    needsReturnHome: () => returnHome,

    recordWentOut: (raw) =>
      enqueue(async () => {
        const sample = clampSample(raw);
        last = sample;
        const prev = engine.getState();
        const { events } = engine.recordWentOut(sample.wallMs);
        if (engine.getState() === prev) return;
        opts.onEvents?.(events);
        if (closed) return;
        try {
          await persist(engine.getState());
        } catch (e) {
          log(`game-session: 記錄出門存檔失敗，下次再存（${e instanceof Error ? e.message : String(e)}）`);
        }
      }),

    recordHomeReturn: (raw, how) =>
      enqueue(async () => {
        const sample = clampSample(raw);
        last = sample;
        const { events } = engine.recordHomeReturn(sample.wallMs, how);
        opts.onEvents?.(events);
        const stay = stayOf(events);
        if (closed) return null;
        try {
          await persist(engine.getState());
        } catch (e) {
          log(`game-session: 記錄回家寫回失敗（${e instanceof Error ? e.message : String(e)}）`);
        }
        return stay;
      }),

    replaceFromSave: (state) =>
      enqueue(async () => {
        engine.replaceState(state);
        rolloverSavePending = false;
      }),

    close: () => {
      closed = true;
      return tail.then(() => undefined);
    },

    applyInteraction: (kind, raw, gesture, affordances) =>
      enqueue(() => {
        const sample = clampSample(raw);
        return settleWith(affordances, commandFor(kind, sample.wallMs, gesture), sample);
      }),

    throwToy: (raw, location, affordances) =>
      enqueue(async (): Promise<ToyThrowResult> => {
        const sample = clampSample(raw);
        const r = await settleWith(affordances, { type: 'PlayToy', timestamp: sample.wallMs, location }, sample);
        if (!r.ok) return r;
        const thrown = r.result.events.find((ev): ev is ToyThrown => ev.type === 'ToyThrown');
        if (thrown === undefined) throw new Error('game-session: PlayToy 沒有判定結果');
        const stay = stayOf(r.result.events);
        return { ...r, joined: thrown.joined, situation: thrown.situation, ...(stay !== null && { stay }) };
      }),

    advanceToForeground: (raw, affordances) =>
      enqueue(async () => {
        const sample = clampSample(raw);
        const prev = engine.getState();
        last = sample;
        let result: GameSessionEngineResult;
        engine.setAffordances(affordances);
        try {
          result = engine.advanceTo(sample.wallMs);
        } catch (e) {
          log(`game-session: advanceTo 失敗（${e instanceof Error ? e.message : String(e)}）`);
          engine.replaceState(prev);
          return fail('ENGINE_ERROR', SAVE_FAILED_MESSAGE);
        } finally {
          engine.setAffordances(undefined);
        }
        if (sample.wallMs < prev.pet.lastSimulatedAt || result.events.some((ev) => ev.type === 'ClockRollbackDetected')) {
          return fail('CLOCK_ROLLBACK', CLOCK_ROLLBACK_MESSAGE);
        }
        settled(result);
        const stopped = closed; // 排隊期間已停用：persist 不寫入，不是存檔失敗，不記錯誤
        let saveFailed = false;
        try {
          await persist(result.state);
        } catch (e) {
          // 補算是確定性的；寫回失敗時保留記憶體結果，由呼叫端提示。
          if (!stopped) log(`game-session: 回前景寫回失敗（${e instanceof Error ? e.message : String(e)}）`);
          saveFailed = true;
        }
        return { ok: true, result, outcome: null, needsAndCoins: toNeedsAndCoins(result.state), saveFailed };
      }),

    finishJump: (raw, affordances, afterDrag = false) =>
      advance(raw, affordances, (at) =>
        engine.dispatch({ ...mapLandedToCommand({ type: 'Landed', platformId: null, dropHeightRatio: 0, source: 'jump' }, at), ...(afterDrag && { afterDrag }) }),
      ),
    reachDestination: (raw, reached, affordances) => advance(raw, affordances, (at) => engine.dispatch({ type: 'DestinationReached', timestamp: at, reached })),
    tapFloor: (raw, affordances) => advance(raw, affordances, (at) => engine.dispatch({ type: 'TapFloor', timestamp: at })),
    advanceInMemory: (raw, affordances) => advance(raw, affordances, (at) => engine.advanceTo(at)),
  };

  /** 首頁的互動結算，只在這次期間帶能力。橋接的能力由 `runBridge` 設定，不經過這裡。 */
  async function settleWith(affordances: SessionAffordances | undefined, command: GameSessionCommand, sample: SaveClockSample): Promise<SessionActionResult> {
    engine.setAffordances(affordances);
    try {
      return await settleInteraction(command, sample);
    } finally {
      engine.setAffordances(undefined);
    }
  }

  /** 只推進記憶體狀態、不寫存檔的工作。 */
  function advance(raw: SaveClockSample, affordances: SessionAffordances | undefined, job: (at: number) => GameSessionEngineResult): Promise<SessionActionResult> {
    return enqueue(async () => {
      const sample = clampSample(raw);
      const prev = engine.getState();
      last = sample;
      let result: GameSessionEngineResult;
      engine.setAffordances(affordances);
      try {
        result = job(sample.wallMs);
      } catch (e) {
        log(`game-session: 前景推進失敗（${e instanceof Error ? e.message : String(e)}）`);
        engine.replaceState(prev);
        return fail('ENGINE_ERROR', SAVE_FAILED_MESSAGE);
      } finally {
        engine.setAffordances(undefined);
      }
      if (sample.wallMs < prev.pet.lastSimulatedAt || result.events.some((ev) => ev.type === 'ClockRollbackDetected')) {
        return fail('CLOCK_ROLLBACK', CLOCK_ROLLBACK_MESSAGE);
      }
      settled(result);
      // 前景推進本身不寫存檔（D-263-61 P-7 T1）；放養中若由它先跨日，留給下一次橋接處理補寫（D-263-82 Q1）。
      if (hasDayRollover(result)) rolloverSavePending = true;
      return { ok: true, result, outcome: null, needsAndCoins: toNeedsAndCoins(result.state), saveFailed: false };
    });
  }
}
