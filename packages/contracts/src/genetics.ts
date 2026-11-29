/**
 * 遺傳與外觀契約（Master PRD v2.1.29 §0、§3.1、§8.A.1～§8.A.3）。
 *
 * 本檔只定義型別與 PRD 原文列舉常數，不含任何遺傳抽選或相容修正邏輯
 * （相關計算屬 game-core GeneticsEngine，由後續任務實作）。
 */

// ---------------------------------------------------------------------------
// 品種（PRD §3.1 第 1 點、§8.A.2）
// ---------------------------------------------------------------------------

/** 6 大基礎品種識別碼。 */
export const BREED_IDS = Object.freeze([
  'domestic',
  'munchkin',
  'ragdoll',
  'british_shorthair',
  'exotic',
  'maine_coon',
] as const);

export type BreedId = (typeof BREED_IDS)[number];

// ---------------------------------------------------------------------------
// 七大外觀圖層枚舉（PRD §8.A.3 第 1 點）
// ---------------------------------------------------------------------------

export const HEAD_TRAITS = Object.freeze([
  'standard_round',
  'chubby_round',
  'flat_face',
  'square_muzzle',
] as const);
export type HeadTrait = (typeof HEAD_TRAITS)[number];

export const EARS_TRAITS = Object.freeze([
  'pointed_medium',
  'small_round',
  'tufted_large',
  'folded_tip',
] as const);
export type EarsTrait = (typeof EARS_TRAITS)[number];

export const EYES_TRAITS = Object.freeze(['almond', 'big_round', 'droopy_cute'] as const);
export type EyesTrait = (typeof EYES_TRAITS)[number];

export const PUPIL_COLOR_TRAITS = Object.freeze([
  'amber',
  'emerald',
  'sapphire',
  'copper',
  'heterochromia_blue_gold',
] as const);
export type PupilColorTrait = (typeof PUPIL_COLOR_TRAITS)[number];

export const COAT_PATTERN_TRAITS = Object.freeze([
  'solid',
  'tabby_mackerel',
  'bicolor_tuxedo',
  'colorpoint',
  'calico',
  'tortoiseshell',
  'starry_rare',
] as const);
export type CoatPatternTrait = (typeof COAT_PATTERN_TRAITS)[number];

export const TAIL_TRAITS = Object.freeze([
  'long_straight',
  'fluffy_plume',
  'short_bobtail',
  'kinked_kirin',
] as const);
export type TailTrait = (typeof TAIL_TRAITS)[number];

export const BODY_TRAITS = Object.freeze([
  'normal',
  'chubby',
  'short_legs',
  'large_fluffy',
  'giant_fluffy',
] as const);
export type BodyTrait = (typeof BODY_TRAITS)[number];

// ---------------------------------------------------------------------------
// 圖層組合
// ---------------------------------------------------------------------------

/** 七大外觀圖層組合（PRD §3.1 第 2 點）。 */
export interface AppearanceLayers {
  readonly head: HeadTrait;
  readonly ears: EarsTrait;
  readonly eyes: EyesTrait;
  readonly pupilColor: PupilColorTrait;
  readonly coatPattern: CoatPatternTrait;
  readonly tail: TailTrait;
  readonly body: BodyTrait;
}

export type AppearanceLayerName = keyof AppearanceLayers;

/** 七大圖層名稱，依 PRD §8.A.4 步驟 2 之固定抽選順序排列（head ➔ ears ➔ eyes ➔ pupilColor ➔ coatPattern ➔ tail ➔ body）。 */
export const APPEARANCE_LAYER_NAMES = Object.freeze([
  'head',
  'ears',
  'eyes',
  'pupilColor',
  'coatPattern',
  'tail',
  'body',
] as const satisfies readonly AppearanceLayerName[]);

/** 各圖層合法枚舉值（含稀有突變）。 */
export const APPEARANCE_LAYER_TRAITS = Object.freeze({
  head: HEAD_TRAITS,
  ears: EARS_TRAITS,
  eyes: EYES_TRAITS,
  pupilColor: PUPIL_COLOR_TRAITS,
  coatPattern: COAT_PATTERN_TRAITS,
  tail: TAIL_TRAITS,
  body: BODY_TRAITS,
} as const satisfies { readonly [K in AppearanceLayerName]: readonly AppearanceLayers[K][] });

// ---------------------------------------------------------------------------
// 稀有突變標記（PRD §3.1 第 3 點、§8.A.2、§8.A.3）
// ---------------------------------------------------------------------------

/** 設有稀有突變之 4 個圖層。 */
export const RARE_MUTATION_LAYER_NAMES = Object.freeze([
  'ears',
  'pupilColor',
  'coatPattern',
  'tail',
] as const satisfies readonly AppearanceLayerName[]);
export type RareMutationLayerName = (typeof RARE_MUTATION_LAYER_NAMES)[number];

/** 無稀有突變之 3 個圖層。 */
export const NON_RARE_MUTATION_LAYER_NAMES = Object.freeze([
  'head',
  'eyes',
  'body',
] as const satisfies readonly AppearanceLayerName[]);

