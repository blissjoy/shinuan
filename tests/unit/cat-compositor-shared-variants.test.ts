// SHINUAN-ART-WIRE-B-01（#209）｜B 組 shared_variants 接線：多目錄資產池、15 變體生效、短腿四肢、缺遮罩警告。
// 使用真實母片（assets/cats/exotic_flat_face 與 assets/cats/shared_variants）；僅單元層斷言，不替代獨立 QA。

import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { CoatPatternTrait, PetAppearance } from '../../packages/contracts/src/index';
import type { CatAssetPool } from '../../packages/cat-compositor/src/asset-pool';
import { createCatCompositor } from '../../packages/cat-compositor/src/compositor';
import type { SlotName } from '../../packages/cat-compositor/src/constants';
import {
  encodePng,
  loadCatAssetPoolFromDirectories,
  loadCatAssetPoolFromDirectory,
} from '../../packages/cat-compositor/src/node';
import type { RgbaImage } from '../../packages/cat-compositor/src/raster';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const EXOTIC_DIR = join(ROOT, 'assets/cats/exotic_flat_face');
const SHARED_DIR = join(ROOT, 'assets/cats/shared_variants');

// PIT-023：重負載測試明定時限
const HEAVY_TIMEOUT = 120_000;

let exoticPool: CatAssetPool;
let mergedPool: CatAssetPool;

beforeAll(() => {
  exoticPool = loadCatAssetPoolFromDirectory(EXOTIC_DIR, { resolution: 512 });
  mergedPool = loadCatAssetPoolFromDirectories([EXOTIC_DIR, SHARED_DIR, join(ROOT, 'assets/cats/limb_masks'), join(ROOT, 'assets/cats/pattern_masks')], { resolution: 512 });
}, HEAVY_TIMEOUT);

function appearance(overrides: Partial<Record<string, unknown>> = {}): PetAppearance {
  return {
    head: 'flat_face',
    ears: 'small_round',
    eyes: 'big_round',
    pupilColor: 'amber',
    coatPattern: 'solid',
    tail: 'short_bobtail',
    body: 'chubby',
    colorParams: { primaryHex: '#E89246', secondaryHex: '#A8572A', lightnessDelta: 0, saturationDelta: 0 },
    ...overrides,
  } as unknown as PetAppearance;
}

const hash = (img: RgbaImage): string => createHash('sha256').update(img.data).digest('hex');
const noop = (): undefined => undefined;

describe('loadCatAssetPoolFromDirectories（AC-1）', () => {
  it('兩目錄合併為單一資產池，包含兩邊的圖層', () => {
    expect(mergedPool.layers.has('head__flat_face__fur_base')).toBe(true);
    expect(mergedPool.layers.has('head__standard_round__fur_base')).toBe(true);
    expect(mergedPool.layers.size).toBeGreaterThan(exoticPool.layers.size);
  });

  it('單目錄函式行為不變：只載入加菲目錄時沒有 B 組圖層', () => {
    expect(exoticPool.layers.has('head__standard_round__fur_base')).toBe(false);
  });

  it('兩目錄出現同名圖層時拋出明確錯誤', () => {
    const base = mkdtempSync(join(tmpdir(), 'shinuan-dup-'));
    const a = join(base, 'a');
    const b = join(base, 'b');
    mkdirSync(a);
    mkdirSync(b);
    const px: RgbaImage = { width: 1, height: 1, data: new Uint8Array([0, 0, 0, 0]) };
    writeFileSync(join(a, 'head__dup_variant__fur_base.png'), encodePng(px));
    writeFileSync(join(b, 'head__dup_variant__fur_base.png'), encodePng(px));
    expect(() => loadCatAssetPoolFromDirectories([a, b])).toThrow(/head__dup_variant__fur_base.*重複/);
  });

  it('非預合成器圖層同名不判定為重名', () => {
    const base = mkdtempSync(join(tmpdir(), 'shinuan-nondup-'));
    const a = join(base, 'a');
    const b = join(base, 'b');
    mkdirSync(a);
    mkdirSync(b);
    const px: RgbaImage = { width: 1, height: 1, data: new Uint8Array([0, 0, 0, 0]) };
    writeFileSync(join(a, 'mouth_expr__yawn__linework.png'), encodePng(px));
    writeFileSync(join(b, 'mouth_expr__yawn__linework.png'), encodePng(px));
    expect(loadCatAssetPoolFromDirectories([a, b]).layers.size).toBe(0);
  });
});

