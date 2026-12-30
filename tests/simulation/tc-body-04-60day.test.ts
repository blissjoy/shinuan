/**
 * TC-BODY-04 體型 60 天模擬（SHINUAN-HOME-LIFE-01 §2）— Issue #421。
 *
 * 以正式 `createGameEngine` 模擬 7 種照護情境，列出各貓第一次到微胖（level 1）與胖（level 2）的天數。
 * 規格未訂天數預期值，故只驗模擬本身成立（陪玩有生效、情境間方向正確），數字輸出供 PO 檢視。
 * 照護：每天 09:00、21:00 倒掉不新鮮的並補滿免費乾糧與飲水（補充規則 16 的 2 次情境）；
 * 陪玩情境於 10、11、14、16、19 時各玩 1 次；多餵情境於 12、15、18 時各餵 1 份凍乾零食。
 */
import { describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '../../packages/config-loader/src/index';
import type { BowlKind, GameState } from '../../packages/contracts/src/index';
import {
  BOWL_STALE_FRESHNESS,
  adoptNewPet,
  bodyOf,
  bowlFreshness,
  createGameEngine,
  createInitialDailyLimits,
  createSeededRandom,
  deriveEasyGain,
  deriveFeedingTraits,
} from '../../packages/game-core/src/index';

const CONFIG = BUILT_IN_DEFAULT_CONFIG;
const TZ = 480;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const DAYS = 60;
const CATS = 5;
const ITEMS = { food: 'free_basic_kibble', water: 'free_fresh_water' } as const;
const TREAT = 'shop_freeze_dried';
/** Day 1 的本地 00:00。 */
const MIDNIGHT = Date.UTC(2027, 0, 1) - TZ * 60_000;
const REFILL_HOURS = [9, 21];
const PLAY_HOURS = [10, 11, 14, 16, 19];
const TREAT_HOURS = [12, 15, 18];
const STEPS = [...REFILL_HOURS, ...PLAY_HOURS, ...TREAT_HOURS].sort((a, b) => a - b);

interface Scenario {
  readonly name: string;
  readonly easy: boolean;
  readonly appetite: 'normal' | 'high';
  readonly plays: boolean;
  readonly treats: boolean;
}
const scenario = (name: string, easy: boolean, appetite: 'normal' | 'high', plays: boolean, treats = false): Scenario => ({
  name,
  easy,
  appetite,
  plays,
  treats,
});
const SCENARIOS = [
  scenario('一般、不陪玩', false, 'normal', false),
  scenario('一般、陪玩 5 次', false, 'normal', true),
  scenario('易胖、不陪玩', true, 'normal', false),
  scenario('易胖、陪玩 5 次', true, 'normal', true),
  scenario('易胖大食量、不陪玩', true, 'high', false),
  scenario('易胖大食量、陪玩 5 次', true, 'high', true),
  scenario('一般、每天多餵 3 份凍乾', false, 'normal', false, true),
];

const seedsFor = ({ easy, appetite }: Scenario): string[] =>
  Array.from({ length: 3000 }, (_, i) => `tc-body-04-${i}`)
    .filter((seed) => {
      const traits = deriveFeedingTraits(seed);
      return traits.appetite === appetite && traits.thirst === 'normal' && deriveEasyGain(seed) === easy;
    })
    .slice(0, CATS);

function simulate(seed: string, { plays, treats }: Scenario) {
  const start = MIDNIGHT + REFILL_HOURS[0]! * HOUR;
  const adopted = adoptNewPet(
    CONFIG,
    { dailyLimits: createInitialDailyLimits(start, TZ) },
    { mode: 'purebred', fatherBreed: 'domestic', motherBreed: 'domestic', seed, name: '拾暖' },
    start,
  );
  if (!adopted.ok) throw new Error(`adoption failed: ${adopted.reason}`);
  const initial = adopted.state as GameState;
  const engine = createGameEngine({
    clock: { now: () => start, getTimezoneOffsetMinutes: () => TZ },
    rng: createSeededRandom('tc-body-04'),
    config: CONFIG,
    initialState: { ...initial, pet: { ...initial.pet, inventory: { [TREAT]: DAYS * TREAT_HOURS.length } } },
  });

  const reached: [number | null, number | null] = [null, null];
  const observe = (day: number): void => {
    const { level } = bodyOf(engine.getState().pet);
    if (level >= 1) reached[0] ??= day;
    if (level >= 2) reached[1] ??= day;
  };
  const refill = (kind: BowlKind, timestamp: number): void => {
    const { foodBowl, waterBowl } = engine.getState().pet;
    const bowl = kind === 'food' ? foodBowl : waterBowl;
    if (bowl && bowlFreshness(bowl, kind === 'food' ? 'kibble' : 'water', timestamp) < BOWL_STALE_FRESHNESS) {
      engine.dispatch({ type: 'EmptyBowl', timestamp, bowl: kind });
    }
    engine.dispatch({ type: 'FillBowl', timestamp, bowl: kind, itemId: ITEMS[kind] });
  };

  let playCounts = 0;
  for (let day = 1; day <= DAYS; day += 1) {
    for (const hour of STEPS) {
      const timestamp = MIDNIGHT + (day - 1) * DAY + hour * HOUR;
      engine.advanceTo(timestamp);
      observe(day);
      if (REFILL_HOURS.includes(hour)) {
        refill('food', timestamp);
        refill('water', timestamp);
      }
      if (plays && PLAY_HOURS.includes(hour)) engine.dispatch({ type: 'PlayWithPet', timestamp });
      if (treats && TREAT_HOURS.includes(hour)) engine.dispatch({ type: 'FeedPet', timestamp, itemId: TREAT });
      observe(day);
    }
    if (plays) playCounts += bodyOf(engine.getState().pet).playCount;
  }
  const { pet } = engine.getState();
  return {
    level1: reached[0],
    level2: reached[1],
    fatKcal: bodyOf(pet).fatKcal,
    playCounts,
    treatsUsed: DAYS * TREAT_HOURS.length - (pet.inventory[TREAT] ?? 0),
  };
}

/** 未到達視為無限大；回傳中位數與範圍的文字。 */
function summary(days: readonly (number | null)[]): string {
  const sorted = days.map((d) => d ?? Infinity).sort((a, b) => a - b);
  const text = (d: number): string => (d === Infinity ? '未到' : `${d}`);
  return `中位 ${text(sorted[Math.floor(sorted.length / 2)]!)}（${text(sorted[0]!)}～${text(sorted.at(-1)!)}）`;
}

describe('TC-BODY-04 體型 60 天模擬', () => {
  it('7 種情境', () => {
    const results = SCENARIOS.map((s) => {
      const seeds = seedsFor(s);
      expect(seeds, s.name).toHaveLength(CATS);
      const runs = seeds.map((seed) => simulate(seed, s));
      for (const run of runs) {
        expect(run.playCounts, s.name).toBe(s.plays ? DAYS * PLAY_HOURS.length : 0);
        expect(run.treatsUsed, s.name).toBe(s.treats ? DAYS * TREAT_HOURS.length : 0);
      }
      const fat = runs.map((r) => Math.round(r.fatKcal)).sort((a, b) => a - b);
      process.stdout.write(
        `[TC-BODY-04] ${s.name}｜微胖 ${summary(runs.map((r) => r.level1))}｜胖 ${summary(runs.map((r) => r.level2))}｜第 60 天 fatKcal ${fat.join(', ')}\n`,
      );
      return fat.reduce((sum, v) => sum + v, 0) / fat.length;
    });
    const [normal, normalPlay, easy, easyPlay, big, bigPlay, treats] = results;
    expect(normalPlay).toBeLessThanOrEqual(normal!);
    expect(easyPlay).toBeLessThanOrEqual(easy!);
    expect(bigPlay).toBeLessThanOrEqual(big!);
    expect(easy).toBeGreaterThanOrEqual(normal!);
    // 多餵情境不設方向：凍乾每點飽食的熱量低於免費乾糧，零食填飽後碗裡吃得少（見交接檔疑問）。
    expect(Number.isFinite(treats)).toBe(true);
  }, 120_000);
});
