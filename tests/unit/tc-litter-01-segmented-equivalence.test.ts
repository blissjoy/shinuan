/**
 * TC-LITTER-01 分段一致（Master PRD v2.1.41 §8.C.5）：貓碗吃喝帶出的如廁，一次推進與任意分段推進結果相同。
 */
import { describe, expect, it } from 'vitest';
import type { GameEvent, PetState } from '../../packages/contracts/src/index';
import { advancePetStateTo } from '../../packages/game-core/src/index';
import { BUILT_IN_DEFAULT_CONFIG as config } from '../../packages/config-loader/src/defaults';
import { makeHealthPet } from '../../packages/game-core/test/health-helpers';

const HOUR = 3_600_000;
const T0 = Date.UTC(2026, 11, 1, 4);
const END = T0 + 72 * HOUR;

function start(): PetState {
  return {
    ...makeHealthPet({ lastSimulatedAt: T0, needs: { hunger: 50, hydration: 50, mood: 60 } }),
    foodBowl: { itemId: 'free_basic_kibble', servings: 3, placedAt: T0 },
    waterBowl: { itemId: 'free_fresh_water', servings: 4, placedAt: T0 },
    litterBox: {
      pee: 1,
      poop: 0,
      dirtySince: T0 - HOUR,
      bladder: 11,
      bowel: 40,
      pending: [
        { kind: 'pee', dueAt: T0 + 1.25 * HOUR },
        { kind: 'poop', dueAt: T0 + 12 * HOUR },
      ],
    },
  };
}

function run(stops: readonly number[], tz: number) {
  let pet = start();
  const used: GameEvent[] = [];
  for (const stop of [...stops, END]) {
    const advanced = advancePetStateTo(pet, stop, tz, { foodCatalog: config.foodCatalog.items });
    pet = advanced.pet;
    used.push(...advanced.events.filter((e) => e.type === 'LitterBoxUsed'));
  }
  return { pet, used };
}

const every = (ms: number): number[] => Array.from({ length: Math.ceil((END - T0) / ms) - 1 }, (_, i) => T0 + (i + 1) * ms);

describe('分段推進與一次推進相同', () => {
  it.each([
    ['每 17 分鐘', every(17 * 60_000)],
    ['每 5 小時', every(5 * HOUR)],
    ['剛好停在到期時間與其前後 1 ms', [1.25, 12].flatMap((h) => [T0 + h * HOUR - 1, T0 + h * HOUR, T0 + h * HOUR + 1])],
    ['重複停在同一時間', [T0, T0, T0 + 12 * HOUR, T0 + 12 * HOUR]],
  ])('%s', (_name, stops) => {
    for (const tz of [480, 0, -570]) {
      const whole = run([], tz);
      const split = run(stops, tz);
      expect(whole.used.length).toBeGreaterThan(3);
      expect(split.used.map((e) => e.type === 'LitterBoxUsed' && e.kind)).toEqual(
        whole.used.map((e) => e.type === 'LitterBoxUsed' && e.kind),
      );
      split.used.forEach((e, i) => expect(Math.abs(e.timestamp - (whole.used[i]?.timestamp ?? 0))).toBeLessThan(0.01));
      const [a, b] = [split.pet.litterBox, whole.pet.litterBox];
      if (a === undefined || b === undefined) throw new Error('litterBox missing');
      expect([a.pee, a.poop, a.dirtySince, a.pending.length]).toEqual([b.pee, b.poop, b.dirtySince, b.pending.length]);
      expect(Math.abs(a.bladder - b.bladder)).toBeLessThan(1e-6);
      expect(Math.abs(a.bowel - b.bowel)).toBeLessThan(1e-6);
    }
  });
});
