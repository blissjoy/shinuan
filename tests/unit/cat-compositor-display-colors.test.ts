// #391 裁定 M-391-4 方案 B：深色貓鼻頭的顯示色。開發自測不等於獨立 QA 驗收。

import { describe, expect, it } from 'vitest';
import type { PetAppearance } from '../../packages/contracts/src/index';
import {
  buildCacheKeyPayload,
  computeCacheKey,
  geneticCacheId,
  liftedNoseHex,
  resolveVisualOptions,
} from '../../packages/cat-compositor/src/index';
import { headTone } from '../../packages/cat-compositor/src/display-colors';

const colors = (primaryHex: string, secondaryHex: string | null = null): PetAppearance['colorParams'] => ({
  primaryHex,
  secondaryHex,
  lightnessDelta: 0,
  saturationDelta: 0,
});
const cat = (coatPattern: string, colorParams: PetAppearance['colorParams']): PetAppearance =>
  ({
    head: 'flat_face', ears: 'small_round', eyes: 'big_round', pupilColor: 'amber',
    coatPattern, tail: 'short_bobtail', body: 'chubby', colorParams,
  }) as PetAppearance;
const nose = (hex: string) => ({ id: 'n', hex, secondaryHex: null });

describe('深色貓的鼻頭顯示色', () => {
  // 案例與 PosePointTest.kt 的 noseCases 一致；null 表示沿用原色。
  it.each([
    ['黑', 'solid', '#2B2B2B', '#2E2E2E', '#2E2B2B', '#5D5757'],
    ['巧克力', 'solid', '#523A2C', '#3A2A20', '#5C4338', '#8A6454'],
    ['藍灰', 'solid', '#7C8690', '#5F6870', '#6E7782', null],
    ['橘', 'solid', '#DF7D38', '#A8572A', '#E89993', null],
    ['重點色（不啟用）', 'colorpoint', '#F0E2CE', '#5C3D2E', '#4A3728', null],
    ['燕尾（白口鼻）', 'bicolor_tuxedo', '#2B2B2B', '#FFFFFF', '#2E2B2B', null],
    ['三花（白口鼻）', 'calico', '#2B2B2B', '#DF7D38', '#2E2B2B', null],
  ])('%s', (_name, coat, primary, secondary, hex, expected) => {
    expect(liftedNoseHex(coat, colors(primary, secondary), hex)).toBe(expected);
  });

  it('深色貓的粉紅鼻已有足夠亮度差，不變', () => {
    expect(liftedNoseHex('solid', colors('#2B2B2B'), '#E89993')).toBeNull();
  });

  it('放大到頂仍不足時混入白色；純黑鼻頭也能提亮', () => {
    expect(liftedNoseHex('solid', colors('#000000'), '#000000')).toBe('#2D2D2D');
    // 純藍放大到頂的亮度只有 18.4，其餘由白色補足。
    expect(liftedNoseHex('solid', colors('#000000'), '#000020')).toBe('#1D1DFF');
  });
});

