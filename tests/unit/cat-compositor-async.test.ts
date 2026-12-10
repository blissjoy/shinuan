/**
 * SHINUAN-VS-ANDROID-PERF-03（Refs #190）D16：createCatCompositorAsync 與同步版等價性。
 * 夾具做法比照 tests/unit/cat-compositor.test.ts 之合成素材池（8×8 確定性 LCG）。
 */
import { describe, expect, it } from 'vitest';
import type { PetAppearance } from '../../packages/contracts/src/index';
import {
  SLOT_NAMES,
  createCatCompositor,
  createCatCompositorAsync,
  type CatAssetPool,
  type CatCompositor,
  type RgbaImage,
} from '../../packages/cat-compositor/src/index';

/** 預建步驟數：基準帶毛 9 + chest_ruff 1 + eye_socket_L/R 2 + eye_iris／nose／paw_pad 3。 */
const PREBUILD_STEPS = 15;

const SIZE = 8;
const silent = (): void => {};

function lcg(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

function image(fn: (p: number) => [number, number, number, number]): RgbaImage {
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let p = 0; p < SIZE * SIZE; p++) data.set(fn(p), p * 4);
  return { width: SIZE, height: SIZE, data };
}

function furImage(seed: number): RgbaImage {
  const r = lcg(seed);
  return image((p) => {
    if (p < 4) return [0, 0, 0, 0];
    const L = 148 + Math.floor(r() * 93);
    const a = p % 7 === 0 ? 1 + Math.floor(r() * 254) : 255;
    return [L, L, L, a];
  });
}

function lineImage(seed: number, color: [number, number, number] = [0x3a, 0x28, 0x1e]): RgbaImage {
  const r = lcg(seed);
  return image((p) => {
    const k = p % 5;
    if (k === 0) return [color[0], color[1], color[2], 255];
    if (k === 1) return [color[0], color[1], color[2], 1 + Math.floor(r() * 254)];
    if (p < 4) return [color[0], color[1], color[2], 128];
    return [0, 0, 0, 0];
  });
}

function maskImage(seed: number): RgbaImage {
  const r = lcg(seed);
  return image(() => {
    const a = r() < 0.25 ? 0 : Math.floor(r() * 256);
    return [255, 255, 255, a];
  });
}

