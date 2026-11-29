import { describe, expect, it } from 'vitest';
import type { BreedColorSwatch } from '@shinuan/contracts';
import {
  COLOR_DELTA_LIMIT,
  GeneticsError,
  adjustHexHsl,
  formatRgbHex,
  generateColorParams,
  hslToRgb,
  interpolateHexRgb,
  parseHexRgb,
  rgbToHsl,
  roundDelta,
} from '../src/index';
import { V1_CONFIG, sequenceRng } from './helpers';

const HEX_UPPER = /^#[0-9A-F]{6}$/;

function expectGeneticsError(fn: () => unknown, code: string): void {
  try {
    fn();
    expect.unreachable();
  } catch (error) {
    expect(error).toBeInstanceOf(GeneticsError);
    expect((error as GeneticsError).code).toBe(code);
  }
}

describe('HEX 解析與格式化', () => {
  it('parses lower / upper case and formats as upper case', () => {
    expect(parseHexRgb('#e68a3e')).toEqual({ r: 0xe6, g: 0x8a, b: 0x3e });
    expect(formatRgbHex({ r: 0xe6, g: 0x8a, b: 0x3e })).toBe('#E68A3E');
    expect(formatRgbHex({ r: 0, g: 5, b: 255 })).toBe('#0005FF');
  });

  it.each(['E68A3E', '#E68A3', '#GGGGGG', '#E68A3E0', '', 42])('rejects %j', (hex) => {
    expectGeneticsError(() => parseHexRgb(hex as string), 'INVALID_HEX_COLOR');
  });

  it('rejects out-of-range channels', () => {
    expectGeneticsError(() => formatRgbHex({ r: 256, g: 0, b: 0 }), 'INVALID_HEX_COLOR');
    expectGeneticsError(() => formatRgbHex({ r: 1.5, g: 0, b: 0 }), 'INVALID_HEX_COLOR');
  });
});

describe('RGB <-> HSL（W3C）', () => {
  it('converts primaries', () => {
    expect(rgbToHsl({ r: 255, g: 0, b: 0 })).toEqual({ h: 0, s: 1, l: 0.5 });
    expect(rgbToHsl({ r: 0, g: 255, b: 0 })).toEqual({ h: 120, s: 1, l: 0.5 });
    expect(rgbToHsl({ r: 0, g: 0, b: 255 })).toEqual({ h: 240, s: 1, l: 0.5 });
  });

  it('treats grays as achromatic (h = 0, s = 0)', () => {
    const hsl = rgbToHsl({ r: 0x2b, g: 0x2b, b: 0x2b });
    expect(hsl.h).toBe(0);
    expect(hsl.s).toBe(0);
  });

  it('round-trips every palette color in v1 content exactly', () => {
    const hexes = new Set<string>();
    for (const breed of V1_CONFIG.breeds.breeds) {
      for (const swatch of breed.colorPalette) {
        if (swatch.primary.kind === 'single') hexes.add(swatch.primary.hex);
        else {
          hexes.add(swatch.primary.fromHex);
          hexes.add(swatch.primary.toHex);
        }
        if (swatch.secondaryHex !== null) hexes.add(swatch.secondaryHex);
      }
    }
    for (const hex of hexes) {
      expect(formatRgbHex(hslToRgb(rgbToHsl(parseHexRgb(hex))))).toBe(hex.toUpperCase());
    }
  });
});

describe('區間色 RGB 線性插值', () => {
  it('returns endpoints and rounds per channel', () => {
    expect(interpolateHexRgb('#E68A3E', '#F5C284', 0)).toBe('#E68A3E');
    expect(interpolateHexRgb('#000000', '#FFFFFF', 0.5)).toBe('#808080');
    expect(interpolateHexRgb('#000000', '#FFFFFF', 0.9999999)).toBe('#FFFFFF');
    expect(interpolateHexRgb('#6C7680', '#8C96A0', 0.25)).toBe('#747E88');
  });
});