const VARIANT_CASES: ReadonlyArray<readonly [string, string, SlotName]> = [
  ['head', 'standard_round', 'slot_head'],
  ['head', 'chubby_round', 'slot_head'],
  ['head', 'square_muzzle', 'slot_head'],
  ['ears', 'pointed_medium', 'slot_ear_L'],
  ['ears', 'tufted_large', 'slot_ear_L'],
  ['ears', 'folded_tip', 'slot_ear_L'],
  ['eyes', 'almond', 'slot_eye_socket_L'],
  ['eyes', 'droopy_cute', 'slot_eye_socket_L'],
  ['body', 'normal', 'slot_body_torso'],
  ['body', 'short_legs', 'slot_body_torso'],
  ['body', 'large_fluffy', 'slot_body_torso'],
  ['body', 'giant_fluffy', 'slot_body_torso'],
  ['tail', 'long_straight', 'slot_tail'],
  ['tail', 'fluffy_plume', 'slot_tail'],
  ['tail', 'kinked_kirin', 'slot_tail'],
];

describe('B 組 15 個變體生效（AC-2）', () => {
  it.each(VARIANT_CASES)('%s=%s 不再 variant_fallback，且槽位與加菲基準不同', (field, variant, slot) => {
    const merged = createCatCompositor(mergedPool, { onWarning: noop });
    const baseline = merged.composeCatParts(appearance());
    const parts = merged.composeCatParts(appearance({ [field]: variant }));
    expect(parts.warnings.filter((w) => w.code === 'variant_fallback')).toEqual([]);
    expect((parts.variants as Record<string, string>)[field]).toBe(variant);
    expect(hash(parts.slots[slot])).not.toBe(hash(baseline.slots[slot]));
  }, HEAVY_TIMEOUT);

  it('只載入加菲目錄時仍回退基準並發出 variant_fallback', () => {
    const exotic = createCatCompositor(exoticPool, { onWarning: noop });
    const parts = exotic.composeCatParts(appearance({ head: 'standard_round' }));
    expect(parts.variants.head).toBe('flat_face');
    expect(parts.warnings.filter((w) => w.code === 'variant_fallback').map((w) => w.field)).toEqual(['appearance.head']);
  });
});

