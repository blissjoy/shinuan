/**
 * SHINUAN-S2-02 確定性種子 Property-based 不變量測試（SPEC-02 設計 §6；派工包 §2 第 2 點、AC3）。
 *
 * 以固定種子 mulberry32 產生隨機狀態組合（含門檻正好值 0／10／20／40／50／60／70／100、72／48、2.0）、
 * 隨機起點、隨機時區與隨機切分，驗證：
 * - `10 <= health <= 100`、`0 <= needs <= 100`、`0 <= recoveryBoostAccumulatedHours <= 2.0`、`lowMoodDuration >= 0`；
 * - 全程零 NaN／Infinity（含每個子區段追蹤紀錄）；
 * - 單次推進 vs 任意切分推進，最終數值誤差 `< 1e-9`，狀態／天數完全一致。
 *
 * PO 決策 S2-02 §3（BQ-01 選 A）：`Health = 40` 門檻改依含低心情扣血之淨速率右極限判定後，
 * 全部樣本（含 `RECOVERY_BOOST` 上升穿過 40 且低心情扣血啟動之情境）一律嚴格斷言切分誤差 `< 1e-9`，無任何排除。
 */
import { describe, expect, it } from 'vitest';
import type { PetState, RecoveryState } from '@shinuan/contracts';
import { advancePetStateTo, createSeededRandom, nextRandom, type TimeSegmentTrace } from '../src/index';
import { makeHealthPet } from './health-helpers';
import { MS_PER_HOUR, MS_PER_MINUTE } from './time-helpers';

const EPS = 1e-9;
const SAMPLES = 400;
const STATES: readonly RecoveryState[] = ['NORMAL', 'CRITICAL', 'RECOVERY_BOOST', 'NATURAL_RECOVERY'];
const TIMEZONES = [480, -300, 330, 0, 540, -600] as const;

type Rng = ReturnType<typeof createSeededRandom>;

function pick<T>(rng: Rng, items: readonly T[]): T {
  return items[Math.floor(nextRandom(rng) * items.length)]!;
}

/** 50% 取門檻正好值、50% 取區間內均勻亂數。 */
function valueIn(rng: Rng, min: number, max: number, specials: readonly number[]): number {
  if (nextRandom(rng) < 0.5) return pick(rng, specials);
  return min + nextRandom(rng) * (max - min);
}

function randomPet(rng: Rng, start: number): PetState {
  const needSpecials = [0, 20, 50, 60, 100, 20.0000004, 49.9999999];
  const below40Hours = valueIn(rng, 0, 120, [0, 72, 71.9, 10]);
  return makeHealthPet({
    lastSimulatedAt: start,
    needs: {
      hunger: valueIn(rng, 0, 100, needSpecials),
      hydration: valueIn(rng, 0, 100, needSpecials),
      mood: valueIn(rng, 0, 100, [0, 20, 40, 70, 100, 39.5, 19.5]),
    },
    health: valueIn(rng, 10, 100, [10, 40, 100, 39, 40.5, 99]),
    recoveryState: pick(rng, STATES),
    recoveryBoostAccumulatedHours: valueIn(rng, 0, 2, [0, 2, 1.999, 0.5]),
    lowMoodDuration: { below40Hours, below20Hours: Math.min(below40Hours, valueIn(rng, 0, 100, [0, 48, 47.5])) },
    ageInDays: Math.floor(nextRandom(rng) * 30),
  });
}

/** 收集不變量違規（以純比較累積，最後一次斷言；避免逐值 expect 之效能成本）。 */
const violations: string[] = [];

function check(ok: boolean, message: string): void {
  if (!ok && violations.length < 50) violations.push(message);
}

function inRange(v: number, min: number, max: number): boolean {
  return Number.isFinite(v) && v >= min && v <= max;
}

