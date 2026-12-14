/**
 * SHINUAN-ADOPT-HUB-01（#232）`calculatePairingTopCoats` 寶寶前 3 代表花色預覽測試（PO 裁定 D2、D9；派工包 AC-1.1）。
 * 純確定性精確枚舉：與 `calculateOffspringColorFamilyWeights` 數值逐筆一致、0 次亂數。
 */
import { describe, expect, it } from 'vitest';
import {
  APPEARANCE_LAYER_NAMES,
  APPEARANCE_LAYER_TRAITS,
  COAT_PATTERN_TRAITS,
  SAFE_DEFAULT_APPEARANCE_LAYERS,
  type AppearanceCompatibilityConfig,
  type PresetParentCat,
} from '@shinuan/contracts';
import {
  applyCompatibilityRules,
  COAT_COLOR_KEYS,
  COAT_COLOR_TABLE,
  GeneticsError,
  PAIRING_PREVIEW_TOTAL_WEIGHT,
  PAIRING_TOP_COATS_DEFAULT_LIMIT,
  calculateOffspringColorFamilyWeights,
  calculatePairingTopCoats,
  resolveCoatPhenotype,
} from '../src/index';
import { V1_CONFIG } from './helpers';
import { genotype, parent } from './individual-helpers';

const FAMILY_DOMAIN = new Set<string>(Object.values(COAT_COLOR_TABLE).map((entry) => entry.family));
const KEY_DOMAIN = new Set<string>(COAT_COLOR_KEYS);

function familyFirstIndex(family: string): number {
  return COAT_COLOR_KEYS.findIndex((key) => COAT_COLOR_TABLE[key].family === family);
}

/** 由 `calculateOffspringColorFamilyWeights` 獨立推得之家族排序（降冪；平手依 `COAT_COLOR_KEYS` 首次出現）。 */
function expectedFamilyRanking(father: PresetParentCat, mother: PresetParentCat): [string, number][] {
  const weights = calculateOffspringColorFamilyWeights(father.coatGenotype, mother.coatGenotype);
  return [...weights.entries()]
    .filter(([, w]) => w > 0)
    .sort(([fa, a], [fb, b]) => b - a || familyFirstIndex(fa) - familyFirstIndex(fb));
}

/** 共用不變量：字串域、排序、與既有家族權重逐筆一致、colorParams 基準色、凍結。 */
function expectInvariants(father: PresetParentCat, mother: PresetParentCat): void {
  const top = calculatePairingTopCoats(father, mother);
  const ranking = expectedFamilyRanking(father, mother);
  expect(top.length).toBe(Math.min(PAIRING_TOP_COATS_DEFAULT_LIMIT, ranking.length));
  expect(top.length).toBeGreaterThanOrEqual(1);
  expect(Object.isFrozen(top)).toBe(true);
  let sum = 0;
  top.forEach((coat, index) => {
    expect(Object.isFrozen(coat)).toBe(true);
    expect(Object.isFrozen(coat.colorParams)).toBe(true);
    expect(FAMILY_DOMAIN.has(coat.family)).toBe(true);
    expect(KEY_DOMAIN.has(coat.coatColorKey)).toBe(true);
    const entry = COAT_COLOR_TABLE[coat.coatColorKey as keyof typeof COAT_COLOR_TABLE];
    expect(entry.family).toBe(coat.family);
    expect(coat.colorParams).toEqual({
      primaryHex: entry.primaryHex,
      secondaryHex: entry.secondaryHex,
      lightnessDelta: 0,
      saturationDelta: 0,
    });
    expect([coat.family, coat.familyWeight]).toEqual(ranking[index]);
    expect(Number.isInteger(coat.familyWeight)).toBe(true);
    expect(coat.familyWeight).toBeGreaterThan(0);
    expect(coat.probability).toBe(coat.familyWeight / PAIRING_PREVIEW_TOTAL_WEIGHT);
    if (index > 0) expect(coat.familyWeight).toBeLessThanOrEqual(top[index - 1]!.familyWeight);
    sum += coat.familyWeight;
  });
  expect(sum).toBeLessThanOrEqual(PAIRING_PREVIEW_TOTAL_WEIGHT);
}

