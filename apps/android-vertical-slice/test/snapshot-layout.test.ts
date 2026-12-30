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
  resolveBodyVariant,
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

  it('體型位移（SHINUAN-FIX-287 C2）：short_legs 前腳 +95／後腳 +61／軀幹與胸毛 +35／其餘 +95、疊圖 +95；其餘體型與未傳入逐值相同', () => {
    const base = buildCardSnapshotLayout(1024, 1024);
    const sl = buildCardSnapshotLayout(1024, 1024, undefined, 'short_legs');
    const by = (L: typeof base, s: string) => L.layers.find((l) => l.slot === s)!;
    for (const s of ['slot_arm_L', 'slot_arm_R']) expect(by(sl, s).dy - by(base, s).dy).toBeCloseTo(95, 8);
    for (const s of ['slot_leg_L', 'slot_leg_R']) expect(by(sl, s).dy - by(base, s).dy).toBeCloseTo(61, 8);
    for (const s of ['slot_body_torso', 'slot_chest_ruff']) expect(by(sl, s).dy - by(base, s).dy).toBeCloseTo(35, 8);
    for (const s of ['slot_tail', 'slot_ear_L', 'slot_ear_R', 'slot_head', 'slot_eye_socket_L', 'slot_eye_iris_R', 'slot_nose']) {
      expect(by(sl, s).dy - by(base, s).dy).toBeCloseTo(95, 8);
    }
    const ob = buildFaceOverlayLayers(1024, 1024);
    const os = buildFaceOverlayLayers(1024, 1024, undefined, 'short_legs');
    for (let i = 0; i < ob.length; i++) expect(os[i]!.dy - ob[i]!.dy).toBeCloseTo(95, 8);
    for (const b of ['chubby', 'normal', 'large_fluffy', 'giant_fluffy', 'bogus'] as const) {
      expect(buildCardSnapshotLayout(1024, 1024, undefined, b as never)).toEqual(base);
      expect(buildFaceOverlayLayers(1024, 1024, undefined, b as never)).toEqual(ob);
    }
    expect(resolveBodyVariant({ body: 'short_legs' })).toBe('short_legs');
    expect(resolveBodyVariant({ body: 'x' })).toBe('normal');
    expect(resolveBodyVariant(null)).toBe('normal');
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

  it('四邊加大的圖層（體型等級 1、2）仍與其他圖層同一個中心', () => {
    const dot = (w: number, at: number): RgbaImage => {
      const img = clear(w);
      for (let y = at; y < at + 8; y += 1) for (let x = at; x < at + 8; x += 1) img.data.set([9, 9, 9, 255], (y * w + x) * 4);
      return img;
    };
    const make = (torso: RgbaImage): RgbaImage => {
      const slots = { ...Object.fromEntries(SLOT_NAMES.map((s) => [s, clear(64)])), slot_body_torso: torso } as Record<SlotName, RgbaImage>;
      return composeCardSnapshot({ cacheKey: 'k', slots, warnings: [], composeMs: 0 }, 64);
    };
    const plain = make(dot(64, 20));
    expect(plain.data.some((v) => v !== 0)).toBe(true);
    expect(make(dot(80, 28)).data).toEqual(plain.data);
  });

  it('深色貓的卡片只有嘴線換色，鬍鬚與其他毛色不變', () => {
    const slots = Object.fromEntries(SLOT_NAMES.map((s) => [s, clear(64)])) as Record<SlotName, RgbaImage>;
    const kitten: ComposedKitten = { cacheKey: 'k', slots, warnings: [], composeMs: 0 };
    const overlays = { mouth: solid(64, [20, 20, 20, 255]), whiskers: clear(64) };
    const dark = { ...kitten, mouthLine: { r: 88, g: 88, b: 88 } };
    const colorsOf = (img: RgbaImage): Set<number> => {
      const seen = new Set<number>();
      for (let i = 0; i < img.data.length; i += 4) if (img.data[i + 3] === 255) seen.add(img.data[i]!);
      return seen;
    };
    expect(colorsOf(composeCardSnapshot(kitten, 64, 'flat_face', overlays))).toEqual(new Set([20]));
    expect(colorsOf(composeCardSnapshot({ ...kitten, mouthLine: null }, 64, 'flat_face', overlays))).toEqual(new Set([20]));
    expect(colorsOf(composeCardSnapshot(dark, 64, 'flat_face', overlays))).toEqual(new Set([88]));
    const swapped = { mouth: clear(64), whiskers: solid(64, [20, 20, 20, 255]) };
    expect(colorsOf(composeCardSnapshot(dark, 64, 'flat_face', swapped))).toEqual(new Set([20]));
    expect(overlays.mouth.data[0]).toBe(20);
  });
});
