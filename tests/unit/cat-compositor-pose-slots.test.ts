// SHINUAN-C-POSE-01（#252）Stage 1｜cat-compositor 專用姿勢槽：預設 17 槽不變、includePoseSlots:true 產出 24 槽。
// 使用真實母片（exotic_flat_face + shared_variants + poses）；僅單元層斷言，不替代獨立 QA。

import { writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PetAppearance } from '../../packages/contracts/src/index';
import type { CatAssetPool } from '../../packages/cat-compositor/src/asset-pool';
import { createCatCompositor } from '../../packages/cat-compositor/src/compositor';
import {
  ALL_STAGE_SLOT_NAMES,
  POSE_SLOT_NAMES,
  SLOT_NAMES,
  slotUniqueName,
} from '../../packages/cat-compositor/src/constants';
import { loadCatAssetPoolFromDirectories, loadCatAssetPoolFromDirectory } from '../../packages/cat-compositor/src/node';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const EXOTIC_DIR = join(ROOT, 'assets/cats/exotic_flat_face');
const SHARED_DIR = join(ROOT, 'assets/cats/shared_variants');
const POSES_DIR = join(ROOT, 'assets/cats/poses');

let pool: CatAssetPool;

beforeAll(() => {
  pool = loadCatAssetPoolFromDirectories([EXOTIC_DIR, SHARED_DIR, POSES_DIR], { resolution: 512 });
}, 120_000);

function appearance(coatPattern = 'solid'): PetAppearance {
  return {
    head: 'flat_face',
    ears: 'small_round',
    eyes: 'big_round',
    pupilColor: 'amber',
    coatPattern,
    tail: 'short_bobtail',
    body: 'chubby',
    colorParams: { primaryHex: '#E89246', secondaryHex: '#A8572A', lightnessDelta: 0, saturationDelta: 0 },
  } as unknown as PetAppearance;
}

describe('槽位常數（24 槽）', () => {
  it('SLOT_NAMES 仍為 17 槽；POSE 7 槽；ALL 為 24 槽且順序為 17+7', () => {
    expect(SLOT_NAMES).toHaveLength(17);
    expect(POSE_SLOT_NAMES).toEqual([
      'slot_pose_sleep_curl', 'slot_pose_jump_leap', 'slot_pose_belly_roll',
      'slot_pose_loaf', 'slot_pose_play', 'slot_pose_side_sleep', 'slot_pose_stretch',
    ]);
    expect(ALL_STAGE_SLOT_NAMES).toHaveLength(24);
    expect(ALL_STAGE_SLOT_NAMES.slice(0, 17)).toEqual([...SLOT_NAMES]);
  });

  it('slotUniqueName 支援 1..24', () => {
    expect(slotUniqueName('slot_head')).toBe('slot_head-1');
    expect(slotUniqueName('slot_tail')).toBe('slot_tail-17');
    expect(slotUniqueName('slot_pose_sleep_curl')).toBe('slot_pose_sleep_curl-18');
    expect(slotUniqueName('slot_pose_jump_leap')).toBe('slot_pose_jump_leap-19');
    expect(slotUniqueName('slot_pose_belly_roll')).toBe('slot_pose_belly_roll-20');
    expect(slotUniqueName('slot_pose_loaf')).toBe('slot_pose_loaf-21');
    expect(slotUniqueName('slot_pose_play')).toBe('slot_pose_play-22');
    expect(slotUniqueName('slot_pose_side_sleep')).toBe('slot_pose_side_sleep-23');
    expect(slotUniqueName('slot_pose_stretch')).toBe('slot_pose_stretch-24');
  });
});

describe('compose includePoseSlots', () => {
  it('資產池可載入 poses 目錄（7 姿勢變體 fur_base／linework）', () => {
    for (const v of ['pose_sleep_curl', 'pose_jump_leap', 'pose_belly_roll', 'pose_loaf', 'pose_play', 'pose_side_sleep', 'pose_stretch']) {
      expect(pool.layers.has(`body_torso__${v}__fur_base`)).toBe(true);
      expect(pool.layers.has(`body_torso__${v}__linework`)).toBe(true);
    }
  });

  it('預設（未傳或 false）維持 17 槽、不含姿勢槽，且快取鍵不受影響', () => {
    const c = createCatCompositor(pool, { onWarning: () => undefined });
    const a = appearance();
    const def = c.composeCatParts(a);
    expect(Object.keys(def.slots)).toEqual([...SLOT_NAMES]);
    const off = c.composeCatParts(a, { includePoseSlots: false });
    expect(off.cacheKey).toBe(def.cacheKey);
    expect(Object.keys(off.slots)).toHaveLength(17);
  });

  it('includePoseSlots:true 產出 24 槽（前 17 槽與預設逐位元組相同、姿勢槽尺寸正確且非全透明）', () => {
    const c = createCatCompositor(pool, { onWarning: () => undefined });
    const a = appearance();
    const def = c.composeCatParts(a);
    const full = c.composeCatParts(a, { includePoseSlots: true });
    expect(full.cacheKey).not.toBe(def.cacheKey);
    expect(Object.keys(full.slots)).toEqual([...ALL_STAGE_SLOT_NAMES]);
    for (const slot of SLOT_NAMES) expect(Buffer.from(full.slots[slot].data).equals(Buffer.from(def.slots[slot].data))).toBe(true);
    for (const slot of POSE_SLOT_NAMES) {
      const img = full.slots[slot]!;
      expect(img.width).toBe(512);
      expect(img.height).toBe(512);
      let opaque = 0;
      for (let i = 3; i < img.data.length; i += 4) if (img.data[i]! > 0) opaque++;
      expect(opaque).toBeGreaterThan(0);
    }
  });

  it('姿勢槽使用與 body_torso 相同毛色（花色基因生效：三花貓亦可合成）', () => {
    const c = createCatCompositor(pool, { onWarning: () => undefined });
    const solid = c.composeCatParts(appearance('solid'), { includePoseSlots: true });
    const calico = c.composeCatParts(appearance('calico'), { includePoseSlots: true });
    expect(Object.keys(calico.slots)).toHaveLength(24);
    expect(Buffer.from(solid.slots.slot_pose_sleep_curl!.data).equals(Buffer.from(calico.slots.slot_pose_sleep_curl!.data))).toBe(false);
  });

  it('資產池缺姿勢母片時 includePoseSlots:true 拋出明確錯誤，預設仍可用', () => {
    const noPose = loadCatAssetPoolFromDirectory(EXOTIC_DIR, { resolution: 512 });
    const c = createCatCompositor(noPose, { onWarning: () => undefined });
    expect(Object.keys(c.composeCatParts(appearance()).slots)).toHaveLength(17);
    expect(() => c.composeCatParts(appearance(), { includePoseSlots: true })).toThrow(/includePoseSlots/);
  });
});

