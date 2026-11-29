/**
 * S1-04 基因型 -> 表現型確定性映射測試（S1-04 設計 §2.3、§2.5；派工包 §2.1 澄清 #2；PO Q4）。
 */
import { describe, expect, it } from 'vitest';
import {
  COAT_COLOR_KEYS,
  COAT_COLOR_TABLE,
  COLORPOINT_BASE_HEX,
  GeneticsError,
  resolveCoatColorFamily,
  resolveCoatLength,
  resolveCoatPhenotype,
  resolveGeneticsSummaryTags,
  resolveNoseAndPawPadColors,
} from '../src/index';
import { genotype } from './individual-helpers';

type Case = [label: string, overrides: Record<string, unknown>, key: string, pattern: string, family: string];

const CASES: Case[] = [
  ['顯性純白蓋過一切', { dominantWhite: ['W', 'w'], orange: ['O', 'o'], colorpoint: ['cs', 'cs'], whiteSpotting: ['S', 'S'] }, 'white', 'solid', 'white'],
  ['海豹重點', { colorpoint: ['cs', 'cs'] }, 'colorpoint_seal', 'colorpoint', 'colorpoint_seal'],
  ['藍重點', { colorpoint: ['cs', 'cs'], dilute: ['d', 'd'] }, 'colorpoint_blue', 'colorpoint', 'colorpoint_blue'],
  ['巧克力重點', { colorpoint: ['cs', 'cs'], black: ['b', 'b'] }, 'colorpoint_chocolate', 'colorpoint', 'colorpoint_chocolate'],
  ['丁香重點', { colorpoint: ['cs', 'cs'], black: ['b', 'b'], dilute: ['d', 'd'] }, 'colorpoint_lilac', 'colorpoint', 'colorpoint_lilac'],
  ['火焰重點', { colorpoint: ['cs', 'cs'], orange: ['O'] }, 'colorpoint_flame', 'colorpoint', 'colorpoint_flame'],
  ['奶油重點', { colorpoint: ['cs', 'cs'], orange: ['O', 'O'], dilute: ['d', 'd'] }, 'colorpoint_cream', 'colorpoint', 'colorpoint_cream'],
  ['玳瑁重點', { colorpoint: ['cs', 'cs'], orange: ['O', 'o'] }, 'colorpoint_tortie', 'colorpoint', 'colorpoint_tortie'],
  ['藍乳玳瑁重點', { colorpoint: ['cs', 'cs'], orange: ['o', 'O'], dilute: ['d', 'd'] }, 'colorpoint_blue_cream', 'colorpoint', 'colorpoint_tortie'],
  ['雙色重點（S/-）', { colorpoint: ['cs', 'cs'], whiteSpotting: ['S', 's'] }, 'colorpoint_seal', 'bicolor_tuxedo', 'colorpoint_seal'],
  ['三花', { orange: ['O', 'o'], whiteSpotting: ['S', 's'] }, 'calico_black', 'calico', 'calico'],
  ['巧克力三花', { orange: ['O', 'o'], whiteSpotting: ['S', 's'], black: ['b', 'b'] }, 'calico_chocolate', 'calico', 'calico'],
  ['藍乳三花', { orange: ['O', 'o'], whiteSpotting: ['S', 'S'], dilute: ['d', 'd'] }, 'calico_blue_cream', 'calico', 'calico'],
  ['丁香乳三花', { orange: ['O', 'o'], whiteSpotting: ['S', 'S'], dilute: ['d', 'd'], black: ['b', 'b'] }, 'calico_lilac_cream', 'calico', 'calico'],
  ['玳瑁', { orange: ['O', 'o'] }, 'tortoiseshell_black', 'tortoiseshell', 'tortoiseshell'],
  ['巧克力玳瑁', { orange: ['O', 'o'], black: ['b', 'b'] }, 'tortoiseshell_chocolate', 'tortoiseshell', 'tortoiseshell'],
  ['藍乳玳瑁', { orange: ['O', 'o'], dilute: ['d', 'd'] }, 'tortoiseshell_blue_cream', 'tortoiseshell', 'tortoiseshell'],
  ['丁香乳玳瑁', { orange: ['O', 'o'], dilute: ['d', 'd'], black: ['b', 'b'] }, 'tortoiseshell_lilac_cream', 'tortoiseshell', 'tortoiseshell'],
  ['橘虎斑', { orange: ['O'] }, 'ginger', 'tabby_mackerel', 'ginger'],
  ['橘白', { orange: ['O'], whiteSpotting: ['S', 's'] }, 'ginger', 'bicolor_tuxedo', 'ginger'],
  ['暖金漸層', { orange: ['O', 'O'], silverInhibitor: ['I', 'i'] }, 'ginger_golden', 'tabby_mackerel', 'ginger'],
  ['奶油', { orange: ['O'], dilute: ['d', 'd'], silverInhibitor: ['I', 'I'] }, 'cream', 'tabby_mackerel', 'cream'],
  ['銀漸層', { silverInhibitor: ['I', 'i'], agouti: ['A', 'a'] }, 'silver_tabby', 'tabby_mackerel', 'silver_tabby'],
  ['黑煙燻', { silverInhibitor: ['I', 'i'] }, 'smoke_black', 'solid', 'smoke'],
  ['藍煙燻', { silverInhibitor: ['I', 'i'], dilute: ['d', 'd'] }, 'smoke_blue', 'solid', 'smoke'],
  ['巧克力煙燻', { silverInhibitor: ['I', 'i'], black: ['b', 'b'] }, 'smoke_chocolate', 'solid', 'smoke'],
  ['丁香煙燻', { silverInhibitor: ['I', 'i'], black: ['b', 'b'], dilute: ['d', 'd'] }, 'smoke_lilac', 'solid', 'smoke'],
  ['銀系帶白斑依原文仍為 tabby', { silverInhibitor: ['I', 'i'], agouti: ['A', 'A'], whiteSpotting: ['S', 's'] }, 'silver_tabby', 'tabby_mackerel', 'silver_tabby'],
  ['黑棕虎斑', { agouti: ['A', 'a'] }, 'black_tabby', 'tabby_mackerel', 'black'],
  ['藍虎斑', { agouti: ['A', 'a'], dilute: ['d', 'd'] }, 'blue_tabby', 'tabby_mackerel', 'blue'],
  ['巧虎斑', { agouti: ['A', 'a'], black: ['b', 'b'] }, 'chocolate_tabby', 'tabby_mackerel', 'chocolate'],
  ['丁香虎斑', { agouti: ['A', 'a'], black: ['b', 'b'], dilute: ['d', 'd'] }, 'lilac_tabby', 'tabby_mackerel', 'lilac'],
  ['虎斑加白', { agouti: ['A', 'a'], whiteSpotting: ['S', 's'] }, 'black_tabby', 'bicolor_tuxedo', 'black'],
  ['純黑', {}, 'black', 'solid', 'black'],
  ['賓士', { whiteSpotting: ['S', 's'] }, 'black', 'bicolor_tuxedo', 'black'],
  ['經典藍灰', { dilute: ['d', 'd'] }, 'blue', 'solid', 'blue'],
  ['巧克力', { black: ['b', 'b'] }, 'chocolate', 'solid', 'chocolate'],
  ['丁香', { black: ['b', 'b'], dilute: ['d', 'd'] }, 'lilac', 'solid', 'lilac'],
];

