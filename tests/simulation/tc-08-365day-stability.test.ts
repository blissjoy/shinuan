/**
 * TC-08（365 天長時穩定性模擬；Master PRD v2.1.31 §8.E.2 第 8 項）— SHINUAN-S4-03 / Issue #19；SPEC-04 設計 §4 第 1 點。
 *
 * 以固定種子驅動連續 365 天隨機玩家行為，全程只經正式 `GameEngine`（`dispatchBatch`／`advanceTo`）：
 * 正常登入、數日失蹤（長期未登入）、`CarePause` 開關、只用免費糧水、偶爾簽到／逛商店／探索／購買並餵食、連戳生氣後互動。
 * 每一步斷言：全狀態零 `NaN`／`Infinity`、積分 `>= 0`、`health ∈ [10, 100]`、`needs ∈ [0, 100]`、
 * `recoveryBoostAccumulatedHours ∈ [0, 2]`、低心情計時 `>= 0`；第 365 天存檔 JSON 序列化與還原逐欄位一致。
 *
 * 玩家行為亂數（`createSeededRandom`）與引擎亂數各自獨立注入，零主機時鐘／亂數依賴；同種子重跑結果逐位元一致。
 */
import { describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '../../packages/config-loader/src/index';
import type { GameCommand, GameState, RandomGenerator, ValidatedGameConfig } from '../../packages/contracts/src/index';
import {
  adoptNewPet,
  createGameEngine,
  createInitialDailyLimits,
  createSeededRandom,
  deserializeAndMigrateGameState,
  serializeGameState,
  type GameEngine,
  type GameEngineResult,
} from '../../packages/game-core/src/index';

const CONFIG: ValidatedGameConfig = BUILT_IN_DEFAULT_CONFIG;
const TZ = 480;
const SECOND = 1_000;
const MINUTE = 60_000;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const SIM_DAYS = 365;
const PLAYER_SEED = 'tc-08-player-v1';
const ENGINE_SEED = 'tc-08-engine-v1';
/** 台北本地 2027-01-01 00:00。 */
const DAY1_MIDNIGHT = Date.UTC(2027, 0, 1, 0, 0) - TZ * MINUTE;

const FREE_FOOD = 'free_basic_kibble';
const SHOP_ITEMS = CONFIG.foodCatalog.items.filter((i) => i.gameBalance.price > 0).map((i) => i.itemId);

interface Coverage {
  logins: number;
  absences: number;
  absenceDays: number;
  pauseOn: number;
  pauseOff: number;
  freeFeeds: number;
  drinks: number;
  interactions: number;
  pokeBursts: number;
  cooldownBlockedInteractions: number;
  checkIns: number;
  shopVisits: number;
  inspections: number;
  purchases: number;
  boughtFeeds: number;
  rejected: number;
  criticalSeen: number;
  minHealth: number;
  maxCoins: number;
  steps: number;
}

function collectNumbers(value: unknown, path: string, out: { path: string; value: number }[]): void {
  if (typeof value === 'number') {
    out.push({ path, value });
  } else if (Array.isArray(value)) {
    value.forEach((v, i) => collectNumbers(v, `${path}[${i}]`, out));
  } else if (value !== null && typeof value === 'object') {
    for (const [k, v] of Object.entries(value)) collectNumbers(v, `${path}.${k}`, out);
  }
}

function assertInvariants(result: Pick<GameEngineResult, 'state' | 'viewModel' | 'events'>, label: string, coverage: Coverage): void {
  const numbers: { path: string; value: number }[] = [];
  collectNumbers(result.state, 'state', numbers);
  collectNumbers(result.viewModel, 'viewModel', numbers);
  collectNumbers(result.events, 'events', numbers);
  const bad = numbers.find((n) => !Number.isFinite(n.value));
  if (bad !== undefined) throw new Error(`${label}: non-finite ${bad.path} = ${bad.value}`);

  const pet = result.state.pet;
  const fail = (msg: string) => {
    throw new Error(`${label}: ${msg}`);
  };
  if (pet.coins < 0) fail(`coins < 0 (${pet.coins})`);
  if (pet.health < 10 || pet.health > 100) fail(`health out of [10, 100] (${pet.health})`);
  for (const key of ['hunger', 'hydration', 'mood'] as const) {
    const v = pet.needs[key];
    if (v < 0 || v > 100) fail(`${key} out of [0, 100] (${v})`);
  }
  if (pet.recoveryBoostAccumulatedHours < 0 || pet.recoveryBoostAccumulatedHours > 2) fail(`boost out of [0, 2]`);
  if (pet.lowMoodDuration.below40Hours < 0 || pet.lowMoodDuration.below20Hours < 0) fail('negative lowMoodDuration');
  for (const [itemId, qty] of Object.entries(pet.inventory)) if (qty < 0) fail(`negative inventory ${itemId}`);

  coverage.steps += 1;
  coverage.minHealth = Math.min(coverage.minHealth, pet.health);
  coverage.maxCoins = Math.max(coverage.maxCoins, pet.coins);
  if (pet.recoveryState === 'CRITICAL') coverage.criticalSeen += 1;
  coverage.rejected += result.events.filter((e) => e.type === 'CommandRejected').length;
}

const randInt = (rng: RandomGenerator, min: number, max: number): number => min + Math.floor(rng.next() * (max - min + 1));
const chance = (rng: RandomGenerator, p: number): boolean => rng.next() < p;

interface SimulationOutput {
  readonly engine: GameEngine;
  readonly coverage: Coverage;
  readonly endTimestamp: number;
}

function runSimulation(): SimulationOutput {
  const startTs = DAY1_MIDNIGHT + 8 * HOUR;
  const adopted = adoptNewPet(
    CONFIG,
    { dailyLimits: createInitialDailyLimits(startTs, TZ) },
    { mode: 'purebred', fatherBreed: 'domestic', motherBreed: 'ragdoll', seed: 'tc-08-adopt', name: '長跑貓' },
    startTs,
  );
  if (!adopted.ok) throw new Error(`adoption failed: ${adopted.reason}`);
  const clock = { now: () => startTs, getTimezoneOffsetMinutes: () => TZ };
  const engine = createGameEngine({ clock, rng: createSeededRandom(ENGINE_SEED), config: CONFIG, initialState: adopted.state });
  const player = createSeededRandom(PLAYER_SEED);
  const coverage: Coverage = {
    logins: 0,
    absences: 0,
    absenceDays: 0,
    pauseOn: 0,
    pauseOff: 0,
    freeFeeds: 0,
    drinks: 0,
    interactions: 0,
    pokeBursts: 0,
    cooldownBlockedInteractions: 0,
    checkIns: 0,
    shopVisits: 0,
    inspections: 0,
    purchases: 0,
    boughtFeeds: 0,
    rejected: 0,
    criticalSeen: 0,
    minHealth: 100,
    maxCoins: adopted.state.pet.coins,
    steps: 0,
  };

  let skipUntilDay = 0;
  let pauseUntilDay = 0;

  const dispatch = (commands: GameCommand[], label: string): GameEngineResult => {
    const result = engine.dispatchBatch(commands);
    assertInvariants(result, label, coverage);
    return result;
  };

  for (let day = 1; day <= SIM_DAYS; day += 1) {
    const dayStart = DAY1_MIDNIGHT + (day - 1) * DAY;

    // 長期未登入：玩家整日不出現（僅於日末推進時間）
    if (day < skipUntilDay) {
      assertInvariants(engine.advanceTo(dayStart + 23 * HOUR + 59 * MINUTE), `day ${day} absent`, coverage);
      continue;
    }
    if (day > 1 && pauseUntilDay === 0 && chance(player, 0.03)) {
      const days = randInt(player, 2, 6);
      skipUntilDay = day + days;
      coverage.absences += 1;
      coverage.absenceDays += days;
      assertInvariants(engine.advanceTo(dayStart + 23 * HOUR + 59 * MINUTE), `day ${day} absent`, coverage);
      continue;
    }

    const loginCount = randInt(player, 1, 3);
    const hours = Array.from({ length: loginCount }, () => randInt(player, 7, 22)).sort((a, b) => a - b);
    let lastTs = engine.getState().pet.lastSimulatedAt;

    for (let i = 0; i < hours.length; i += 1) {
      let ts = dayStart + hours[i]! * HOUR + randInt(player, 0, 59) * MINUTE;
      if (ts <= lastTs) ts = lastTs + MINUTE;
      lastTs = ts;
      coverage.logins += 1;
      const label = `day ${day} login ${i + 1}`;
      const paused = engine.getState().pet.isCarePaused;

      // CarePause：暫停中直到預定日才解除；未暫停時小機率開啟（開啟後當日不再照護）
      if (paused) {
        if (day >= pauseUntilDay) {
          dispatch([{ type: 'ToggleCarePause', timestamp: ts, enabled: false }], `${label} pause off`);
          coverage.pauseOff += 1;
          pauseUntilDay = 0;
        } else {
          // 暫停中僅登入看看並觸發冪等 no-op 時間推進
          assertInvariants(engine.advanceTo(ts), `${label} paused visit`, coverage);
          continue;
        }
      } else if (chance(player, 0.04)) {
        dispatch([{ type: 'ToggleCarePause', timestamp: ts, enabled: true }], `${label} pause on`);
        coverage.pauseOn += 1;
        pauseUntilDay = day + randInt(player, 1, 4);
        continue;
      }

      // 照護：只用免費糧水（數量隨機，可能 0）
      const commands: GameCommand[] = [];
      const feeds = randInt(player, 0, 3);
      const drinks = randInt(player, 0, 4);
      const interactions = randInt(player, 0, 3);
      for (let k = 0; k < feeds; k += 1) commands.push({ type: 'FeedPet', timestamp: ts, itemId: FREE_FOOD });
      for (let k = 0; k < drinks; k += 1) commands.push({ type: 'DrinkWater', timestamp: ts });
      for (let k = 0; k < interactions; k += 1) commands.push({ type: chance(player, 0.5) ? 'PetCat' : 'PlayWithPet', timestamp: ts });
      if (chance(player, 0.35)) {
        commands.push({ type: 'ClaimDailyCheckIn', timestamp: ts });
        coverage.checkIns += 1;
      }
      coverage.freeFeeds += feeds;
      coverage.drinks += drinks;
      coverage.interactions += interactions;
      if (commands.length > 0) dispatch(commands, `${label} care`);

      // 逛商店：開店、探索 1 項商品（停留 3～8 秒）、偶爾購買並立即餵食
      if (chance(player, 0.25)) {
        const shopTs = ts + 10 * SECOND;
        const itemId = SHOP_ITEMS[randInt(player, 0, SHOP_ITEMS.length - 1)]!;
        dispatch(
          [
            { type: 'OpenShop', timestamp: shopTs },
            { type: 'InspectProduct', timestamp: shopTs + SECOND, itemId, dwellMs: randInt(player, 3, 8) * SECOND },
          ],
          `${label} shop`,
        );
        coverage.shopVisits += 1;
        coverage.inspections += 1;
        if (chance(player, 0.4)) {
          const bought = dispatch([{ type: 'BuyItem', timestamp: shopTs + 2 * SECOND, itemId, quantity: 1 }], `${label} buy`);
          if (bought.outcomes[0]?.status === 'executed') {
            coverage.purchases += 1;
            const fed = dispatch(
              [itemId.includes('water') ? { type: 'DrinkWater', timestamp: shopTs + 3 * SECOND, itemId } : { type: 'FeedPet', timestamp: shopTs + 3 * SECOND, itemId }],
              `${label} feed bought`,
            );
            if (fed.outcomes[0]?.status === 'executed') coverage.boughtFeeds += 1;
          }
        }
        lastTs = shopTs + 3 * SECOND;
      }

      // 連戳生氣：10 秒內連戳 4～6 下，隨後於冷卻內摸頭（不給 Mood／積分）
      if (chance(player, 0.08)) {
        const pokeTs = lastTs + 30 * SECOND;
        const pokes = randInt(player, 4, 6);
        for (let k = 0; k < pokes; k += 1) dispatch([{ type: 'PokePet', timestamp: pokeTs + k * SECOND }], `${label} poke ${k + 1}`);
        const petResult = dispatch([{ type: 'PetCat', timestamp: pokeTs + (pokes + 2) * SECOND }], `${label} pet in cooldown`);
        if (petResult.outcomes[0]?.inNegativeCooldown === true) coverage.cooldownBlockedInteractions += 1;
        coverage.pokeBursts += 1;
        lastTs = pokeTs + (pokes + 2) * SECOND;
      }
    }

    // 日末推進（不登入），確保每日跨日結算經 GameEngine
    assertInvariants(engine.advanceTo(dayStart + 23 * HOUR + 59 * MINUTE), `day ${day} end`, coverage);
  }

  const endTimestamp = DAY1_MIDNIGHT + SIM_DAYS * DAY;
  assertInvariants(engine.advanceTo(endTimestamp), 'day 365 final', coverage);
  return { engine, coverage, endTimestamp };
}

describe('TC-08：365 天長時穩定性模擬（固定種子隨機玩家；全程正式 GameEngine）', () => {
  const sim = runSimulation();

  it('全程每一步零 NaN／Infinity、積分 >= 0、health ∈ [10, 100]、needs ∈ [0, 100]（assertInvariants 逐步檢核）', () => {
    expect(sim.coverage.steps).toBeGreaterThan(1000);
    const pet = sim.engine.getState().pet;
    expect(pet.lastSimulatedAt).toBe(sim.endTimestamp);
    // CarePause 期間不推進成長日數（暫停期間不補算），故 ageInDays 介於 (0, 365]
    expect(pet.ageInDays).toBeGreaterThan(0);
    expect(pet.ageInDays).toBeLessThanOrEqual(SIM_DAYS);
    if (process.env['TC08_REPORT'] === '1') console.info(JSON.stringify({ coverage: sim.coverage, ageInDays: pet.ageInDays, final: pet.needs, health: pet.health, coins: pet.coins }));
    expect(sim.coverage.minHealth).toBeGreaterThanOrEqual(10);
  });

  it('行為覆蓋：正常登入、長期未登入、CarePause 開關、免費糧水、簽到／商店探索／購買、連戳冷卻皆實際發生', () => {
    const c = sim.coverage;
    expect(c.logins).toBeGreaterThan(300);
    expect(c.absences).toBeGreaterThan(0);
    expect(c.absenceDays).toBeGreaterThanOrEqual(2 * c.absences);
    expect(c.pauseOn).toBeGreaterThan(0);
    expect(c.pauseOff).toBeGreaterThan(0);
    expect(c.freeFeeds).toBeGreaterThan(0);
    expect(c.drinks).toBeGreaterThan(0);
    expect(c.interactions).toBeGreaterThan(0);
    expect(c.checkIns).toBeGreaterThan(0);
    expect(c.shopVisits).toBeGreaterThan(0);
    expect(c.inspections).toBeGreaterThan(0);
    expect(c.purchases).toBeGreaterThan(0);
    expect(c.boughtFeeds).toBeGreaterThan(0);
    expect(c.pokeBursts).toBeGreaterThan(0);
    expect(c.cooldownBlockedInteractions).toBe(c.pokeBursts);
  });

  it('第 365 天存檔 JSON 序列化與還原逐欄位一致，且還原後以新引擎載入狀態不變', () => {
    const state: GameState = sim.engine.getState();
    const text = serializeGameState(state);
    const restored = deserializeAndMigrateGameState(text);
    expect(restored.fromVersion).toBe(2);
    expect(restored.state).toEqual(state);
    expect(serializeGameState(restored.state)).toBe(text);

    const fields: { path: string; value: number }[] = [];
    collectNumbers(state, 'state', fields);
    const restoredFields: { path: string; value: number }[] = [];
    collectNumbers(restored.state, 'state', restoredFields);
    expect(restoredFields).toEqual(fields);

    const clock = { now: () => sim.endTimestamp, getTimezoneOffsetMinutes: () => TZ };
    const reloaded = createGameEngine({ clock, rng: createSeededRandom(ENGINE_SEED), config: CONFIG, initialState: restored.state });
    expect(reloaded.getState()).toEqual(state);
    const later = reloaded.advanceTo(sim.endTimestamp + HOUR);
    expect(Number.isFinite(later.state.pet.health)).toBe(true);
  });

  it('同種子重跑：365 天最終存檔逐位元一致（確定性）', () => {
    const again = runSimulation();
    expect(serializeGameState(again.engine.getState())).toBe(serializeGameState(sim.engine.getState()));
    expect(again.coverage).toEqual(sim.coverage);
  });
});
