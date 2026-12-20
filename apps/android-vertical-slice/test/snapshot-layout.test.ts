/**
 * 卡片靜態圖版面：頭型五官分流與嘴／鬍鬚疊加座標（SHINUAN-UX-ADOPT-REVAMP Stage 1，D3／D9）。
 */
import { SLOT_NAMES, type RgbaImage, type SlotName } from '@shinuan/cat-compositor';
import { describe, expect, it } from 'vitest';
import { CompositingError, composeCardSnapshot, loadFaceOverlays, type ComposedKitten } from '../src/compose/kitten-compositor';
import {
  REST_POSE_SLOTS,
  buildCardSnapshotLayout,
  buildFaceOverlayLayers,
  resolveHeadVariant,
} from '../src/view-model/snapshot-layout';

describe('頭型五官分流', () => {
  it('涵蓋 17 槽扣除預設隱藏的 slot_paw_pad_L/R（特寫專用）；預設與 flat_face 逐值相同（向後相容）', () => {
    expect([...REST_POSE_SLOTS.map((p) => p.slot)].sort()).toEqual(
      [...SLOT_NAMES].filter((s) => s !== 'slot_paw_pad_L' && s !== 'slot_paw_pad_R').sort(),
    );
    expect(buildCardSnapshotLayout(256, 1024, 'flat_face')).toEqual(buildCardSnapshotLayout(256, 1024));
    const nose = buildCardSnapshotLayout(1024, 1024).layers.find((l) => l.slot === 'slot_nose')!;
    expect(nose.dy).toBeCloseTo(435 - 512 * 0.137, 10);
  });

  it.each([
    ['flat_face', 394, 397.5, 435, 0.137],
    ['chubby_round', 384, 387.5, 462, 0.137],
    ['standard_round', 380, 383.5, 472, 0.137],
    ['square_muzzle', 374, 377.5, 486, 0.148],
  ] as const)('頭型 %s：眼／眼眶／鼻座標', (head, eye, socket, noseCy, noseScale) => {
    const L = buildCardSnapshotLayout(1024, 1024, head);
    const by = (s: string) => L.layers.find((l) => l.slot === s)!;
    expect(by('slot_eye_iris_L').dy).toBeCloseTo(eye - 512 * 0.106, 8);
    expect(by('slot_eye_iris_R').dy).toBeCloseTo(eye - 512 * 0.106, 8);
    expect(by('slot_eye_socket_R').dy).toBeCloseTo(socket - 512 * 0.359, 8);
    expect(by('slot_nose').dy).toBeCloseTo(noseCy - 512 * noseScale, 8);
    expect(by('slot_nose').scale).toBeCloseTo(noseScale, 10);
    expect(by('slot_head').dy).toBeCloseTo(411 - 512 * 0.62, 8);
  });

  it('resolveHeadVariant：取自 appearance.head，缺值／未知值回 flat_face', () => {
    expect(resolveHeadVariant({ head: 'chubby_round' })).toBe('chubby_round');
    expect(resolveHeadVariant({ head: 'x' })).toBe('flat_face');
    expect(resolveHeadVariant(null)).toBe('flat_face');
  });

  it('嘴／鬍鬚疊加版面：嘴 cy=nose.cy+43 scale=0.24；鬍鬚 cy=nose.cy scale=0.55；cx=512', () => {
    const [mouth, whiskers] = buildFaceOverlayLayers(1024, 1024, 'square_muzzle');
    expect(mouth!.scale).toBeCloseTo(0.24, 10);
    expect(mouth!.dx).toBeCloseTo(512 - 512 * 0.24, 8);
    expect(mouth!.dy).toBeCloseTo(486 + 43 - 512 * 0.24, 8);
    expect(whiskers!.scale).toBeCloseTo(0.55, 10);
    expect(whiskers!.dy).toBeCloseTo(486 - 512 * 0.55, 8);
    expect(() => buildFaceOverlayLayers(0, 1024)).toThrow(RangeError);
  });
});

describe('靜態圖疊加（合成小圖）', () => {
  const solid = (w: number, rgba: readonly [number, number, number, number]): RgbaImage => {
    const data = new Uint8Array(w * w * 4);
    for (let i = 0; i < data.length; i += 4) data.set(rgba, i);
    return { width: w, height: w, data };
  };
  const clear = (w: number): RgbaImage => ({ width: w, height: w, data: new Uint8Array(w * w * 4) });

  it('composeCardSnapshot 疊加後與未疊加不同；loadFaceOverlays 缺檔拋 CompositingError', async () => {
    const slots = Object.fromEntries(SLOT_NAMES.map((s) => [s, clear(64)])) as Record<SlotName, RgbaImage>;
    const kitten: ComposedKitten = { cacheKey: 'k', slots, warnings: [], composeMs: 0 };
    const overlays = { mouth: solid(64, [0, 0, 0, 255]), whiskers: solid(64, [0, 0, 0, 255]) };
    const plain = composeCardSnapshot(kitten, 64);
    const withFace = composeCardSnapshot(kitten, 64, 'standard_round', overlays);
    expect(plain.data.some((v) => v !== 0)).toBe(false);
    expect(withFace.data.some((v, i) => i % 4 === 3 && v > 0)).toBe(true);
    const codec = { decodeEach: async () => ({ count: 0, nativeDecodeMs: 0 }) } as never;
    await expect(loadFaceOverlays({ files: {}, fetchBytes: async () => new Uint8Array(), codec })).rejects.toBeInstanceOf(CompositingError);
  });
});
