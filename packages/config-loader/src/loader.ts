/**
 * 本機設定載入器與可控 Fallback（Master PRD v2.1.29 §5.1 第 2、5 點、§10.2 第 1 點；S1-02 設計 §4.3）。
 *
 * 嚴格模式絕不回傳部分或未驗證設定；`allowFallback: true` 時改用已再次驗證之內建預設。
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { AppearanceCompatibilityConfig, FoodCatalogConfig, PresetParentsConfig, ValidatedGameConfig } from '@shinuan/contracts';
import { BUILT_IN_DEFAULT_CONFIG } from './defaults';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from './defaults-preset-parents';
import { parseJsonBytes } from './json-text';
import type { ConfigValidationError, LoadGameConfigOptions, LoadGameConfigResult, ValidationResult } from './types';
import { BREEDS_FILE, validateBreedsConfig } from './validators/breeds';
import { COMPATIBILITY_FILE, validateAppearanceCompatibilityConfig } from './validators/compatibility';
import { FOOD_CATALOG_FILE, validateFoodCatalogConfig } from './validators/food-catalog';
import { PRESET_PARENTS_FILE, validatePresetParentsConfig } from './validators/preset-parents';
import { describeValue, isPlainObject } from './validators/common';
import { TRAITS_FILE, validateTraitsConfig } from './validators/traits';

/** 4 份設定檔相對於 contentDir 之路徑（POSIX 形式，亦作為錯誤之 file 標籤）。 */
export const CONTENT_FILES = Object.freeze({
  breeds: BREEDS_FILE,
  traits: TRAITS_FILE,
  appearanceCompatibility: COMPATIBILITY_FILE,
  foodCatalog: FOOD_CATALOG_FILE,
} as const);

/** 玩家免費照護底線必備品（PRD §2.1 第 1 點）與其應屬類別。 */
export const REQUIRED_FREE_ITEMS = Object.freeze([
  Object.freeze({ itemId: 'free_basic_kibble', category: 'kibble' }),
  Object.freeze({ itemId: 'free_fresh_water', category: 'water' }),
] as const);

/** 檢查免費基礎糧水存在且 `status === "active"`、`productType === "free"`、類別正確。 */
export function checkRequiredFreeItems(
  catalog: FoodCatalogConfig,
  file: string = FOOD_CATALOG_FILE,
): ConfigValidationError[] {
  const errors: ConfigValidationError[] = [];
  for (const required of REQUIRED_FREE_ITEMS) {
    const index = catalog.items.findIndex((item) => item.itemId === required.itemId);
    const item = catalog.items[index];
    if (item === undefined) {
      errors.push({
        file,
        path: '$.items',
        code: 'REQUIRED_FREE_ITEM_MISSING',
        message: `Required free item "${required.itemId}" is missing.`,
      });
      continue;
    }
    const problems: string[] = [];
    if (item.gameBalance.status !== 'active') problems.push(`status is "${item.gameBalance.status}"`);
    if (item.vendorInfo.productType !== 'free') problems.push(`productType is "${item.vendorInfo.productType}"`);
    if (item.gameBalance.category !== required.category) problems.push(`category is "${item.gameBalance.category}"`);
    if (problems.length > 0) {
      errors.push({
        file,
        path: `$.items[${index}]`,
        code: 'REQUIRED_FREE_ITEM_MISSING',
        message: `Required free item "${required.itemId}" must be active, free and ${required.category} (${problems.join(', ')}).`,
      });
    }
  }
  return errors;
}

/** Hostile／已撤銷 Proxy 於讀取時拋錯之結構化錯誤（不外拋；D2 第 6 點）。 */
function hostileError(path: string, error: unknown, file: string = '<config>'): ConfigValidationError {
  const detail = error instanceof Error ? error.message : String(error);
  return { file, path, code: 'HOSTILE_OBJECT', message: `Object could not be safely inspected: ${detail}` };
}

/** 讀取呼叫端傳入 options 之屬性；Proxy trap 拋錯時回傳 `threw: true`（不外拋）。 */
function readOption(options: unknown, key: string): { readonly threw: false; readonly value: unknown } | { readonly threw: true; readonly error: unknown } {
  try {
    return { threw: false, value: (options as Record<string, unknown> | null | undefined)?.[key] };
  } catch (error) {
    return { threw: true, error };
  }
}

