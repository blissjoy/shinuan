/**
 * 本機設定載入器與可控 Fallback（Master PRD v2.1.29 §5.1 第 2、5 點、§10.2 第 1 點；S1-02 設計 §4.3）。
 *
 * 嚴格模式絕不回傳部分或未驗證設定；`allowFallback: true` 時改用已再次驗證之內建預設。
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { AppearanceCompatibilityConfig, PresetParentsConfig, ValidatedGameConfig } from '@shinuan/contracts';
import {
  hostileError,
  readOption,
  validateGameConfig,
  validateGameConfigWithPresetParents,
} from './assemble';
import { BUILT_IN_DEFAULT_CONFIG } from './defaults';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from './defaults-preset-parents';
import { parseJsonBytes } from './json-text';
import type { ConfigValidationError, LoadGameConfigOptions, LoadGameConfigResult, ValidationResult } from './types';
import { BREEDS_FILE } from './validators/breeds';
import { COMPATIBILITY_FILE } from './validators/compatibility';
import { FOOD_CATALOG_FILE } from './validators/food-catalog';
import { PRESET_PARENTS_FILE, validatePresetParentsConfig } from './validators/preset-parents';
import { TRAITS_FILE } from './validators/traits';

// 純驗證／組裝函式已搬至 `./assemble`（#212 Q15 C-1，只搬移、不改行為）；此處重新匯出以維持 `"."` 入口不變
export {
  CONTENT_FILES,
  REQUIRED_FREE_ITEMS,
  checkRequiredFreeItems,
  validateGameConfig,
} from './assemble';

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
  if (presetParents === undefined) {
    return validateGameConfig({
      breeds: breeds.data,
      traits: traits.data,
      appearanceCompatibility: compat.data,
      foodCatalog: catalog.data,
    });
  }
  // 基本設定＋預設父母之純組裝段落已搬至 `./assemble`（行為不變）
  return validateGameConfigWithPresetParents({
    breeds: breeds.data,
    traits: traits.data,
    appearanceCompatibility: compat.data,
    foodCatalog: catalog.data,
    presetParents: presetParents.data,
  });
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
