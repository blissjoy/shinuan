// SHINUAN-ADOPT-LIVE-01（#212）｜CORE-SIM 執行期資料來源：輸入與邊界、配對數、確定性、純淨度（AC-3、AC-5、AC-6、AC-6b）。
// 本檔不載入母片池：暫代警告以測試替身注入，只驗證「原樣轉述」；與實際合成相同的驗證見 live-vs-fixture／parent-appearance。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PetAppearance, PresetParentCat, ValidatedGameConfig } from '../../contracts/src/index';
import {
  DATA_SOURCE_TAGS,
  FIXTURE_DATA_SOURCE_TAGS,
  buildParentDisplayAppearance,
  createFixtureDataSource,
  createLiveDataSource,
  parseFixtureCore,
  type CollectWarnings,
  type LitterSeedProvider,
  type PlaceholderWarning,
} from '../src/index';
import { resolveGeneticsSummaryTags } from '../../game-core/src/index';
import { REPO_ROOT, loadGeneticsConfig } from '../src/node/generate';

const HEAVY_TIMEOUT = 120_000;

/** 動態讀取 content 的預設父母，不寫死 18 × 24 = 432。 */
const presetParents = (
  JSON.parse(readFileSync(join(REPO_ROOT, 'content', 'genetics', 'preset-parents.v1.json'), 'utf8')) as {
    parents: Array<{ parentId: string; gender: string; breedId: string }>;
  }
).parents;
const maleIds = presetParents.filter((p) => p.gender === 'male').map((p) => p.parentId);
const femaleIds = presetParents.filter((p) => p.gender === 'female').map((p) => p.parentId);

let config: ValidatedGameConfig;

beforeAll(async () => {
  config = await loadGeneticsConfig();
}, HEAVY_TIMEOUT);

/** 測試替身：記錄呼叫並回傳一則可辨識的警告（驗證原樣轉述）。 */
function makeCollector(): { collect: CollectWarnings; calls: PetAppearance[] } {
  const calls: PetAppearance[] = [];
  const collect: CollectWarnings = (appearance) => {
    calls.push(appearance);
    const warning: PlaceholderWarning = {
      code: 'variant_fallback',
      field: 'coatPattern',
      requested: appearance.coatPattern,
      fallback: 'stub',
      message: `stub warning for ${appearance.coatPattern}`,
    };
    return [warning];
  };
  return { collect, calls };
}

function makeSeedProvider(seeds: string[]): LitterSeedProvider & { calls: number } {
  const provider = {
    calls: 0,
    next(): string {
      const seed = seeds[provider.calls] ?? `live-test-${provider.calls}`;
      provider.calls += 1;
      return seed;
    },
  };
  return provider;
}

function makeSource(seeds: string[] = []) {
  const collector = makeCollector();
  const seedProvider = makeSeedProvider(seeds);
  const source = createLiveDataSource({ config, collectWarnings: collector.collect, seedProvider });
  return { source, collector, seedProvider };
}

const FATHER = (): string => maleIds[0] as string;
const MOTHER = (): string => femaleIds[0] as string;

describe('資料來源標示（types.ts）', () => {
  it('DATA_SOURCE_TAGS 含 CORE-SIM；夾具可用標示 FIXTURE_DATA_SOURCE_TAGS 不含 CORE-SIM', () => {
    expect(DATA_SOURCE_TAGS).toContain('CORE-SIM');
    expect(FIXTURE_DATA_SOURCE_TAGS).toEqual(['FIXTURE-CORE', 'FIXTURE-STATIC']);
    expect(FIXTURE_DATA_SOURCE_TAGS as readonly string[]).not.toContain('CORE-SIM');
  });
});

