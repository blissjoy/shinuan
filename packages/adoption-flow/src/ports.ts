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
