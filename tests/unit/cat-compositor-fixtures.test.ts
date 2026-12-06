// SHINUAN-FIXTURE-VARIANTS-01（#134）｜@shinuan/cat-compositor/fixtures 契約一致性測試。
// 驗證 4 組外觀 id／順序、解析度與 `SPIKE_VARIANT_IDS` 由資料直接推得；不依賴任何 App。

import { describe, expect, it } from 'vitest';
import { SPIKE_COMPOSITOR_RESOLUTION, SPIKE_VARIANTS, SPIKE_VARIANT_IDS } from '../../packages/cat-compositor/src/fixtures';

// 期望值逐字取自搬移前 Base 原檔（563837e:apps/rive-web-spike/fixtures/variants.json），非由 fixtures.ts 抄出。
const BASE_VARIANTS_EXPECTED = [
  {
    id: 'cream_tabby',
    label: '奶油虎斑',
    appearance: {
      head: 'flat_face',
      ears: 'small_round',
      eyes: 'big_round',
      pupilColor: 'amber',
      coatPattern: 'tabby_mackerel',
      tail: 'short_bobtail',
      body: 'chubby',
      colorParams: { primaryHex: '#F7E2BC', secondaryHex: '#C8965A', lightnessDelta: 0, saturationDelta: 0 },
    },
    options: {},
  },
  {
    id: 'tortoiseshell',
    label: '玳瑁',
    appearance: {
      head: 'flat_face',
      ears: 'small_round',
      eyes: 'big_round',
      pupilColor: 'copper',
      coatPattern: 'tortoiseshell',
      tail: 'short_bobtail',
      body: 'chubby',
      colorParams: { primaryHex: '#D9822B', secondaryHex: '#3B2A20', lightnessDelta: 0, saturationDelta: 0 },
    },
    options: {},
  },
  {
    id: 'pure_white',
    label: '純白 #FAF6F0',
    appearance: {
      head: 'flat_face',
      ears: 'small_round',
      eyes: 'big_round',
      pupilColor: 'sapphire',
      coatPattern: 'solid',
      tail: 'short_bobtail',
      body: 'chubby',
      colorParams: { primaryHex: '#FAF6F0', secondaryHex: null, lightnessDelta: 0, saturationDelta: 0 },
    },
    options: {},
  },
  {
    id: 'hetero_blue_gold',
    label: '藍金異色瞳（左藍右金）',
    appearance: {
      head: 'flat_face',
      ears: 'small_round',
      eyes: 'big_round',
      pupilColor: 'heterochromia_blue_gold',
      coatPattern: 'solid',
      tail: 'short_bobtail',
      body: 'chubby',
      colorParams: { primaryHex: '#9EABB8', secondaryHex: null, lightnessDelta: 0, saturationDelta: 0 },
    },
    options: {},
  },
];

describe('@shinuan/cat-compositor/fixtures', () => {
  it('4 組外觀參數與搬移前 Base 原值逐欄完全相同（外觀參數被改動即失敗）', () => {
    expect(SPIKE_VARIANTS.length, '外觀組數與 Base 不同').toBe(BASE_VARIANTS_EXPECTED.length);
    SPIKE_VARIANTS.forEach((actual, i) => {
      const expected = BASE_VARIANTS_EXPECTED[i]!;
      expect(actual, `外觀參數被改動：${expected.id}（應與 Base variants.json 原值相同）`).toStrictEqual(expected);
    });
  });

  it('4 組外觀 id 與順序固定', () => {
    expect([...SPIKE_VARIANT_IDS]).toEqual(['cream_tabby', 'tortoiseshell', 'pure_white', 'hetero_blue_gold']);
    expect(SPIKE_VARIANTS.map((v) => v.id)).toEqual([...SPIKE_VARIANT_IDS]);
  });

  it('解析度為 512 且每組皆含完整 appearance 與 options', () => {
    expect(SPIKE_COMPOSITOR_RESOLUTION).toBe(512);
    for (const v of SPIKE_VARIANTS) {
      expect(v.label.length).toBeGreaterThan(0);
      expect(v.appearance.colorParams.primaryHex).toMatch(/^#[0-9A-F]{6}$/);
      expect(v.options).toEqual({});
    }
  });
});
