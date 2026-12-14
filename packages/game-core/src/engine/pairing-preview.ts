/**
 * 選父母精簡毛色機率預覽 `calculatePairingPreviewProbability`（S1-04 設計 §3 第 4 點 `P1-03` 數學鎖定；
 * 派工包 §2.1 澄清 #3；PO 決策 Q4 第 2 項色系粒度）。
 *
 * 0 次亂數之精確枚舉：僅涵蓋決定毛色之 8 個毛色孟德爾基因座（性聯 `O/o` ＋ 7 個常染色體毛色基因座
 * `B/b`、`D/d`、`A/a`、`C/cs`、`S/s`、`W/w`、`I/i`）；`L/l` 不影響毛色，稀有 `starry_rare` 與 7 層骨架不納入。
 *
 * 為保證跨執行環境位元一致，機率以整數權重精確計算：
 * 性聯分支權重以 1/200 為單位（母寶 50、XXY 2、正常公寶 49 或 50），每個常染色體基因座以 1/4 為單位，
 * 總分母 `T = 200 × 4^7 = 3,276,800`；百分比之 floor 與餘數皆以整數運算求得（零浮點捨入誤差）。
 */
import {
  SAFE_DEFAULT_APPEARANCE_LAYERS,
  type AppearanceCompatibilityConfig,
  type PetAppearance,
} from '@shinuan/contracts';
import type {
  AllelePair,
  CoatGenotype,
  CoatPatternTrait,
  OrangeAllele,
  PairingPreviewProbability,
  PairingTopCoatPreview,
  PresetParentCat,
} from '@shinuan/contracts';
import {
  COAT_COLOR_KEYS,
  COAT_COLOR_TABLE,
  resolveCoatColorFamilyUnchecked,
  resolveCoatPhenotypeUnchecked,
  type CoatColorFamily,
  type CoatColorKey,
} from './coat-phenotype';
import { applyCompatibilityRules } from './appearance-compatibility';
import { assertPresetParent } from './preset-parent-guard';

/** 7 個常染色體毛色基因座（不含毛長 `coatLength`）。 */
const COLOR_AUTOSOMAL_LOCI = Object.freeze([
  'black',
  'dilute',
  'agouti',
  'colorpoint',
  'whiteSpotting',
  'dominantWhite',
  'silverInhibitor',
] as const);
type ColorAutosomalLocus = (typeof COLOR_AUTOSOMAL_LOCI)[number];

/** 性聯分支權重單位：1/200。 */
const ORANGE_WEIGHT_DENOMINATOR = 200;
/** 單一常染色體基因座權重單位：1/4。 */
const LOCUS_WEIGHT_DENOMINATOR = 4;
/** 精確總分母 `200 × 4^7`。 */
export const PAIRING_PREVIEW_TOTAL_WEIGHT = ORANGE_WEIGHT_DENOMINATOR * LOCUS_WEIGHT_DENOMINATOR ** COLOR_AUTOSOMAL_LOCI.length;

interface WeightedState<T> {
  readonly value: T;
  readonly weight: number;
}

function addState<T>(states: WeightedState<T>[], key: (v: T) => string, value: T, weight: number): void {
  const k = key(value);
  const index = states.findIndex((s) => key(s.value) === k);
  if (index >= 0) {
    states[index] = { value: states[index]!.value, weight: states[index]!.weight + weight };
  } else {
    states.push({ value, weight });
  }
}

function sortedKey(pair: readonly string[]): string {
  return [...pair].sort().join('/');
}

/** 性聯 `O/o` 精確分支（跨性別合併等價 orange 基因型；權重單位 1/200）。 */
function orangeBranches(father: CoatGenotype, mother: CoatGenotype): readonly WeightedState<readonly OrangeAllele[]>[] {
  const states: WeightedState<readonly OrangeAllele[]>[] = [];
  const dadX = father.orange[0]!;
  const momX = [mother.orange[0]!, mother.orange[1]!] as const;
  // 母寶（p = 0.50）：[dadX, momX_i] 各 0.25
  for (const m of momX) addState(states, sortedKey, [dadX, m], 50);
  // 公寶（p = 0.50）：E1 雙色條件時 2% XXY（0.01）＋ 98% 正常 XY（各 0.245）；否則 100% 正常 XY（各 0.25）
  const eligible = momX[0] !== momX[1] || new Set<OrangeAllele>([dadX, ...momX]).size === 2;
  if (eligible) {
    addState(states, sortedKey, ['O', 'o'], 2);
    for (const m of momX) addState(states, sortedKey, [m], 49);
  } else {
    for (const m of momX) addState(states, sortedKey, [m], 50);
  }
  return states;
}

