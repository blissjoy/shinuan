/**
 * `preset-parents.v1.json` 驗證器 `validatePresetParentsConfig`（Master PRD v2.1.31 §8.A.5 第 1 點；
 * S1-04 設計檔頭第 2 點、§6 第 3 點；派工包 §2.2 第 2 點）。
 *
 * 只校驗「通用不變量」，與具體父母名字、隻數或花色名單完全解耦：
 * - `parentId` 全表唯一且非空；`breedId` 合法；6 品種各自至少 1 隻公貓與 1 隻母貓；
 * - 合法 `coatGenotype`（9 個孟德爾基因座〔1 個 X 染色體 `O/o` ＋ 8 個常染色體〕＋ `irisPigment`）；
 *   公貓 `orange.length === 1`、母貓 `orange.length === 2`；
 * - 公貓不得配置三花／玳瑁外觀（亦不得配置 XXY 雙 X 基因型）；
 * - 7 層外觀不含 4 項稀有突變，且不觸發相容規則 1～3；`sourceType` 合法。
 *
 * 沿用 S1-02C R2 慣例：頂層一次性 own-data 快照（拒絕原型鏈繼承與 accessor），驗證與回傳共用同一份凍結快照。
 */
import {
  APPEARANCE_LAYER_NAMES,
  APPEARANCE_LAYER_TRAITS,
  BREED_IDS,
  COAT_AUTOSOMAL_ALLELES,
  COAT_AUTOSOMAL_LOCI,
  IRIS_PIGMENT_LEVELS,
  ORANGE_ALLELES,
  PET_GENDERS,
  PRESET_PARENT_SOURCE_TYPES,
  RARE_MUTATION_LAYER_NAMES,
  RARE_MUTATION_TRAITS,
  type AppearanceCompatibilityConfig,
  type AppearanceLayerName,
  type BreedId,
  type PetGender,
  type PresetParentsConfig,
} from '@shinuan/contracts';
import { BUILT_IN_DEFAULT_CONFIG } from '../defaults';
import type { ValidationResult } from '../types';
import {
  ErrorCollector,
  checkVersion,
  describeValue,
  expectArray,
  expectEnum,
  expectObject,
  expectPartialObject,
  expectString,
  finish,
  forEachArrayElement,
  isPlainObject,
  rejectUndefinedRoot,
} from './common';

export const PRESET_PARENTS_FILE = 'genetics/preset-parents.v1.json';

/** preset-parents 專屬 Fail-Closed 錯誤碼（S1-04 設計檔頭第 2 點）。 */
export const PRESET_PARENTS_ERROR_CODES = Object.freeze({
  duplicateId: 'ERR_PRESET_PARENTS_DUPLICATE_ID',
  breedCoverage: 'ERR_PRESET_PARENTS_BREED_COVERAGE',
  invalidGenotype: 'ERR_PRESET_PARENTS_INVALID_GENOTYPE',
  maleCalicoForbidden: 'ERR_PRESET_PARENTS_MALE_CALICO_FORBIDDEN',
  compatConflict: 'ERR_PRESET_PARENTS_COMPAT_CONFLICT',
  rareMutationForbidden: 'ERR_PRESET_PARENTS_RARE_MUTATION_FORBIDDEN',
} as const);

const ROOT_KEYS = ['version', 'parents'] as const;
const REQUIRED_PARENT_KEYS = [
  'parentId',
  'name',
  'breedId',
  'gender',
  'sourceType',
  'appearanceLayers',
  'coatGenotype',
] as const;
const OPTIONAL_PARENT_KEYS = ['sourceMeta', 'portraitAssetId'] as const;
const PARENT_KEYS = [...REQUIRED_PARENT_KEYS, ...OPTIONAL_PARENT_KEYS] as const;
const GENOTYPE_KEYS = ['orange', ...COAT_AUTOSOMAL_LOCI, 'irisPigment'] as const;
const MALE_FORBIDDEN_PATTERNS: readonly string[] = ['calico', 'tortoiseshell'];

function isAlleleArray(
  value: unknown,
  allowed: readonly string[],
  minLength: number,
  maxLength: number,
): value is readonly string[] {
  if (!Array.isArray(value) || value.length < minLength || value.length > maxLength) return false;
  for (let i = 0; i < value.length; i += 1) {
    if (!Object.hasOwn(value, i)) return false;
    const allele: unknown = value[i];
    if (typeof allele !== 'string' || !allowed.includes(allele)) return false;
  }
  return true;
}

