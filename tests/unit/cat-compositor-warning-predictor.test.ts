// SHINUAN-ADOPT-LIVE-01（#212）｜暫代警告預測器：predictCompositorWarnings 與 composeCatParts(appearance).warnings 逐筆相同（AC-10 套件層）。
// 使用真實母片（assets/cats/exotic_flat_face 與 assets/cats/shared_variants，與 adoption-flow/src/node/generate.ts ASSET_DIRS 相同）；
// 僅單元層斷言，不替代獨立 QA。42 隻父母顯示外觀之比對屬 adoption-flow 段（parent-appearance）測試。

import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { COAT_PATTERN_TRAITS, type PetAppearance } from '../../packages/contracts/src/index';
import type { FixtureCore } from '../../packages/adoption-flow/src/types';
import type { CatAssetPool } from '../../packages/cat-compositor/src/asset-pool';
import { createCatCompositor, type CatCompositor } from '../../packages/cat-compositor/src/compositor';
import * as publicEntry from '../../packages/cat-compositor/src/index';
import { loadCatAssetPoolFromDirectories } from '../../packages/cat-compositor/src/node';
import { predictCompositorWarnings } from '../../packages/cat-compositor/src/warning-predictor';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
/** 與 packages/adoption-flow/src/node/generate.ts:22-25 ASSET_DIRS 相同之兩個母片目錄。 */
const ASSET_DIRS = [join(ROOT, 'assets/cats/exotic_flat_face'), join(ROOT, 'assets/cats/shared_variants')];
const FIXTURE_PATH = join(ROOT, 'packages/adoption-flow/fixtures/fixture-core.v1.json');

/** 移除後可觸發「短腿四肢缺漏」「部分缺遮罩」分支之圖層。 */
const DROPPED_LAYERS = [
  'arm_L__short_legs__fur_base',
  'body_torso__normal__mask_tabby_mackerel',
  'tail__fluffy_plume__mask_calico_patch_b',
  'head__chubby_round__mask_colorpoint',
];

/** 重負載測試案例（逐一實際合成）時限；預設 20 秒於全量並行執行時不足。 */
const HEAVY_TIMEOUT = 120_000;

let pool: CatAssetPool;
let subsetPool: CatAssetPool;
let compositor: CatCompositor;
let subsetCompositor: CatCompositor;

beforeAll(() => {
  pool = loadCatAssetPoolFromDirectories(ASSET_DIRS, { resolution: 512 });
  const dropped = new Set(DROPPED_LAYERS);
  subsetPool = { resolution: pool.resolution, layers: new Map([...pool.layers].filter(([k]) => !dropped.has(k))) };
  compositor = createCatCompositor(pool, { onWarning: () => undefined, cacheCapacity: 0 });
  subsetCompositor = createCatCompositor(subsetPool, { onWarning: () => undefined, cacheCapacity: 0 });
}, 120_000);

const BASE = {
  head: 'flat_face',
  ears: 'small_round',
  eyes: 'big_round',
  pupilColor: 'amber',
  coatPattern: 'solid',
  tail: 'short_bobtail',
  body: 'chubby',
  colorParams: { primaryHex: '#E89246', secondaryHex: '#A8572A', lightnessDelta: 0, saturationDelta: 0 },
};

function appearance(overrides: Partial<Record<string, unknown>> = {}): PetAppearance {
  return { ...BASE, ...overrides } as unknown as PetAppearance;
}

/** 資產池中某零件之可用變體（有 fur_base 者）。 */
function variantsOf(p: CatAssetPool, part: string): string[] {
  const set = new Set<string>();
  for (const key of p.layers.keys()) {
    const [kPart, variant, layer] = key.split('__');
    if (kPart === part && layer === 'fur_base' && variant) set.add(variant);
  }
  return [...set].sort();
}

function readFixture(): FixtureCore {
  return JSON.parse(readFileSync(FIXTURE_PATH, 'utf8')) as FixtureCore;
}

describe('predictCompositorWarnings：夾具小貓（AC-10）', () => {
  it('夾具 20 胎全部小貓：預測警告與實際合成警告、夾具 kittenWarnings 逐筆相同（含順序）', () => {
    const fixture = readFixture();
    expect(fixture.entries).toHaveLength(20);
    let kittens = 0;
    for (const entry of fixture.entries) {
      expect(entry.kittenWarnings).toHaveLength(entry.litter.kittens.length);
      entry.litter.kittens.forEach((kitten, i) => {
        const look = kitten.genetics.appearance;
        const predicted = predictCompositorWarnings(look, pool.layers);
        const actual = compositor.composeCatParts(look).warnings;
        expect(predicted).toEqual(actual);
        expect(entry.kittenWarnings[i]!.kittenId).toBe(kitten.kittenId);
        expect(predicted).toEqual(entry.kittenWarnings[i]!.warnings);
        kittens += 1;
      });
    }
    expect(kittens).toBeGreaterThan(0);
  }, HEAVY_TIMEOUT);
});

