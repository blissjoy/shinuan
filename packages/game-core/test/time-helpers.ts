/**
 * TimeEngine 測試共用 Fixture（SHINUAN-S2-01）。
 *
 * 以真實 GeneticsEngine 產生完整 `PetState` 外形（genetics／basePersonality／quirks），
 * 時間一律以固定 UTC 時間戳注入，零主機時鐘依賴。
 */
import type { PetNeeds, PetState } from '@shinuan/contracts';
import { GeneticsEngine } from '../src/index';
import { V1_CONFIG } from './helpers';

export const MS_PER_MINUTE = 60_000;
export const MS_PER_HOUR = 3_600_000;
export const MS_PER_DAY = 86_400_000;

const GENERATED = new GeneticsEngine(V1_CONFIG).generate({
  fatherBreed: 'domestic',
  motherBreed: 'domestic',
  seed: 'time-engine-fixture',
});

/**
 * 注入時區下之本地時間 → UTC ms（`utcMs = localWallClockAsUtc - offset * 60_000`）。
 * `minute` 可為小數以表達毫秒／微秒級時間點。
 */
export function localToUtcMs(
  offsetMinutes: number,
  year: number,
  month: number,
  day: number,
  hour: number,
  minute = 0,
): number {
  return Date.UTC(year, month - 1, day, hour, 0) + minute * MS_PER_MINUTE - offsetMinutes * MS_PER_MINUTE;
}

export interface PetFixtureOverrides {
  readonly needs?: Partial<PetNeeds>;
  readonly lastSimulatedAt: number;
  readonly ageInDays?: number;
  readonly isCarePaused?: boolean;
  readonly health?: number;
}

export function makePet(overrides: PetFixtureOverrides): PetState {
  return Object.freeze({
    id: 'pet-time-fixture',
    name: '測試貓',
    microchipId: null,
    ageInDays: overrides.ageInDays ?? 0,
    growthStage: 'adult',
    genetics: GENERATED.genetics,
    basePersonality: GENERATED.basePersonality,
    quirks: GENERATED.quirks,
    memories: Object.freeze({ totalPets: 0, totalPlays: 0, foodCategoryCounts: {}, dailyBuckets: {} }),
    needs: Object.freeze({ hunger: 100, hydration: 100, mood: 100, ...overrides.needs }),
    health: overrides.health ?? 100,
    recoveryState: 'NORMAL',
    recoveryBoostAccumulatedHours: 0,
    lowMoodDuration: Object.freeze({ below40Hours: 0, below20Hours: 0 }),
    isCarePaused: overrides.isCarePaused ?? false,
    coins: 0,
    inventory: Object.freeze({}),
    lastSimulatedAt: overrides.lastSimulatedAt,
  });
}

/** 深度凍結檢查用：序列化快照。 */
export function snapshot(value: unknown): string {
  return JSON.stringify(value);
}
