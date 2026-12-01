/**
 * SHINUAN-S4-02 GameEngine 總組裝與 local-cli 端對端整合測試（SPEC-04 設計 §3 第 1 點 `dispatchBatch` 契約第 4 點；
 * 派工包 §2 第 4 點；PO 決策 S4-02 §4 Q1-A～Q5-A）。
 *
 * 強制覆蓋：
 * ① 一次跨越 2～3 個本地午夜之離線補算最多發 `+25` 一次且不補發舊日（D-B01）；
 * ② 混合亂序 `timestamp` 自動升冪不誤觸回撥；跨呼叫時鐘回撥略過仲裁不拋例外（Q2-A）；
 * ③ 同 Tick 多筆指令（含重複命令）嚴格按 4 層序結算，行為切換時恰 1 筆 `BehaviorDecided`、延續中 0 筆（Q1-A）；
 * ④ `ToggleCarePause`（含未暫停時 `false` 冪等 no-op，Q3-A）與照護指令同 Tick 批次行為；
 * ⑤ 同 Tick `[PokePet×4, PetCat]`／`[TriggerLanding, PlayWithPet]` 透過冷卻預判封鎖同 Tick 照護獎勵與記憶（Q5-A）；
 * 以及 CLI 端對端：領養 ➔ 餵食喝水 ➔ 探索購買 ➔ 連戳 4 下冷卻 ➔ 快轉進 CRITICAL ➔ 救援 ➔ 存檔重載（含 `--script` 實際行程）。
 */
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG, BUILT_IN_DEFAULT_PRESET_PARENTS } from '../../packages/config-loader/src/index';
import type { GameCommand, GameEvent, GameState, PetState, RandomGenerator, ValidatedGameConfig } from '../../packages/contracts/src/index';
import {
  ECONOMY_CONSTANTS,
  adoptNewPet,
  advancePetStateTo,
  createGameEngine,
  createInitialDailyLimits,
  createSeededRandom,
  evaluateDailyHighHealthReward,
  groupCommandsByTick,
  orderTickCommands,
  recalculatePetPersonality,
  syncDailyLimitsForDate,
  type GameEngine,
} from '../../packages/game-core/src/index';
import { JsonGameRepository } from '../../packages/storage-json/src/index';
import { createCliApp } from '../../apps/local-cli/src/cli-app';

const CONFIG: ValidatedGameConfig = { ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS };
const TZ = 480;
const HOUR = 3_600_000;
/** 台北本地 2026-12-<d> <h>:<m>。 */
const local = (d: number, h: number, m = 0): number => Date.UTC(2026, 11, d, h, m) - TZ * 60_000;
const DAY1_NOON = local(1, 12);

const tempDirs: string[] = [];
afterEach(async () => {
  while (tempDirs.length > 0) await rm(tempDirs.pop()!, { recursive: true, force: true });
});

interface TestClock {
  t: number;
  now(): number;
  getTimezoneOffsetMinutes(): number;
}

function makeClock(start: number): TestClock {
  const clock: TestClock = { t: start, now: () => clock.t, getTimezoneOffsetMinutes: () => TZ };
  return clock;
}

function countingRng(seed: string): RandomGenerator & { draws: number } {
  const inner = createSeededRandom(seed);
  const rng = {
    draws: 0,
    next(): number {
      rng.draws += 1;
      return inner.next();
    },
  };
  return rng;
}

function freshState(start: number, petOverrides: Partial<PetState> = {}): GameState {
  const adopted = adoptNewPet(
    CONFIG,
    { dailyLimits: createInitialDailyLimits(start, TZ) },
    { mode: 'purebred', fatherBreed: 'domestic', motherBreed: 'domestic', seed: 's4-02-integration', name: '小橘' },
    start,
  );
  if (!adopted.ok) throw new Error(`adoption failed: ${adopted.reason}`);
  return { ...adopted.state, pet: { ...adopted.state.pet, ...petOverrides } };
}

function makeEngine(start: number, petOverrides: Partial<PetState> = {}, rng: RandomGenerator = createSeededRandom('s4-02-it')) {
  const clock = makeClock(start);
  const engine = createGameEngine({ clock, rng, config: CONFIG, initialState: freshState(start, petOverrides) });
  return { engine, clock };
}