describe('listParentPairs／listParents 數量（AC-3、AC-6b）', () => {
  it('listParentPairs 長度＝公數 × 母數（由 preset-parents.v1.json 動態計算），全部組合各一筆且皆標 CORE-SIM', () => {
    const { source } = makeSource();
    expect(source.dataSource).toBe('CORE-SIM');
    const pairs = source.listParentPairs();
    expect(maleIds.length).toBeGreaterThan(0);
    expect(femaleIds.length).toBeGreaterThan(0);
    expect(pairs.length).toBe(maleIds.length * femaleIds.length);
    const keys = new Set(pairs.map((p) => `${p.fatherParentId}|${p.motherParentId}`));
    expect(keys.size).toBe(pairs.length);
    for (const f of maleIds) for (const m of femaleIds) expect(keys.has(`${f}|${m}`)).toBe(true);
    for (const p of pairs) expect(p.dataSource).toBe('CORE-SIM');
  });

  it('每組配對預覽機率加總為 100（S1-04 §3）', () => {
    const { source } = makeSource();
    for (const pair of source.listParentPairs()) {
      const result = source.getPairingPreview(pair.fatherParentId, pair.motherParentId);
      expect(result.ok).toBe(true);
      if (!result.ok) continue;
      const p = result.value.probability;
      const sum = p.sameFamily ? p.likeBothPct + p.surprisePct : p.likeFatherPct + p.likeMotherPct + p.surprisePct;
      expect(sum, `${pair.fatherParentId} x ${pair.motherParentId}`).toBe(100);
      expect(result.value.dataSource).toBe('CORE-SIM');
    }
  });

  it('listParents 回傳全部預設父母（動態計算），每筆標 CORE-SIM、附 D1-Q1 顯示外觀與 collectWarnings 結果', () => {
    const { source, collector } = makeSource();
    const views = source.listParents();
    expect(views.length).toBe(presetParents.length);
    expect(views.map((v) => v.parent.parentId)).toEqual(presetParents.map((p) => p.parentId));
    for (const view of views) {
      expect(view.dataSource).toBe('CORE-SIM');
      expect(view.displayAppearance).toEqual(buildParentDisplayAppearance(view.parent));
      expect(view.placeholderWarnings).toEqual([
        {
          code: 'variant_fallback',
          field: 'coatPattern',
          requested: view.displayAppearance.coatPattern,
          fallback: 'stub',
          message: `stub warning for ${view.displayAppearance.coatPattern}`,
        },
      ]);
    }
    expect(collector.calls).toHaveLength(presetParents.length);
    // 第二次呼叫沿用同一份結果，不重複收集
    expect(source.listParents()).toBe(views);
    expect(collector.calls).toHaveLength(presetParents.length);
  });

  it('D20：listParents 每筆 summaryTags 等於 game-core resolveGeneticsSummaryTags(coatGenotype)，且已凍結（陣列非 null）', () => {
    const { source } = makeSource();
    const views = source.listParents();
    for (const view of views) {
      expect(view.summaryTags).toEqual(resolveGeneticsSummaryTags(view.parent.coatGenotype));
      expect(Object.isFrozen(view.summaryTags)).toBe(true);
    }
    expect(views.some((v) => v.summaryTags.length > 0)).toBe(true);
  });

  it('D20：夾具資料來源不提供 listParents（UI 降級為文字卡，無標籤）', () => {
    const parsed = parseFixtureCore(JSON.parse(readFileSync(join(REPO_ROOT, 'packages', 'adoption-flow', 'fixtures', 'fixture-core.v1.json'), 'utf8')));
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(createFixtureDataSource(parsed.fixture).listParents).toBeUndefined();
  });
});