describe('快取識別', () => {
  const black = cat('solid', colors('#2B2B2B'));
  const light = cat('solid', colors('#DF7D38'));

  it('鼻頭有提亮時鍵值改變；遺傳鼻色仍保留在鍵值內', () => {
    const options = { noseColor: nose('#2E2B2B') };
    const payload = buildCacheKeyPayload(black, resolveVisualOptions(black, options));
    expect(payload).toMatchObject({ noseColor: { hex: '#2E2B2B' }, displayNoseHex: '#5D5757' });
    expect(geneticCacheId('k', { ...options, appearance: black })).toBe('k|nose-#2E2B2B+|paw-default|nose-shown-#5D5757');
  });

  it('沒有提亮時鍵值與改動前相同', () => {
    const options = { noseColor: nose('#E89993') };
    expect(buildCacheKeyPayload(light, resolveVisualOptions(light, options))).not.toHaveProperty('displayNoseHex');
    // 改動前（36a85a1）的鍵值。
    expect(computeCacheKey(light, options)).toBe('1b369ff7e1c78c51204e0b79c1f5c2d693abaada0e3658b5ffcdc07b2919dd50');
    expect(geneticCacheId('k', { ...options, appearance: light })).toBe('k|nose-#E89993+|paw-default');
    expect(geneticCacheId('k', { appearance: light })).toBe('k');
  });

  it('標準圓頭燕尾的下巴遮罩有修整，識別改變；其他頭型不變', () => {
    const tux = (head: string) => ({ ...cat('bicolor_tuxedo', colors('#2B2B2B', '#FFFFFF')), head }) as PetAppearance;
    const round = tux('standard_round');
    expect(buildCacheKeyPayload(round, resolveVisualOptions(round))).toMatchObject({ maskEdges: ['chin'] });
    expect(geneticCacheId('k', { appearance: round })).toBe('k|edge-chin|head-bright');
    for (const head of ['flat_face', 'chubby_round', 'square_muzzle']) {
      expect(buildCacheKeyPayload(tux(head), resolveVisualOptions(tux(head)))).not.toHaveProperty('maskEdges');
      expect(geneticCacheId('k', { appearance: tux(head) })).toBe(head === 'chubby_round' ? 'k|head-bright' : 'k');
    }
  });

  it('毛底偏暗的兩種頭型只在有淺色毛時提亮，識別隨之改變', () => {
    const id = (head: string, coat: string, primary: string, secondary: string | null = null) => {
      const pet = { ...cat(coat, colors(primary, secondary)), head } as PetAppearance;
      const suffix = geneticCacheId('k', { appearance: pet }).includes('|head-bright');
      expect('headTone' in (buildCacheKeyPayload(pet, resolveVisualOptions(pet)) as object)).toBe(suffix);
      return suffix;
    };
    for (const head of ['standard_round', 'chubby_round']) {
      expect(id(head, 'solid', '#F7F4EE')).toBe(true);
      expect(id(head, 'solid', '#EBCFA8')).toBe(true);
      expect(id(head, 'calico', '#DF7D38', '#2B2B2B')).toBe(true);
      expect(id(head, 'tortoiseshell', '#2B2B2B', '#F0E2CE')).toBe(true);
      expect(id(head, 'solid', '#DF7D38')).toBe(false);
      expect(id(head, 'solid', '#D9A760')).toBe(false);
      expect(id(head, 'solid', '#2B2B2B', '#FFFFFF')).toBe(false);
    }
    for (const head of ['flat_face', 'square_muzzle']) expect(id(head, 'solid', '#F7F4EE')).toBe(false);
  });

  it('頭部明度換算只提亮、不反轉，兩端不變', () => {
    expect([0, 140, 201, 236, 255].map(headTone)).toEqual([0, 198, 222, 236, 255]);
    for (let l = 1; l < 256; l++) {
      expect(headTone(l)).toBeGreaterThanOrEqual(headTone(l - 1));
      expect(headTone(l)).toBeGreaterThanOrEqual(l);
    }
  });

  it('三花與玳瑁的吐司姿勢與側面有修整，只在含該類槽時改變快取鍵', () => {
    for (const coat of ['calico', 'tortoiseshell'] as const) {
      const pet = cat(coat, colors('#DF7D38', '#F0E2CE'));
      expect(buildCacheKeyPayload(pet, resolveVisualOptions(pet))).not.toHaveProperty('maskEdges');
      expect(buildCacheKeyPayload(pet, resolveVisualOptions(pet, { includePoseSlots: true }))).toMatchObject({ maskEdges: ['loaf'] });
      expect(buildCacheKeyPayload(pet, resolveVisualOptions(pet, { includeSideSlots: true }))).toMatchObject({ maskEdges: ['side-2'] });
      expect(geneticCacheId('k', { appearance: pet })).toContain('|edge-loaf|edge-side-2');
    }
  });

  it('蓬鬆長尾放大，識別改變；其他尾型不變', () => {
    for (const tail of ['fluffy_plume', 'long_straight', 'kinked_kirin', 'short_bobtail'] as const) {
      const pet = { ...light, tail } as PetAppearance;
      const plume = tail === 'fluffy_plume';
      expect('tailFit' in (buildCacheKeyPayload(pet, resolveVisualOptions(pet)) as object)).toBe(plume);
      expect(geneticCacheId('k', { appearance: pet })).toBe(plume ? 'k|tail-plume-2' : 'k');
    }
  });

  it('重點色不提亮，識別與改動前相同', () => {
    expect(geneticCacheId('k', { appearance: cat('colorpoint', colors('#F0E2CE', '#5C3D2E')) })).toBe('k');
  });
});
