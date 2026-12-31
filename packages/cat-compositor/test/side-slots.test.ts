// SHINUAN-ART-SIDEWALK-03（#292）A-2：20 張側面槽合成（契約 §3.1.2）。
// 花色來源以「同一隻貓改成純色後的輸出」比對，不重算上色公式。開發自測不等於獨立 QA 驗收。

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PetAppearance } from '../../contracts/src/index';
import {
  ALL_STAGE_SLOT_NAMES,
  FACE_LINE_SLOT_ASSET_IDS,
  FACE_LINE_SLOT_NAMES,
  GROOM_SLOT_ASSET_IDS,
  GROOM_SLOT_NAMES,
  PATTERN_WHITE_HEX,
  POSE_SLOT_NAMES,
  RIV_SLOT_ASSET_IDS,
  RIV_SLOT_NAMES,
  SIDE_SLOT_ASSET_IDS,
  SIDE_SLOT_NAMES,
  SLOT_NAMES,
  missingFaceLineSlots,
  slotUniqueName,
  type SideSlotName,
} from '../src/constants';
import type { CatAssetPool } from '../src/asset-pool';
import { buildTintPlan, createCatCompositor, type ComposedCatParts } from '../src/compositor';
import { HEAD_FRAY_UNTIL, cheekGapMask, fraysSide, furEdgeMask } from '../src/mask-edges';
import { listCompositorAssetFiles, loadCatAssetPoolFromDirectories, loadCatSideAssetPoolFromDirectory } from '../src/node';
import type { ExtendedVisualOptions } from '../src/options';
import { resampleToResolution, type RgbaImage } from '../src/raster';
import {
  SIDE_EMPTY_MASKS,
  SIDE_LAYER_ALIASES,
  SIDE_LAYER_NAMES,
  createCatSideAssetPool,
  resolveSideLayerName,
  type CatSideAssetPool,
} from '../src/side-assets';

const CATS = resolve(fileURLToPath(new URL('../../../assets/cats', import.meta.url)));
const SIDE_DIR = join(CATS, 'side_rig');
const manifest = JSON.parse(readFileSync(join(SIDE_DIR, 'manifest.json'), 'utf8')) as {
  files: Array<{ file: string }>;
  aliases: Record<string, string>;
  emptyMasks: string[];
};

const PRIMARY = '#E89246';
const SECONDARY = '#2E2E2E';
const WHITE = PATTERN_WHITE_HEX;

let pool: CatAssetPool;
let side512: CatSideAssetPool;

/** 重複解碼很慢；測試內快取已載入圖層。 */
function cached(inner: CatSideAssetPool): CatSideAssetPool {
  const seen = new Map<string, RgbaImage>();
  return {
    ...inner,
    loadLayer(name) {
      let img = seen.get(name);
      if (!img) seen.set(name, (img = inner.loadLayer(name)));
      return img;
    },
  };
}

beforeAll(() => {
  pool = loadCatAssetPoolFromDirectories([join(CATS, 'exotic_flat_face'), join(CATS, 'shared_variants'), join(CATS, 'poses')], {
    resolution: 512,
  });
  side512 = cached(loadCatSideAssetPoolFromDirectory(SIDE_DIR, { resolution: 512 }));
}, 120_000);

function appearance(over: Record<string, unknown> = {}, primaryHex = PRIMARY, secondaryHex: string | null = SECONDARY): PetAppearance {
  return {
    head: 'standard_round',
    ears: 'pointed_medium',
    eyes: 'almond',
    pupilColor: 'amber',
    coatPattern: 'solid',
    tail: 'long_straight',
    body: 'normal',
    colorParams: { primaryHex, secondaryHex, lightnessDelta: 0, saturationDelta: 0 },
    ...over,
  } as unknown as PetAppearance;
}

function compose(
  look: PetAppearance,
  options: ExtendedVisualOptions = {},
  sidePool: CatSideAssetPool | undefined = side512,
): ComposedCatParts {
  return createCatCompositor(pool, { onWarning: () => undefined, ...(sidePool ? { sidePool } : {}) }).composeCatParts(look, {
    includeSideSlots: true,
    ...options,
  });
}

function slot(parts: ComposedCatParts, name: SideSlotName): RgbaImage {
  const img = parts.slots[name];
  if (!img) throw new Error(`缺 ${name}`);
  return img;
}

const same = (a: RgbaImage, b: RgbaImage): boolean => Buffer.compare(a.data, b.data) === 0;
const digest = (parts: ComposedCatParts, skip: readonly string[] = []): string => {
  const h = createHash('sha256');
  for (const [k, v] of Object.entries(parts.slots)) if (!skip.includes(k)) h.update(k).update(v.data);
  return h.digest('hex');
};