describe('短腿四肢（AC-3）', () => {
  const LIMB_SLOTS: SlotName[] = ['slot_arm_L', 'slot_arm_R', 'slot_leg_L', 'slot_leg_R'];

  it('body=short_legs 時四肢使用 short_legs（像素與 standard 四肢不同）', () => {
    const c = createCatCompositor(mergedPool, { onWarning: noop });
    const standard = c.composeCatParts(appearance({ body: 'normal' }));
    const short = c.composeCatParts(appearance({ body: 'short_legs' }));
    for (const slot of LIMB_SLOTS) expect(hash(short.slots[slot])).not.toBe(hash(standard.slots[slot]));
    expect(short.warnings).toEqual([]);
  });

  it('其他體型四肢維持 standard（與加菲 chubby 的四肢相同）', () => {
    const c = createCatCompositor(mergedPool, { onWarning: noop });
    const baseline = c.composeCatParts(appearance());
    const normal = c.composeCatParts(appearance({ body: 'normal' }));
    for (const slot of LIMB_SLOTS) expect(hash(normal.slots[slot])).toBe(hash(baseline.slots[slot]));
  });

  it('body 回退為 chubby 時四肢一律 standard，且不另發四肢警告', () => {
    const c = createCatCompositor(exoticPool, { onWarning: noop });
    const parts = c.composeCatParts(appearance({ body: 'short_legs' }));
    expect(parts.variants.body).toBe('chubby');
    expect(parts.warnings.filter((w) => w.code === 'variant_fallback').map((w) => w.field)).toEqual(['appearance.body']);
  });

  it('缺 short_legs 四肢圖層時回退 standard，警告最多 1 筆且排在 head、ears、eyes、body、tail 之後', () => {
    const layers = new Map(mergedPool.layers);
    for (const key of [...layers.keys()]) {
      if (/^(arm_L|arm_R|leg_L|leg_R)__short_legs__/.test(key)) layers.delete(key);
    }
    const pool: CatAssetPool = { resolution: mergedPool.resolution, layers };
    const c = createCatCompositor(pool, { onWarning: noop });
    const parts = c.composeCatParts(appearance({ body: 'short_legs', head: 'no_such_head', tail: 'no_such_tail' }));
    const fallbacks = parts.warnings.filter((w) => w.code === 'variant_fallback');
    expect(fallbacks.map((w) => w.field)).toEqual(['appearance.head', 'appearance.tail', 'appearance.body']);
    const limb = fallbacks[2]!;
    expect(limb.requested).toBe('short_legs');
    expect(limb.fallback).toBe('standard');
    expect(parts.variants.body).toBe('short_legs');
    const standard = createCatCompositor(mergedPool, { onWarning: noop }).composeCatParts(appearance({ body: 'normal' }));
    for (const slot of LIMB_SLOTS) expect(hash(parts.slots[slot])).toBe(hash(standard.slots[slot]));
  });
});