const types = (events: readonly GameEvent[]) => events.map((e) => e.type);
const count = (events: readonly GameEvent[], type: GameEvent['type']) => events.filter((e) => e.type === type).length;
const highHealthRewards = (events: readonly GameEvent[]) =>
  events.filter((e) => e.type === 'CoinsChanged' && e.reason === 'DAILY_HIGH_HEALTH_REWARD');

describe('① D-B01：單次推進跨越多個本地午夜，高健康日結獎勵至多發放一次且不補發舊日', () => {
  it('跨 1 個午夜且日結時 health >= 90 && mood >= 80：恰發 +25 一次', () => {
    const { engine } = makeEngine(local(1, 23, 50));
    const result = engine.advanceTo(local(2, 0, 10));
    expect(count(result.events, 'DayRolledOver')).toBe(1);
    expect(highHealthRewards(result.events)).toHaveLength(1);
    expect(result.state.pet.coins).toBe(ECONOMY_CONSTANTS.INITIAL_COINS + ECONOMY_CONSTANTS.DAILY_HIGH_HEALTH_COINS);
    expect(result.state.dailyLimits).toMatchObject({ localDate: '2026-12-02', dailyHighHealthRewardClaimed: true });
  });

  it.each([
    ['2 個午夜', local(1, 23, 30), local(3, 0, 30), 2],
    ['3 個午夜', local(1, 20), local(4, 1), 3],
  ])('一次跨 %s：DayRolledOver 逐日產出，但日結獎勵僅以最終狀態判定一次（與單次參考計算逐欄一致）', (_label, from, to, days) => {
    const { engine } = makeEngine(from);
    const before = engine.getState();
    const result = engine.advanceTo(to);
    expect(count(result.events, 'DayRolledOver')).toBe(days);
    expect(highHealthRewards(result.events).length).toBeLessThanOrEqual(1);

    // 參考：advancePetStateTo ➔ syncDailyLimitsForDate ➔ 人格重算 ➔ 僅一次 evaluateDailyHighHealthReward
    const advanced = advancePetStateTo(before.pet, to, TZ);
    const sync = syncDailyLimitsForDate(before.dailyLimits, to, TZ);
    expect(sync.ok).toBe(true);
    const pet = recalculatePetPersonality(advanced.pet, CONFIG.breeds, to, TZ);
    const reward = evaluateDailyHighHealthReward({ pet, dailyLimits: sync.dailyLimits }, to, TZ);
    expect(result.state.pet.coins).toBe(reward.state.pet.coins);
    expect(result.state.pet.coins - before.pet.coins).toBeLessThanOrEqual(ECONOMY_CONSTANTS.DAILY_HIGH_HEALTH_COINS);
    expect(result.state.dailyLimits).toEqual(reward.state.dailyLimits);
    expect(result.state.pet.needs).toEqual(advanced.pet.needs);
    expect(result.state.pet.health).toBe(advanced.pet.health);
    expect(result.state.pet.ageInDays).toBe(before.pet.ageInDays + days);
  });

  it('批次內單一 Tick 跨 3 個午夜之離線補算亦僅判定一次（不逐筆 DayRolledOver 發放）', () => {
    const { engine } = makeEngine(local(1, 23, 50));
    const result = engine.dispatchBatch([{ type: 'PetCat', timestamp: local(4, 0, 5) }]);
    expect(count(result.events, 'DayRolledOver')).toBe(3);
    expect(highHealthRewards(result.events).length).toBeLessThanOrEqual(1);
    const firstExecuted = types(result.events).indexOf('CommandExecuted');
    expect(firstExecuted).toBeGreaterThan(types(result.events).lastIndexOf('DayRolledOver'));
  });
});

