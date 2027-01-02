// 體型等級外觀（D-HL-24）。開發自測不等於獨立 QA 驗收。

import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PetAppearance } from '../../contracts/src/index';
import { BODY_FIT_TAG, BODY_LEVEL_SLOTS, bodyLevelCacheId, fitBodyLevel } from '../src/body-level';
import { createCatCompositor, type CatCompositor, type ComposedCatParts } from '../src/compositor';
import { RIV_SLOT_NAMES, type RivSlotName } from '../src/constants';
import { loadCatAssetPoolFromDirectories, loadCatSideAssetPoolFromDirectory } from '../src/node';
import { createImage, type RgbaImage } from '../src/raster';
import type { WidgetSnapshotLayout } from '../src/widget-snapshot';

const CATS = resolve(fileURLToPath(new URL('../../../assets/cats', import.meta.url)));
const BODIES = ['normal', 'chubby', 'large_fluffy', 'giant_fluffy', 'short_legs'] as const;
/** 會貼近畫布邊、需要加大畫布的四張。 */
const ENLARGED = ['slot_body_torso', 'slot_chest_ruff', 'slot_leg_L', 'slot_leg_R'];
const ALL = { includePoseSlots: true, includeSideSlots: true, coatLength: 'long' } as const;

const cat = (body: string): PetAppearance => ({
  head: 'flat_face', ears: 'small_round', eyes: 'big_round', body, tail: 'long_straight',
  coatPattern: 'tabby_mackerel', pupilColor: 'emerald',
  colorParams: { primaryHex: '#E89246', secondaryHex: '#A8572A', lightnessDelta: 0, saturationDelta: 0 },
}) as PetAppearance;

const slot = (parts: ComposedCatParts, name: string): RgbaImage => (parts.slots as Record<string, RgbaImage>)[name]!;

/** 不透明範圍，換算成 1024 畫布、以圖中心為原點。 */
function box(image: RgbaImage, unit: number): { left: number; right: number; bottom: number } {
  let left = Infinity, right = -Infinity, bottom = -Infinity;
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      if (image.data[(y * image.width + x) * 4 + 3]! <= 40) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      bottom = y;
    }
  }
  return { left: (left - image.width / 2) / unit, right: (right - image.width / 2) / unit, bottom: (bottom - image.height / 2) / unit };
}

/** 逐位元比對；大圖用 toEqual 很慢。 */
const same = (a: RgbaImage, b: RgbaImage): boolean => a.width === b.width && a.height === b.height && Buffer.compare(a.data, b.data) === 0;

/** 右後腳掌（y 780～830）的最右端。 */
function pawRight({ slots: { slot_leg_R: image } }: ComposedCatParts): number {
  const data = image.data.slice();
  const middle = image.height / 2;
  data.fill(0, 0, Math.round(middle + (780 - 512) / 2) * image.width * 4);
  return box({ ...image, data }, 0.5).right;
}

/** 四邊最外圈的不透明像素數。 */
function edgePixels(image: RgbaImage): number {
  let n = 0;
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const edge = x === 0 || y === 0 || x === image.width - 1 || y === image.height - 1;
      if (edge && image.data[(y * image.width + x) * 4 + 3]! > 40) n++;
    }
  }
  return n;
}

let compositor: CatCompositor;
beforeAll(() => {
  compositor = createCatCompositor(
    loadCatAssetPoolFromDirectories(['exotic_flat_face', 'shared_variants', 'poses', 'pattern_masks', 'limb_masks'].map((d) => join(CATS, d)), { resolution: 512 }),
    { sidePool: loadCatSideAssetPoolFromDirectory(join(CATS, 'side_rig'), { resolution: 512 }) },
  );
}, 120_000);

describe('fitBodyLevel', () => {
  it('等級 0、不處理的圖層與 1×1 透明圖交回同一個物件', () => {
    const image = createImage(64, 64);
    for (const name of RIV_SLOT_NAMES) expect(fitBodyLevel(image, name, 0, 'normal')).toBe(image);
    expect(fitBodyLevel(image, 'slot_head', 2, 'normal')).toBe(image);
    const pixel = createImage(1, 1);
    expect(fitBodyLevel(pixel, 'slot_chest_ruff', 2, 'normal')).toBe(pixel);
  });

  it('不改動輸入；未對齊的資料結果相同；未知體型比照一般體型', () => {
    const data = Uint8Array.from({ length: 64 * 64 * 4 }, (_, i) => (i * 31) % 251);
    const before = data.slice();
    const image = { width: 64, height: 64, data };
    const shifted = new Uint8Array(data.length + 1);
    shifted.set(data, 1);
    for (const name of BODY_LEVEL_SLOTS) {
      const out = fitBodyLevel(image, name, 2, 'normal');
      expect(same(fitBodyLevel({ ...image, data: shifted.subarray(1) }, name, 2, 'normal'), out), name).toBe(true);
      expect(same(fitBodyLevel(image, name, 2, 'toString'), out), name).toBe(true);
    }
    expect(data).toEqual(before);
  });
});

