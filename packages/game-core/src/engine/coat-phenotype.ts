/**
 * 基因型 -> 表現型確定性映射（Master PRD v2.1.31 §8.A.5 第 3 點；S1-04 設計 §2.3、§2.5、§3 第 4 點；
 * 派工包 §2.1 澄清 #2；PO 決策 Q4）。
 *
 * 9 個孟德爾基因座（1 個 X 染色體 `O/o` ＋ 8 個常染色體 `B/b`、`D/d`、`A/a`、`C/cs`、`S/s`、`W/w`、`I/i`、`L/l`，
 * 即 8 毛色＋1 毛長）＋ 1 個對稱多基因 `irisPigment`。
 * 本模組全部為純函式，零亂數消耗、100% 確定性。
 */
import {
  COAT_AUTOSOMAL_ALLELES,
  COAT_AUTOSOMAL_LOCI,
  IRIS_PIGMENT_LEVELS,
  ORANGE_ALLELES,
  type CoatGenotype,
  type CoatLengthPhenotype,
  type CoatPatternTrait,
  type GeneticsEasterEggId,
  type PetGender,
  type PigmentedFeatureColor,
} from '@shinuan/contracts';
import { GeneticsError } from '../domain/genetics-types';

// ---------------------------------------------------------------------------
// 基因型輔助判定
// ---------------------------------------------------------------------------

type OrangeStatus = 'orange' | 'tortie' | 'non_orange';

interface GenotypeTraits {
  readonly orange: OrangeStatus;
  readonly dominantWhite: boolean;
  readonly colorpoint: boolean;
  readonly whiteSpotting: boolean;
  readonly dense: boolean;
  readonly blackDominant: boolean;
  readonly agouti: boolean;
  readonly silver: boolean;
}

function has(pair: readonly string[], allele: string): boolean {
  return pair.includes(allele);
}

function traitsOf(g: CoatGenotype): GenotypeTraits {
  const hasO = has(g.orange, 'O');
  const hasLowerO = has(g.orange, 'o');
  return {
    orange: hasO && hasLowerO ? 'tortie' : hasO ? 'orange' : 'non_orange',
    dominantWhite: has(g.dominantWhite, 'W'),
    colorpoint: g.colorpoint[0] === 'cs' && g.colorpoint[1] === 'cs',
    whiteSpotting: has(g.whiteSpotting, 'S'),
    dense: has(g.dilute, 'D'),
    blackDominant: has(g.black, 'B'),
    agouti: has(g.agouti, 'A'),
    silver: has(g.silverInhibitor, 'I'),
  };
}

/** 依 `B/b`、`D/d` 決定之基礎色（黑／藍／巧克力／丁香）。 */
type BaseColor = 'black' | 'blue' | 'chocolate' | 'lilac';

function baseColorOf(t: GenotypeTraits): BaseColor {
  if (t.blackDominant) return t.dense ? 'black' : 'blue';
  return t.dense ? 'chocolate' : 'lilac';
}

// ---------------------------------------------------------------------------
// 基因型合法性檢查（fail-closed）
// ---------------------------------------------------------------------------

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isAllelePair(value: unknown, allowed: readonly string[]): boolean {
  return (
    Array.isArray(value) &&
    value.length === 2 &&
    value.every((allele) => typeof allele === 'string' && allowed.includes(allele))
  );
}

/**
 * 檢查 CoatGenotype 結構與等位基因合法；指定 `gender` 時另檢查 `orange` 長度（公 1／母 2）。
 * 不合法時拋出 `INVALID_PRESET_PARENT`。
 */
export function assertValidCoatGenotype(value: unknown, label: string, gender?: PetGender): asserts value is CoatGenotype {
  const fail = (detail: string): never => {
    throw new GeneticsError('INVALID_PRESET_PARENT', `${label}.coatGenotype ${detail}.`);
  };
  if (!isObject(value)) fail('must be an object');
  const g = value as Record<string, unknown>;
  const orange = g['orange'];
  if (
    !Array.isArray(orange) ||
    orange.length < 1 ||
    orange.length > 2 ||
    !orange.every((a) => typeof a === 'string' && (ORANGE_ALLELES as readonly string[]).includes(a))
  ) {
    fail('orange must contain 1 or 2 alleles of O / o');
  }
  const orangeLength = (orange as readonly unknown[]).length;
  if (gender === 'male' && orangeLength !== 1) fail('orange must have exactly 1 allele for a male parent');
  if (gender === 'female' && orangeLength !== 2) fail('orange must have exactly 2 alleles for a female parent');
  for (const locus of COAT_AUTOSOMAL_LOCI) {
    if (!isAllelePair(g[locus], COAT_AUTOSOMAL_ALLELES[locus])) {
      fail(`${locus} must be a pair of ${COAT_AUTOSOMAL_ALLELES[locus].join(' / ')}`);
    }
  }
  if (!(IRIS_PIGMENT_LEVELS as readonly unknown[]).includes(g['irisPigment'])) fail('irisPigment must be 0, 1 or 2');
}

