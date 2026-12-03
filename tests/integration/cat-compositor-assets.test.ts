// SHINUAN-B1-02｜3 層動態預合成器真實資產整合測試（TC-B1-01～TC-B1-04）。
// 以 assets/cats/exotic_flat_face/ 之 B1-01 真實母片實測；規格依據
// docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §2.1～§2.3、§3.1、§5。

import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { CoatPatternTrait, PetAppearance } from '../../packages/contracts/src/index';
import { COAT_PATTERN_TRAITS } from '../../packages/contracts/src/index';
import {
  BASELINE_VARIANTS,
  PATTERN_APPLICABLE_PARTS,
  SLOT_NAMES,
  composeStaticWidgetSnapshot,
  createCatCompositor,
  downsampleHalf,
  type CatAssetPool,
  type CatCompositor,
  type RgbaImage,
  type SlotName,
} from '../../packages/cat-compositor/src/index';
import { decodePng, listCompositorAssetFiles, loadCatAssetPoolFromDirectory } from '../../packages/cat-compositor/src/node';
import { generatePreviews } from '../../packages/cat-compositor/src/preview-cli';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const ASSET_DIR = join(REPO_ROOT, 'assets', 'cats', 'exotic_flat_face');
const HEAVY_TIMEOUT = 120_000;

// ---------------------------------------------------------------------------
// 共用夾具（真實母片僅載入一次）
// ---------------------------------------------------------------------------

let pool512: CatAssetPool;
let pool1024: CatAssetPool;
let c512: CatCompositor;
let c1024: CatCompositor;
const silent = (): void => undefined;

