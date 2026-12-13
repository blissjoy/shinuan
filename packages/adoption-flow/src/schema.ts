/**
 * FIXTURE-CORE 載入時 Schema 驗證（SHINUAN-VS-CORE-01 派工包 §3 第 5 點）：
 * 父母 ID、胎數 3～5、每隻小貓外觀欄位、暫代警告、中繼資料；任一項不符即回報明確錯誤。
 * 全部為純函式，不丟例外（回傳錯誤清單）。
 */
import {
  APPEARANCE_LAYER_NAMES,
  APPEARANCE_LAYER_TRAITS,
  BREED_IDS,
  COAT_AUTOSOMAL_ALLELES,
  COAT_LENGTH_PHENOTYPES,
  COLOR_PARAMS_DELTA_RANGE,
  GENETICS_EASTER_EGG_IDS,
  IRIS_PIGMENT_LEVELS,
  ORANGE_ALLELES,
  PET_GENDERS,
} from '../../contracts/src/index';
import { COMPOSITOR_WARNING_CODES, FIXTURE_DATA_SOURCE_TAGS, FIXTURE_SCHEMA_VERSION, type FixtureCore } from './types';

export interface SchemaIssue {
  readonly path: string;
  readonly message: string;
}

export type FixtureParseResult =
  | { readonly ok: true; readonly fixture: FixtureCore }
  | { readonly ok: false; readonly issues: readonly SchemaIssue[] };

const SHA256_PATTERN = /^[0-9a-f]{64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value);
}

function validateProbability(value: unknown, path: string, issues: SchemaIssue[]): void {
  if (!isRecord(value) || typeof value['sameFamily'] !== 'boolean') {
    issues.push({ path, message: 'pairingPreview must be an object with boolean sameFamily.' });
    return;
  }
  const keys = value['sameFamily'] === true ? ['likeBothPct', 'surprisePct'] : ['likeFatherPct', 'likeMotherPct', 'surprisePct'];
  const before = issues.length;
  let sum = 0;
  for (const key of keys) {
    const v = value[key];
    if (!isInt(v) || v < 0 || v > 100) {
      issues.push({ path: `${path}.${key}`, message: 'must be an integer percentage within 0..100.' });
    } else {
      sum += v;
    }
  }
  if (issues.length === before && sum !== 100) {
    issues.push({ path, message: `percentages must sum to 100 (got ${sum}).` });
  }
}

function isStringOrNull(value: unknown): boolean {
  return value === null || typeof value === 'string';
}

function isOneOf(list: readonly unknown[], value: unknown): boolean {
  return list.includes(value);
}

function validateStringArrayOf(value: unknown, allowed: readonly string[] | null, path: string, issues: SchemaIssue[]): void {
  if (!Array.isArray(value)) {
    issues.push({ path, message: 'must be an array.' });
    return;
  }
  value.forEach((item, i) => {
    if (typeof item !== 'string' || (allowed !== null && !allowed.includes(item))) {
      issues.push({ path: `${path}[${i}]`, message: allowed === null ? 'must be a string.' : `must be one of ${allowed.join(', ')}.` });
    }
  });
}

function validateAppearance(value: unknown, path: string, issues: SchemaIssue[]): void {
  if (!isRecord(value)) {
    issues.push({ path, message: 'appearance must be an object.' });
    return;
  }
  for (const field of APPEARANCE_LAYER_NAMES) {
    const allowed = APPEARANCE_LAYER_TRAITS[field] as readonly string[];
    if (!isOneOf(allowed, value[field])) {
      issues.push({ path: `${path}.${field}`, message: `must be one of ${allowed.join(', ')}.` });
    }
  }
  const color = value['colorParams'];
  if (!isRecord(color)) {
    issues.push({ path: `${path}.colorParams`, message: 'colorParams must be an object.' });
    return;
  }
  if (!isNonEmptyString(color['primaryHex'])) issues.push({ path: `${path}.colorParams.primaryHex`, message: 'must be a non-empty string.' });
  if (!isStringOrNull(color['secondaryHex'])) issues.push({ path: `${path}.colorParams.secondaryHex`, message: 'must be a string or null.' });
  for (const key of ['lightnessDelta', 'saturationDelta'] as const) {
    const v = color[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < COLOR_PARAMS_DELTA_RANGE.min || v > COLOR_PARAMS_DELTA_RANGE.max) {
      issues.push({
        path: `${path}.colorParams.${key}`,
        message: `must be a finite number within ${COLOR_PARAMS_DELTA_RANGE.min}..${COLOR_PARAMS_DELTA_RANGE.max}.`,
      });
    }
  }
}

