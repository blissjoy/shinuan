// SHINUAN-FIXTURE-VARIANTS-01（#134）｜@shinuan/cat-compositor/fixtures 契約一致性測試。
// 驗證 4 組外觀 id／順序、解析度與 `SPIKE_VARIANT_IDS` 由資料直接推得；不依賴任何 App。

import { describe, expect, it } from 'vitest';
import { SPIKE_COMPOSITOR_RESOLUTION, SPIKE_VARIANTS, SPIKE_VARIANT_IDS } from '../../packages/cat-compositor/src/fixtures';

describe('@shinuan/cat-compositor/fixtures', () => {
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
