/** manifest `slots` 與 `@shinuan/cat-compositor` 公開匯出比對（#292 B2-10、#395：槽數必須正好 53）。 */
import {
  RIV_SLOT_ASSET_IDS,
  RIV_SLOT_NAMES,
  slotUniqueName,
} from '@shinuan/cat-compositor';

export interface ManifestSlot {
  readonly name: string;
  readonly assetId: number;
  readonly uniqueName: string;
}

/** 回傳問題清單；空陣列＝通過。 */
export function checkManifestSlots(slots: readonly ManifestSlot[]): string[] {
  const problems: string[] = [];
  if (slots.length !== RIV_SLOT_NAMES.length) problems.push(`manifest.slots 數量應為 ${RIV_SLOT_NAMES.length}，實際 ${slots.length}`);
  slots.forEach((s, i) => {
    const n = RIV_SLOT_NAMES[i];
    if (!n || s.name !== n || s.assetId !== RIV_SLOT_ASSET_IDS[n] || s.uniqueName !== slotUniqueName(n)) {
      problems.push(`manifest.slots[${i}] 與 @shinuan/cat-compositor 公開匯出不一致`);
    }
  });
  return problems;
}
