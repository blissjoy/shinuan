// SHINUAN-B1-02｜3 層動態預合成器單元測試（PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §1.1、§2.1～§2.3、§3.1）。
// 本檔以程式合成之小尺寸「測試夾具」驗證演算法與契約；真實 50 張母片實測見
// tests/integration/cat-compositor-assets.test.ts。

import { bobtailExpectedPool } from './bobtail-expected';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { CoatPatternTrait, PetAppearance, PupilColorTrait } from '../../packages/contracts/src/index';
import { COAT_PATTERN_TRAITS, PUPIL_COLOR_TRAITS } from '../../packages/contracts/src/index';
import {
  BASELINE_VARIANTS,
  COMPOSITOR_VERSION,
  DEFAULT_NOSE_PINK,
  DEFAULT_NOSE_SEAL,
  IRIS_COLOR_TABLE,
  PATTERN_APPLICABLE_PARTS,
  PATTERN_STRENGTH,
  SLOT_NAMES,
  buildCacheKeyPayload,
  buildTintPlan,
  canonicalJson,
  composeStaticWidgetSnapshot,
  computeCacheKey,
  createCatAssetPool,
  createCatCompositor,
  deriveDefaultCoatLength,
  downsampleHalf,
  isCompositorLayerName,
  parseLayerName,
  resolveVisualOptions,
  sha256Hex,
  sha256Utf8,
  utf8Encode,
  type CatAssetPool,
  type CompositorWarning,
  type RgbaImage,
  type SlotName,
} from '../../packages/cat-compositor/src/index';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));

// ---------------------------------------------------------------------------
// 測試夾具
// ---------------------------------------------------------------------------

const SIZE = 8;

/** 確定性 LCG（測試夾具用，非遊戲邏輯）。 */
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

/** 灰階毛底：前 4 像素全透明、其餘含 0 < a < 255 羽化邊與 L ∈ [148, 240]。 */
function furImage(seed: number): RgbaImage {
  const r = lcg(seed);
  return image((p) => {
    if (p < 4) return [0, 0, 0, 0];
    const L = 148 + Math.floor(r() * 93);
    const a = p % 7 === 0 ? 1 + Math.floor(r() * 254) : 255;
    return [L, L, L, a];
  });
}

/** 線稿：含完全不透明核心、半透明羽化與全透明；部分像素位於毛底外（p < 4）。 */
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

/** 遮罩：所有像素（含毛底外）皆可能非零，用以驗證嚴格裁切於 a_fur > 0。 */
function maskImage(seed: number): RgbaImage {
  const r = lcg(seed);
  return image(() => {
    const a = r() < 0.25 ? 0 : Math.floor(r() * 256);
    return [255, 255, 255, a];
  });
}

/** 依名稱產生互異種子（避免同長度遮罩名稱得到相同夾具）。 */
function seedOf(name: string): number {
  let h = 2166136261;
  for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619) >>> 0;
  return h;
}

function syntheticPool(extra: Record<string, RgbaImage> = {}): CatAssetPool {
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
  for (const m of ['colorpoint', 'tabby_mackerel', 'bicolor_tuxedo', 'calico_patch_a', 'calico_patch_b', 'starry_rare']) {
    layers.set(`head__flat_face__mask_${m}`, maskImage(seedOf(`head_${m}`)));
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
  for (const [k, v] of Object.entries(extra)) layers.set(k, v);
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
  };
}

const silent = (): void => undefined;

// ---------------------------------------------------------------------------
// 獨立浮點參考實作（逐字依 §2.2 公式，不共用被測程式碼）
// ---------------------------------------------------------------------------