/** 單一常染色體基因座 2×2 配子配對（合併無序等價基因型；權重單位 1/4）。 */
function locusStates<T extends string>(dad: AllelePair<T>, mom: AllelePair<T>): readonly WeightedState<AllelePair<T>>[] {
  const states: WeightedState<AllelePair<T>>[] = [];
  for (const a of dad) for (const b of mom) addState(states, sortedKey, [a, b] as AllelePair<T>, 1);
  return states;
}

/**
 * 精確計算子代各色系之整數權重分布（總和恆等於 `PAIRING_PREVIEW_TOTAL_WEIGHT`）。
 * 供 `calculatePairingPreviewProbability` 與測試驗算使用；輸入須為已驗證之父母基因型。
 */
export function calculateOffspringColorFamilyWeights(
  father: CoatGenotype,
  mother: CoatGenotype,
): ReadonlyMap<CoatColorFamily, number> {
  const orange = orangeBranches(father, mother);
  const loci = COLOR_AUTOSOMAL_LOCI.map((locus) => ({
    locus,
    states: locusStates(father[locus] as AllelePair<string>, mother[locus] as AllelePair<string>),
  }));
  const result = new Map<CoatColorFamily, number>();
  const current: Partial<Record<ColorAutosomalLocus, AllelePair<string>>> = {};

  const walk = (depth: number, weight: number, orangePair: readonly OrangeAllele[]): void => {
    if (depth === loci.length) {
      const genotype = {
        ...mother,
        ...current,
        orange: orangePair,
      } as unknown as CoatGenotype;
      const family = resolveCoatColorFamilyUnchecked(genotype);
      result.set(family, (result.get(family) ?? 0) + weight);
      return;
    }
    const { locus, states } = loci[depth]!;
    for (const state of states) {
      current[locus] = state.value;
      walk(depth + 1, weight * state.weight, orangePair);
    }
  };
  for (const branch of orange) walk(0, branch.weight, branch.value);
  return result;
}

/**
 * 最大餘數法整數百分比：先取 floor，再依餘數由大到小補足差額；
 * 平手依輸入陣列順序（即固定 tie-break 優先序）決定。所有運算皆為整數。
 */
export function largestRemainderPercents(weights: readonly number[], total: number): number[] {
  const floors = weights.map((w) => Math.floor((w * 100) / total));
  const remainders = weights.map((w) => (w * 100) % total);
  let deficit = 100 - floors.reduce((sum, v) => sum + v, 0);
  const order = weights.map((_, i) => i).sort((a, b) => remainders[b]! - remainders[a]! || a - b);
  for (const index of order) {
    if (deficit <= 0) break;
    floors[index]! += 1;
    deficit -= 1;
  }
  return floors;
}

/**
 * 選父母精簡機率預覽（純確定性、0 次亂數）：
 * - 雙親同色系：`{ sameFamily: true, likeBothPct, surprisePct }`；
 * - 雙親異色系：`{ sameFamily: false, likeFatherPct, likeMotherPct, surprisePct }`。
 * 整數百分比採最大餘數法，固定平手優先序 `likeFatherPct > likeMotherPct > surprisePct`（同色系 `likeBothPct > surprisePct`）。
 */
