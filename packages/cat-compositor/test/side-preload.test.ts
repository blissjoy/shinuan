// SHINUAN-ART-SIDEWALK-03（#292）A-2：側面槽預載清單。
// 以記錄讀取的資產池實際合成，逐一比對清單。開發自測不等於獨立 QA 驗收。

import { readdirSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import type { PetAppearance } from '../../contracts/src/index';
import type { CatAssetPool } from '../src/asset-pool';
import { createCatCompositor } from '../src/compositor';
import { listCompositorAssetFiles } from '../src/node';
import type { RgbaImage } from '../src/raster';
import { SIDE_EMPTY_MASKS, SIDE_LAYER_ALIASES, SIDE_LAYER_NAMES } from '../src/side-assets';
import { listSideLayersToPreload } from '../src/side-preload';

const CATS = resolve(fileURLToPath(new URL('../../../assets/cats', import.meta.url)));
const onDisk = new Set(readdirSync(join(CATS, 'side_rig')).map((f) => basename(f, '.png')));

// 只關心讀了哪些檔，故圖層名稱取自真實目錄、像素用極小圖，才能跑完所有外觀組合。
const TINY: RgbaImage = { width: 4, height: 4, data: new Uint8Array(4 * 4 * 4).fill(255) };
const mainPool = (dirs: string[]): CatAssetPool => ({
  resolution: 4 as unknown as CatAssetPool['resolution'],
  layers: new Map(dirs.flatMap((d) => listCompositorAssetFiles(join(CATS, d)).map((f) => [basename(f, '.png'), TINY] as const))),
});
const full = mainPool(['exotic_flat_face', 'shared_variants']);

/** 回傳「合成一隻貓，列出實際讀取檔案」的函式。 */
function recorder(pool: CatAssetPool): (look: PetAppearance, coatLength: 'long' | 'short') => string[] {
  let reads = new Set<string>();
  const compositor = createCatCompositor(pool, {
    cacheCapacity: 0,
    onWarning: () => undefined,
    sidePool: {
      resolution: 512,
      missing: [],
      loadLayer(name) {
        reads.add(name);
        return TINY;
      },
    },
  });
  return (look, coatLength) => {
    reads = new Set();
    compositor.composeCatParts(look, { coatLength, includeSideSlots: true });
    return [...reads].sort();
  };
}

function look(over: Record<string, unknown> = {}): PetAppearance {
  return {
    head: 'standard_round',
    ears: 'pointed_medium',
    eyes: 'almond',
    pupilColor: 'amber',
    coatPattern: 'solid',
    tail: 'long_straight',
    body: 'normal',
    colorParams: { primaryHex: '#E89246', secondaryHex: null, lightnessDelta: 0, saturationDelta: 0 },
    ...over,
  } as unknown as PetAppearance;
}

const HEADS = ['chubby_round', 'flat_face', 'square_muzzle', 'standard_round'];
const EARS = ['folded_tip', 'pointed_medium', 'small_round', 'tufted_large'];
const EYES = ['almond', 'big_round', 'droopy_cute'];
const BODIES = ['chubby', 'giant_fluffy', 'large_fluffy', 'normal', 'short_legs'];
const TAILS = ['fluffy_plume', 'kinked_kirin', 'long_straight', 'short_bobtail'];
const PATTERNS = ['solid', 'colorpoint', 'tabby_mackerel', 'bicolor_tuxedo', 'calico', 'tortoiseshell', 'starry_rare'];

describe('側面槽預載清單', () => {
  it.each(PATTERNS)('%s：所有造型組合的清單與合成實際讀取完全相同', (coatPattern) => {
    const readsOf = recorder(full);
    const covered = { head: new Set(), ears: new Set(), eyes: new Set(), body: new Set(), tail: new Set() };
    let count = 0;
    for (const head of HEADS) for (const ears of EARS) for (const eyes of EYES) for (const body of BODIES) for (const tail of TAILS) {
      for (const coatLength of ['short', 'long'] as const) {
        const cat = look({ head, ears, eyes, body, tail, coatPattern });
        const list = listSideLayersToPreload(cat, full.layers, { coatLength });
        const reads = readsOf(cat, coatLength);
        const label = [head, ears, eyes, body, tail, coatLength].join('/');
        if (list.join() !== reads.join()) expect(list, label).toEqual(reads);
        // 確認沒有回退成同一種造型而少測。
        for (const [set, name] of [
          [covered.head, `side_head__${head}__fur_base`],
          [covered.ears, `side_ear_far__${ears}__fur_base`],
          [covered.eyes, `side_eye_open__${head}_${eyes}__base`],
          [covered.body, `side_torso__${body === 'short_legs' ? 'normal' : body}__fur_base`],
          [covered.tail, `side_tail__${tail}__fur_base`],
        ] as const) if (list.includes(name)) set.add(name);
        count++;
      }
    }
    expect(count).toBe(1920);
    expect([covered.head.size, covered.ears.size, covered.eyes.size, covered.body.size, covered.tail.size]).toEqual([4, 4, 12, 4, 4]);
  }, 60_000);

  it('清單不重複、已排序，且每一筆都是真實檔案（別名已解析、不含空遮罩）', () => {
    const union = new Set<string>();
    for (const coatPattern of PATTERNS) for (const head of HEADS) for (const body of BODIES) {
      const list = listSideLayersToPreload(look({ head, body, coatPattern }), full.layers, { coatLength: 'long' });
      expect(list).toEqual([...new Set(list)].sort());
      for (const name of list) union.add(name);
    }
    for (const name of union) {
      expect(onDisk.has(name), name).toBe(true);
      expect(SIDE_LAYER_NAMES).toContain(name);
      expect(name in SIDE_LAYER_ALIASES, name).toBe(false);
      expect(SIDE_EMPTY_MASKS).not.toContain(name);
    }
    // 別名指向的檔案仍要列入。
    for (const actual of Object.values(SIDE_LAYER_ALIASES)) expect(union.has(actual), actual).toBe(true);
  });

  it('單色短毛只列底圖、線稿、鼻與遠側眼遮罩', () => {
    const list = listSideLayersToPreload(look(), full.layers);
    expect(list.filter((n) => n.includes('__mask_'))).toEqual([
      'side_eye_open__standard_round_almond__mask_iris_far',
      'side_head__standard_round__mask_nose',
    ]);
    expect(list.some((n) => n.startsWith('side_chest_ruff'))).toBe(false);
  });

  it.each([['normal', 'normal'], ['chubby', 'chubby'], ['short_legs', 'short_legs']])(
    '玳瑁（%s）四肢只列後腳遮罩：遠側 patch_b、近側 mask_tortoiseshell',
    (body, limb) => {
      const list = listSideLayersToPreload(look({ body, coatPattern: 'tortoiseshell' }), full.layers);
      expect(list.filter((n) => /^side_(arm|leg)_.*__mask_/.test(n))).toEqual([
        `side_leg_far__${limb}__mask_calico_patch_b`,
        `side_leg_near__${limb}__mask_tortoiseshell`,
      ]);
    },
  );

  it('正面缺少該變體而回退時，清單跟著回退並與實際讀取相同', () => {
    const partial = mainPool(['exotic_flat_face']);
    const cat = look({ coatPattern: 'calico' });
    const list = listSideLayersToPreload(cat, partial.layers, { coatLength: 'long' });
    expect(list).toEqual(recorder(partial)(cat, 'long'));
    expect(list).toContain('side_head__flat_face__fur_base');
    expect(list.some((n) => n.startsWith('side_head__standard_round'))).toBe(false);
  });
});
