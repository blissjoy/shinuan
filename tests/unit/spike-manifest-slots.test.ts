/** #292 B2-10：manifest 槽數錯誤時，spike 契約檢查（check-contract 第 3 步）必須失敗。 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkManifestSlots, type ManifestSlot } from '../../apps/android-rive-spike/scripts/manifest-slots';

const slots = (JSON.parse(readFileSync('assets/rive/shinuan_cat_core.manifest.json', 'utf8')) as { slots: ManifestSlot[] }).slots;

describe('spike manifest 槽位檢查（#292）', () => {
  it('正式 manifest 的 44 槽通過', () => {
    expect(slots).toHaveLength(44);
    expect(checkManifestSlots(slots)).toEqual([]);
  });

  it('43、24、45 槽與錯名皆失敗', () => {
    for (const bad of [
      slots.slice(0, 43),
      slots.slice(0, 24),
      [...slots, slots[43]!],
      slots.map((s, i) => (i === 43 ? { ...s, uniqueName: 'slot_side_chest_ruff-99' } : s)),
    ]) {
      expect(checkManifestSlots(bad).length).toBeGreaterThan(0);
    }
  });
});