export function calculatePairingPreviewProbability(
  father: PresetParentCat,
  mother: PresetParentCat,
): PairingPreviewProbability {
  assertPresetParent(father, 'father', 'male');
  assertPresetParent(mother, 'mother', 'female');
  const dadFamily = resolveCoatColorFamilyUnchecked(father.coatGenotype);
  const momFamily = resolveCoatColorFamilyUnchecked(mother.coatGenotype);
  const weights = calculateOffspringColorFamilyWeights(father.coatGenotype, mother.coatGenotype);
  const total = PAIRING_PREVIEW_TOTAL_WEIGHT;

  if (dadFamily === momFamily) {
    const both = weights.get(dadFamily) ?? 0;
    const [likeBothPct, surprisePct] = largestRemainderPercents([both, total - both], total) as [number, number];
    return Object.freeze({ sameFamily: true, likeBothPct, surprisePct });
  }
  const fatherWeight = weights.get(dadFamily) ?? 0;
  const motherWeight = weights.get(momFamily) ?? 0;
  const [likeFatherPct, likeMotherPct, surprisePct] = largestRemainderPercents(
    [fatherWeight, motherWeight, total - fatherWeight - motherWeight],
    total,
  ) as [number, number, number];
  return Object.freeze({ sameFamily: false, likeFatherPct, likeMotherPct, surprisePct });
}

// ---------------------------------------------------------------------------
// 寶寶最高機率前 N 種代表花色（SHINUAN-ADOPT-HUB-01 #232；PO 裁定 D2、D9）
// ---------------------------------------------------------------------------

/** `calculatePairingTopCoats` 預設回傳筆數（中控台前 3 格實線框）。 */
export const PAIRING_TOP_COATS_DEFAULT_LIMIT = 3;

interface FamilyAccumulator {
  weight: number;
  /** 鍵為 `${coatColorKey}|${coatPattern}`。 */
  readonly representatives: Map<string, { readonly coatColorKey: CoatColorKey; readonly coatPattern: CoatPatternTrait; weight: number }>;
}

/**
 * 與 `calculateOffspringColorFamilyWeights` 相同之 8 毛色基因座精確整數枚舉（同一組 `orangeBranches`／`locusStates`
 * 分支與權重），逐葉節點回呼子代基因型與整數權重。既有函式不改動，本函式只供代表花色聚合使用。
 */
function forEachOffspringColorGenotype(
  father: CoatGenotype,
  mother: CoatGenotype,
  visit: (genotype: CoatGenotype, weight: number) => void,
): void {
  const orange = orangeBranches(father, mother);
  const loci = COLOR_AUTOSOMAL_LOCI.map((locus) => ({
    locus,
    states: locusStates(father[locus] as AllelePair<string>, mother[locus] as AllelePair<string>),
  }));
  const current: Partial<Record<ColorAutosomalLocus, AllelePair<string>>> = {};
  const walk = (depth: number, weight: number, orangePair: readonly OrangeAllele[]): void => {
    if (depth === loci.length) {
      visit({ ...mother, ...current, orange: orangePair } as unknown as CoatGenotype, weight);
      return;
    }
    const { locus, states } = loci[depth]!;
    for (const state of states) {
      current[locus] = state.value;
      walk(depth + 1, weight * state.weight, orangePair);
    }
  };
  for (const branch of orange) walk(0, branch.weight, branch.value);
}

function coatKeyIndex(key: CoatColorKey): number {
  return COAT_COLOR_KEYS.indexOf(key);
}

/** 家族於 `COAT_COLOR_KEYS` 中首次出現之索引（家族權重平手之固定優先序，D2）。 */
function familyFirstIndex(family: CoatColorFamily): number {
  return COAT_COLOR_KEYS.findIndex((key) => COAT_COLOR_TABLE[key].family === family);
}

/**
 * 寶寶最高機率前 `limit` 種代表花色（純確定性、0 次亂數；D2、D9）：
 * 1. 於 8 毛色基因座精確枚舉（分母 `PAIRING_PREVIEW_TOTAL_WEIGHT`）中按 `CoatColorFamily` 聚合整數權重；
 * 2. 每個家族取權重最高之 `(coatColorKey, coatPattern)` 為渲染代表，平手依 `COAT_COLOR_KEYS` 順序 → `coatPattern` 字典序；
 * 3. 只納入權重 > 0 之家族，依家族權重降冪排序，平手依家族於 `COAT_COLOR_KEYS` 首次出現順序；
 * 4. 取前 `limit` 筆（實際非零家族不足時只回傳實際筆數，不補齊），`colorParams` 之兩個 delta 固定為 0。
 * 父母輸入驗證與 `calculatePairingPreviewProbability` 相同；`limit` 須為 `>= 1` 之安全整數，否則丟出 `RangeError`。
 */