type V3 = [number, number, number];
const hexV = (hex: string): V3 => {
  const v = parseInt(hex.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const shadeOf = (L: number): number => Math.min(Math.max(L / 0.88, 0), 1);

function refLayer2(
  pattern: CoatPatternTrait,
  shade: number,
  primary: V3,
  secondary: V3 | null,
  maskOf: (layer: string) => number | null,
): V3 {
  const cOut = mul(primary, shade);
  const m = (layer: string) => maskOf(layer);
  switch (pattern) {
    case 'solid':
      return cOut;
    case 'colorpoint': {
      const a = m('mask_colorpoint');
      return a === null ? cOut : lerp(cOut, mul(secondary ?? primary, shade), a * 0.85);
    }
    case 'tabby_mackerel': {
      const a = m('mask_tabby_mackerel');
      return a === null ? cOut : lerp(cOut, mul(secondary ?? mul(primary, 0.72), shade), a * 0.78);
    }
    case 'bicolor_tuxedo': {
      const a = m('mask_bicolor_tuxedo');
      return a === null ? cOut : lerp(cOut, mul(hexV('#FAF6F0'), shade), a * 0.95);
    }
    case 'calico': {
      const a = m('mask_calico_patch_a');
      const b = m('mask_calico_patch_b');
      if (a === null && b === null) return cOut;
      const w = mul(hexV('#FAF6F0'), shade);
      const ca = mul(primary, shade);
      const cb = mul(secondary ?? hexV('#2E2E2E'), shade);
      return lerp(lerp(w, ca, (a ?? 0) * 0.92), cb, (b ?? 0) * 0.92);
    }
    case 'tortoiseshell': {
      const b = m('mask_calico_patch_b');
      return b === null ? cOut : lerp(cOut, mul(secondary ?? hexV('#2E2E2E'), shade), b * 0.88);
    }
    case 'starry_rare': {
      const a = m('mask_starry_rare');
      if (a === null) return cOut;
      const star = hexV('#FFF7DC');
      const screen: V3 = [1 - (1 - cOut[0]) * (1 - star[0]), 1 - (1 - cOut[1]) * (1 - star[1]), 1 - (1 - cOut[2]) * (1 - star[2])];
      return lerp(cOut, screen, a * 0.85);
    }
  }
}

/** §2.2 步驟 4 非預乘 SrcOver，輸出 8-bit RGBA（四捨五入）。 */
function refSrcOver(cLine: V3, aLine: number, cOut: V3, aFur: number): [number, number, number, number] {
  const aFinal = aLine + aFur * (1 - aLine);
  if (aFinal <= 0) return [0, 0, 0, 0];
  const c = [0, 1, 2].map((i) => (cLine[i]! * aLine + cOut[i]! * aFur * (1 - aLine)) / aFinal);
  return [Math.round(c[0]! * 255), Math.round(c[1]! * 255), Math.round(c[2]! * 255), Math.round(aFinal * 255)];
}

function refFurPart(
  pool: CatAssetPool,
  part: string,
  variant: string,
  pattern: CoatPatternTrait,
  primaryHex: string,
  secondaryHex: string | null,
  applicable: boolean,
): Uint8Array {
  const fur = pool.layers.get(`${part}__${variant}__fur_base`)!.data;
  const line = pool.layers.get(`${part}__${variant}__linework`)!.data;
  const out = new Uint8Array(fur.length);
  const primary = hexV(primaryHex);
  const secondary = secondaryHex === null ? null : hexV(secondaryHex);
  for (let o = 0; o < fur.length; o += 4) {
    const aFur = fur[o + 3]! / 255;
    const aLine = line[o + 3]! / 255;
    const shade = shadeOf(fur[o]! / 255);
    let cOut = mul(primary, shade);
    if (aFur > 0 && applicable) {
      cOut = refLayer2(pattern, shade, primary, secondary, (layer) => {
        const m = pool.layers.get(`${part}__${variant}__${layer}`);
        return m ? m.data[o + 3]! / 255 : null;
      });
    }
    out.set(refSrcOver([line[o]! / 255, line[o + 1]! / 255, line[o + 2]! / 255], aLine, cOut, aFur), o);
  }
  return out;
}

function maxDelta(a: Uint8Array, b: Uint8Array): number {
  let d = 0;
  for (let i = 0; i < a.length; i++) d = Math.max(d, Math.abs(a[i]! - b[i]!));
  return d;
}

// ---------------------------------------------------------------------------
// SHA-256 與 Canonical JSON
// ---------------------------------------------------------------------------

describe('SHA-256（純 TS）與 UTF-8', () => {
  const nodeSha = (s: string) => createHash('sha256').update(s, 'utf8').digest('hex');

  it('與 node:crypto 於各邊界長度與多語系字串完全一致', () => {
    const cases = ['', 'abc', '拾暖伴伴🐱', 'a'.repeat(55), 'a'.repeat(56), 'a'.repeat(63), 'a'.repeat(64), 'b'.repeat(1000)];
    for (const c of cases) expect(sha256Utf8(c)).toBe(nodeSha(c));
    expect(sha256Hex(new Uint8Array(0))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
  });

  it('UTF-8 編碼與 Buffer 一致，孤立代理項以 U+FFFD 取代', () => {
    for (const s of ['abc', 'é', '拾', '🐱', 'a\u{10FFFF}b']) expect(Array.from(utf8Encode(s))).toEqual(Array.from(Buffer.from(s, 'utf8')));
    expect(Array.from(utf8Encode('\ud800'))).toEqual([0xef, 0xbf, 0xbd]);
  });
});

describe('Canonical JSON（§2.3）', () => {
  it('鍵排序固定、與插入順序無關且無空白', () => {
    expect(canonicalJson({ b: 1, a: { d: [1, 'x'], c: true } })).toBe('{"a":{"c":true,"d":[1,"x"]},"b":1}');
    expect(canonicalJson({ a: { c: true, d: [1, 'x'] }, b: 1 })).toBe(canonicalJson({ b: 1, a: { d: [1, 'x'], c: true } }));
  });

  it('undefined 一律正規化為 null（欄位不省略）、-0 → 0', () => {
    expect(canonicalJson({ x: undefined, y: null })).toBe('{"x":null,"y":null}');
    expect(canonicalJson([undefined, -0])).toBe('[null,0]');
  });

  it('非有限數值與不支援型別拋錯', () => {
    expect(() => canonicalJson({ v: Number.NaN })).toThrow(TypeError);
    expect(() => canonicalJson({ v: Number.POSITIVE_INFINITY })).toThrow(TypeError);
    expect(() => canonicalJson({ v: () => 1 })).toThrow(TypeError);
  });
});

// ---------------------------------------------------------------------------
// §1.1 向下相容回退與快取鍵
// ---------------------------------------------------------------------------

describe('§1.1 向下相容預設回退', () => {
  it('coatLength：large_fluffy／giant_fluffy／fluffy_plume → long，其餘 short', () => {
    expect(deriveDefaultCoatLength(appearance({ body: 'large_fluffy' }))).toBe('long');
    expect(deriveDefaultCoatLength(appearance({ body: 'giant_fluffy' }))).toBe('long');
    expect(deriveDefaultCoatLength(appearance({ tail: 'fluffy_plume' }))).toBe('long');
    for (const body of ['normal', 'chubby', 'short_legs'] as const) {
      expect(deriveDefaultCoatLength(appearance({ body, tail: 'short_bobtail' }))).toBe('short');
    }
    expect(resolveVisualOptions(appearance({ body: 'giant_fluffy' }), { coatLength: 'short' }).coatLength).toBe('short');
  });

  it('noseColor：colorpoint → default_seal，其餘 default_pink；pawPadColor 沿用 noseColor', () => {
    const cp = resolveVisualOptions(appearance({ coatPattern: 'colorpoint' }));
    expect(cp.noseColor).toEqual({ ...DEFAULT_NOSE_SEAL });
    expect(cp.pawPadColor).toEqual({ id: 'default_seal', hex: '#4A3728', secondaryHex: null });
    for (const pattern of COAT_PATTERN_TRAITS.filter((p) => p !== 'colorpoint')) {
      expect(resolveVisualOptions(appearance({ coatPattern: pattern })).noseColor).toEqual({ ...DEFAULT_NOSE_PINK });
    }
  });

  it('secondaryHex 省略（undefined）一律正規化為 null；花鼻之 secondaryHex 由肉球沿用', () => {
    const r1 = resolveVisualOptions(appearance(), { noseColor: { id: 'n', hex: '#112233' } });
    expect(r1.noseColor).toEqual({ id: 'n', hex: '#112233', secondaryHex: null });
    expect(r1.pawPadColor).toEqual({ id: 'n', hex: '#112233', secondaryHex: null });
    const r2 = resolveVisualOptions(appearance(), { noseColor: { id: 'm', hex: '#112233', secondaryHex: '#445566' } });
    expect(r2.pawPadColor).toEqual({ id: 'm', hex: '#112233', secondaryHex: '#445566' });
    const r3 = resolveVisualOptions(appearance(), { pawPadColor: { id: 'p', hex: '#ABCDEF', secondaryHex: undefined } });
    expect(r3.pawPadColor).toEqual({ id: 'p', hex: '#ABCDEF', secondaryHex: null });
  });

  it('非法 coatLength／coatPattern／pupilColor 記錄警告並確定性回退，不拋例外', () => {
    const bad = appearance({ coatPattern: 'leopard' as CoatPatternTrait, pupilColor: 'violet' as PupilColorTrait });
    const r = resolveVisualOptions(bad, { coatLength: 'medium' as 'short' });
    expect(r.coatPattern).toBe('solid');
    expect(r.pupilColor).toBe('amber');
    expect(r.coatLength).toBe('short');
    expect(r.warnings.map((w) => w.code).sort()).toEqual(['invalid_coat_length', 'unknown_coat_pattern', 'unknown_pupil_color']);
  });
});

describe('§2.3 確定性快取鍵', () => {
  it('= sha256(canonicalJson({ appearance, coatLength, noseColor, pawPadColor, compositorVersion: "v1" }))', () => {
    const app = appearance();
    const resolved = resolveVisualOptions(app);
    const payload = buildCacheKeyPayload(app, resolved) as Record<string, unknown>;
    expect(Object.keys(payload).sort()).toEqual(['appearance', 'coatLength', 'compositorVersion', 'noseColor', 'pawPadColor']);
    expect(payload['compositorVersion']).toBe(COMPOSITOR_VERSION);
    const expected = createHash('sha256').update(canonicalJson(payload), 'utf8').digest('hex');
    expect(computeCacheKey(app)).toBe(expected);
    expect(computeCacheKey(app)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('鍵序無關、undefined ≡ null、省略選配 ≡ 明示預設值', () => {
    const a = appearance();
    const reordered = JSON.parse(JSON.stringify({ colorParams: { saturationDelta: 0, lightnessDelta: 0, secondaryHex: '#5C3D2E', primaryHex: '#E89246' }, body: 'chubby', tail: 'short_bobtail', coatPattern: 'solid', pupilColor: 'amber', eyes: 'big_round', ears: 'small_round', head: 'flat_face' })) as PetAppearance;
    expect(computeCacheKey(reordered)).toBe(computeCacheKey(a));
    expect(computeCacheKey(a, { noseColor: { id: 'default_pink', hex: '#D98E88' } })).toBe(computeCacheKey(a));
    expect(computeCacheKey(a, { noseColor: { id: 'default_pink', hex: '#D98E88', secondaryHex: undefined } })).toBe(computeCacheKey(a));
    expect(computeCacheKey(a, { coatLength: 'short' })).toBe(computeCacheKey(a));
  });

  it('任何外觀或選配差異產生不同鍵（含 lightnessDelta 之原樣保留）', () => {
    const base = computeCacheKey(appearance());
    expect(computeCacheKey(appearance({}, { lightnessDelta: 0.01 }))).not.toBe(base);
    expect(computeCacheKey(appearance({}, { primaryHex: '#E89247' }))).not.toBe(base);
    expect(computeCacheKey(appearance(), { coatLength: 'long' })).not.toBe(base);
    expect(computeCacheKey(appearance(), { pawPadColor: { id: 'x', hex: '#D98E88' } })).not.toBe(base);
  });
});

// ---------------------------------------------------------------------------
// §2.2 像素公式（合成夾具）
// ---------------------------------------------------------------------------

describe('§2.2 A 帶毛零件 3 層合成（夾具 vs 獨立浮點參考 ΔRGB ≤ 1）', () => {
  const pool = syntheticPool({ body_torso__chubby__mask_colorpoint: maskImage(999) });
  const compositor = createCatCompositor(pool, { onWarning: silent });
  const furSlots: Array<[SlotName, string, string]> = [
    ['slot_head', 'head', 'flat_face'],
    ['slot_ear_L', 'ear_L', 'small_round'],
    ['slot_ear_R', 'ear_R', 'small_round'],
    ['slot_body_torso', 'body_torso', 'chubby'],
    ['slot_arm_L', 'arm_L', 'standard'],
    ['slot_arm_R', 'arm_R', 'standard'],
    ['slot_leg_L', 'leg_L', 'standard'],
    ['slot_leg_R', 'leg_R', 'standard'],
    ['slot_tail', 'tail', 'short_bobtail'],
  ];

  const expected = bobtailExpectedPool(pool);
  for (const pattern of COAT_PATTERN_TRAITS) {
    for (const secondaryHex of ['#5C3D2E', null] as const) {
      it(`${pattern}（secondaryHex=${String(secondaryHex)}）全部帶毛槽位符合公式與適用零件表`, () => {
        const parts = compositor.composeCatParts(appearance({ coatPattern: pattern }, { secondaryHex }));
        for (const [slot, part, variant] of furSlots) {
          const applicable = (PATTERN_APPLICABLE_PARTS[pattern] as readonly string[]).includes(part);
          const ref = refFurPart(expected, part, variant, pattern, '#E89246', secondaryHex, applicable);
          expect(maxDelta(parts.slots[slot].data, ref), `${pattern}/${slot}`).toBeLessThanOrEqual(1);
        }
      });
    }
  }

  it('非適用零件即使存在遮罩亦不套用（colorpoint 不作用於 body_torso）', () => {
    const cp = compositor.composeCatParts(appearance({ coatPattern: 'colorpoint' }, { secondaryHex: '#000000' }));
    const solid = compositor.composeCatParts(appearance({ coatPattern: 'solid' }, { secondaryHex: '#000000' }));
    expect(Array.from(cp.slots.slot_body_torso.data)).toEqual(Array.from(solid.slots.slot_body_torso.data));
    expect(Array.from(cp.slots.slot_head.data)).not.toEqual(Array.from(solid.slots.slot_head.data));
  });

  it('遮罩嚴格裁切於 a_fur > 0：毛底全透明像素之輸出與花色無關（僅線稿）', () => {
    const fur = pool.layers.get('head__flat_face__fur_base')!.data;
    const line = pool.layers.get('head__flat_face__linework')!.data;
    for (const pattern of COAT_PATTERN_TRAITS) {
      const out = compositor.composeCatParts(appearance({ coatPattern: pattern })).slots.slot_head.data;
      for (let o = 0; o < fur.length; o += 4) {
        if (fur[o + 3] !== 0) continue;
        const expected = line[o + 3] === 0 ? [0, 0, 0, 0] : Array.from(line.subarray(o, o + 4));
        expect(Array.from(out.subarray(o, o + 4))).toEqual(expected);
      }
    }
  });

  it('線稿 a_line = 255 像素恆等於線稿原色（永不染色）', () => {
    const line = pool.layers.get('head__flat_face__linework')!.data;
    for (const hex of ['#F7E2BC', '#5C3D2E', '#9EABB8']) {
      const out = compositor.composeCatParts(appearance({ coatPattern: 'calico' }, { primaryHex: hex })).slots.slot_head.data;
      for (let o = 0; o < line.length; o += 4) {
        if (line[o + 3] === 255) expect(Array.from(out.subarray(o, o + 4))).toEqual(Array.from(line.subarray(o, o + 4)));
      }
    }
  });

  it('未提供專屬遮罩之適用零件安全略過 Layer 2（例：colorpoint 之 ear／arm）', () => {
    const cp = compositor.composeCatParts(appearance({ coatPattern: 'colorpoint' }));
    const solid = compositor.composeCatParts(appearance({ coatPattern: 'solid' }));
    for (const slot of ['slot_ear_L', 'slot_arm_L', 'slot_leg_R', 'slot_tail'] as const) {
      expect(Array.from(cp.slots[slot].data)).toEqual(Array.from(solid.slots[slot].data));
    }
  });

  it('嚴禁二次疊加 lightnessDelta／saturationDelta：像素完全相同', () => {
    const a = compositor.composeCatParts(appearance({ coatPattern: 'tabby_mackerel' }));
    const b = compositor.composeCatParts(appearance({ coatPattern: 'tabby_mackerel' }, { lightnessDelta: 0.08, saturationDelta: -0.08 }));
    expect(a.cacheKey).not.toBe(b.cacheKey);
    for (const slot of SLOT_NAMES) expect(Array.from(b.slots[slot].data)).toEqual(Array.from(a.slots[slot].data));
  });

  it('夾具遮罩彼此互異（三花 patch_a ≠ patch_b）', () => {
    const a = pool.layers.get('head__flat_face__mask_calico_patch_a')!.data;
    const b = pool.layers.get('head__flat_face__mask_calico_patch_b')!.data;
    expect(maxDelta(a, b)).toBeGreaterThan(100);
  });

  it('PATTERN_STRENGTH 與規格原文一致', () => {
    expect(PATTERN_STRENGTH).toEqual({
      colorpoint: 0.85,
      tabby_mackerel: 0.78,
      bicolor_tuxedo: 0.95,
      calico: 0.92,
      tortoiseshell: 0.88,
      starry_rare: 0.85,
    });
  });
});

describe('§2.2 B 五官專屬合成', () => {
  const pool = syntheticPool();
  const compositor = createCatCompositor(pool, { onWarning: silent });

  function refTint(baseKey: string, overlayKey: string | null, hex: string, second: { hex: string; maskKey: string } | null): Uint8Array {
    const base = pool.layers.get(baseKey)!.data;
    const overlay = overlayKey ? pool.layers.get(overlayKey)!.data : null;
    const out = new Uint8Array(base.length);
    for (let o = 0; o < base.length; o += 4) {
      const shade = shadeOf(base[o]! / 255);
      let c = mul(hexV(hex), shade);
      if (second && base[o + 3]! > 0) c = lerp(c, mul(hexV(second.hex), shade), pool.layers.get(second.maskKey)!.data[o + 3]! / 255);
      const aLine = overlay ? overlay[o + 3]! / 255 : 0;
      const cLine: V3 = overlay ? [overlay[o]! / 255, overlay[o + 1]! / 255, overlay[o + 2]! / 255] : [0, 0, 0];
      out.set(refSrcOver(cLine, aLine, c, base[o + 3]! / 255), o);
    }
    return out;
  }

  it('虹膜 5 色查表（含藍金異色瞳左藍右金）＋瞳孔高光 SrcOver，高光維持純白', () => {
    expect(IRIS_COLOR_TABLE.heterochromia_blue_gold).toEqual(['#5C95C9', '#D89438']);
    const hl = pool.layers.get('eye_iris__standard__pupil_highlight')!.data;
    for (const pupil of PUPIL_COLOR_TRAITS) {
      const parts = compositor.composeCatParts(appearance({ pupilColor: pupil }));
      const [left, right] = IRIS_COLOR_TABLE[pupil];
      const refL = refTint('eye_iris__standard__base', 'eye_iris__standard__pupil_highlight', left, null);
      const refR = refTint('eye_iris__standard__base', 'eye_iris__standard__pupil_highlight', right, null);
      expect(maxDelta(parts.slots.slot_eye_iris_L.data, refL)).toBeLessThanOrEqual(1);
      expect(maxDelta(parts.slots.slot_eye_iris_R.data, refR)).toBeLessThanOrEqual(1);
      for (let o = 0; o < hl.length; o += 4) {
        if (hl[o + 3] === 255 && hl[o] === 255) {
          expect(Array.from(parts.slots.slot_eye_iris_L.data.subarray(o, o + 4))).toEqual([255, 255, 255, 255]);
          expect(Array.from(parts.slots.slot_eye_iris_R.data.subarray(o, o + 4))).toEqual([255, 255, 255, 255]);
        }
      }
    }
  });

  it('鼻頭 hex × shade ＋ linework；鼻頭無專屬花斑遮罩時 secondaryHex 安全略過', () => {
    const nose = { id: 'n', hex: '#D98E88', secondaryHex: '#3B2A20' };
    const parts = compositor.composeCatParts(appearance(), { noseColor: nose });
    const ref = refTint('nose__standard__base', 'nose__standard__linework', '#D98E88', null);
    expect(maxDelta(parts.slots.slot_nose.data, ref)).toBeLessThanOrEqual(1);
  });

  it('肉球 hex × shade；花肉球依 paw_pad mottle_mask 混合 secondaryHex × shade，左右槽位獨立緩衝區', () => {
    const plain = compositor.composeCatParts(appearance(), { pawPadColor: { id: 'p', hex: '#D98E88' } });
    expect(maxDelta(plain.slots.slot_paw_pad_L.data, refTint('paw_pad__standard__base', null, '#D98E88', null))).toBeLessThanOrEqual(1);
    const mottled = compositor.composeCatParts(appearance(), { pawPadColor: { id: 'm', hex: '#D98E88', secondaryHex: '#3B2A20' } });
    const ref = refTint('paw_pad__standard__base', null, '#D98E88', { hex: '#3B2A20', maskKey: 'paw_pad__standard__mottle_mask' });
    expect(maxDelta(mottled.slots.slot_paw_pad_L.data, ref)).toBeLessThanOrEqual(1);
    expect(Array.from(mottled.slots.slot_paw_pad_R.data)).toEqual(Array.from(mottled.slots.slot_paw_pad_L.data));
    expect(mottled.slots.slot_paw_pad_R.data).not.toBe(mottled.slots.slot_paw_pad_L.data);
  });

  it('眼眶槽位為 linework 原樣（含眼白，不進入毛色管線）', () => {
    const parts = compositor.composeCatParts(appearance({}, { primaryHex: '#123456' }));
    expect(Array.from(parts.slots.slot_eye_socket_L.data)).toEqual(Array.from(pool.layers.get('eye_socket_L__big_round__linework')!.data));
    expect(Array.from(parts.slots.slot_eye_socket_R.data)).toEqual(Array.from(pool.layers.get('eye_socket_R__big_round__linework')!.data));
  });
});

// ---------------------------------------------------------------------------
// §3.1 槽位、§2.1 回退、快取
// ---------------------------------------------------------------------------

describe('§3.1 動態槽位與 §2.1 未知變體回退', () => {
  it('輸出槽位與 §3.1 鎖定命名完全一致（17 個）', () => {
    const parts = createCatCompositor(syntheticPool(), { onWarning: silent }).composeCatParts(appearance());
    expect(Object.keys(parts.slots)).toEqual([...SLOT_NAMES]);
    expect(SLOT_NAMES).toHaveLength(17);
  });

  it('slot_chest_ruff：短毛 1×1 全透明、長毛合成 chest_ruff', () => {
    const pool = syntheticPool();
    const c = createCatCompositor(pool, { onWarning: silent });
    const short = c.composeCatParts(appearance());
    expect(short.resolved.coatLength).toBe('short');
    expect(short.slots.slot_chest_ruff).toEqual({ width: 1, height: 1, data: new Uint8Array(4) });
    const long = c.composeCatParts(appearance({ tail: 'fluffy_plume' }));
    expect(long.resolved.coatLength).toBe('long');
    const ref = refFurPart(pool, 'chest_ruff', 'fluffy', 'solid', '#E89246', '#5C3D2E', false);
    expect(maxDelta(long.slots.slot_chest_ruff.data, ref)).toBeLessThanOrEqual(1);
  });

  it('尚未產圖之品種變體記錄警告並確定性回退至測試貓基準變體，不拋例外', () => {
    const warnings: CompositorWarning[] = [];
    const c = createCatCompositor(syntheticPool(), { onWarning: (w) => warnings.push(w) });
    const unknown = appearance({ head: 'square_muzzle', ears: 'folded_tip', eyes: 'almond', body: 'giant_fluffy', tail: 'kinked_kirin' });
    const parts = c.composeCatParts(unknown);
    expect(parts.variants).toEqual({ ...BASELINE_VARIANTS });
    expect(parts.warnings.filter((w) => w.code === 'variant_fallback').map((w) => w.field)).toEqual([
      'appearance.head',
      'appearance.ears',
      'appearance.eyes',
      'appearance.body',
      'appearance.tail',
    ]);
    expect(warnings).toEqual(parts.warnings);
    const baseline = c.composeCatParts(appearance());
    for (const slot of SLOT_NAMES.filter((s) => s !== 'slot_chest_ruff')) {
      expect(Array.from(parts.slots[slot].data)).toEqual(Array.from(baseline.slots[slot].data));
    }
    // giant_fluffy 仍依原始 body 推導長毛（§1.1）
    expect(parts.resolved.coatLength).toBe('long');
    // 完全非法字串亦安全回退
    expect(() => c.composeCatParts(appearance({ head: '???' as 'flat_face' }))).not.toThrow();
  });

  it('色碼格式非法時拋出 TypeError（輸入契約違反）', () => {
    const c = createCatCompositor(syntheticPool(), { onWarning: silent });
    expect(() => c.composeCatParts(appearance({}, { primaryHex: 'E89246' }))).toThrow(TypeError);
    expect(() => c.composeCatParts(appearance(), { noseColor: { id: 'x', hex: '#12345' } })).toThrow(TypeError);
  });

  it('資產池缺少基準必要圖層時於建立合成器（預載）階段即拋錯', () => {
    const pool = syntheticPool();
    const layers = new Map(pool.layers);
    layers.delete('head__flat_face__linework');
    expect(() => createCatCompositor({ resolution: 512, layers }, { onWarning: silent })).toThrow(/head__flat_face__linework/);
  });
});

describe('§2.3 快取命中 0 ms 重算', () => {
  it('相同 cacheKey 回傳同一結果物件且不重新合成；LRU 容量與停用', () => {
    const c = createCatCompositor(syntheticPool(), { onWarning: silent, cacheCapacity: 2 });
    const a1 = c.composeCatParts(appearance());
    const a2 = c.composeCatParts(JSON.parse(JSON.stringify(appearance())) as PetAppearance, { noseColor: { id: 'default_pink', hex: '#D98E88' } });
    expect(a2).toBe(a1);
    expect(c.getStats()).toEqual({ composeCount: 1, cacheHits: 1, cacheSize: 1 });
    c.composeCatParts(appearance({ pupilColor: 'emerald' }));
    c.composeCatParts(appearance({ pupilColor: 'copper' }));
    expect(c.getStats().cacheSize).toBe(2);
    expect(c.composeCatParts(appearance())).not.toBe(a1); // 已被 LRU 淘汰
    expect(c.getStats().composeCount).toBe(4);
    c.clearCache();
    expect(c.getStats().cacheSize).toBe(0);

    const noCache = createCatCompositor(syntheticPool(), { onWarning: silent, cacheCapacity: 0 });
    noCache.composeCatParts(appearance());
    noCache.composeCatParts(appearance());
    expect(noCache.getStats()).toEqual({ composeCount: 2, cacheHits: 0, cacheSize: 0 });
  });

  it('實例 computeCacheKey 與結果 cacheKey、模組 computeCacheKey 一致', () => {
    const c = createCatCompositor(syntheticPool(), { onWarning: silent });
    const app = appearance({ coatPattern: 'starry_rare' });
    expect(c.computeCacheKey(app)).toBe(c.composeCatParts(app).cacheKey);
    expect(c.computeCacheKey(app)).toBe(computeCacheKey(app));
  });
});

// ---------------------------------------------------------------------------
// 點陣工具、資產池、Widget 快照
// ---------------------------------------------------------------------------

describe('點陣工具與資產池', () => {
  it('downsampleHalf：預乘空間平均、灰階維持灰階、全透明為 0', () => {
    const src: RgbaImage = {
      width: 2,
      height: 2,
      data: Uint8Array.from([200, 200, 200, 255, 100, 100, 100, 85, 0, 0, 0, 0, 50, 50, 50, 170]),
    };
    const out = downsampleHalf(src);
    const sumA = 255 + 85 + 170;
    expect(Array.from(out.data)).toEqual([
      Math.round((200 * 255 + 100 * 85 + 50 * 170) / sumA),
      Math.round((200 * 255 + 100 * 85 + 50 * 170) / sumA),
      Math.round((200 * 255 + 100 * 85 + 50 * 170) / sumA),
      Math.round(sumA / 4),
    ]);
    expect(Array.from(downsampleHalf({ width: 2, height: 2, data: new Uint8Array(16) }).data)).toEqual([0, 0, 0, 0]);
  });

  it('createCatAssetPool：僅接受 1024×1024 母片、略過非預合成器圖層、512 模式降採樣', () => {
    const master: RgbaImage = { width: 1024, height: 1024, data: new Uint8Array(1024 * 1024 * 4).fill(255) };
    const pool = createCatAssetPool(
      [
        ['head__flat_face__fur_base', master],
        ['eyelid_expr__neutral__linework', master],
        ['ANCHOR_01_master_grayscale_cat', master],
      ],
      { resolution: 512 },
    );
    expect([...pool.layers.keys()]).toEqual(['head__flat_face__fur_base']);
    expect(pool.layers.get('head__flat_face__fur_base')!.width).toBe(512);
    const full = createCatAssetPool([['head__flat_face__fur_base', master]], { resolution: 1024 });
    expect(full.layers.get('head__flat_face__fur_base')!.data).not.toBe(master.data);
    expect(() => createCatAssetPool([['head__flat_face__fur_base', { width: 512, height: 512, data: new Uint8Array(512 * 512 * 4) }]])).toThrow(RangeError);
    expect(() => createCatAssetPool([], { resolution: 256 as 512 })).toThrow(RangeError);
  });

  it('圖層命名解析 <part_id>__<variant_id>__<layer>', () => {
    expect(parseLayerName('eye_socket_L__big_round__linework')).toEqual({ part: 'eye_socket_L', variant: 'big_round', layer: 'linework' });
    expect(parseLayerName('body_torso__chubby__mask_calico_patch_a')).toEqual({ part: 'body_torso', variant: 'chubby', layer: 'mask_calico_patch_a' });
    expect(parseLayerName('ANCHOR_01_master_grayscale_cat')).toBeNull();
    expect(isCompositorLayerName('paw_pad__standard__mottle_mask')).toBe(true);
    expect(isCompositorLayerName('whiskers__standard__linework')).toBe(false);
  });

  it('buildTintPlan：活動像素僅含 a_base > 0 且 a_overlay < 1，前段為無覆蓋像素', () => {
    const plan = buildTintPlan(furImage(1), lineImage(2), new Map());
    const fur = furImage(1).data;
    const line = lineImage(2).data;
    let expected = 0;
    let pure = 0;
    for (let o = 0; o < fur.length; o += 4) {
      if (fur[o + 3]! > 0 && line[o + 3]! < 255) {
        expected++;
        if (line[o + 3] === 0) pure++;
      }
    }
    expect(plan.offsets.length).toBe(expected);
    expect(plan.pureCount).toBe(pure);
    for (let j = 0; j < plan.pureCount; j++) expect(plan.weight[j]).toBe(1);
  });
});

describe('§2.3 iOS Widget 靜態組合快照', () => {
  const pool = syntheticPool();
  const parts = createCatCompositor(pool, { onWarning: silent }).composeCatParts(appearance());

  it('scale 1、整數位移時逐像素複製；依序 SrcOver 疊圖', () => {
    const snap = composeStaticWidgetSnapshot(parts.slots, { width: SIZE, height: SIZE, layers: [{ slot: 'slot_head', scale: 1, dx: 0, dy: 0 }] });
    const head = parts.slots.slot_head.data;
    for (let o = 0; o < head.length; o += 4) {
      if (head[o + 3] === 0) expect(snap.data[o + 3]).toBe(0);
      else expect(maxDelta(snap.data.subarray(o, o + 4), head.subarray(o, o + 4))).toBeLessThanOrEqual(1);
    }
    const stacked = composeStaticWidgetSnapshot(parts.slots, {
      width: SIZE,
      height: SIZE,
      layers: [
        { slot: 'slot_body_torso', scale: 1, dx: 0, dy: 0 },
        { slot: 'slot_head', scale: 1, dx: 0, dy: 0 },
      ],
    });
    for (let o = 0; o < head.length; o += 4) {
      if (head[o + 3] === 255) expect(maxDelta(stacked.data.subarray(o, o + 4), head.subarray(o, o + 4))).toBeLessThanOrEqual(1);
    }
  });

  it('縮放與位移：輸出尺寸固定、超出畫布裁切、不合法版面拋錯', () => {
    const snap = composeStaticWidgetSnapshot(parts.slots, { width: 4, height: 4, layers: [{ slot: 'slot_head', scale: 0.5, dx: 0, dy: 0 }] });
    expect(snap.width).toBe(4);
    expect(snap.data.length).toBe(64);
    const shifted = composeStaticWidgetSnapshot(parts.slots, { width: SIZE, height: SIZE, layers: [{ slot: 'slot_head', scale: 1, dx: SIZE, dy: 0 }] });
    expect(shifted.data.every((v) => v === 0)).toBe(true);
    expect(() => composeStaticWidgetSnapshot(parts.slots, { width: 0, height: 4, layers: [] })).toThrow(RangeError);
    expect(() => composeStaticWidgetSnapshot(parts.slots, { width: 4, height: 4, layers: [{ slot: 'slot_head', scale: 0, dx: 0, dy: 0 }] })).toThrow(RangeError);
  });

  it('建立合成器時提供版面則預合成同步輸出快照，並隨結果快取', () => {
    const layout = { width: SIZE, height: SIZE, layers: [{ slot: 'slot_head' as const, scale: 1, dx: 0, dy: 0 }] };
    const c = createCatCompositor(pool, { onWarning: silent, widgetSnapshotLayout: layout });
    const r = c.composeCatParts(appearance());
    expect(r.widgetSnapshot).not.toBeNull();
    expect(Array.from(r.widgetSnapshot!.data)).toEqual(Array.from(composeStaticWidgetSnapshot(r.slots, layout).data));
    expect(c.composeCatParts(appearance()).widgetSnapshot).toBe(r.widgetSnapshot);
    expect(parts.widgetSnapshot).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 核心純淨度（PO 決議 §2：核心模組零平台 I/O 依賴）
// ---------------------------------------------------------------------------

describe('cat-compositor 核心模組零平台 I/O 依賴', () => {
  it('除 node.ts／preview-cli.ts 外不得引用 node:*、pngjs、fs、process、window、document、Math.random、Date.now', () => {
    const dir = join(REPO_ROOT, 'packages', 'cat-compositor', 'src');
    const nodeOnly = new Set(['node.ts', 'preview-cli.ts']);
    const forbidden = [/from\s+['"]node:/, /from\s+['"]pngjs['"]/, /from\s+['"](fs|path)['"]/, /\bprocess\./, /\bwindow\./, /\bdocument\./, /Math\.random/, /Date\.now/, /\brequire\(/];
    const files = readdirSync(dir).filter((f) => f.endsWith('.ts'));
    expect(files.length).toBeGreaterThan(5);
    for (const f of files) {
      if (nodeOnly.has(f)) continue;
      const text = readFileSync(join(dir, f), 'utf8');
      for (const re of forbidden) expect(re.test(text), `${f} 含禁用樣式 ${re}`).toBe(false);
    }
  });

  it('package.json 不宣告任何外部依賴', () => {
    const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'packages', 'cat-compositor', 'package.json'), 'utf8')) as Record<string, unknown>;
    for (const field of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) expect(pkg[field]).toBeUndefined();
  });
});