describe('② D-B02 亂序 timestamp 自動升冪、跨呼叫時鐘回撥（Q2-A）', () => {
  it('亂序批次依 timestamp 穩定升冪分組執行，不誤觸時鐘回撥', () => {
    const { engine } = makeEngine(DAY1_NOON);
    const commands: GameCommand[] = [
      { type: 'DrinkWater', timestamp: DAY1_NOON + 20_000 },
      { type: 'FeedPet', timestamp: DAY1_NOON + 10_000, itemId: 'free_basic_kibble' },
      { type: 'PetCat', timestamp: DAY1_NOON + 20_000 },
      { type: 'PlayWithPet', timestamp: DAY1_NOON + 30_000 },
    ];
    expect(groupCommandsByTick(commands).map((g) => g.map((c) => c.type))).toEqual([['FeedPet'], ['DrinkWater', 'PetCat'], ['PlayWithPet']]);
    const result = engine.dispatchBatch(commands);
    expect(count(result.events, 'ClockRollbackDetected')).toBe(0);
    expect(count(result.events, 'CommandRejected')).toBe(0);
    expect(result.outcomes.map((o) => o.command.type)).toEqual(['FeedPet', 'DrinkWater', 'PetCat', 'PlayWithPet']);
    const executedTimestamps = result.events.filter((e) => e.type === 'CommandExecuted').map((e) => e.timestamp);
    expect(executedTimestamps).toEqual([...executedTimestamps].sort((a, b) => a - b));
    expect(count(result.events, 'BehaviorDecided')).toBeLessThanOrEqual(3);
    expect(result.state.pet.lastSimulatedAt).toBe(DAY1_NOON + 30_000);
  });

  it('跨呼叫回撥 Tick：產出 ClockRollbackDetected／CommandRejected、狀態不變、略過仲裁、PetViewModel 維持、Poke 不記帳', () => {
    const { engine } = makeEngine(DAY1_NOON);
    engine.dispatch({ type: 'PokePet', timestamp: DAY1_NOON + 60_000 });
    const stateBefore = engine.getState();
    const runtimeBefore = engine.getBehaviorState();
    const vmBefore = engine.getViewModel();
    const back = DAY1_NOON + 30_000;
    let result!: ReturnType<GameEngine['dispatchBatch']>;
    expect(() => {
      result = engine.dispatchBatch([
        { type: 'PokePet', timestamp: back },
        { type: 'FeedPet', timestamp: back, itemId: 'free_basic_kibble' },
        { type: 'TriggerLanding', timestamp: back, dropHeightRatio: 0.9 },
      ]);
    }).not.toThrow();
    expect(count(result.events, 'ClockRollbackDetected')).toBeGreaterThanOrEqual(1);
    expect(result.events.find((e) => e.type === 'CommandRejected')).toMatchObject({ commandType: 'FeedPet', reason: 'CLOCK_OR_DATE_ROLLBACK' });
    expect(count(result.events, 'BehaviorDecided')).toBe(0);
    expect(result.state).toBe(stateBefore);
    expect(engine.getBehaviorState()).toBe(runtimeBefore);
    expect(result.viewModel).toEqual(vmBefore);
    expect(engine.getBehaviorState().pokeTimestampsMs).toEqual([DAY1_NOON + 60_000]);
    expect(result.outcomes.map((o) => [o.command.type, o.status, o.rollbackTick])).toEqual([
      ['TriggerLanding', 'ignored', true],
      ['PokePet', 'ignored', true],
      ['FeedPet', 'rejected', true],
    ]);
    // 時鐘追回後正常仲裁
    const resumed = engine.advanceTo(DAY1_NOON + 61_000);
    expect(resumed.viewModel.updatedAt).toBe(DAY1_NOON + 61_000);
  });

  it('C-3-A：暫停中 Tick 早於上次仲裁時間但不早於 lastSimulatedAt ➔ 視為回撥：補發 ClockRollbackDetected、經濟指令 CommandRejected、狀態完全不變、略過仲裁', () => {
    const { engine } = makeEngine(DAY1_NOON);
    engine.dispatch({ type: 'ToggleCarePause', timestamp: DAY1_NOON + HOUR, enabled: true });
    engine.advanceTo(DAY1_NOON + 3 * HOUR);
    const stateBefore = engine.getState();
    const runtimeBefore = engine.getBehaviorState();
    const vmBefore = engine.getViewModel();
    expect(stateBefore.pet.lastSimulatedAt).toBe(DAY1_NOON + HOUR);
    expect(runtimeBefore.lastEvaluatedAt).toBe(DAY1_NOON + 3 * HOUR);
    const back = DAY1_NOON + 2 * HOUR;
    let result!: ReturnType<GameEngine['dispatchBatch']>;
    expect(() => {
      result = engine.dispatchBatch([
        { type: 'FeedPet', timestamp: back, itemId: 'free_basic_kibble' },
        { type: 'PetCat', timestamp: back },
        { type: 'PokePet', timestamp: back },
        { type: 'ToggleCarePause', timestamp: back, enabled: false },
        { type: 'BuyItem', timestamp: back, itemId: 'shop_chicken_can' },
      ]);
    }).not.toThrow();
    expect(result.events).toEqual([
      { type: 'ClockRollbackDetected', timestamp: back, lastKnownTimestamp: DAY1_NOON + 3 * HOUR, observedTimestamp: back },
      { type: 'CommandRejected', timestamp: back, commandType: 'FeedPet', reason: 'CLOCK_OR_DATE_ROLLBACK' },
      { type: 'CommandRejected', timestamp: back, commandType: 'PetCat', reason: 'CLOCK_OR_DATE_ROLLBACK' },
      { type: 'CommandRejected', timestamp: back, commandType: 'BuyItem', reason: 'CLOCK_OR_DATE_ROLLBACK' },
    ]);
    expect(result.outcomes.map((o) => [o.command.type, o.status, o.rollbackTick, o.recordedToMemory])).toEqual([
      ['ToggleCarePause', 'ignored', true, false],
      ['PokePet', 'ignored', true, false],
      ['FeedPet', 'rejected', true, false],
      ['PetCat', 'rejected', true, false],
      ['BuyItem', 'rejected', true, false],
    ]);
    expect(result.state).toBe(stateBefore);
    expect(engine.getState().pet.isCarePaused).toBe(true);
    expect(engine.getBehaviorState()).toBe(runtimeBefore);
    expect(result.viewModel).toEqual(vmBefore);
    // 時鐘追回（不早於上次仲裁時間）後恢復正常：真正解除暫停
    const resumed = engine.dispatch({ type: 'ToggleCarePause', timestamp: DAY1_NOON + 3 * HOUR, enabled: false });
    expect(resumed.state.pet.isCarePaused).toBe(false);
    expect(resumed.state.pet.lastSimulatedAt).toBe(DAY1_NOON + 3 * HOUR);
  });

  it('advanceToNow 回撥（clock.now() 早於 lastSimulatedAt）不拋例外且不仲裁', () => {
    const { engine, clock } = makeEngine(DAY1_NOON);
    engine.advanceTo(DAY1_NOON + HOUR);
    clock.t = DAY1_NOON;
    const result = engine.advanceToNow();
    expect(types(result.events)).toEqual(['ClockRollbackDetected']);
  });
});