// ---------------------------------------------------------------------------
// 毛色表現型（S1-04 §2.3）與 coatColorKey 對照表
// ---------------------------------------------------------------------------

/** 確定性毛色鍵（表現型基準色之唯一識別；完整對照表見交付摘要）。 */
export const COAT_COLOR_KEYS = Object.freeze([
  'white',
  'colorpoint_seal',
  'colorpoint_blue',
  'colorpoint_chocolate',
  'colorpoint_lilac',
  'colorpoint_flame',
  'colorpoint_cream',
  'colorpoint_tortie',
  'colorpoint_blue_cream',
  'calico_black',
  'calico_chocolate',
  'calico_blue_cream',
  'calico_lilac_cream',
  'tortoiseshell_black',
  'tortoiseshell_chocolate',
  'tortoiseshell_blue_cream',
  'tortoiseshell_lilac_cream',
  'ginger',
  'ginger_golden',
  'cream',
  'silver_tabby',
  'smoke_black',
  'smoke_blue',
  'smoke_chocolate',
  'smoke_lilac',
  'black_tabby',
  'blue_tabby',
  'chocolate_tabby',
  'lilac_tabby',
  'black',
  'blue',
  'chocolate',
  'lilac',
] as const);
export type CoatColorKey = (typeof COAT_COLOR_KEYS)[number];

/** 配對預覽色系（PO Q4 預設方案：以毛色為準，忽略虎斑／純色與白斑；三花／玳瑁分開）。 */
export type CoatColorFamily =
  | 'white'
  | 'colorpoint_seal'
  | 'colorpoint_blue'
  | 'colorpoint_chocolate'
  | 'colorpoint_lilac'
  | 'colorpoint_flame'
  | 'colorpoint_cream'
  | 'colorpoint_tortie'
  | 'calico'
  | 'tortoiseshell'
  | 'ginger'
  | 'cream'
  | 'silver_tabby'
  | 'smoke'
  | 'black'
  | 'blue'
  | 'chocolate'
  | 'lilac';

interface CoatColorEntry {
  readonly primaryHex: string;
  readonly secondaryHex: string | null;
  readonly family: CoatColorFamily;
}

/** 重點色底色（PO Q4 第 3 項：固定 `#FAF5EE`）。 */
export const COLORPOINT_BASE_HEX = '#FAF5EE';