/**
 * 以 4 個驗證器＋免費品檢查驗證一份完整設定（供 content 載入與內建預設共用）。
 * 頂層輸入非一般物件（如 `null`、陣列、原始值）時回傳 `<config>` 之 `INVALID_TYPE`，不拋例外（S1-02B OBS-02）。
 * 頂層四鍵只讀自身 data property，不接受 `Object.prototype` 繼承值或 accessor（S1-02C R2 B-01A）。
 */
export function validateGameConfig(
  input: {
    readonly breeds: unknown;
    readonly traits: unknown;
    readonly appearanceCompatibility: unknown;
    readonly foodCatalog: unknown;
  },
  fileLabel: (file: string) => string = (file) => file,
): ValidationResult<ValidatedGameConfig> {
  const raw: unknown = input;
  if (!isPlainObject(raw)) {
    return {
      ok: false,
      errors: [
        { file: '<config>', path: '$', code: 'INVALID_TYPE', message: `Expected object but got ${describeValue(raw)}.` },
      ],
    };
  }
  // 頂層四份設定一律只讀自身 data property；原型鏈繼承值視為缺漏、accessor 一律拒絕（S1-02C R2 B-01A）
  const topLevelErrors: ConfigValidationError[] = [];
  try {
    Object.keys(raw); // 先確認頂層物件可安全列舉（hostile Proxy ownKeys trap 於此 Fail-Closed；D2 第 6 點）
  } catch (error) {
    return { ok: false, errors: [hostileError('$', error)] };
  }
  const readTopLevel = (key: keyof typeof CONTENT_FILES): unknown => {
    let desc: PropertyDescriptor | undefined;
    try {
      desc = Object.getOwnPropertyDescriptor(raw, key);
    } catch (error) {
      // Hostile／已撤銷 Proxy 之 trap 拋錯：Fail-Closed 並回報結構化錯誤（D2 第 6 點）
      topLevelErrors.push(hostileError(`$.${key}`, error));
      return undefined;
    }
    if (desc === undefined) return undefined; // 由各驗證器回報 `$` INVALID_TYPE
    if (!('value' in desc)) {
      topLevelErrors.push({
        file: '<config>',
        path: `$.${key}`,
        code: 'ACCESSOR_PROPERTY_NOT_ALLOWED',
        message: 'Accessor (getter/setter) properties are not allowed.',
      });
      return undefined;
    }
    return desc.value;
  };
  const rawBreeds = readTopLevel('breeds');
  const rawTraits = readTopLevel('traits');
  const rawCompat = readTopLevel('appearanceCompatibility');
  const rawCatalog = readTopLevel('foodCatalog');
  if (topLevelErrors.some((e) => e.code === 'HOSTILE_OBJECT')) {
    // 頂層物件本身不可安全讀取：不再繼續驗證，直接 Fail-Closed
    return { ok: false, errors: topLevelErrors };
  }
  const breeds = validateBreedsConfig(rawBreeds, fileLabel(BREEDS_FILE));
  const traits = validateTraitsConfig(rawTraits, fileLabel(TRAITS_FILE));
  const compat = validateAppearanceCompatibilityConfig(rawCompat, fileLabel(COMPATIBILITY_FILE));
  const catalog = validateFoodCatalogConfig(rawCatalog, fileLabel(FOOD_CATALOG_FILE));
  const errors: ConfigValidationError[] = [...topLevelErrors];
  for (const r of [breeds, traits, compat, catalog]) if (!r.ok) errors.push(...r.errors);
  if (catalog.ok) errors.push(...checkRequiredFreeItems(catalog.data, fileLabel(FOOD_CATALOG_FILE)));
  if (errors.length > 0 || !breeds.ok || !traits.ok || !compat.ok || !catalog.ok) {
    return { ok: false, errors };
  }
  return {
    ok: true,
    data: Object.freeze({
      breeds: breeds.data,
      traits: traits.data,
      appearanceCompatibility: compat.data,
      foodCatalog: catalog.data,
    }),
  };
}