describe('③ 同 Tick 4 層固定序與每 Tick 至多 1 筆 BehaviorDecided（Q1-A）', () => {
  it('同 Tick [PetCat, BuyItem, FeedPet, DrinkWater, PlayWithPet, PetCat] 依層序結算；行為切換恰 1 筆且位於該 Tick 末尾', () => {
    const { engine } = makeEngine(DAY1_NOON, { needs: { hunger: 50, hydration: 50, mood: 50 } });
    const ts = DAY1_NOON + 10_000;
    const result = engine.dispatchBatch([
      { type: 'PetCat', timestamp: ts },
      { type: 'BuyItem', timestamp: ts, itemId: 'shop_chicken_can' },
      { type: 'FeedPet', timestamp: ts, itemId: 'free_basic_kibble' },
      { type: 'DrinkWater', timestamp: ts },
      { type: 'PlayWithPet', timestamp: ts },
      { type: 'PetCat', timestamp: ts },
    ]);
    const executed = result.events.filter((e) => e.type === 'CommandExecuted').map((e) => (e.type === 'CommandExecuted' ? e.commandType : ''));
    expect(executed).toEqual(['FeedPet', 'DrinkWater', 'PlayWithPet', 'PetCat', 'PetCat', 'BuyItem']);
    expect(count(result.events, 'BehaviorDecided')).toBe(1);
    expect(result.events.at(-1)).toMatchObject({ type: 'BehaviorDecided', decision: { animationId: 'eat', soundId: 'eat_crunch' } });
    expect(result.viewModel.behavior.animationId).toBe('eat');
    // 互動積分：3 筆有效 PlayWithPet／PetCat 各 +5
    expect(result.state.pet.coins).toBe(ECONOMY_CONSTANTS.INITIAL_COINS + 3 * ECONOMY_CONSTANTS.INTERACTION_COINS - 60);
    expect(result.state.pet.memories.totalPets).toBe(2);
    expect(result.state.pet.memories.totalPlays).toBe(1);

    // 延續中（eat 3s 內）再送同 Tick 指令：0 筆 BehaviorDecided
    const again = engine.dispatchBatch([{ type: 'PetCat', timestamp: ts + 1_000 }, { type: 'PetCat', timestamp: ts + 1_000 }]);
    expect(count(again.events, 'BehaviorDecided')).toBe(0);
    expect(again.viewModel.behavior.animationId).toBe('eat');
  });

  it('批次橫跨 K 個不同 timestamp：每個非回撥 Tick 至多 1 筆，總計至多 K 筆，回傳最後一個 Tick 之 PetViewModel', () => {
    const { engine } = makeEngine(DAY1_NOON);
    const result = engine.dispatchBatch([
      { type: 'PetCat', timestamp: DAY1_NOON + 1_000 },
      { type: 'PlayWithPet', timestamp: DAY1_NOON + 10_000 },
      { type: 'FeedPet', timestamp: DAY1_NOON + 20_000, itemId: 'free_basic_kibble' },
    ]);
    const decided = result.events.filter((e) => e.type === 'BehaviorDecided');
    expect(decided.length).toBeLessThanOrEqual(3);
    expect(decided.map((e) => (e.type === 'BehaviorDecided' ? e.decision.animationId : ''))).toEqual(['pet', 'play', 'eat']);
    expect(result.viewModel.updatedAt).toBe(DAY1_NOON + 20_000);
    expect(result.viewModel.behavior.animationId).toBe('eat');
  });

  it('orderTickCommands：ToggleCarePause > TriggerLanding > PokePet > FeedPet > DrinkWater > PlayWithPet > PetCat > 經濟指令（同層穩定）', () => {
    const t = DAY1_NOON;
    const ordered = orderTickCommands([
      { type: 'BuyItem', timestamp: t, itemId: 'a' },
      { type: 'PetCat', timestamp: t },
      { type: 'PokePet', timestamp: t },
      { type: 'OpenShop', timestamp: t },
      { type: 'PlayWithPet', timestamp: t },
      { type: 'DrinkWater', timestamp: t },
      { type: 'TriggerLanding', timestamp: t, dropHeightRatio: 0.1 },
      { type: 'FeedPet', timestamp: t, itemId: 'free_basic_kibble' },
      { type: 'ToggleCarePause', timestamp: t, enabled: false },
      { type: 'ClaimDailyCheckIn', timestamp: t },
    ]);
    expect(ordered.map((c) => c.type)).toEqual([
      'ToggleCarePause',
      'TriggerLanding',
      'PokePet',
      'FeedPet',
      'DrinkWater',
      'PlayWithPet',
      'PetCat',
      'BuyItem',
      'OpenShop',
      'ClaimDailyCheckIn',
    ]);
  });
});