describe('側面槽常數與素材清單', () => {
  it('20 槽、assetId 25～44，胸毛在最後，且不併入既有舞台清單', () => {
    expect(SIDE_SLOT_NAMES).toHaveLength(20);
    expect(SIDE_SLOT_NAMES.map((n) => SIDE_SLOT_ASSET_IDS[n])).toEqual(Array.from({ length: 20 }, (_, i) => 25 + i));
    expect(SIDE_SLOT_NAMES.at(-1)).toBe('slot_side_chest_ruff');
    expect(slotUniqueName('slot_side_chest_ruff')).toBe('slot_side_chest_ruff-44');
    expect(ALL_STAGE_SLOT_NAMES).toEqual([...SLOT_NAMES, ...POSE_SLOT_NAMES]);
  });

  it('嘴線與閉眼線 9 槽、assetId 45～53，接在側面槽之後；缺哪張就列出哪張（#395）', () => {
    expect(FACE_LINE_SLOT_NAMES.map((n) => FACE_LINE_SLOT_ASSET_IDS[n])).toEqual([45, 46, 47, 48, 49, 50, 51, 52, 53]);
    expect(RIV_SLOT_NAMES).toEqual([...ALL_STAGE_SLOT_NAMES, ...SIDE_SLOT_NAMES, ...FACE_LINE_SLOT_NAMES, ...GROOM_SLOT_NAMES]);
    expect(RIV_SLOT_NAMES.map((n) => RIV_SLOT_ASSET_IDS[n])).toEqual(Array.from({ length: 56 }, (_, i) => i + 1));
    expect(GROOM_SLOT_NAMES.map((n) => [n, GROOM_SLOT_ASSET_IDS[n]])).toEqual([['slot_pose_groom_face', 54], ['slot_pose_groom_chest', 55], ['slot_pose_groom_leg', 56]]);
    expect(slotUniqueName('slot_pose_groom_leg')).toBe('slot_pose_groom_leg-56');
    expect(slotUniqueName('mouth_expr__smile__linework')).toBe('mouth_expr__smile__linework-45');
    expect(slotUniqueName('eyelid_expr__sleepy_half__linework')).toBe('eyelid_expr__sleepy_half__linework-53');
    expect(missingFaceLineSlots(RIV_SLOT_NAMES)).toEqual([]);
    for (const name of FACE_LINE_SLOT_NAMES) expect(missingFaceLineSlots(FACE_LINE_SLOT_NAMES.filter((n) => n !== name))).toEqual([name]);
  });

  it('清單、別名、空遮罩與 manifest 一致', () => {
    const strip = (s: string): string => s.replace(/\.png$/, '');
    expect(SIDE_LAYER_NAMES).toHaveLength(325);
    expect(SIDE_LAYER_NAMES).toEqual(manifest.files.map((f) => strip(f.file)).sort());
    expect(SIDE_LAYER_ALIASES).toEqual(
      Object.fromEntries(Object.entries(manifest.aliases).map(([k, v]) => [strip(k), strip(v)])),
    );
    expect([...SIDE_EMPTY_MASKS].sort()).toEqual([...manifest.emptyMasks].sort());
  });

  it('解析別名；空遮罩不算缺檔', () => {
    for (const [alias, actual] of Object.entries(SIDE_LAYER_ALIASES)) expect(resolveSideLayerName(alias)).toBe(actual);
    for (const name of SIDE_EMPTY_MASKS) expect(resolveSideLayerName(name)).toBeNull();
  });

  it('既有載入流程不會收進側面零件', () => {
    expect(listCompositorAssetFiles(SIDE_DIR)).toEqual([]);
  });
});

