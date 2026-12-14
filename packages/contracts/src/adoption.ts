/**
 * 個體父母池、一胎 3～5 隻領養、配對毛色預覽與帳號名額契約
 * （Master PRD v2.1.31 §8.A.1、§8.A.5；S1-04 設計 §1、§3、§4）。
 *
 * 本檔只定義型別與 PRD 原文列舉常數，不含任何遺傳抽選、機率計算或每日上限判定邏輯
 * （相關計算屬 game-core，由 SHINUAN-S1-04 實作）。
 */

import type { BasePersonality } from './pet';
import type {
  AppearanceLayers,
  BreedId,
  CoatGenotype,
  CoatPatternTrait,
  ColorParams,
  PetGender,
  PetAppearance,
  PetGenetics,
} from './genetics';

// ---------------------------------------------------------------------------
// preset-parents.v1.json（PRD §8.A.5 第 1 點）
// ---------------------------------------------------------------------------

/** 父母來源型別（Phase A 全為 "system"；暫緩商業繁殖業者合作）。 */
export const PRESET_PARENT_SOURCE_TYPES = Object.freeze(['system', 'influencer_ip', 'rescue_shelter'] as const);
export type PresetParentSourceType = (typeof PRESET_PARENT_SOURCE_TYPES)[number];

/** 資料驅動之系統內定父母貓（名字、隻數、花色與基因型全部由外部設定檔決定）。 */
export interface PresetParentCat {
  /** 全表唯一且非空。 */
  readonly parentId: string;
  readonly name: string;
  readonly breedId: BreedId;
  readonly gender: PetGender;
  readonly sourceType: PresetParentSourceType;
  /** 選填來源補充資訊（未來網紅 IP／動保中途掛載用；Phase A 不使用）。 */
  readonly sourceMeta?: Readonly<Record<string, string>> | null;
  /** 選填真實照片資產 ID；`null` 表示由 7 層 2D 渲染器即時繪製。 */
  readonly portraitAssetId?: string | null;
  /** 選父母頁 2D 顯示與驗證器檢核用之 7 層外觀（不含稀有突變、不違反相容規則 1～3）。 */
  readonly appearanceLayers: AppearanceLayers;
  readonly coatGenotype: CoatGenotype;
}

export interface PresetParentsConfig {
  readonly version: string;
  readonly parents: readonly PresetParentCat[];
}

// ---------------------------------------------------------------------------
// 一胎 3～5 隻領養預覽（PRD §8.A.5 第 2、4 點）
// ---------------------------------------------------------------------------

/**
 * 領養預覽小貓：嚴格僅以 `hasHiddenQuirks: boolean` 提示小怪癖，
 * 不含 `quirks` 陣列、數量、名稱或效果（PRD §3.2、§8.A.5 第 4 點）。
 */
export interface AdoptionKittenPreview {
  /** 同胎內唯一識別（等於該隻小貓之 kittenSeed）。 */
  readonly kittenId: string;
  /** 同胎序號（0 起算）。 */
  readonly kittenIndex: number;
  readonly genetics: PetGenetics;
  readonly basePersonality: BasePersonality;
  /** 純資料遺傳小知識標籤（由 UI 層渲染為中文文案）。 */
  readonly geneticsSummaryTags: readonly string[];
  readonly hasHiddenQuirks: boolean;
}

/** 合法每胎隻數。 */
export const LITTER_SIZES = Object.freeze([3, 4, 5] as const);
export type LitterSize = (typeof LITTER_SIZES)[number];

export interface AdoptionLitter {
  readonly litterSeed: string;
  readonly litterSize: LitterSize;
  readonly fatherParentId: string;
  readonly motherParentId: string;
  readonly kittens: readonly AdoptionKittenPreview[];
}

// ---------------------------------------------------------------------------
// 配對毛色機率簡潔預覽（S1-04 設計 §3 第 4 點）
// ---------------------------------------------------------------------------

/** 整數百分比，三者（或二者）精確合計 100。 */
export type PairingPreviewProbability =
  | { readonly sameFamily: true; readonly likeBothPct: number; readonly surprisePct: number }
  | {
      readonly sameFamily: false;
      readonly likeFatherPct: number;
      readonly likeMotherPct: number;
      readonly surprisePct: number;
    };

/**
 * 寶寶最高機率代表花色預覽（SHINUAN-ADOPT-HUB-01 #232；PO 裁定 D2、D9）。
 * 由 game-core `calculatePairingTopCoats` 以 8 毛色基因座精確枚舉（0 次亂數）產生；
 * 本契約不反向依賴 game-core，`family`／`coatColorKey` 以字串承載，字串域由 game-core 測試守住（D9 第 2 點）。
 */
export interface PairingTopCoatPreview {
  /** 聚合色系名稱（對應 game-core `CoatColorFamily`）。 */
  readonly family: string;
  /** 該家族內權重最高之代表花色鍵（對應 game-core `CoatColorKey`）。 */
  readonly coatColorKey: string;
  /** 該代表花色之毛色花紋（供 7 層 2D 貓咪渲染器使用）。 */
  readonly coatPattern: CoatPatternTrait;
  /** 該代表花色之標準基準色（`lightnessDelta = 0`、`saturationDelta = 0`）。 */
  readonly colorParams: ColorParams;
  /** 代表花色之完整七層外觀（中性預設臉型／體型＋該 `coatPattern`；D14、D15），供 7 層渲染器直接渲染。 */
  readonly appearance: PetAppearance;
  /** 該色系家族於 8 毛色基因座精確枚舉中之總整數權重（分母為 game-core `PAIRING_PREVIEW_TOTAL_WEIGHT = 3,276,800`）。 */
  readonly familyWeight: number;
  /** 該家族精確機率比例（`familyWeight / PAIRING_PREVIEW_TOTAL_WEIGHT`）。 */
  readonly probability: number;
}

// ---------------------------------------------------------------------------
// 帳號總免費擁有上限（PRD §8.A.5 第 5 點；S1-04 設計 §4）
// ---------------------------------------------------------------------------

/** 獨立帳戶封裝欄位（嚴禁混入單一 PetState）。 */
export interface AccountMeta {
  readonly accountId: string;
  readonly maxFreeOwnedPets: number;
  readonly purchasedExtraPetSlots: number;
  readonly ownedPetIds: readonly string[];
}

/** 帳號領養名額計算結果：`totalAllowedPets = maxFreeOwnedPets + purchasedExtraPetSlots`。 */
export interface AdoptionSlotPolicy {
  readonly maxFreeOwnedPets: number;
  readonly purchasedExtraPetSlots: number;
  readonly totalAllowedPets: number;
  readonly ownedPetCount: number;
  /** `max(0, totalAllowedPets - ownedPetCount)`。 */
  readonly remainingSlots: number;
}