describe('roundDelta', () => {
  it('rounds to 4 decimals, clamps to ±0.08 and normalizes -0', () => {
    expect(roundDelta(0.012345)).toBe(0.0123);
    expect(roundDelta(-0.012367)).toBe(-0.0124);
    expect(roundDelta(0.123)).toBe(0.08);
    expect(roundDelta(-0.5)).toBe(-0.08);
    expect(Object.is(roundDelta(-0.00001), 0)).toBe(true);
    expect(Object.is(roundDelta(-0), 0)).toBe(true);
  });
});

describe('adjustHexHsl 無彩色保護', () => {
  it.each(['#2B2B2B', '#F8F8F8', '#333333'])('%s stays gray under saturation delta', (hex) => {
    const out = adjustHexHsl(hex, 0, 0.08);
    const rgb = parseHexRgb(out);
    expect(rgb.r).toBe(rgb.g);
    expect(rgb.g).toBe(rgb.b);
    expect(out).toBe(hex);
  });

  it('applies lightness to gray without introducing hue', () => {
    const out = adjustHexHsl('#2B2B2B', 0.05, -0.08);
    const rgb = parseHexRgb(out);
    expect(rgb.r === rgb.g && rgb.g === rgb.b).toBe(true);
    expect(rgb.r).toBeGreaterThan(0x2b);
  });

  it('applies both deltas to chromatic colors and clamps lightness to [0, 1]', () => {
    expect(adjustHexHsl('#D97236', 0, 0)).toBe('#D97236');
    const brighter = rgbToHsl(parseHexRgb(adjustHexHsl('#D97236', 0.08, 0)));
    expect(brighter.l).toBeGreaterThan(rgbToHsl(parseHexRgb('#D97236')).l);
    expect(adjustHexHsl('#FAF5EE', 0.08, 0)).toBe('#FFFFFF');
  });
});

describe('generateColorParams（步驟 4 第 3～5 點亂數消耗）', () => {
  const single: BreedColorSwatch = { primary: { kind: 'single', hex: '#D98245' }, secondaryHex: '#333333' };
  const range: BreedColorSwatch = {
    primary: { kind: 'range', fromHex: '#E68A3E', toHex: '#F5C284' },
    secondaryHex: null,
  };

  it('single swatch consumes exactly 2 values (lightness then saturation)', () => {
    const rng = sequenceRng([0.5, 0.5]);
    const params = generateColorParams(single, rng);
    expect(rng.consumed).toBe(2);
    expect(params).toEqual({ primaryHex: '#D98245', secondaryHex: '#333333', lightnessDelta: 0, saturationDelta: 0 });
  });

  it('range swatch consumes exactly 3 values (t, lightness, saturation)', () => {
    const rng = sequenceRng([0, 0, 0.999999]);
    const params = generateColorParams(range, rng);
    expect(rng.consumed).toBe(3);
    expect(params.lightnessDelta).toBe(-0.08);
    expect(params.saturationDelta).toBe(0.08);
    expect(params.secondaryHex).toBeNull();
    expect(params.primaryHex).toMatch(HEX_UPPER);
  });

  it('applies the same deltas to secondaryHex (gray secondary stays gray)', () => {
    const params = generateColorParams(single, sequenceRng([0.75, 0.1]));
    expect(params.lightnessDelta).toBe(0.04);
    expect(params.saturationDelta).toBe(-0.064);
    expect(params.secondaryHex).toBe(adjustHexHsl('#333333', 0.04, -0.064));
    const rgb = parseHexRgb(params.secondaryHex!);
    expect(rgb.r === rgb.g && rgb.g === rgb.b).toBe(true);
  });

  it('keeps deltas within ±COLOR_DELTA_LIMIT for extreme random values', () => {
    for (const v of [0, 1e-12, 0.5, 0.99999999999]) {
      const params = generateColorParams(single, sequenceRng([v, v]));
      expect(Math.abs(params.lightnessDelta)).toBeLessThanOrEqual(COLOR_DELTA_LIMIT);
      expect(Math.abs(params.saturationDelta)).toBeLessThanOrEqual(COLOR_DELTA_LIMIT);
    }
  });

  it('fails closed on invalid swatch HEX', () => {
    const bad: BreedColorSwatch = { primary: { kind: 'single', hex: '#XYZXYZ' }, secondaryHex: null };
    expectGeneticsError(() => generateColorParams(bad, sequenceRng([0.5, 0.5])), 'INVALID_HEX_COLOR');
  });
});
