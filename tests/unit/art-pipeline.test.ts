// SHINUAN-B1-01｜美術後製管線單元測試與資產清冊驗證。
// 測試影像皆於暫存目錄以程式合成之「測試夾具」，僅用於驗證演算法，不作為任何入庫美術資產。

import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import jpeg from 'jpeg-js';
import { afterAll, describe, expect, it } from 'vitest';
import {
  ALIGN_MAX_ERROR,
  ALIGN_OPEN_CONTAINMENT_MIN,
  ALIGN_OPEN_DILATE_PX,
  FUR_L_MAX,
  FUR_L_MIN,
  FUR_TONE_ANCHORS,
  FUR_TONE_REF_DIST_PX,
  LINE_CORE_MIN_SAMPLES,
  LINE_INK_REF_RGB,
  LINE_NOISE_CORE_ALPHA,
  alignContentCenter,
  applyMode,
  bboxCenter,
  computeStats,
  contentBBox,
  createImage,
  distanceTransform,
  floodFillFromBorder,
  interiorOpaqueMask,
  isResidualGreen,
  measureAlignment,
  measureFurTone,
  measureLineworkInk,
  measureOpenAlignment,
  percentileIndex,
  percentileSorted,
  normalizeRawSize,
  processBlackMask,
  processGreenKey,
  processWhiteFur,
  processWhiteLine,
  removeIsolatedLowAlpha,
  resampleArea,
  splitMidline,
  splitQuad,
  translateImage,
  unionBBox,
} from '../../scripts/art-pipeline/algorithms.mjs';
import {
  ALIGNMENT_PAIRS,
  ALL_OUTPUT_IDS,
  EYE_SOCKET_OUTPUT_IDS,
  RAW_SPECS,
  SECTION1_ANCHORS,
  isGrayscaleLayer,
  isValidOutputName,
  placementRuleFor,
  resolveOnly,
  targetAnchorFor,
} from '../../scripts/art-pipeline/catalog.mjs';
import { main, parseArgs } from '../../scripts/art-pipeline/cli.mjs';
import { decodeImage, detectImageFormat, encodePng, findRawFile, readPngHeader } from '../../scripts/art-pipeline/image-io.mjs';
import {
  FUR_TONE_GATED_PARTS,
  LINEWORK_GATED_PARTS,
  MANIFEST_FILE,
  PLACEMENT_TOLERANCE_PX,
  processAssets,
  processRawImage,
  qualityIssues,
  readManifest,
  verifyAssets,
} from '../../scripts/art-pipeline/pipeline.mjs';
import { L_REF, composePresetCells, PREVIEW_PRESETS, srcOver, tintGrayscale } from '../../scripts/art-pipeline/preview.mjs';

type Img = { width: number; height: number; data: Uint8Array };

const REPO_ASSETS_DIR = fileURLToPath(new URL('../../assets/cats/exotic_flat_face/', import.meta.url));
const tempDirs: string[] = [];
function tempDir(): string {
  const d = mkdtempSync(join(tmpdir(), 'shinuan-art-'));
  tempDirs.push(d);
  return d;
}
afterAll(() => {
  for (const d of tempDirs) rmSync(d, { recursive: true, force: true });
});

function fill(w: number, h: number, rgb: [number, number, number], a = 255): Img {
  const img = createImage(w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = rgb[0];
    img.data[i + 1] = rgb[1];
    img.data[i + 2] = rgb[2];
    img.data[i + 3] = a;
  }
  return img;
}
function setPx(img: Img, x: number, y: number, rgb: [number, number, number], a = 255): void {
  const i = (y * img.width + x) * 4;
  img.data[i] = rgb[0];
  img.data[i + 1] = rgb[1];
  img.data[i + 2] = rgb[2];
  img.data[i + 3] = a;
}
function px(img: Img, x: number, y: number): [number, number, number, number] {
  const i = (y * img.width + x) * 4;
  const d = img.data;
  return [d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0, d[i + 3] ?? 0];
}
function disc(img: Img, cx: number, cy: number, r: number, color: (x: number, y: number) => [number, number, number]): void {
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) setPx(img, x, y, color(x, y));
    }
  }
}
function ring(img: Img, cx: number, cy: number, r: number, thick: number, rgb: [number, number, number], gapDeg = 0): void {
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const d = Math.hypot(x - cx, y - cy);
      const ang = ((Math.atan2(y - cy, x - cx) * 180) / Math.PI + 360) % 360;
      if (d <= r && d >= r - thick && !(gapDeg > 0 && ang < gapDeg)) setPx(img, x, y, rgb);
    }
  }
}