describe('預設行為不變', () => {
  // 基準：5ddef95（改動前）以同一組外觀實際產出的快取鍵與像素摘要。
  // #391 縮短短尾後，像素摘要重新產生（只有 slot_tail 改變；快取鍵不變）。
  // calico（姿勢槽 true）另因 #391 把吐司姿勢的色塊改成毛邊，快取鍵與像素摘要一併重新產生。
  // 理毛槽是後來新增的圖，不在基準內，摘要排除。
  const BASELINE = [
    ['solid', false, '873c69c84844531deac2aa962e3bfd364f474191bee47f0ec63db8111fff588e', '866e58286d265e8bc77ceb303a471fb5e48c3ab3df395cf39e2287f284efb83a'],
    ['solid', true, '0c49095c72820a9afa5299e9d4c4520a783c3ea0dc5c73fc924e3d6ef4b8a7ae', 'e3859e7d67191e71889b1edb0d09ef732584c484dc600df176ac961da2e865ff'],
    ['tabby_mackerel', false, '1bac34775d9a7278394963f7a29ffd4fac761e8fd10feeac00ed088b53520dff', 'c6a484e47cdc30c47bfc49228b40aa02fe1a234bb9e5fc42e18d553f96dd0590'],
    ['tabby_mackerel', true, 'ecf92d404c6e359612daf79b6343aee780f9844fa1017cc055b46be26f6a4f72', '6c524f9ec3d97b518a346bf5ac40209e10cfac912e0f52972c2a93c13c161f8f'],
    ['calico', false, '7469af2d9b6270e31ea2301fbf0d542d6058b43b11a20c4433d24dd99e6d5b61', 'ffaf0b1dd6e02c448a008780b957f841eec30ef89ea1cedf143539504dd32958'],
    ['calico', true, 'aebb2ea1a7bcce78fc3c6862d92b18955cb2c92dc8ceaf1da10048c93a249131', '78ab61eeda71c007961fd8a96632e735213fdfb536b409b3e77bf861054bb816'],
  ] as const;

  it.each(BASELINE)('%s（姿勢槽 %s）未要求側面槽時，快取鍵與像素同改動前', (coatPattern, includePoseSlots, key, sha) => {
    const look = appearance({
      head: 'flat_face',
      ears: 'small_round',
      eyes: 'big_round',
      pupilColor: 'heterochromia_blue_gold',
      tail: 'short_bobtail',
      body: 'chubby',
      coatPattern,
    });
    const options: ExtendedVisualOptions = { coatLength: 'long', includePoseSlots, includeSideSlots: false };
    const parts = createCatCompositor(pool, { onWarning: () => undefined }).composeCatParts(look, options);
    expect(parts.cacheKey).toBe(key);
    expect(digest(parts, GROOM_SLOT_NAMES)).toBe(sha);
    expect(GROOM_SLOT_NAMES.every((name) => name in parts.slots)).toBe(includePoseSlots);
  });

  it('要求側面槽只增加 20 槽並改變快取鍵，正面 17 槽像素不變', () => {
    const plain = compose(appearance(), { includeSideSlots: false });
    const withSide = compose(appearance());
    expect(Object.keys(plain.slots)).toEqual([...SLOT_NAMES]);
    expect(Object.keys(withSide.slots)).toEqual([...SLOT_NAMES, ...SIDE_SLOT_NAMES]);
    expect(withSide.cacheKey).not.toBe(plain.cacheKey);
    for (const name of SLOT_NAMES) expect(same(withSide.slots[name], plain.slots[name]), name).toBe(true);
  });
});

describe('整組檢查', () => {
  const files = readdirSync(SIDE_DIR)
    .filter((f) => f.endsWith('.png'))
    .map((f) => f.slice(0, -4));
  const poolOf = (names: string[]): CatSideAssetPool =>
    createCatSideAssetPool({
      names,
      load: () => {
        throw new Error('缺檔時不應開始解碼');
      },
    });

  it('沒有側面資產池或全缺：失敗並列出 325 張', () => {
    const noPool = createCatCompositor(pool, { onWarning: () => undefined });
    for (const run of [
      () => noPool.composeCatParts(appearance(), { includeSideSlots: true }),
      () => compose(appearance(), {}, poolOf([])),
    ]) {
      let message = '';
      try {
        run();
      } catch (error) {
        message = (error as Error).message;
      }
      expect(message).toMatch(/缺 325／325 張/);
      for (const name of SIDE_LAYER_NAMES) expect(message).toContain(`${name}.png`);
    }
  }, 60_000);

  it('缺一張就失敗並指出檔名，即使這隻貓用不到', () => {
    const lost = 'side_tail__kinked_kirin__mask_starry_rare';
    expect(() => compose(appearance(), {}, poolOf(files.filter((n) => n !== lost)))).toThrow(new RegExp(`缺 1／325 張：${lost}\\.png$`));
  });

  it('缺檔但沒有要求側面槽時不受影響', () => {
    expect(() => compose(appearance(), { includeSideSlots: false }, poolOf([]))).not.toThrow();
  });

  it('整組齊全：缺檔清單為空', () => {
    expect(poolOf(files).missing).toEqual([]);
    expect(side512.missing).toEqual([]);
  });
});

