/**
 * TC-BODY-03 體型分段一致（SHINUAN-HOME-LIFE-01 §2）：一次推進與任意分段結果相同，含降級事件時間 — Issue #421。
 */
import { describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG as config } from '../../packages/config-loader/src/defaults';
import type { BodyLevelChangedEvent, PetState } from '../../packages/contracts/src/index';
import { STANDARD_DAILY_KCAL, advancePetStateTo, deriveEasyGain } from '../../packages/game-core/src/index';
import { makeHealthPet } from '../../packages/game-core/test/health-helpers';

const HOUR = 3_600_000;
const T0 = Date.UTC(2026, 11, 1, 4);
const END = T0 + 10 * 24 * HOUR;

function start(): PetState {
  return {
    ...makeHealthPet({ lastSimulatedAt: T0, needs: { hunger: 50, hydration: 50, mood: 60 } }),
    body: { fatKcal: 11000, level: 2, playDate: null, playCount: 0 },
    foodBowl: { itemId: 'free_basic_kibble', servings: 3, placedAt: T0 },
  };
}

function run(stops: readonly number[], tz: number) {
  let pet = start();
  const changes: BodyLevelChangedEvent[] = [];
  for (const stop of [...stops, END]) {
    const advanced = advancePetStateTo(pet, stop, tz, { foodCatalog: config.foodCatalog.items });
    pet = advanced.pet;
    for (const e of advanced.events) if (e.type === 'BodyLevelChanged') changes.push(e);
  }
  return { pet, changes };
}

const every = (ms: number): number[] => Array.from({ length: Math.ceil((END - T0) / ms) - 1 }, (_, i) => T0 + (i + 1) * ms);

describe('分段推進與一次推進相同', () => {
  it.each([
    ['每 17 分鐘', every(17 * 60_000)],
    ['每 5 小時', every(5 * HOUR)],
    ['每天', every(24 * HOUR)],
    ['重複停在同一時間', [T0, T0, T0 + 30 * HOUR, T0 + 30 * HOUR]],
  ])('%s', (_name, stops) => {
    for (const tz of [480, 0, -570]) {
      const whole = run([], tz);
      const split = run(stops, tz);
      expect(whole.changes.map((e) => [e.from, e.to])).toEqual([
        [2, 1],
        [1, 0],
      ]);
      expect(split.changes.map((e) => [e.from, e.to])).toEqual(whole.changes.map((e) => [e.from, e.to]));
      split.changes.forEach((e, i) => expect(Math.abs(e.timestamp - (whole.changes[i]?.timestamp ?? 0))).toBeLessThan(0.01));
      expect(split.pet.body?.level).toBe(whole.pet.body?.level);
      expect(split.pet.body?.fatKcal).toBeCloseTo(whole.pet.body?.fatKcal ?? NaN, 6);
    }
  });

  it('降級事件時間為實際降到門檻的時刻', () => {
    // 沒有食物時熱量只減不增
    const pet: PetState = { ...start(), foodBowl: null };
    const perMs =
      (STANDARD_DAILY_KCAL * (deriveEasyGain(pet.genetics.seed) ? 0.88 : 1) * 8) / (24 * HOUR);
    const changes = advancePetStateTo(pet, END, 480).events.filter((e) => e.type === 'BodyLevelChanged');
    expect(changes).toHaveLength(2);
    expect(Math.abs(changes[0]!.timestamp - (T0 + 500 / perMs))).toBeLessThan(0.01);
    expect(Math.abs(changes[1]!.timestamp - (T0 + 6500 / perMs))).toBeLessThan(0.01);
  });
});