async function readJsonFile(contentDir: string, relativeFile: string): Promise<ValidationResult<unknown>> {
  let bytes: Uint8Array;
  try {
    bytes = await readFile(join(contentDir, ...relativeFile.split('/')));
  } catch (error) {
    const code = (error as { code?: unknown } | null)?.code;
    if (code === 'ENOENT') {
      return {
        ok: false,
        errors: [{ file: relativeFile, path: '$', code: 'FILE_NOT_FOUND', message: 'Config file not found.' }],
      };
    }
    const detail = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      errors: [{ file: relativeFile, path: '$', code: 'FILE_READ_ERROR', message: `Cannot read file: ${detail}` }],
    };
  }
  return parseJsonBytes(bytes, relativeFile);
}

function invalidContentDir(): { readonly ok: false; readonly errors: readonly ConfigValidationError[] } {
  return {
    ok: false,
    errors: [
      { file: '<options>', path: '$.contentDir', code: 'INVALID_CONTENT_DIR', message: 'contentDir must be a non-empty string.' },
    ],
  };
}

async function loadFromContent(
  contentDir: unknown,
  includePresetParents: boolean,
): Promise<ValidationResult<ValidatedGameConfig>> {
  if (typeof contentDir !== 'string' || contentDir.trim() === '') return invalidContentDir();
  const [breeds, traits, compat, catalog, presetParents] = await Promise.all([
    readJsonFile(contentDir, BREEDS_FILE),
    readJsonFile(contentDir, TRAITS_FILE),
    readJsonFile(contentDir, COMPATIBILITY_FILE),
    readJsonFile(contentDir, FOOD_CATALOG_FILE),
    includePresetParents ? readJsonFile(contentDir, PRESET_PARENTS_FILE) : Promise.resolve(undefined),
  ]);
  if (!breeds.ok || !traits.ok || !compat.ok || !catalog.ok || (presetParents !== undefined && !presetParents.ok)) {
    const errors: ConfigValidationError[] = [];
    for (const r of [breeds, traits, compat, catalog, presetParents]) if (r !== undefined && !r.ok) errors.push(...r.errors);
    return { ok: false, errors };
  }
  const base = validateGameConfig({
    breeds: breeds.data,
    traits: traits.data,
    appearanceCompatibility: compat.data,
    foodCatalog: catalog.data,
  });
  if (presetParents === undefined) return base;
  // 相容規則檢查使用同次載入之已驗證相容設定；其驗證失敗時仍以內建設定完成檢查以彙整全部錯誤
  const presets = validatePresetParentsConfig(
    presetParents.data,
    base.ok ? base.data.appearanceCompatibility : BUILT_IN_DEFAULT_CONFIG.appearanceCompatibility,
  );
  if (!base.ok || !presets.ok) {
    return { ok: false, errors: [...(base.ok ? [] : base.errors), ...(presets.ok ? [] : presets.errors)] };
  }
  return { ok: true, data: Object.freeze({ ...base.data, presetParents: presets.data }) };
}

/**
 * 單獨讀取並驗證 `contentDir` 下之 `genetics/preset-parents.v1.json`（S1-04）。
 * `compatibility` 用於「不觸發相容規則 1～3」檢查，未提供時使用內建已驗證相容設定。
 * 任何讀檔／解析／驗證失敗一律回傳 `{ ok: false, errors }`，絕不回傳部分資料。
 */
export async function loadPresetParentsConfig(options: {
  readonly contentDir: string;
  readonly compatibility?: AppearanceCompatibilityConfig;
}): Promise<ValidationResult<PresetParentsConfig>> {
  const dirRead = readOption(options, 'contentDir');
  if (dirRead.threw) return { ok: false, errors: [hostileError('$', dirRead.error, '<options>')] };
  const contentDir: unknown = dirRead.value;
  if (typeof contentDir !== 'string' || contentDir.trim() === '') return invalidContentDir();
  const compatRead = readOption(options, 'compatibility');
  if (compatRead.threw) return { ok: false, errors: [hostileError('$.compatibility', compatRead.error, '<options>')] };
  const raw = await readJsonFile(contentDir, PRESET_PARENTS_FILE);
  if (!raw.ok) return raw;
  try {
    return validatePresetParentsConfig(
      raw.data,
      (compatRead.value as AppearanceCompatibilityConfig | undefined) ?? BUILT_IN_DEFAULT_CONFIG.appearanceCompatibility,
    );
  } catch (error) {
    // compatibility 為 hostile／已撤銷 Proxy 時 Fail-Closed（D2 第 6 點）
    return { ok: false, errors: [hostileError('$.compatibility', error, '<options>')] };
  }
}

