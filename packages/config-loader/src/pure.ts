/**
 * @shinuan/config-loader/pure
 *
 * 純驗證入口（#212 設計草案 §10.1、Q15 C-1；Master PRD v2.1.32 §5.1、§10.2；S1-02 設計）。
 * 只重新匯出不讀檔、不依賴 Node 內建模組或平台 API 的驗證與組裝函式，供 App（Metro／Vite 打包）以靜態 import 之
 * content JSON 呼叫。整條相對 import 鏈的禁用模組與全域 API 由 `test/pure-entry.test.ts` 守門（#212 AC-5）。
 *
 * 只允許從 `./assemble`、`./validators/*`、`./defaults*`、`./json-text`、`./types` 重新匯出；
 * 讀檔函式（`loadGameConfig`、`loadPresetParentsConfig`）與 catalog importer 不在本入口。
 */
export type { ConfigValidationError, LoadGameConfigOptions, LoadGameConfigResult, ValidationResult } from './types';

export {
  CONTENT_FILES,
  REQUIRED_FREE_ITEMS,
  checkRequiredFreeItems,
  validateGameConfig,
  validateGameConfigWithPresetParents,
} from './assemble';

export { BREEDS_FILE, validateBreedsConfig } from './validators/breeds';
export { TRAITS_FILE, TRAIT_WEIGHT_SUM_TOLERANCE, validateTraitsConfig } from './validators/traits';
export { COMPATIBILITY_FILE, validateAppearanceCompatibilityConfig } from './validators/compatibility';
export { FOOD_CATALOG_FILE, findPriceTiers, validateFoodCatalogConfig } from './validators/food-catalog';
export {
  PRESET_PARENTS_ERROR_CODES,
  PRESET_PARENTS_FILE,
  validatePresetParentsConfig,
} from './validators/preset-parents';
export { isValidIsoDate, isValidIsoTimestamp } from './validators/common';

export { BUILT_IN_DEFAULT_CONFIG } from './defaults';
export { BUILT_IN_DEFAULT_PRESET_PARENTS } from './defaults-preset-parents';
export { decodeUtf8Text, parseJsonBytes } from './json-text';