function validateCoatGenotype(value: unknown, path: string, issues: SchemaIssue[]): void {
  if (!isRecord(value)) {
    issues.push({ path, message: 'coatGenotype must be an object.' });
    return;
  }
  const orange = value['orange'];
  if (
    !Array.isArray(orange) ||
    (orange.length !== 1 && orange.length !== 2) ||
    !orange.every((a) => isOneOf(ORANGE_ALLELES, a))
  ) {
    issues.push({ path: `${path}.orange`, message: `must be an array of 1 or 2 alleles from ${ORANGE_ALLELES.join(', ')}.` });
  }
  for (const [locus, alleles] of Object.entries(COAT_AUTOSOMAL_ALLELES)) {
    const pair = value[locus];
    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every((a) => isOneOf(alleles, a))) {
      issues.push({ path: `${path}.${locus}`, message: `must be an allele pair from ${alleles.join(', ')}.` });
    }
  }
  if (!isOneOf(IRIS_PIGMENT_LEVELS, value['irisPigment'])) {
    issues.push({ path: `${path}.irisPigment`, message: `must be one of ${IRIS_PIGMENT_LEVELS.join(', ')}.` });
  }
}

function validateFeatureColor(value: unknown, path: string, issues: SchemaIssue[]): void {
  if (!isRecord(value)) {
    issues.push({ path, message: 'must be an object.' });
    return;
  }
  if (!isNonEmptyString(value['id'])) issues.push({ path: `${path}.id`, message: 'must be a non-empty string.' });
  if (!isNonEmptyString(value['hex'])) issues.push({ path: `${path}.hex`, message: 'must be a non-empty string.' });
  const second = value['secondaryHex'];
  if (second !== undefined && !isStringOrNull(second)) issues.push({ path: `${path}.secondaryHex`, message: 'must be a string or null.' });
}

function validateGenetics(value: unknown, path: string, issues: SchemaIssue[]): void {
  if (!isRecord(value)) {
    issues.push({ path, message: 'genetics must be an object.' });
    return;
  }
  for (const key of ['seed', 'prngAlgorithmVersion', 'geneticsVersion', 'rulesVersion'] as const) {
    if (!isNonEmptyString(value[key])) issues.push({ path: `${path}.${key}`, message: 'must be a non-empty string.' });
  }
  for (const key of ['fatherBreed', 'motherBreed'] as const) {
    if (!isOneOf(BREED_IDS, value[key])) issues.push({ path: `${path}.${key}`, message: `must be one of ${BREED_IDS.join(', ')}.` });
  }
  for (const key of ['fatherPetId', 'motherPetId'] as const) {
    if (!isStringOrNull(value[key])) issues.push({ path: `${path}.${key}`, message: 'must be a string or null.' });
  }
  if (!isOneOf(PET_GENDERS, value['gender'])) issues.push({ path: `${path}.gender`, message: `must be one of ${PET_GENDERS.join(', ')}.` });
  if (!isOneOf(COAT_LENGTH_PHENOTYPES, value['coatLength'])) {
    issues.push({ path: `${path}.coatLength`, message: `must be one of ${COAT_LENGTH_PHENOTYPES.join(', ')}.` });
  }
  validateCoatGenotype(value['coatGenotype'], `${path}.coatGenotype`, issues);
  validateFeatureColor(value['noseColor'], `${path}.noseColor`, issues);
  validateFeatureColor(value['pawPadColor'], `${path}.pawPadColor`, issues);
  const eggs = value['easterEggs'];
  if (eggs !== undefined) validateStringArrayOf(eggs, GENETICS_EASTER_EGG_IDS, `${path}.easterEggs`, issues);
  validateAppearance(value['appearance'], `${path}.appearance`, issues);
}

function validatePersonality(value: unknown, path: string, issues: SchemaIssue[]): void {
  if (!isRecord(value)) {
    issues.push({ path, message: 'basePersonality must be an object.' });
    return;
  }
  for (const key of ['affection', 'laziness', 'tsundere', 'curiosity'] as const) {
    const v = value[key];
    if (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 100) {
      issues.push({ path: `${path}.${key}`, message: 'must be a finite number within 0..100.' });
    }
  }
}