describe('花色來源（朝右、朝左）', () => {
  const solids = new Map<string, ComposedCatParts>();
  const solid = (hex: string): ComposedCatParts => {
    let parts = solids.get(hex);
    if (!parts) solids.set(hex, (parts = compose(appearance({}, hex, null))));
    return parts;
  };

  type Part = 'head' | 'ear_near' | 'ear_far' | 'torso' | 'arm_near' | 'arm_far' | 'leg_near' | 'leg_far' | 'tail';
  const LAYER: Record<Part, string> = {
    head: 'side_head__standard_round',
    ear_near: 'side_ear_near__pointed_medium',
    ear_far: 'side_ear_far__pointed_medium',
    torso: 'side_torso__normal',
    arm_near: 'side_arm_near__normal',
    arm_far: 'side_arm_far__normal',
    leg_near: 'side_leg_near__normal',
    leg_far: 'side_leg_far__normal',
    tail: 'side_tail__long_straight',
  };
  const DIRECTIONAL: ReadonlySet<Part> = new Set<Part>(['head', 'ear_near', 'ear_far']);
  const PARTS = Object.keys(LAYER) as Part[];

  /** 該像素最接近哪個純色輸出。 */
  const nearest = (img: RgbaImage, refs: Array<[string, RgbaImage]>, o: number): string => {
    let best = '';
    let min = Infinity;
    for (const [name, ref] of refs) {
      let d = 0;
      for (let c = 0; c < 3; c++) d += (img.data[o + c]! - ref.data[o + c]!) ** 2;
      if (d < min) [best, min] = [name, d];
    }
    return best;
  };

  type Masks = ReadonlyArray<{ hex: string; data: Uint8Array | null }>;

  /** 該點的預期來源；任一遮罩為半透明時回傳 null。 */
  const sourceAt = (masks: Masks, baseHex: string, o: number): string | null => {
    let source = baseHex;
    for (const { hex, data } of masks) {
      const v = data ? data[o + 3]! : 0;
      if (v === 255) source = hex;
      else if (v !== 0) return null;
    }
    return source;
  };

  /** 產品毛邊處理後的遮罩，格式同原圖（只有 alpha 有意義）。 */
  const frayed = (layerKey: string, maskName: string, size: number, data: Uint8Array): Uint8Array => {
    const fur = side512.loadLayer(`${layerKey}__fur_base`);
    const mask: RgbaImage = { ...fur, data };
    const plan = buildTintPlan(fur, side512.loadLayer(`${layerKey}__linework`), new Map([['m', mask]]));
    const until = layerKey === LAYER.head ? HEAD_FRAY_UNTIL : undefined;
    const edged = furEdgeMask(plan.width, plan.height, plan.template, plan.offsets, plan.masks.get('m')!, size, until);
    const shown = cheekGapMask(layerKey, maskName, plan.width, plan.offsets, edged);
    const out = new Uint8Array(data.length);
    shown.forEach((v, j) => (out[plan.offsets[j]! + 3] = v));
    return out;
  };

  /** 毛邊每軸最多錯開 43（1024 座標）乘以毛束倍率，倍率 1 時 512 圖上不到 22 像素；這個範圍內遮罩值全同，就不受毛邊影響。 */
  const FRAY_REACH = 22;
  const farFromEdge = (mask: Uint8Array, fur: Uint8Array, p: number, frays: number): boolean => {
    const reach = Math.ceil(FRAY_REACH * frays);
    const size = 512;
    const px = p % size;
    const py = Math.floor(p / size);
    const value = mask[p * 4 + 3]!;
    for (let y = Math.max(0, py - reach); y <= Math.min(size - 1, py + reach); y++) {
      for (let x = Math.max(0, px - reach); x <= Math.min(size - 1, px + reach); x++) {
        const o = (y * size + x) * 4 + 3;
        if (fur[o] !== 0 && mask[o] !== value) return false;
      }
    }
    return true;
  };

  /**
   * 依遮罩（alpha）把像素分成「全覆蓋」與「未覆蓋」抽樣，檢查顏色來自預期來源。
   * `layers` 由下而上；回傳各來源實際抽到的像素數。
   *
   * `frays` 為三花、玳瑁側面零件的毛束倍率（#391、#395 毛邊），0 為不處理：以 `furEdgeMask` 處理後的遮罩為準；
   * 離色塊邊界較遠的點不受毛邊影響，另以原始遮罩比對，避免只用產品函式驗證自己。
   * 三花頭部朝右的白毛間隔（#395）是刻意改變花色，該範圍不做原始遮罩比對。
   */
  const check = (
    img: RgbaImage,
    name: SideSlotName,
    layerKey: string,
    baseHex: string,
    layers: Array<[mask: string, hex: string]>,
    palette: string[],
    frays = 0,
  ): Record<string, number> => {
    const refs = palette.map((hex): [string, RgbaImage] => [hex, slot(solid(hex), name)]);
    const masks = layers.map(([m, hex]) => {
      const file = resolveSideLayerName(`${layerKey}__${m}`);
      return { m, hex, data: file ? side512.loadLayer(file).data : null };
    });
    const shown = frays > 0 ? masks.map((m) => ({ hex: m.hex, data: m.data && frayed(layerKey, m.m, frays, m.data) })) : masks;
    const line = side512.loadLayer(`${layerKey}__linework`).data;
    const fur = side512.loadLayer(`${layerKey}__fur_base`).data;
    const nose = resolveSideLayerName(`${layerKey}__mask_nose`);
    const noseData = nose ? side512.loadLayer(nose).data : null;
    const counts: Record<string, number> = {};
    const wrong: string[] = [];
    let far = 0;
    const gap = layerKey === LAYER.head && layers.some(([m]) => m === 'mask_calico_patch_a');
    /** 白毛間隔的範圍（512 座標）。 */
    const inGap = (p: number): boolean => gap && p % 512 < 230 && p >= 210 * 512 && p < 281 * 512;
    for (let o = 0; o < fur.length; o += 4 * 7) {
      if (fur[o + 3] !== 255 || line[o + 3] !== 0 || (noseData && noseData[o + 3]! > 0)) continue;
      const expected = sourceAt(shown, baseHex, o);
      const raw = frays > 0 && !inGap(o / 4) && masks.every((m) => !m.data || farFromEdge(m.data, fur, o / 4, frays)) ? sourceAt(masks, baseHex, o) : null;
      if (expected === null && raw === null) continue;
      const actual = nearest(img, refs, o);
      if (expected !== null) {
        counts[expected] = (counts[expected] ?? 0) + 1;
        if (actual !== expected) wrong.push(`${o / 4}:${actual}≠${expected}`);
      }
      if (raw !== null) {
        far++;
        if (actual !== raw) wrong.push(`${o / 4}:${actual}≠${raw}（原始遮罩）`);
      }
    }
    if (frays > 0) expect(far, `${name} 離色塊邊界較遠的點`).toBeGreaterThan(0);
    expect(wrong.slice(0, 5), `${name} 花色來源錯誤 ${wrong.length} 點`).toEqual([]);
    return counts;
  };

  const facings = (part: Part): Array<[SideSlotName, string]> =>
    DIRECTIONAL.has(part)
      ? [
          [`slot_side_${part}_right` as SideSlotName, ''],
          [`slot_side_${part}_left` as SideSlotName, '_left'],
        ]
      : [[`slot_side_${part}` as SideSlotName, '']];

  it('單色：各零件不受次色影響', () => {
    const a = compose(appearance({}, PRIMARY, SECONDARY));
    for (const name of SIDE_SLOT_NAMES) expect(same(slot(a, name), slot(solid(PRIMARY), name)), name).toBe(true);
    for (const n of ['head', 'ear_near', 'ear_far'] as const) {
      expect(same(slot(a, `slot_side_${n}_right`), slot(a, `slot_side_${n}_left`)), n).toBe(true);
    }
  }, 60_000);

  // 賓士的次色依正面既有規則固定為 PATTERN_WHITE_HEX，不看 secondaryHex。
  it.each([
    ['colorpoint', SECONDARY],
    ['tabby_mackerel', SECONDARY],
    ['bicolor_tuxedo', WHITE],
  ])('%s：同名遮罩用次色（%s），其餘主色，左右同圖', (coatPattern, second) => {
    const parts = compose(appearance({ coatPattern }));
    let secondary = 0;
    for (const part of PARTS) {
      for (const [name] of facings(part)) {
        const counts = check(slot(parts, name), name, LAYER[part], PRIMARY, [[`mask_${coatPattern}`, second]], [PRIMARY, second]);
        secondary += counts[second] ?? 0;
        if (resolveSideLayerName(`${LAYER[part]}__mask_${coatPattern}`) === null) {
          expect(same(slot(parts, name), slot(solid(PRIMARY), name)), `${name} 無遮罩應為主色`).toBe(true);
        }
      }
      if (DIRECTIONAL.has(part)) {
        const [r, l] = facings(part);
        expect(same(slot(parts, r![0]), slot(parts, l![0]))).toBe(true);
      }
    }
    expect(secondary).toBeGreaterThan(0);
  }, 60_000);

  it('三花：白底、patch_a 主色、patch_b 次色；朝左的頭與耳改用 _left 遮罩', () => {
    const parts = compose(appearance({ coatPattern: 'calico' }));
    const total: Record<string, number> = {};
    for (const part of PARTS) {
      for (const [name, suffix] of facings(part)) {
        const counts = check(
          slot(parts, name),
          name,
          LAYER[part],
          WHITE,
          [
            [`mask_calico_patch_a${suffix}`, PRIMARY],
            [`mask_calico_patch_b${suffix}`, SECONDARY],
          ],
          [WHITE, PRIMARY, SECONDARY],
          fraysSide('calico', `side_${part}`),
        );
        for (const [hex, n] of Object.entries(counts)) total[hex] = (total[hex] ?? 0) + n;
      }
    }
    for (const hex of [WHITE, PRIMARY, SECONDARY]) expect(total[hex] ?? 0, hex).toBeGreaterThan(0);
    expect(same(slot(parts, 'slot_side_head_right'), slot(parts, 'slot_side_head_left'))).toBe(false);
  }, 60_000);

  it('玳瑁：前腳比照正面為純主色，近側後腳用 mask_tortoiseshell，遠側後腳與其他用 patch_b（M-292-22）', () => {
    const parts = compose(appearance({ coatPattern: 'tortoiseshell' }));
    for (const part of PARTS) {
      for (const [name, suffix] of facings(part)) {
        if (part === 'arm_near' || part === 'arm_far') continue;
        const mask = part === 'leg_near' ? 'mask_tortoiseshell' : `mask_calico_patch_b${suffix}`;
        const counts = check(slot(parts, name), name, LAYER[part], PRIMARY, [[mask, SECONDARY]], [PRIMARY, SECONDARY], fraysSide('tortoiseshell', `side_${part}`));
        if (part === 'leg_far') expect(counts[SECONDARY] ?? 0, name).toBeGreaterThan(0);
      }
    }
    expect(same(slot(parts, 'slot_side_leg_near'), slot(solid(PRIMARY), 'slot_side_leg_near'))).toBe(false);
    // 正面前腳是純主色，側面近、遠側前腳須與它一致。
    for (const name of ['slot_arm_L', 'slot_arm_R'] as const) {
      expect(same(parts.slots[name], solid(PRIMARY).slots[name]), name).toBe(true);
    }
    for (const name of ['slot_side_arm_near', 'slot_side_arm_far'] as const) {
      expect(same(slot(parts, name), slot(solid(PRIMARY), name)), name).toBe(true);
    }
    expect(same(slot(parts, 'slot_side_head_right'), slot(parts, 'slot_side_head_left'))).toBe(false);
  }, 60_000);

  it('星空：遮罩處以 Screen 變亮，其餘主色，左右同圖', () => {
    const parts = compose(appearance({ coatPattern: 'starry_rare' }, '#9EABB8', null));
    const ref = solid('#9EABB8');
    for (const [name, key] of [
      ['slot_side_head_right', LAYER.head],
      ['slot_side_head_left', LAYER.head],
      ['slot_side_torso', LAYER.torso],
      ['slot_side_tail', LAYER.tail],
    ] as const) {
      const mask = side512.loadLayer(`${key}__mask_starry_rare`).data;
      const img = slot(parts, name).data;
      const plain = slot(ref, name).data;
      let brighter = 0;
      let bad = 0;
      for (let o = 0; o < img.length; o += 4) {
        const sum = img[o]! + img[o + 1]! + img[o + 2]!;
        const before = plain[o]! + plain[o + 1]! + plain[o + 2]!;
        if (mask[o + 3] === 0 ? sum !== before : sum < before) bad++;
        if (sum > before) brighter++;
      }
      expect(bad, name).toBe(0);
      expect(brighter, name).toBeGreaterThan(0);
    }
    expect(same(slot(parts, 'slot_side_arm_far'), slot(ref, 'slot_side_arm_far'))).toBe(true);
  }, 60_000);

  it('長毛：三花胸毛為白底；轉身圖含胸毛；短毛胸毛為 1×1 透明', () => {
    const long = compose(appearance({ coatPattern: 'calico' }), { coatLength: 'long' });
    const longWhite = compose(appearance({}, WHITE, null), { coatLength: 'long' });
    const short = compose(appearance({ coatPattern: 'calico' }));
    expect(same(slot(long, 'slot_side_chest_ruff'), slot(longWhite, 'slot_side_chest_ruff'))).toBe(true);
    expect(slot(long, 'slot_side_chest_ruff').width).toBe(512);
    const empty = slot(short, 'slot_side_chest_ruff');
    expect([empty.width, empty.height, ...empty.data]).toEqual([1, 1, 0, 0, 0, 0]);
    for (const pose of ['pose_turn_15', 'pose_turn_34', 'pose_turn_profile', 'pose_side_crouch'] as const) {
      const name = `slot_side_${pose}` as const;
      expect(same(slot(long, name), slot(short, name)), name).toBe(false);
    }
  }, 60_000);

  it('鼻頭以自訂鼻色染色', () => {
    const nose = side512.loadLayer(`${LAYER.head}__mask_nose`).data;
    const custom = compose(appearance(), { noseColor: { id: 'test', hex: '#4060C0', secondaryHex: null } });
    const img = slot(custom, 'slot_side_head_right').data;
    const plain = slot(solid(PRIMARY), 'slot_side_head_right').data;
    let changed = 0;
    for (let o = 0; o < img.length; o += 4) {
      const differs = img[o] !== plain[o] || img[o + 2] !== plain[o + 2];
      if (differs) changed++;
      if (nose[o + 3] === 0) expect(differs).toBe(false);
    }
    expect(changed).toBeGreaterThan(0);
  }, 60_000);
});

