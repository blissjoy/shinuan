/**
 * GeneticsEngine 版本識別與機率門檻常數（Master PRD v2.1.29 §3.1、§3.2、§8.A.1～§8.A.4、§8.B.2；
 * S1-03 設計 §4.1～§4.3）。
 *
 * 所有門檻皆為累計值，搭配單次 `r ∈ [0, 1)` 以 `r < 門檻` 判定；數值逐值對齊 PRD，嚴禁自行調整。
 */
import {
  APPEARANCE_LAYER_NAMES,
  APPEARANCE_LAYER_TRAITS,
  RARE_MUTATION_TRAITS,
  type AppearanceLayerName,
  type AppearanceLayers,
} from '@shinuan/contracts';

/** PRNG 演算法識別碼（PRD §8.A.1、§11.1）。 */
export const PRNG_ALGORITHM_VERSION = 'mulberry32-v1' as const;
/** 遺傳邏輯版本號（PRD §8.A.1、§8.E.2 TC-01）。 */
export const GENETICS_VERSION = '1.0.0' as const;

// ---------------------------------------------------------------------------
// 步驟 1：特殊顯性骨架規則（PRD §8.A.4 步驟 1）
// ---------------------------------------------------------------------------

/** 雙親皆 munchkin：`body` 90% short_legs / 10% normal。 */
export const MUNCHKIN_BOTH_SHORT_LEGS_THRESHOLD = 0.9;
/** 單親 munchkin：50% short_legs / 25% 另一方品種 body / 25% normal（累計門檻）。 */
export const MUNCHKIN_SINGLE_THRESHOLDS = Object.freeze({ shortLegs: 0.5, otherBreedBody: 0.75 } as const);
/** 雙親皆 exotic：`head` 90% flat_face / 10% standard_round。 */
export const EXOTIC_BOTH_FLAT_FACE_THRESHOLD = 0.9;
/** 單親 exotic：60% flat_face / 40% 另一方品種 head。 */
export const EXOTIC_SINGLE_FLAT_FACE_THRESHOLD = 0.6;

// ---------------------------------------------------------------------------
// 步驟 2：一般圖層獨立抽選（PRD §3.1 第 3 點、§8.A.4 步驟 2）
// ---------------------------------------------------------------------------

/** 雙親同種純種：90% 該品種預設特徵 / 10% 變異路徑。 */
export const SAME_PUREBRED_INHERIT_THRESHOLD = 0.9;
/** 米克斯＋純種：30% 米克斯 / 50% 純種 / 20% 變異路徑（累計門檻）。 */
export const DOMESTIC_PUREBRED_SOURCE_THRESHOLDS = Object.freeze({ domestic: 0.3, purebred: 0.8 } as const);
/** 其他配對：40% 父系 / 40% 母系 / 20% 變異路徑（累計門檻）。 */
export const OTHER_PAIR_SOURCE_THRESHOLDS = Object.freeze({ father: 0.4, mother: 0.8 } as const);
/** 稀有突變 4 層之變異路徑：75% 通用白名單重組 / 25% 稀有突變。 */
export const RARE_LAYER_COMMON_RECOMBINE_THRESHOLD = 0.75;

/**
 * 各圖層通用特徵白名單（排除稀有突變值，保留 `APPEARANCE_LAYER_TRAITS` 原順序；S1-03 設計 §4.3）。
 */
export const COMMON_TRAIT_WHITELISTS: { readonly [K in AppearanceLayerName]: readonly AppearanceLayers[K][] } =
  Object.freeze({
    head: Object.freeze([...APPEARANCE_LAYER_TRAITS.head]),
    ears: Object.freeze(APPEARANCE_LAYER_TRAITS.ears.filter((t) => t !== RARE_MUTATION_TRAITS.ears)),
    eyes: Object.freeze([...APPEARANCE_LAYER_TRAITS.eyes]),
    pupilColor: Object.freeze(
      APPEARANCE_LAYER_TRAITS.pupilColor.filter((t) => t !== RARE_MUTATION_TRAITS.pupilColor),
    ),
    coatPattern: Object.freeze(
      APPEARANCE_LAYER_TRAITS.coatPattern.filter((t) => t !== RARE_MUTATION_TRAITS.coatPattern),
    ),
    tail: Object.freeze(APPEARANCE_LAYER_TRAITS.tail.filter((t) => t !== RARE_MUTATION_TRAITS.tail)),
    body: Object.freeze([...APPEARANCE_LAYER_TRAITS.body]),
  });

/** 步驟 2 固定抽選順序（head ➔ ears ➔ eyes ➔ pupilColor ➔ coatPattern ➔ tail ➔ body）。 */
export const GENETICS_LAYER_ORDER: readonly AppearanceLayerName[] = APPEARANCE_LAYER_NAMES;

// ---------------------------------------------------------------------------
// 步驟 4：動態毛色微調（PRD §8.A.1、§8.A.4 步驟 4）
// ---------------------------------------------------------------------------

/** 米克斯＋純種：30% 米克斯色盤 / 70% 純種色盤。 */
export const PALETTE_DOMESTIC_THRESHOLD = 0.3;
/** 其他跨純種：50% 父方色盤 / 50% 母方色盤。 */
export const PALETTE_FATHER_THRESHOLD = 0.5;
/** HSL 明度／飽和度微調幅度上限（±8%）。 */
export const COLOR_DELTA_LIMIT = 0.08;
/** 微調係數四捨五入之小數位數。 */
export const COLOR_DELTA_DECIMALS = 4;

// ---------------------------------------------------------------------------
// 步驟 5：小怪癖數量（PRD §3.2 第二層、§8.A.4 步驟 5）
// ---------------------------------------------------------------------------

/** 50% 0 個 / 35% 1 個 / 15% 2 個（累計門檻）。 */
export const QUIRK_COUNT_THRESHOLDS = Object.freeze({ zero: 0.5, one: 0.85 } as const);