/** 各稀有突變圖層之稀有突變值（折耳、異色瞳、星空斑紋、麒麟尾）。 */
export const RARE_MUTATION_TRAITS = Object.freeze({
  ears: 'folded_tip',
  pupilColor: 'heterochromia_blue_gold',
  coatPattern: 'starry_rare',
  tail: 'kinked_kirin',
} as const satisfies { readonly [K in RareMutationLayerName]: AppearanceLayers[K] });

export type RareEarsTrait = (typeof RARE_MUTATION_TRAITS)['ears'];
export type RarePupilColorTrait = (typeof RARE_MUTATION_TRAITS)['pupilColor'];
export type RareCoatPatternTrait = (typeof RARE_MUTATION_TRAITS)['coatPattern'];
export type RareTailTrait = (typeof RARE_MUTATION_TRAITS)['tail'];

// ---------------------------------------------------------------------------
// 安全預設外觀（PRD §8.A.3 規則 4）
// ---------------------------------------------------------------------------

/** 終極安全回退 SAFE_DEFAULT_APPEARANCE 之完整七層組合。 */
export const SAFE_DEFAULT_APPEARANCE_LAYERS: AppearanceLayers = Object.freeze({
  head: 'standard_round',
  ears: 'pointed_medium',
  eyes: 'almond',
  pupilColor: 'amber',
  coatPattern: 'solid',
  tail: 'long_straight',
  body: 'normal',
} as const);

// ---------------------------------------------------------------------------
// 色彩參數與最終外觀（PRD §8.A.1）
// ---------------------------------------------------------------------------

export interface ColorParams {
  /** 調整後主毛色 HEX（如 "#E89246"）。 */
  readonly primaryHex: string;
  /** 調整後重點色／輔色 HEX（無輔色時為 null）。 */
  readonly secondaryHex: string | null;
  /** HSL 明度微調係數，範圍 [-0.08, +0.08]。 */
  readonly lightnessDelta: number;
  /** HSL 飽和度微調係數，範圍 [-0.08, +0.08]。 */
  readonly saturationDelta: number;
}

/** colorParams 明度／飽和度微調係數之合法範圍（PRD §8.A.1）。 */
export const COLOR_PARAMS_DELTA_RANGE = Object.freeze({ min: -0.08, max: 0.08 } as const);

/** 經相容性驗證後之最終外觀（唯一渲染依據）。 */
export type PetAppearance = AppearanceLayers & { readonly colorParams: ColorParams };

// ---------------------------------------------------------------------------
// 個體父母模式真實遺傳學契約（PRD v2.1.31 §8.A.1、§8.A.5；S1-04 設計 §2.1）
//
// 9 個孟德爾基因座（1 個 X 染色體 `O/o` ＋ 8 個常染色體 `B/b`、`D/d`、`A/a`、`C/cs`、`S/s`、`W/w`、
// `I/i`、`L/l`，即 8 毛色＋1 毛長）＋ 1 個對稱多基因 `irisPigment`（0 | 1 | 2）。
// ---------------------------------------------------------------------------

/** 貓咪性別（PRD §8.A.1 `gender`）。 */
export const PET_GENDERS = Object.freeze(['male', 'female'] as const);
export type PetGender = (typeof PET_GENDERS)[number];

export const ORANGE_ALLELES = Object.freeze(['O', 'o'] as const);
export const BLACK_ALLELES = Object.freeze(['B', 'b'] as const);
export const DILUTE_ALLELES = Object.freeze(['D', 'd'] as const);
export const AGOUTI_ALLELES = Object.freeze(['A', 'a'] as const);
export const COLORPOINT_ALLELES = Object.freeze(['C', 'cs'] as const);
export const WHITE_SPOTTING_ALLELES = Object.freeze(['S', 's'] as const);
export const DOMINANT_WHITE_ALLELES = Object.freeze(['W', 'w'] as const);
export const SILVER_INHIBITOR_ALLELES = Object.freeze(['I', 'i'] as const);
/** `L` = 短毛顯性、`l` = 長毛隱性（FGF5）。 */
export const COAT_LENGTH_ALLELES = Object.freeze(['L', 'l'] as const);

export type OrangeAllele = (typeof ORANGE_ALLELES)[number];
export type BlackAllele = (typeof BLACK_ALLELES)[number];
export type DiluteAllele = (typeof DILUTE_ALLELES)[number];
export type AgoutiAllele = (typeof AGOUTI_ALLELES)[number];
export type ColorpointAllele = (typeof COLORPOINT_ALLELES)[number];
export type WhiteSpottingAllele = (typeof WHITE_SPOTTING_ALLELES)[number];
export type DominantWhiteAllele = (typeof DOMINANT_WHITE_ALLELES)[number];
export type SilverInhibitorAllele = (typeof SILVER_INHIBITOR_ALLELES)[number];
export type CoatLengthAllele = (typeof COAT_LENGTH_ALLELES)[number];