describe('側面閉眼（M-292-21、M-395-3、M-395-6）', () => {
  const closedOf = (primary: string, secondary: string | null = null, coatPattern = 'solid'): RgbaImage =>
    slot(compose(appearance({ coatPattern }, primary, secondary)), 'slot_side_eye_closed');
  const line = (): RgbaImage => side512.loadLayer('side_eye_closed__standard_round__linework');

  it('重點色、玳瑁的深色主色：線稿 RGB 乘 1.5（四捨五入、上限 255），透明度不變，且不改動素材', () => {
    const source = line();
    const before = source.data.slice();
    const expected = before.map((v, i) => (i % 4 === 3 ? v : Math.min(255, Math.floor(v * 1.5 + 0.5))));
    expect(Buffer.compare(expected, before)).not.toBe(0);
    for (const [primary, pattern] of [['#2E2E2E', 'tortoiseshell'], ['#2B2B2B', 'colorpoint']] as const) {
      expect(Buffer.compare(closedOf(primary, null, pattern).data, expected), `${primary} ${pattern}`).toBe(0);
    }
    expect(Buffer.compare(source.data, before)).toBe(0);
  }, 60_000);

  it('深色主色（含巧克力與燕尾）：改用閉眼線顯示色，透明度不變，且不改動素材', () => {
    const source = line();
    const before = source.data.slice();
    for (const [primary, secondary, pattern, rgb] of [
      ['#2B2B2B', null, 'solid', [88, 88, 88]],
      ['#523A2C', null, 'solid', [141, 100, 76]],
      ['#2B2B2B', '#FFFFFF', 'bicolor_tuxedo', [88, 88, 88]],
    ] as const) {
      // 閉眼素材全為深色像素，沒有舌頭之類要保留的部分。
      const out = closedOf(primary, secondary, pattern).data;
      let wrong = 0;
      for (let i = 0; i < out.length; i++) if (out[i] !== (i % 4 === 3 ? before[i] : rgb[i % 4])) wrong++;
      expect(wrong, `${primary} ${pattern}`).toBe(0);
    }
    expect(Buffer.compare(source.data, before)).toBe(0);
  }, 60_000);

  it('其他毛色維持原線稿：門檻以上的主色、只有次色深、白底三花', () => {
    const source = line();
    for (const [primary, secondary, pattern] of [
      ['#5A5A5A', null, 'solid'],
      ['#7C8690', null, 'solid'],
      ['#7C8690', null, 'bicolor_tuxedo'],
      ['#F0E2CE', '#5C3D2E', 'colorpoint'],
      [PRIMARY, SECONDARY, 'tortoiseshell'],
      ['#2E2E2E', PRIMARY, 'calico'],
    ] as const) {
      expect(same(closedOf(primary, secondary, pattern), source), `${primary} ${pattern}`).toBe(true);
    }
  }, 60_000);
});

