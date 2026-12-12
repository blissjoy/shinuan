/**
 * 領養流程共用型別（SHINUAN-VS-CORE-01；PO 決策 E2、E7）。
 *
 * 本檔只定義型別與常數，不含任何遺傳、胎數或領養規則；
 * 所有遺傳結果皆取自 game-core 輸出（以 FIXTURE-CORE 夾具原樣承載）。
 */
import type {
  AdoptionKittenPreview,
  AdoptionLitter,
  PairingPreviewProbability,
  PetAppearance,
  PresetParentCat,
} from '../../contracts/src/index';

// ---------------------------------------------------------------------------
// 資料來源標示（E7）
// ---------------------------------------------------------------------------

/**
 * 夾具檔（fixture-core.v1.json）可宣告之資料來源標示。
 * 夾具一律由離線產生並提交，不得宣告 `CORE-SIM`（Schema 驗證拒絕）。
 */
export const FIXTURE_DATA_SOURCE_TAGS = Object.freeze(['FIXTURE-CORE', 'FIXTURE-STATIC'] as const);
export type FixtureDataSourceTag = (typeof FIXTURE_DATA_SOURCE_TAGS)[number];

/**
 * 畫面資料可帶之資料來源標示。
 * `CORE-SIM`：執行期直接呼叫 game-core 即時產生（#212 啟用，見 `createLiveDataSource`）。
 */
export const DATA_SOURCE_TAGS = Object.freeze(['FIXTURE-CORE', 'FIXTURE-STATIC', 'CORE-SIM'] as const);
export type DataSourceTag = (typeof DATA_SOURCE_TAGS)[number];

// ---------------------------------------------------------------------------
// cat-compositor 暫代警告（F-5：只轉述，不過濾、不重抽）
// ---------------------------------------------------------------------------

export const COMPOSITOR_WARNING_CODES = Object.freeze([
  'variant_fallback',
  'unknown_coat_pattern',
  'unknown_pupil_color',
  'invalid_coat_length',
  'pattern_mask_missing',
] as const);
export type CompositorWarningCode = (typeof COMPOSITOR_WARNING_CODES)[number];

/** 與 `cat-compositor` 的 `CompositorWarning` 同形（由夾具原樣記錄）。 */
export interface PlaceholderWarning {
  readonly code: CompositorWarningCode;
  readonly field: string;
  readonly requested: unknown;
  readonly fallback: string;
  readonly message: string;
}

export interface KittenWarnings {
  readonly kittenId: string;
  readonly warnings: readonly PlaceholderWarning[];
}

// ---------------------------------------------------------------------------
// 夾具檔（fixture-core.v1.json）
// ---------------------------------------------------------------------------

export const FIXTURE_SCHEMA_VERSION = 1 as const;

export interface FixtureMetadata {
  readonly fixtureId: string;
  readonly taskId: string;
  readonly prngAlgorithmVersion: string;
  readonly toolVersion: string;
  /** `content/genetics/*.json` 之 SHA-256（小寫十六進位），鍵為檔名。 */
  readonly configSha256: Readonly<Record<string, string>>;
  readonly seedPrefix: string;
  readonly seedCount: number;
}

export interface FixtureEntry {
  readonly seed: string;
  readonly fatherParentId: string;
  readonly motherParentId: string;
  readonly pairingPreview: PairingPreviewProbability;
  readonly litter: AdoptionLitter;
  readonly kittenWarnings: readonly KittenWarnings[];
}

export interface FixtureCore {
  readonly schemaVersion: typeof FIXTURE_SCHEMA_VERSION;
  readonly dataSource: FixtureDataSourceTag;
  readonly metadata: FixtureMetadata;
  readonly entries: readonly FixtureEntry[];
}

// ---------------------------------------------------------------------------
// 錯誤與結果
// ---------------------------------------------------------------------------

export type FlowErrorCode =
  | 'INVALID_ACTION'
  | 'ILLEGAL_TRANSITION'
  | 'NO_PARENTS_AVAILABLE'
  | 'PARENT_PAIR_NOT_FOUND'
  | 'NO_LITTER_AVAILABLE'
  | 'LITTER_SEED_NOT_FOUND'
  | 'KITTEN_NOT_FOUND'
  | 'INVALID_NAME'
  | 'DATA_SOURCE_ERROR';

export interface FlowError {
  readonly code: FlowErrorCode;
  readonly message: string;
}

export type DataResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: FlowError };

// ---------------------------------------------------------------------------
// 帶資料來源標示之畫面資料（每筆輸出皆帶 dataSource）
// ---------------------------------------------------------------------------

export interface ParentPairView {
  readonly dataSource: DataSourceTag;
  readonly fatherParentId: string;
  readonly motherParentId: string;
}

export interface PairingPreviewView {
  readonly dataSource: DataSourceTag;
  readonly fatherParentId: string;
  readonly motherParentId: string;
  readonly probability: PairingPreviewProbability;
}

export interface KittenView {
  readonly dataSource: DataSourceTag;
  readonly kitten: AdoptionKittenPreview;
  /** F-5：缺美術部位時之暫代警告（原樣轉述 cat-compositor，可為空陣列）。 */
  readonly placeholderWarnings: readonly PlaceholderWarning[];
}

export interface LitterView {
  readonly dataSource: DataSourceTag;
  readonly litterSeed: string;
  readonly litterSize: AdoptionLitter['litterSize'];
  readonly fatherParentId: string;
  readonly motherParentId: string;
  readonly kittens: readonly KittenView[];
}

/** 預設父母（選父母頁顯示用；D1-Q1 顯示外觀）。 */
export interface ParentView {
  readonly dataSource: DataSourceTag;
  readonly parent: PresetParentCat;
  /** 主／副色＝`resolveCoatPhenotype`，兩個 delta 皆 0（見 `buildParentDisplayAppearance`）。 */
  readonly displayAppearance: PetAppearance;
  /** F-5：顯示外觀之暫代警告（原樣轉述 cat-compositor，可為空陣列）。 */
  readonly placeholderWarnings: readonly PlaceholderWarning[];
}

// ---------------------------------------------------------------------------
// 資料來源介面（E7）
// ---------------------------------------------------------------------------

export interface AdoptionDataSource {
  readonly dataSource: DataSourceTag;
  /** 可選的父母配對（空陣列代表資料來源沒有資料）。 */
  listParentPairs(): readonly ParentPairView[];
  getPairingPreview(fatherParentId: string, motherParentId: string): DataResult<PairingPreviewView>;
  /**
   * 取得一胎。未指定 `litterSeed` 時：夾具來源（FIXTURE-CORE）取該配對的第一筆；
   * 執行期來源（CORE-SIM）向注入的 seed 產生器取一個新 seed。
   */
  getLitter(fatherParentId: string, motherParentId: string, litterSeed?: string): DataResult<LitterView>;
  /** 預設父母清單（執行期來源提供；夾具來源不提供）。 */
  listParents?(): readonly ParentView[];
}