/** 驗證 coatGenotype；全部錯誤一律以 `ERR_PRESET_PARENTS_INVALID_GENOTYPE`（公貓雙 X 另以 MALE_CALICO_FORBIDDEN）回報。 */
function checkGenotype(c: ErrorCollector, value: unknown, path: string, gender: PetGender | undefined): void {
  const code = PRESET_PARENTS_ERROR_CODES.invalidGenotype;
  if (value === undefined) return; // MISSING_FIELD 已回報
  if (!isPlainObject(value)) {
    c.add(path, code, `coatGenotype must be an object but got ${describeValue(value)}.`);
    return;
  }
  const allowed = new Set<string>(GENOTYPE_KEYS);
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) c.add(`${path}.${key}`, code, `Unknown coatGenotype locus "${key}".`);
  }
  for (const key of GENOTYPE_KEYS) {
    if (!Object.hasOwn(value, key) || value[key] === undefined) {
      c.add(`${path}.${key}`, code, `coatGenotype locus "${key}" is missing.`);
    }
  }

  const orange = value['orange'];
  if (orange !== undefined) {
    if (!isAlleleArray(orange, ORANGE_ALLELES, 1, 2)) {
      c.add(`${path}.orange`, code, 'orange must contain 1 (male XY) or 2 (female XX) alleles of "O" / "o".');
    } else if (gender === 'male' && orange.length !== 1) {
      c.add(
        `${path}.orange`,
        PRESET_PARENTS_ERROR_CODES.maleCalicoForbidden,
        'Male preset parents must have exactly one X allele (XXY calico/tortoiseshell males are forbidden).',
      );
    } else if (gender === 'female' && orange.length !== 2) {
      c.add(`${path}.orange`, code, 'Female preset parents must have exactly two X alleles.');
    }
  }
  for (const locus of COAT_AUTOSOMAL_LOCI) {
    const pair = value[locus];
    if (pair === undefined) continue;
    if (!isAlleleArray(pair, COAT_AUTOSOMAL_ALLELES[locus], 2, 2)) {
      c.add(`${path}.${locus}`, code, `${locus} must be a pair of ${COAT_AUTOSOMAL_ALLELES[locus].join(' / ')}.`);
    }
  }
  const iris = value['irisPigment'];
  if (iris !== undefined && !(IRIS_PIGMENT_LEVELS as readonly unknown[]).includes(iris)) {
    c.add(`${path}.irisPigment`, code, 'irisPigment must be 0, 1 or 2.');
  }
}

/** 驗證 7 層外觀：合法枚舉、無稀有突變、不觸發相容規則、公貓無三花／玳瑁。 */
function checkAppearance(
  c: ErrorCollector,
  value: unknown,
  path: string,
  gender: PetGender | undefined,
  compatibility: AppearanceCompatibilityConfig,
): void {
  const layers = expectObject(c, value, path, APPEARANCE_LAYER_NAMES);
  if (layers === undefined) return;
  const resolved: Partial<Record<AppearanceLayerName, string>> = {};
  let complete = true;
  for (const layer of APPEARANCE_LAYER_NAMES) {
    if (layers[layer] === undefined) {
      complete = false;
      continue;
    }
    const v = expectEnum(c, layers[layer], `${path}.${layer}`, APPEARANCE_LAYER_TRAITS[layer] as readonly string[]);
    if (v === undefined) complete = false;
    else resolved[layer] = v;
  }
  for (const layer of RARE_MUTATION_LAYER_NAMES) {
    if (resolved[layer] === RARE_MUTATION_TRAITS[layer]) {
      c.add(
        `${path}.${layer}`,
        PRESET_PARENTS_ERROR_CODES.rareMutationForbidden,
        `Preset parents must not carry the rare mutation "${RARE_MUTATION_TRAITS[layer]}".`,
      );
    }
  }
  if (gender === 'male' && resolved.coatPattern !== undefined && MALE_FORBIDDEN_PATTERNS.includes(resolved.coatPattern)) {
    c.add(
      `${path}.coatPattern`,
      PRESET_PARENTS_ERROR_CODES.maleCalicoForbidden,
      `Male preset parents must not be "${resolved.coatPattern}".`,
    );
  }
  if (!complete) return;
  for (const rule of compatibility.rules) {
    const conditions = APPEARANCE_LAYER_NAMES.filter((layer) => rule.when[layer] !== undefined);
    if (conditions.length > 0 && conditions.every((layer) => resolved[layer] === rule.when[layer])) {
      c.add(
        path,
        PRESET_PARENTS_ERROR_CODES.compatConflict,
        `Appearance triggers compatibility rule "${rule.id}" (order ${rule.order}).`,
      );
    }
  }
}