beforeAll(() => {
  pool512 = loadCatAssetPoolFromDirectory(ASSET_DIR, { resolution: 512 });
  pool1024 = loadCatAssetPoolFromDirectory(ASSET_DIR, { resolution: 1024 });
  c512 = createCatCompositor(pool512, { onWarning: silent });
  c1024 = createCatCompositor(pool1024, { onWarning: silent });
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

// --- 獨立浮點參考（逐字依 §2.2，不共用被測程式碼） ---
type V3 = [number, number, number];
const hexV = (hex: string): V3 => {
  const v = parseInt(hex.slice(1), 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
};
const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
const lerp = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const shadeOf = (L: number): number => Math.min(Math.max(L / 0.88, 0), 1);
const MASKS: Record<CoatPatternTrait, string[]> = {
  solid: [],
  colorpoint: ['mask_colorpoint'],
  tabby_mackerel: ['mask_tabby_mackerel'],
  bicolor_tuxedo: ['mask_bicolor_tuxedo'],
  calico: ['mask_calico_patch_a', 'mask_calico_patch_b'],
  tortoiseshell: ['mask_calico_patch_b'],
  starry_rare: ['mask_starry_rare'],
};

function refLayer2(pattern: CoatPatternTrait, shade: number, p: V3, s: V3 | null, m: (layer: string) => number | null): V3 {
  const c = mul(p, shade);
  switch (pattern) {
    case 'solid':
      return c;
    case 'colorpoint': {
      const a = m('mask_colorpoint');
      return a === null ? c : lerp(c, mul(s ?? p, shade), a * 0.85);
    }
    case 'tabby_mackerel': {
      const a = m('mask_tabby_mackerel');
      return a === null ? c : lerp(c, mul(s ?? mul(p, 0.72), shade), a * 0.78);
    }
    case 'bicolor_tuxedo': {
      const a = m('mask_bicolor_tuxedo');
      return a === null ? c : lerp(c, mul(hexV('#FAF6F0'), shade), a * 0.95);
    }
    case 'calico': {
      const a = m('mask_calico_patch_a');
      const b = m('mask_calico_patch_b');
      if (a === null && b === null) return c;
      return lerp(lerp(mul(hexV('#FAF6F0'), shade), mul(p, shade), (a ?? 0) * 0.92), mul(s ?? hexV('#2E2E2E'), shade), (b ?? 0) * 0.92);
    }
    case 'tortoiseshell': {
      const b = m('mask_calico_patch_b');
      return b === null ? c : lerp(c, mul(s ?? hexV('#2E2E2E'), shade), b * 0.88);
    }
    case 'starry_rare': {
      const a = m('mask_starry_rare');
      if (a === null) return c;
      const st = hexV('#FFF7DC');
      return lerp(c, [1 - (1 - c[0]) * (1 - st[0]), 1 - (1 - c[1]) * (1 - st[1]), 1 - (1 - c[2]) * (1 - st[2])], a * 0.85);
    }
  }
}

function refSrcOver(cLine: V3, aLine: number, cOut: V3, aFur: number): [number, number, number, number] {
  const aFinal = aLine + aFur * (1 - aLine);
  if (aFinal <= 0) return [0, 0, 0, 0];
  const ch = (i: number) => Math.round(((cLine[i]! * aLine + cOut[i]! * aFur * (1 - aLine)) / aFinal) * 255);
  return [ch(0), ch(1), ch(2), Math.round(aFinal * 255)];
}

/** 以真實圖層計算 §2.2 A 帶毛零件理論輸出，回傳與實際輸出之最大 ΔRGB／ΔA。 */
function furMaxDelta(
  pool: CatAssetPool,
  out: Uint8Array,
  part: string,
  variant: string,
  pattern: CoatPatternTrait,
  primaryHex: string,
  secondaryHex: string | null,
): number {
  const fur = pool.layers.get(`${part}__${variant}__fur_base`)!.data;
  const line = pool.layers.get(`${part}__${variant}__linework`)!.data;
  const applicable = (PATTERN_APPLICABLE_PARTS[pattern] as readonly string[]).includes(part);
  const masks = MASKS[pattern].map((l) => [l, pool.layers.get(`${part}__${variant}__${l}`)?.data ?? null] as const);
  const p = hexV(primaryHex);
  const s = secondaryHex === null ? null : hexV(secondaryHex);
  let d = 0;
  for (let o = 0; o < fur.length; o += 4) {
    const aFur = fur[o + 3]! / 255;
    const aLine = line[o + 3]! / 255;
    if (aFur === 0 && aLine === 0) {
      d = Math.max(d, out[o]!, out[o + 1]!, out[o + 2]!, out[o + 3]!);
      continue;
    }
    const shade = shadeOf(fur[o]! / 255);
    const cOut =
      aFur > 0 && applicable
        ? refLayer2(pattern, shade, p, s, (l) => {
            const m = masks.find(([name]) => name === l)?.[1];
            return m ? m[o + 3]! / 255 : null;
          })
        : mul(p, shade);
    const ref = refSrcOver([line[o]! / 255, line[o + 1]! / 255, line[o + 2]! / 255], aLine, cOut, aFur);
    for (let i = 0; i < 4; i++) d = Math.max(d, Math.abs(out[o + i]! - ref[i]!));
  }
  return d;
}

const FUR_SLOTS: Array<[SlotName, string, string]> = [
  ['slot_head', 'head', 'flat_face'],
  ['slot_ear_L', 'ear_L', 'small_round'],
  ['slot_ear_R', 'ear_R', 'small_round'],
  ['slot_body_torso', 'body_torso', 'chubby'],
  ['slot_arm_L', 'arm_L', 'standard'],
  ['slot_arm_R', 'arm_R', 'standard'],
  ['slot_leg_L', 'leg_L', 'standard'],
  ['slot_leg_R', 'leg_R', 'standard'],
  ['slot_tail', 'tail', 'short_bobtail'],
];

const delta3 = (d: Uint8Array, o: number, rgb: readonly [number, number, number]) =>
  Math.max(Math.abs(d[o]! - rgb[0]), Math.abs(d[o + 1]! - rgb[1]), Math.abs(d[o + 2]! - rgb[2]));

// ---------------------------------------------------------------------------
// 資產清冊
// ---------------------------------------------------------------------------

describe('真實資產清冊（B1-01 母片）', () => {
  it('預合成器所需母片全數存在、與 manifest.json SHA-256 一致且為 1024×1024 RGBA', () => {
    const manifest = JSON.parse(readFileSync(join(ASSET_DIR, 'manifest.json'), 'utf8')) as {
      presentOutputs: number;
      assets: Array<{ file: string; sha256: string }>;
    };
    expect(manifest.presentOutputs).toBe(50);
    expect(readdirSync(ASSET_DIR).filter((f) => f.endsWith('.png'))).toHaveLength(50);
    const files = listCompositorAssetFiles(ASSET_DIR);
    expect(files).toHaveLength(39);
    for (const f of files) {
      const bytes = readFileSync(join(ASSET_DIR, f));
      const entry = manifest.assets.find((a) => a.file === f);
      expect(entry, f).toBeDefined();
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(entry!.sha256);
      const img = decodePng(bytes);
      expect([img.width, img.height]).toEqual([1024, 1024]);
    }
    expect(pool512.layers.size).toBe(39);
    expect(pool1024.layers.size).toBe(39);
    for (const img of pool512.layers.values()) expect([img.width, img.height]).toEqual([512, 512]);
  });
});

// ---------------------------------------------------------------------------
// TC-B1-01／TC-B1-02 共用工具
// PO 核准（2026-12-03，SHINUAN-B1-02 整合建議 D1～D3；Dropbox SHINUAN-B1-02/dev/consult-integrated-recommendation.md）：
// TC-B1-01 改驗零染色 01-a～01-d；TC-B1-02 拆為 02A（阻擋，02A-a～f，門檻 0.94 不變）與 02B（B1-02 僅報告）；L_REF 不變。
// SHINUAN-B1-01b（PO 2026-12-03 D2）：TC-B1-02B 與線稿墨色核心色準升級為阻擋斷言。
// ΔRGB 一律為逐通道最大絕對差（8-bit）。
// ---------------------------------------------------------------------------

const LINE_REF_RGB = [0x3a, 0x28, 0x1e] as const;
const WHITE_HEX = '#FAF6F0';
const WHITE_RGB = [0xfa, 0xf6, 0xf0] as const;
/** `L_fur >= 0.88` 之 8-bit 等價（224/255 = 0.8784 < 0.88 ≤ 225/255）。 */
const L_FUR8_HIGHLIGHT = 225;

const LINE_TEST_PARTS = [
  ['head', 'flat_face', 'slot_head'],
  ['body_torso', 'chubby', 'slot_body_torso'],
  ['ear_L', 'small_round', 'slot_ear_L'],
  ['tail', 'short_bobtail', 'slot_tail'],
] as const;

const WHITE_TEST_PARTS = [
  ['head', 'flat_face', 'slot_head'],
  ['body_torso', 'chubby', 'slot_body_torso'],
] as const;

type ResEntry = readonly ['512' | '1024', CatAssetPool, CatCompositor];
const resolutions = (): ResEntry[] => [
  ['512', pool512, c512],
  ['1024', pool1024, c1024],
];

const luma8 = (d: Uint8Array, o: number) => (0.2126 * d[o]! + 0.7152 * d[o + 1]! + 0.0722 * d[o + 2]!) / 255;

/** 以覆寫圖層建立新資產池（測試夾具；不改動原池）。 */
function withLayers(pool: CatAssetPool, overrides: Record<string, RgbaImage>): CatAssetPool {
  const layers = new Map(pool.layers);
  for (const [k, v] of Object.entries(overrides)) layers.set(k, v);
  return { resolution: pool.resolution, layers };
}

const transparentLike = (img: RgbaImage): RgbaImage => ({ width: img.width, height: img.height, data: new Uint8Array(img.data.length) });

/** 將 head／body_torso 線稿換為全透明，使最終輸出等於「疊線稿前」之毛色層（Layer 1＋2）。 */
function furLayerPool(pool: CatAssetPool): CatAssetPool {
  const overrides: Record<string, RgbaImage> = {};
  for (const [part, variant] of WHITE_TEST_PARTS) {
    const key = `${part}__${variant}__linework`;
    overrides[key] = transparentLike(pool.layers.get(key)!);
  }
  return withLayers(pool, overrides);
}

function percentile(sorted: Float64Array | number[], q: number): number {
  if (sorted.length === 0) return Number.NaN;
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))));
  return sorted[i]!;
}

// ---------------------------------------------------------------------------
// TC-B1-01 線稿零染色不變量
// ---------------------------------------------------------------------------