/** coatColorKey -> 標準基準 HEX 與色系（逐值取自 S1-04 §2.3；未明列色碼依 PO Q4 第 4 項）。 */
export const COAT_COLOR_TABLE: Readonly<Record<CoatColorKey, CoatColorEntry>> = Object.freeze({
  white: { primaryHex: '#F8F8F8', secondaryHex: null, family: 'white' },
  colorpoint_seal: { primaryHex: COLORPOINT_BASE_HEX, secondaryHex: '#4A3728', family: 'colorpoint_seal' },
  colorpoint_blue: { primaryHex: COLORPOINT_BASE_HEX, secondaryHex: '#6B7A8F', family: 'colorpoint_blue' },
  colorpoint_chocolate: { primaryHex: COLORPOINT_BASE_HEX, secondaryHex: '#5C4033', family: 'colorpoint_chocolate' },
  colorpoint_lilac: { primaryHex: COLORPOINT_BASE_HEX, secondaryHex: '#9B8F9E', family: 'colorpoint_lilac' },
  colorpoint_flame: { primaryHex: COLORPOINT_BASE_HEX, secondaryHex: '#D97236', family: 'colorpoint_flame' },
  colorpoint_cream: { primaryHex: COLORPOINT_BASE_HEX, secondaryHex: '#E8C49A', family: 'colorpoint_cream' },
  colorpoint_tortie: { primaryHex: COLORPOINT_BASE_HEX, secondaryHex: '#8F5638', family: 'colorpoint_tortie' },
  colorpoint_blue_cream: { primaryHex: COLORPOINT_BASE_HEX, secondaryHex: '#9A8E9C', family: 'colorpoint_tortie' },
  calico_black: { primaryHex: '#D98245', secondaryHex: '#2E2E2E', family: 'calico' },
  calico_chocolate: { primaryHex: '#D98245', secondaryHex: '#5C4033', family: 'calico' },
  calico_blue_cream: { primaryHex: '#ECD4B3', secondaryHex: '#7A8591', family: 'calico' },
  calico_lilac_cream: { primaryHex: '#ECD4B3', secondaryHex: '#9B8F9E', family: 'calico' },
  tortoiseshell_black: { primaryHex: '#D98245', secondaryHex: '#2E2E2E', family: 'tortoiseshell' },
  tortoiseshell_chocolate: { primaryHex: '#D98245', secondaryHex: '#5C4033', family: 'tortoiseshell' },
  tortoiseshell_blue_cream: { primaryHex: '#ECD4B3', secondaryHex: '#7A8591', family: 'tortoiseshell' },
  tortoiseshell_lilac_cream: { primaryHex: '#ECD4B3', secondaryHex: '#9B8F9E', family: 'tortoiseshell' },
  ginger: { primaryHex: '#DF7D38', secondaryHex: null, family: 'ginger' },
  ginger_golden: { primaryHex: '#D9A760', secondaryHex: null, family: 'ginger' },
  cream: { primaryHex: '#F0D6B4', secondaryHex: null, family: 'cream' },
  silver_tabby: { primaryHex: '#D8DEE3', secondaryHex: null, family: 'silver_tabby' },
  smoke_black: { primaryHex: '#3A3D40', secondaryHex: null, family: 'smoke' },
  smoke_blue: { primaryHex: '#6F7A85', secondaryHex: null, family: 'smoke' },
  smoke_chocolate: { primaryHex: '#3A3D40', secondaryHex: null, family: 'smoke' },
  smoke_lilac: { primaryHex: '#6F7A85', secondaryHex: null, family: 'smoke' },
  black_tabby: { primaryHex: '#7E6B5A', secondaryHex: null, family: 'black' },
  blue_tabby: { primaryHex: '#7B8794', secondaryHex: null, family: 'blue' },
  chocolate_tabby: { primaryHex: '#6D5140', secondaryHex: null, family: 'chocolate' },
  lilac_tabby: { primaryHex: '#9D919F', secondaryHex: null, family: 'lilac' },
  black: { primaryHex: '#2B2B2B', secondaryHex: null, family: 'black' },
  blue: { primaryHex: '#7C8690', secondaryHex: null, family: 'blue' },
  chocolate: { primaryHex: '#523A2C', secondaryHex: null, family: 'chocolate' },
  lilac: { primaryHex: '#958A98', secondaryHex: null, family: 'lilac' },
});

export interface CoatPhenotype {
  readonly coatColorKey: CoatColorKey;
  readonly coatPattern: CoatPatternTrait;
  readonly primaryHex: string;
  readonly secondaryHex: string | null;
}

function coatColorKeyOf(t: GenotypeTraits): CoatColorKey {
  // 1. 顯性純白遮罩
  if (t.dominantWhite) return 'white';
  // 2. 重點色（cs/cs 且無 W）
  if (t.colorpoint) {
    if (t.orange === 'tortie') return t.dense ? 'colorpoint_tortie' : 'colorpoint_blue_cream';
    if (t.orange === 'orange') return t.dense ? 'colorpoint_flame' : 'colorpoint_cream';
    const base = baseColorOf(t);
    return base === 'black' ? 'colorpoint_seal' : `colorpoint_${base}`;
  }
  // 3. 三花／玳瑁（O/o）
  if (t.orange === 'tortie') {
    const prefix = t.whiteSpotting ? 'calico' : 'tortoiseshell';
    const suffix = t.dense ? (t.blackDominant ? 'black' : 'chocolate') : t.blackDominant ? 'blue_cream' : 'lilac_cream';
    return `${prefix}_${suffix}`;
  }
  // 4. 純橘／奶油系（O 且無 o）
  if (t.orange === 'orange') {
    if (!t.dense) return 'cream';
    return t.silver ? 'ginger_golden' : 'ginger';
  }
  // 5. 黑／巧／藍／丁香系（純 o）
  const base = baseColorOf(t);
  if (t.silver) return t.agouti ? 'silver_tabby' : `smoke_${base}`;
  return t.agouti ? `${base}_tabby` : base;
}