function assertPetInvariants(pet: PetState, label: string): void {
  for (const v of [pet.needs.hunger, pet.needs.hydration, pet.needs.mood]) check(inRange(v, 0, 100), `${label} need ${v}`);
  check(inRange(pet.health, 10, 100), `${label} health ${pet.health}`);
  check(inRange(pet.recoveryBoostAccumulatedHours, 0, 2), `${label} boostAcc ${pet.recoveryBoostAccumulatedHours}`);
  for (const v of [pet.lowMoodDuration.below40Hours, pet.lowMoodDuration.below20Hours]) {
    check(inRange(v, 0, Number.MAX_VALUE), `${label} lowMood ${v}`);
  }
  check(STATES.includes(pet.recoveryState), `${label} state ${pet.recoveryState}`);
}

function assertSegmentInvariants(s: TimeSegmentTrace, label: string): void {
  for (const v of [
    s.healthAtStart,
    s.durationHours,
    s.healthRates.net,
    s.lowMoodDurationAtEnd.below40Hours,
    s.lowMoodDurationAtEnd.below20Hours,
  ]) {
    check(Number.isFinite(v), `${label} non-finite ${v}`);
  }
  for (const v of Object.values(s.needsAtEnd)) check(inRange(v, 0, 100), `${label} segment need ${v}`);
  check(s.toTimestamp > s.fromTimestamp, `${label} zero-length segment`);
  check(inRange(s.healthAtEnd, 10, 100), `${label} segment health ${s.healthAtEnd}`);
  check(inRange(s.recoveryBoostAccumulatedHoursAtEnd, 0, 2), `${label} segment boostAcc ${s.recoveryBoostAccumulatedHoursAtEnd}`);
  // 僅低心情扣血作用時不得低於 40 地板
  if (s.healthRates.starvation === 0 && s.healthRates.recovery === 0 && s.healthAtStart >= 40) {
    check(s.healthAtEnd >= 40, `${label} mood-only below floor ${s.healthAtEnd}`);
  }
}

function advanceWithTrace(pet: PetState, cuts: readonly number[], tz: number, label: string) {
  let current = pet;
  const segments: TimeSegmentTrace[] = [];
  for (const t of cuts) {
    const r = advancePetStateTo(current, t, tz, { traceSegments: true });
    segments.push(...r.segments);
    current = r.pet;
    assertPetInvariants(current, label);
  }
  return { pet: current, segments };
}

