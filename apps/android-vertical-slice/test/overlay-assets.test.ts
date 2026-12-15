import { describe, expect, it } from 'vitest';
import { buildOverlayAssets, buildSlotUriMap, SAFE_UNIQUE_NAME } from '../src/overlay/overlay-assets';
import { SLOT_NAMES, slotUniqueName } from '../src/rive-stage/contract';

const slots = SLOT_NAMES.map((slot) => ({ slot, fileUri: `file:///data/cache/${slot}.png` }));

describe('overlay-assets（#248，PIT-015：17 槽 uniqueName 映射完整）', () => {
  it('17 槽皆映射到 slotUniqueName(slot)，uniqueName 通過原生名稱檢查且不重複', () => {
    const map = buildSlotUriMap(slots);
    expect(SLOT_NAMES).toHaveLength(17);
    expect(Object.keys(map)).toHaveLength(17);
    for (const s of slots) {
      const key = slotUniqueName(s.slot);
      expect(SAFE_UNIQUE_NAME.test(key)).toBe(true);
      expect(map[key]).toBe(s.fileUri);
    }
  });

  it('缺槽、非 file:// 皆拋錯（不得靜默少一槽）', () => {
    expect(() => buildSlotUriMap(slots.slice(1))).toThrow(/缺少槽位/);
    expect(() => buildSlotUriMap([{ slot: SLOT_NAMES[0]!, fileUri: '/abs/path.png' }, ...slots.slice(1)])).toThrow(/file:\/\//);
  });

  it('buildOverlayAssets：.riv 轉 base64，並帶 17 槽映射', async () => {
    const payload = await buildOverlayAssets({} as never, {
      loadRivBytes: async () => new Uint8Array([72, 105]),
      getStageSlots: async () => slots as never,
    });
    expect(payload.rivSource).toBe('SGk=');
    expect(Object.keys(payload.slotFileUris)).toHaveLength(17);
  });

  it('資產載入失敗會向上拋出（由狀態機轉為放養失敗）', async () => {
    await expect(
      buildOverlayAssets({} as never, {
        loadRivBytes: async () => {
          throw new Error('riv-sha');
        },
        getStageSlots: async () => slots as never,
      }),
    ).rejects.toThrow('riv-sha');
  });
});