describe('resolveCoatPhenotype／resolveCoatColorFamily', () => {
  it.each(CASES)('%s', (_label, overrides, key, pattern, family) => {
    const g = genotype(overrides);
    const phenotype = resolveCoatPhenotype(g);
    expect(phenotype.coatColorKey).toBe(key);
    expect(phenotype.coatPattern).toBe(pattern);
    expect(phenotype.primaryHex).toBe(COAT_COLOR_TABLE[phenotype.coatColorKey].primaryHex);
    expect(phenotype.secondaryHex).toBe(COAT_COLOR_TABLE[phenotype.coatColorKey].secondaryHex);
    expect(resolveCoatColorFamily(g)).toBe(family);
  });

  it('每一個 coatColorKey 至少被一個案例覆蓋，且色碼皆為大寫 #RRGGBB', () => {
    const covered = new Set(CASES.map((c) => c[2]));
    for (const key of COAT_COLOR_KEYS) {
      expect(covered.has(key), key).toBe(true);
      const entry = COAT_COLOR_TABLE[key];
      expect(entry.primaryHex).toMatch(/^#[0-9A-F]{6}$/);
      if (entry.secondaryHex !== null) expect(entry.secondaryHex).toMatch(/^#[0-9A-F]{6}$/);
    }
  });

  it('S1-04 §2.3 原文色碼抽查與重點色底色 #FAF5EE（PO Q4 第 3 項）', () => {
    expect(COLORPOINT_BASE_HEX).toBe('#FAF5EE');
    expect(resolveCoatPhenotype(genotype({ colorpoint: ['cs', 'cs'] }))).toMatchObject({ primaryHex: '#FAF5EE', secondaryHex: '#4A3728' });
    expect(resolveCoatPhenotype(genotype({ orange: ['O', 'o'] }))).toMatchObject({ primaryHex: '#D98245', secondaryHex: '#2E2E2E' });
    expect(resolveCoatPhenotype(genotype({ orange: ['O'] })).primaryHex).toBe('#DF7D38');
    expect(resolveCoatPhenotype(genotype({ dominantWhite: ['W', 'W'] }))).toMatchObject({ primaryHex: '#F8F8F8', secondaryHex: null });
  });
});

describe('resolveNoseAndPawPadColors 上位優先序（W > cs/cs > 純橘 > O/o 或 S/- > 純 o 無白）', () => {
  const np = (o: Record<string, unknown>) => resolveNoseAndPawPadColors(genotype(o));
  const f = (id: string, hex: string, secondaryHex: string | null = null) => ({ id, hex, secondaryHex });

  it('1. 顯性純白：粉鼻粉肉球（即使同時為橘白）', () => {
    expect(np({ dominantWhite: ['W', 'w'], orange: ['O'], whiteSpotting: ['S', 's'] })).toEqual({
      noseColor: f('pink', '#F2A7B5'),
      pawPadColor: f('pink', '#F2A7B5'),
    });
  });

  it('2. 重點色：無白依重點色、帶白斑為粉鼻＋mottled_pink 肉球', () => {
    expect(np({ colorpoint: ['cs', 'cs'] })).toEqual({ noseColor: f('seal_point', '#3F2E23'), pawPadColor: f('seal_point', '#3F2E23') });
    expect(np({ colorpoint: ['cs', 'cs'], dilute: ['d', 'd'] }).noseColor).toEqual(f('blue_point', '#6B7A8F'));
    expect(np({ colorpoint: ['cs', 'cs'], black: ['b', 'b'] }).noseColor).toEqual(f('chocolate_point', '#5C4033'));
    expect(np({ colorpoint: ['cs', 'cs'], black: ['b', 'b'], dilute: ['d', 'd'] }).noseColor).toEqual(f('lilac_point', '#B59AA6'));
    expect(np({ colorpoint: ['cs', 'cs'], orange: ['O'] }).noseColor).toEqual(f('flame_point', '#E89993'));
    expect(np({ colorpoint: ['cs', 'cs'], orange: ['O'], dilute: ['d', 'd'] }).noseColor).toEqual(f('cream_point', '#E89993'));
    expect(np({ colorpoint: ['cs', 'cs'], orange: ['O', 'o'] }).noseColor).toEqual(f('tortie_point', '#E89993'));
    expect(np({ colorpoint: ['cs', 'cs'], whiteSpotting: ['S', 's'] })).toEqual({
      noseColor: f('pink', '#F2A7B5'),
      pawPadColor: f('mottled_pink', '#F2A7B5', '#3F2E23'),
    });
  });

  it('3. 純橘／奶油系（含橘白 O + S/-）：磚紅鼻＋粉肉球，絕不落入深黑 mottled', () => {
    for (const o of [{ orange: ['O'] }, { orange: ['O'], whiteSpotting: ['S', 's'] }, { orange: ['O', 'O'], dilute: ['d', 'd'], whiteSpotting: ['S', 'S'] }]) {
      expect(np(o)).toEqual({ noseColor: f('brick_pink', '#E89993'), pawPadColor: f('pink', '#F2A7B5') });
    }
  });

  it('4. 三花／玳瑁／非橘帶白斑', () => {
    expect(np({ orange: ['O', 'o'], whiteSpotting: ['S', 's'] })).toEqual({
      noseColor: f('mottled_pink', '#E89FA6'),
      pawPadColor: f('mottled', '#E89FA6', '#3B3434'),
    });
    expect(np({ orange: ['O', 'o'] })).toEqual({ noseColor: f('mottled_dark', '#7A5656'), pawPadColor: f('mottled', '#E89FA6', '#3B3434') });
    expect(np({ orange: ['O', 'o'], dilute: ['d', 'd'] }).pawPadColor).toEqual(f('mottled', '#F0B7BF', '#7A7885'));
    expect(np({ whiteSpotting: ['S', 's'] })).toEqual({ noseColor: f('mottled_pink', '#E89FA6'), pawPadColor: f('mottled', '#E89FA6', '#3B3434') });
  });

  it('5. 純 o 無白：黑（純色／虎斑）、藍灰、巧克力、丁香', () => {
    expect(np({})).toEqual({ noseColor: f('charcoal', '#2E2B2B'), pawPadColor: f('charcoal', '#363131') });
    expect(np({ agouti: ['A', 'a'] }).noseColor).toEqual(f('terracotta', '#B5685C'));
    expect(np({ dilute: ['d', 'd'] })).toEqual({ noseColor: f('blue_gray', '#6E7782'), pawPadColor: f('mauve_gray', '#7A7885') });
    expect(np({ black: ['b', 'b'] })).toEqual({ noseColor: f('chocolate', '#5C4338'), pawPadColor: f('cinnamon_brown', '#6B4E42') });
    expect(np({ black: ['b', 'b'], dilute: ['d', 'd'] })).toEqual({
      noseColor: f('lilac_pink', '#B59AA6'),
      pawPadColor: f('lilac_pink', '#B59AA6'),
    });
  });
});

describe('毛長、遺傳標籤與 fail-closed', () => {
  it('l/l -> long；含 L -> short', () => {
    expect(resolveCoatLength(genotype({ coatLength: ['l', 'l'] }))).toBe('long');
    expect(resolveCoatLength(genotype({ coatLength: ['L', 'l'] }))).toBe('short');
  });

  it('遺傳標籤固定順序且含彩蛋標記', () => {
    expect(
      resolveGeneticsSummaryTags(genotype({ orange: ['O', 'o'], whiteSpotting: ['S', 's'], dilute: ['D', 'd'], coatLength: ['L', 'l'] }), [
        'rare_male_calico',
      ]),
    ).toEqual(['calico_tricolor_expression', 'dilute_carrier', 'white_spotting_expression', 'long_coat_carrier', 'rare_male_calico_easter_egg']);
    expect(resolveGeneticsSummaryTags(genotype({ colorpoint: ['cs', 'cs'], dilute: ['d', 'd'] }))).toEqual([
      'inherited_colorpoint',
      'dilute_blue_expression',
    ]);
  });

  it.each([
    ['非物件', null],
    ['orange 三個等位基因', genotype({ orange: ['O', 'o', 'O'] })],
    ['非法等位基因', genotype({ black: ['B', 'X'] })],
    ['irisPigment 越界', genotype({ irisPigment: 3 })],
    ['缺少基因座', { ...genotype(), coatLength: undefined }],
  ])('非法基因型（%s）→ INVALID_PRESET_PARENT', (_label, bad) => {
    expect(() => resolveCoatPhenotype(bad as never)).toThrow(GeneticsError);
    try {
      resolveNoseAndPawPadColors(bad as never);
    } catch (error) {
      expect((error as GeneticsError).code).toBe('INVALID_PRESET_PARENT');
    }
  });
});
