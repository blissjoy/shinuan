/**
 * SHINUAN-S1-04 `preset-parents.v1.json` 通用不變量驗證器與載入整合測試
 * （Master PRD v2.1.31 §8.A.5 第 1 點；S1-04 設計檔頭第 2 點、§6 第 3 點；派工包 AC4）。
 *
 * 全部斷言只針對「通用不變量」：不寫死任何父母名字、隻數或花色名單；
 * 破壞案例一律以「依條件自真實資料挑選第一筆符合者」動態產生，日後自由增刪合法資料不影響測試。
 */
import { cpSync, mkdirSync, mkdtempSync, rmSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BREED_IDS, PET_GENDERS, RARE_MUTATION_TRAITS } from '@shinuan/contracts';
import {
  BUILT_IN_DEFAULT_CONFIG,
  BUILT_IN_DEFAULT_PRESET_PARENTS,
  CONTENT_FILES,
  PRESET_PARENTS_ERROR_CODES,
  PRESET_PARENTS_FILE,
  loadGameConfig,
  loadPresetParentsConfig,
  validatePresetParentsConfig,
} from '../src/index';
import { REPO_CONTENT_DIR, errorCodes, mutable, readContentJson } from './fixtures';

const E = PRESET_PARENTS_ERROR_CODES;
const raw = () => mutable(readContentJson(PRESET_PARENTS_FILE));
const firstIndex = (data: any, pred: (p: any) => boolean): number => {
  const index = (data.parents as any[]).findIndex(pred);
  if (index < 0) throw new Error('fixture precondition: no parent matches predicate');
  return index;
};
const isMale = (p: any) => p.gender === 'male';
const isFemale = (p: any) => p.gender === 'female';