describe('Property-based 不變量（確定性種子 mulberry32）', () => {
  it(`${SAMPLES} 組隨機狀態 × 隨機切分：範圍不變量、零 NaN／Infinity、任意切分誤差 < 1e-9`, () => {
    violations.length = 0;
    const rng = createSeededRandom('shinuan-s2-02-property-v1');
    let compared = 0;
    for (let i = 0; i < SAMPLES; i += 1) {
      const tz = pick(rng, TIMEZONES);
      const start = Date.UTC(2026, Math.floor(nextRandom(rng) * 12), 1 + Math.floor(nextRandom(rng) * 27)) +
        Math.floor(nextRandom(rng) * 1440) * MS_PER_MINUTE + Math.floor(nextRandom(rng) * 60_000);
      const pet = randomPet(rng, start);
      const totalHours = 0.1 + nextRandom(rng) * 96;
      const end = start + totalHours * MS_PER_HOUR;

      const single = advanceWithTrace(pet, [end], tz, `sample ${i} single`);
      for (const s of single.segments) assertSegmentInvariants(s, `sample ${i} single`);

      const cutCount = 1 + Math.floor(nextRandom(rng) * 8);
      const cuts = Array.from({ length: cutCount }, () => start + nextRandom(rng) * (end - start)).sort((a, b) => a - b);
      cuts.push(end);
      const split = advanceWithTrace(pet, cuts, tz, `sample ${i} split`);
      for (const s of split.segments) assertSegmentInvariants(s, `sample ${i} split`);

      compared += 1;
      const a = single.pet;
      const b = split.pet;
      const pairs: [number, number][] = [
        [a.health, b.health],
        [a.needs.hunger, b.needs.hunger],
        [a.needs.hydration, b.needs.hydration],
        [a.needs.mood, b.needs.mood],
        [a.lowMoodDuration.below40Hours, b.lowMoodDuration.below40Hours],
        [a.lowMoodDuration.below20Hours, b.lowMoodDuration.below20Hours],
        [a.recoveryBoostAccumulatedHours, b.recoveryBoostAccumulatedHours],
      ];
      for (const [x, y] of pairs) check(Math.abs(x - y) < EPS, `sample ${i} split diff ${x} vs ${y}`);
      check(b.recoveryState === a.recoveryState, `sample ${i} state ${a.recoveryState} vs ${b.recoveryState}`);
      check(b.ageInDays === a.ageInDays, `sample ${i} ageInDays`);
      check(b.lastSimulatedAt === a.lastSimulatedAt, `sample ${i} lastSimulatedAt`);
    }
    expect(violations).toEqual([]);
    expect(compared).toBe(SAMPLES);
  });

  it('PO 決策 §3：RECOVERY_BOOST 自 35 上升穿過 40（below20Hours > 48，-0.1/hr）單次 1h 與 0.6h 分段皆為 44.95（< 1e-9）', () => {
    const start = Date.UTC(2026, 2, 10, 17); // UTC+8 本地 01:00（夜間，需求維持 >= 50）
    const pet = makeHealthPet({
      lastSimulatedAt: start,
      health: 35,
      recoveryState: 'RECOVERY_BOOST',
      needs: { hunger: 100, hydration: 100, mood: 10 },
      lowMoodDuration: { below40Hours: 100, below20Hours: 100 },
    });
    const end = start + MS_PER_HOUR;
    const single = advancePetStateTo(pet, end, 480, { traceSegments: true });
    // 35 → 40（0.5h，+10/hr；health < 40 時低心情扣血為 0）→ 自 40 起 +10 - 0.1 = +9.9/hr × 0.5h
    expect(Math.abs(single.pet.health - 44.95)).toBeLessThan(EPS);
    const atFloor = single.segments.find((s) => Math.abs(s.healthAtStart - 40) <= EPS)!;
    expect(atFloor.healthRates.rawMood).toBe(-0.1);
    expect(atFloor.healthRates.effectiveMood).toBe(-0.1);
    expect(Math.abs(atFloor.healthRates.net - 9.9)).toBeLessThan(EPS);

    const first = advancePetStateTo(pet, start + 0.6 * MS_PER_HOUR, 480).pet;
    expect(Math.abs(first.health - 40.99)).toBeLessThan(EPS);
    const split = advancePetStateTo(first, end, 480).pet;
    expect(Math.abs(split.health - 44.95)).toBeLessThan(EPS);
    expect(Math.abs(split.health - single.pet.health)).toBeLessThan(EPS);
    expect(split.recoveryBoostAccumulatedHours).toBe(single.pet.recoveryBoostAccumulatedHours);
  });

  it('極大時間戳（9999 年）隨機狀態：不觸發安全迴圈上限、數值有限且在範圍內', () => {
    violations.length = 0;
    const rng = createSeededRandom('shinuan-s2-02-property-far-future');
    for (let i = 0; i < 40; i += 1) {
      const start = Date.UTC(9999, 10, 1) + Math.floor(nextRandom(rng) * 1440) * MS_PER_MINUTE;
      const pet = randomPet(rng, start);
      const r = advancePetStateTo(pet, start + nextRandom(rng) * 48 * MS_PER_HOUR, 0, { traceSegments: true });
      assertPetInvariants(r.pet, `far ${i}`);
      for (const s of r.segments) assertSegmentInvariants(s, `far ${i}`);
    }
    expect(violations).toEqual([]);
  });
});