describe('異色瞳', () => {
  it('朝右近側為左眼（藍）、遠側為右眼（金）；朝左近側為右眼、遠側為左眼', () => {
    const of = (pupilColor: string): ComposedCatParts => compose(appearance({ pupilColor }));
    const hetero = of('heterochromia_blue_gold');
    const blue = slot(of('sapphire'), 'slot_side_eye_open_right').data;
    const gold = slot(of('amber'), 'slot_side_eye_open_right').data;
    const far = side512.loadLayer('side_eye_open__standard_round_almond__mask_iris_far').data;
    const right = slot(hetero, 'slot_side_eye_open_right').data;
    const left = slot(hetero, 'slot_side_eye_open_left').data;
    const seen = { near: 0, far: 0 };
    for (let o = 0; o < blue.length; o += 4) {
      const isFar = far[o + 3] === 255;
      if (!isFar && far[o + 3] !== 0) continue;
      if (blue[o] === gold[o] && blue[o + 1] === gold[o + 1] && blue[o + 2] === gold[o + 2]) continue;
      seen[isFar ? 'far' : 'near']++;
      const [r, l] = isFar ? [gold, blue] : [blue, gold];
      for (let c = 0; c < 4; c++) {
        if (right[o + c] !== r[o + c] || left[o + c] !== l[o + c]) throw new Error(`像素 ${o / 4} 眼色對調`);
      }
    }
    expect(seen.near).toBeGreaterThan(0);
    expect(seen.far).toBeGreaterThan(0);
  }, 60_000);
});