describe('同色系配對', () => {
  it('顯性純白 W/W 爸爸 → 僅回傳 1 色（白，solid，權重＝總分母）', () => {
    const father = parent('male', { dominantWhite: ['W', 'W'] });
    const mother = parent('female', { orange: ['O', 'o'] });
    const top = calculatePairingTopCoats(father, mother);
    expect(top).toHaveLength(1);
    expect(top[0]).toMatchObject({
      family: 'white',
      coatColorKey: 'white',
      coatPattern: 'solid',
      familyWeight: PAIRING_PREVIEW_TOTAL_WEIGHT,
      probability: 1,
    });
    expect(top[0]!.colorParams).toEqual({
      primaryHex: resolveCoatPhenotype(genotype({ dominantWhite: ['W', 'W'] })).primaryHex,
      secondaryHex: null,
      lightnessDelta: 0,
      saturationDelta: 0,
    });
    expectInvariants(father, mother);
  });

  it('非純白同色系（純黑 × 純黑）→ 僅 1 色，與 resolveCoatPhenotype 一致', () => {
    const father = parent('male');
    const mother = parent('female');
    const top = calculatePairingTopCoats(father, mother);
    const phenotype = resolveCoatPhenotype(father.coatGenotype);
    expect(top).toEqual([
      {
        family: 'black',
        coatColorKey: phenotype.coatColorKey,
        coatPattern: phenotype.coatPattern,
        colorParams: { primaryHex: phenotype.primaryHex, secondaryHex: phenotype.secondaryHex, lightnessDelta: 0, saturationDelta: 0 },
        familyWeight: PAIRING_PREVIEW_TOTAL_WEIGHT,
        probability: 1,
        appearance: {
          ...SAFE_DEFAULT_APPEARANCE_LAYERS,
          pupilColor: 'sapphire',
          coatPattern: phenotype.coatPattern,
          colorParams: { primaryHex: phenotype.primaryHex, secondaryHex: phenotype.secondaryHex, lightnessDelta: 0, saturationDelta: 0 },
        },
      },
    ]);
  });

  it('同色系攜稀釋（D/d × D/d）→ 2 色：黑 75%、藍 25%（不補齊至 3 筆）', () => {
    const top = calculatePairingTopCoats(parent('male', { dilute: ['D', 'd'] }), parent('female', { dilute: ['D', 'd'] }));
    expect(top.map((c) => [c.family, c.probability])).toEqual([
      ['black', 0.75],
      ['blue', 0.25],
    ]);
  });
});

describe('異色系配對（奶油 × 玳瑁）', () => {
  const father = parent('male', { orange: ['O'], dilute: ['d', 'd'] }, 'exotic');
  const mother = parent('female', { orange: ['O', 'o'], dilute: ['D', 'd'] }, 'exotic');

  it('長度 <= 3、權重降冪、總和 <= 總分母，且與 calculateOffspringColorFamilyWeights 逐筆一致', () => {
    const top = calculatePairingTopCoats(father, mother);
    expect(top.length).toBeLessThanOrEqual(3);
    const weights = calculateOffspringColorFamilyWeights(father.coatGenotype, mother.coatGenotype);
    for (const coat of top) expect(coat.familyWeight).toBe(weights.get(coat.family as never));
    expectInvariants(father, mother);
  });

  it('limit 參數：1 筆與大於實際種數時只回傳實際非零種數', () => {
    expect(calculatePairingTopCoats(father, mother, 1)).toEqual(calculatePairingTopCoats(father, mother).slice(0, 1));
    const all = calculatePairingTopCoats(father, mother, 99);
    expect(all.length).toBe(expectedFamilyRanking(father, mother).length);
  });
});

