/** manifest `slots` 與 `@shinuan/cat-compositor` 公開匯出比對（#292 B2-10：槽數必須正好 44）。 */
import {
  ALL_STAGE_SLOT_NAMES,
  SIDE_SLOT_ASSET_IDS,
  SIDE_SLOT_NAMES,
  STAGE_SLOT_ASSET_IDS,
  slotUniqueName,
} from '@shinuan/cat-compositor';

export interface ManifestSlot {
  readonly name: string;
  readonly assetId: number;
  readonly uniqueName: string;
}

const EXPECTED_NAMES = [...ALL_STAGE_SLOT_NAMES, ...SIDE_SLOT_NAMES];
const EXPECTED_IDS: Readonly<Record<string, number>> = { ...STAGE_SLOT_ASSET_IDS, ...SIDE_SLOT_ASSET_IDS };

/** 回傳問題清單；空陣列＝通過。 */
export function checkManifestSlots(slots: readonly ManifestSlot[]): string[] {
  const problems: string[] = [];
  if (slots.length !== EXPECTED_NAMES.length) problems.push(`manifest.slots 數量應為 ${EXPECTED_NAMES.length}，實際 ${slots.length}`);
  slots.forEach((s, i) => {
    const n = EXPECTED_NAMES[i];
    if (!n || s.name !== n || s.assetId !== EXPECTED_IDS[n] || s.uniqueName !== slotUniqueName(n)) {
      problems.push(`manifest.slots[${i}] 與 @shinuan/cat-compositor 公開匯出不一致`);
    }
  });
  return problems;
}
