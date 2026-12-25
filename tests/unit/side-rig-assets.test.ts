// #292 階段 A｜側面零件（assets/cats/side_rig）：組合完整、花色遮罩齊全、清冊例外合理、可由母片逐位元組重現。
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { GROUPS, buildGroup, splitAliases } from '../../scripts/art-pipeline/build-side-rig.mjs';
import { EARS, EYES, HEADS, LIMBS, LIMB_VARIANTS, POSES, SLOTS, TAILS, TORSOS } from '../../scripts/art-pipeline/side-rig/layout.mjs';

const DIR = join(fileURLToPath(new URL('../../', import.meta.url)), 'assets/cats/side_rig');
const manifest = JSON.parse(readFileSync(join(DIR, 'manifest.json'), 'utf8'));
const files = new Set<string>(manifest.files.map((f: { file: string }) => f.file.replace(/\.png$/, '')));
const aliases: Record<string, string> = manifest.aliases;
const has = (key: string) => files.has(key) || `${key}.png` in aliases;
const missing = (keys: string[]) => keys.filter((k) => !has(k));
const withLayers = (part: string, ids: string[], layers: string[]) => ids.flatMap((id) => layers.map((l) => `${part}__${id}__${l}`));

const BASE = ['fur_base', 'linework'];
const COMMON = ['mask_calico_patch_a', 'mask_calico_patch_b'];
const heads = Object.keys(HEADS);

describe('side_rig：任何基因組合都有側面素材', () => {
  it('四種頭型：毛底、線稿、鼻子與全部花色，朝左的三花色塊另備', () => {
    expect(heads).toEqual(['standard_round', 'chubby_round', 'flat_face', 'square_muzzle']);
    expect(missing(withLayers('side_head', heads, [...BASE, ...COMMON, 'mask_nose', 'mask_colorpoint', 'mask_tabby_mackerel', 'mask_bicolor_tuxedo', 'mask_starry_rare', 'mask_calico_patch_a_left', 'mask_calico_patch_b_left']))).toEqual([]);
  });

  it('四種耳型的近側與遠側', () => {
    const ids = ['pointed_medium', 'small_round', 'tufted_large', 'folded_tip'];
    for (const side of ['near', 'far'] as const) {
      expect(Object.keys(EARS[side])).toEqual(ids);
      expect(missing(withLayers(`side_ear_${side}`, ids, [...BASE, ...COMMON, 'mask_colorpoint', 'mask_calico_patch_a_left', 'mask_calico_patch_b_left']))).toEqual([]);
    }
  });

  it('眼睛：每種頭型配三種眼型與閉眼；只有標準圓頭看得到遠側眼', () => {
    const pairs = heads.flatMap((h) => Object.keys(EYES).map((e) => `${h}_${e}`));
    expect(pairs).toHaveLength(12);
    expect(missing(withLayers('side_eye_open', pairs, ['base', 'linework']))).toEqual([]);
    expect(missing(withLayers('side_eye_closed', heads, ['linework']))).toEqual([]);
    expect([...files].filter((f) => f.endsWith('mask_iris_far')).every((f) => f.startsWith('side_eye_open__standard_round_'))).toBe(true);
  });

  it('身體、尾巴、胸毛與四張轉身身體', () => {
    const masks = [...BASE, ...COMMON, 'mask_tabby_mackerel', 'mask_starry_rare'];
    expect(missing(withLayers('side_torso', Object.keys(TORSOS), [...masks, 'mask_bicolor_tuxedo']))).toEqual([]);
    expect(missing(withLayers('side_torso', Object.keys(POSES), [...masks, 'mask_bicolor_tuxedo', 'mask_colorpoint']))).toEqual([]);
    expect(missing(withLayers('side_tail', Object.keys(TAILS), [...masks, 'mask_colorpoint']))).toEqual([]);
    expect(missing(withLayers('side_chest_ruff', ['side', ...Object.keys(POSES)], [...BASE, 'mask_bicolor_tuxedo']))).toEqual([]);
  });

  it('四肢三種體型；短腿貓使用自己的腿', () => {
    const variants = Object.keys(LIMB_VARIANTS);
    expect(variants).toEqual(['normal', 'chubby', 'short_legs']);
    for (const part of Object.keys(LIMBS)) {
      expect(missing(withLayers(part, variants, [...BASE, ...COMMON, 'mask_colorpoint', 'mask_tabby_mackerel', 'mask_bicolor_tuxedo']))).toEqual([]);
    }
  });

  it('清冊的槽位與座標表一致，且每個零件都有槽位', () => {
    expect(manifest.layout.slots.map((s: { part: string }) => s.part)).toEqual(SLOTS.map((s: { part: string }) => s.part));
    const slots = new Set(SLOTS.map((s: { part: string }) => s.part));
    expect([...files].filter((f) => !slots.has(f.split('__')[0] ?? ''))).toEqual([]);
  });
});

describe('side_rig：清冊例外', () => {
  it('沒有花色的遮罩只限近側前腳的玳瑁，且確實沒有檔案', () => {
    expect(manifest.emptyMasks).toEqual(['chubby', 'normal', 'short_legs'].map((v) => `side_arm_near__${v}__mask_tortoiseshell`));
    expect(manifest.emptyMasks.filter(has)).toEqual([]);
  });

  it('別名指向存在的檔案，自己沒有檔案；檔案內容互不重複', () => {
    for (const [name, target] of Object.entries(aliases)) {
      expect(existsSync(join(DIR, target))).toBe(true);
      expect(existsSync(join(DIR, name))).toBe(false);
    }
    expect(new Set(manifest.files.map((f: { sha256: string }) => f.sha256)).size).toBe(manifest.files.length);
  });

  it('splitAliases：內容相同者以檔名排序的第一個為準', () => {
    const r = splitAliases([{ file: 'b.png', sha256: 'x' }, { file: 'a.png', sha256: 'x' }, { file: 'c.png', sha256: 'y' }]);
    expect(r.files.map((f: { file: string }) => f.file)).toEqual(['a.png', 'c.png']);
    expect(r.aliases).toEqual({ 'b.png': 'a.png' });
  });
});

describe('side_rig：可由母片重現', () => {
  // 全量比對為 `build-side-rig.mjs --verify`；這裡各類抽一組重算。
  it.each([['head', 'square_muzzle'], ['ear', 'near', 'folded_tip'], ['limb', 'side_leg_near', 'short_legs'], ['tail', 'short_bobtail']])('%s %s %s', (...key) => {
    const group = GROUPS.find((g: string[]) => key.filter(Boolean).every((k, i) => g[i] === k));
    expect(group).toBeDefined();
    const out = buildGroup(group as [string, ...string[]]).filter((r: { bytes?: Uint8Array | null }) => r.bytes);
    expect(out.length).toBeGreaterThan(3);
    for (const { entry, bytes } of out) {
      const file = aliases[entry.file] ?? entry.file;
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(manifest.files.find((f: { file: string }) => f.file === file).sha256);
    }
  }, 120_000);
});