describe('getLitter／getPairingPreview 輸入與邊界（AC-6b）', () => {
  it('未指定 litterSeed：呼叫一次 seedProvider.next() 並使用其回傳值', () => {
    const { source, seedProvider } = makeSource(['live-seed-a']);
    const result = source.getLitter(FATHER(), MOTHER());
    expect(seedProvider.calls).toBe(1);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.litterSeed).toBe('live-seed-a');
  });

  it('有指定 litterSeed：不呼叫 seedProvider.next()', () => {
    const { source, seedProvider } = makeSource();
    const result = source.getLitter(FATHER(), MOTHER(), 'explicit-seed');
    expect(seedProvider.calls).toBe(0);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.litterSeed).toBe('explicit-seed');
  });

  it('一胎：dataSource 皆為 CORE-SIM，父母 ID 原樣帶出，每隻小貓附 collectWarnings 對該隻外觀的結果', () => {
    const { source, collector } = makeSource();
    const result = source.getLitter(FATHER(), MOTHER(), 'warn-seed');
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const litter = result.value;
    expect(litter.dataSource).toBe('CORE-SIM');
    expect(litter.fatherParentId).toBe(FATHER());
    expect(litter.motherParentId).toBe(MOTHER());
    expect(litter.kittens.length).toBe(litter.litterSize);
    expect(collector.calls).toHaveLength(litter.kittens.length);
    litter.kittens.forEach((k, i) => {
      expect(k.dataSource).toBe('CORE-SIM');
      expect(collector.calls[i]).toBe(k.kitten.genetics.appearance);
      expect(k.placeholderWarnings[0]?.requested).toBe(k.kitten.genetics.appearance.coatPattern);
    });
  });

  it('未知父親或母親 ID → PARENT_PAIR_NOT_FOUND（getLitter 不呼叫 seedProvider）', () => {
    const { source, seedProvider } = makeSource();
    for (const [f, m] of [
      ['no-such-father', MOTHER()],
      [FATHER(), 'no-such-mother'],
    ] as const) {
      const preview = source.getPairingPreview(f, m);
      expect(preview.ok).toBe(false);
      if (!preview.ok) expect(preview.error.code).toBe('PARENT_PAIR_NOT_FOUND');
      const litter = source.getLitter(f, m);
      expect(litter.ok).toBe(false);
      if (!litter.ok) expect(litter.error.code).toBe('PARENT_PAIR_NOT_FOUND');
    }
    expect(seedProvider.calls).toBe(0);
  });

  it('性別不符（公母對調、同性）→ PARENT_PAIR_NOT_FOUND', () => {
    const { source } = makeSource();
    const cases: Array<[string, string]> = [
      [MOTHER(), FATHER()],
      [FATHER(), maleIds[1] as string],
      [femaleIds[1] as string, MOTHER()],
    ];
    for (const [f, m] of cases) {
      const preview = source.getPairingPreview(f, m);
      expect(preview.ok).toBe(false);
      if (!preview.ok) expect(preview.error.code).toBe('PARENT_PAIR_NOT_FOUND');
      const litter = source.getLitter(f, m, 'gender-seed');
      expect(litter.ok).toBe(false);
      if (!litter.ok) expect(litter.error.code).toBe('PARENT_PAIR_NOT_FOUND');
    }
  });

  it('GeneticsError 轉 DATA_SOURCE_ERROR：seed 為空字串（INVALID_SEED）', () => {
    const { source } = makeSource(['']);
    const viaProvider = source.getLitter(FATHER(), MOTHER());
    expect(viaProvider.ok).toBe(false);
    if (!viaProvider.ok) {
      expect(viaProvider.error.code).toBe('DATA_SOURCE_ERROR');
      expect(viaProvider.error.message).toContain('INVALID_SEED');
    }
    const explicit = source.getLitter(FATHER(), MOTHER(), '');
    expect(explicit.ok).toBe(false);
    if (!explicit.ok) expect(explicit.error.code).toBe('DATA_SOURCE_ERROR');
  });

  it('GeneticsError 轉 DATA_SOURCE_ERROR：父母基因型不合法時配對預覽與一胎皆回 DATA_SOURCE_ERROR', () => {
    const parents = config.presetParents?.parents ?? [];
    const target = parents.find((p) => p.parentId === FATHER()) as PresetParentCat;
    const broken = { ...target, coatGenotype: { ...target.coatGenotype, black: ['X', 'X'] } } as unknown as PresetParentCat;
    const brokenConfig: ValidatedGameConfig = {
      ...config,
      presetParents: { version: 'test', parents: parents.map((p) => (p.parentId === target.parentId ? broken : p)) },
    };
    const source = createLiveDataSource({
      config: brokenConfig,
      collectWarnings: () => [],
      seedProvider: makeSeedProvider([]),
    });
    const preview = source.getPairingPreview(FATHER(), MOTHER());
    expect(preview.ok).toBe(false);
    if (!preview.ok) expect(preview.error.code).toBe('DATA_SOURCE_ERROR');
    const litter = source.getLitter(FATHER(), MOTHER(), 'broken-seed');
    expect(litter.ok).toBe(false);
    if (!litter.ok) expect(litter.error.code).toBe('DATA_SOURCE_ERROR');
  });

  it('只有 GeneticsError 會轉換：collectWarnings 拋出的一般例外原樣拋出', () => {
    const source = createLiveDataSource({
      config,
      collectWarnings: () => {
        throw new Error('collector exploded');
      },
      seedProvider: makeSeedProvider([]),
    });
    expect(() => source.getLitter(FATHER(), MOTHER(), 'any-seed')).toThrow('collector exploded');
    expect(() => source.listParents()).toThrow('collector exploded');
  });

  it('配對預覽依配對快取：同一配對第二次回傳同一物件，不同配對各自計算', () => {
    const { source } = makeSource();
    const a1 = source.getPairingPreview(FATHER(), MOTHER());
    const a2 = source.getPairingPreview(FATHER(), MOTHER());
    expect(a1.ok && a2.ok).toBe(true);
    if (a1.ok && a2.ok) expect(a2.value).toBe(a1.value);
    const b = source.getPairingPreview(FATHER(), femaleIds[1] as string);
    expect(b.ok).toBe(true);
    if (a1.ok && b.ok) {
      expect(b.value).not.toBe(a1.value);
      expect(b.value.motherParentId).toBe(femaleIds[1]);
    }
  });

  it('設定沒有預設父母時：配對與父母清單皆為空，任何配對回 PARENT_PAIR_NOT_FOUND', () => {
    const { presetParents: _omit, ...rest } = config;
    const source = createLiveDataSource({ config: rest, collectWarnings: () => [], seedProvider: makeSeedProvider([]) });
    expect(source.listParentPairs()).toEqual([]);
    expect(source.listParents()).toEqual([]);
    const result = source.getLitter(FATHER(), MOTHER(), 'x');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.code).toBe('PARENT_PAIR_NOT_FOUND');
  });
});