describe('缺花色遮罩警告 pattern_mask_missing（AC-4）', () => {
  const maskWarnings = (pool: CatAssetPool, app: PetAppearance) =>
    createCatCompositor(pool, { onWarning: noop })
      .composeCatParts(app)
      .warnings.filter((w) => w.code === 'pattern_mask_missing');

  // batch-06 遮罩入庫（#213）後，真實資產池的 B 組頭／體不再缺遮罩；缺遮罩負向案例以合成資產池驗證。
  // 以加菲真實資產池複製 flat_face 頭為合成變體 head_nomask，並剔除指定遮罩（基準 flat_face 兩遮罩皆有）。
  const buildSynthetic = (drop: (name: string) => boolean): CatAssetPool => {
    const layers = new Map(mergedPool.layers);
    for (const [key, img] of exoticPool.layers) {
      if (!key.startsWith('head__flat_face__')) continue;
      const name = key.slice('head__flat_face__'.length);
      if (drop(name)) continue;
      layers.set(`head__head_nomask__${name}`, img);
    }
    return { resolution: exoticPool.resolution, layers };
  };

  it('合成資產池：變體缺虎斑遮罩＋虎斑：觸發 1 筆', () => {
    const pool = buildSynthetic((n) => n === 'mask_tabby_mackerel');
    const w = maskWarnings(pool, appearance({ head: 'head_nomask', coatPattern: 'tabby_mackerel' }));
    expect(w).toHaveLength(1);
    expect(w[0]!.field).toBe('appearance.coatPattern');
    expect(w[0]!.requested).toBe('tabby_mackerel');
    expect(w[0]!.fallback).toBe('solid');
  });

  it('真實資產池：B 組頭＋各花色（standard_round／chubby_round）零警告', () => {
    const patterns: CoatPatternTrait[] = ['tabby_mackerel', 'bicolor_tuxedo', 'calico', 'tortoiseshell', 'starry_rare', 'colorpoint'];
    for (const head of ['standard_round', 'chubby_round', 'square_muzzle']) {
      for (const p of patterns) {
        expect(maskWarnings(mergedPool, appearance({ head, coatPattern: p })), `${head}/${p}`).toEqual([]);
      }
    }
  }, HEAVY_TIMEOUT);

  it('B 組頭＋純色：不觸發', () => {
    expect(maskWarnings(mergedPool, appearance({ head: 'standard_round', coatPattern: 'solid' }))).toEqual([]);
  });

  it('合成資產池：變體缺全部遮罩＋玳瑁／三花：各觸發 1 筆', () => {
    const pool = buildSynthetic((n) => n.startsWith('mask_'));
    expect(maskWarnings(pool, appearance({ head: 'head_nomask', coatPattern: 'tortoiseshell' }))).toHaveLength(1);
    expect(maskWarnings(pool, appearance({ head: 'head_nomask', coatPattern: 'calico' }))).toHaveLength(1);
  });

  it('完整池重點色無警告，僅加菲目錄時所有缺件花色皆警告', () => {
    expect(maskWarnings(mergedPool, appearance({ coatPattern: 'colorpoint' }))).toEqual([]);
    const patterns: CoatPatternTrait[] = ['solid', 'colorpoint', 'tabby_mackerel', 'bicolor_tuxedo', 'calico', 'tortoiseshell', 'starry_rare'];
    for (const p of patterns) {
      expect(maskWarnings(exoticPool, appearance({ coatPattern: p, head: 'standard_round', body: 'short_legs' }))).toHaveLength(p === 'solid' ? 0 : 1);
    }
  }, HEAVY_TIMEOUT);

  it('全 B 組變體＋三花（真實資產池）：頭與體遮罩齊全，無 pattern_mask_missing', () => {
    const c = createCatCompositor(mergedPool, { onWarning: noop });
    const parts = c.composeCatParts(
      appearance({ head: 'chubby_round', ears: 'folded_tip', body: 'short_legs', tail: 'kinked_kirin', coatPattern: 'calico' }),
    );
    expect(parts.warnings.filter((w) => w.code === 'pattern_mask_missing')).toHaveLength(0);
  });

  it('合成資產池：同一花色缺遮罩最多 1 筆，且排在所有 variant_fallback 之後', () => {
    const pool = buildSynthetic((n) => n.startsWith('mask_'));
    const c = createCatCompositor(pool, { onWarning: noop });
    const parts = c.composeCatParts(appearance({ head: 'head_nomask', ears: 'no_such_ear', coatPattern: 'calico' }));
    expect(parts.warnings.filter((w) => w.code === 'pattern_mask_missing')).toHaveLength(1);
    expect(parts.warnings[parts.warnings.length - 1]!.code).toBe('pattern_mask_missing');
  });

  it('calico 部分缺漏（D7-R2）：基準兩遮罩都有、解析後只有其一時觸發 1 筆；兩遮罩齊全時不觸發', () => {
    // 以加菲真實資產池複製 flat_face 頭為合成變體 head_partial：基準（flat_face）兩遮罩皆有。
    const build = (dropB: boolean): CatAssetPool => {
      const layers = new Map(mergedPool.layers);
      for (const [key, img] of exoticPool.layers) {
        if (!key.startsWith('head__flat_face__')) continue;
        const name = key.slice('head__flat_face__'.length);
        if (dropB && name === 'mask_calico_patch_b') continue;
        layers.set(`head__head_partial__${name}`, img);
      }
      return { resolution: exoticPool.resolution, layers };
    };
    const run = (pool: CatAssetPool) =>
      maskWarnings(pool, appearance({ head: 'head_partial', coatPattern: 'calico' }));
    const partial = run(build(true));
    expect(partial).toHaveLength(1);
    expect(partial[0]!.field).toBe('appearance.coatPattern');
    expect(partial[0]!.requested).toBe('calico');
    expect(partial[0]!.fallback).toBe('solid');
    expect(run(build(false))).toEqual([]);
  });

  it('警告不改變像素：缺遮罩時與純色合成之 slot_head 相同（合成資產池）', () => {
    const c = createCatCompositor(buildSynthetic((n) => n === 'mask_tabby_mackerel'), { onWarning: noop });
    const tabby = c.composeCatParts(appearance({ head: 'head_nomask', coatPattern: 'tabby_mackerel' }));
    const solid = c.composeCatParts(appearance({ head: 'head_nomask', coatPattern: 'solid' }));
    expect(hash(tabby.slots.slot_head)).toBe(hash(solid.slots.slot_head));
  });
});