// ---------------------------------------------------------------------------
describe('art-pipeline catalog（40 組原圖 → 50 張）', () => {
  it('原圖 40 組、輸出 50 張，分組 20/12/8 → 27/15/8', () => {
    expect(RAW_SPECS).toHaveLength(40);
    expect(ALL_OUTPUT_IDS).toHaveLength(50);
    expect(new Set(ALL_OUTPUT_IDS).size).toBe(50);
    const count = (g: string) => RAW_SPECS.filter((s) => s.group === g);
    expect(count('existing')).toHaveLength(20);
    expect(count('required_a')).toHaveLength(12);
    expect(count('optional')).toHaveLength(8);
    expect(count('existing').flatMap((s) => s.outputs)).toHaveLength(27);
    expect(count('required_a').flatMap((s) => s.outputs)).toHaveLength(15);
    expect(count('optional').flatMap((s) => s.outputs)).toHaveLength(8);
  });

  it('B-01：eyelid_expr 5 款皆為 1024×1024 獨立單件原圖（已廢止 4-pack），1 原圖 → 1 輸出', () => {
    expect(RAW_SPECS.some((s) => s.rawId === 'eyelid_expr__4pack__linework')).toBe(false);
    const lids = RAW_SPECS.filter((s) => s.parts.includes('eyelid_expr'));
    expect(lids.map((s) => s.rawId)).toEqual(
      ['neutral', 'happy_squint', 'sleep_closed', 'angry_brow', 'sad_droopy'].map((v) => `eyelid_expr__${v}__linework`),
    );
    for (const s of lids) {
      expect(s).toMatchObject({ split: 'none', mode: 'white_line', group: 'required_a' });
      expect(s.outputs).toEqual([s.rawId]);
    }
    expect(RAW_SPECS.filter((s) => s.split === 'quad').map((s) => s.rawId)).toEqual(['mouth_expr__4pack__linework']);
  });

  it('全部輸出檔名符合 <part_id>__<variant_id>__<layer>（ANCHOR_01 例外）', () => {
    for (const id of ALL_OUTPUT_IDS) expect(isValidOutputName(id), id).toBe(true);
    expect(isValidOutputName('Head__flat_face__fur_base')).toBe(false);
    expect(isValidOutputName('head_flat_face_fur_base')).toBe(false);
  });

  it('eye_socket 中線切分為 eye_socket_L/R，mouth 4-pack 依左上→右上→左下→右下對應表情', () => {
    expect(RAW_SPECS.find((s) => s.rawId === 'eye_socket__big_round__linework')?.outputs).toEqual([
      'eye_socket_L__big_round__linework',
      'eye_socket_R__big_round__linework',
    ]);
    expect(RAW_SPECS.find((s) => s.rawId === 'mouth_expr__4pack__linework')?.outputs).toEqual([
      'mouth_expr__smile__linework',
      'mouth_expr__blep_tongue__linework',
      'mouth_expr__eat_open__linework',
      'mouth_expr__grumpy_frown__linework',
    ]);
  });

  it('11 組輪廓對齊配對皆引用清冊內輸出', () => {
    expect(ALIGNMENT_PAIRS).toHaveLength(11);
    for (const p of ALIGNMENT_PAIRS) {
      expect(ALL_OUTPUT_IDS).toContain(p.baseId);
      expect(ALL_OUTPUT_IDS).toContain(p.lineId);
    }
  });

  it('PO 決議第 12 條：9 組關節開放件 openSides 明列，head／nose 為全封閉件', () => {
    const sides = Object.fromEntries(ALIGNMENT_PAIRS.map((p) => [p.part, [...p.openSides]]));
    expect(sides).toEqual({
      head: [],
      nose: [],
      ear_L: ['bottom', 'right'],
      ear_R: ['bottom', 'left'],
      body_torso: ['top'],
      arm_L: ['top'],
      arm_R: ['top'],
      leg_L: ['top'],
      leg_R: ['top'],
      tail: ['left'],
      chest_ruff: ['top'],
    });
  });

  it('灰階層判定：fur_base／base／ANCHOR_01', () => {
    expect(isGrayscaleLayer('head__flat_face__fur_base')).toBe(true);
    expect(isGrayscaleLayer('nose__standard__base')).toBe(true);
    expect(isGrayscaleLayer('ANCHOR_01_master_grayscale_cat')).toBe(true);
    expect(isGrayscaleLayer('head__flat_face__linework')).toBe(false);
    expect(isGrayscaleLayer('head__flat_face__mask_colorpoint')).toBe(false);
  });

  it('--only 解析：零件 ID、_L/_R、原圖 ID、輸出 ID、含副檔名', () => {
    expect(resolveOnly('ear_L').map((s) => s.rawId)).toEqual([
      'ear_pair__small_round__fur_base',
      'ear_pair__small_round__linework',
    ]);
    expect(resolveOnly('head').length).toBe(8);
    expect(resolveOnly('mouth_expr__eat_open__linework').map((s) => s.rawId)).toEqual(['mouth_expr__4pack__linework']);
    expect(resolveOnly('tail__short_bobtail__fur_base.jpg').map((s) => s.rawId)).toEqual(['tail__short_bobtail__fur_base']);
    expect(resolveOnly('no_such_part')).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
describe('背景模式 1：white_fur（Flood-Fill 柔邊去背 ＋ S=0 ＋ L∈[0.58,0.94]）', () => {
  const src = fill(128, 128, [255, 255, 255]);
  // 偏色灰階圓盤（亮度漸層 90..250）＋ 圓盤內部被包圍之近白高光（不得誤刪）
  disc(src, 64, 64, 40, (x) => {
    const v = Math.round(90 + ((x - 24) / 80) * 150);
    return [Math.min(255, v + 6), v, Math.max(0, v - 4)];
  });
  disc(src, 64, 64, 6, () => [252, 252, 252]);
  const out = processWhiteFur(src);
  const s = computeStats(out);

  it('四角與外圍白底 Alpha = 0、圓心區保留', () => {
    expect(s.cornerAlpha).toEqual([0, 0, 0, 0]);
    expect(px(out, 64, 10)[3]).toBe(0);
    expect(px(out, 64, 40)[3]).toBe(255);
  });
  it('被包圍之內部近白高光不被 Flood-Fill 誤刪', () => {
    expect(px(out, 64, 64)[3]).toBe(255);
  });
  it('S=0：所有非透明像素 r === g === b', () => {
    expect(s.maxChromaFg).toBe(0);
    for (let i = 0; i < out.data.length; i += 4) {
      if (out.data[i + 3] === 0) continue;
      expect(out.data[i]).toBe(out.data[i + 1]);
      expect(out.data[i + 1]).toBe(out.data[i + 2]);
    }
  });
  it(`亮度線性校準至 [${FUR_L_MIN}, ${FUR_L_MAX}]（L 0.58～0.94），且端點皆觸及`, () => {
    expect(s.minLumaFg).toBe(FUR_L_MIN);
    expect(s.maxLumaFg).toBe(FUR_L_MAX);
    expect(FUR_L_MIN / 255).toBeCloseTo(0.58, 2);
    expect(FUR_L_MAX / 255).toBeCloseTo(0.94, 2);
  });
  it('邊緣羽化帶存在半透明像素', () => {
    let partial = 0;
    for (let i = 3; i < out.data.length; i += 4) {
      const a = out.data[i] ?? 0;
      if (a > 0 && a < 255) partial++;
    }
    expect(partial).toBeGreaterThan(0);
  });
});

// ---------------------------------------------------------------------------
// SHINUAN-B1-01b：§6 步驟 2 共用百分位數、fur_base 亮度分佈校準與 linework 墨色核心色準
// ---------------------------------------------------------------------------

describe('§6 步驟 2 共用固定索引百分位數 idx = clamp(round(q × (N − 1)), 0, N − 1)', () => {
  it('固定索引公式與邊界夾限', () => {
    expect(percentileIndex(1, 0.5)).toBe(0);
    expect(percentileIndex(101, 0.05)).toBe(5);
    expect(percentileIndex(10, 0.5)).toBe(5); // round(4.5) = 5
    expect(percentileIndex(10, 0.95)).toBe(9); // round(8.55) = 9
    expect(percentileIndex(20, 0.05)).toBe(1); // round(0.95) = 1
    expect(percentileIndex(10, -1)).toBe(0);
    expect(percentileIndex(10, 2)).toBe(9);
  });
  it('percentileSorted 取固定索引樣本（不內插）；空集合回傳 NaN', () => {
    const s = Array.from({ length: 21 }, (_, i) => i * 10);
    expect(percentileSorted(s, 0.5)).toBe(100);
    expect(percentileSorted(s, 0.05)).toBe(10);
    expect(percentileSorted(s, 0.95)).toBe(190);
    expect(percentileSorted([], 0.5)).toBeNaN();
  });
});

describe('fur_base 亮度分佈校準（toneCurve: fur_base；百分位數錨定分段映射）', () => {
  // 256×256 白底 ＋ 半徑 110 灰階圓盤：亮度隨半徑由中心 230 遞減至邊緣 120（模擬毛底亮面與輪廓陰影）
  const N = 256;
  const src = fill(N, N, [255, 255, 255]);
  disc(src, 128, 128, 110, (x, y) => {
    const v = Math.round(230 - (Math.hypot(x - 128, y - 128) / 110) * 110);
    return [v, v, v];
  });
  const fur = processWhiteFur(src, { toneCurve: 'fur_base' });
  const lin = processWhiteFur(src);

  it('S = 0、全前景 L ∈ [148, 240] 且兩端觸及（前置不變量維持）', () => {
    const s = computeStats(fur);
    expect(s.maxChromaFg).toBe(0);
    expect(s.minLumaFg).toBe(FUR_L_MIN);
    expect(s.maxLumaFg).toBe(FUR_L_MAX);
  });

  it('Alpha（去背與羽化）與線性模式逐像素相同，僅改變灰階亮度', () => {
    for (let i = 3; i < fur.data.length; i += 4) expect(fur.data[i]).toBe(lin.data[i]);
  });

  it('單調遞增：原始亮度較暗之像素輸出不得較亮（保留陰影與毛流明暗順序）', () => {
    const pairs: Array<[number, number]> = [];
    for (let p = 0; p < N * N; p++) {
      if (fur.data[p * 4 + 3] === 0) continue;
      pairs.push([src.data[p * 4]!, fur.data[p * 4]!]);
    }
    pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    for (let k = 1; k < pairs.length; k++) expect(pairs[k]![1]).toBeGreaterThanOrEqual(pairs[k - 1]![1]);
  });

  it(`參考集合（距背景 ≥ ${FUR_TONE_REF_DIST_PX}px）之輸出百分位數落於錨點目標 ±1`, () => {
    const bg = floodFillFromBorder(src, (p) => src.data[p * 4] === 255);
    const dist = distanceTransform(bg, N, N);
    const vals: number[] = [];
    for (let p = 0; p < N * N; p++) if (fur.data[p * 4 + 3] !== 0 && dist[p]! >= FUR_TONE_REF_DIST_PX) vals.push(fur.data[p * 4]!);
    vals.sort((a, b) => a - b);
    expect(vals.length).toBeGreaterThan(1000);
    for (const { q, l8 } of FUR_TONE_ANCHORS) expect(Math.abs(percentileSorted(vals, q) - l8), `q=${q}`).toBeLessThanOrEqual(1);
  });

  it('預設／applyMode 未指定 furTone 時維持線性校準（eye_iris／nose／paw_pad 等 base 不受影響）', () => {
    expect(Buffer.compare(Buffer.from(processWhiteFur(src, { toneCurve: 'linear' }).data), Buffer.from(lin.data))).toBe(0);
    expect(Buffer.compare(Buffer.from(applyMode('white_fur', src).data), Buffer.from(lin.data))).toBe(0);
    expect(Buffer.compare(Buffer.from(applyMode('white_fur', src, { furTone: true }).data), Buffer.from(fur.data))).toBe(0);
  });

  it('pipeline：僅 *_fur_base 原圖套用 fur_base 曲線，*_base（nose）維持線性', () => {
    const big = fill(1024, 1024, [255, 255, 255]);
    disc(big, 512, 512, 300, (x, y) => {
      const v = Math.round(230 - (Math.hypot(x - 512, y - 512) / 300) * 110);
      return [v, v, v];
    });
    const furSpec = RAW_SPECS.find((s) => s.rawId === 'head__flat_face__fur_base')!;
    const noseSpec = RAW_SPECS.find((s) => s.rawId === 'nose__standard__base')!;
    const [headOut] = processRawImage(furSpec, big);
    const [noseOut] = processRawImage(noseSpec, big);
    expect(Buffer.compare(Buffer.from(headOut!.image.data), Buffer.from(processWhiteFur(big, { toneCurve: 'fur_base' }).data))).toBe(0);
    expect(Buffer.compare(Buffer.from(noseOut!.image.data), Buffer.from(processWhiteFur(big).data))).toBe(0);
  });

  it('單一亮度毛底（span = 0）兩種曲線皆輸出 240（與既有行為一致）', () => {
    const flat = fill(64, 64, [255, 255, 255]);
    disc(flat, 32, 32, 20, () => [200, 200, 200]);
    for (const curve of ['linear', 'fur_base'] as const) {
      const s = computeStats(processWhiteFur(flat, { toneCurve: curve }));
      expect(s.minLumaFg, curve).toBe(FUR_L_MAX);
      expect(s.maxLumaFg, curve).toBe(FUR_L_MAX);
    }
  });
});

describe('fur_base 亮度分佈量測 measureFurTone（TC-B1-02B 資產面指標）', () => {
  // 毛底 L8 依像素循環 [171 ×2, 205 ×2, 222 ×10, 230 ×6] → p5 0.671／p50 0.871／≥225 面積 30%
  const CYCLE = [171, 171, 205, 205, ...Array(10).fill(222), ...Array(6).fill(230)] as number[];
  const furOf = (s: number, shift = 0): Img => {
    const img = createImage(s, s);
    for (let p = 0; p < s * s; p++) {
      const L = Math.max(148, CYCLE[p % CYCLE.length]! - shift);
      img.data.set([L, L, L, 255], p * 4);
    }
    return img;
  };

  it('interiorOpaqueMask：方形視窗侵蝕（距不透明區邊緣與畫布邊 ≥ r）', () => {
    const img = fill(20, 20, [200, 200, 200]);
    setPx(img, 10, 10, [200, 200, 200], 254);
    const m = interiorOpaqueMask(img, 2);
    let n = 0;
    for (const v of m) n += v;
    expect(n).toBe(16 * 16 - 25);
    expect(m[2 * 20 + 2]).toBe(1);
    expect(m[1 * 20 + 5]).toBe(0);
    expect(m[12 * 20 + 12]).toBe(0);
    expect(m[13 * 20 + 13]).toBe(1);
  });

  it('達標分佈 → pass，回報 p5／p50／面積與全前景範圍', () => {
    const r = measureFurTone(furOf(64), null, 6);
    expect(r.n).toBe(52 * 52);
    expect(r.status).toBe('pass');
    expect(r.p50).toBeCloseTo(222 / 255, 6);
    expect(r.p5).toBeCloseTo(171 / 255, 6);
    expect(r.highlightRatio).toBeGreaterThan(0.25);
    expect(r.highlightRatio).toBeLessThan(0.35);
    expect([r.minL8, r.maxL8]).toEqual([171, 230]);
  });

  it('排除線稿像素（a_line8 ≠ 0）：覆蓋高光區後面積比下降、分母減少', () => {
    const fur = furOf(64);
    const line = createImage(64, 64);
    for (let p = 0; p < 64 * 64; p++) if (fur.data[p * 4] === 230) line.data[p * 4 + 3] = 1;
    const r = measureFurTone(fur, line, 6);
    expect(r.n).toBeLessThan(52 * 52);
    expect(r.highlightRatio).toBe(0);
    expect(r.status).toBe('fail');
  });

  it(`有效樣本 < ${1000} → inconclusive（分佈達標亦不得判 pass）`, () => {
    const r = measureFurTone(furOf(40), null, 6);
    expect(r.n).toBe(28 * 28);
    expect(r.status).toBe('inconclusive');
    expect(r.p50).toBeNull();
  });

  it('分佈偏暗 → fail，並列出未達標指標', () => {
    const r = measureFurTone(furOf(64, 20), null, 6);
    expect(r.status).toBe('fail');
    expect(r.reasons.join('；')).toMatch(/L_fur p50/);
    expect(r.reasons.join('；')).toMatch(/面積比/);
  });
});

describe('linework 墨色核心色準 measureLineworkInk（{a_line8 = 255 ∧ luma8 ≤ 0.25} vs #3A281E）', () => {
  const INK = [...LINE_INK_REF_RGB] as [number, number, number];
  /** 依序填入像素：[rgb, alpha, 數量]，其餘透明。 */
  const build = (rows: Array<[[number, number, number], number, number]>): Img => {
    const total = rows.reduce((a, r) => a + r[2], 0);
    const img = createImage(total, 1);
    let x = 0;
    for (const [rgb, a, count] of rows) for (let k = 0; k < count; k++) setPx(img, x++, 0, rgb, a);
    return img;
  };

  it('正常通過：墨色核心 ΔRGB = 0、R≥G≥B 100%', () => {
    const r = measureLineworkInk(build([[INK, 255, 300]]));
    expect(r).toMatchObject({ n: 300, deltaP50: 0, deltaP95: 0, deltaMax: 0, warmRatio: 1, status: 'pass' });
  });

  it('抗鋸齒排除：0 < a_line8 < 255 之深色偏色像素不納入（即使 luma 極低）', () => {
    const r = measureLineworkInk(
      build([
        [INK, 255, 100],
        [[0, 0, 120], 254, 400],
        [[0, 0, 120], 128, 400],
        [[0, 0, 0], 0, 400],
      ]),
    );
    expect(r.n).toBe(100);
    expect(r.status).toBe('pass');
  });

  it('非墨色排除：內耳粉紅 #E8A6A0、眼白 #FBF9F5、高光 #FFFFFF、舌頭 #E67B7B（a = 255）不納入', () => {
    const r = measureLineworkInk(
      build([
        [INK, 255, 50],
        [[0xe8, 0xa6, 0xa0], 255, 500],
        [[0xfb, 0xf9, 0xf5], 255, 500],
        [[0xff, 0xff, 0xff], 255, 500],
        [[0xe6, 0x7b, 0x7b], 255, 500],
      ]),
    );
    expect(r.n).toBe(50);
    expect(r.status).toBe('pass');
  });

  it(`N < ${LINE_CORE_MIN_SAMPLES} → inconclusive（不得判 pass）；N = ${LINE_CORE_MIN_SAMPLES} → pass`, () => {
    const few = measureLineworkInk(build([[INK, 255, LINE_CORE_MIN_SAMPLES - 1]]));
    expect(few.status).toBe('inconclusive');
    expect(few.deltaP50).toBeNull();
    expect(measureLineworkInk(build([[INK, 255, LINE_CORE_MIN_SAMPLES]])).status).toBe('pass');
  });

  it('超標失敗：ΔRGB p50 > 10、p95 > 25、R≥G≥B < 95% 各自判 fail', () => {
    const p50 = measureLineworkInk(build([[[80, 40, 30], 255, 100]]));
    expect(p50.status).toBe('fail');
    expect(p50.deltaP50).toBe(22);
    const p95 = measureLineworkInk(build([[INK, 255, 90], [[88, 40, 30], 255, 10]]));
    expect(p95).toMatchObject({ deltaP50: 0, deltaP95: 30, status: 'fail' });
    const warm = measureLineworkInk(build([[INK, 255, 90], [[58, 40, 41], 255, 10]]));
    expect(warm.deltaP95).toBeLessThanOrEqual(25);
    expect(warm.warmRatio).toBeCloseTo(0.9, 6);
    expect(warm.status).toBe('fail');
  });

  it('verify 阻擋零件：fur_base head／body_torso；linework head／body_torso／ear_L／tail', () => {
    expect([...FUR_TONE_GATED_PARTS]).toEqual(['head', 'body_torso']);
    expect([...LINEWORK_GATED_PARTS]).toEqual(['head', 'body_torso', 'ear_L', 'tail']);
  });
});

describe('背景模式 2：white_line（Color-to-Alpha ＋ 反預乘還原）', () => {
  const src = fill(16, 16, [255, 255, 255]);
  setPx(src, 2, 2, [0x3a, 0x28, 0x1e]); // 實心暖深棕
  setPx(src, 3, 2, [0xe8, 0xa6, 0xa0]); // 內耳粉紅
  // 50% #3A281E 疊於紙白（W=250）之半透明紙紋筆觸
  setPx(src, 4, 2, [Math.round((0x3a + 250) / 2), Math.round((0x28 + 250) / 2), Math.round((0x1e + 250) / 2)]);
  setPx(src, 5, 2, [120, 140, 118]); // 偏綠雜訊（反預乘後不得殘綠）
  const out = processWhiteLine(src);

  it('純白 → 全透明、四角 Alpha = 0', () => {
    expect(px(out, 10, 10)[3]).toBe(0);
    expect(computeStats(out).cornerAlpha).toEqual([0, 0, 0, 0]);
  });
  it('實心 #3A281E 筆觸完整保留', () => {
    const [r, g, b, a] = px(out, 2, 2);
    expect(a).toBeGreaterThan(200);
    expect(Math.abs(r - 0x3a)).toBeLessThanOrEqual(2);
    expect(Math.abs(g - 0x28)).toBeLessThanOrEqual(2);
    expect(Math.abs(b - 0x1e)).toBeLessThanOrEqual(2);
  });
  it('半透明筆觸反預乘還原為 #3A281E、Alpha≈0.5', () => {
    const [r, g, b, a] = px(out, 4, 2);
    expect(a / 255).toBeGreaterThan(0.4);
    expect(a / 255).toBeLessThan(0.6);
    expect(Math.abs(r - 0x3a)).toBeLessThanOrEqual(4);
    expect(Math.abs(g - 0x28)).toBeLessThanOrEqual(4);
    expect(Math.abs(b - 0x1e)).toBeLessThanOrEqual(4);
  });
  it('粉紅非白彩色筆觸保留色相（r > g ≥ b）', () => {
    const [r, g, b, a] = px(out, 3, 2);
    expect(a).toBeGreaterThan(0);
    expect(r).toBeGreaterThan(g);
    expect(g).toBeGreaterThanOrEqual(b);
  });
  it('Despill 防護：反預乘後殘綠像素 = 0', () => {
    expect(computeStats(out).residualGreenPixels).toBe(0);
  });
});

describe('B-02：white_line 孤立低 Alpha 雜訊清理（8 連通元件）', () => {
  const N = 256;
  const INK: [number, number, number] = [0x3a, 0x28, 0x1e];
  const src = fill(N, N, [255, 255, 255]);
  // 真實筆觸：實心暖深棕橫線 x 60..195、y 120..125，上下各 4 列遞減之抗鋸齒羽化（值 200→245，Alpha 逐步降低）。
  for (let x = 60; x <= 195; x++) {
    for (let y = 120; y <= 125; y++) setPx(src, x, y, INK);
    [200, 220, 235, 245].forEach((v, k) => {
      setPx(src, x, 119 - k, [v, v, v]);
      setPx(src, x, 126 + k, [v, v, v]);
    });
  }
  // 與橫線相連之實心直線 x 60..63、y 100..160（撐開筆觸核心框）。
  for (let y = 100; y <= 160; y++) for (let x = 60; x <= 63; x++) setPx(src, x, y, INK);
  // 核心框內、與主筆觸分離之獨立淡筆觸（Alpha < 48、30 px）：屬真實淡毛絲 → 保留。
  for (let x = 100; x < 130; x++) setPx(src, x, 140, [238, 238, 238]);
  // 畫布邊角掃描殘點（極低 Alpha）→ 清除。
  setPx(src, 0, 1, [248, 248, 248]);
  setPx(src, 1, 1, [247, 247, 247]);
  setPx(src, 255, 250, [246, 246, 246]);
  // 核心框內孤立微小殘點（< 24 px、低 Alpha）→ 清除。
  setPx(src, 150, 135, [242, 242, 242]);
  setPx(src, 151, 135, [244, 244, 244]);
  // 核心框外、具一定長度之低 Alpha 背景殘紋（30 px）→ 清除。
  for (let y = 200; y < 230; y++) setPx(src, 20, y, [240, 240, 240]);
  const out = processWhiteLine(src);

  it('清除畫布邊角、孤立殘點與核心框外殘紋；contentBBox 收緊至實質筆觸＋羽化', () => {
    for (const [x, y] of [[0, 1], [1, 1], [255, 250], [150, 135], [151, 135], [20, 210]] as const) {
      expect(px(out, x, y), `${x},${y}`).toEqual([0, 0, 0, 0]);
    }
    expect(contentBBox(out)).toEqual({ x: 60, y: 100, width: 136, height: 61 });
  });
  it('緊鄰真實筆觸之半透明羽化像素完整保留（Alpha 由內而外遞減、無硬邊截斷）', () => {
    const alphas = [119, 118, 117, 116].map((y) => px(out, 128, y)[3]);
    for (const a of alphas) {
      expect(a).toBeGreaterThan(0);
      expect(a).toBeLessThan(255);
    }
    for (let k = 1; k < alphas.length; k++) expect(alphas[k]).toBeLessThan(alphas[k - 1] ?? 0);
    expect(alphas[alphas.length - 1]).toBeLessThan(LINE_NOISE_CORE_ALPHA); // 最外圈低於雜訊門檻仍保留
    for (let k = 0; k < 4; k++) expect(px(out, 128, 126 + k)[3]).toBe(alphas[k]); // 上下羽化對稱保留
  });
  it('清理僅移除雜訊：保留像素之 RGBA 與未清理之 Color-to-Alpha 結果逐像素相同', () => {
    const noClean = processWhiteLine(src, { cleanNoise: false });
    let kept = 0, removed = 0;
    for (let i = 0; i < out.data.length; i += 4) {
      if ((out.data[i + 3] ?? 0) === 0) {
        if ((noClean.data[i + 3] ?? 0) > 0) removed++;
        continue;
      }
      kept++;
      expect([out.data[i], out.data[i + 1], out.data[i + 2], out.data[i + 3]]).toEqual([
        noClean.data[i], noClean.data[i + 1], noClean.data[i + 2], noClean.data[i + 3],
      ]);
    }
    expect(removed).toBe(3 + 2 + 30);
    expect(kept).toBe(computeStats(noClean).nonTransparentPixels - removed);
  });
  it('核心框內 ≥ 24 px 之獨立淡筆觸保留', () => {
    for (const x of [100, 115, 129]) {
      const a = px(out, x, 140)[3];
      expect(a).toBeGreaterThan(0);
      expect(a).toBeLessThan(LINE_NOISE_CORE_ALPHA);
    }
  });
  it('removeIsolatedLowAlpha：回傳清除像素數；全為低 Alpha 之影像（無核心框）全部清除', () => {
    const img = fill(8, 8, [0, 0, 0], 0);
    for (let x = 0; x < 8; x++) setPx(img, x, 3, [10, 10, 10], 20);
    expect(removeIsolatedLowAlpha(img, 48, 4)).toBe(8);
    expect(computeStats(img).nonTransparentPixels).toBe(0);
  });
});

describe('背景模式 3：green_key（HSV 去綠幕 ＋ Despill）', () => {
  const src = fill(96, 96, [11, 248, 4]);
  disc(src, 24, 48, 14, () => [0xfb, 0xf9, 0xf5]); // 眼白
  disc(src, 60, 48, 14, () => [0x1f, 0x19, 0x16]); // 瞳孔
  disc(src, 84, 48, 6, () => [255, 255, 255]); // 高光
  // 綠邊混色像素（50% 棕 + 50% 綠）
  for (let y = 10; y < 14; y++) for (let x = 10; x < 40; x++) setPx(src, x, y, [Math.round((0x3a + 11) / 2), Math.round((0x28 + 248) / 2), Math.round((0x1e + 4) / 2)]);
  const out = processGreenKey(src);
  const s = computeStats(out);

  it('綠幕 → 全透明、四角 Alpha = 0', () => {
    expect(s.cornerAlpha).toEqual([0, 0, 0, 0]);
    expect(px(out, 48, 85)[3]).toBe(0);
  });
  it('完整保留 #FBF9F5 眼白、#1F1916 瞳孔、#FFFFFF 高光', () => {
    expect(px(out, 24, 48)).toEqual([0xfb, 0xf9, 0xf5, 255]);
    expect(px(out, 60, 48)).toEqual([0x1f, 0x19, 0x16, 255]);
    expect(px(out, 84, 48)).toEqual([255, 255, 255, 255]);
  });
  it('Despill：殘綠像素 = 0（含綠邊混色像素）', () => {
    expect(s.residualGreenPixels).toBe(0);
    for (let i = 0; i < out.data.length; i += 4) {
      const d = out.data;
      if ((d[i + 3] ?? 0) > 0) expect(isResidualGreen(d[i] ?? 0, d[i + 1] ?? 0, d[i + 2] ?? 0)).toBe(false);
    }
  });
});

describe('背景模式 4：black_mask（亮度 → 純白 ＋ Alpha）', () => {
  const src = fill(16, 16, [0, 0, 0]);
  setPx(src, 5, 5, [255, 255, 255]);
  setPx(src, 6, 5, [128, 128, 128]);
  setPx(src, 7, 5, [4, 4, 4]);
  const out = processBlackMask(src);
  it('黑底 → Alpha 0，四角 Alpha = 0', () => {
    expect(px(out, 0, 0)[3]).toBe(0);
    expect(px(out, 7, 5)[3]).toBe(0);
    expect(computeStats(out).cornerAlpha).toEqual([0, 0, 0, 0]);
  });
  it('白紋 → #FFFFFF 不透明；中灰 → 半透明純白', () => {
    expect(px(out, 5, 5)).toEqual([255, 255, 255, 255]);
    const mid = px(out, 6, 5);
    expect(mid.slice(0, 3)).toEqual([255, 255, 255]);
    expect(mid[3]).toBeGreaterThan(100);
    expect(mid[3]).toBeLessThan(160);
  });
});

// ---------------------------------------------------------------------------
describe('切分：中線與 4-pack', () => {
  it('中線切分維持原位與畫布尺寸，另一半全透明', () => {
    const src = fill(8, 4, [0, 0, 0], 0);
    setPx(src, 1, 1, [10, 20, 30]);
    setPx(src, 6, 2, [40, 50, 60]);
    const [l, r] = splitMidline(src);
    expect([l.width, l.height, r.width, r.height]).toEqual([8, 4, 8, 4]);
    expect(px(l, 1, 1)).toEqual([10, 20, 30, 255]);
    expect(px(l, 6, 2)[3]).toBe(0);
    expect(px(r, 6, 2)).toEqual([40, 50, 60, 255]);
    expect(px(r, 1, 1)[3]).toBe(0);
  });
  it('4-pack 依左上→右上→左下→右下輸出，象限 1:1 置中於同尺寸畫布', () => {
    const src = fill(8, 8, [0, 0, 0], 0);
    setPx(src, 0, 0, [1, 0, 0]);
    setPx(src, 4, 0, [2, 0, 0]);
    setPx(src, 0, 4, [3, 0, 0]);
    setPx(src, 4, 4, [4, 0, 0]);
    const quads = splitQuad(src);
    expect(quads).toHaveLength(4);
    quads.forEach((q, i) => {
      expect([q.width, q.height]).toEqual([8, 8]);
      expect(px(q, 2, 2)).toEqual([i + 1, 0, 0, 255]); // 象限原點 → 置中偏移 (2,2)
      expect(computeStats(q).nonTransparentPixels).toBe(1);
    });
  });
});

// ---------------------------------------------------------------------------
describe('輪廓對齊檢核（< 1%）', () => {
  const N = 1024;
  const base = fill(N, N, [0, 0, 0], 0);
  disc(base, 512, 500, 380, () => [200, 200, 200]);
  it('同輪廓實心底圖 vs 外框線稿 → 誤差 < 1%', () => {
    const line = fill(N, N, [0, 0, 0], 0);
    ring(line, 512, 500, 380, 6, [0x3a, 0x28, 0x1e]);
    const r = measureAlignment(base, line);
    expect(r.error).toBeLessThan(ALIGN_MAX_ERROR);
    expect(r.pass).toBe(true);
  });
  it('手繪線稿微小斷口（閉運算彌合）仍可正確量測', () => {
    const line = fill(N, N, [0, 0, 0], 0);
    ring(line, 512, 500, 380, 6, [0x3a, 0x28, 0x1e], 0.6);
    expect(measureAlignment(base, line).pass).toBe(true);
  });
  it('線稿位移 20px（約 2%）→ 判定不合格', () => {
    const line = fill(N, N, [0, 0, 0], 0);
    ring(line, 532, 500, 380, 6, [0x3a, 0x28, 0x1e]);
    const r = measureAlignment(base, line);
    expect(r.error).toBeGreaterThanOrEqual(ALIGN_MAX_ERROR);
    expect(r.pass).toBe(false);
  });
  it('空線稿 → 判定不合格', () => {
    expect(measureAlignment(base, fill(N, N, [0, 0, 0], 0)).pass).toBe(false);
  });
});

describe('關節開放件雙指標對齊檢核（PO 決議第 12 條）', () => {
  const N = 1024;
  const BROWN: [number, number, number] = [0x3a, 0x28, 0x1e];
  /** 實心毛底矩形 x∈[300,700]、y∈[200,900]。 */
  const base = fill(N, N, [0, 0, 0], 0);
  for (let y = 200; y <= 900; y++) for (let x = 300; x <= 700; x++) setPx(base, x, y, [200, 200, 200]);
  /** 頂部開放之 U 形線稿（左、右、下三邊；筆觸內緣貼齊毛底邊界），整體位移 dx、頂端起點 top。 */
  function uLine(dx = 0, top = 240, thick = 6): Img {
    const img = fill(N, N, [0, 0, 0], 0);
    for (let y = top; y <= 900; y++) {
      for (let t = 0; t < thick; t++) {
        setPx(img, 300 + dx + t, y, BROWN);
        setPx(img, 700 + dx - t, y, BROWN);
      }
    }
    for (let x = 300 + dx; x <= 700 + dx; x++) for (let t = 0; t < thick; t++) setPx(img, x, 900 - t, BROWN);
    return img;
  }

  it('門檻常數：ALIGN_MAX_ERROR 維持 1% 不放寬；覆蓋率 99%、容差帶 5px', () => {
    expect(ALIGN_MAX_ERROR).toBe(0.01);
    expect(ALIGN_OPEN_CONTAINMENT_MIN).toBe(0.99);
    expect(ALIGN_OPEN_DILATE_PX).toBe(5);
  });
  it('開放側無收邊線：實心剪影法（質心）判定不合格，雙指標判定通過', () => {
    const line = uLine();
    expect(measureAlignment(base, line).pass).toBe(false);
    const r = measureOpenAlignment(base, line, ['top']);
    expect(r.sideErrors.top).toBeGreaterThanOrEqual(ALIGN_MAX_ERROR); // 開放側差 40px 不計
    expect(r.closedSideError).toBeLessThan(ALIGN_MAX_ERROR);
    expect(r.containment).toBeGreaterThanOrEqual(ALIGN_OPEN_CONTAINMENT_MIN);
    expect(r.pass).toBe(true);
  });
  it('線稿外緣超出毛底 4px（容差帶內）→ 通過', () => {
    const line = uLine();
    for (let y = 240; y <= 900; y++) for (let x = 296; x < 300; x++) setPx(line, x, y, BROWN);
    const r = measureOpenAlignment(base, line, ['top']);
    expect(r.closedSideError).toBeLessThan(ALIGN_MAX_ERROR);
    expect(r.containment).toBe(1);
    expect(r.pass).toBe(true);
  });
  it('封閉側偏移 ≥ 1%（整體右移 12px）→ 不合格', () => {
    const r = measureOpenAlignment(base, uLine(12), ['top']);
    expect(r.closedSideError).toBeGreaterThanOrEqual(ALIGN_MAX_ERROR);
    expect(r.pass).toBe(false);
  });
  it('封閉側皆貼齊但線稿飄出毛底容差帶（覆蓋率 < 99%）→ 不合格', () => {
    const line = uLine();
    for (let y = 100; y < 110; y++) for (let x = 400; x <= 600; x++) setPx(line, x, y, BROWN); // 開放側外之游離筆觸
    const r = measureOpenAlignment(base, line, ['top']);
    expect(r.closedSideError).toBeLessThan(ALIGN_MAX_ERROR);
    expect(r.containment).toBeLessThan(ALIGN_OPEN_CONTAINMENT_MIN);
    expect(r.pass).toBe(false);
  });
  it('距毛底 6px 之筆觸不計入覆蓋（容差帶上限 5px）', () => {
    const line = fill(N, N, [0, 0, 0], 0);
    for (let y = 300; y <= 800; y++) setPx(line, 294, y, BROWN); // 毛底左緣 x=300 外 6px
    expect(measureOpenAlignment(base, line, ['top']).containment).toBe(0);
  });
  it('空線稿、非法 openSides → 不合格／拋錯', () => {
    expect(measureOpenAlignment(base, fill(N, N, [0, 0, 0], 0), ['top']).pass).toBe(false);
    expect(() => measureOpenAlignment(base, uLine(), [])).toThrow();
    expect(() => measureOpenAlignment(base, uLine(), ['left', 'top', 'right', 'bottom'])).toThrow();
    // @ts-expect-error 非法邊名
    expect(() => measureOpenAlignment(base, uLine(), ['up'])).toThrow();
  });
});

describe('品質檢核規則', () => {
  it('偵測四角非透明、殘綠、灰階層色度與亮度越界、空圖', () => {
    const img = fill(1024, 1024, [0, 0, 0], 0);
    setPx(img, 0, 0, [100, 200, 100]);
    setPx(img, 500, 500, [250, 250, 250]);
    const issues = qualityIssues('head__flat_face__fur_base', computeStats(img));
    expect(issues.some((m) => m.includes('四角'))).toBe(true);
    expect(issues.some((m) => m.includes('殘綠'))).toBe(true);
    expect(issues.some((m) => m.includes('maxChromaFg'))).toBe(true);
    expect(issues.some((m) => m.includes('亮度'))).toBe(true);
    expect(qualityIssues('head__flat_face__linework', computeStats(fill(1024, 1024, [0, 0, 0], 0)))[0]).toContain('空圖');
  });
});

describe('4 色換色公式（COMPOSITOR-CONTRACT §2.2）', () => {
  it('純白 #FAF6F0：L_fur ≥ 0.88 高光區 shade=1 不發灰；線稿 SrcOver 不被染色', () => {
    const fur = fill(4, 1, [240, 240, 240]);
    setPx(fur, 1, 0, [Math.round(L_REF * 255 * 0.5), Math.round(L_REF * 255 * 0.5), Math.round(L_REF * 255 * 0.5)]);
    const out = tintGrayscale(fur, '#FAF6F0');
    expect(px(out, 0, 0)).toEqual([0xfa, 0xf6, 0xf0, 255]);
    expect(px(out, 1, 0)[0]).toBeLessThan(0xfa);
    const line = fill(4, 1, [0, 0, 0], 0);
    setPx(line, 2, 0, [0x3a, 0x28, 0x1e]);
    srcOver(out, line);
    expect(px(out, 2, 0)).toEqual([0x3a, 0x28, 0x1e, 255]);
  });
});

// ---------------------------------------------------------------------------
describe('process／verify 端到端（合成測試夾具，含 .png/.jpg 相容與 --only 增量重跑）', () => {
  const rawDir = tempDir();
  const outDir = tempDir();
  const N = 1024;
  const furHead = fill(N, N, [255, 255, 255]);
  disc(furHead, 512, 500, 360, (x, y) => {
    const v = 120 + ((x + y) % 100);
    return [v, v, v];
  });
  const lineHead = fill(N, N, [255, 255, 255]);
  ring(lineHead, 512, 500, 362, 8, [0x3a, 0x28, 0x1e]);
  const earPair = (shade: number, radius = 120) => {
    const img = fill(N, N, [255, 255, 255]);
    disc(img, 300, 500, radius, () => [shade, shade, shade]);
    disc(img, 724, 500, radius, () => [shade + 40, shade + 40, shade + 40]);
    return img;
  };
  writeFileSync(join(rawDir, 'head__flat_face__fur_base.png'), encodePng(furHead));
  writeFileSync(
    join(rawDir, 'head__flat_face__linework.jpg'),
    jpeg.encode({ data: Buffer.from(lineHead.data), width: N, height: N }, 95).data,
  );
  writeFileSync(join(rawDir, 'ear_pair__small_round__fur_base.png'), encodePng(earPair(120)));

  it('嚴格完整模式缺件即中止且不寫入任何檔案', () => {
    const strictOut = join(outDir, 'strict');
    expect(() => processAssets({ rawDir, outDir: strictOut })).toThrow(/原圖缺件/);
    expect(existsSync(strictOut)).toBe(false);
  });

  it('--allow-partial：產出 1024×1024 32-bit RGBA PNG 與 manifest，head 對齊 < 1%', () => {
    const r = processAssets({ rawDir, outDir, allowPartial: true });
    expect(r.ok).toBe(true);
    expect(r.writtenOutputs.sort()).toEqual(
      ['ear_L__small_round__fur_base', 'ear_R__small_round__fur_base', 'head__flat_face__fur_base', 'head__flat_face__linework'].sort(),
    );
    expect(r.missingRaw).toHaveLength(37);
    for (const id of r.writtenOutputs) {
      const bytes = readFileSync(join(outDir, `${id}.png`));
      expect(readPngHeader(bytes)).toEqual({ width: 1024, height: 1024, bitDepth: 8, colorType: 6 });
    }
    const m = readManifest(outDir);
    expect(m?.complete).toBe(false);
    expect(m?.presentOutputs).toBe(4);
    expect(m?.assets.find((a) => a.id === 'head__flat_face__linework')?.source.rawFile).toBe('head__flat_face__linework.jpg');
    const head = m?.alignment.find((a) => a.part === 'head');
    expect(head?.status).toBe('pass');
    expect(head?.error ?? 1).toBeLessThan(ALIGN_MAX_ERROR);
  });

  it('verify：階段性模式通過、嚴格完整模式不通過、張數預期可檢', () => {
    expect(verifyAssets(outDir, { allowPartial: true, expectCount: 4 }).ok).toBe(true);
    expect(verifyAssets(outDir, { allowPartial: true, expectCount: 31 }).ok).toBe(false);
    const strict = verifyAssets(outDir);
    expect(strict.ok).toBe(false);
    expect(strict.errors.some((e) => e.includes('嚴格完整模式'))).toBe(true);
  });

  it('同名 .png 優先於 .jpg', () => {
    writeFileSync(join(rawDir, 'tail__short_bobtail__fur_base.jpg'), Buffer.from('not-used'));
    writeFileSync(join(rawDir, 'tail__short_bobtail__fur_base.png'), encodePng(earPair(130)));
    expect(findRawFile(rawDir, 'tail__short_bobtail__fur_base')).toMatch(/\.png$/);
  });

  it('--only ear_L：僅重跑耳朵，其他 manifest 條目與檔案 SHA 原樣保留', () => {
    const before = readManifest(outDir);
    writeFileSync(join(rawDir, 'ear_pair__small_round__fur_base.png'), encodePng(earPair(90, 100)));
    const r = processAssets({ rawDir, outDir, only: ['ear_L'] });
    expect(r.processedRaw).toEqual(['ear_pair__small_round__fur_base']);
    expect(r.writtenOutputs).toEqual(['ear_L__small_round__fur_base', 'ear_R__small_round__fur_base']);
    const after = readManifest(outDir);
    const sha = (m: typeof before, id: string) => m?.assets.find((a) => a.id === id)?.sha256;
    expect(sha(after, 'head__flat_face__fur_base')).toBe(sha(before, 'head__flat_face__fur_base'));
    expect(sha(after, 'head__flat_face__linework')).toBe(sha(before, 'head__flat_face__linework'));
    expect(sha(after, 'ear_L__small_round__fur_base')).not.toBe(sha(before, 'ear_L__small_round__fur_base'));
    expect(after?.presentOutputs).toBe(4);
    expect(verifyAssets(outDir, { allowPartial: true, expectCount: 4 }).ok).toBe(true);
  });

  it('--only 指定件原圖不存在或清冊無此 ID → 拋錯', () => {
    expect(() => processAssets({ rawDir, outDir, only: ['nose'] })).toThrow(/原圖缺件/);
    expect(() => processAssets({ rawDir, outDir, only: ['unicorn_horn'] })).toThrow(/找不到/);
  });

  it('確定性：相同原圖重跑產出位元組完全相同', () => {
    const again = tempDir();
    processAssets({ rawDir, outDir: again, only: ['head'] });
    for (const id of ['head__flat_face__fur_base', 'head__flat_face__linework']) {
      expect(readFileSync(join(again, `${id}.png`)).equals(readFileSync(join(outDir, `${id}.png`)))).toBe(true);
    }
  });

  it('verify：竄改檔案 → SHA-256 不符；多餘檔案 → 偵測', () => {
    const tampered = tempDir();
    processAssets({ rawDir, outDir: tampered, allowPartial: true });
    const p = join(tampered, 'ear_R__small_round__fur_base.png');
    const img = decodeImage(readFileSync(p));
    img.data[(500 * 1024 + 724) * 4] = 1;
    writeFileSync(p, encodePng(img));
    writeFileSync(join(tampered, 'stray__x__y.png'), encodePng(fill(4, 4, [0, 0, 0], 0)));
    const r = verifyAssets(tampered, { allowPartial: true });
    expect(r.ok).toBe(false);
    expect(r.errors.some((e) => e.includes('SHA-256'))).toBe(true);
    expect(r.errors.some((e) => e.includes('多餘檔案'))).toBe(true);
  });

  it('verify：§6 步驟 2 head 亮度分佈與線稿色準 PASS；缺件零件 skipped_missing', () => {
    const r = verifyAssets(outDir, { allowPartial: true });
    const fur = r.furTone.find((c) => c.part === 'head');
    const line = r.linework.find((c) => c.part === 'head');
    expect(fur?.gated).toBe(true);
    expect(fur?.status, JSON.stringify(fur?.measure)).toBe('pass');
    expect(line?.gated).toBe(true);
    expect(line?.status, JSON.stringify(line?.measure)).toBe('pass');
    expect(r.linework.find((c) => c.part === 'tail')?.status).toBe('skipped_missing');
  });

  it('verify：阻擋零件線稿偏色（#3A143C，偏紫且 G < B）→ linework 墨色核心 FAIL 且退出非通過', () => {
    const offRaw = tempDir();
    const offOut = tempDir();
    const offLine = fill(N, N, [255, 255, 255]);
    ring(offLine, 512, 500, 362, 8, [0x3a, 0x14, 0x3c]);
    writeFileSync(join(offRaw, 'head__flat_face__fur_base.png'), encodePng(furHead));
    writeFileSync(join(offRaw, 'head__flat_face__linework.png'), encodePng(offLine));
    processAssets({ rawDir: offRaw, outDir: offOut, allowPartial: true });
    const r = verifyAssets(offOut, { allowPartial: true });
    expect(r.ok).toBe(false);
    expect(r.linework.find((c) => c.part === 'head')?.status).toBe('fail');
    expect(r.errors.some((e) => e.startsWith('linework 墨色核心 head（阻擋）: FAIL'))).toBe(true);
  });
});

// ---------------------------------------------------------------------------
describe('Magic Bytes 格式判定（不信任副檔名）', () => {
  const small = fill(8, 8, [10, 200, 30]);
  const pngBytes = encodePng(small);
  const jpgBytes = jpeg.encode({ data: Buffer.from(small.data), width: 8, height: 8 }, 95).data;

  it('PNG 89 50 4E 47／JPEG FF D8 FF；其他 → null', () => {
    expect(detectImageFormat(pngBytes)).toBe('png');
    expect(detectImageFormat(jpgBytes)).toBe('jpeg');
    expect([...pngBytes.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect([...jpgBytes.subarray(0, 3)]).toEqual([0xff, 0xd8, 0xff]);
    expect(detectImageFormat(Buffer.from('GIF89a'))).toBeNull();
    expect(detectImageFormat(Buffer.alloc(0))).toBeNull();
  });
  it('JPEG 內容誤存 .png 副檔名仍依檔頭正確解碼', () => {
    const d = tempDir();
    writeFileSync(join(d, 'x.png'), jpgBytes);
    const img = decodeImage(readFileSync(join(d, 'x.png')));
    expect([img.width, img.height]).toEqual([8, 8]);
    expect(px(img, 4, 4)[3]).toBe(255);
  });
  it('無法辨識之檔頭 → 明確拋錯（列出 Magic Bytes）', () => {
    expect(() => decodeImage(Buffer.from('GIF89a-not-supported'))).toThrow(/無法辨識之影像格式.*47 49 46 38/);
  });
});

describe('原圖尺寸正規化（> 1024 正方形降採樣）', () => {
  it('1024×1024 → 原樣回傳（無損，不重取樣）', () => {
    const img = fill(1024, 1024, [1, 2, 3]);
    const r = normalizeRawSize(img, 1024);
    expect(r.resampled).toBe(false);
    expect(r.image).toBe(img);
  });
  it('2048×2048 → 1024×1024，為精確 2×2 面積平均', () => {
    const img = fill(2048, 2048, [255, 255, 255]);
    for (let y = 0; y < 2048; y++) for (let x = 0; x < 2048; x++) if ((x + y) % 2 === 0) setPx(img, x, y, [0, 100, 200]);
    setPx(img, 0, 0, [40, 40, 40]);
    setPx(img, 1, 0, [80, 80, 80]);
    setPx(img, 0, 1, [120, 120, 120]);
    setPx(img, 1, 1, [160, 160, 160]);
    const r = normalizeRawSize(img, 1024);
    expect(r.resampled).toBe(true);
    expect([r.image.width, r.image.height]).toEqual([1024, 1024]);
    expect(px(r.image, 0, 0)).toEqual([100, 100, 100, 255]);
    expect(px(r.image, 500, 500)).toEqual([128, 178, 228, 255]); // (0+255)/2、(100+255)/2、(200+255)/2 四捨五入
  });
  it('非整數倍率（1536 → 1024）面積權重總和為 1：均勻色保持不變', () => {
    const r = normalizeRawSize(fill(1536, 1536, [90, 150, 210]), 1024);
    expect([r.image.width, r.image.height]).toEqual([1024, 1024]);
    for (const [x, y] of [[0, 0], [511, 300], [1023, 1023]] as const) expect(px(r.image, x, y)).toEqual([90, 150, 210, 255]);
  });
  it('預乘 Alpha 降採樣：透明鄰像素不使顏色變暗', () => {
    const img = fill(4, 4, [0, 0, 0], 0);
    setPx(img, 0, 0, [200, 100, 50]);
    const out = resampleArea(img, 2, 2);
    expect(px(out, 0, 0)).toEqual([200, 100, 50, 64]);
    expect(px(out, 1, 1)[3]).toBe(0);
  });
  it('非正方形、小於 1024 → 拒絕', () => {
    expect(() => normalizeRawSize(fill(2048, 1536, [0, 0, 0]), 1024)).toThrow(/非正方形/);
    expect(() => normalizeRawSize(fill(1024, 1000, [0, 0, 0]), 1024)).toThrow(/非正方形/);
    expect(() => normalizeRawSize(fill(512, 512, [0, 0, 0]), 1024)).toThrow(/小於/);
  });
});

describe('contentBBox 與整數平移定位', () => {
  const img = fill(32, 32, [0, 0, 0], 0);
  setPx(img, 4, 6, [1, 1, 1], 255);
  setPx(img, 9, 7, [1, 1, 1], 1);
  setPx(img, 5, 12, [1, 1, 1], 30);
  it('contentBBox = Alpha > 0 之實際像素框 { x, y, width, height }；門檻可調；空圖 → null', () => {
    expect(contentBBox(img)).toEqual({ x: 4, y: 6, width: 6, height: 7 });
    expect(contentBBox(img, 64)).toEqual({ x: 4, y: 6, width: 1, height: 1 });
    expect(contentBBox(fill(4, 4, [0, 0, 0], 0))).toBeNull();
  });
  it('bboxCenter／unionBBox', () => {
    expect(bboxCenter({ x: 0, y: 10, width: 4, height: 5 })).toEqual({ x: 2, y: 12.5 });
    expect(unionBBox({ x: 1, y: 2, width: 3, height: 3 }, { x: 10, y: 0, width: 2, height: 2 })).toEqual({ x: 1, y: 0, width: 11, height: 5 });
  });
  it('translateImage 無損平移；超出畫布即拋錯（不裁切美術內容）', () => {
    const moved = translateImage(img, 3, -2);
    expect(px(moved, 7, 4)).toEqual([1, 1, 1, 255]);
    expect(contentBBox(moved)).toEqual({ x: 7, y: 4, width: 6, height: 7 });
    expect(computeStats(moved).nonTransparentPixels).toBe(3);
    expect(() => translateImage(img, -5, 0)).toThrow(/超出/);
    expect(() => translateImage(img, 0, 20)).toThrow(/超出/);
  });
  it('alignContentCenter：內容框中心對齊目標（殘差 ≤ 0.5px）', () => {
    const r = alignContentCenter(img, { x: 20, y: 20 });
    const c = bboxCenter(contentBBox(r.image) ?? { x: 0, y: 0, width: 0, height: 0 });
    expect(Math.abs(c.x - 20)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(c.y - 20)).toBeLessThanOrEqual(0.5);
    expect([r.dx, r.dy]).toEqual([13, 11]);
  });
});

describe('§1 錨點契約（targetAnchor）與方案一定位規則', () => {
  it('§1 原文座標', () => {
    expect(SECTION1_ANCHORS).toEqual({
      pelvis: { x: 512, y: 690 },
      neck: { x: 512, y: 520 },
      ear_root_L: { x: 340, y: 225 },
      ear_root_R: { x: 684, y: 225 },
      eye_center_L: { x: 418, y: 395 },
      eye_center_R: { x: 606, y: 395 },
      nose_mouth_center: { x: 512, y: 445 },
      tail_root: { x: 675, y: 765 },
    });
  });
  it('全部 50 張皆有 targetAnchor，座標取自 §1（或 §1 左右眼中點）', () => {
    const points = new Set(Object.values(SECTION1_ANCHORS).map((p) => `${p.x},${p.y}`));
    points.add('512,395');
    for (const id of ALL_OUTPUT_IDS) {
      const t = targetAnchorFor(id);
      expect(points.has(`${t.x},${t.y}`), id).toBe(true);
      expect(['section1', 'section1_midpoint', 'section1_parent_bone']).toContain(t.basis);
      expect(['in_place', 'closeup', 'aligned']).toContain(t.placement);
    }
  });
  it('關鍵零件對照：耳根、眼眶、鼻嘴、尾根、頸、骨盆', () => {
    expect(targetAnchorFor('ear_L__small_round__fur_base')).toMatchObject({ name: 'ear_root_L', x: 340, y: 225 });
    expect(targetAnchorFor('ear_R__small_round__linework')).toMatchObject({ name: 'ear_root_R', x: 684, y: 225 });
    expect(targetAnchorFor('eye_socket_L__big_round__linework')).toMatchObject({ name: 'eye_center_L', x: 418, y: 395 });
    expect(targetAnchorFor('eye_socket_R__big_round__linework')).toMatchObject({ name: 'eye_center_R', x: 606, y: 395 });
    expect(targetAnchorFor('eyelid_expr__neutral__linework')).toMatchObject({ name: 'eye_center_mid', x: 512, y: 395, placement: 'in_place' });
    expect(targetAnchorFor('mouth_expr__smile__linework')).toMatchObject({ name: 'nose_mouth_center', x: 512, y: 445, placement: 'aligned' });
    expect(targetAnchorFor('tail__short_bobtail__linework')).toMatchObject({ name: 'tail_root', x: 675, y: 765 });
    expect(targetAnchorFor('head__flat_face__mask_colorpoint')).toMatchObject({ name: 'neck', x: 512, y: 520 });
    expect(targetAnchorFor('body_torso__chubby__fur_base')).toMatchObject({ name: 'pelvis', x: 512, y: 690 });
  });
  it('高解析特寫件（eye_iris／nose／paw_pad）標記 closeup（不縮小）；eye_iris 附右眼鏡像錨點', () => {
    for (const id of ['eye_iris__standard__base', 'eye_iris__standard__pupil_highlight', 'nose__standard__base', 'nose__standard__linework', 'paw_pad__standard__base', 'paw_pad__standard__mottle_mask']) {
      expect(targetAnchorFor(id).placement, id).toBe('closeup');
    }
    expect(targetAnchorFor('eye_iris__standard__base').mirror).toEqual({ name: 'eye_center_R', x: 606, y: 395 });
  });
  it('定位規則：eyelid_expr 5 款 → eye_socket_fit（原生座標套合）；mouth_expr 4 款 → (512, 445)；其餘無', () => {
    const lids = ALL_OUTPUT_IDS.filter((id) => id.startsWith('eyelid_expr__'));
    const mouths = ALL_OUTPUT_IDS.filter((id) => id.startsWith('mouth_expr__'));
    expect(lids).toHaveLength(5);
    expect(mouths).toHaveLength(4);
    for (const id of lids) expect(placementRuleFor(id)).toEqual({ rule: 'eye_socket_fit' });
    for (const id of mouths) expect(placementRuleFor(id)).toEqual({ rule: 'anchor', anchor: 'nose_mouth_center', x: 512, y: 445 });
    expect(ALL_OUTPUT_IDS.filter((id) => placementRuleFor(id) !== null)).toHaveLength(9);
  });
});

describe('方案一端到端：5 款 1.0x 獨立單件眼皮套合 eye_socket、4 款嘴型對齊 (512, 445)', () => {
  const N = 1024;
  const rawDir = tempDir();
  const outDir = tempDir();
  const INK: [number, number, number] = [0x3a, 0x28, 0x1e];
  // eye_socket：綠幕上左右兩顆眼白圓（原生特寫座標，中心 y≈505、x≈250/774，與實際母片一致）。
  const socket = fill(N, N, [0, 255, 0]);
  disc(socket, 250, 505, 150, () => [0xfb, 0xf9, 0xf5]);
  disc(socket, 774, 505, 150, () => [0xfb, 0xf9, 0xf5]);
  /** 依 eye_socket 1.0x 尺度繪製雙眼眼皮弧線（每眼橫跨 cx±halfW）。 */
  const lid = (yBase: number, amp: number, halfW = 150, centers: [number, number] = [250, 774]): Img => {
    const img = fill(N, N, [255, 255, 255]);
    for (const cx of centers) {
      for (let x = cx - halfW; x <= cx + halfW; x++) {
        const t = (x - cx) / halfW;
        const y = Math.round(yBase + amp * t * t);
        for (let k = 0; k < 6; k++) setPx(img, x, y + k, INK);
      }
    }
    return img;
  };
  const LIDS: Record<string, Img> = {
    happy_squint: lid(500, 30),
    sleep_closed: lid(520, -25),
    angry_brow: lid(380, 40),
    sad_droopy: lid(400, -35),
  };
  for (const [v, img] of Object.entries(LIDS)) writeFileSync(join(rawDir, `eyelid_expr__${v}__linework.png`), encodePng(img));
  // neutral 以 2048×2048 JPEG 供給（且副檔名誤存 .png）→ 同時驗證 Magic Bytes 與降採樣。
  const neutral2k = resampleUp2x(lid(365, 20));
  writeFileSync(join(rawDir, 'eyelid_expr__neutral__linework.png'), jpeg.encode({ data: Buffer.from(neutral2k.data), width: 2048, height: 2048 }, 95).data);
  const mouth4 = fill(N, N, [255, 255, 255]);
  const mouthOffsets: [number, number][] = [[256, 300], [200, 250], [320, 260], [256, 380]];
  mouthOffsets.forEach(([mx, my], q) => {
    const qx = (q % 2) * 512, qy = Math.floor(q / 2) * 512;
    disc(mouth4, qx + mx, qy + my, 40, () => INK);
    disc(mouth4, qx + mx, qy + my + 30, 18, () => [0xe6, 0x7b, 0x7b]);
  });
  writeFileSync(join(rawDir, 'eye_socket__big_round__linework.png'), encodePng(socket));
  writeFileSync(join(rawDir, 'mouth_expr__4pack__linework.png'), encodePng(mouth4));

  const r = processAssets({ rawDir, outDir, allowPartial: true });
  const m = readManifest(outDir);
  const box = (id: string) => contentBBox(decodeImage(readFileSync(join(outDir, `${id}.png`))));
  const center = (id: string) => bboxCenter(box(id) ?? { x: 0, y: 0, width: 0, height: 0 });
  const LID_IDS = ALL_OUTPUT_IDS.filter((id) => id.startsWith('eyelid_expr__'));
  /** 竄改測試：重寫 PNG 並同步 manifest 之 SHA／contentBBox，使僅剩定位／套合錯誤可被偵測。 */
  const rewrite = (dir: string, j: { assets: { id: string; sha256: string; contentBBox: unknown }[] }, id: string, img: Img) => {
    const bytes = encodePng(img);
    writeFileSync(join(dir, `${id}.png`), bytes);
    const a = j.assets.find((x) => x.id === id);
    if (!a) throw new Error(id);
    a.sha256 = createHash('sha256').update(bytes).digest('hex');
    a.contentBBox = contentBBox(img);
  };

  it('5 筆獨立原圖 → 5 張眼皮（1:1，無四宮格），合計 2 + 5 + 4 = 11 張且檢核通過', () => {
    expect(r.issues).toEqual([]);
    expect(r.writtenOutputs).toHaveLength(11);
    for (const id of LID_IDS) {
      const a = m?.assets.find((x) => x.id === id);
      expect(a?.source).toMatchObject({ rawId: id, split: 'none', index: 0 });
    }
  });
  it('眼皮維持 eye_socket 原生座標（不平移）：placement 為 eye_socket_fit、offset (0, 0)、像素與原圖同位', () => {
    for (const [v, src] of Object.entries(LIDS)) {
      const id = `eyelid_expr__${v}__linework`;
      expect(m?.assets.find((x) => x.id === id)?.placement).toEqual({ rule: 'eye_socket_fit', reference: null, offset: { dx: 0, dy: 0 } });
      expect(box(id)).toEqual(contentBBox(processWhiteLine(src)));
    }
  });
  it('5 款眼皮與 eye_socket_L/R 1.0x 同尺度套合：寬度比≈1、水平中心一致、垂直中心落於眼眶內', () => {
    const empty = { x: 0, y: 0, width: 1, height: 1 };
    const sb = EYE_SOCKET_OUTPUT_IDS.map((id) => box(id) ?? empty);
    const s = unionBBox(sb[0] ?? empty, sb[1] ?? empty);
    expect(s).toEqual({ x: 100, y: 355, width: 825, height: 301 });
    for (const id of LID_IDS) {
      const b = box(id) ?? { x: 0, y: 0, width: 0, height: 0 };
      const c = bboxCenter(b);
      expect(b.width / s.width, id).toBeGreaterThan(0.98);
      expect(b.width / s.width, id).toBeLessThan(1.02);
      expect(Math.abs(c.x - bboxCenter(s).x), id).toBeLessThanOrEqual(2);
      expect(c.y, id).toBeGreaterThanOrEqual(s.y);
      expect(c.y, id).toBeLessThanOrEqual(s.y + s.height);
    }
  });
  it('mouth_expr 4 款中心皆對齊 §1 (512, 445)（≤ 1px）', () => {
    for (const id of ALL_OUTPUT_IDS.filter((x) => x.startsWith('mouth_expr__'))) {
      const c = center(id);
      expect(Math.abs(c.x - 512), id).toBeLessThanOrEqual(PLACEMENT_TOLERANCE_PX);
      expect(Math.abs(c.y - 445), id).toBeLessThanOrEqual(PLACEMENT_TOLERANCE_PX);
    }
  });
  it('manifest：每筆含 contentBBox（與實際像素一致）與 targetAnchor；neutral 記錄 2048 JPEG 來源與降採樣', () => {
    for (const a of m?.assets ?? []) {
      expect(a.contentBBox, a.id).toEqual(box(a.id));
      expect(a.targetAnchor, a.id).toEqual(targetAnchorFor(a.id));
    }
    const n = m?.assets.find((a) => a.id === 'eyelid_expr__neutral__linework');
    expect(n?.source).toMatchObject({ rawFormat: 'jpeg', rawWidth: 2048, rawHeight: 2048, resampled: true });
    expect(m?.assets.find((a) => a.id === 'eye_socket_L__big_round__linework')?.source).toMatchObject({ rawFormat: 'png', resampled: false });
    expect(m?.anchors).toEqual(SECTION1_ANCHORS);
  });
  it('verify 通過；竄改 contentBBox／targetAnchor → 偵測', () => {
    expect(verifyAssets(outDir, { allowPartial: true, expectCount: 11 }).errors).toEqual([]);
    const bad = tempDir();
    processAssets({ rawDir, outDir: bad, allowPartial: true });
    const p = join(bad, MANIFEST_FILE);
    const j = JSON.parse(readFileSync(p, 'utf8'));
    j.assets[0].contentBBox.x += 1;
    j.assets[1].targetAnchor.y = 999;
    writeFileSync(p, JSON.stringify(j));
    const v = verifyAssets(bad, { allowPartial: true });
    expect(v.ok).toBe(false);
    expect(v.errors.some((e) => e.includes('contentBBox'))).toBe(true);
    expect(v.errors.some((e) => e.includes('targetAnchor'))).toBe(true);
  });
  it('verify：眼皮水平偏移 30px／嘴型偏移 6px → 偵測（即使 SHA／contentBBox 已同步更新）', () => {
    const bad = tempDir();
    processAssets({ rawDir, outDir: bad, allowPartial: true });
    const p = join(bad, MANIFEST_FILE);
    const j = JSON.parse(readFileSync(p, 'utf8'));
    const load = (id: string) => decodeImage(readFileSync(join(bad, `${id}.png`)));
    rewrite(bad, j, 'eyelid_expr__happy_squint__linework', translateImage(load('eyelid_expr__happy_squint__linework'), 30, 0));
    rewrite(bad, j, 'mouth_expr__smile__linework', translateImage(load('mouth_expr__smile__linework'), 0, 6));
    writeFileSync(p, JSON.stringify(j));
    const v = verifyAssets(bad, { allowPartial: true });
    expect(v.errors.filter((e) => e.includes('水平中心差'))).toHaveLength(1);
    expect(v.errors.filter((e) => e.includes('方案一定位偏差'))).toHaveLength(1);
  });
  it('非 1.0x 尺度眼皮（舊 4-pack 約 0.41x 縮小格）→ process 與 verify 皆判定不合格', () => {
    const d = tempDir();
    const out = tempDir();
    writeFileSync(join(d, 'eye_socket__big_round__linework.png'), encodePng(socket));
    writeFileSync(join(d, 'eyelid_expr__happy_squint__linework.png'), encodePng(lid(500, 12, 60, [403, 621])));
    const rr = processAssets({ rawDir: d, outDir: out, allowPartial: true });
    expect(rr.ok).toBe(false);
    expect(rr.issues.some((e) => e.includes('1.0x 同尺度'))).toBe(true);
    expect(verifyAssets(out, { allowPartial: true }).errors.some((e) => e.includes('1.0x 同尺度'))).toBe(true);
  });
  it('缺 eye_socket 時無法驗證眼皮套合 → 列為問題（不寫入假定位）', () => {
    const d = tempDir();
    writeFileSync(join(d, 'eyelid_expr__happy_squint__linework.png'), encodePng(LIDS.happy_squint ?? fill(N, N, [255, 255, 255])));
    const rr = processAssets({ rawDir: d, outDir: tempDir(), allowPartial: true });
    expect(rr.ok).toBe(false);
    expect(rr.issues.some((e) => e.includes('無法驗證眼皮套合'))).toBe(true);
  });
  it('--only eyelid_expr：5 張獨立重跑，位元組與首次完全相同（不依賴 eye_socket）', () => {
    const before = LID_IDS.map((id) => readFileSync(join(outDir, `${id}.png`)));
    const r1 = processAssets({ rawDir, outDir, only: ['eyelid_expr'] });
    expect(r1.processedRaw).toEqual(LID_IDS);
    LID_IDS.forEach((id, i) => expect(readFileSync(join(outDir, `${id}.png`)).equals(before[i] ?? Buffer.alloc(0))).toBe(true));
    expect(verifyAssets(outDir, { allowPartial: true, expectCount: 11 }).ok).toBe(true);
  });
  it('4 色檢核圖含 5 款 eyelid×eye_socket 格與 4 款 mouth 疊色格；粉紅舌頭於疊色後仍保留色相', () => {
    for (const preset of PREVIEW_PRESETS) {
      const names = composePresetCells(outDir, preset).cells.map((c) => c.name);
      expect(names.filter((n) => n.startsWith('eyelid_') && n.endsWith('@eye_socket'))).toHaveLength(5);
      expect(names.filter((n) => n.startsWith('mouth_') && n.endsWith('@head_fur'))).toHaveLength(4);
    }
    const blep = composePresetCells(outDir, PREVIEW_PRESETS[0] ?? { key: '', label: '', primaryHex: '#FFFFFF', secondaryHex: null, pattern: 'solid' })
      .cells.find((c) => c.name === 'mouth_blep_tongue@head_fur');
    const tongueBox = box('mouth_expr__blep_tongue__linework');
    expect(blep && tongueBox).toBeTruthy();
    // 舌頭中心（內容框下半部中央）應為粉紅：r > g、r > b
    const [r0, g0, b0, a0] = px(blep?.image ?? createImage(1, 1), 512, (tongueBox?.y ?? 0) + (tongueBox?.height ?? 0) - 12);
    expect(a0).toBeGreaterThan(0);
    expect(r0).toBeGreaterThan(g0);
    expect(r0).toBeGreaterThan(b0);
  });
  it('非正方形原圖 → 拋錯並指明原圖 ID', () => {
    const d = tempDir();
    writeFileSync(join(d, 'whiskers__standard__linework.png'), encodePng(fill(2048, 1024, [255, 255, 255])));
    expect(() => processAssets({ rawDir: d, outDir: tempDir(), allowPartial: true })).toThrow(/whiskers__standard__linework: .*非正方形/);
  });
});

/** 測試用：2× 最近鄰放大（產生 2048 原圖夾具）。 */
function resampleUp2x(img: Img): Img {
  const out = createImage(img.width * 2, img.height * 2);
  for (let y = 0; y < out.height; y++) {
    for (let x = 0; x < out.width; x++) {
      const s = ((y >> 1) * img.width + (x >> 1)) * 4;
      out.data.set(img.data.subarray(s, s + 4), (y * out.width + x) * 4);
    }
  }
  return out;
}

describe('--exclude 排除未核可原圖', () => {
  const rawDir = tempDir();
  const ear = fill(1024, 1024, [255, 255, 255]);
  disc(ear, 300, 500, 100, () => [150, 150, 150]);
  disc(ear, 724, 500, 100, () => [150, 150, 150]);
  writeFileSync(join(rawDir, 'ear_pair__small_round__fur_base.png'), encodePng(ear));
  const lineEar = fill(1024, 1024, [255, 255, 255]);
  ring(lineEar, 300, 500, 100, 5, [0x3a, 0x28, 0x1e]);
  writeFileSync(join(rawDir, 'ear_pair__small_round__linework.png'), encodePng(lineEar));

  it('階段性模式排除指定原圖，不寫入對應輸出', () => {
    const out = tempDir();
    const r = processAssets({ rawDir, outDir: out, allowPartial: true, exclude: ['ear_pair__small_round__linework'] });
    expect(r.excludedRaw).toEqual(['ear_pair__small_round__linework']);
    expect(r.writtenOutputs).toEqual(['ear_L__small_round__fur_base', 'ear_R__small_round__fur_base']);
    expect(existsSync(join(out, 'ear_L__small_round__linework.png'))).toBe(false);
  });
  it('嚴格完整模式不得 --exclude；未知 ID → 拋錯', () => {
    expect(() => processAssets({ rawDir, outDir: tempDir(), exclude: ['ear_L'] })).toThrow(/--exclude 僅能/);
    expect(() => processAssets({ rawDir, outDir: tempDir(), allowPartial: true, exclude: ['unicorn'] })).toThrow(/找不到/);
  });
});

// ---------------------------------------------------------------------------
describe('CLI 參數', () => {
  it('解析 --allow-partial／--only／--exclude（可逗號分隔、可重複）／--expect-count，忽略 pnpm 的 --', () => {
    const a = parseArgs(['process', '--', '--allow-partial', '--only', 'ear_L,tail', '--only', 'head', '--raw-dir', 'r', '--exclude', 'a,b']);
    expect(a).toMatchObject({ command: 'process', allowPartial: true, only: ['ear_L', 'tail', 'head'], exclude: ['a', 'b'], rawDir: 'r' });
    expect(parseArgs(['verify', '--expect-count', '31']).expectCount).toBe(31);
    expect(() => parseArgs(['verify', '--bogus'])).toThrow();
  });
  it('preview 未指定 --out-dir → 退出碼 2（檢核圖不得寫入 Repo）；未知指令 → 2', () => {
    const silent = { log: () => {}, error: () => {} };
    expect(main(['preview'], silent)).toBe(2);
    expect(main(['bogus'], silent)).toBe(2);
  });
  it('preview 產出 4 張非空 RGBA PNG', () => {
    const assets = tempDir();
    const fur = fill(1024, 1024, [0, 0, 0], 0);
    disc(fur, 512, 512, 200, () => [230, 230, 230]);
    writeFileSync(join(assets, 'head__flat_face__fur_base.png'), encodePng(fur));
    const out = tempDir();
    expect(main(['preview', '--assets-dir', assets, '--out-dir', out], { log: () => {}, error: () => {} })).toBe(0);
    const files = readdirSync(out).filter((f) => f.endsWith('.png'));
    expect(files).toHaveLength(4);
    for (const f of files) {
      const bytes = readFileSync(join(out, f));
      expect(readPngHeader(bytes)?.colorType).toBe(6);
      expect(computeStats(decodeImage(bytes)).nonTransparentPixels).toBeGreaterThan(0);
    }
  });
});

// ---------------------------------------------------------------------------
describe('Repo 入庫資產清冊驗證（assets/cats/exotic_flat_face）', () => {
  const manifest = existsSync(REPO_ASSETS_DIR) ? readManifest(REPO_ASSETS_DIR) : null;
  it('manifest.json 存在', () => {
    expect(manifest).not.toBeNull();
  });
  it('依 manifest 完整度執行驗證（階段 1C：既有 20 組 → 27 張；階段 2：嚴格 50 張）', () => {
    if (!manifest) return;
    const existing = RAW_SPECS.filter((s) => s.group === 'existing').flatMap((s) => s.outputs);
    for (const id of existing) expect(manifest.assets.map((a) => a.id)).toContain(id);
    const r = verifyAssets(REPO_ASSETS_DIR, { allowPartial: !manifest.complete });
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
    if (manifest.complete) expect(r.checkedAssets).toBe(50);
    else expect(r.checkedAssets).toBeGreaterThanOrEqual(27);
    expect(manifest.alignment.find((a) => a.part === 'head')?.status).toBe('pass');
    if (manifest.complete) {
      expect(manifest.alignment).toHaveLength(11);
      for (const a of manifest.alignment) {
        const pair = ALIGNMENT_PAIRS.find((p) => p.part === a.part);
        expect(a.status, a.part).toBe('pass');
        expect(a.openSides, a.part).toEqual([...(pair?.openSides ?? [])]);
        expect(a.method, a.part).toBe(a.openSides.length > 0 ? 'open_joint' : 'closed_silhouette');
        if (a.method === 'open_joint') {
          expect(a.closedSideError ?? 1, a.part).toBeLessThan(ALIGN_MAX_ERROR);
          expect(a.containment ?? 0, a.part).toBeGreaterThanOrEqual(ALIGN_OPEN_CONTAINMENT_MIN);
        } else {
          expect(a.error ?? 1, a.part).toBeLessThan(ALIGN_MAX_ERROR);
        }
      }
    }
  });
  it('每筆條目含 contentBBox 與 targetAnchor；mouth_expr 已依方案一定位；eyelid 僅來自獨立單件原圖', () => {
    if (!manifest) return;
    for (const a of manifest.assets) {
      expect(a.contentBBox, a.id).not.toBeNull();
      expect(a.targetAnchor, a.id).toEqual(targetAnchorFor(a.id));
    }
    const mouths = manifest.assets.filter((a) => a.id.startsWith('mouth_expr__'));
    expect(mouths).toHaveLength(4);
    for (const a of mouths) expect(a.placement).toMatchObject({ rule: 'anchor', reference: { x: 512, y: 445 } });
    for (const a of manifest.assets.filter((x) => x.id.startsWith('eyelid_expr__'))) {
      expect(a.source.rawId).toBe(a.id);
      expect(a.placement.rule).toBe('eye_socket_fit');
    }
    if (!manifest.complete) {
      for (const v of ['neutral', 'happy_squint', 'sleep_closed', 'angry_brow', 'sad_droopy']) {
        const id = `eyelid_expr__${v}__linework`;
        expect(manifest.assets.some((a) => a.id === id) || manifest.missingOutputs.includes(id), id).toBe(true);
      }
    }
  });
  it('B-02：head／whiskers 線稿 contentBBox 不再被畫布邊角雜訊撐至 x=0／y=1', () => {
    if (!manifest) return;
    for (const id of ['head__flat_face__linework', 'whiskers__standard__linework']) {
      const b = manifest.assets.find((a) => a.id === id)?.contentBBox;
      expect(b, id).toBeTruthy();
      expect(b?.x ?? 0, id).toBeGreaterThan(16);
      expect(b?.y ?? 0, id).toBeGreaterThan(16);
      expect((b?.x ?? 0) + (b?.width ?? 0), id).toBeLessThan(1024 - 16);
    }
  });
  it('目錄內僅有 manifest.json 與清冊內 PNG', () => {
    if (!manifest) return;
    for (const f of readdirSync(REPO_ASSETS_DIR)) {
      if (f === 'manifest.json') continue;
      expect(f.endsWith('.png')).toBe(true);
      expect(ALL_OUTPUT_IDS).toContain(f.replace(/\.png$/, ''));
    }
  });
});