describe('確定性（AC-6）', () => {
  it('同一 seed 兩次呼叫 getLitter 深度相等（含不同資料來源實例）', () => {
    const { source } = makeSource();
    const other = makeSource().source;
    for (const seed of ['det-001', 'det-002', 'det-003']) {
      const a = source.getLitter(FATHER(), MOTHER(), seed);
      const b = source.getLitter(FATHER(), MOTHER(), seed);
      const c = other.getLitter(FATHER(), MOTHER(), seed);
      expect(a.ok && b.ok && c.ok).toBe(true);
      expect(b).toEqual(a);
      expect(c).toEqual(a);
    }
  });

  it('不同 seed 結果可不同（10 個 seed 至少產生 2 種不同的一胎）', () => {
    const { source } = makeSource();
    const serialized = new Set<string>();
    for (let i = 0; i < 10; i += 1) {
      const r = source.getLitter(FATHER(), MOTHER(), `diff-${i}`);
      expect(r.ok).toBe(true);
      if (r.ok) serialized.add(JSON.stringify(r.value.kittens.map((k) => k.kitten)));
    }
    expect(serialized.size).toBeGreaterThan(1);
  });
});

describe('純淨度（AC-5，adoption-flow 部分）', () => {
  const srcDir = fileURLToPath(new URL('../src/', import.meta.url));
  const files = ['ports.ts', 'live-source.ts', 'parent-appearance.ts', 'types.ts', 'index.ts'];
  const stripComments = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
  const forbidden: Array<[string, RegExp]> = [
    ['window', /(?<![\w$])window(?![\w$])/],
    ['document', /(?<![\w$])document(?![\w$])/],
    ['process', /(?<![\w$])process(?![\w$])/],
    ['Date.now', /(?<![\w$])Date\s*\.\s*now(?![\w$])/],
    ['Math.random', /(?<![\w$])Math\s*\.\s*random(?![\w$])/],
    ['node:', /node:/],
    ['fs', /(?<![\w$])fs(?![\w$])/],
    ['path', /(?<![\w$.'"`-])path(?![\w$])/],
  ];

  it('新增／修改之核心檔不含 window、document、fs、path、process、Date.now、Math.random、node:', () => {
    for (const file of files) {
      const text = stripComments(readFileSync(join(srcDir, file), 'utf8'));
      for (const [name, pattern] of forbidden) {
        expect(pattern.test(text), `${file} contains forbidden ${name}`).toBe(false);
      }
    }
  });

  it('live-source／parent-appearance／ports 只 import 同目錄、contracts 與 game-core（不依賴 cat-compositor 或 config-loader）', () => {
    for (const file of ['ports.ts', 'live-source.ts', 'parent-appearance.ts']) {
      const text = readFileSync(join(srcDir, file), 'utf8');
      const specs = [...text.matchAll(/from\s*['"]([^'"]+)['"]/g)].map((m) => m[1] as string);
      expect(specs.length).toBeGreaterThan(0);
      for (const spec of specs) {
        expect(
          spec.startsWith('./') || spec === '../../contracts/src/index' || spec === '../../game-core/src/index',
          `${file} imports ${spec}`,
        ).toBe(true);
      }
    }
  });
});
