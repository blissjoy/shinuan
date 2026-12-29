/**
 * `migrateGameState`：`v1 -> v2` 與舊版 `v2` 漸進補齊遷移（SHINUAN-S3-02；SPEC-03 設計 §3.1 第 2 點；
 * PRD §8.E.1 第 4 點；PO 決策 S3-02 §4、§5 Q1-A／Q2-A）。
 *
 * - 純函式、零平台 API；不修改輸入，回傳新物件。
 * - 僅補齊缺失欄位（`??=` 語義）；**嚴禁更動**既有 `seed`／`appearance`／`basePersonality`／`quirks`／`coins`／
 *   `inventory`／`lastSimulatedAt`（未觸及之子物件以原參考沿用）。
 * - Q2-A：**不寫入** `processedWidgetCommandIds`（若來源存在則原樣保留，由 `validateGameState` 驗證）。
 * - 帳戶層一律經 `ensureAccountMeta(state)` 確定性初始化並去重回填 `pet.id`。
 * - `schemaVersion` 未知或 `> 2`：Fail-Closed 拋 `SaveMigrationError('UNSUPPORTED_SCHEMA_VERSION')`，不得靜默降級。
 * - 遷移後必須通過 `validateGameState`，否則拋 `SaveMigrationError('MIGRATION_FAILED')`（`cause` 為原始錯誤）。
 */
import { CURRENT_SCHEMA_VERSION, type AccountMeta, type GameState } from '@shinuan/contracts';
import { ensureAccountMeta } from '../engine/adoption-session';
import { homeDoorOf } from '../engine/home-door';
import { createInitialCareStreak, createInitialSelfFeedingStats } from '../engine/bowl/constants';
import { createInitialLitterBox } from '../engine/litter/constants';
import { SaveMigrationError } from './errors';
import { validateGameState } from './validate';

/** 本版 Game Core 可讀取之 `schemaVersion`。 */
export const SUPPORTED_SAVE_SCHEMA_VERSIONS = Object.freeze([1, 2] as const);
export type SupportedSaveSchemaVersion = (typeof SUPPORTED_SAVE_SCHEMA_VERSIONS)[number];

type Obj = Record<string, unknown>;

function isObj(value: unknown): value is Obj {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * 讀取原始存檔之 `schemaVersion`：非物件或欄位非數值時回傳 `null`。
 * 供 Adapter 於遷移前判斷來源版本（例如 `v1` 需先建立 `save.v1.bak`）。
 */
export function readSaveSchemaVersion(raw: unknown): number | null {
  if (!isObj(raw)) return null;
  const version = raw['schemaVersion'];
  return typeof version === 'number' && Number.isFinite(version) ? version : null;
}

function withDefault(obj: Obj, key: string, fallback: unknown): Obj {
  return obj[key] === undefined ? { ...obj, [key]: fallback } : obj;
}

function migratePet(pet: unknown, fromVersion: SupportedSaveSchemaVersion): unknown {
  if (!isObj(pet)) return pet; // 結構錯誤交由 validateGameState 回報
  let next: Obj = pet;
  if (fromVersion === 1) {
    next = withDefault(next, 'microchipId', null);
    const genetics = next['genetics'];
    if (isObj(genetics)) {
      let nextGenetics = withDefault(genetics, 'fatherPetId', null);
      nextGenetics = withDefault(nextGenetics, 'motherPetId', null);
      if (nextGenetics !== genetics) next = { ...next, genetics: nextGenetics };
    }
    next = withDefault(next, 'recoveryBoostAccumulatedHours', 0);
    next = withDefault(next, 'lowMoodDuration', { below40Hours: 0, below20Hours: 0 });
    next = withDefault(next, 'isCarePaused', false);
  }
  next = withDefault(next, 'discoveredQuirks', []);
  // v2.1.35 選填增量
  next = withDefault(next, 'foodBowl', null);
  next = withDefault(next, 'waterBowl', null);
  next = withDefault(next, 'selfFeedingStats', createInitialSelfFeedingStats());
  // v2.1.37 選填增量
  next = withDefault(next, 'homeDoor', homeDoorOf({}));
  // v2.1.41 選填增量
  next = withDefault(next, 'litterBox', createInitialLitterBox());
  return next;
}

function migrateDailyLimits(limits: unknown): unknown {
  if (!isObj(limits)) return limits;
  let next = withDefault(limits, 'littersGeneratedToday', 0);
  next = withDefault(next, 'lastLitterGeneratedAt', null);
  next = withDefault(next, 'careStreak', createInitialCareStreak());
  return next;
}

function resolveAccountMeta(state: Obj, pet: unknown, fromVersion: number): AccountMeta {
  const accountMeta = state['accountMeta'];
  try {
    return ensureAccountMeta({
      accountMeta: accountMeta === undefined || accountMeta === null ? null : (accountMeta as AccountMeta),
      pet: isObj(pet) ? { id: pet['id'] } : null,
    });
  } catch (error) {
    throw new SaveMigrationError('MIGRATION_FAILED', fromVersion, 'Save migration failed: accountMeta is invalid.', { cause: error });
  }
}

/**
 * 將 `schemaVersion 1` 或舊版 `schemaVersion 2` 存檔補齊為完整合法 `GameState`（`schemaVersion 2`）。
 * 輸入不被修改；遷移失敗拋 `SaveMigrationError`。
 */
export function migrateGameState(raw: unknown): GameState {
  const version = readSaveSchemaVersion(raw);
  if (version === null || !isObj(raw)) {
    throw new SaveMigrationError('MIGRATION_FAILED', null, 'Save migration failed: schemaVersion is missing or the save is not an object.');
  }
  if (!(SUPPORTED_SAVE_SCHEMA_VERSIONS as readonly number[]).includes(version)) {
    throw new SaveMigrationError(
      'UNSUPPORTED_SCHEMA_VERSION',
      version,
      `Save schemaVersion ${version} is not supported (supported: ${SUPPORTED_SAVE_SCHEMA_VERSIONS.join(', ')}); refusing to load.`,
    );
  }
  const fromVersion = version as SupportedSaveSchemaVersion;
  const pet = migratePet(raw['pet'], fromVersion);
  const migrated: Obj = {
    ...raw,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    pet,
    dailyLimits: migrateDailyLimits(raw['dailyLimits']),
    accountMeta: resolveAccountMeta(raw, pet, fromVersion),
    activePendingLitter: raw['activePendingLitter'] ?? null,
  };
  try {
    return validateGameState(migrated);
  } catch (error) {
    throw new SaveMigrationError(
      'MIGRATION_FAILED',
      fromVersion,
      `Save migration from schemaVersion ${fromVersion} failed validation: ${error instanceof Error ? error.message : String(error)}`,
      { cause: error },
    );
  }
}