describe('#260 pose registration', () => {
  it('tints only visible socks for colorpoint poses and preserves all alpha', () => {
    const output = process.env['SHINUAN_POINT_REFERENCE'];
    const masters = output ? loadCatAssetPoolFromDirectories([EXOTIC_DIR, SHARED_DIR, POSES_DIR], { resolution: 1024 }) : pool;
    const c = createCatCompositor(masters);
    const render = (coatPattern: string) => c.composeCatParts(
      { ...appearance(coatPattern), body: 'normal' }, { includePoseSlots: true }).slots;
    const plain = render('solid');
    const pointed = render('colorpoint');
    const paws = {
      slot_pose_sleep_curl: [[60, 214], [92, 224], [192, 217]],
      slot_pose_jump_leap: [[33, 228], [77, 237], [228, 176], [265, 153]],
      slot_pose_belly_roll: [[113, 134], [157, 112], [251, 176], [183, 212]],
      slot_pose_loaf: [[100, 217]],
      slot_pose_play: [[32, 215], [85, 223], [235, 215], [192, 208]],
      slot_pose_side_sleep: [[25, 187], [65, 200], [272, 185], [245, 195]],
      slot_pose_stretch: [[40, 252], [102, 265], [242, 215]],
    } as const;
    for (const slot of POSE_SLOT_NAMES) {
      const { data, width } = pointed[slot]!;
      const before = plain[slot]!.data;
      const hits = paws[slot].map(() => 0);
      if (output) writeFileSync(join(output, slot + '.rgba'), data);
      const socks = masters.layers.get('body_torso__' + slot.slice(5) + '__mask_bicolor_tuxedo')!;
      let invalid = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] !== before[i + 3]) invalid++;
        if (data[i] === before[i] && data[i + 1] === before[i + 1] && data[i + 2] === before[i + 2]) continue;
        if (!socks.data[i + 3]) invalid++;
        const x = ((i / 4) % width) * 300 / width;
        const y = Math.floor(i / 4 / width) * 300 / width;
        if (Math.abs(x - 150) < 12 && Math.abs(y - 150) < 10) invalid++;
        paws[slot].forEach(([cx, cy], j) => {
          if (Math.hypot(x - cx, y - cy) < 12) hits[j]!++;
        });
      }
      expect(invalid, slot).toBe(0);
      for (const hit of hits) expect(hit, slot).toBeGreaterThan(20);
    }
  }, 60_000);

  it('retains five distinct body silhouettes for each embedded-limb pose', () => {
    const c = createCatCompositor(pool);
    const bodies = ['normal', 'chubby', 'large_fluffy', 'giant_fluffy', 'short_legs'] as const;
    const variants = bodies.map(body =>
      c.composeCatParts({ ...appearance(), body }, { includePoseSlots: true }).slots);
    for (const slot of POSE_SLOT_NAMES) {
      const areas = variants.map(slots => {
        const { data } = slots[slot]!;
        let area = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i]! >= 128) area++;
        return area;
      });
      expect(new Set(areas).size, slot).toBe(bodies.length);
      expect(areas[4]).toBeLessThan(areas[0]!);
      expect(areas[3]).toBeGreaterThan(areas[2]!);
    }
  }, 120_000);

  it('all tail silhouettes reach the shared root without clipping the texture', () => {
    const c = createCatCompositor(pool);
    for (const tail of ['short_bobtail', 'long_straight', 'kinked_kirin', 'fluffy_plume'] as const) {
      const { data, width } = c.composeCatParts({ ...appearance(), tail }).slots.slot_tail;
      let root = 0, border = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i]! < 128) continue;
        const x = (i >> 2) % width, y = Math.floor((i >> 2) / width);
        if (x === 0 || y === 0 || x === width - 1 || y === width - 1) border++;
        if (Math.abs(x - 75) <= 25 && Math.abs(y - 256) <= 25) root++;
      }
      expect(root, tail).toBeGreaterThan(0);
      expect(border, tail).toBe(0);
    }
  }, 120_000);
});