describe('短腿（M-292-11）與輸出尺寸', () => {
  let normal: ComposedCatParts;
  let short: ComposedCatParts;

  beforeAll(() => {
    const side1024 = loadCatSideAssetPoolFromDirectory(SIDE_DIR, { resolution: 1024 });
    const look = { coatPattern: 'calico' };
    normal = compose(appearance(look), { coatLength: 'long' }, side1024);
    short = compose(appearance({ ...look, body: 'short_legs' }), { coatLength: 'long' }, side1024);
  }, 120_000);

  it('短腿與標準體型只有四肢不同；蓬鬆長尾以外的尾巴不平移', () => {
    const limbs = new Set<SideSlotName>(['slot_side_arm_near', 'slot_side_arm_far', 'slot_side_leg_near', 'slot_side_leg_far']);
    for (const name of SIDE_SLOT_NAMES) expect(same(slot(short, name), slot(normal, name)), name).toBe(!limbs.has(name));
  });

  it('四肢改用短腿版零件，位置與素材相同', () => {
    const raw = loadCatSideAssetPoolFromDirectory(SIDE_DIR, { resolution: 1024 });
    for (const limb of ['arm_near', 'arm_far', 'leg_near', 'leg_far'] as const) {
      const img = slot(short, `slot_side_${limb}`).data;
      const base = raw.loadLayer(`side_${limb}__short_legs__fur_base`).data;
      const line = raw.loadLayer(`side_${limb}__short_legs__linework`).data;
      let wrong = 0;
      for (let o = 3; o < base.length; o += 4) if ((img[o] !== 0) !== (base[o] !== 0 || line[o] !== 0)) wrong++;
      expect(wrong, limb).toBe(0);
    }
  });

  it.each([512, 1024] as const)('%ipx：只有短腿蓬鬆長尾的尾圖往右上移，花色遮罩與線稿一起移', (resolution) => {
    const sidePool = resolution === 512 ? side512 : cached(loadCatSideAssetPoolFromDirectory(SIDE_DIR, { resolution }));
    const [right, up] = resolution === 512 ? [15, 24] : [31, 47];
    for (const tail of ['fluffy_plume', 'long_straight', 'kinked_kirin', 'short_bobtail']) {
      const tailOf = (body: string): RgbaImage =>
        slot(compose(appearance({ coatPattern: 'calico', tail, body }), { coatLength: 'long' }, sidePool), 'slot_side_tail');
      const base = tailOf('normal');
      const got = tailOf('short_legs');
      if (tail !== 'fluffy_plume') {
        expect(same(got, base), tail).toBe(true);
        continue;
      }
      const want = new Uint8Array(base.data.length);
      let lost = 0;
      for (let y = 0; y < resolution; y++) {
        for (let x = 0; x < resolution; x++) {
          const from = (y * resolution + x) * 4;
          if (x + right < resolution && y >= up) want.set(base.data.subarray(from, from + 4), ((y - up) * resolution + x + right) * 4);
          else if (base.data[from + 3] !== 0) lost++;
        }
      }
      expect(Buffer.compare(got.data, want), tail).toBe(0);
      expect(lost, '位移後不得切掉尾巴').toBe(0);
    }
  }, 120_000);

  it('側面槽尺寸由側面池決定，與正面槽尺寸無關', () => {
    const small = compose(appearance({ coatPattern: 'calico' }), { coatLength: 'long' });
    for (const name of SIDE_SLOT_NAMES) {
      expect([slot(normal, name).width, slot(normal, name).height], name).toEqual([1024, 1024]);
      expect([slot(small, name).width, slot(small, name).height], name).toEqual([512, 512]);
    }
    expect(normal.slots.slot_head.width).toBe(512);
    // 512 與 1024 縮小後為同一張圖（先上色後縮小會有少量捨入差）。
    const half = resampleToResolution(slot(normal, 'slot_side_torso'), 512).data;
    const direct = slot(small, 'slot_side_torso').data;
    let diff = 0;
    for (let i = 0; i < half.length; i++) diff += Math.abs(half[i]! - direct[i]!);
    expect(diff / half.length).toBeLessThan(1);
  });

  it('不支援的尺寸直接拒絕', () => {
    expect(() => createCatSideAssetPool({ names: [], load: () => slot(normal, 'slot_side_tail'), resolution: 256 as never })).toThrow(RangeError);
  });
});
