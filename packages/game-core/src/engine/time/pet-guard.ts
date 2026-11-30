/**
 * TimeEngine 共用 `PetState` 輸入檢核（Fail-Closed；SPEC-02 設計 §3.2；PO 決策 S2-02 §2 #5）。
 *
 * 獨立成檔供 `time-engine.ts`、`recovery-state.ts`、`care-pause.ts` 共用，避免循環匯入。
 * S2-02 補檢：`recoveryState`（四態枚舉）、`recoveryBoostAccumulatedHours`（`0..2.0`）、`lowMoodDuration`（兩欄 `>= 0`）。
 */
import { RECOVERY_STATES, type PetState, type RecoveryState } from '@shinuan/contracts';
import { NEED_MAX, NEED_MIN, TIME_ENGINE_CONSTANTS } from './constants';
import { TimeEngineError } from './errors';
import { assertFiniteTimestamp } from './local-time';

const { HEALTH_MIN_FLOOR, HEALTH_MAX, RECOVERY_BOOST_MAX_HOURS } = TIME_ENGINE_CONSTANTS;

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function failPet(detail: string): never {
  throw new TimeEngineError('INVALID_PET_STATE', `pet ${detail}.`);
}

function assertNeedValue(value: unknown, field: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < NEED_MIN || value > NEED_MAX) {
    failPet(`needs.${field} must be a finite number within ${NEED_MIN}..${NEED_MAX}`);
  }
}

function assertNonNegativeHours(value: unknown, field: string): void {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
    failPet(`${field} must be a finite non-negative number`);
  }
}

export function isRecoveryState(value: unknown): value is RecoveryState {
  return typeof value === 'string' && (RECOVERY_STATES as readonly string[]).includes(value);
}

export function assertPetState(pet: unknown): asserts pet is PetState {
  if (!isPlainObject(pet)) failPet('must be an object');
  const needs = pet['needs'];
  if (!isPlainObject(needs)) failPet('needs must be an object');
  assertNeedValue(needs['hunger'], 'hunger');
  assertNeedValue(needs['hydration'], 'hydration');
  assertNeedValue(needs['mood'], 'mood');
  const health = pet['health'];
  if (typeof health !== 'number' || !Number.isFinite(health) || health < HEALTH_MIN_FLOOR || health > HEALTH_MAX) {
    failPet(`health must be a finite number within ${HEALTH_MIN_FLOOR}..${HEALTH_MAX}`);
  }
  const ageInDays = pet['ageInDays'];
  if (typeof ageInDays !== 'number' || !Number.isSafeInteger(ageInDays) || ageInDays < 0) {
    failPet('ageInDays must be a non-negative safe integer');
  }
  if (typeof pet['isCarePaused'] !== 'boolean') failPet('isCarePaused must be a boolean');
  if (!isRecoveryState(pet['recoveryState'])) {
    failPet(`recoveryState must be one of ${RECOVERY_STATES.join(', ')}`);
  }
  const boostAcc = pet['recoveryBoostAccumulatedHours'];
  if (typeof boostAcc !== 'number' || !Number.isFinite(boostAcc) || boostAcc < 0 || boostAcc > RECOVERY_BOOST_MAX_HOURS) {
    failPet(`recoveryBoostAccumulatedHours must be a finite number within 0..${RECOVERY_BOOST_MAX_HOURS}`);
  }
  const lowMood = pet['lowMoodDuration'];
  if (!isPlainObject(lowMood)) failPet('lowMoodDuration must be an object');
  assertNonNegativeHours(lowMood['below40Hours'], 'lowMoodDuration.below40Hours');
  assertNonNegativeHours(lowMood['below20Hours'], 'lowMoodDuration.below20Hours');
  assertFiniteTimestamp(pet['lastSimulatedAt'], 'pet.lastSimulatedAt');
}