function validateKitten(value: unknown, path: string, expectedIndex: number, issues: SchemaIssue[]): string | null {
  if (!isRecord(value)) {
    issues.push({ path, message: 'kitten must be an object.' });
    return null;
  }
  const kittenId = value['kittenId'];
  if (!isNonEmptyString(kittenId)) issues.push({ path: `${path}.kittenId`, message: 'must be a non-empty string.' });
  if (value['kittenIndex'] !== expectedIndex) {
    issues.push({ path: `${path}.kittenIndex`, message: `must equal ${expectedIndex}.` });
  }
  validateGenetics(value['genetics'], `${path}.genetics`, issues);
  validatePersonality(value['basePersonality'], `${path}.basePersonality`, issues);
  validateStringArrayOf(value['geneticsSummaryTags'], null, `${path}.geneticsSummaryTags`, issues);
  if (typeof value['hasHiddenQuirks'] !== 'boolean') {
    issues.push({ path: `${path}.hasHiddenQuirks`, message: 'must be a boolean.' });
  }
  return isNonEmptyString(kittenId) ? kittenId : null;
}

function validateWarnings(warnings: unknown, path: string, kittenIds: ReadonlyArray<string | null>, issues: SchemaIssue[]): void {
  if (!Array.isArray(warnings)) {
    issues.push({ path, message: 'must be an array.' });
    return;
  }
  if (warnings.length !== kittenIds.length) {
    issues.push({ path, message: 'length must equal kittens length.' });
  }
  warnings.forEach((entry, i) => {
    const p = `${path}[${i}]`;
    if (!isRecord(entry)) {
      issues.push({ path: p, message: 'must be an object.' });
      return;
    }
    if (entry['kittenId'] !== kittenIds[i]) issues.push({ path: `${p}.kittenId`, message: 'must match the kitten at the same index.' });
    const list = entry['warnings'];
    if (!Array.isArray(list)) {
      issues.push({ path: `${p}.warnings`, message: 'must be an array.' });
      return;
    }
    list.forEach((w, j) => {
      const wp = `${p}.warnings[${j}]`;
      if (!isRecord(w)) {
        issues.push({ path: wp, message: 'must be an object.' });
        return;
      }
      if (!(COMPOSITOR_WARNING_CODES as readonly unknown[]).includes(w['code'])) {
        issues.push({ path: `${wp}.code`, message: `must be one of ${COMPOSITOR_WARNING_CODES.join(', ')}.` });
      }
      for (const key of ['field', 'fallback', 'message'] as const) {
        if (!isNonEmptyString(w[key])) issues.push({ path: `${wp}.${key}`, message: 'must be a non-empty string.' });
      }
      if (!('requested' in w)) issues.push({ path: `${wp}.requested`, message: 'is required.' });
    });
  });
}

function validateEntry(value: unknown, path: string, issues: SchemaIssue[]): string | null {
  if (!isRecord(value)) {
    issues.push({ path, message: 'entry must be an object.' });
    return null;
  }
  const seed = value['seed'];
  if (!isNonEmptyString(seed)) issues.push({ path: `${path}.seed`, message: 'must be a non-empty string.' });
  const father = value['fatherParentId'];
  const mother = value['motherParentId'];
  if (!isNonEmptyString(father)) issues.push({ path: `${path}.fatherParentId`, message: 'must be a non-empty string.' });
  if (!isNonEmptyString(mother)) issues.push({ path: `${path}.motherParentId`, message: 'must be a non-empty string.' });
  validateProbability(value['pairingPreview'], `${path}.pairingPreview`, issues);

  const litter = value['litter'];
  if (!isRecord(litter)) {
    issues.push({ path: `${path}.litter`, message: 'litter must be an object.' });
    return isNonEmptyString(seed) ? seed : null;
  }
  if (litter['litterSeed'] !== seed) issues.push({ path: `${path}.litter.litterSeed`, message: 'must equal entry seed.' });
  if (litter['fatherParentId'] !== father) issues.push({ path: `${path}.litter.fatherParentId`, message: 'must equal entry fatherParentId.' });
  if (litter['motherParentId'] !== mother) issues.push({ path: `${path}.litter.motherParentId`, message: 'must equal entry motherParentId.' });
  const kittenIds = validateLitterShape(litter, `${path}.litter`, issues);
  validateWarnings(value['kittenWarnings'], `${path}.kittenWarnings`, kittenIds, issues);
  return isNonEmptyString(seed) ? seed : null;
}

/**
 * 一胎形狀驗證之共用部分（自 `validateEntry` 抽出，不含夾具專屬的 seed／父母比對；#212 PR-2 由 R1 紀錄重用）：
 * `litterSize` 為 3..5 整數、`kittens` 為 3..5 項且長度等於 `litterSize`、逐隻小貓欄位、同胎 `kittenId` 唯一。
 * 錯誤路徑以 `litterPath` 為前綴；回傳逐隻 `kittenId`（無效者為 `null`）。
 */
