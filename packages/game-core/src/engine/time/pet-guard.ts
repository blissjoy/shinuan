/**
 * TimeEngine 共用 `PetState` 輸入檢核（Fail-Closed；SPEC-02 設計 §3.2；PO 決策 S2-02 §2 #5）。
 *
 * 獨立成檔供 `time-engine.ts`、`recovery-state.ts`、`care-pause.ts` 共用，避免循環匯入。
 * S2-02 補檢：`recoveryState`（四態枚舉）、`recoveryBoostAccumulatedHours`（`0..2.0`）、`lowMoodDuration`（兩欄 `>= 0`）。
 * v2.1.35 補檢：`foodBowl`、`waterBowl`、`selfFeedingStats`；v2.1.41 補檢 `litterBox`；Issue #421 補檢 `body`、`traitDays`（缺失合法，存在就須合法）。
 */
import { BODY_LEVELS, LITTER_KINDS, RECOVERY_STATES, TRAIT_IDS, type PetState, type RecoveryState } from '@shinuan/contracts';
import { BODY_CONSTANTS } from '../body/constants';
import { BOWL_CAPACITY } from '../bowl/constants';
import { LITTER_BOX_CONSTANTS } from '../litter/constants';
import { TRAIT_REVEAL_DAYS } from '../traits/constants';
import { NEED_MAX, NEED_MIN, TIME_ENGINE_CONSTANTS } from './constants';
import { TimeEngineError } from './errors';
import { assertFiniteTimestamp } from './local-time';

const { HEALTH_MIN_FLOOR, HEALTH_MAX, RECOVERY_BOOST_MAX_HOURS } = TIME_ENGINE_CONSTANTS;
const { MAX_COUNT, MAX_PENDING, PEE_THRESHOLD, POOP_THRESHOLD } = LITTER_BOX_CONSTANTS;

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

function assertBowl(value: unknown, capacity: number, field: string): void {
  if (value === undefined || value === null) return;
  if (!isPlainObject(value)) failPet(`${field} must be an object or null`);
  if (typeof value['itemId'] !== 'string' || value['itemId'].length === 0) {
    failPet(`${field}.itemId must be a non-empty string`);
  }
  const servings = value['servings'];
  if (typeof servings !== 'number' || !Number.isInteger(servings) || servings < 1 || servings > capacity) {
    failPet(`${field}.servings must be an integer within 1..${capacity}`);
  }
  if (typeof value['placedAt'] !== 'number' || !Number.isFinite(value['placedAt'])) {
    failPet(`${field}.placedAt must be a finite number`);
  }
}

/** 貓砂盆；數值限制與存檔驗證（`save/validate.ts`）相同。 */
function assertLitterBox(value: unknown): void {
  if (value === undefined) return;
  if (!isPlainObject(value)) failPet('litterBox must be an object');
  for (const key of ['pee', 'poop'] as const) {
    const count = value[key];
    if (typeof count !== 'number' || !Number.isInteger(count) || count < 0 || count > MAX_COUNT) {
      failPet(`litterBox.${key} must be an integer within 0..${MAX_COUNT}`);
    }
  }
  const isNonNegative = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  for (const [key, threshold] of [['bladder', PEE_THRESHOLD], ['bowel', POOP_THRESHOLD]] as const) {
    const amount = value[key];
    if (!isNonNegative(amount) || amount >= threshold) {
      failPet(`litterBox.${key} must be a finite non-negative number less than ${threshold}`);
    }
  }
  const dirtySince = value['dirtySince'];
  if (dirtySince !== null && !isNonNegative(dirtySince)) {
    failPet('litterBox.dirtySince must be a finite non-negative timestamp or null');
  }
  if ((value['pee'] === 0 && value['poop'] === 0) !== (dirtySince === null)) {
    failPet('litterBox.dirtySince must be null exactly when the litter box is clean');
  }
  const pending: unknown = value['pending'];
  if (!Array.isArray(pending) || pending.length > MAX_PENDING) {
    failPet(`litterBox.pending must be an array of at most ${MAX_PENDING} entries`);
  }
  for (const entry of pending as readonly unknown[]) {
    if (!isPlainObject(entry) || !(LITTER_KINDS as readonly unknown[]).includes(entry['kind']) || !isNonNegative(entry['dueAt'])) {
      failPet('litterBox.pending must only contain { kind, dueAt } entries');
    }
  }
}

const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** 體型；數值限制與存檔驗證（`save/validate.ts`）相同。 */
function assertBody(value: unknown): void {
  if (value === undefined) return;
  if (!isPlainObject(value)) failPet('body must be an object');
  const { FAT_KCAL_MAX, PLAY_MAX_PER_DAY } = BODY_CONSTANTS;
  const { fatKcal, level, playDate, playCount } = value;
  if (typeof fatKcal !== 'number' || !Number.isFinite(fatKcal) || fatKcal < 0 || fatKcal > FAT_KCAL_MAX) {
    failPet(`body.fatKcal must be a finite number within 0..${FAT_KCAL_MAX}`);
  }
  if (!(BODY_LEVELS as readonly unknown[]).includes(level)) failPet(`body.level must be one of ${BODY_LEVELS.join(', ')}`);
  if (typeof playCount !== 'number' || !Number.isInteger(playCount) || playCount < 0 || playCount > PLAY_MAX_PER_DAY) {
    failPet(`body.playCount must be an integer within 0..${PLAY_MAX_PER_DAY}`);
  }
  if (playDate === null ? playCount !== 0 : typeof playDate !== 'string' || !LOCAL_DATE_PATTERN.test(playDate)) {
    failPet('body.playDate must be a YYYY-MM-DD date, or null when playCount is 0');
  }
}

function assertTraitDays(value: unknown): void {
  if (value === undefined) return;
  if (!isPlainObject(value)) failPet('traitDays must be an object');
  for (const [trait, dates] of Object.entries(value)) {
    if (!(TRAIT_IDS as readonly string[]).includes(trait)) failPet(`traitDays.${trait} is not a known trait`);
    if (
      !Array.isArray(dates) ||
      dates.length > TRAIT_REVEAL_DAYS ||
      new Set(dates).size !== dates.length ||
      !dates.every((date) => typeof date === 'string' && LOCAL_DATE_PATTERN.test(date))
    ) {
      failPet(`traitDays.${trait} must have at most ${TRAIT_REVEAL_DAYS} different YYYY-MM-DD dates`);
    }
  }
}

function assertSelfFeedingStats(value: unknown): void {
  if (value === undefined) return;
  if (!isPlainObject(value)) failPet('selfFeedingStats must be an object');
  for (const key of ['meals', 'drinks'] as const) {
    const count = value[key];
    if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) {
      failPet(`selfFeedingStats.${key} must be a non-negative safe integer`);
    }
  }
  for (const key of ['lastMealAt', 'lastDrinkAt'] as const) {
    const at = value[key];
    if (at !== undefined && !(typeof at === 'number' && Number.isFinite(at))) {
      failPet(`selfFeedingStats.${key} must be a finite timestamp when provided`);
    }
  }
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
  assertBowl(pet['foodBowl'], BOWL_CAPACITY.food, 'foodBowl');
  assertBowl(pet['waterBowl'], BOWL_CAPACITY.water, 'waterBowl');
  assertSelfFeedingStats(pet['selfFeedingStats']);
  assertLitterBox(pet['litterBox']);
  assertBody(pet['body']);
  assertTraitDays(pet['traitDays']);
}
