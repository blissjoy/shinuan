/**
 * 個體父母模式真實遺傳學、一胎 3～5 隻與 R1 防盲抽常數
 * （Master PRD v2.1.31 §8.A.5；S1-04 設計 §2～§4；PO 決策 Q1～Q4）。
 *
 * 所有機率門檻皆為累計值，搭配單次 `r ∈ [0, 1)` 以 `r < 門檻` 判定；數值逐值對齊 PRD／S1-04，嚴禁自行調整。
 */
import type { AppearanceLayerName, AppearanceLayers } from '@shinuan/contracts';
import { COMMON_TRAIT_WHITELISTS } from './genetics-constants';

// ---------------------------------------------------------------------------
// 一胎隻數（S1-04 §3 第 1 點；PRD §8.A.5 第 2 點）
// ---------------------------------------------------------------------------

/** 3 隻 30%（`< 0.30`）／4 隻 40%（`< 0.70`）／5 隻 30%（`>= 0.70`）。 */
export const LITTER_SIZE_THRESHOLDS = Object.freeze({ three: 0.3, four: 0.7 } as const);

// ---------------------------------------------------------------------------
// 步驟 1：個體模式骨架校正（S1-04 §3 第 2 點步驟 1）
// ---------------------------------------------------------------------------

/** 雙親皆曼赤肯：真實孟德爾存活 2:1（`r < 2/3` -> short_legs，否則 normal）。 */
export const INDIVIDUAL_MUNCHKIN_BOTH_SHORT_LEGS_THRESHOLD = 2 / 3;

/**
 * 個體模式步驟 2 變異路徑通用白名單：`body` 排除 `short_legs`、`head` 排除 `flat_face`
 * （禁止無中生有短腿／扁臉）；其餘圖層與 S1-03 通用白名單相同。
 */
export const INDIVIDUAL_COMMON_TRAIT_WHITELISTS: {
  readonly [K in AppearanceLayerName]: readonly AppearanceLayers[K][];
} = Object.freeze({
  head: Object.freeze(COMMON_TRAIT_WHITELISTS.head.filter((t) => t !== 'flat_face')),
  ears: COMMON_TRAIT_WHITELISTS.ears,
  eyes: COMMON_TRAIT_WHITELISTS.eyes,
  pupilColor: COMMON_TRAIT_WHITELISTS.pupilColor,
  coatPattern: COMMON_TRAIT_WHITELISTS.coatPattern,
  tail: COMMON_TRAIT_WHITELISTS.tail,
  body: Object.freeze(COMMON_TRAIT_WHITELISTS.body.filter((t) => t !== 'short_legs')),
});

// ---------------------------------------------------------------------------
// 步驟 3：真實遺傳（S1-04 §2.2、§2.4）
// ---------------------------------------------------------------------------

/** 子代性別：`r < 0.50` -> male，否則 female。 */
export const GENDER_MALE_THRESHOLD = 0.5;
/** 單一基因座自單親 pair 取等位基因：`r < 0.50` -> pair[0]，否則 pair[1]。 */
export const ALLELE_FIRST_THRESHOLD = 0.5;
/** E1 罕見 XXY 公三花／公玳瑁彩蛋：`rXxy < 0.02`。 */
export const XXY_EASTER_EGG_THRESHOLD = 0.02;

/** 底層虹膜光譜：sum 為偶數時 25% 往淺／50% 中點／25% 往深（累計門檻）。 */
export const IRIS_EVEN_THRESHOLDS = Object.freeze({ lighter: 0.25, mid: 0.75 } as const);
/** 底層虹膜光譜：sum 為奇數時 50% 較淺／50% 較深。 */
export const IRIS_ODD_LIGHTER_THRESHOLD = 0.5;

/** 情況 A 顯性純白 `W/-`：35% sapphire／15% heterochromia_blue_gold／50% 底層虹膜色（累計門檻）。 */
export const EYE_DOMINANT_WHITE_THRESHOLDS = Object.freeze({ sapphire: 0.35, heterochromia: 0.5 } as const);
/** 情況 C 帶白斑 `S/-`：5% sapphire／5% heterochromia_blue_gold／90% 底層虹膜色（累計門檻）。 */
export const EYE_WHITE_SPOTTING_THRESHOLDS = Object.freeze({ sapphire: 0.05, heterochromia: 0.1 } as const);

/** 不受毛長連動之尾巴（短尾／麒麟尾）。 */
export const COAT_LENGTH_INDEPENDENT_TAILS = Object.freeze(['short_bobtail', 'kinked_kirin'] as const);

// ---------------------------------------------------------------------------
// R1 每日免費繁育上限與帳號名額（S1-04 §4；PRD §8.A.5 第 5 點）
// ---------------------------------------------------------------------------

/** 每個本地日曆日最多免費繁育 3 胎。 */
export const DAILY_FREE_LITTER_LIMIT = 3;
/** 舊存檔缺失 accountMeta 時之確定性預設帳號 ID。 */
export const DEFAULT_ACCOUNT_ID = 'local-default-account';
/** MVP 帳號免費擁有上限預設 1（架構支援 n）。 */
export const DEFAULT_MAX_FREE_OWNED_PETS = 1;
/** MVP 已購買額外名額預設 0。 */
export const DEFAULT_PURCHASED_EXTRA_PET_SLOTS = 0;