function coatPatternOf(t: GenotypeTraits): CoatPatternTrait {
  if (t.dominantWhite) return 'solid';
  if (t.colorpoint) return t.whiteSpotting ? 'bicolor_tuxedo' : 'colorpoint';
  if (t.orange === 'tortie') return t.whiteSpotting ? 'calico' : 'tortoiseshell';
  if (t.orange === 'orange') return t.whiteSpotting ? 'bicolor_tuxedo' : 'tabby_mackerel';
  // 銀色抑制 I/-：依 S1-04 §2.3 第 5 點原文固定 tabby_mackerel（A/-）／solid（a/a）
  if (t.silver) return t.agouti ? 'tabby_mackerel' : 'solid';
  if (t.agouti) return t.whiteSpotting ? 'bicolor_tuxedo' : 'tabby_mackerel';
  return t.whiteSpotting ? 'bicolor_tuxedo' : 'solid';
}

/** 內部未檢查版本（供精確枚舉等已知合法輸入使用）。 */
export function resolveCoatPhenotypeUnchecked(genotype: CoatGenotype): CoatPhenotype {
  const t = traitsOf(genotype);
  const coatColorKey = coatColorKeyOf(t);
  const entry = COAT_COLOR_TABLE[coatColorKey];
  return Object.freeze({
    coatColorKey,
    coatPattern: coatPatternOf(t),
    primaryHex: entry.primaryHex,
    secondaryHex: entry.secondaryHex,
  });
}

/** 內部未檢查版本之色系判定。 */
export function resolveCoatColorFamilyUnchecked(genotype: CoatGenotype): CoatColorFamily {
  return COAT_COLOR_TABLE[coatColorKeyOf(traitsOf(genotype))].family;
}

/**
 * 基因型 -> `coatPattern` ＋ 標準基準 HEX（S1-04 §2.3 上位效應順序：`W` > `cs/cs` > `O/o` > `O` > `o`）。
 * 不含步驟 2 星空稀有突變覆寫與步驟 5 HSL 微調。
 */
export function resolveCoatPhenotype(genotype: CoatGenotype): CoatPhenotype {
  assertValidCoatGenotype(genotype, 'genotype');
  return resolveCoatPhenotypeUnchecked(genotype);
}

/** 基因型 -> 配對預覽色系（PO Q4 第 2 項預設方案）。 */
export function resolveCoatColorFamily(genotype: CoatGenotype): CoatColorFamily {
  assertValidCoatGenotype(genotype, 'genotype');
  return resolveCoatColorFamilyUnchecked(genotype);
}

/** 毛長表現型（FGF5）：`l/l` -> long；含任一 `L` -> short。 */
export function resolveCoatLength(genotype: CoatGenotype): CoatLengthPhenotype {
  assertValidCoatGenotype(genotype, 'genotype');
  return genotype.coatLength[0] === 'l' && genotype.coatLength[1] === 'l' ? 'long' : 'short';
}

// ---------------------------------------------------------------------------
// 鼻頭與肉球（S1-04 §2.5；派工包 §2.1 澄清 #2 上位優先序）
// ---------------------------------------------------------------------------

export interface NoseAndPawPadColors {
  readonly noseColor: PigmentedFeatureColor;
  readonly pawPadColor: PigmentedFeatureColor;
}

function feature(id: string, hex: string, secondaryHex: string | null = null): PigmentedFeatureColor {
  return Object.freeze({ id, hex, secondaryHex });
}

/** 重點色無白之鼻頭／肉球色（S1-04 §2.5；玳瑁重點依 PO Q4 第 4 項沿用火焰重點 `#E89993`）。 */
function colorpointFeatureOf(t: GenotypeTraits): PigmentedFeatureColor {
  if (t.orange === 'tortie') return feature('tortie_point', '#E89993');
  if (t.orange === 'orange') return feature(t.dense ? 'flame_point' : 'cream_point', '#E89993');
  switch (baseColorOf(t)) {
    case 'black':
      return feature('seal_point', '#3F2E23');
    case 'blue':
      return feature('blue_point', '#6B7A8F');
    case 'chocolate':
      return feature('chocolate_point', '#5C4033');
    default:
      return feature('lilac_point', '#B59AA6');
  }
}

