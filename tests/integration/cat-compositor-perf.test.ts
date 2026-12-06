// SHINUAN-TEST-PERF-B104-01（Issue #138）｜TC-B1-04 效能與快取基準（獨立檔案）。
// 自 cat-compositor-assets.test.ts 原樣抽離（門檻 < 20 ms 與全部斷言不變），
// 由 `pnpm test` 第二段以單 worker 獨占執行，避免與其他測試檔併行搶佔 CPU 干擾 wall-clock 量測。
// 規格依據：docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §5（TC-B1-04）。

import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { CoatPatternTrait, PetAppearance } from '../../packages/contracts/src/index';
import { createCatCompositor, type CatAssetPool } from '../../packages/cat-compositor/src/index';
import { loadCatAssetPoolFromDirectory } from '../../packages/cat-compositor/src/node';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ASSET_DIR = join(REPO_ROOT, 'assets', 'cats', 'exotic_flat_face');
const HEAVY_TIMEOUT = 120_000;

let pool512: CatAssetPool;
const silent = (): void => undefined;

beforeAll(() => {
  pool512 = loadCatAssetPoolFromDirectory(ASSET_DIR, { resolution: 512 });
}, HEAVY_TIMEOUT);

function appearance(
  coatPattern: CoatPatternTrait,
  primaryHex: string,
  secondaryHex: string | null = null,
  extra: Partial<PetAppearance> = {},
  deltas: { lightnessDelta?: number; saturationDelta?: number } = {},
): PetAppearance {
  return {
    head: 'flat_face',
    ears: 'small_round',
    eyes: 'big_round',
    pupilColor: 'amber',
    coatPattern,
    tail: 'short_bobtail',
    body: 'chubby',
    ...extra,
    colorParams: {
      primaryHex,
      secondaryHex,
      lightnessDelta: deltas.lightnessDelta ?? 0,
      saturationDelta: deltas.saturationDelta ?? 0,
    },
  };
}

// ---------------------------------------------------------------------------
// TC-B1-04 效能與快取
// ---------------------------------------------------------------------------

describe('TC-B1-04 效能與快取基準（512×512 完整動態槽位）', () => {
  it(
    '連續 20 次完整預合成中位數 < 20 ms；相同 cacheKey 命中快取 0 次重算',
    () => {
      const comp = createCatCompositor(pool512, { onWarning: silent, cacheCapacity: 64 });
      const make = (i: number) =>
        appearance('calico', '#E89246', '#2E2E2E', { pupilColor: 'heterochromia_blue_gold' }, { lightnessDelta: i / 10_000 });
      const opts = { coatLength: 'long' as const, noseColor: { id: 'mottled', hex: '#D98E88', secondaryHex: '#3B2A20' } };
      for (let i = 0; i < 3; i++) comp.composeCatParts(make(1000 + i), opts); // 暖機（JIT）
      const before = comp.getStats().composeCount;
      const times: number[] = [];
      for (let i = 0; i < 20; i++) {
        const t0 = performance.now();
        const r = comp.composeCatParts(make(i), opts);
        times.push(performance.now() - t0);
        expect(Object.keys(r.slots)).toHaveLength(17);
      }
      expect(comp.getStats().composeCount - before).toBe(20);
      const sorted = [...times].sort((a, b) => a - b);
      const median = (sorted[9]! + sorted[10]!) / 2;
      console.info(
        `[TC-B1-04] 512×512 完整 17 槽位預合成 20 次：中位數 ${median.toFixed(3)} ms（最小 ${sorted[0]!.toFixed(3)}／最大 ${sorted[19]!.toFixed(3)} ms）`,
      );
      expect(median).toBeLessThan(20);

      // 快取命中：同一結果物件、composeCount 不變（0 次重算）。
      const first = comp.composeCatParts(make(0), opts);
      const hitStart = comp.getStats();
      const t0 = performance.now();
      const again = comp.composeCatParts(make(0), opts);
      const hitMs = performance.now() - t0;
      expect(again).toBe(first);
      expect(comp.getStats().composeCount).toBe(hitStart.composeCount);
      expect(comp.getStats().cacheHits).toBe(hitStart.cacheHits + 1);
      console.info(`[TC-B1-04] 快取命中耗時 ${hitMs.toFixed(3)} ms（含 canonical JSON＋SHA-256 鍵計算；像素重算 0 次）`);

      // Canonical JSON 鍵序無關與 undefined → null 一致性。
      const reordered = JSON.parse(JSON.stringify(make(0), Object.keys(make(0)).reverse().concat(['primaryHex', 'secondaryHex', 'lightnessDelta', 'saturationDelta']))) as PetAppearance;
      const viaUndefined = comp.composeCatParts(reordered, {
        coatLength: 'long',
        noseColor: { id: 'mottled', hex: '#D98E88', secondaryHex: '#3B2A20' },
        pawPadColor: undefined,
      });
      expect(viaUndefined).toBe(first);
      expect(comp.getStats().composeCount).toBe(hitStart.composeCount);
    },
    HEAVY_TIMEOUT,
  );
});
