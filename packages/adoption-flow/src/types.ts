/**
 * 領養流程共用型別（SHINUAN-VS-CORE-01；PO 決策 E2、E7）。
 *
 * 本檔只定義型別與常數，不含任何遺傳、胎數或領養規則；
 * 所有遺傳結果皆取自 game-core 輸出（以 FIXTURE-CORE 夾具原樣承載）。
 */
import type { AdoptionKittenPreview, AdoptionLitter, PairingPreviewProbability } from '../../contracts/src/index';

// ---------------------------------------------------------------------------
// 資料來源標示（E7）
// ---------------------------------------------------------------------------

/** 第一版可用之資料來源標示。 */
export const DATA_SOURCE_TAGS = Object.freeze(['FIXTURE-CORE', 'FIXTURE-STATIC'] as const);
export type DataSourceTag = (typeof DATA_SOURCE_TAGS)[number];

/**
 * 保留標示：執行期直接呼叫 game-core 的資料來源。
 * 第一版只保留型別與文件說明，不實作、不啟用（E7）；任何實作不得宣稱此標示。
 */
export type ReservedDataSourceTag = 'CORE-SIM';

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
  readonly dataSource: DataSourceTag;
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

// ---------------------------------------------------------------------------
// 資料來源介面（E7）
// ---------------------------------------------------------------------------

export interface AdoptionDataSource {
  readonly dataSource: DataSourceTag;
  /** 可選的父母配對（空陣列代表資料來源沒有資料）。 */
  listParentPairs(): readonly ParentPairView[];
  getPairingPreview(fatherParentId: string, motherParentId: string): DataResult<PairingPreviewView>;
  /** 取得一胎；未指定 `litterSeed` 時取該配對的第一筆。 */
  getLitter(fatherParentId: string, motherParentId: string, litterSeed?: string): DataResult<LitterView>;
}