describe('雙色／三花／重點色／稀釋／銀色邊界', () => {
  const cases: [string, PresetParentCat, PresetParentCat][] = [
    ['三花（S/s 白斑 × 玳瑁）', parent('male', { whiteSpotting: ['S', 's'] }), parent('female', { orange: ['O', 'o'], whiteSpotting: ['S', 's'] })],
    ['雙色賓士（S/S × s/s 虎斑）', parent('male', { whiteSpotting: ['S', 'S'] }), parent('female', { agouti: ['A', 'a'] })],
    ['重點色（cs/cs × C/cs 稀釋）', parent('male', { colorpoint: ['cs', 'cs'] }), parent('female', { colorpoint: ['C', 'cs'], dilute: ['D', 'd'] })],
    ['重點色玳瑁（cs/cs × cs/cs 玳瑁）', parent('male', { colorpoint: ['cs', 'cs'], orange: ['O'] }), parent('female', { colorpoint: ['cs', 'cs'], orange: ['O', 'o'] })],
    ['稀釋巧克力（b/b d/d × B/b D/d）', parent('male', { black: ['b', 'b'], dilute: ['d', 'd'] }), parent('female', { black: ['B', 'b'], dilute: ['D', 'd'] })],
    ['銀色煙燻／銀虎斑（I/i A/a × i/i）', parent('male', { silverInhibitor: ['I', 'i'], agouti: ['A', 'a'] }), parent('female')],
    ['純白異型合子（W/w × 玳瑁）', parent('male', { dominantWhite: ['W', 'w'] }), parent('female', { orange: ['O', 'o'], whiteSpotting: ['S', 's'] })],
    ['多基因座全異型合子', parent('male', { orange: ['O'], black: ['B', 'b'], dilute: ['D', 'd'], agouti: ['A', 'a'], colorpoint: ['C', 'cs'], whiteSpotting: ['S', 's'], silverInhibitor: ['I', 'i'] }), parent('female', { orange: ['O', 'o'], black: ['B', 'b'], dilute: ['D', 'd'], agouti: ['A', 'a'], colorpoint: ['C', 'cs'], whiteSpotting: ['S', 's'], dominantWhite: ['W', 'w'], silverInhibitor: ['I', 'i'] })],
  ];

  it.each(cases)('%s：不變量成立且多次呼叫深層相等', (_label, father, mother) => {
    expectInvariants(father, mother);
    expect(calculatePairingTopCoats(father, mother)).toEqual(calculatePairingTopCoats(father, mother));
  });

  it('三花情境：三花家族代表為 calico 花紋', () => {
    const [, father, mother] = cases[0]!;
    const calico = calculatePairingTopCoats(father, mother, 99).find((c) => c.family === 'calico');
    expect(calico).toBeDefined();
    expect(calico!.coatPattern).toBe('calico');
  });
});

describe('確定性平手規則（D2）', () => {
  it('家族權重平手（黑 50% vs 藍 50%）→ 依 COAT_COLOR_KEYS 首次出現順序：黑在前', () => {
    const top = calculatePairingTopCoats(parent('male', { dilute: ['D', 'd'] }), parent('female', { dilute: ['d', 'd'] }));
    expect(top.map((c) => c.family)).toEqual(['black', 'blue']);
    expect(top[0]!.familyWeight).toBe(top[1]!.familyWeight);
  });

  it('同家族內代表平手（black_tabby 50% vs black 50%）→ 依 COAT_COLOR_KEYS 順序取 black_tabby', () => {
    const top = calculatePairingTopCoats(parent('male', { agouti: ['A', 'a'] }), parent('female'));
    expect(top).toHaveLength(1);
    expect(COAT_COLOR_KEYS.indexOf('black_tabby')).toBeLessThan(COAT_COLOR_KEYS.indexOf('black'));
    expect(top[0]).toMatchObject({ family: 'black', coatColorKey: 'black_tabby', coatPattern: 'tabby_mackerel' });
  });

  it('同色鍵不同花紋平手（black + bicolor_tuxedo 50% vs black + solid 50%）→ 依 coatPattern 字典序取 bicolor_tuxedo', () => {
    const top = calculatePairingTopCoats(parent('male', { whiteSpotting: ['S', 's'] }), parent('female'));
    expect(top).toHaveLength(1);
    expect(top[0]).toMatchObject({ family: 'black', coatColorKey: 'black', coatPattern: 'bicolor_tuxedo' });
  });
});

