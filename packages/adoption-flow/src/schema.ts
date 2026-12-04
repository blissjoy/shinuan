/**
 * FIXTURE-CORE 載入時 Schema 驗證（SHINUAN-VS-CORE-01 派工包 §3 第 5 點）：
 * 父母 ID、胎數 3～5、每隻小貓外觀欄位、暫代警告、中繼資料；任一項不符即回報明確錯誤。
 * 全部為純函式，不丟例外（回傳錯誤清單）。
 */
import { COMPOSITOR_WARNING_CODES, DATA_SOURCE_TAGS, FIXTURE_SCHEMA_VERSION, type FixtureCore } from './types';

export interface SchemaIssue {
  readonly path: string;
  readonly message: string;
}

export type FixtureParseResult =
  | { readonly ok: true; readonly fixture: FixtureCore }
  | { readonly ok: false; readonly issues: readonly SchemaIssue[] };

const APPEARANCE_STRING_FIELDS = Object.freeze(['head', 'ears', 'eyes', 'pupilColor', 'coatPattern', 'tail', 'body'] as const);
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
  const genetics = value['genetics'];
  const appearance = isRecord(genetics) ? genetics['appearance'] : undefined;
  if (!isRecord(appearance)) {
    issues.push({ path: `${path}.genetics.appearance`, message: 'appearance must be an object.' });
  } else {
    for (const field of APPEARANCE_STRING_FIELDS) {
      if (!isNonEmptyString(appearance[field])) {
        issues.push({ path: `${path}.genetics.appearance.${field}`, message: 'must be a non-empty string.' });
      }
    }
    const color = appearance['colorParams'];
    if (!isRecord(color) || !isNonEmptyString(color['primaryHex'])) {
      issues.push({ path: `${path}.genetics.appearance.colorParams`, message: 'colorParams.primaryHex must be a non-empty string.' });
    }
  }
  if (!Array.isArray(value['geneticsSummaryTags'])) {
    issues.push({ path: `${path}.geneticsSummaryTags`, message: 'must be an array.' });
  }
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
  const kittens = litter['kittens'];
  const size = litter['litterSize'];
  if (!isInt(size) || size < 3 || size > 5) {
    issues.push({ path: `${path}.litter.litterSize`, message: 'litterSize must be an integer within 3..5.' });
  }
  const kittenIds: Array<string | null> = [];
  if (!Array.isArray(kittens) || kittens.length < 3 || kittens.length > 5) {
    issues.push({ path: `${path}.litter.kittens`, message: 'kittens must be an array of 3..5 items.' });
  } else {
    if (kittens.length !== size) {
      issues.push({ path: `${path}.litter.kittens`, message: 'kittens length must equal litterSize.' });
    }
    kittens.forEach((k, i) => kittenIds.push(validateKitten(k, `${path}.litter.kittens[${i}]`, i, issues)));
  }
  validateWarnings(value['kittenWarnings'], `${path}.kittenWarnings`, kittenIds, issues);
  return isNonEmptyString(seed) ? seed : null;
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
  const issues: SchemaIssue[] = [];
  if (!isRecord(input)) return { ok: false, issues: [{ path: '$', message: 'fixture must be an object.' }] };
  if (input['schemaVersion'] !== FIXTURE_SCHEMA_VERSION) {
    issues.push({ path: '$.schemaVersion', message: `must equal ${FIXTURE_SCHEMA_VERSION}.` });
  }
  if (!(DATA_SOURCE_TAGS as readonly unknown[]).includes(input['dataSource'])) {
    issues.push({ path: '$.dataSource', message: `must be one of ${DATA_SOURCE_TAGS.join(', ')}.` });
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
