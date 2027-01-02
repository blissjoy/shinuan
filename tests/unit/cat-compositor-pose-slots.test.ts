// SHINUAN-C-POSE-01（#252）Stage 1｜cat-compositor 專用姿勢槽：預設 17 槽不變、includePoseSlots:true 產出 27 槽（7 張姿勢＋3 張理毛）。
// 使用真實母片（exotic_flat_face + shared_variants + poses）；僅單元層斷言，不替代獨立 QA。

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PetAppearance } from '../../packages/contracts/src/index';
import type { BodyTrait } from '../../packages/contracts/src/genetics';
import { BODY_LEVEL_SLOTS, fitBodyLevel } from '../../packages/cat-compositor/src/body-level';
import type { CatAssetPool } from '../../packages/cat-compositor/src/asset-pool';
import { buildTintPlan, createCatCompositor } from '../../packages/cat-compositor/src/compositor';
import { faceLineSlotColor, recolorFaceLine } from '../../packages/cat-compositor/src/display-colors';
import { cheekGapMask, fraysPose, furEdgeMask, placeSidePatch } from '../../packages/cat-compositor/src/mask-edges';
import {
  ALL_STAGE_SLOT_NAMES,
  FACE_LINE_SLOT_NAMES,
  GROOM_SLOT_NAMES,
  POSE_SLOT_NAMES,
  SLOT_NAMES,
  slotUniqueName,
} from '../../packages/cat-compositor/src/constants';
import { decodePng, loadCatAssetPoolFromDirectories, loadCatAssetPoolFromDirectory, loadCatSideAssetPoolFromDirectory } from '../../packages/cat-compositor/src/node';
import { resampleToResolution, type RgbaImage } from '../../packages/cat-compositor/src/raster';
import { composeStaticWidgetSnapshot } from '../../packages/cat-compositor/src/widget-snapshot';
import { composeCardSnapshot, composeKitten } from '../../apps/android-vertical-slice/src/compose/kitten-compositor';
import { buildCardSnapshotLayout as buildAppCardLayout } from '../../apps/android-vertical-slice/src/view-model/snapshot-layout';
import { buildCardSnapshotLayout } from '../../apps/web-vertical-slice/src/view-model/snapshot-layout';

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