describe('TC-B1-01 線稿零染色不變量（head／body_torso／ear_L／tail；奶油／海豹棕／藍灰）', () => {
  const COLORS = ['#F7E2BC', '#5C3D2E', '#9EABB8'] as const;
  const outsOf = (comp: CatCompositor) => COLORS.map((hex) => comp.composeCatParts(appearance('solid', hex)));

  it(
    '01-a（1024）a_line8 = 255 核心像素：三色輸出 RGBA 逐位元組等於線稿緩衝（ΔRGB = 0）；head 樣本 ≥ 20',
    () => {
      const outs = outsOf(c1024);
      const counts: string[] = [];
      for (const [part, variant, slot] of LINE_TEST_PARTS) {
        const line = pool1024.layers.get(`${part}__${variant}__linework`)!.data;
        let n = 0;
        for (let o = 0; o < line.length; o += 4) {
          if (line[o + 3] !== 255) continue;
          n++;
          for (const r of outs) {
            const d = r.slots[slot].data;
            if (d[o] !== line[o] || d[o + 1] !== line[o + 1] || d[o + 2] !== line[o + 2] || d[o + 3] !== 255) {
              throw new Error(`01-a ${part}@${o / 4} 線稿核心受染色：輸出 ${Array.from(d.subarray(o, o + 4))}，線稿 ${Array.from(line.subarray(o, o + 4))}`);
            }
          }
        }
        counts.push(`${part}=${n}`);
        if (part === 'head') expect(n, 'head 1024 核心樣本').toBeGreaterThanOrEqual(20);
        else expect(n, `${part} 1024 核心樣本`).toBeGreaterThan(0);
      }
      console.info(`[TC-B1-01-a] 1024 a_line8=255 樣本：${counts.join('，')}`);
    },
    HEAVY_TIMEOUT,
  );

  it(
    '01-b（512／1024）線稿獨占區 a_fur8 = 0 ∧ a_line8 > 0：三色輸出 RGBA 逐位元組等於線稿緩衝；每零件每解析度樣本 ≥ 1',
    () => {
      const counts: string[] = [];
      for (const [label, pool, comp] of resolutions()) {
        const outs = outsOf(comp);
        for (const [part, variant, slot] of LINE_TEST_PARTS) {
          const fur = pool.layers.get(`${part}__${variant}__fur_base`)!.data;
          const line = pool.layers.get(`${part}__${variant}__linework`)!.data;
          let n = 0;
          for (let o = 0; o < line.length; o += 4) {
            if (fur[o + 3] !== 0 || line[o + 3] === 0) continue;
            n++;
            for (const r of outs) {
              const d = r.slots[slot].data;
              if (d[o] !== line[o] || d[o + 1] !== line[o + 1] || d[o + 2] !== line[o + 2] || d[o + 3] !== line[o + 3]) {
                throw new Error(`01-b ${label}/${part}@${o / 4} 線稿獨占區輸出 ${Array.from(d.subarray(o, o + 4))} ≠ 線稿 ${Array.from(line.subarray(o, o + 4))}`);
              }
            }
          }
          counts.push(`${label}/${part}=${n}`);
          expect(n, `01-b ${label}/${part} 樣本`).toBeGreaterThanOrEqual(1);
        }
      }
      console.info(`[TC-B1-01-b] 線稿獨占區樣本：${counts.join('，')}`);
    },
    HEAVY_TIMEOUT,
  );

  it(
    '01-c（512／1024）羽化區 0 < a_line8 < 255 全集合（代入實際 a_fur）與非預乘 SrcOver 理論值 ΔRGB ≤ 1、a_final 誤差 ≤ 1；樣本 ≥ 100',
    () => {
      const counts: string[] = [];
      for (const [label, pool, comp] of resolutions()) {
        const outs = outsOf(comp);
        for (const [part, variant, slot] of LINE_TEST_PARTS) {
          const fur = pool.layers.get(`${part}__${variant}__fur_base`)!.data;
          const line = pool.layers.get(`${part}__${variant}__linework`)!.data;
          let n = 0;
          COLORS.forEach((hex, ci) => {
            const d = outs[ci]!.slots[slot].data;
            const p = hexV(hex);
            for (let o = 0; o < line.length; o += 4) {
              const la = line[o + 3]!;
              if (la === 0 || la === 255) continue;
              if (ci === 0) n++;
              const ref = refSrcOver([line[o]! / 255, line[o + 1]! / 255, line[o + 2]! / 255], la / 255, mul(p, shadeOf(fur[o]! / 255)), fur[o + 3]! / 255);
              for (let i = 0; i < 4; i++) {
                if (Math.abs(d[o + i]! - ref[i]!) > 1) {
                  throw new Error(`01-c ${label}/${part}/${hex}@${o / 4} 通道 ${i}：輸出 ${d[o + i]} vs 理論 ${ref[i]}`);
                }
              }
            }
          });
          counts.push(`${label}/${part}=${n}`);
          expect(n, `01-c ${label}/${part} 樣本`).toBeGreaterThanOrEqual(100);
        }
      }
      console.info(`[TC-B1-01-c] 羽化全集合樣本：${counts.join('，')}`);
    },
    HEAVY_TIMEOUT,
  );

  it(
    '01-d（512）近核心 a_line8 ≥ 240 與 SrcOver 理論值 ΔRGB ≤ 1（512 降採樣後無 255 核心之替代；PO 2026-12-03 由 250 調為 240）；head 樣本 ≥ 1',
    () => {
      const outs = outsOf(c512);
      const counts: string[] = [];
      for (const [part, variant, slot] of LINE_TEST_PARTS) {
        const fur = pool512.layers.get(`${part}__${variant}__fur_base`)!.data;
        const line = pool512.layers.get(`${part}__${variant}__linework`)!.data;
        let n = 0;
        COLORS.forEach((hex, ci) => {
          const d = outs[ci]!.slots[slot].data;
          const p = hexV(hex);
          for (let o = 0; o < line.length; o += 4) {
            const la = line[o + 3]!;
            if (la < 240) continue;
            if (ci === 0) n++;
            const ref = refSrcOver([line[o]! / 255, line[o + 1]! / 255, line[o + 2]! / 255], la / 255, mul(p, shadeOf(fur[o]! / 255)), fur[o + 3]! / 255);
            expect(delta3(d, o, [ref[0], ref[1], ref[2]]), `01-d ${part}/${hex}@${o / 4}`).toBeLessThanOrEqual(1);
          }
        });
        counts.push(`${part}=${n}`);
        if (part === 'head') expect(n, 'head 512 近核心樣本').toBeGreaterThanOrEqual(1);
      }
      console.info(`[TC-B1-01-d] 512 a_line8≥240 樣本：${counts.join('，')}`);
    },
    HEAVY_TIMEOUT,
  );

  it('線稿墨色核心色準 vs #3A281E（SHINUAN-B1-01b 起阻擋；1024 母片 N ≥ 20、ΔRGB p50 ≤ 10、p95 ≤ 25、R≥G≥B ≥ 95%）', () => {
    const failures: string[] = [];
    for (const [part, variant] of LINE_TEST_PARTS) {
      const line = pool1024.layers.get(`${part}__${variant}__linework`)!.data;
      const deltas: number[] = [];
      let warm = 0;
      for (let o = 0; o < line.length; o += 4) {
        if (line[o + 3] !== 255 || luma8(line, o) > 0.25) continue;
        deltas.push(delta3(line, o, LINE_REF_RGB));
        if (line[o]! >= line[o + 1]! && line[o + 1]! >= line[o + 2]!) warm++;
      }
      deltas.sort((a, b) => a - b);
      const n = deltas.length;
      console.info(
        `[TC-B1-01 線稿色準] 1024 ${part} 墨色核心 n=${n}：ΔRGB 中位數 ${percentile(deltas, 0.5)}／p95 ${percentile(deltas, 0.95)}／最大 ${deltas.at(-1) ?? '—'}；R≥G≥B 比例 ${n ? ((warm / n) * 100).toFixed(1) : '—'}%`,
      );
      if (n < 20) failures.push(`${part} INCONCLUSIVE：n=${n} < 20`);
      else {
        if (percentile(deltas, 0.5) > 10) failures.push(`${part} ΔRGB p50 ${percentile(deltas, 0.5)} > 10`);
        if (percentile(deltas, 0.95) > 25) failures.push(`${part} ΔRGB p95 ${percentile(deltas, 0.95)} > 25`);
        if (warm / n < 0.95) failures.push(`${part} R≥G≥B ${((warm / n) * 100).toFixed(2)}% < 95%`);
      }
    }
    expect(failures, failures.join('\n')).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// TC-B1-02A 合成器防發灰（阻擋）
// ---------------------------------------------------------------------------

describe('TC-B1-02A 合成器防發灰（#FAF6F0、solid；head 與 body_torso；512／1024）', () => {
  const MIN_F: Record<'512' | '1024', Record<'head' | 'body_torso', number>> = {
    '512': { head: 50, body_torso: 10 },
    '1024': { head: 500, body_torso: 200 },
  };

  it(
    '02A-a 毛色層（疊線稿前）：F = {a_fur8 = 255 ∧ L_fur8 ≥ 225} 每像素恰為 (250,246,240,255)，L_out ≥ 0.94；樣本達下限',
    () => {
      const counts: string[] = [];
      for (const [label, pool] of resolutions()) {
        const furComp = createCatCompositor(furLayerPool(pool), { onWarning: silent });
        const parts = furComp.composeCatParts(appearance('solid', WHITE_HEX));
        for (const [part, variant, slot] of WHITE_TEST_PARTS) {
          const fur = pool.layers.get(`${part}__${variant}__fur_base`)!.data;
          const out = parts.slots[slot].data;
          let n = 0;
          for (let o = 0; o < fur.length; o += 4) {
            if (fur[o + 3] !== 255 || fur[o]! < L_FUR8_HIGHLIGHT) continue;
            n++;
            if (out[o] !== WHITE_RGB[0] || out[o + 1] !== WHITE_RGB[1] || out[o + 2] !== WHITE_RGB[2] || out[o + 3] !== 255 || luma8(out, o) < 0.94) {
              throw new Error(`02A-a ${label}/${part}@${o / 4} 毛色層 ${Array.from(out.subarray(o, o + 4))} ≠ #FAF6F0`);
            }
          }
          counts.push(`${label}/${part}=${n}`);
          expect(n, `02A-a ${label}/${part} 樣本`).toBeGreaterThanOrEqual(MIN_F[label][part]);
        }
      }
      console.info(`[TC-B1-02A-a] 毛色層高光集合 F 樣本：${counts.join('，')}`);
    },
    HEAVY_TIMEOUT,
  );

  it(
    '02A-b／02A-c 最終輸出：F 無線稿處恰為 (250,246,240,255)；F 有線稿處與 SrcOver 理論值 ΔRGB ≤ 1（變暗僅來自線稿）',
    () => {
      const counts: string[] = [];
      const white = hexV(WHITE_HEX);
      for (const [label, pool, comp] of resolutions()) {
        const parts = comp.composeCatParts(appearance('solid', WHITE_HEX));
        for (const [part, variant, slot] of WHITE_TEST_PARTS) {
          const fur = pool.layers.get(`${part}__${variant}__fur_base`)!.data;
          const line = pool.layers.get(`${part}__${variant}__linework`)!.data;
          const out = parts.slots[slot].data;
          let nb = 0;
          let nc = 0;
          for (let o = 0; o < fur.length; o += 4) {
            if (fur[o + 3] !== 255 || fur[o]! < L_FUR8_HIGHLIGHT) continue;
            const la = line[o + 3]!;
            if (la === 0) {
              nb++;
              if (out[o] !== WHITE_RGB[0] || out[o + 1] !== WHITE_RGB[1] || out[o + 2] !== WHITE_RGB[2] || out[o + 3] !== 255) {
                throw new Error(`02A-b ${label}/${part}@${o / 4} 輸出 ${Array.from(out.subarray(o, o + 4))} ≠ #FAF6F0`);
              }
            } else {
              nc++;
              const ref = refSrcOver([line[o]! / 255, line[o + 1]! / 255, line[o + 2]! / 255], la / 255, white, 1);
              for (let i = 0; i < 4; i++) {
                if (Math.abs(out[o + i]! - ref[i]!) > 1) throw new Error(`02A-c ${label}/${part}@${o / 4} 通道 ${i}：${out[o + i]} vs ${ref[i]}`);
              }
            }
          }
          counts.push(`${label}/${part}：b=${nb}、c=${nc}`);
        }
      }
      console.info(`[TC-B1-02A-b/c] F 無線稿／有線稿樣本：${counts.join('；')}`);
    },
    HEAVY_TIMEOUT,
  );

  it(
    '02A-d 最終輸出全部純毛底 P = {a_fur8 = 255 ∧ a_line8 = 0} 等於 round(primary × clamp(L_fur/0.88)) ΔRGB ≤ 1 且 R ≥ G ≥ B；樣本 ≥ 10,000',
    () => {
      const white = hexV(WHITE_HEX);
      for (const [label, pool, comp] of resolutions()) {
        const parts = comp.composeCatParts(appearance('solid', WHITE_HEX));
        for (const [part, variant, slot] of WHITE_TEST_PARTS) {
          const fur = pool.layers.get(`${part}__${variant}__fur_base`)!.data;
          const line = pool.layers.get(`${part}__${variant}__linework`)!.data;
          const out = parts.slots[slot].data;
          let n = 0;
          for (let o = 0; o < fur.length; o += 4) {
            if (fur[o + 3] !== 255 || line[o + 3] !== 0) continue;
            n++;
            const e = mul(white, shadeOf(fur[o]! / 255)).map((v) => Math.round(v * 255)) as unknown as [number, number, number];
            if (delta3(out, o, e) > 1 || out[o + 3] !== 255 || out[o]! < out[o + 1]! || out[o + 1]! < out[o + 2]!) {
              throw new Error(`02A-d ${label}/${part}@${o / 4} 輸出 ${Array.from(out.subarray(o, o + 4))} vs 理論 ${e}`);
            }
          }
          expect(n, `02A-d ${label}/${part} 樣本`).toBeGreaterThanOrEqual(10_000);
        }
      }
    },
    HEAVY_TIMEOUT,
  );

  it(
    '02A-e 未二次套用 lightnessDelta／saturationDelta：±0.08 與 0 之輸出逐位元組相同（512／1024）',
    () => {
      for (const [, , comp] of resolutions()) {
        const base = comp.composeCatParts(appearance('solid', WHITE_HEX));
        for (const deltas of [
          { lightnessDelta: 0.08, saturationDelta: 0.08 },
          { lightnessDelta: -0.08, saturationDelta: -0.08 },
        ]) {
          const other = comp.composeCatParts(appearance('solid', WHITE_HEX, null, {}, deltas));
          expect(other.cacheKey).not.toBe(base.cacheKey);
          for (const slot of ['slot_head', 'slot_body_torso'] as const) {
            expect(Buffer.compare(Buffer.from(other.slots[slot].data), Buffer.from(base.slots[slot].data))).toBe(0);
          }
        }
      }
    },
    HEAVY_TIMEOUT,
  );

  it(
    '02A-f 合成 fixture（與資產無關）：L8 ∈ {225, 230, 240}、a = 255、無線稿 → 恰為 #FAF6F0；L8 = 219 邊界 L_out ≥ 0.94；每解析度樣本 ≥ 256',
    () => {
      const BANDS = [225, 230, 240, 219] as const;
      const band1024: RgbaImage = { width: 1024, height: 1024, data: new Uint8Array(1024 * 1024 * 4) };
      for (let y = 0; y < 1024; y++) {
        const L = BANDS[Math.floor(y / 256)]!;
        for (let x = 0; x < 1024; x++) band1024.data.set([L, L, L, 255], (y * 1024 + x) * 4);
      }
      for (const [label, pool] of resolutions()) {
        const furImg = label === '1024' ? band1024 : downsampleHalf(band1024);
        const overrides: Record<string, RgbaImage> = {};
        for (const [part, variant] of WHITE_TEST_PARTS) {
          overrides[`${part}__${variant}__fur_base`] = furImg;
          overrides[`${part}__${variant}__linework`] = transparentLike(furImg);
        }
        const comp = createCatCompositor(withLayers(pool, overrides), { onWarning: silent });
        const parts = comp.composeCatParts(appearance('solid', WHITE_HEX));
        for (const [part, , slot] of WHITE_TEST_PARTS) {
          const out = parts.slots[slot].data;
          const counts = new Map<number, number>();
          for (let o = 0; o < out.length; o += 4) {
            const L = furImg.data[o]!;
            counts.set(L, (counts.get(L) ?? 0) + 1);
            if (L === 219) {
              if (luma8(out, o) < 0.94) throw new Error(`02A-f ${label}/${part} L8=219 luma ${luma8(out, o)}`);
            } else if (out[o] !== WHITE_RGB[0] || out[o + 1] !== WHITE_RGB[1] || out[o + 2] !== WHITE_RGB[2] || out[o + 3] !== 255) {
              throw new Error(`02A-f ${label}/${part} L8=${L} 輸出 ${Array.from(out.subarray(o, o + 4))}`);
            }
          }
          for (const L of BANDS) expect(counts.get(L) ?? 0, `02A-f ${label}/${part} L8=${L}`).toBeGreaterThanOrEqual(256);
        }
      }
      const [r, g, b] = hexV(WHITE_HEX);
      expect(0.2126 * r + 0.7152 * g + 0.0722 * b).toBeCloseTo(0.966, 3);
    },
    HEAVY_TIMEOUT,
  );
});

// ---------------------------------------------------------------------------
// TC-B1-02B 白貓視覺效果（SHINUAN-B1-01b 起升級為正式阻擋斷言；PO 2026-12-03 D2／D5）
// 規格：PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §5 TC-B1-02B；PHASE-B-2D-ART-PIPELINE-SPEC.md §6 步驟 2。
// ---------------------------------------------------------------------------

describe('TC-B1-02B 白貓視覺效果（阻擋；#FAF6F0、solid；head 與 body_torso；512／1024 分開量）', () => {
  /** 以方形視窗侵蝕取得距毛底邊緣（a_fur8 < 255）≥ r 像素之內部遮罩。 */
  function interiorMask(fur: Uint8Array, w: number, h: number, r: number): Uint8Array {
    const opaque = new Uint8Array(w * h);
    for (let p = 0; p < w * h; p++) opaque[p] = fur[p * 4 + 3] === 255 ? 1 : 0;
    const horiz = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      let run = 0;
      const row = y * w;
      const cnt = new Int32Array(w + 1);
      for (let x = 0; x < w; x++) cnt[x + 1] = cnt[x]! + opaque[row + x]!;
      for (let x = 0; x < w; x++) {
        const a = x - r;
        const b = x + r;
        run = a < 0 || b >= w ? -1 : cnt[b + 1]! - cnt[a]!;
        horiz[row + x] = run === 2 * r + 1 ? 1 : 0;
      }
    }
    const out = new Uint8Array(w * h);
    for (let x = 0; x < w; x++) {
      const cnt = new Int32Array(h + 1);
      for (let y = 0; y < h; y++) cnt[y + 1] = cnt[y]! + horiz[y * w + x]!;
      for (let y = 0; y < h; y++) {
        const a = y - r;
        const b = y + r;
        out[y * w + x] = a >= 0 && b < h && cnt[b + 1]! - cnt[a]! === 2 * r + 1 ? 1 : 0;
      }
    }
    return out;
  }

  type WhiteStats = { n: number; status: 'PASS' | 'FAIL' | 'INCONCLUSIVE'; failures: string[]; summary: string };

  /** TC-B1-02B 判定（純函式）：fur／line／out 為同尺寸非預乘 RGBA；radius 為羽化寬度（1024 = 6、512 = 3）。 */
  function whiteStats(fur: Uint8Array, line: Uint8Array, out: Uint8Array, w: number, h: number, radius: number): WhiteStats {
    const inner = interiorMask(fur, w, h, radius);
    const lumas: number[] = [];
    const ls: number[] = [];
    let high = 0;
    for (let p = 0; p < inner.length; p++) {
      const o = p * 4;
      if (!inner[p] || line[o + 3] !== 0) continue;
      lumas.push(luma8(out, o));
      ls.push(fur[o]! / 255);
      if (fur[o]! >= L_FUR8_HIGHLIGHT) high++;
    }
    lumas.sort((a, b) => a - b);
    ls.sort((a, b) => a - b);
    const n = lumas.length;
    const ratio = n ? high / n : Number.NaN;
    const lumaP50 = percentile(lumas, 0.5);
    const lP50 = percentile(ls, 0.5);
    const lP5 = percentile(ls, 0.05);
    const checks: Array<[string, boolean]> = [
      [`luma p50 ${lumaP50.toFixed(4)} ≥ 0.94`, lumaP50 >= 0.94],
      [`L_fur p50 ${lP50.toFixed(4)} ∈ [0.86, 0.88]`, lP50 >= 0.86 && lP50 <= 0.88],
      [`L_fur ≥ 0.88 面積 ${(ratio * 100).toFixed(2)}% ∈ [15%, 35%]`, ratio >= 0.15 && ratio <= 0.35],
      [`L_fur p5 ${lP5.toFixed(4)} ∈ [0.62, 0.72]`, lP5 >= 0.62 && lP5 <= 0.72],
    ];
    const status = n < 1000 ? 'INCONCLUSIVE' : checks.every(([, ok]) => ok) ? 'PASS' : 'FAIL';
    const failures =
      status === 'INCONCLUSIVE' ? [`INCONCLUSIVE：有效樣本 n=${n} < 1,000`] : checks.filter(([, ok]) => !ok).map(([d]) => `未達標：${d}`);
    const summary =
      `n=${n}：白貓 luma p5 ${percentile(lumas, 0.05).toFixed(3)}／p50 ${lumaP50.toFixed(3)}／p95 ${percentile(lumas, 0.95).toFixed(3)}；` +
      `L_fur p5 ${lP5.toFixed(3)}／p50 ${lP50.toFixed(3)}；L_fur≥0.88 面積 ${(ratio * 100).toFixed(1)}% → ${status}`;
    return { n, status, failures, summary };
  }

  it(
    '內部純毛底：N ≥ 1,000（不足 INCONCLUSIVE 即失敗）、luma p50 ≥ 0.94、L_fur p50 ∈ [0.86, 0.88]、L_fur ≥ 0.88 面積 15%～35%、L_fur p5 ∈ [0.62, 0.72]',
    () => {
      const failures: string[] = [];
      for (const [label, pool, comp] of resolutions()) {
        const radius = label === '1024' ? 6 : 3; // FUR_FEATHER_PX = 6（1024 母片）
        const parts = comp.composeCatParts(appearance('solid', WHITE_HEX));
        for (const [part, variant, slot] of WHITE_TEST_PARTS) {
          const furImg = pool.layers.get(`${part}__${variant}__fur_base`)!;
          const line = pool.layers.get(`${part}__${variant}__linework`)!.data;
          const s = whiteStats(furImg.data, line, parts.slots[slot].data, furImg.width, furImg.height, radius);
          console.info(`[TC-B1-02B] ${label}/${part} ${s.summary}`);
          if (s.status !== 'PASS') failures.push(...s.failures.map((f) => `${label}/${part} ${f}`));
        }
      }
      expect(failures, failures.join('\n')).toEqual([]);
    },
    HEAVY_TIMEOUT,
  );

  it(
    'fur_base 全前景（a_fur8 > 0）Saturation = 0 且 min／max ∈ [0.58, 0.94]（8-bit [148, 240]）；512／1024',
    () => {
      for (const [label, pool] of resolutions()) {
        for (const [part, variant] of WHITE_TEST_PARTS) {
          const fur = pool.layers.get(`${part}__${variant}__fur_base`)!.data;
          let lo = 255;
          let hi = 0;
          for (let o = 0; o < fur.length; o += 4) {
            if (fur[o + 3] === 0) continue;
            if (fur[o] !== fur[o + 1] || fur[o + 1] !== fur[o + 2]) throw new Error(`02B ${label}/${part}@${o / 4} 非灰階 ${Array.from(fur.subarray(o, o + 3))}`);
            lo = Math.min(lo, fur[o]!);
            hi = Math.max(hi, fur[o]!);
          }
          expect(lo, `02B ${label}/${part} min`).toBeGreaterThanOrEqual(148);
          expect(hi, `02B ${label}/${part} max`).toBeLessThanOrEqual(240);
        }
      }
    },
    HEAVY_TIMEOUT,
  );

  it('判定 fixture：達標分佈 → PASS；有效樣本 < 1,000 → INCONCLUSIVE（即使分佈達標亦不得判 PASS）；分佈偏暗 → FAIL', () => {
    // 毛底：L8 依像素循環 [171 ×2, 205 ×2, 222 ×10, 230 ×6]（p5 0.671／p50 0.871／≥225 面積 30%）；輸出依 §2.2 理論值生成。
    const CYCLE = [171, 171, 205, 205, ...Array(10).fill(222), ...Array(6).fill(230)] as number[];
    const make = (s: number, shift = 0) => {
      const fur = new Uint8Array(s * s * 4);
      const out = new Uint8Array(s * s * 4);
      const white = hexV(WHITE_HEX);
      for (let p = 0; p < s * s; p++) {
        const L = Math.max(148, CYCLE[p % CYCLE.length]! - shift);
        fur.set([L, L, L, 255], p * 4);
        const c = mul(white, shadeOf(L / 255)).map((v) => Math.round(v * 255));
        out.set([c[0]!, c[1]!, c[2]!, 255], p * 4);
      }
      return { fur, out, line: new Uint8Array(s * s * 4) };
    };
    const big = make(64); // 內部 52×52 = 2,704
    expect(whiteStats(big.fur, big.line, big.out, 64, 64, 6).status).toBe('PASS');
    const small = make(40); // 內部 28×28 = 784 < 1,000
    const s = whiteStats(small.fur, small.line, small.out, 40, 40, 6);
    expect(s.n).toBe(28 * 28);
    expect(s.status).toBe('INCONCLUSIVE');
    const dark = make(64, 20);
    expect(whiteStats(dark.fur, dark.line, dark.out, 64, 64, 6).status).toBe('FAIL');
  });
});

// ---------------------------------------------------------------------------
// TC-B1-03 七大圖層與異色瞳相容
// ---------------------------------------------------------------------------

describe('TC-B1-03 七大花色＋藍金異色瞳相容合成', () => {
  const CASES: Record<CoatPatternTrait, [string, string | null]> = {
    solid: ['#F7E2BC', null],
    colorpoint: ['#F2E6D8', '#5C3D2E'],
    tabby_mackerel: ['#E89246', '#A8572A'],
    bicolor_tuxedo: ['#2E2E2E', null],
    calico: ['#E89246', '#2E2E2E'],
    tortoiseshell: ['#D9822B', '#3B2A20'],
    starry_rare: ['#9EABB8', null],
  };

  for (const pattern of COAT_PATTERN_TRAITS) {
    it(
      `${pattern}：全部帶毛槽位符合 §2.2 公式（ΔRGB ≤ 1）且遮罩嚴格裁切於 a_fur > 0`,
      () => {
        const [primary, secondary] = CASES[pattern];
        const parts = c512.composeCatParts(appearance(pattern, primary, secondary));
        const solid = c512.composeCatParts(appearance('solid', primary, secondary));
        expect(Object.keys(parts.slots)).toEqual([...SLOT_NAMES]);
        let changed = 0;
        for (const [slot, part, variant] of FUR_SLOTS) {
          const out = parts.slots[slot].data;
          expect(furMaxDelta(pool512, out, part, variant, pattern, primary, secondary), `${pattern}/${slot}`).toBeLessThanOrEqual(1);
          // 裁切：毛底全透明像素與 solid 完全相同（遮罩不得溢出毛底）。
          const fur = pool512.layers.get(`${part}__${variant}__fur_base`)!.data;
          const ref = solid.slots[slot].data;
          for (let o = 0; o < fur.length; o += 4) {
            if (fur[o + 3] === 0) {
              if (out[o] !== ref[o] || out[o + 1] !== ref[o + 1] || out[o + 2] !== ref[o + 2] || out[o + 3] !== ref[o + 3]) {
                throw new Error(`${pattern}/${slot} 毛底外像素 ${o / 4} 受遮罩影響`);
              }
            } else if (out[o] !== ref[o] || out[o + 1] !== ref[o + 1] || out[o + 2] !== ref[o + 2]) {
              changed++;
            }
          }
        }
        if (pattern === 'solid') expect(changed).toBe(0);
        else expect(changed, `${pattern} 應改變毛底內像素`).toBeGreaterThan(1000);
      },
      HEAVY_TIMEOUT,
    );
  }

  it(
    'heterochromia_blue_gold：slot_eye_iris_L 主色 #5C95C9、slot_eye_iris_R 主色 #D89438，高光純白 #FFFFFF，左右不互換',
    () => {
      for (const [pool, comp] of [
        [pool512, c512],
        [pool1024, c1024],
      ] as const) {
        const parts = comp.composeCatParts(appearance('solid', '#FAF6F0', null, { pupilColor: 'heterochromia_blue_gold' }));
        const base = pool.layers.get('eye_iris__standard__base')!.data;
        const hl = pool.layers.get('eye_iris__standard__pupil_highlight')!.data;
        const L = parts.slots.slot_eye_iris_L.data;
        const R = parts.slots.slot_eye_iris_R.data;
        const blue = hexV('#5C95C9');
        const gold = hexV('#D89438');
        let irisSamples = 0;
        let whiteSamples = 0;
        let fullShade = 0;
        for (let o = 0; o < base.length; o += 4) {
          if (hl[o + 3] === 255 && hl[o] === 255 && hl[o + 1] === 255 && hl[o + 2] === 255) {
            whiteSamples++;
            expect(Array.from(L.subarray(o, o + 4))).toEqual([255, 255, 255, 255]);
            expect(Array.from(R.subarray(o, o + 4))).toEqual([255, 255, 255, 255]);
            continue;
          }
          if (base[o + 3] !== 255 || hl[o + 3] !== 0) continue;
          irisSamples++;
          const shade = shadeOf(base[o]! / 255);
          const expL = mul(blue, shade).map((v) => Math.round(v * 255)) as unknown as [number, number, number];
          const expR = mul(gold, shade).map((v) => Math.round(v * 255)) as unknown as [number, number, number];
          expect(delta3(L, o, expL)).toBeLessThanOrEqual(1);
          expect(delta3(R, o, expR)).toBeLessThanOrEqual(1);
          expect(L[o + 2]!).toBeGreaterThan(L[o]!); // 左眼偏藍
          expect(R[o]!).toBeGreaterThan(R[o + 2]!); // 右眼偏金
          if (shade === 1) {
            fullShade++;
            expect(Array.from(L.subarray(o, o + 3))).toEqual([0x5c, 0x95, 0xc9]);
            expect(Array.from(R.subarray(o, o + 3))).toEqual([0xd8, 0x94, 0x38]);
          }
        }
        expect(irisSamples).toBeGreaterThan(10_000);
        expect(whiteSamples).toBeGreaterThan(100);
        if (pool === pool1024) expect(fullShade).toBeGreaterThan(0);
      }
    },
    HEAVY_TIMEOUT,
  );

  it('未知品種變體（square_muzzle／folded_tip／giant_fluffy 等）以真實資產確定性回退且不拋例外', () => {
    const warnings: string[] = [];
    const comp = createCatCompositor(pool512, { onWarning: (w) => warnings.push(w.field) });
    const odd = appearance('calico', '#E89246', '#2E2E2E', {
      head: 'square_muzzle',
      ears: 'folded_tip',
      eyes: 'droopy_cute',
      body: 'giant_fluffy',
      tail: 'kinked_kirin',
    });
    const parts = comp.composeCatParts(odd);
    expect(parts.variants).toEqual({ ...BASELINE_VARIANTS });
    expect(warnings).toEqual(['appearance.head', 'appearance.ears', 'appearance.eyes', 'appearance.body', 'appearance.tail']);
    const baseline = comp.composeCatParts(appearance('calico', '#E89246', '#2E2E2E', { body: 'large_fluffy' }));
    for (const slot of SLOT_NAMES) {
      expect(Buffer.compare(Buffer.from(parts.slots[slot].data), Buffer.from(baseline.slots[slot].data)), slot).toBe(0);
    }
  });

  it('S1-04 選配回退：長短毛 slot_chest_ruff 切換、colorpoint 海豹鼻、花肉球 mottle_mask', () => {
    const short = c512.composeCatParts(appearance('solid', '#F7E2BC'));
    expect([short.slots.slot_chest_ruff.width, short.slots.slot_chest_ruff.height]).toEqual([1, 1]);
    expect(Array.from(short.slots.slot_chest_ruff.data)).toEqual([0, 0, 0, 0]);
    const long = c512.composeCatParts(appearance('solid', '#F7E2BC'), { coatLength: 'long' });
    expect(long.slots.slot_chest_ruff.width).toBe(512);
    expect(furMaxDelta(pool512, long.slots.slot_chest_ruff.data, 'chest_ruff', 'fluffy', 'solid', '#F7E2BC', null)).toBeLessThanOrEqual(1);
    const derivedLong = c512.composeCatParts(appearance('solid', '#F7E2BC', null, { tail: 'fluffy_plume' }));
    expect(derivedLong.resolved.coatLength).toBe('long');

    const seal = c512.composeCatParts(appearance('colorpoint', '#F2E6D8', '#5C3D2E'));
    expect(seal.resolved.noseColor).toEqual({ id: 'default_seal', hex: '#4A3728', secondaryHex: null });
    expect(seal.resolved.pawPadColor).toEqual({ id: 'default_seal', hex: '#4A3728', secondaryHex: null });

    const plainPaw = c512.composeCatParts(appearance('solid', '#F7E2BC'), { pawPadColor: { id: 'p', hex: '#D98E88' } });
    const mottled = c512.composeCatParts(appearance('solid', '#F7E2BC'), { pawPadColor: { id: 'm', hex: '#D98E88', secondaryHex: '#3B2A20' } });
    const base = pool512.layers.get('paw_pad__standard__base')!.data;
    const mask = pool512.layers.get('paw_pad__standard__mottle_mask')!.data;
    let mottleChanged = 0;
    for (let o = 0; o < base.length; o += 4) {
      if (base[o + 3] === 0) continue;
      const shade = shadeOf(base[o]! / 255);
      const exp = lerp(mul(hexV('#D98E88'), shade), mul(hexV('#3B2A20'), shade), mask[o + 3]! / 255).map((v) => Math.round(v * 255));
      expect(delta3(mottled.slots.slot_paw_pad_L.data, o, exp as unknown as [number, number, number])).toBeLessThanOrEqual(1);
      if (mask[o + 3]! > 0 && mottled.slots.slot_paw_pad_L.data[o] !== plainPaw.slots.slot_paw_pad_L.data[o]) mottleChanged++;
    }
    expect(mottleChanged).toBeGreaterThan(100);
    expect(Buffer.compare(Buffer.from(mottled.slots.slot_paw_pad_R.data), Buffer.from(mottled.slots.slot_paw_pad_L.data))).toBe(0);
  });

  it('跨單 Color-to-Alpha 驗收延續：ear_L/R 粉紅耳窩 #E8A6A0 與線稿於 4 色毛底零染色、羽化邊符合公式', () => {
    const colors: Array<[CoatPatternTrait, string, string | null]> = [
      ['solid', '#F7E2BC', null],
      ['colorpoint', '#F2E6D8', '#5C3D2E'],
      ['solid', '#9EABB8', null],
      ['solid', '#FAF6F0', null],
    ];
    for (const part of ['ear_L', 'ear_R'] as const) {
      const line = pool512.layers.get(`${part}__small_round__linework`)!.data;
      // 粉紅耳窩經 B1-01 Color-to-Alpha 後為半透明暖粉（R − G > 30 且 R > 150），以羽化像素形式存在。
      let pink = 0;
      for (let o = 0; o < line.length; o += 4) if (line[o + 3]! > 0 && line[o]! - line[o + 1]! > 30 && line[o]! > 150) pink++;
      expect(pink, `${part} 應含粉紅耳窩`).toBeGreaterThan(1000);
      for (const [pattern, primary, secondary] of colors) {
        const out = c512.composeCatParts(appearance(pattern, primary, secondary)).slots[`slot_${part}`].data;
        expect(furMaxDelta(pool512, out, part, 'small_round', pattern, primary, secondary)).toBeLessThanOrEqual(1);
        for (let o = 0; o < line.length; o += 4) {
          if (line[o + 3] === 255) expect(delta3(out, o, [line[o]!, line[o + 1]!, line[o + 2]!])).toBe(0);
        }
      }
    }
  });
});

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

// ---------------------------------------------------------------------------
// Widget 快照與檢核圖產生器
// ---------------------------------------------------------------------------

describe('iOS Widget 靜態快照與檢核圖產生器（真實資產）', () => {
  it('提供版面時同步輸出 1 張 RGBA 快照（等同以已合成槽位組合，零重複著色）', () => {
    const layout = {
      width: 512,
      height: 512,
      layers: [
        { slot: 'slot_body_torso' as const, scale: 0.5, dx: 128, dy: 256 },
        { slot: 'slot_head' as const, scale: 0.5, dx: 128, dy: 40 },
      ],
    };
    const comp = createCatCompositor(pool512, { onWarning: silent, widgetSnapshotLayout: layout });
    const r = comp.composeCatParts(appearance('tabby_mackerel', '#E89246', '#A8572A'));
    expect(r.widgetSnapshot).not.toBeNull();
    expect([r.widgetSnapshot!.width, r.widgetSnapshot!.height]).toEqual([512, 512]);
    expect(Buffer.compare(Buffer.from(r.widgetSnapshot!.data), Buffer.from(composeStaticWidgetSnapshot(r.slots, layout).data))).toBe(0);
    let opaque = 0;
    for (let o = 3; o < r.widgetSnapshot!.data.length; o += 4) if (r.widgetSnapshot!.data[o] === 255) opaque++;
    expect(opaque).toBeGreaterThan(10_000);
  });

  const tmpDirs: string[] = [];
  afterAll(() => {
    for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
  });

  it(
    '檢核圖產生器輸出 7 大花色＋異色瞳＋純白＋4 色耳窩＋花肉球 PNG 與 README 索引',
    () => {
      const out = mkdtempSync(join(tmpdir(), 'shinuan-b1-02-preview-'));
      tmpDirs.push(out);
      const files = generatePreviews(out, ASSET_DIR);
      expect(files.filter((f) => f.endsWith('.png'))).toHaveLength(11);
      expect(files).toContain('README.md');
      for (const f of files) {
        expect(existsSync(join(out, f)), f).toBe(true);
        if (f.endsWith('.png')) {
          const img = decodePng(readFileSync(join(out, f)));
          expect(img.width).toBeGreaterThan(0);
        }
      }
    },
    HEAVY_TIMEOUT,
  );
});