describe('④ ToggleCarePause 與照護指令同 Tick（Q3-A）', () => {
  it('未暫停時 ToggleCarePause(false) 為冪等 no-op，照常先期補算（含 D-B01 單次跨日結算）', () => {
    const { engine } = makeEngine(local(1, 23, 50));
    const result = engine.dispatchBatch([
      { type: 'FeedPet', timestamp: local(2, 0, 10), itemId: 'free_basic_kibble' },
      { type: 'ToggleCarePause', timestamp: local(2, 0, 10), enabled: false },
    ]);
    expect(count(result.events, 'CarePauseToggled')).toBe(0);
    expect(types(result.events).slice(0, 3)).toEqual(['DayRolledOver', 'TimeSimulated', 'NeedsUpdated']);
    expect(highHealthRewards(result.events)).toHaveLength(1);
    expect(result.state.pet.lastSimulatedAt).toBe(local(2, 0, 10));
    expect(result.state.pet.isCarePaused).toBe(false);
  });

  it('暫停中且 ToggleCarePause(false) 真正解除：跳過先期補算、暫停期間不補算，同 Tick 照護於解除後生效', () => {
    const { engine } = makeEngine(DAY1_NOON);
    const paused = engine.dispatch({ type: 'ToggleCarePause', timestamp: DAY1_NOON + HOUR, enabled: true });
    expect(paused.state.pet.isCarePaused).toBe(true);
    const needsAtPause = paused.state.pet.needs;
    const resumeAt = DAY1_NOON + 30 * HOUR;
    const result = engine.dispatchBatch([
      { type: 'FeedPet', timestamp: resumeAt, itemId: 'free_basic_kibble' },
      { type: 'ToggleCarePause', timestamp: resumeAt, enabled: false },
    ]);
    expect(count(result.events, 'TimeSimulated')).toBe(0);
    expect(count(result.events, 'DayRolledOver')).toBe(0);
    const order = types(result.events);
    expect(order.indexOf('CarePauseToggled')).toBeLessThan(order.indexOf('ItemConsumed'));
    expect(result.state.pet.isCarePaused).toBe(false);
    expect(result.state.pet.lastSimulatedAt).toBe(resumeAt);
    expect(result.state.pet.needs.hunger).toBe(Math.min(100, needsAtPause.hunger + 25));
  });

  it('ToggleCarePause(true) 與照護同 Tick：先補算再暫停，照護指令照常執行', () => {
    const { engine } = makeEngine(DAY1_NOON);
    const result = engine.dispatchBatch([
      { type: 'PetCat', timestamp: DAY1_NOON + 2 * HOUR },
      { type: 'ToggleCarePause', timestamp: DAY1_NOON + 2 * HOUR, enabled: true },
    ]);
    const order = types(result.events);
    expect(order.indexOf('TimeSimulated')).toBeLessThan(order.indexOf('CarePauseToggled'));
    expect(order.indexOf('CarePauseToggled')).toBeLessThan(order.indexOf('CommandExecuted'));
    expect(result.state.pet.isCarePaused).toBe(true);
    expect(result.state.pet.memories.totalPets).toBe(1);
  });
});