describe('content/genetics/preset-parents.v1.json 通用不變量', () => {
  it('真實檔案通過驗證，且 6 品種皆含公母、parentId 唯一、Phase A 皆為 system', () => {
    const data = readContentJson(PRESET_PARENTS_FILE);
    const result = validatePresetParentsConfig(data);
    expect(result.ok ? [] : result.errors).toEqual([]);
    if (!result.ok) return;
    const parents = result.data.parents;
    expect(new Set(parents.map((p) => p.parentId)).size).toBe(parents.length);
    for (const breed of BREED_IDS) {
      for (const gender of PET_GENDERS) {
        expect(parents.some((p) => p.breedId === breed && p.gender === gender), `${breed}/${gender}`).toBe(true);
      }
    }
    for (const p of parents) {
      expect(p.sourceType).toBe('system');
      if (p.gender === 'male') {
        expect(p.coatGenotype.orange).toHaveLength(1);
        expect(['calico', 'tortoiseshell']).not.toContain(p.appearanceLayers.coatPattern);
      } else {
        expect(p.coatGenotype.orange).toHaveLength(2);
      }
      for (const [layer, rare] of Object.entries(RARE_MUTATION_TRAITS)) {
        expect((p.appearanceLayers as unknown as Record<string, string>)[layer]).not.toBe(rare);
      }
    }
  });

  it('BUILT_IN_DEFAULT_PRESET_PARENTS 本身合法、每一筆都與真實檔案同 parentId 那筆逐值相同，且深凍結', () => {
    const builtIn = validatePresetParentsConfig(BUILT_IN_DEFAULT_PRESET_PARENTS);
    expect(builtIn.ok ? [] : builtIn.errors).toEqual([]);
    const file = readContentJson(PRESET_PARENTS_FILE) as { parents: Array<{ parentId: string }> };
    expect(BUILT_IN_DEFAULT_PRESET_PARENTS.parents.length).toBeGreaterThan(0);
    for (const builtInParent of BUILT_IN_DEFAULT_PRESET_PARENTS.parents) {
      const same = file.parents.find((p) => p.parentId === builtInParent.parentId);
      expect(same, `JSON 缺少備援父母 ${builtInParent.parentId}`).toBeDefined();
      expect(builtInParent, builtInParent.parentId).toStrictEqual(same);
    }
    expect(Object.isFrozen(BUILT_IN_DEFAULT_PRESET_PARENTS)).toBe(true);
    expect(Object.isFrozen(BUILT_IN_DEFAULT_PRESET_PARENTS.parents[0]?.coatGenotype.black)).toBe(true);
  });

  it('資料驅動：新增一筆合法父母或移除非必要父母後仍通過（測試與名單解耦）', () => {
    const added = raw();
    const clone = structuredClone(added.parents[0]);
    clone.parentId = `${clone.parentId}-extra-test`;
    clone.name = '測試新增';
    added.parents.push(clone);
    expect(validatePresetParentsConfig(added).ok).toBe(true);

    // 每個品種／性別只保留第一筆，其餘全部移除
    const trimmed = raw();
    const seen = new Set<string>();
    trimmed.parents = trimmed.parents.filter((p: any) => {
      const key = `${p.breedId}/${p.gender}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    expect(validatePresetParentsConfig(trimmed).ok).toBe(true);
  });
});

describe('validatePresetParentsConfig Fail-Closed 錯誤碼', () => {
  it('parentId 重複 → ERR_PRESET_PARENTS_DUPLICATE_ID', () => {
    const data = raw();
    data.parents[1].parentId = data.parents[0].parentId;
    expect(errorCodes(validatePresetParentsConfig(data))).toEqual([E.duplicateId]);
  });

  it('移除某品種全部公貓 → ERR_PRESET_PARENTS_BREED_COVERAGE', () => {
    const data = raw();
    const breed = data.parents[firstIndex(data, isMale)].breedId;
    data.parents = data.parents.filter((p: any) => !(p.breedId === breed && p.gender === 'male'));
    expect(errorCodes(validatePresetParentsConfig(data))).toEqual([E.breedCoverage]);
  });

  it('空父母池 → 6 品種 × 2 性別全數 BREED_COVERAGE', () => {
    const data = raw();
    data.parents = [];
    expect(errorCodes(validatePresetParentsConfig(data))).toEqual(new Array(BREED_IDS.length * 2).fill(E.breedCoverage));
  });

  it.each([
    ['非法等位基因', (g: any) => (g.black = ['B', 'X'])],
    ['常染色體長度錯誤', (g: any) => (g.dilute = ['D'])],
    ['缺少基因座', (g: any) => delete g.coatLength],
    ['未知基因座', (g: any) => (g.extra = ['A', 'A'])],
    ['irisPigment 越界', (g: any) => (g.irisPigment = 3)],
    ['irisPigment 非整數', (g: any) => (g.irisPigment = 0.5)],
    ['orange 空陣列', (g: any) => (g.orange = [])],
    ['coatGenotype 非物件', (_g: any, p: any) => (p.coatGenotype = 'BB')],
  ])('%s → ERR_PRESET_PARENTS_INVALID_GENOTYPE', (_name, mutate) => {
    const data = raw();
    const p = data.parents[0];
    mutate(p.coatGenotype, p);
    expect(errorCodes(validatePresetParentsConfig(data))).toEqual([E.invalidGenotype]);
  });

  it('母貓 orange 只有 1 個等位基因 → INVALID_GENOTYPE', () => {
    const data = raw();
    data.parents[firstIndex(data, isFemale)].coatGenotype.orange = ['O'];
    expect(errorCodes(validatePresetParentsConfig(data))).toEqual([E.invalidGenotype]);
  });

  it('公貓雙 X（XXY）基因型或三花／玳瑁外觀 → ERR_PRESET_PARENTS_MALE_CALICO_FORBIDDEN', () => {
    const xxy = raw();
    xxy.parents[firstIndex(xxy, isMale)].coatGenotype.orange = ['O', 'o'];
    expect(errorCodes(validatePresetParentsConfig(xxy))).toEqual([E.maleCalicoForbidden]);
    for (const pattern of ['calico', 'tortoiseshell']) {
      const data = raw();
      data.parents[firstIndex(data, isMale)].appearanceLayers.coatPattern = pattern;
      expect(errorCodes(validatePresetParentsConfig(data))).toEqual([E.maleCalicoForbidden]);
    }
  });

  it.each(Object.entries(RARE_MUTATION_TRAITS))('外觀含稀有突變 %s=%s → ERR_PRESET_PARENTS_RARE_MUTATION_FORBIDDEN', (layer, value) => {
    const data = raw();
    const layers = data.parents[0].appearanceLayers;
    layers[layer] = value;
    // 避免 folded_tip 同時觸發相容規則 3（folded_tip + giant_fluffy）
    if (layers.body === 'giant_fluffy') layers.body = 'normal';
    expect(errorCodes(validatePresetParentsConfig(data))).toEqual([E.rareMutationForbidden]);
  });

  it('外觀觸發相容規則（依相容設定逐條動態產生）→ ERR_PRESET_PARENTS_COMPAT_CONFLICT', () => {
    for (const rule of BUILT_IN_DEFAULT_CONFIG.appearanceCompatibility.rules) {
      const data = raw();
      const p = data.parents[0];
      Object.assign(p.appearanceLayers, rule.when);
      const codes = errorCodes(validatePresetParentsConfig(data));
      expect(codes, rule.id).toContain(E.compatConflict);
    }
  });

  it('通用結構：非法 sourceType／breedId／gender、缺 name、未知欄位、空 parentId', () => {
    const cases: [string, (p: any) => void, string][] = [
      ['sourceType', (p) => (p.sourceType = 'breeder'), 'INVALID_ENUM_VALUE'],
      ['breedId', (p) => (p.breedId = 'tiger'), 'INVALID_ENUM_VALUE'],
      ['name', (p) => delete p.name, 'MISSING_FIELD'],
      ['unknown', (p) => (p.price = 100), 'UNKNOWN_FIELD'],
      ['parentId', (p) => (p.parentId = '   '), 'EMPTY_STRING'],
      ['portraitAssetId', (p) => (p.portraitAssetId = ''), 'EMPTY_STRING'],
      ['sourceMeta', (p) => (p.sourceMeta = { channel: 1 }), 'INVALID_TYPE'],
    ];
    for (const [label, mutate, code] of cases) {
      const data = raw();
      mutate(data.parents[0]);
      // 非法 breedId 可能連帶使該品種失去覆蓋（視資料而定），故比對時排除覆蓋率錯誤
      const codes = errorCodes(validatePresetParentsConfig(data)).filter((c) => c !== E.breedCoverage);
      expect(codes, label).toEqual([code]);
    }
  });

  it('選填欄位：sourceMeta（字串值物件或 null）與 portraitAssetId（非空字串或 null）合法', () => {
    const data = raw();
    data.parents[0].sourceMeta = { channel: 'future-ip' };
    data.parents[0].portraitAssetId = 'portrait-001';
    delete data.parents[1].portraitAssetId;
    data.parents[1].sourceMeta = null;
    expect(validatePresetParentsConfig(data).ok).toBe(true);
  });

  it('頂層非物件、undefined、parents 非陣列 → INVALID_TYPE（零例外）', () => {
    for (const bad of [undefined, null, [], 'x', 1]) {
      let result: ReturnType<typeof validatePresetParentsConfig> | undefined;
      expect(() => {
        result = validatePresetParentsConfig(bad);
      }).not.toThrow();
      expect(errorCodes(result!)).toEqual(['INVALID_TYPE']);
    }
    expect(errorCodes(validatePresetParentsConfig({ version: 'v1', parents: {} }))).toEqual(['INVALID_TYPE']);
  });
});

describe('own-data 快照：拒絕原型鏈繼承與 accessor，驗證與回傳共用同一凍結快照', () => {
  it('Object.prototype 汙染不得補足缺漏之必填欄位', () => {
    const data = raw();
    delete data.parents[0].name;
    const original = Object.getOwnPropertyDescriptor(Object.prototype, 'name');
    try {
      Object.defineProperty(Object.prototype, 'name', { value: '汙染', configurable: true, writable: true, enumerable: true });
      expect(errorCodes(validatePresetParentsConfig(data))).toEqual(['MISSING_FIELD']);
    } finally {
      if (original === undefined) delete (Object.prototype as Record<string, unknown>)['name'];
      else Object.defineProperty(Object.prototype, 'name', original);
    }
  });

  it('accessor getter 一律拒絕且不讀取其值', () => {
    const data = raw();
    let reads = 0;
    Object.defineProperty(data.parents[0], 'name', {
      get() {
        reads += 1;
        return '會變的名字';
      },
      enumerable: true,
      configurable: true,
    });
    const codes = errorCodes(validatePresetParentsConfig(data));
    expect(codes).toContain('ACCESSOR_PROPERTY_NOT_ALLOWED');
    expect(reads).toBe(0);
  });

  it('回傳資料深凍結，且與來源物件脫鉤', () => {
    const data = raw();
    const result = validatePresetParentsConfig(data);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    data.parents[0].name = 'mutated-after-validation';
    expect(result.data.parents[0]?.name).not.toBe('mutated-after-validation');
    expect(Object.isFrozen(result.data.parents[0]?.appearanceLayers)).toBe(true);
  });
});

describe('loadGameConfig／loadPresetParentsConfig 整合', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'shinuan-s1-04-presets-'));
    for (const rel of [...Object.values(CONTENT_FILES), PRESET_PARENTS_FILE]) {
      mkdirSync(dirname(join(dir, rel)), { recursive: true });
      cpSync(join(REPO_CONTENT_DIR, rel), join(dir, rel));
    }
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  it('預設（未指定 includePresetParents）行為零變更：不含 presetParents', async () => {
    const result = await loadGameConfig({ contentDir: dir });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect('presetParents' in result.config).toBe(false);
  });

  it('includePresetParents: true → 一併驗證並凍結回傳', async () => {
    const result = await loadGameConfig({ contentDir: REPO_CONTENT_DIR, includePresetParents: true });
    expect(result.ok && result.source).toBe('content');
    if (!result.ok) return;
    expect(result.config.presetParents).toStrictEqual(readContentJson(PRESET_PARENTS_FILE));
    expect(Object.isFrozen(result.config)).toBe(true);
  });

  it('includePresetParents: true 且缺檔／驗證失敗 → 嚴格模式失敗；允許降級時回傳內建預設', async () => {
    unlinkSync(join(dir, PRESET_PARENTS_FILE));
    const missing = await loadGameConfig({ contentDir: dir, includePresetParents: true });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.errors.map((e) => e.code)).toEqual(['FILE_NOT_FOUND']);

    const data = raw();
    data.parents[1].parentId = data.parents[0].parentId;
    writeFileSync(join(dir, PRESET_PARENTS_FILE), JSON.stringify(data));
    const strict = await loadGameConfig({ contentDir: dir, includePresetParents: true });
    expect(strict.ok).toBe(false);
    if (!strict.ok) expect(strict.errors.map((e) => e.code)).toEqual([E.duplicateId]);

    const fallback = await loadGameConfig({ contentDir: dir, includePresetParents: true, allowFallback: true });
    expect(fallback.ok && fallback.source).toBe('fallback');
    if (!fallback.ok || fallback.source !== 'fallback') return;
    expect(fallback.config.presetParents).toStrictEqual(BUILT_IN_DEFAULT_PRESET_PARENTS);
    expect(fallback.fallbackReason.map((e) => e.code)).toEqual([E.duplicateId]);
  });

  it('includePresetParents 非布林 → INVALID_OPTION', async () => {
    const result = await loadGameConfig({ contentDir: dir, includePresetParents: 'yes' as unknown as boolean });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.errors.map((e) => e.code)).toEqual(['INVALID_OPTION']);
  });

  it('loadPresetParentsConfig：成功、缺檔與非法 contentDir', async () => {
    const ok = await loadPresetParentsConfig({ contentDir: dir });
    expect(ok.ok).toBe(true);
    unlinkSync(join(dir, PRESET_PARENTS_FILE));
    expect(errorCodes(await loadPresetParentsConfig({ contentDir: dir }))).toEqual(['FILE_NOT_FOUND']);
    expect(errorCodes(await loadPresetParentsConfig({ contentDir: '' }))).toEqual(['INVALID_CONTENT_DIR']);
  });
});
