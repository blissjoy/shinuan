/**
 * 執行期資料來源的注入介面（SHINUAN-ADOPT-LIVE-01／#212，設計草案 §2.2）。
 *
 * 本檔只有型別，不含任何實作；由 App 層提供實作後注入 {@link createLiveDataSource}。
 * PR-1 只放 `LitterSeedProvider` 與 `CollectWarnings`（時鐘樣本與存檔介面屬 PR-2）。
 */
import type { PetAppearance } from '../../contracts/src/index';
import type { PlaceholderWarning } from './types';

/** 一胎 seed 產生器：`getLitter` 未指定 `litterSeed` 時呼叫一次 `next()`（產生規則屬 App 層，設計草案 §3.1）。 */
export interface LitterSeedProvider {
  next(): string;
}

/**
 * 由外觀取得暫代警告之函式（F-5：只轉述，不過濾、不重抽）。
 * 實際由 cat-compositor 提供：夾具產生器用 `composeCatParts(appearance).warnings`，
 * 執行期用 `predictCompositorWarnings(appearance, availableLayerKeys)`。
 */
export type CollectWarnings = (appearance: PetAppearance) => readonly PlaceholderWarning[];

// ---------------------------------------------------------------------------
// PR-2（R1）：時鐘樣本與 R1 紀錄存放介面（設計草案 §2.2）
// ---------------------------------------------------------------------------

/** 單調時鐘樣本：`bootId` 為開機識別（取不到為 `null`），`elapsedMs` 為開機後經過毫秒（含深度睡眠）。 */
export interface MonotonicSample {
  readonly bootId: string | null;
  readonly elapsedMs: number;
}

/** App 在派發 R1 動作前取得的一次時鐘樣本。 */
export interface ClockSample {
  /** UTC 毫秒。 */
  readonly wallMs: number;
  /** 本地時區偏移分鐘（台北 +480，正負號同 game-core）。 */
  readonly timezoneOffsetMinutes: number;
  /** 平台取不到單調時鐘時為 `null`（不偵測時間調快）。 */
  readonly monotonic: MonotonicSample | null;
}

/** R1 紀錄存放處（單一 key；實作屬 App 層）。 */
export interface AdoptionSessionStore {
  /** 讀取原始 JSON 文字；沒有紀錄時為 `null`。 */
  load(): Promise<string | null>;
  save(text: string): Promise<void>;
  clear(): Promise<void>;
}