/** 毛長表現型：`l/l` -> `long`；含任一 `L` -> `short`。 */
export const COAT_LENGTH_PHENOTYPES = Object.freeze(['short', 'long'] as const);
export type CoatLengthPhenotype = (typeof COAT_LENGTH_PHENOTYPES)[number];

export type AllelePair<T extends string> = readonly [T, T];

/** 0 = emerald（淺綠）、1 = amber（琥珀黃）、2 = copper（深古銅）。 */
export const IRIS_PIGMENT_LEVELS = Object.freeze([0, 1, 2] as const);
export type IrisPigmentLevel = (typeof IRIS_PIGMENT_LEVELS)[number];

export interface CoatGenotype {
  /** 公貓正常為 [OrangeAllele]（XY）；母貓為 [OrangeAllele, OrangeAllele]（XX）；罕見 XXY 彩蛋公貓為 ['O', 'o']。 */
  readonly orange: readonly [OrangeAllele] | AllelePair<OrangeAllele>;
  readonly black: AllelePair<BlackAllele>;
  readonly dilute: AllelePair<DiluteAllele>;
  readonly agouti: AllelePair<AgoutiAllele>;
  readonly colorpoint: AllelePair<ColorpointAllele>;
  readonly whiteSpotting: AllelePair<WhiteSpottingAllele>;
  readonly dominantWhite: AllelePair<DominantWhiteAllele>;
  readonly silverInhibitor: AllelePair<SilverInhibitorAllele>;
  /** 毛長基因座（FGF5）：L 短毛顯性 > l 長毛隱性。 */
  readonly coatLength: AllelePair<CoatLengthAllele>;
  /** 底層虹膜黑色素等級（即使外表因 cs/cs 或 W/- 表現藍眼，仍攜帶可遺傳之底層色素基因）。 */
  readonly irisPigment: IrisPigmentLevel;
}

/** 8 個常染色體基因座名稱，依 S1-04 §2.2 第 3 點固定 PRNG 抽取順序排列。 */
export const COAT_AUTOSOMAL_LOCI = Object.freeze([
  'black',
  'dilute',
  'agouti',
  'colorpoint',
  'whiteSpotting',
  'dominantWhite',
  'silverInhibitor',
  'coatLength',
] as const);
export type CoatAutosomalLocus = (typeof COAT_AUTOSOMAL_LOCI)[number];

/** 各常染色體基因座合法等位基因白名單。 */
export const COAT_AUTOSOMAL_ALLELES = Object.freeze({
  black: BLACK_ALLELES,
  dilute: DILUTE_ALLELES,
  agouti: AGOUTI_ALLELES,
  colorpoint: COLORPOINT_ALLELES,
  whiteSpotting: WHITE_SPOTTING_ALLELES,
  dominantWhite: DOMINANT_WHITE_ALLELES,
  silverInhibitor: SILVER_INHIBITOR_ALLELES,
  coatLength: COAT_LENGTH_ALLELES,
} as const satisfies { readonly [K in CoatAutosomalLocus]: readonly string[] });

/** 鼻頭／肉球顏色（`noseColor` / `pawPadColor` 共用；PRD §8.A.1）。 */
export interface PigmentedFeatureColor {
  readonly id: string;
  readonly hex: string;
  readonly secondaryHex?: string | null;
}

/** 遺傳彩蛋識別碼（PRD §8.A.1 `easterEggs`；E1 罕見公三花／公玳瑁 XXY）。 */
export const GENETICS_EASTER_EGG_IDS = Object.freeze(['rare_male_calico', 'rare_male_tortoiseshell'] as const);
export type GeneticsEasterEggId = (typeof GENETICS_EASTER_EGG_IDS)[number];

/** 生成後永久鎖定之遺傳資料（PRD §8.A.1 第 1 點）。 */
export interface PetGenetics {
  readonly seed: string;
  readonly prngAlgorithmVersion: string;
  readonly geneticsVersion: string;
  readonly rulesVersion: string;
  readonly fatherBreed: BreedId;
  readonly motherBreed: BreedId;
  readonly fatherPetId: string | null;
  readonly motherPetId: string | null;
  /** v2.1.30 選填增量（個體父母模式必填）。 */
  readonly gender?: PetGender;
  /** v2.1.30 選填增量（個體父母模式必填）：真實毛色、毛長與底層虹膜色素基因型。 */
  readonly coatGenotype?: CoatGenotype;
  /** v2.1.30 選填增量（個體父母模式必填）。 */
  readonly coatLength?: CoatLengthPhenotype;
  /** v2.1.30 選填增量（個體父母模式必填）：由 coatGenotype 確定性推導。 */
  readonly noseColor?: PigmentedFeatureColor;
  /** v2.1.30 選填增量（個體父母模式必填）：由 coatGenotype 確定性推導。 */
  readonly pawPadColor?: PigmentedFeatureColor;
  /** v2.1.30 選填增量：誕生時觸發之遺傳彩蛋。 */
  readonly easterEggs?: readonly GeneticsEasterEggId[];
  readonly appearance: PetAppearance;
}