describe('⑤ 同 Tick 負面冷卻預判封鎖照護獎勵與記憶（Q5-A）', () => {
  it('[PokePet×4, PetCat] 同 Tick：PetCat 不給 Mood／積分、不寫入記憶；正式仲裁僅一次並顯示背對生氣', () => {
    const { engine } = makeEngine(DAY1_NOON, { needs: { hunger: 80, hydration: 80, mood: 60 } });
    // 與 lastSimulatedAt 同一時間點（Δt = 0），以便精確比對 Mood 未變
    const ts = DAY1_NOON;
    const before = engine.getState();
    const result = engine.dispatchBatch([
      { type: 'PetCat', timestamp: ts },
      { type: 'PokePet', timestamp: ts },
      { type: 'PokePet', timestamp: ts },
      { type: 'PokePet', timestamp: ts },
      { type: 'PokePet', timestamp: ts },
    ]);
    const petCat = result.outcomes.find((o) => o.command.type === 'PetCat')!;
    expect(petCat).toMatchObject({ status: 'executed', inNegativeCooldown: true, recordedToMemory: false });
    expect(result.state.pet.coins).toBe(before.pet.coins);
    expect(result.state.pet.needs.mood).toBe(before.pet.needs.mood);
    expect(result.state.pet.memories.totalPets).toBe(0);
    expect(count(result.events, 'CoinsChanged')).toBe(0);
    expect(count(result.events, 'BehaviorDecided')).toBe(1);
    expect(result.viewModel.behavior.animationId).toBe('turn_back_angry');
  });

  it('[TriggerLanding(0.5), PlayWithPet] 同 Tick 封鎖；FeedPet 照常生效並寫入記憶', () => {
    const { engine } = makeEngine(DAY1_NOON, { needs: { hunger: 50, hydration: 80, mood: 60 } });
    const ts = DAY1_NOON;
    const result = engine.dispatchBatch([
      { type: 'PlayWithPet', timestamp: ts },
      { type: 'FeedPet', timestamp: ts, itemId: 'free_basic_kibble' },
      { type: 'TriggerLanding', timestamp: ts, dropHeightRatio: 0.5 },
    ]);
    const play = result.outcomes.find((o) => o.command.type === 'PlayWithPet')!;
    const feed = result.outcomes.find((o) => o.command.type === 'FeedPet')!;
    expect(play).toMatchObject({ inNegativeCooldown: true, recordedToMemory: false });
    expect(feed).toMatchObject({ status: 'executed', inNegativeCooldown: true, recordedToMemory: true });
    expect(result.state.pet.memories.totalPlays).toBe(0);
    expect(result.state.pet.needs.hunger).toBe(75);
    expect(result.viewModel.behavior.animationId).toBe('turn_back_angry');
  });

  it('丟棄型試算不消耗正式 RNG：[TriggerLanding(0.1), PetCat] 與單獨 [PetCat] 之正式亂數抽取次數相同', () => {
    const rngA = countingRng('twin');
    const rngB = countingRng('twin');
    const a = makeEngine(DAY1_NOON, {}, rngA).engine;
    const b = makeEngine(DAY1_NOON, {}, rngB).engine;
    const ts = DAY1_NOON + 10_000;
    const ra = a.dispatchBatch([
      { type: 'TriggerLanding', timestamp: ts, dropHeightRatio: 0.1 },
      { type: 'PetCat', timestamp: ts },
    ]);
    const rb = b.dispatchBatch([{ type: 'PetCat', timestamp: ts }]);
    expect(rngA.draws).toBe(rngB.draws);
    expect(ra.state).toEqual(rb.state);
    expect(ra.outcomes.find((o) => o.command.type === 'PetCat')).toMatchObject({ inNegativeCooldown: false, recordedToMemory: true });
  });
});