describe('composeCatParts 的體型等級', () => {
  it('省略、0 與無效值是同一筆快取；1、2 各自不同，並含變形規則版本', () => {
    const key = (bodyLevel?: unknown): string => compositor.computeCacheKey(cat('normal'), { bodyLevel } as never);
    const plain = compositor.computeCacheKey(cat('normal'));
    for (const value of [undefined, 0, 3, -1, 1.5, '2', null, NaN]) expect(key(value)).toBe(plain);
    expect(new Set([plain, key(1), key(2)]).size).toBe(3);

    expect(bodyLevelCacheId('cat', undefined)).toBe('cat');
    expect(bodyLevelCacheId('cat', 0)).toBe('cat');
    expect(bodyLevelCacheId('cat', 1)).toBe(`cat|body-1-${BODY_FIT_TAG}`);
    expect(bodyLevelCacheId('cat', 2)).toBe(`cat|body-2-${BODY_FIT_TAG}`);
  });

  it.each(BODIES)('%s：只改指定圖層，四張加大畫布，逐級變寬且沒有切邊', (body) => {
    const levels = ([0, 1, 2] as const).map((bodyLevel) => compositor.composeCatParts(cat(body), { ...ALL, bodyLevel }));
    const [plain, one, two] = levels as [ComposedCatParts, ComposedCatParts, ComposedCatParts];
    expect(two.resolved.bodyLevel).toBe(2);
    for (const name of Object.keys(plain.slots)) {
      const images = levels.map((parts) => slot(parts, name));
      if (!BODY_LEVEL_SLOTS.includes(name as RivSlotName)) {
        expect(same(images[2]!, images[0]!), name).toBe(true);
        continue;
      }
      const size = ENLARGED.includes(name) ? 640 : 512;
      expect(images.map((i) => [i.width, i.height]), name).toEqual([[512, 512], [size, size], [size, size]]);
      for (const image of images.slice(1)) expect(edgePixels(image), name).toBeLessThanOrEqual(edgePixels(images[0]!));
      expect(same(images[1]!, images[2]!), name).toBe(false);
    }
    for (const name of ['slot_body_torso', 'slot_leg_L', 'slot_leg_R', 'slot_side_torso']) {
      const width = levels.map((parts) => { const b = box(slot(parts, name), 0.5); return b.right - b.left; });
      expect(width[1], name).toBeGreaterThan(width[0]!);
      expect(width[2], name).toBeGreaterThan(width[1]!);
    }
    // 理毛：身體逐級變寬，頭頸與舉起的腳掌（y 320 以上）不動。
    for (const name of ['slot_pose_groom_face', 'slot_pose_groom_chest', 'slot_pose_groom_leg']) {
      const images = levels.map((parts) => slot(parts, name));
      const width = images.map((image) => { const b = box(image, 0.5); return b.right - b.left; });
      expect(width[1], name).toBeGreaterThan(width[0]!);
      expect(width[2], name).toBeGreaterThan(width[1]!);
      const top = images.map((image) => image.data.subarray(0, 160 * image.width * 4));
      for (const t of top.slice(1)) expect(Buffer.compare(t, top[0]!), name).toBe(0);
    }
    // 走路、奔跑也用這張身體圖，肚子不可變低；腳掌往外超過 10 會多遮尾巴根部（短腿例外：整條腿外移）。
    for (const image of [one, two]) {
      expect(box(image.slots.slot_body_torso, 0.5).bottom).toBeLessThanOrEqual(box(plain.slots.slot_body_torso, 0.5).bottom);
      if (body !== 'short_legs') expect(pawRight(image)).toBeLessThanOrEqual(pawRight(plain) + 10);
    }
  }, 120_000);
});

describe('靜態快照', () => {
  it('加大畫布的圖層留在原位', () => {
    const pool = loadCatAssetPoolFromDirectories([join(CATS, 'exotic_flat_face'), join(CATS, 'shared_variants')], { resolution: 512 });
    const layout: WidgetSnapshotLayout = { width: 256, height: 256, layers: [{ slot: 'slot_leg_L', scale: 0.4, dx: 26, dy: 26 }] };
    const parts = createCatCompositor(pool, { widgetSnapshotLayout: layout }).composeCatParts(cat('normal'), { bodyLevel: 2 });
    const leg = box(parts.slots.slot_leg_L, 1);
    const shown = box(parts.widgetSnapshot!, 1);
    // 版面中心：26 + 256 × 0.4 = 128.4，正好在快照中心右下 0.4 像素。
    expect(Math.abs(shown.left - (leg.left * 0.4 + 0.4))).toBeLessThan(1.5);
    expect(Math.abs(shown.bottom - (leg.bottom * 0.4 + 0.4))).toBeLessThan(1.5);
  });
});