describe('predictCompositorWarnings：各分支與實際合成相同', () => {
  const sweep = (): PetAppearance[] => {
    const list: PetAppearance[] = [];
    for (const coatPattern of [...COAT_PATTERN_TRAITS, 'nope_pattern']) {
      for (const body of [...variantsOf(pool, 'body_torso'), 'nope_body']) {
        for (const head of [...variantsOf(pool, 'head'), 'nope_head']) {
          list.push(appearance({ coatPattern, body, head, tail: 'fluffy_plume', ears: 'pointed_medium' }));
        }
      }
      for (const tail of [...variantsOf(pool, 'tail'), 'nope_tail']) {
        for (const ears of [...variantsOf(pool, 'ear_L'), 'nope_ears']) {
          list.push(appearance({ coatPattern, tail, ears, body: 'short_legs' }));
        }
      }
    }
    list.push(appearance({ ears: 'nope', eyes: 'nope', tail: 'nope', pupilColor: 'nope', coatPattern: 'nope' }));
    list.push(appearance({ head: 42, ears: null, eyes: undefined }));
    return list;
  };

  it('完整資產池：花色 × 身形 × 頭型、花色 × 尾巴 × 耳朵（含未知值）全部相同', () => {
    const cases = sweep();
    const codes = new Set<string>();
    for (const look of cases) {
      const predicted = predictCompositorWarnings(look, pool.layers);
      expect(predicted).toEqual(compositor.composeCatParts(look).warnings);
      for (const w of predicted) codes.add(w.code);
    }
    expect(codes.has('variant_fallback')).toBe(true);
    expect(codes.has('unknown_coat_pattern')).toBe(true);
  }, HEAVY_TIMEOUT);

  it('缺圖層資產池（短腿四肢缺漏、部分遮罩缺漏）：全部相同，且觸發四肢與遮罩分支', () => {
    const subsetKeys = new Set(subsetPool.layers.keys());
    let limbFallback = 0;
    let maskMissing = 0;
    for (const look of sweep()) {
      const predicted = predictCompositorWarnings(look, subsetKeys);
      expect(predicted).toEqual(subsetCompositor.composeCatParts(look).warnings);
      if (predicted.some((w) => w.code === 'variant_fallback' && w.message.includes('短腿四肢'))) limbFallback += 1;
      if (predicted.some((w) => w.code === 'pattern_mask_missing')) maskMissing += 1;
    }
    expect(limbFallback).toBeGreaterThan(0);
    expect(maskMissing).toBeGreaterThan(0);
  }, HEAVY_TIMEOUT);

  it('警告順序：options 警告 → 變體 → 四肢 → 遮罩', () => {
    const subsetKeys = new Set(subsetPool.layers.keys());
    const look = appearance({ coatPattern: 'nope', pupilColor: 'nope', head: 'nope_head', body: 'short_legs' });
    const predicted = predictCompositorWarnings(look, subsetKeys);
    expect(predicted).toEqual(subsetCompositor.composeCatParts(look).warnings);
    expect(predicted.map((w) => `${w.code}:${w.field}`)).toEqual([
      'unknown_coat_pattern:appearance.coatPattern',
      'unknown_pupil_color:appearance.pupilColor',
      'variant_fallback:appearance.head',
      'variant_fallback:appearance.body',
    ]);

    const masked = appearance({ coatPattern: 'tabby_mackerel', pupilColor: 'nope', body: 'normal' });
    const maskedPredicted = predictCompositorWarnings(masked, subsetKeys);
    expect(maskedPredicted).toEqual(subsetCompositor.composeCatParts(masked).warnings);
    expect(maskedPredicted.map((w) => w.code)).toEqual(['unknown_pupil_color', 'pattern_mask_missing']);
  });
});

describe('predictCompositorWarnings：輸入形式', () => {
  it('以母片檔名（去副檔名）建立之 Set 與資產池 layers 結果相同', () => {
    const keys = new Set<string>();
    for (const dir of ASSET_DIRS) {
      for (const name of readdirSync(dir)) if (name.endsWith('.png')) keys.add(name.slice(0, -'.png'.length));
    }
    for (const look of [
      appearance(),
      appearance({ coatPattern: 'calico', body: 'short_legs', tail: 'fluffy_plume' }),
      appearance({ head: 'nope', coatPattern: 'colorpoint' }),
    ]) {
      expect(predictCompositorWarnings(look, keys)).toEqual(predictCompositorWarnings(look, pool.layers));
    }
  });

  it('不需像素：空集合時五個變體全部回退且不產生遮罩警告；結果凍結；不拋例外', () => {
    const predicted = predictCompositorWarnings(
      appearance({ coatPattern: 'calico', colorParams: { primaryHex: 'bad', secondaryHex: null } }),
      new Set<string>(),
    );
    expect(predicted.map((w) => w.field)).toEqual([
      'appearance.head',
      'appearance.ears',
      'appearance.eyes',
      'appearance.body',
      'appearance.tail',
    ]);
    expect(Object.isFrozen(predicted)).toBe(true);
  });

  it('自公開入口匯出', () => {
    expect(publicEntry.predictCompositorWarnings).toBe(predictCompositorWarnings);
    expect(typeof publicEntry.resolveCompositorVariants).toBe('function');
  });
});
