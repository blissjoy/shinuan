/**
 * 純設定驗證與組裝（Master PRD v2.1.29 §5.1 第 2、5 點、§10.2 第 1 點；S1-02 設計 §4.3；#212 設計草案 §10.1、Q15 C-1）。
 *
 * 本檔自 `loader.ts` 搬移而來（只搬移、不改行為），不得 import 任何 node 模組或讀檔／網路 API，
 * 供 `@shinuan/config-loader/pure` 與 `loader.ts` 共用。
 */
import type { FoodCatalogConfig, ValidatedGameConfig } from '@shinuan/contracts';
import { BUILT_IN_DEFAULT_CONFIG } from './defaults';
import type { ConfigValidationError, ValidationResult } from './types';
import { BREEDS_FILE, validateBreedsConfig } from './validators/breeds';
import { COMPATIBILITY_FILE, validateAppearanceCompatibilityConfig } from './validators/compatibility';
import { FOOD_CATALOG_FILE, validateFoodCatalogConfig } from './validators/food-catalog';
import { validatePresetParentsConfig } from './validators/preset-parents';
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

/**
 * Hostile／已撤銷 Proxy 於讀取時拋錯之結構化錯誤（不外拋；D2 第 6 點）。
 * @internal 僅供本套件 `loader.ts` 共用；不由 `"."`、`"./pure"` 入口匯出。
 */
export function hostileError(path: string, error: unknown, file: string = '<config>'): ConfigValidationError {
  const detail = error instanceof Error ? error.message : String(error);
  return { file, path, code: 'HOSTILE_OBJECT', message: `Object could not be safely inspected: ${detail}` };
}

/**
 * 讀取呼叫端傳入 options 之屬性；Proxy trap 拋錯時回傳 `threw: true`（不外拋）。
 * @internal 僅供本套件 `loader.ts` 共用；不由 `"."`、`"./pure"` 入口匯出。
 */
export function readOption(options: unknown, key: string): { readonly threw: false; readonly value: unknown } | { readonly threw: true; readonly error: unknown } {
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

/**
 * 驗證「基本 4 份設定＋預設父母」並組裝成含 `presetParents` 之 `ValidatedGameConfig`
 * （自 `loader.ts` `loadFromContent` 讀檔後之純組裝段落搬移，行為不變）。
 * - 預設父母之相容規則檢查使用同次輸入之已驗證相容設定；基本設定驗證失敗時，
 *   仍以內建已驗證相容設定完成檢查以彙整全部錯誤。
 * - 任一失敗回傳 `{ ok: false, errors }`（基本設定錯誤在前、預設父母錯誤在後），絕不回傳部分設定。
 * - 不讀檔、不呼叫任何平台 API；`input` 由呼叫端自行取得（例如打包時靜態 import 之 content JSON）。
 */
export function validateGameConfigWithPresetParents(input: {
  readonly breeds: unknown;
  readonly traits: unknown;
  readonly appearanceCompatibility: unknown;
  readonly foodCatalog: unknown;
  readonly presetParents: unknown;
}): ValidationResult<ValidatedGameConfig> {
  const raw: unknown = input;
  if (!isPlainObject(raw)) {
    // 與 validateGameConfig 相同：頂層非一般物件回傳 INVALID_TYPE，不拋例外（新入口防呆，loader.ts 不經此路徑）
    return validateGameConfig(raw as Parameters<typeof validateGameConfig>[0]);
  }
  // presetParents 與其他頂層鍵相同，只讀自身 data property（S1-02C R2 B-01A；新入口防呆，loader.ts 傳入一般物件字面值不受影響）
  let desc: PropertyDescriptor | undefined;
  try {
    desc = Object.getOwnPropertyDescriptor(raw, 'presetParents');
  } catch (error) {
    // Hostile／已撤銷 Proxy：Fail-Closed 並回報結構化錯誤（D2 第 6 點）
    return { ok: false, errors: [hostileError('$.presetParents', error)] };
  }
  if (desc !== undefined && !('value' in desc)) {
    return {
      ok: false,
      errors: [
        {
          file: '<config>',
          path: '$.presetParents',
          code: 'ACCESSOR_PROPERTY_NOT_ALLOWED',
          message: 'Accessor (getter/setter) properties are not allowed.',
        },
      ],
    };
  }
  const rawPresetParents: unknown = desc?.value;
  // 基本 4 份設定交由 validateGameConfig 依原規則讀取頂層自身 data property（含 hostile／accessor 防護）
  const base = validateGameConfig(input);
  // 相容規則檢查使用同次載入之已驗證相容設定；其驗證失敗時仍以內建設定完成檢查以彙整全部錯誤
  const presets = validatePresetParentsConfig(
    rawPresetParents,
    base.ok ? base.data.appearanceCompatibility : BUILT_IN_DEFAULT_CONFIG.appearanceCompatibility,
  );
  if (!base.ok || !presets.ok) {
    return { ok: false, errors: [...(base.ok ? [] : base.errors), ...(presets.ok ? [] : presets.errors)] };
  }
  return { ok: true, data: Object.freeze({ ...base.data, presetParents: presets.data }) };
}