export function validateLitterShape(
  litter: Record<string, unknown>,
  litterPath: string,
  issues: SchemaIssue[],
): Array<string | null> {
  const kittens = litter['kittens'];
  const size = litter['litterSize'];
  if (!isInt(size) || size < 3 || size > 5) {
    issues.push({ path: `${litterPath}.litterSize`, message: 'litterSize must be an integer within 3..5.' });
  }
  const kittenIds: Array<string | null> = [];
  if (!Array.isArray(kittens) || kittens.length < 3 || kittens.length > 5) {
    issues.push({ path: `${litterPath}.kittens`, message: 'kittens must be an array of 3..5 items.' });
  } else {
    if (kittens.length !== size) {
      issues.push({ path: `${litterPath}.kittens`, message: 'kittens length must equal litterSize.' });
    }
    kittens.forEach((k, i) => kittenIds.push(validateKitten(k, `${litterPath}.kittens[${i}]`, i, issues)));
    const ids = kittenIds.filter((id): id is string => id !== null);
    if (new Set(ids).size !== ids.length) {
      issues.push({ path: `${litterPath}.kittens`, message: 'kittenId must be unique within a litter.' });
    }
  }
  return kittenIds;
}

function validateMetadata(value: unknown, entryCount: number, issues: SchemaIssue[]): void {
  const path = '$.metadata';
  if (!isRecord(value)) {
    issues.push({ path, message: 'metadata must be an object.' });
    return;
  }
  for (const key of ['fixtureId', 'taskId', 'prngAlgorithmVersion', 'toolVersion', 'seedPrefix'] as const) {
    if (!isNonEmptyString(value[key])) issues.push({ path: `${path}.${key}`, message: 'must be a non-empty string.' });
  }
  const hashes = value['configSha256'];
  if (!isRecord(hashes) || Object.keys(hashes).length === 0) {
    issues.push({ path: `${path}.configSha256`, message: 'must be a non-empty object of file name to SHA-256.' });
  } else {
    for (const [name, hash] of Object.entries(hashes)) {
      if (typeof hash !== 'string' || !SHA256_PATTERN.test(hash)) {
        issues.push({ path: `${path}.configSha256.${name}`, message: 'must be a lowercase 64-hex SHA-256.' });
      }
    }
  }
  if (value['seedCount'] !== entryCount) {
    issues.push({ path: `${path}.seedCount`, message: `must equal entries length (${entryCount}).` });
  }
}

/** 驗證未知輸入是否為合法 FIXTURE-CORE；不丟例外。 */
export function parseFixtureCore(input: unknown): FixtureParseResult {
  // Hostile accessor／Proxy trap 拋錯一律 fail-closed 為 Schema 錯誤，永不外拋（SHINUAN-BUG-QA-P1-01 M7-02）
  try {
    return parseFixtureCoreUnsafe(input);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, issues: [{ path: '$', message: `fixture could not be safely read: ${detail}` }] };
  }
}

function parseFixtureCoreUnsafe(input: unknown): FixtureParseResult {
  const issues: SchemaIssue[] = [];
  if (!isRecord(input)) return { ok: false, issues: [{ path: '$', message: 'fixture must be an object.' }] };
  if (input['schemaVersion'] !== FIXTURE_SCHEMA_VERSION) {
    issues.push({ path: '$.schemaVersion', message: `must equal ${FIXTURE_SCHEMA_VERSION}.` });
  }
  if (!(FIXTURE_DATA_SOURCE_TAGS as readonly unknown[]).includes(input['dataSource'])) {
    issues.push({ path: '$.dataSource', message: `must be one of ${FIXTURE_DATA_SOURCE_TAGS.join(', ')}.` });
  }
  const entries = input['entries'];
  if (!Array.isArray(entries)) {
    issues.push({ path: '$.entries', message: 'entries must be an array.' });
    validateMetadata(input['metadata'], 0, issues);
  } else {
    const seen = new Set<string>();
    entries.forEach((entry, i) => {
      const seed = validateEntry(entry, `$.entries[${i}]`, issues);
      if (seed !== null) {
        if (seen.has(seed)) issues.push({ path: `$.entries[${i}].seed`, message: `duplicate seed ${seed}.` });
        seen.add(seed);
      }
    });
    validateMetadata(input['metadata'], entries.length, issues);
  }
  if (issues.length > 0) return { ok: false, issues };
  return { ok: true, fixture: input as unknown as FixtureCore };
}

export function formatSchemaIssues(issues: readonly SchemaIssue[]): string {
  return issues.map((i) => `${i.path}: ${i.message}`).join('\n');
}