const FALLBACK_LABEL_PREFIX = 'BUILT_IN_DEFAULT_CONFIG:';

function validateFallback(includePresetParents: boolean): ValidationResult<ValidatedGameConfig> {
  const base = validateGameConfig(BUILT_IN_DEFAULT_CONFIG, (file) => `${FALLBACK_LABEL_PREFIX}${file}`);
  if (!includePresetParents) return base;
  const presets = validatePresetParentsConfig(
    BUILT_IN_DEFAULT_PRESET_PARENTS,
    BUILT_IN_DEFAULT_CONFIG.appearanceCompatibility,
    `${FALLBACK_LABEL_PREFIX}${PRESET_PARENTS_FILE}`,
  );
  if (!base.ok || !presets.ok) {
    return { ok: false, errors: [...(base.ok ? [] : base.errors), ...(presets.ok ? [] : presets.errors)] };
  }
  return { ok: true, data: Object.freeze({ ...base.data, presetParents: presets.data }) };
}

/**
 * 讀取 `contentDir` 下 4 份設定檔（`includePresetParents: true` 時另含 preset-parents.v1.json）並完整驗證。
 * - 成功：`{ ok: true, config, source: 'content' }`。
 * - 失敗且未允許 Fallback：`{ ok: false, errors }`（絕不回傳部分設定）。
 * - 失敗且 `allowFallback: true`：再次驗證內建預設，有效則回傳 `source: 'fallback'` 並附 `fallbackReason`；
 *   內建預設亦無效時回傳 `{ ok: false, errors }`（含原始錯誤、內建預設錯誤與 `FALLBACK_CONFIG_INVALID`）。
 */
export async function loadGameConfig(options: LoadGameConfigOptions): Promise<LoadGameConfigResult> {
  const allowFallbackRead = readOption(options, 'allowFallback');
  const includePresetRead = readOption(options, 'includePresetParents');
  const contentDirRead = readOption(options, 'contentDir');
  for (const r of [allowFallbackRead, includePresetRead, contentDirRead]) {
    // options 為 hostile／已撤銷 Proxy：Fail-Closed，絕不啟用 Fallback（D2 第 6 點）
    if (r.threw) return { ok: false, errors: [hostileError('$', r.error, '<options>')] };
  }
  const allowFallback: unknown = allowFallbackRead.threw ? undefined : allowFallbackRead.value;
  if (allowFallback !== undefined && typeof allowFallback !== 'boolean') {
    return {
      ok: false,
      errors: [
        { file: '<options>', path: '$.allowFallback', code: 'INVALID_OPTION', message: 'allowFallback must be a boolean.' },
      ],
    };
  }
  const includePresetParents: unknown = includePresetRead.threw ? undefined : includePresetRead.value;
  if (includePresetParents !== undefined && typeof includePresetParents !== 'boolean') {
    return {
      ok: false,
      errors: [
        {
          file: '<options>',
          path: '$.includePresetParents',
          code: 'INVALID_OPTION',
          message: 'includePresetParents must be a boolean.',
        },
      ],
    };
  }
  const withPresets = includePresetParents === true;
  const contentDir: unknown = contentDirRead.threw ? undefined : contentDirRead.value;
  const loaded = await loadFromContent(contentDir, withPresets);
  if (loaded.ok) return { ok: true, config: loaded.data, source: 'content' };
  if (allowFallback !== true) return { ok: false, errors: loaded.errors };

  const fallback = validateFallback(withPresets);
  if (!fallback.ok) {
    return {
      ok: false,
      errors: [
        ...loaded.errors,
        ...fallback.errors,
        {
          file: 'BUILT_IN_DEFAULT_CONFIG',
          path: '$',
          code: 'FALLBACK_CONFIG_INVALID',
          message: 'Built-in default config failed validation; no config can be provided.',
        },
      ],
    };
  }
  return { ok: true, config: fallback.data, source: 'fallback', fallbackReason: loaded.errors };
}
