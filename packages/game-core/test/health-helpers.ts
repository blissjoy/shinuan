/**
 * S2-02 健康救援／低心情測試共用 Fixture（SHINUAN-S2-02）。
 *
 * - `makeHealthPet`：於 S2-01 `makePet` 之上可指定 `recoveryState`、`recoveryBoostAccumulatedHours`、`lowMoodDuration`。
 * - `setNeedsAt`：測試用「照護指令」模擬：推進至 `t` 後直接設定 PRD 劇本載明之照護後需求值，再呼叫 `evaluateRecoveryState`
 *   （P1-4 指令後即時重評）。數值一律取自 PRD 驗收劇本原文，本檔不實作任何商品或經濟規則。
 */
import type { LowMoodDuration, PetNeeds, PetState, RecoveryState } from '@shinuan/contracts';
import { advancePetStateTo, evaluateRecoveryState } from '../src/index';
import { makePet, type PetFixtureOverrides } from './time-helpers';

export interface HealthPetOverrides extends PetFixtureOverrides {
  readonly recoveryState?: RecoveryState;
  readonly recoveryBoostAccumulatedHours?: number;
  readonly lowMoodDuration?: LowMoodDuration;
}

export function makeHealthPet(overrides: HealthPetOverrides): PetState {
  const base = makePet(overrides);
  return Object.freeze({
    ...base,
    recoveryState: overrides.recoveryState ?? base.recoveryState,
    recoveryBoostAccumulatedHours: overrides.recoveryBoostAccumulatedHours ?? base.recoveryBoostAccumulatedHours,
    lowMoodDuration: Object.freeze({ ...(overrides.lowMoodDuration ?? base.lowMoodDuration) }),
  });
}

/** 推進至 `t`，套用指定需求（照護後數值），並於 `t` 立即重評狀態機。 */
export function setNeedsAt(pet: PetState, t: number, tz: number, needs: Partial<PetNeeds>): PetState {
  const advanced = advancePetStateTo(pet, t, tz).pet;
  const cared: PetState = { ...advanced, needs: { ...advanced.needs, ...needs } };
  return evaluateRecoveryState(cared, t).pet;
}

/** 依序推進至各時間點（無照護）。 */
export function advanceThrough(pet: PetState, timestamps: readonly number[], tz: number): PetState {
  let current = pet;
  for (const t of timestamps) current = advancePetStateTo(current, t, tz).pet;
  return current;
}

/** 每 `intervalHours` 小時重設一次需求（模擬固定照護），共推進 `totalHours`。 */
export function holdNeeds(
  pet: PetState,
  start: number,
  totalHours: number,
  intervalHours: number,
  tz: number,
  needs: Partial<PetNeeds>,
): PetState {
  const MS_PER_HOUR = 3_600_000;
  let current = pet;
  const steps = Math.round(totalHours / intervalHours);
  for (let i = 1; i <= steps; i += 1) {
    const t = start + i * intervalHours * MS_PER_HOUR;
    current = i < steps ? setNeedsAt(current, t, tz, needs) : advancePetStateTo(current, t, tz).pet;
  }
  return current;
}
