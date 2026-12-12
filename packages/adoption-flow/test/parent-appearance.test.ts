// SHINUAN-ADOPT-LIVE-01（#212）｜預設父母顯示外觀（AC-4；PO 裁定 D1-Q1、S1-05 §2.2）與父母外觀暫代警告（AC-10 父母部分）。
import { readFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PresetParentCat, ValidatedGameConfig } from '../../contracts/src/index';
import { resolveCoatPhenotype } from '../../game-core/src/index';
import { createCatCompositor, predictCompositorWarnings } from '../../cat-compositor/src/index';
import { listCompositorAssetFiles, loadCatAssetPoolFromDirectories } from '../../cat-compositor/src/node';
import { buildParentDisplayAppearance, createLiveDataSource } from '../src/index';
import { REPO_ROOT, loadGeneticsConfig } from '../src/node/generate';

const HEAVY_TIMEOUT = 120_000;

/**
 * 母片目錄：與 `packages/adoption-flow/src/node/generate.ts` 的 `ASSET_DIRS` 相同的兩個目錄
 * （exotic_flat_face＋shared_variants）。`generate.ts` 未匯出該常數且本 PR 不修改它，故在此另行宣告。
 */
const ASSET_DIRS = [
  join(REPO_ROOT, 'assets', 'cats', 'exotic_flat_face'),
  join(REPO_ROOT, 'assets', 'cats', 'shared_variants'),
];

/** 動態讀取 content 的預設父母數（目前 42），不寫死。 */
const presetParentCount = (
  JSON.parse(readFileSync(join(REPO_ROOT, 'content', 'genetics', 'preset-parents.v1.json'), 'utf8')) as {
    parents: unknown[];
  }
).parents.length;

let config: ValidatedGameConfig;
let parents: readonly PresetParentCat[];

beforeAll(async () => {
  config = await loadGeneticsConfig();
  parents = config.presetParents?.parents ?? [];
}, HEAVY_TIMEOUT);

describe('buildParentDisplayAppearance（AC-4，D1-Q1）', () => {
  it('全部預設父母：主／副色＝resolveCoatPhenotype，lightnessDelta、saturationDelta 皆 0，七層沿用 appearanceLayers', () => {
    expect(parents.length).toBe(presetParentCount);
    expect(parents.length).toBeGreaterThan(0);
    for (const parent of parents) {
      const phenotype = resolveCoatPhenotype(parent.coatGenotype);
      const appearance = buildParentDisplayAppearance(parent);
      expect(appearance.colorParams, parent.parentId).toEqual({
        primaryHex: phenotype.primaryHex,
        secondaryHex: phenotype.secondaryHex,
        lightnessDelta: 0,
        saturationDelta: 0,
      });
      const { colorParams: _color, ...layers } = appearance;
      expect(layers, parent.parentId).toEqual(parent.appearanceLayers);
    }
  });

  it('同一隻父母每次相同（重複呼叫深度相等）', () => {
    for (const parent of parents) {
      expect(buildParentDisplayAppearance(parent)).toEqual(buildParentDisplayAppearance(parent));
    }
  });

  it('全部預設父母的 appearanceLayers.coatPattern 與 resolveCoatPhenotype(...).coatPattern 一致（S1-05 §2.2；不一致即 H-3）', () => {
    const mismatches = parents
      .filter((p) => p.appearanceLayers.coatPattern !== resolveCoatPhenotype(p.coatGenotype).coatPattern)
      .map((p) => `${p.parentId}: layers=${p.appearanceLayers.coatPattern} genotype=${resolveCoatPhenotype(p.coatGenotype).coatPattern}`);
    expect(mismatches).toEqual([]);
  });

  it('不修改輸入的父母資料', () => {
    const parent = parents[0] as PresetParentCat;
    const before = JSON.stringify(parent);
    buildParentDisplayAppearance(parent);
    expect(JSON.stringify(parent)).toBe(before);
  });
});

describe('父母顯示外觀的暫代警告：預測器＝實際合成（AC-10 父母部分）', () => {
  it(
    '全部預設父母：predictCompositorWarnings（母片檔名 key）與 composeCatParts(appearance).warnings 逐筆相同（含順序），listParents 帶出相同結果',
    () => {
      const keys = new Set<string>();
      for (const dir of ASSET_DIRS) for (const f of listCompositorAssetFiles(dir)) keys.add(basename(f, extname(f)));
      const pool = loadCatAssetPoolFromDirectories(ASSET_DIRS, { resolution: 512 });
      const compositor = createCatCompositor(pool, { onWarning: () => undefined, cacheCapacity: 0 });

      const live = createLiveDataSource({
        config,
        collectWarnings: (appearance) => predictCompositorWarnings(appearance, keys),
        seedProvider: { next: () => 'unused' },
      });
      const views = live.listParents();
      expect(views.length).toBe(presetParentCount);

      for (const view of views) {
        const appearance = buildParentDisplayAppearance(view.parent);
        const actual = compositor.composeCatParts(appearance).warnings;
        const predicted = predictCompositorWarnings(appearance, keys);
        expect(predicted, view.parent.parentId).toEqual(actual);
        expect(view.placeholderWarnings, view.parent.parentId).toEqual(actual);
      }
    },
    HEAVY_TIMEOUT,
  );
});
