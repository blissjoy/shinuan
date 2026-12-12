/**
 * 暫代警告預測器（SHINUAN-ADOPT-LIVE-01／#212，設計草案 §6 W-A）。
 *
 * 不載入、不讀取任何像素，只依「哪些母片圖層存在」預測 `composeCatParts(appearance)`（不帶 options）
 * 會產生的 `warnings`，內容與順序須與實際合成完全相同：options 警告 → 變體 → 四肢 → 遮罩。
 * 變體、四肢與遮罩判定與合成器共用 {@link resolveCompositorVariants}。
 *
 * 限制：只預測警告；色碼格式錯誤等合成階段才會拋出的例外不在預測範圍（本函式不拋例外）。
 * 純函式，零平台 I/O。
 */

import type { PetAppearance } from '../../contracts/src/index';
import { layerKey } from './asset-pool';
import { resolveCompositorVariants } from './compositor';
import { resolveVisualOptions, type CompositorWarning } from './options';

/**
 * 可用母片圖層 key 集合（`<part_id>__<variant_id>__<layer>`，不含副檔名）。
 * `ReadonlySet<string>` 與 `CatAssetPool.layers`（`ReadonlyMap`）皆可直接傳入。
 */
export interface AvailableLayerKeys {
  has(key: string): boolean;
}

/**
 * 預測 `composeCatParts(appearance)`（不帶第二參數）之 `warnings`。
 * 若 `availableLayerKeys` 與合成器資產池之圖層 key 相同，結果與實際合成警告深度相等且順序一致。
 */
export function predictCompositorWarnings(
  appearance: PetAppearance,
  availableLayerKeys: AvailableLayerKeys,
): readonly CompositorWarning[] {
  const resolved = resolveVisualOptions(appearance);
  const { warnings } = resolveCompositorVariants(appearance, resolved, (part, variant, layer) =>
    availableLayerKeys.has(layerKey(part, variant, layer)),
  );
  return Object.freeze(warnings);
}
