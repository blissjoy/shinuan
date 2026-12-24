/**
 * #323 PR-2：App 端的 Game Session（純 TS，可在 Node 測試；不 import react-native）。
 *
 * 持有 `GameEngine`、同步 Clock 持有者與「單一寫入者佇列」：
 * - 時鐘：呼叫端先（非同步）取樣，再把樣本傳入本模組；樣本同時寫入同步 Clock 持有者並作為指令 `timestamp`，
 *   時間只有一個來源。本模組與 Game Core 內都不讀系統時間。
 * - 序列化：取樣後的 dispatch＋存檔排入同一佇列，避免兩次取樣先後亂序而製造人為時鐘回撥。
 * - 例外（D-263-36、38）：存檔寫入失敗→`replaceState(prev)` 回滾並回 SAVE_FAILED；時鐘回撥被拒→回 CLOCK_ROLLBACK 且不寫；
 *   回前景 `advanceTo` 一次補算並寫回（不設上限、不限制時間調快，D-263-37）。
 */
import { createGameEngine } from '@shinuan/game-core';
import type { Clock, GameEngine, RandomGenerator } from '@shinuan/game-core';
import {
  ADOPTED_STORAGE_KEY,
  serializeAdoptedV2,
  type AdoptedGameConfig,
  type AdoptedGameState,
  type AsyncKeyValueStorage,
  type SaveClockSample,
} from '../view-model/adoption-ux';
import type { KittenView } from '@shinuan/adoption-flow';

export const SAVE_FAILED_MESSAGE = '儲存失敗，請再試一次';
export const CLOCK_ROLLBACK_MESSAGE = '手機時間異常，暫時無法互動';

export type InteractionKind = 'pet' | 'poke' | 'eat' | 'water';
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
}

export interface GameSession {
  applyInteraction(kind: InteractionKind, sample: SaveClockSample): Promise<SessionActionResult>;
  advanceToForeground(sample: SaveClockSample): Promise<SessionActionResult>;
  /** 前景定時推進（P-7 T1）：只推進記憶體狀態，不寫存檔；經同一佇列並更新時鐘樣本。 */
  advanceInMemory(sample: SaveClockSample): Promise<SessionActionResult>;
  getNeedsAndCoins(): NeedsAndCoins;
  getEngine(): GameEngine;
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

export function commandFor(kind: InteractionKind, timestamp: number): GameSessionCommand {
  switch (kind) {
    case 'pet':
      return { type: 'PetCat', timestamp };
    case 'poke':
      return { type: 'PokePet', timestamp };
    case 'eat':
      return { type: 'FeedPet', timestamp, itemId: EAT_ITEM_ID };
    case 'water':
      return { type: 'DrinkWater', timestamp, itemId: WATER_ITEM_ID };
  }
}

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

  const persist = (state: AdoptedGameState): Promise<void> =>
    opts.kv.setItem(ADOPTED_STORAGE_KEY, serializeAdoptedV2({ name: state.pet.name, kitten: opts.kitten, gameState: state }));

  const fail = (kind: 'CLOCK_ROLLBACK' | 'SAVE_FAILED' | 'ENGINE_ERROR', message: string): SessionActionResult => ({
    ok: false,
    kind,
    message,
    needsAndCoins: toNeedsAndCoins(engine.getState()),
  });

  return {
    getEngine: () => engine,
    getNeedsAndCoins: () => toNeedsAndCoins(engine.getState()),

    applyInteraction: (kind, sample) =>
      enqueue(async () => {
        const prev = engine.getState();
        last = sample;
        let result: GameSessionEngineResult;
        try {
          result = engine.dispatch(commandFor(kind, sample.wallMs));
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
        try {
          await persist(result.state);
        } catch (e) {
          log(`game-session: 存檔失敗，回滾（${e instanceof Error ? e.message : String(e)}）`);
          engine.replaceState(prev);
          return fail('SAVE_FAILED', SAVE_FAILED_MESSAGE);
        }
        return { ok: true, result, outcome, needsAndCoins: toNeedsAndCoins(result.state), saveFailed: false };
      }),

    advanceToForeground: (sample) =>
      enqueue(async () => {
        const prev = engine.getState();
        last = sample;
        let result: GameSessionEngineResult;
        try {
          result = engine.advanceTo(sample.wallMs);
        } catch (e) {
          log(`game-session: advanceTo 失敗（${e instanceof Error ? e.message : String(e)}）`);
          engine.replaceState(prev);
          return fail('ENGINE_ERROR', SAVE_FAILED_MESSAGE);
        }
        if (sample.wallMs < prev.pet.lastSimulatedAt || result.events.some((ev) => ev.type === 'ClockRollbackDetected')) {
          return fail('CLOCK_ROLLBACK', CLOCK_ROLLBACK_MESSAGE);
        }
        let saveFailed = false;
        try {
          await persist(result.state);
        } catch (e) {
          // 補算是確定性的；寫回失敗時保留記憶體結果，由呼叫端提示。
          log(`game-session: 回前景寫回失敗（${e instanceof Error ? e.message : String(e)}）`);
          saveFailed = true;
        }
        return { ok: true, result, outcome: null, needsAndCoins: toNeedsAndCoins(result.state), saveFailed };
      }),

    advanceInMemory: (sample) =>
      enqueue(async () => {
        const prev = engine.getState();
        last = sample;
        let result: GameSessionEngineResult;
        try {
          result = engine.advanceTo(sample.wallMs);
        } catch (e) {
          log(`game-session: 前景推進失敗（${e instanceof Error ? e.message : String(e)}）`);
          engine.replaceState(prev);
          return fail('ENGINE_ERROR', SAVE_FAILED_MESSAGE);
        }
        if (sample.wallMs < prev.pet.lastSimulatedAt || result.events.some((ev) => ev.type === 'ClockRollbackDetected')) {
          return fail('CLOCK_ROLLBACK', CLOCK_ROLLBACK_MESSAGE);
        }
        return { ok: true, result, outcome: null, needsAndCoins: toNeedsAndCoins(result.state), saveFailed: false };
      }),
  };
}