describe('Fail-Closed', () => {
  it('非法指令於整批執行前拒絕，狀態不變', () => {
    const { engine } = makeEngine(DAY1_NOON);
    const before = engine.getState();
    expect(() =>
      engine.dispatchBatch([
        { type: 'PetCat', timestamp: DAY1_NOON + 1_000 },
        { type: 'Unknown', timestamp: DAY1_NOON + 2_000 } as unknown as GameCommand,
      ]),
    ).toThrow(/commands\[1\]\.type/);
    expect(engine.getState()).toBe(before);
    expect(engine.dispatchBatch([]).events).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// CLI 端對端
// ---------------------------------------------------------------------------

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'shinuan-s4-02-'));
  tempDirs.push(dir);
  return dir;
}

describe('local-cli 端對端：領養 ➔ 餵食喝水 ➔ 探索購買 ➔ 連戳冷卻 ➔ 快轉 CRITICAL ➔ 救援 ➔ 存檔重載', () => {
  it('完整劇本經由 CLI 驅動同一 GameEngine，存檔後以全新 Repository 重載逐欄一致', async () => {
    const dir = await tempDir();
    const repository = new JsonGameRepository({ directory: dir });
    const app = createCliApp({ config: CONFIG, now: () => DAY1_NOON, timezoneOffsetMinutes: () => TZ, repository, initialState: null });
    const run = async (line: string) => {
      const result = await app.execute(line);
      expect(result.error, `${line}\n${result.lines.join('\n')}`).toBe(false);
      return result.lines.join('\n');
    };

    expect((await app.execute('status')).error).toBe(true);
    expect(await run('adopt breed domestic domestic cli-e2e 小橘')).toContain('領養成功');
    const engine = app.getEngine()!;
    expect(engine.getState().pet.coins).toBe(ECONOMY_CONSTANTS.INITIAL_COINS);

    await run('feed free_basic_kibble');
    await run('water');
    expect(engine.getState().pet.memories.foodCategoryCounts).toEqual({ kibble: 1, water: 1 });

    await run('shop');
    await run('inspect shop_chicken_can 3');
    await run('buy shop_chicken_can 1');
    expect(engine.getState().pet.coins).toBe(200 + 5 + 10 - 60);
    expect(engine.getState().pet.inventory).toEqual({ shop_chicken_can: 1 });

    for (let i = 0; i < 3; i += 1) await run('poke');
    expect(engine.getViewModel().behavior.animationId).not.toBe('turn_back_angry');
    expect(await run('poke')).toContain('turn_back_angry');
    const coinsBeforePet = engine.getState().pet.coins;
    expect(await run('pet')).toContain('負面冷卻中');
    expect(engine.getState().pet.coins).toBe(coinsBeforePet);
    expect(engine.getState().pet.memories.totalPets).toBe(0);

    const critical = await run('advance 72');
    expect(critical).toContain('NORMAL->CRITICAL');
    expect(engine.getState().pet.recoveryState).toBe('CRITICAL');
    expect(engine.getViewModel().behavior.animationId).toBe('crouch_alert');

    await run('feed free_basic_kibble');
    await run('feed free_basic_kibble');
    await run('water');
    const rescued = await run('water');
    expect(rescued).toContain('CRITICAL->RECOVERY_BOOST');
    expect(engine.getState().pet.recoveryState).toBe('RECOVERY_BOOST');

    expect(await run('save')).toContain('已存檔');
    const saved = engine.getState();
    const reloaded = await new JsonGameRepository({ directory: dir }).load();
    expect(reloaded).toEqual(JSON.parse(JSON.stringify(saved)));

    // 重新啟動 CLI：載入存檔後繼續驅動（BehaviorRuntimeState 安全初始態）
    const restarted = createCliApp({
      config: CONFIG,
      now: () => DAY1_NOON + 72 * HOUR,
      timezoneOffsetMinutes: () => TZ,
      repository,
      initialState: reloaded,
    });
    const status = (await restarted.execute('status')).lines.join('\n');
    expect(status).toContain('RECOVERY_BOOST');
    expect(restarted.getEngine()!.getState().pet).toEqual(reloaded!.pet);
    expect((await restarted.execute('quit')).quit).toBe(true);
  });

  it('S1-04 一胎選領：adopt litter 預覽 ➔ adopt pick 領養；帳號免費名額用罄後再領養遭拒', async () => {
    const app = createCliApp({ config: CONFIG, now: () => DAY1_NOON, timezoneOffsetMinutes: () => TZ, repository: null, initialState: null });
    const preview = await app.execute('adopt litter sys-domestic-m-ginger-tabby sys-domestic-f-calico litter-e2e');
    expect(preview.error).toBe(false);
    expect(preview.lines[0]).toContain('litter-e2e');
    const picked = await app.execute('adopt pick 0 三花');
    expect(picked.lines[0]).toBe('領養成功！');
    const state = app.getEngine()!.getState();
    expect(state.activePendingLitter).toBeNull();
    expect(state.accountMeta?.ownedPetIds).toEqual([state.pet.id]);
    expect(state.dailyLimits.littersGeneratedToday).toBe(1);
    const again = await app.execute('adopt breed domestic domestic another 第二隻');
    expect(again.lines).toEqual(['領養遭拒：ADOPTION_SLOT_LIMIT_REACHED']);
    expect((await app.execute('save')).lines).toEqual(['存檔已停用（未設定存檔資料夾）。']);
  });

  it('輸入錯誤回報 error 且不改變狀態', async () => {
    const app = createCliApp({ config: CONFIG, now: () => DAY1_NOON, timezoneOffsetMinutes: () => TZ, repository: null, initialState: null });
    await app.execute('adopt breed domestic domestic bad-input 小白');
    const before = app.getEngine()!.getState();
    for (const line of ['feed', 'advance -1', 'advance abc', 'pause maybe', 'inspect shop_chicken_can', 'dance', 'adopt breed tiger domestic s x']) {
      const result = await app.execute(line);
      expect(result.error, line).toBe(true);
    }
    expect((await app.execute('adopt breed domestic domestic s 名字超過十二個字元的貓咪名字啊')).error).toBe(true);
    expect(app.getEngine()!.getState()).toBe(before);
  });
});

describe('local-cli --script 非互動模式（實際子行程）', () => {
  it('以 tsx 執行入口：讀取腳本、輸出結果並寫入存檔，退出碼 0', async () => {
    const dir = await tempDir();
    const scriptPath = join(dir, 'script.txt');
    await writeFile(
      scriptPath,
      ['# S4-02 script', 'adopt breed domestic domestic script-e2e 腳本貓', 'feed free_basic_kibble', 'poke', 'poke', 'poke', 'poke', 'advance 1', 'save', 'quit'].join('\n'),
      'utf8',
    );
    const root = fileURLToPath(new URL('../../', import.meta.url));
    const { stdout } = await promisify(execFile)(
      process.execPath,
      [
        join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs'),
        join(root, 'apps', 'local-cli', 'src', 'index.ts'),
        '--script',
        scriptPath,
        '--save-dir',
        join(dir, 'save'),
        '--start',
        String(DAY1_NOON),
        '--tz',
        String(TZ),
      ],
      { cwd: root, timeout: 60_000 },
    );
    expect(stdout).toContain('> adopt breed domestic domestic script-e2e 腳本貓');
    expect(stdout).toContain('turn_back_angry');
    expect(stdout).toContain('已存檔。');
    const saved = await new JsonGameRepository({ directory: join(dir, 'save') }).load();
    expect(saved?.pet.name).toBe('腳本貓');
    expect(saved?.pet.lastSimulatedAt).toBe(DAY1_NOON + HOUR);
  }, 60_000);
});