function seedOf(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/** 基準素材池＋非基準變體（square_muzzle 頭、fluffy_plume 尾）。 */
function syntheticPool(): CatAssetPool {
  const layers = new Map<string, RgbaImage>();
  const furPart = (part: string, variant: string, seed: number) => {
    layers.set(`${part}__${variant}__fur_base`, furImage(seed));
    layers.set(`${part}__${variant}__linework`, lineImage(seed + 1000));
  };
  furPart('head', 'flat_face', 1);
  furPart('ear_L', 'small_round', 2);
  furPart('ear_R', 'small_round', 3);
  furPart('body_torso', 'chubby', 4);
  furPart('chest_ruff', 'fluffy', 5);
  furPart('arm_L', 'standard', 6);
  furPart('arm_R', 'standard', 7);
  furPart('leg_L', 'standard', 8);
  furPart('leg_R', 'standard', 9);
  furPart('tail', 'short_bobtail', 10);
  furPart('head', 'square_muzzle', 31);
  furPart('tail', 'fluffy_plume', 32);
  for (const m of ['colorpoint', 'tabby_mackerel', 'bicolor_tuxedo', 'calico_patch_a', 'calico_patch_b', 'starry_rare']) {
    layers.set(`head__flat_face__mask_${m}`, maskImage(seedOf(`head_${m}`)));
    layers.set(`head__square_muzzle__mask_${m}`, maskImage(seedOf(`sq_${m}`)));
  }
  for (const m of ['tabby_mackerel', 'bicolor_tuxedo', 'calico_patch_a', 'calico_patch_b', 'starry_rare']) {
    layers.set(`body_torso__chubby__mask_${m}`, maskImage(seedOf(`body_${m}`)));
  }
  layers.set('eye_socket_L__big_round__linework', lineImage(21, [0xfb, 0xf9, 0xf5]));
  layers.set('eye_socket_R__big_round__linework', lineImage(22, [0xfb, 0xf9, 0xf5]));
  layers.set('eye_iris__standard__base', furImage(23));
  layers.set(
    'eye_iris__standard__pupil_highlight',
    image((p) => (p % 6 === 0 ? [255, 255, 255, 255] : p % 6 === 1 ? [0x1f, 0x19, 0x16, 255] : p % 6 === 2 ? [255, 255, 255, 90] : [0, 0, 0, 0])),
  );
  layers.set('nose__standard__base', furImage(24));
  layers.set('nose__standard__linework', lineImage(25));
  layers.set('paw_pad__standard__base', furImage(26));
  layers.set('paw_pad__standard__mottle_mask', maskImage(27));
  return { resolution: 512, layers };
}

function appearance(overrides: Partial<PetAppearance> = {}, color: Partial<PetAppearance['colorParams']> = {}): PetAppearance {
  return {
    head: 'flat_face',
    ears: 'small_round',
    eyes: 'big_round',
    pupilColor: 'amber',
    coatPattern: 'solid',
    tail: 'short_bobtail',
    body: 'chubby',
    ...overrides,
    colorParams: { primaryHex: '#E89246', secondaryHex: '#5C3D2E', lightnessDelta: 0, saturationDelta: 0, ...color },
  } as PetAppearance;
}

const APPEARANCES: ReadonlyArray<[string, PetAppearance]> = [
  ['測試貓基準', appearance()],
  ['非基準 1：square_muzzle＋tabby_mackerel', appearance({ head: 'square_muzzle', coatPattern: 'tabby_mackerel' })],
  [
    '非基準 2：fluffy_plume 長毛＋calico',
    appearance({ tail: 'fluffy_plume', coatPattern: 'calico', pupilColor: 'sapphire' }, {
      primaryHex: '#D7C2A8',
      secondaryHex: '#2B2B2B',
    }),
  ],
];

function snapshot(c: CatCompositor, a: PetAppearance) {
  const parts = c.composeCatParts(a);
  return {
    cacheKey: parts.cacheKey,
    variants: parts.variants,
    resolved: parts.resolved,
    warnings: parts.warnings.map((w) => w.code),
    slots: SLOT_NAMES.map((s) => [s, parts.slots[s].width, parts.slots[s].height, Buffer.from(parts.slots[s].data).toString('hex')]),
  };
}

describe('createCatCompositorAsync（D16）', () => {
  it('同一素材池下，同步版與非同步版 composeCatParts 輸出逐位元組相同', async () => {
    const pool = syntheticPool();
    const sync = createCatCompositor(pool, { onWarning: silent });
    const asyncC = await createCatCompositorAsync(pool, { onWarning: silent }, () => Promise.resolve());
    expect(asyncC.resolution).toBe(sync.resolution);
    for (const [, a] of APPEARANCES) {
      expect(snapshot(asyncC, a)).toEqual(snapshot(sync, a));
    }
    // 非基準變體確實未回退（確保比較涵蓋非基準素材）
    expect(sync.composeCatParts(APPEARANCES[1]![1]).variants.head).toBe('square_muzzle');
    expect(sync.composeCatParts(APPEARANCES[2]![1]).variants.tail).toBe('fluffy_plume');
  });

  it('yieldFn 呼叫次數等於預建步驟數，且於回傳前全數 await 完畢', async () => {
    let calls = 0;
    let settled = 0;
    const c = await createCatCompositorAsync(syntheticPool(), { onWarning: silent }, async () => {
      calls++;
      await Promise.resolve();
      settled++;
    });
    expect(calls).toBe(PREBUILD_STEPS);
    expect(settled).toBe(PREBUILD_STEPS);
    expect(c.getStats()).toEqual({ composeCount: 0, cacheHits: 0, cacheSize: 0 });
  });

  it('缺少基準必要圖層時兩版皆拋錯（非同步版為 rejected promise）', async () => {
    const layers = new Map(syntheticPool().layers);
    layers.delete('head__flat_face__linework');
    const broken: CatAssetPool = { resolution: 512, layers };
    expect(() => createCatCompositor(broken, { onWarning: silent })).toThrow(/head__flat_face__linework/);
    const p = createCatCompositorAsync(broken, { onWarning: silent }, () => Promise.resolve());
    expect(p).toBeInstanceOf(Promise);
    await expect(p).rejects.toThrow(/head__flat_face__linework/);

    const layers2 = new Map(syntheticPool().layers);
    layers2.delete('paw_pad__standard__base');
    const broken2: CatAssetPool = { resolution: 512, layers: layers2 };
    expect(() => createCatCompositor(broken2, { onWarning: silent })).toThrow(/paw_pad__standard__base/);
    await expect(createCatCompositorAsync(broken2, { onWarning: silent }, () => Promise.resolve())).rejects.toThrow(
      /paw_pad__standard__base/,
    );
  });
});