export function calculatePairingTopCoats(
  father: PresetParentCat,
  mother: PresetParentCat,
  limit: number = PAIRING_TOP_COATS_DEFAULT_LIMIT,
  compatibilityConfig?: AppearanceCompatibilityConfig,
): readonly PairingTopCoatPreview[] {
  assertPresetParent(father, 'father', 'male');
  assertPresetParent(mother, 'mother', 'female');
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new RangeError(`limit must be a positive safe integer (received ${String(limit)}).`);
  }

  const families = new Map<CoatColorFamily, FamilyAccumulator>();
  forEachOffspringColorGenotype(father.coatGenotype, mother.coatGenotype, (genotype, weight) => {
    const phenotype = resolveCoatPhenotypeUnchecked(genotype);
    const family = COAT_COLOR_TABLE[phenotype.coatColorKey].family;
    let acc = families.get(family);
    if (acc === undefined) {
      acc = { weight: 0, representatives: new Map() };
      families.set(family, acc);
    }
    acc.weight += weight;
    const repKey = `${phenotype.coatColorKey}|${phenotype.coatPattern}`;
    const rep = acc.representatives.get(repKey);
    if (rep === undefined) {
      acc.representatives.set(repKey, { coatColorKey: phenotype.coatColorKey, coatPattern: phenotype.coatPattern, weight });
    } else {
      rep.weight += weight;
    }
  });

  const total = PAIRING_PREVIEW_TOTAL_WEIGHT;
  const ranked = [...families.entries()]
    .filter(([, acc]) => acc.weight > 0)
    .sort(([famA, a], [famB, b]) => b.weight - a.weight || familyFirstIndex(famA) - familyFirstIndex(famB));

  return Object.freeze(
    ranked.slice(0, limit).map(([family, acc]) => {
      const representative = [...acc.representatives.values()].sort(
        (a, b) =>
          b.weight - a.weight ||
          coatKeyIndex(a.coatColorKey) - coatKeyIndex(b.coatColorKey) ||
          (a.coatPattern === b.coatPattern ? 0 : a.coatPattern < b.coatPattern ? -1 : 1),
      )[0]!;
      const entry = COAT_COLOR_TABLE[representative.coatColorKey];
      const colorParams = Object.freeze({
        primaryHex: entry.primaryHex,
        secondaryHex: entry.secondaryHex,
        lightnessDelta: 0,
        saturationDelta: 0,
      });
      const neutralLayers = {
        ...SAFE_DEFAULT_APPEARANCE_LAYERS,
        pupilColor: 'sapphire' as const,
        coatPattern: representative.coatPattern,
      };
      // D15：有傳入設定時委派既有 applyCompatibilityRules（唯一規則來源）；否則直接輸出中性預設七層。
      const layers = compatibilityConfig === undefined
        ? neutralLayers
        : applyCompatibilityRules(neutralLayers, compatibilityConfig).appearance;
      const appearance: PetAppearance = Object.freeze({
        head: layers.head,
        ears: layers.ears,
        eyes: layers.eyes,
        pupilColor: layers.pupilColor,
        // AC-1.5.1：appearance.coatPattern 一律取代表花色 coatPattern，確保與 item.coatPattern 一致；
        // 相容規則（applyCompatibilityRules）即使改寫 coatPattern 也不得使預覽花紋與代表花色分歧，其餘六層仍採規則結果。
        coatPattern: representative.coatPattern,
        tail: layers.tail,
        body: layers.body,
        colorParams,
      });
      return Object.freeze({
        family,
        coatColorKey: representative.coatColorKey,
        coatPattern: representative.coatPattern,
        colorParams,
        appearance,
        familyWeight: acc.weight,
        probability: acc.weight / total,
      });
    }),
  );
}
