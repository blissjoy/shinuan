/** #292 B2-10：manifest 槽數錯誤時，spike 契約檢查（check-contract 第 3 步）必須失敗。 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { checkManifestSlots, type ManifestSlot } from '../../apps/android-rive-spike/scripts/manifest-slots';

const slots = (JSON.parse(readFileSync('assets/rive/shinuan_cat_core.manifest.json', 'utf8')) as { slots: ManifestSlot[] }).slots;

describe('spike manifest 槽位檢查（#292）', () => {
  it('正式 manifest 的 56 槽通過', () => {
    expect(slots).toHaveLength(56);
    expect(checkManifestSlots(slots)).toEqual([]);
  });

  it('少槽、多槽、錯名、錯序皆失敗', () => {
    for (const bad of [
      slots.slice(0, 55),
      slots.slice(0, 53),
      slots.slice(0, 44),
      slots.slice(0, 24),
      [...slots, slots[55]!],
      slots.map((s, i) => (i === 43 ? { ...s, uniqueName: 'slot_side_chest_ruff-99' } : s)),
      slots.map((s, i) => (i === 52 ? { ...s, name: 'eyelid_expr__sleepy__linework' } : s)),
      slots.map((s, i) => ({ ...s, name: slots[i === 44 ? 45 : i === 45 ? 44 : i]!.name })),
    ]) {
      expect(checkManifestSlots(bad).length).toBeGreaterThan(0);
    }
  });
});