describe('代表花色中性預設外觀 appearance（PR-1.5；D14、D15）', () => {
  // 真實 content/genetics/appearance-compatibility.v1.json（經 test/helpers 的 V1_CONFIG 載入，game-core 測試不得直接用 node:fs）
  const config: AppearanceCompatibilityConfig = V1_CONFIG.appearanceCompatibility;

  it('預設中性七層（pupilColor sapphire）搭全部 7 種 coatPattern 對真實規則零觸發', () => {
    expect(COAT_PATTERN_TRAITS).toHaveLength(7);
    for (const coatPattern of COAT_PATTERN_TRAITS) {
      const result = applyCompatibilityRules(
        { ...SAFE_DEFAULT_APPEARANCE_LAYERS, pupilColor: 'sapphire', coatPattern },
        config,
      );
      expect(result.appliedRuleIds).toHaveLength(0);
      expect(result.fallbackTriggered).toBe(false);
    }
  });

  it('未傳入與傳入 compatibilityConfig 皆輸出凍結、七層齊全合法、與 item 一致之 appearance', () => {
    const father = parent('male', { agouti: ['A', 'a'], whiteSpotting: ['S', 's'], colorpoint: ['cs', 'cs'] });
    const mother = parent('female', { dilute: ['D', 'd'] });
    for (const cfg of [undefined, config]) {
      const top = calculatePairingTopCoats(father, mother, 50, cfg);
      expect(top.length).toBeGreaterThan(0);
      for (const item of top) {
        const a = item.appearance;
        expect(Object.isFrozen(a)).toBe(true);
        expect(Object.isFrozen(a.colorParams)).toBe(true);
        for (const layer of APPEARANCE_LAYER_NAMES) {
          expect((APPEARANCE_LAYER_TRAITS[layer] as readonly string[]).includes(a[layer])).toBe(true);
        }
        expect(a.coatPattern).toBe(item.coatPattern);
        expect(a.pupilColor).toBe('sapphire');
        expect(a.colorParams).toEqual(item.colorParams);
      }
    }
  });

  it('有傳入 compatibilityConfig 時實際走 applyCompatibilityRules（自訂規則校正生效）', () => {
    const custom: AppearanceCompatibilityConfig = {
      ...config,
      rules: [{ id: 'test_force_body', order: 1, when: { body: SAFE_DEFAULT_APPEARANCE_LAYERS.body }, set: { body: 'chubby' } }],
    };
    const top = calculatePairingTopCoats(parent('male'), parent('female'), 3, custom);
    expect(top[0]!.appearance.body).toBe('chubby');
    expect(calculatePairingTopCoats(parent('male'), parent('female'))[0]!.appearance.body).toBe(
      SAFE_DEFAULT_APPEARANCE_LAYERS.body,
    );
  });

  it('回歸（AC-1.5.1）：自訂規則改寫 coatPattern 時，appearance.coatPattern 仍與 item.coatPattern 一致', () => {
    const custom: AppearanceCompatibilityConfig = {
      ...config,
      rules: [
        {
          id: 'test_rewrite_pattern',
          order: 1,
          when: { body: SAFE_DEFAULT_APPEARANCE_LAYERS.body },
          set: { coatPattern: 'colorpoint', body: 'chubby' },
        },
      ],
    };
    const father = parent('male', { agouti: ['A', 'a'], whiteSpotting: ['S', 's'] });
    const mother = parent('female', { dilute: ['D', 'd'] });
    const top = calculatePairingTopCoats(father, mother, 50, custom);
    expect(top.length).toBeGreaterThan(0);
    for (const item of top) {
      expect(item.appearance.coatPattern).toBe(item.coatPattern);
      // 其餘層仍採規則結果（證明規則確實被套用）
      expect(item.appearance.body).toBe('chubby');
    }
  });

  it('真實 V1_CONFIG 下，可達花色之 appearance 七層合法且 coatPattern 與 item 一致（記錄實際涵蓋之花紋）', () => {
    const combos: [PresetParentCat, PresetParentCat][] = [
      [parent('male'), parent('female')],
      [parent('male', { agouti: ['A', 'a'] }), parent('female')],
      [parent('male', { whiteSpotting: ['S', 's'] }), parent('female')],
      [parent('male', { colorpoint: ['cs', 'cs'] }), parent('female', { colorpoint: ['C', 'cs'], dilute: ['D', 'd'] })],
      [parent('male', { whiteSpotting: ['S', 's'] }), parent('female', { orange: ['O', 'o'], whiteSpotting: ['S', 's'] })],
      [parent('male', { colorpoint: ['cs', 'cs'], orange: ['O'] }), parent('female', { colorpoint: ['cs', 'cs'], orange: ['O', 'o'] })],
      [parent('male', { silverInhibitor: ['I', 'i'], agouti: ['A', 'a'] }), parent('female')],
      [parent('male', { dominantWhite: ['W', 'w'] }), parent('female', { orange: ['O', 'o'], whiteSpotting: ['S', 's'] })],
      [parent('male', { orange: ['O'], black: ['B', 'b'], dilute: ['D', 'd'], agouti: ['A', 'a'], colorpoint: ['C', 'cs'], whiteSpotting: ['S', 's'], silverInhibitor: ['I', 'i'] }), parent('female', { orange: ['O', 'o'], black: ['B', 'b'], dilute: ['D', 'd'], agouti: ['A', 'a'], colorpoint: ['C', 'cs'], whiteSpotting: ['S', 's'], dominantWhite: ['W', 'w'], silverInhibitor: ['I', 'i'] })],
    ];
    const covered = new Set<string>();
    for (const [father, mother] of combos) {
      for (const item of calculatePairingTopCoats(father, mother, 99, config)) {
        covered.add(item.coatPattern);
        const a = item.appearance;
        expect(Object.isFrozen(a)).toBe(true);
        for (const layer of APPEARANCE_LAYER_NAMES) {
          expect((APPEARANCE_LAYER_TRAITS[layer] as readonly string[]).includes(a[layer])).toBe(true);
        }
        expect(a.coatPattern).toBe(item.coatPattern);
        expect(a.pupilColor).toBe('sapphire');
        expect(a.colorParams).toEqual(item.colorParams);
      }
    }
    // 實際涵蓋 6 種；starry_rare 為稀有花紋，不由父母毛色基因組合產出（非代表花色可達）。
    expect([...covered].sort()).toEqual(
      ['bicolor_tuxedo', 'calico', 'colorpoint', 'solid', 'tabby_mackerel', 'tortoiseshell'],
    );
  });

  it('中性外觀不隨父母臉型體型改變；跨呼叫深層相等且確定', () => {
    const a = calculatePairingTopCoats(parent('male'), parent('female'));
    const b = calculatePairingTopCoats(parent('male'), parent('female'), 3, config);
    const c = calculatePairingTopCoats(parent('male'), parent('female'));
    expect(c).toEqual(a);
    expect(b.map((x) => x.appearance)).toEqual(a.map((x) => x.appearance));
    for (const item of a) {
      expect(item.appearance.head).toBe(SAFE_DEFAULT_APPEARANCE_LAYERS.head);
      expect(item.appearance.body).toBe(SAFE_DEFAULT_APPEARANCE_LAYERS.body);
    }
  });
});

describe('輸入驗證（與 calculatePairingPreviewProbability 一致）', () => {
  it('爸爸性別非 male 或媽媽性別非 female → GeneticsError', () => {
    expect(() => calculatePairingTopCoats(parent('female'), parent('female'))).toThrow(GeneticsError);
    expect(() => calculatePairingTopCoats(parent('male'), parent('male'))).toThrow(GeneticsError);
  });

  it('limit 非正整數 → RangeError', () => {
    for (const bad of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => calculatePairingTopCoats(parent('male'), parent('female'), bad)).toThrow(RangeError);
    }
  });
});