function checkSourceMeta(c: ErrorCollector, value: unknown, path: string): void {
  if (value === undefined || value === null) return;
  if (!isPlainObject(value)) {
    c.add(path, 'INVALID_TYPE', `Expected object or null but got ${describeValue(value)}.`);
    return;
  }
  for (const key of Object.keys(value)) {
    if (typeof value[key] !== 'string') {
      c.add(`${path}.${key}`, 'INVALID_TYPE', `Expected string but got ${describeValue(value[key])}.`);
    }
  }
}

function checkPortraitAssetId(c: ErrorCollector, value: unknown, path: string): void {
  if (value === undefined || value === null) return;
  expectString(c, value, path, { nonEmpty: true });
}

/**
 * 驗證 `PresetParentsConfig`。`compatibility` 為用於「不觸發相容規則 1～3」檢查之已驗證相容設定
 * （預設為內建已驗證設定，`loadGameConfig` 整合時傳入同次載入之驗證結果）。
 */
export function validatePresetParentsConfig(
  input: unknown,
  compatibility: AppearanceCompatibilityConfig = BUILT_IN_DEFAULT_CONFIG.appearanceCompatibility,
  file: string = PRESET_PARENTS_FILE,
): ValidationResult<PresetParentsConfig> {
  const c = new ErrorCollector(file);
  if (rejectUndefinedRoot(c, input)) return finish(c, input);
  const root = expectObject(c, input, '$', ROOT_KEYS);
  if (root === undefined) return finish(c, input);
  checkVersion(c, root['version'], '$.version');

  const parents = expectArray(c, root['parents'], '$.parents');
  if (parents === undefined) return finish(c, input);

  const ids = new Map<string, number>();
  const coverage = new Map<BreedId, Set<PetGender>>();
  forEachArrayElement(c, parents, '$.parents', (entry, index, path) => {
    const parent = expectPartialObject(c, entry, path, PARENT_KEYS);
    if (parent === undefined) return;
    for (const key of REQUIRED_PARENT_KEYS) {
      if (parent[key] === undefined) c.add(`${path}.${key}`, 'MISSING_FIELD', `Required field "${key}" is missing.`);
    }
    const parentId = expectString(c, parent['parentId'], `${path}.parentId`, { nonEmpty: true });
    if (parentId !== undefined) {
      const first = ids.get(parentId);
      if (first !== undefined) {
        c.add(
          `${path}.parentId`,
          PRESET_PARENTS_ERROR_CODES.duplicateId,
          `parentId "${parentId}" duplicates $.parents[${first}].`,
        );
      } else {
        ids.set(parentId, index);
      }
    }
    expectString(c, parent['name'], `${path}.name`, { nonEmpty: true });
    const breedId = expectEnum(c, parent['breedId'], `${path}.breedId`, BREED_IDS);
    const gender = expectEnum(c, parent['gender'], `${path}.gender`, PET_GENDERS);
    expectEnum(c, parent['sourceType'], `${path}.sourceType`, PRESET_PARENT_SOURCE_TYPES);
    checkSourceMeta(c, parent['sourceMeta'], `${path}.sourceMeta`);
    checkPortraitAssetId(c, parent['portraitAssetId'], `${path}.portraitAssetId`);
    checkAppearance(c, parent['appearanceLayers'], `${path}.appearanceLayers`, gender, compatibility);
    checkGenotype(c, parent['coatGenotype'], `${path}.coatGenotype`, gender);
    if (breedId !== undefined && gender !== undefined) {
      const genders = coverage.get(breedId) ?? new Set<PetGender>();
      genders.add(gender);
      coverage.set(breedId, genders);
    }
  });

  for (const breed of BREED_IDS) {
    for (const gender of PET_GENDERS) {
      if (!coverage.get(breed)?.has(gender)) {
        c.add(
          '$.parents',
          PRESET_PARENTS_ERROR_CODES.breedCoverage,
          `Breed "${breed}" must have at least one ${gender} preset parent.`,
        );
      }
    }
  }
  return finish(c, input);
}