/** 臉部線條案例，須與 PosePointTest.kt 的 lineCases 一致。 */
const LINE_CASES = [
  ['black', 'solid', '#2B2B2B', '#2E2E2E'],
  ['chocolate', 'solid', '#523A2C', '#3A2A20'],
  ['tabby_dark', 'tabby_mackerel', '#523A2C', '#2B2B2B'],
  ['tortie_dark', 'tortoiseshell', '#2B2B2B', '#DF7D38'],
  ['blue_gray', 'solid', '#7C8690', '#5F6870'],
  ['orange', 'solid', '#DF7D38', '#A8572A'],
  ['colorpoint', 'colorpoint', '#2B2B2B', '#5C3D2E'],
  ['tuxedo', 'bicolor_tuxedo', '#2B2B2B', '#FFFFFF'],
  ['calico', 'calico', '#2B2B2B', '#DF7D38'],
] as const;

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
  it('資產池可載入 poses 目錄（7 姿勢與 3 理毛變體 fur_base／linework）', () => {
    for (const v of ['pose_sleep_curl', 'pose_jump_leap', 'pose_belly_roll', 'pose_loaf', 'pose_play', 'pose_side_sleep', 'pose_stretch', 'pose_groom_face', 'pose_groom_chest', 'pose_groom_leg']) {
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

  it('includePoseSlots:true 產出 27 槽（前 17 槽與預設逐位元組相同、姿勢槽尺寸正確且非全透明）', () => {
    const c = createCatCompositor(pool, { onWarning: () => undefined });
    const a = appearance();
    const def = c.composeCatParts(a);
    const full = c.composeCatParts(a, { includePoseSlots: true });
    expect(full.cacheKey).not.toBe(def.cacheKey);
    expect(Object.keys(full.slots)).toEqual([...ALL_STAGE_SLOT_NAMES, ...GROOM_SLOT_NAMES]);
    for (const slot of SLOT_NAMES) expect(Buffer.from(full.slots[slot].data).equals(Buffer.from(def.slots[slot].data))).toBe(true);
    for (const slot of [...POSE_SLOT_NAMES, ...GROOM_SLOT_NAMES]) {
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
    expect(Object.keys(calico.slots)).toHaveLength(27);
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
      slot_pose_groom_face: [[96, 166], [89, 231], [127, 226], [195, 231]],
      slot_pose_groom_chest: [[92, 258], [127, 264], [186, 259]],
      slot_pose_groom_leg: [[56, 235], [111, 247], [189, 250], [201, 70]],
    } as const;
    for (const slot of [...POSE_SLOT_NAMES, ...GROOM_SLOT_NAMES]) {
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
    for (const slot of [...POSE_SLOT_NAMES, ...GROOM_SLOT_NAMES]) {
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

  it('all tail silhouettes reach their root without clipping the texture', () => {
    const c = createCatCompositor(pool);
    for (const tail of ['short_bobtail', 'long_straight', 'kinked_kirin', 'fluffy_plume'] as const) {
      const { data, width } = c.composeCatParts({ ...appearance(), tail }).slots.slot_tail;
      // #391：短尾縮短後，尾根移到身體後面
      const [rootX, rootY] = tail === 'short_bobtail' ? [75, 312] : [75, 256];
      let root = 0, border = 0;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i]! < 128) continue;
        const x = (i >> 2) % width, y = Math.floor((i >> 2) / width);
        if (x === 0 || y === 0 || x === width - 1 || y === width - 1) border++;
        if (Math.abs(x - rootX) <= 25 && Math.abs(y - rootY) <= 25) root++;
      }
      expect(root, tail).toBeGreaterThan(0);
      expect(border, tail).toBe(0);
    }
  }, 120_000);
});

// #391：短尾須一眼看得出是短的，尾根切口藏在身體後面；其他三種尾型不變。
describe('short_bobtail length (#391)', () => {
  const TAILS = ['short_bobtail', 'long_straight', 'fluffy_plume', 'kinked_kirin'] as const;
  const BODIES = ['normal', 'chubby', 'large_fluffy', 'giant_fluffy', 'short_legs'] as const;
  const SIZE = 512;
  const KOTLIN = 'apps/android-vertical-slice/nitro-png-codec/src/main/java/com/shinuan/pngcodec/compositor/CatCompositorCore.kt';
  const compose = (tail: string, body = 'chubby') =>
    createCatCompositor(pool).composeCatParts({ ...appearance(), tail, body } as unknown as PetAppearance).slots;
  const alphaBox = (data: Uint8Array) => {
    let left = SIZE, right = -1, top = SIZE, bottom = -1;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i]! < 128) continue;
      const x = (i >> 2) % SIZE, y = Math.floor((i >> 2) / SIZE);
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y);
    }
    return { left, width: right - left + 1, height: bottom - top + 1 };
  };

  it('is clearly shorter than every other tail, shortened more in length than in thickness', () => {
    const [bob, ...others] = TAILS.map((tail) => alphaBox(compose(tail).slot_tail.data));
    for (const other of others) expect(bob!.width / other.width).toBeLessThan(0.75);
    // 未縮放的短尾素材為 409×247；長度 0.45（另加藏在身體後的根部 91）、粗細 0.75
    expect(Math.abs(bob!.width - 91 - 409 * 0.45)).toBeLessThan(4);
    expect(Math.abs(bob!.height - 247 * 0.75)).toBeLessThan(4);
  }, 120_000);

  it.each(BODIES)('%s: root cut stays behind the body and the visible part is one short attached piece', (body) => {
    // 版面以 1024 部位圖原寸排版；這裡用 512 圖，所以比例放大一倍
    const card = buildCardSnapshotLayout(SIZE, 1024, 'flat_face', body);
    const layout = { ...card, layers: card.layers.map((l) => ({ ...l, scale: l.scale * 2 })) };
    const place = (slots: ReturnType<typeof compose>, tail: boolean) =>
      composeStaticWidgetSnapshot(slots, { ...layout, layers: layout.layers.filter((l) => (l.slot === 'slot_tail') === tail) }).data;
    const visibleWidth = (tailName: string) => {
      const slots = compose(tailName, body);
      const tail = place(slots, true), cover = place(slots, false);
      const visible = new Set<number>();
      for (let i = 0; i < SIZE * SIZE; i++) if (tail[i * 4 + 3]! >= 128 && cover[i * 4 + 3]! < 128) visible.add(i);
      return { tail, cover, visible };
    };
    const { tail, cover, visible } = visibleWidth('short_bobtail');

    // 切口壓成尾巴最左端的細邊；左端 1/5 都須被身體或腳蓋住，走路、跳躍時才有餘裕
    const { left, width } = alphaBox(tail);
    let exposed = 0;
    for (const i of visible) if (i % SIZE < left + width / 5) exposed++;
    expect(exposed, 'exposed cut').toBe(0);

    // 露出的部分只有一塊，而且緊接身體
    const pieces: { size: number; attached: boolean }[] = [];
    const seen = new Set<number>();
    for (const start of visible) {
      if (seen.has(start)) continue;
      const stack = [start];
      const piece = { size: 0, attached: false };
      seen.add(start);
      while (stack.length > 0) {
        const at = stack.pop()!;
        piece.size++;
        for (const next of [at - 1, at + 1, at - SIZE, at + SIZE]) {
          if (tail[next * 4 + 3]! >= 128 && cover[next * 4 + 3]! >= 128) piece.attached = true;
          if (visible.has(next) && !seen.has(next)) { seen.add(next); stack.push(next); }
        }
      }
      pieces.push(piece);
    }
    const main = pieces.filter((p) => p.size > 20);
    expect(main).toHaveLength(1);
    expect(main[0]!.attached).toBe(true);
    expect(main[0]!.size).toBeGreaterThan(200);

    const reach = (set: ReadonlySet<number>) => Math.max(...[...set].map((i) => i % SIZE));
    const bobReach = reach(visible);
    for (const other of TAILS.slice(1)) expect(reach(visibleWidth(other).visible) - bobReach, other).toBeGreaterThan(15);
  }, 120_000);

  it('keeps the outline of the other three tails', () => {
    // 縮短短尾之前（ae577d4）的輪廓，蓬鬆長尾為 #391 放大後的輪廓；只比對透明度，避免各平台浮點上色差異
    const before = {
      long_straight: '8f9b53f41f5b99db7640ee8a1dd13d8d76c95cf5be28b59e030111ff5a038e35', fluffy_plume: '93c11d7de882b4b58775b8c9ad3a6fa6d4c1de947ada99677fb0f21419e4c8ce', kinked_kirin: '001aeca3015e1b7de12dbbd4e04a1bdb7802a10884e93e702f4bc4f6a307352b',
    } as const;
    for (const [tail, hash] of Object.entries(before)) {
      const alpha = compose(tail).slot_tail.data.filter((_, i) => i % 4 === 3);
      expect.soft(createHash('sha256').update(alpha).digest('hex'), tail).toBe(hash);
    }
  }, 120_000);

  it('Kotlin uses the same tail coefficients and root extension', () => {
    const read = (path: string) => readFileSync(join(ROOT, path), 'utf8');
    const table = (source: string, start: string, end: string) => {
      const from = source.indexOf(start, source.indexOf('function fitSlot') + 1 || source.indexOf('private fun fitSlot'));
      return source.slice(from, source.indexOf(end, from));
    };
    const parse = (block: string, row: RegExp) => Object.fromEntries([...block.matchAll(row)].map(([, tail, body]) => {
      const value: Record<string, number> = { xy: 0 };
      for (const part of body!.split(';').map((p) => p.trim()).filter(Boolean)) {
        const names = part.split('=').map((p) => p.trim());
        const raw = names.pop()!;
        const [a, b] = raw.split('/').map((p) => p.trim());
        const n = raw === 'xx' ? value['xx']! : Number(a) / Number(b ?? 1);
        for (const name of names) value[name] = n;
      }
      return [tail!, value];
    }));
    const ts = parse(table(read('packages/cat-compositor/src/compositor.ts'), 'if (tail) {', '} else {'), /case '(\w+)':([^\n]*?)break;/g);
    const kt = parse(
      table(read(KOTLIN), 'if (tail) {', '} else {'),
      /"(\w+)" -> \{([^}]*)\}/g);
    expect(Object.keys(ts).sort()).toEqual([...TAILS].sort());
    expect(kt).toEqual(ts);
    const extension = (path: string) => /px < 260 .*/.exec(read(path))?.[0].replace(';', '').trim();
    const rule = extension('packages/cat-compositor/src/compositor.ts');
    expect(rule).toContain('px = Math.min(');
    expect(extension(KOTLIN)).toBe(rule);
    for (const row of Object.values(ts)) for (const key of ['xx', 'xy', 'yy', 'rootX', 'rootY']) expect(row[key], key).not.toBeNaN();
  });

  it('writes tail references for the Kotlin comparison', () => {
    const output = process.env['SHINUAN_TAIL_REFERENCE'];
    if (!output) return;
    const masters = loadCatAssetPoolFromDirectories([EXOTIC_DIR, SHARED_DIR], { resolution: 1024 });
    for (const tail of TAILS) {
      const { slots } = createCatCompositor(masters).composeCatParts({ ...appearance('tabby_mackerel'), tail } as unknown as PetAppearance);
      writeFileSync(join(output, `${tail}.rgba`), slots.slot_tail.data);
    }
  }, 120_000);

  // #391：遮罩邊緣修整，案例須與 PosePointTest.kt 的 edgeCases 一致。
  it('writes mask edge references for the Kotlin comparison', () => {
    const output = process.env['SHINUAN_EDGE_REFERENCE'];
    if (!output) return;
    const compositor = createCatCompositor(loadCatAssetPoolFromDirectories([EXOTIC_DIR, SHARED_DIR, POSES_DIR], { resolution: 1024 }));
    const { slots } = compositor.composeCatParts({ ...appearance('bicolor_tuxedo'), head: 'standard_round' });
    writeFileSync(join(output, 'edge_tuxedo_slot_head.rgba'), slots.slot_head.data);
    for (const coat of ['solid', 'calico']) {
      const cat = { ...appearance(coat), head: 'chubby_round' as const };
      const light = { ...cat, colorParams: { ...cat.colorParams, ...(coat === 'solid' ? { primaryHex: '#EBCFA8' } : {}) } };
      writeFileSync(join(output, `edge_light_${coat}_slot_head.rgba`), compositor.composeCatParts(light).slots.slot_head.data);
    }
    const sidePool = loadCatSideAssetPoolFromDirectory(join(ROOT, 'assets/cats/side_rig'), { resolution: 512 });
    const sided = createCatCompositor(pool, { sidePool });
    for (const coat of ['calico', 'tortoiseshell']) {
      const side = sided.composeCatParts(appearance(coat), { includeSideSlots: true }).slots;
      for (const slot of ['slot_side_torso', 'slot_side_tail', 'slot_side_pose_turn_34'] as const) {
        writeFileSync(join(output, `edge_${coat}_${slot}.rgba`), side[slot]!.data);
      }
      // #395 NB-4：標準圓頭與短腿近側腳的色塊位置。
      const short = sided.composeCatParts(
        { ...appearance(coat), head: 'standard_round', body: 'short_legs' } as PetAppearance, { includeSideSlots: true }).slots;
      for (const slot of ['slot_side_head_right', 'slot_side_head_left', 'slot_side_leg_near', 'slot_side_arm_near'] as const) {
        writeFileSync(join(output, `edge_short_${coat}_${slot}.rgba`), short[slot]!.data);
      }
      // #395 NB-3：大簇毛耳與折耳的耳根。
      for (const ears of ['tufted_large', 'folded_tip'] as const) {
        const eared = sided.composeCatParts({ ...appearance(coat), ears } as PetAppearance, { includeSideSlots: true }).slots;
        for (const slot of ['slot_side_ear_near_right', 'slot_side_ear_near_left', 'slot_side_ear_far_right', 'slot_side_ear_far_left'] as const) {
          writeFileSync(join(output, `edge_${ears}_${coat}_${slot}.rgba`), eared[slot]!.data);
        }
      }
      const loaf = compositor.composeCatParts(appearance(coat), { includePoseSlots: true }).slots.slot_pose_loaf;
      writeFileSync(join(output, `edge_${coat}_slot_pose_loaf.rgba`), loaf!.data);
    }
  }, 120_000);

  it('frays the calico loaf patches without touching the alpha or the silhouette edge', () => {
    const plan = buildTintPlan(
      pool.layers.get('body_torso__pose_loaf__fur_base')!,
      pool.layers.get('body_torso__pose_loaf__linework')!,
      new Map([['b', pool.layers.get('body_torso__pose_loaf__mask_calico_patch_b')!]]),
    );
    const mask = plan.masks.get('b')!;
    const shown = furEdgeMask(plan.width, plan.height, plan.template, plan.offsets, mask);
    expect(shown).toHaveLength(mask.length);
    let changed = 0, before = 0, after = 0;
    for (let j = 0; j < mask.length; j++) {
      if (Math.abs(mask[j]! - shown[j]!) > 64) changed++;
      before += mask[j]!;
      after += shown[j]!;
    }
    expect(changed).toBeGreaterThan(500);
    // 色塊大小不變，只改邊緣形狀。
    expect(Math.abs(after / before - 1)).toBeLessThan(0.05);
    const c = createCatCompositor(pool);
    const loaf = (coat: string) => c.composeCatParts(appearance(coat), { includePoseSlots: true }).slots.slot_pose_loaf!.data;
    const plain = loaf('solid'), calico = loaf('calico');
    for (let i = 3; i < plain.length; i += 4) if (plain[i] !== calico[i]) throw new Error('alpha changed');
  }, 120_000);

  it('理毛的三花、玳瑁色塊為毛邊，處理高度以下與輪廓不變', () => {
    expect(['solid', 'colorpoint'].map((coat) => fraysPose(coat, 'pose_groom_face'))).toEqual([0, 0]);
    expect(fraysPose('calico', 'pose_play')).toBe(0);
    const c = createCatCompositor(pool);
    const plain = c.composeCatParts(appearance('solid'), { includePoseSlots: true }).slots;
    for (const coat of ['calico', 'tortoiseshell']) {
      const slots = c.composeCatParts(appearance(coat), { includePoseSlots: true }).slots;
      for (const slot of GROOM_SLOT_NAMES) {
        const variant = slot.slice(5), until = fraysPose(coat, variant);
        expect(until, variant).toBeGreaterThan(0);
        const plan = buildTintPlan(
          pool.layers.get(`body_torso__${variant}__fur_base`)!,
          pool.layers.get(`body_torso__${variant}__linework`)!,
          new Map([['m', pool.layers.get(`body_torso__${variant}__mask_calico_patch_b`)!]]),
        );
        const mask = plan.masks.get('m')!;
        const shown = furEdgeMask(plan.width, plan.height, plan.template, plan.offsets, mask, 1, until);
        let above = 0, below = 0;
        for (let j = 0; j < mask.length; j++) {
          if (mask[j] === shown[j]) continue;
          if (Math.floor(plan.offsets[j]! / 4 / plan.width) * 1024 / plan.height >= until) below++;
          else if (Math.abs(mask[j]! - shown[j]!) > 64) above++;
        }
        expect(above, `${coat} ${slot}`).toBeGreaterThan(300);
        expect(below, `${coat} ${slot}`).toBe(0);
        const a = plain[slot]!.data, b = slots[slot]!.data;
        for (let i = 3; i < a.length; i += 4) if (a[i] !== b[i]) throw new Error('alpha changed');
      }
    }
  }, 120_000);

  it('側面色塊：短腿近側腳不在身體下緣留色帶（#395 NB-4）', () => {
    const size = 512;
    const side = loadCatSideAssetPoolFromDirectory(join(ROOT, 'assets/cats/side_rig'), { resolution: size });
    const place = (key: string, name: string) => {
      const plan = buildTintPlan(side.loadLayer(`${key}__fur_base`), side.loadLayer(`${key}__linework`),
        new Map([['m', side.loadLayer(`${key}__${name}`)]]));
      const mask = plan.masks.get('m')!;
      const placed = placeSidePatch(key, name, plan.width, plan.height, plan.offsets, mask);
      /** 1024 座標區塊內的遮罩總量。 */
      const sum = (m: Uint8Array, x0: number, y0: number, x1: number, y1: number): number => {
        let total = 0;
        for (let j = 0; j < m.length; j++) {
          const p = plan.offsets[j]! / 4, x = (p % size) * 2, y = Math.floor(p / size) * 2;
          if (x >= x0 && x < x1 && y >= y0 && y < y1) total += m[j]!;
        }
        return total;
      };
      return { mask, placed, sum };
    };
    for (const [key, drop] of [['side_leg_near__short_legs', 660], ['side_arm_near__short_legs', 590]] as const) {
      const orange = place(key, 'mask_calico_patch_a');
      expect(orange.sum(orange.mask, 0, 0, 1024, drop), key).toBeGreaterThan(0);
      expect(orange.sum(orange.placed, 0, 0, 1024, drop), key).toBe(0);
      expect(orange.sum(orange.placed, 0, drop + 40, 1024, 1024), key).toBe(orange.sum(orange.mask, 0, drop + 40, 1024, 1024));
    }
    for (const name of ['mask_calico_patch_b', 'mask_tortoiseshell']) {
      const dark = place('side_leg_near__short_legs', name);
      expect(dark.sum(dark.mask, 500, 600, 1024, 680), name).toBeGreaterThan(0);
      expect(dark.sum(dark.placed, 500, 600, 1024, 680), name).toBe(0);
    }
    // 小腿自己的深色塊不動。
    const calf = place('side_leg_near__short_legs', 'mask_calico_patch_b');
    expect(calf.sum(calf.placed, 0, 730, 1024, 1024)).toBe(calf.sum(calf.mask, 0, 730, 1024, 1024));
    // 其他頭型與標準體型沿用原遮罩。
    for (const key of ['side_head__standard_round', 'side_head__flat_face', 'side_leg_near__normal']) {
      const other = place(key, 'mask_calico_patch_a');
      expect(other.placed, key).toBe(other.mask);
    }
  }, 120_000);

  it('標準圓頭朝右兩塊橘之間留一道平順的白毛，不碰到眼睛（#395 NB-4）', () => {
    const side = loadCatSideAssetPoolFromDirectory(join(ROOT, 'assets/cats/side_rig'), { resolution: 512 });
    const { slots } = createCatCompositor(pool, { sidePool: side }).composeCatParts(
      { ...appearance('calico'), head: 'standard_round' } as PetAppearance, { includeSideSlots: true });
    const head = slots.slot_side_head_right!.data;
    /** 橘毛藍色偏低，白毛三色接近。座標為 1024。 */
    const orange = (x: number, y: number): boolean => {
      const i = ((y >> 1) * 512 + (x >> 1)) * 4;
      return head[i]! - head[i + 2]! > 80;
    };
    const centers: number[] = [];
    for (let x = 366; x < 420; x += 2) {
      const gap: number[] = [];
      for (let y = 440; y < 560; y += 2) if (!orange(x, y)) gap.push(y);
      expect(gap.length, `x=${x}`).toBeGreaterThan(8);
      expect(gap.at(-1)! - gap[0]!, `x=${x} 間隔不中斷`).toBeLessThan(gap.length * 2 + 4);
      centers.push((gap[0]! + gap.at(-1)!) / 2);
    }
    expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(24);
    // 眼角前就收尖。
    for (let y = 440; y < 490; y += 2) expect(orange(464, y), `y=${y}`).toBe(true);

    const mask = new Uint8Array([200, 200]), offsets = new Uint32Array([4 * (247 * 512 + 180), 4 * (247 * 512 + 240)]);
    expect([...cheekGapMask('side_head__standard_round', 'mask_calico_patch_a', 512, offsets, mask)]).toEqual([0, 200]);
    expect(cheekGapMask('side_head__standard_round', 'mask_calico_patch_a_left', 512, offsets, mask)).toBe(mask);
    expect(cheekGapMask('side_head__flat_face', 'mask_calico_patch_a', 512, offsets, mask)).toBe(mask);
  }, 120_000);

  it('大簇毛耳與折耳：近側耳根收掉灰暈，遠側耳背順勢下降沒有直線切邊（#395 NB-3）', () => {
    const side = loadCatSideAssetPoolFromDirectory(join(ROOT, 'assets/cats/side_rig'), { resolution: 512 });
    const compositor = createCatCompositor(pool, { sidePool: side });
    const compose = (ears: string) => compositor.composeCatParts({ ...appearance(), ears } as PetAppearance, { includeSideSlots: true }).slots;
    const raw = (part: string) => {
      const line = side.loadLayer(`${part}__linework`);
      return { line: line.data, whole: buildTintPlan(side.loadLayer(`${part}__fur_base`), line, new Map()).template };
    };
    for (const ears of ['tufted_large', 'folded_tip']) {
      const slots = compose(ears);
      const near = slots.slot_side_ear_near_right!.data, { line, whole } = raw(`side_ear_near__${ears}`);
      let before = 0, after = 0;
      for (let i = 3; i < near.length; i += 4) {
        const y = Math.floor(i / 4 / 512) * 2;
        if (near[i]! < line[i]!) throw new Error('linework faded');
        // 耳根斜線以上不動。
        if (y < 200 && near[i] !== whole[i]) throw new Error(`changed above the root at y=${y}`);
        // 只看毛底：扣掉線稿後的半透明像素就是灰暈。
        if (y >= 330 && line[i]! < 16) {
          if (whole[i]! > 16 && whole[i]! < 240) before++;
          if (near[i]! > 16 && near[i]! < 240) after++;
        }
      }
      expect(before, ears).toBeGreaterThan(0);
      expect(after / before, ears).toBeLessThan(0.7);

      const far = slots.slot_side_ear_far_right!.data;
      /** 該欄第一個不透明像素（512 座標）。 */
      const top = (x: number): number => {
        for (let y = 0; y < 512; y++) if (far[(y * 512 + x) * 4 + 3]! >= 128) return y;
        return -1;
      };
      for (let x = 236; x < 285; x++) {
        expect(top(x), `${ears} x=${x}`).toBeGreaterThan(0);
        expect(Math.abs(top(x) - top(x + 1)), `${ears} x=${x}`).toBeLessThanOrEqual(8);
      }
      expect(top(236) - top(280), ears).toBeGreaterThan(15);
    }
    const plain = compose('pointed_medium');
    for (const [slot, part] of [['slot_side_ear_near_right', 'side_ear_near'], ['slot_side_ear_far_right', 'side_ear_far']] as const) {
      const { whole } = raw(`${part}__pointed_medium`), data = plain[slot]!.data;
      for (let i = 3; i < data.length; i += 4) if (data[i] !== whole[i]) throw new Error(`${slot} changed`);
    }
  }, 120_000);

  it('轉身中間那一格的頸部切邊往後腦補滿，其餘像素不變（#395 NB-5）', () => {
    const side = loadCatSideAssetPoolFromDirectory(join(ROOT, 'assets/cats/side_rig'), { resolution: 512 });
    const { slots } = createCatCompositor(pool, { sidePool: side }).composeCatParts(appearance(), { includeSideSlots: true });
    const raw = (pose: string) => buildTintPlan(side.loadLayer(`side_torso__${pose}__fur_base`), side.loadLayer(`side_torso__${pose}__linework`), new Map()).template;
    const source = raw('pose_turn_34'), filled = slots.slot_side_pose_turn_34!.data;
    let before = 0, after = 0;
    for (let i = 3; i < filled.length; i += 4) {
      const p = (i - 3) / 4, x = (p % 512) * 2, y = Math.floor(p / 512) * 2;
      if (x >= 398 && x < 440 && y >= 404 && y < 480) {
        if (source[i]! >= 128) before++;
        if (filled[i]! >= 128) after++;
        if (filled[i]! < source[i]!) throw new Error('alpha reduced');
      } else if (filled[i] !== source[i]) throw new Error(`changed outside the nape at ${x},${y}`);
    }
    expect(after - before).toBeGreaterThan(150);
    const profile = raw('pose_turn_profile');
    for (let i = 3; i < profile.length; i += 4) if (slots.slot_side_pose_turn_profile!.data[i] !== profile[i]) throw new Error('profile changed');
  }, 120_000);

  it('fades the tuxedo chin mask only along the standard_round silhouette', () => {
    const c = createCatCompositor(pool);
    const head = (coat: string) => c.composeCatParts({ ...appearance(coat), head: 'standard_round' }).slots.slot_head.data;
    const plain = head('solid'), tux = head('bicolor_tuxedo');
    const white = (x: number, y: number) => tux[(y * SIZE + x) * 4 + 2]! - plain[(y * SIZE + x) * 4 + 2]!;
    // 下巴中線由下往上的第一個不透明像素：露出主色；往內 12 像素仍是白毛。
    let bottom = SIZE - 1;
    while (plain[(bottom * SIZE + SIZE / 2) * 4 + 3]! < 128) bottom--;
    expect(white(SIZE / 2, bottom)).toBeLessThan(white(SIZE / 2, bottom - 12) / 2);
    expect(white(SIZE / 2, bottom - 12)).toBeGreaterThan(60);
    for (let i = 3; i < tux.length; i += 4) if (tux[i] !== plain[i]) throw new Error('alpha changed');
  }, 120_000);

  // #391：深色貓鼻頭提亮，案例須與 PosePointTest.kt 的 noseCases 一致。
  it('writes nose references for the Kotlin comparison', () => {
    const output = process.env['SHINUAN_NOSE_REFERENCE'];
    if (!output) return;
    const compositor = createCatCompositor(loadCatAssetPoolFromDirectories([EXOTIC_DIR, SHARED_DIR], { resolution: 1024 }));
    for (const [id, coatPattern, primaryHex, secondaryHex, hex] of [
      ['black', 'solid', '#2B2B2B', '#2E2E2E', '#2E2B2B'],
      ['chocolate', 'solid', '#523A2C', '#3A2A20', '#5C4338'],
      ['blue_gray', 'solid', '#7C8690', '#5F6870', '#6E7782'],
      ['orange', 'solid', '#DF7D38', '#A8572A', '#E89993'],
      ['colorpoint', 'colorpoint', '#F0E2CE', '#5C3D2E', '#4A3728'],
      ['tuxedo', 'bicolor_tuxedo', '#2B2B2B', '#FFFFFF', '#2E2B2B'],
      ['calico', 'calico', '#2B2B2B', '#DF7D38', '#2E2B2B'],
    ] as const) {
      const app = { ...appearance(coatPattern), colorParams: { primaryHex, secondaryHex, lightnessDelta: 0, saturationDelta: 0 } };
      const { slots } = compositor.composeCatParts(app, { noseColor: { id: 'n', hex, secondaryHex: null } });
      writeFileSync(join(output, `nose_${id}.rgba`), slots.slot_nose.data);
    }
  }, 120_000);

  // #391：卡片嘴線與側面閉眼換色，案例見 LINE_CASES。
  it('writes face line references for the Kotlin comparison', () => {
    const output = process.env['SHINUAN_LINE_REFERENCE'];
    if (!output) return;
    const small = (image: Parameters<typeof resampleToResolution>[0]) => resampleToResolution(image, 256);
    const full = loadCatAssetPoolFromDirectories([EXOTIC_DIR, SHARED_DIR], { resolution: 1024 });
    // 原生卡片以 256 母片合成；網頁版排版只支援 1024 母片，要用 App 版。
    const layers = new Map([...full.layers].map(([name, image]) => [name, small(image)] as const));
    const overlay = (name: string) => small(decodePng(readFileSync(join(EXOTIC_DIR, `${name}__linework.png`))));
    const overlays = { mouth: overlay('mouth_expr__smile'), whiskers: overlay('whiskers__standard') };
    const compositor = createCatCompositor({ resolution: 256 as unknown as CatAssetPool['resolution'], layers });
    const sided = createCatCompositor(pool, { sidePool: loadCatSideAssetPoolFromDirectory(join(ROOT, 'assets/cats/side_rig'), { resolution: 512 }) });
    for (const [id, coatPattern, primaryHex, secondaryHex] of LINE_CASES) {
      const cat = { ...appearance(coatPattern), colorParams: { primaryHex, secondaryHex, lightnessDelta: 0, saturationDelta: 0 } };
      writeFileSync(join(output, `line_card_${id}.rgba`), composeCardSnapshot(composeKitten(compositor, cat, () => 0), 256, 'flat_face', overlays).data);
      const { slots } = sided.composeCatParts(cat, { includeSideSlots: true });
      writeFileSync(join(output, `line_closed_${id}.rgba`), slots.slot_side_eye_closed!.data);
    }
  }, 120_000);

  // #395：舞台與懸浮窗的 9 張線稿。每張 4 MB，只交付像素雜湊；設有環境變數時寫檔供 Kotlin 比對。
  it('writes stage line hashes for the Kotlin comparison', () => {
    const hash = (data: Uint8Array) => createHash('sha256').update(data).digest('hex');
    const originals = FACE_LINE_SLOT_NAMES.map((slot) => {
      const dir = [EXOTIC_DIR, SHARED_DIR].find((d) => existsSync(join(d, `${slot}.png`)))!;
      return [slot, decodePng(readFileSync(join(dir, `${slot}.png`)))] as const;
    });
    const lines: string[] = [];
    for (const [id, coatPattern, primaryHex, secondaryHex] of LINE_CASES) {
      const colors = { primaryHex, secondaryHex, lightnessDelta: 0, saturationDelta: 0 };
      const changed: string[] = [];
      for (const [slot, original] of originals) {
        const digest = hash(recolorFaceLine(original, faceLineSlotColor(slot, coatPattern, colors)).data);
        if (digest !== hash(original.data)) changed.push(slot);
        lines.push(`${id} ${slot} ${digest}`);
      }
      const dark = ['black', 'chocolate', 'tabby_dark'].includes(id);
      expect(changed, id).toEqual(dark ? [...FACE_LINE_SLOT_NAMES] : id === 'tuxedo' ? FACE_LINE_SLOT_NAMES.slice(6) : []);
    }
    const output = process.env['SHINUAN_STAGE_LINE_REFERENCE'];
    if (output) writeFileSync(join(output, 'stage_lines.txt'), lines.join('\n'));
  }, 120_000);

  // D-HL-24：體型等級。圖多且大，只交付像素雜湊；案例與 PosePointTest.kt 一致。
  it('writes body level hashes for the Kotlin comparison', () => {
    const output = process.env['SHINUAN_BODY_LEVEL_REFERENCE'];
    if (!output) return;
    const digest = ({ width, height, data }: RgbaImage) => `${width}x${height} ${createHash('sha256').update(data).digest('hex')}`;
    const levels = [0, 1, 2] as const;
    // 末項為未知體型，須回退成一般體型。
    const bodies = ['normal', 'chubby', 'short_legs', 'large_fluffy', 'giant_fluffy', 'mystery'];
    const lines: string[] = [];

    // 只驗變形：不經合成，涵蓋縮小解析度與除不盡的邊長。
    for (const width of [1024, 512, 256, 300]) {
      const image = { width, height: width, data: Uint8Array.from({ length: width * width * 4 }, (_, i) => (i * 31) % 251) };
      for (const body of bodies) {
        for (const slot of [...BODY_LEVEL_SLOTS, 'slot_head'] as const) {
          for (const level of levels) lines.push(`fit ${width} ${body} ${slot} ${level} ${digest(fitBodyLevel(image, slot, level, body))}`);
        }
      }
    }

    // 完整合成：正面與姿勢 1024、側面 512、卡片 256。
    const full = loadCatAssetPoolFromDirectories([EXOTIC_DIR, SHARED_DIR, POSES_DIR], { resolution: 1024 });
    const layers = new Map([...full.layers].map(([name, image]) => [name, resampleToResolution(image, 256)] as const));
    const stage = createCatCompositor(full, {
      cacheCapacity: 0, onWarning: () => undefined,
      sidePool: loadCatSideAssetPoolFromDirectory(join(ROOT, 'assets/cats/side_rig'), { resolution: 512 }),
    });
    for (const body of bodies) {
      const card = createCatCompositor({ resolution: 256 as unknown as CatAssetPool['resolution'], layers }, {
        cacheCapacity: 0, onWarning: () => undefined,
        widgetSnapshotLayout: buildAppCardLayout(256, 256, 'flat_face', body === 'mystery' ? 'normal' : (body as BodyTrait)),
      });
      const cat = { ...appearance('tabby_mackerel'), body } as PetAppearance;
      for (const coatLength of ['short', 'long'] as const) {
        for (const bodyLevel of levels) {
          const id = `${body} ${coatLength} ${bodyLevel}`;
          const { slots } = stage.composeCatParts(cat, { coatLength, bodyLevel, includePoseSlots: true, includeSideSlots: true });
          for (const slot of BODY_LEVEL_SLOTS) lines.push(`stage ${id} ${slot} ${digest((slots as Record<string, RgbaImage>)[slot]!)}`);
          lines.push(`card ${id} ${digest(card.composeCatParts(cat, { coatLength, bodyLevel }).widgetSnapshot!)}`);
        }
      }
    }
    writeFileSync(join(output, 'body_level.txt'), lines.join('\n'));
  }, 900_000);
});