function noseAndPawPadOf(t: GenotypeTraits): NoseAndPawPadColors {
  // 1. 顯性純白（W/-）
  if (t.dominantWhite) {
    return Object.freeze({ noseColor: feature('pink', '#F2A7B5'), pawPadColor: feature('pink', '#F2A7B5') });
  }
  // 2. 重點色（cs/cs，無 W）
  if (t.colorpoint) {
    const point = colorpointFeatureOf(t);
    if (t.whiteSpotting) {
      return Object.freeze({
        noseColor: feature('pink', '#F2A7B5'),
        pawPadColor: feature('mottled_pink', '#F2A7B5', point.hex),
      });
    }
    return Object.freeze({ noseColor: point, pawPadColor: point });
  }
  // 3. 純橘／奶油系（O 且無 o，不論 S/- 或 s/s）
  if (t.orange === 'orange') {
    return Object.freeze({ noseColor: feature('brick_pink', '#E89993'), pawPadColor: feature('pink', '#F2A7B5') });
  }
  // 4. 三花／玳瑁／非橘帶白斑（O/o 或 S/-）
  if (t.orange === 'tortie' || t.whiteSpotting) {
    const noseColor = t.whiteSpotting ? feature('mottled_pink', '#E89FA6') : feature('mottled_dark', '#7A5656');
    const pawPadColor = t.dense ? feature('mottled', '#E89FA6', '#3B3434') : feature('mottled', '#F0B7BF', '#7A7885');
    return Object.freeze({ noseColor, pawPadColor });
  }
  // 5. 其餘純 o 無白（s/s）
  switch (baseColorOf(t)) {
    case 'black':
      return Object.freeze({
        noseColor: t.agouti ? feature('terracotta', '#B5685C') : feature('charcoal', '#2E2B2B'),
        pawPadColor: feature('charcoal', '#363131'),
      });
    case 'blue':
      return Object.freeze({ noseColor: feature('blue_gray', '#6E7782'), pawPadColor: feature('mauve_gray', '#7A7885') });
    case 'chocolate':
      return Object.freeze({
        noseColor: feature('chocolate', '#5C4338'),
        pawPadColor: feature('cinnamon_brown', '#6B4E42'),
      });
    default:
      return Object.freeze({ noseColor: feature('lilac_pink', '#B59AA6'), pawPadColor: feature('lilac_pink', '#B59AA6') });
  }
}

/** 鼻頭與肉球顏色：0 次亂數，100% 由 CoatGenotype 推導（優先序 `W` > `cs/cs` > 純橘 > `O/o` 或 `S/-` > 純 o 無白）。 */
export function resolveNoseAndPawPadColors(genotype: CoatGenotype): NoseAndPawPadColors {
  assertValidCoatGenotype(genotype, 'genotype');
  return noseAndPawPadOf(traitsOf(genotype));
}

// ---------------------------------------------------------------------------
// 遺傳小知識純資料標籤（S1-04 §3 第 3 點）
// ---------------------------------------------------------------------------

function isHeterozygous(pair: readonly string[]): boolean {
  return pair.length === 2 && pair[0] !== pair[1];
}

/**
 * 依基因型（與彩蛋）輸出固定順序之純資料標籤，由 UI 層渲染為中文遺傳小知識或「隱性基因線索」。
 */
export function resolveGeneticsSummaryTags(
  genotype: CoatGenotype,
  easterEggs: readonly GeneticsEasterEggId[] = [],
): readonly string[] {
  assertValidCoatGenotype(genotype, 'genotype');
  const t = traitsOf(genotype);
  const tags: string[] = [];
  if (t.dominantWhite) tags.push('dominant_white_expression');
  if (t.colorpoint) tags.push('inherited_colorpoint');
  else if (isHeterozygous(genotype.colorpoint)) tags.push('colorpoint_carrier');
  if (t.orange === 'tortie') tags.push(t.whiteSpotting ? 'calico_tricolor_expression' : 'tortoiseshell_expression');
  if (!t.dense) tags.push(t.orange === 'non_orange' ? 'dilute_blue_expression' : 'dilute_cream_expression');
  else if (isHeterozygous(genotype.dilute)) tags.push('dilute_carrier');
  if (!t.blackDominant) tags.push('chocolate_expression');
  else if (isHeterozygous(genotype.black)) tags.push('chocolate_carrier');
  if (t.silver && t.orange === 'non_orange') tags.push('silver_inhibitor_expression');
  else if (t.silver && t.orange === 'orange' && t.dense) tags.push('golden_shaded_expression');
  if (t.whiteSpotting) tags.push('white_spotting_expression');
  if (genotype.coatLength[0] === 'l' && genotype.coatLength[1] === 'l') tags.push('long_coat_expression');
  else if (isHeterozygous(genotype.coatLength)) tags.push('long_coat_carrier');
  if (easterEggs.includes('rare_male_calico')) tags.push('rare_male_calico_easter_egg');
  if (easterEggs.includes('rare_male_tortoiseshell')) tags.push('rare_male_tortoiseshell_easter_egg');
  return Object.freeze(tags);
}
