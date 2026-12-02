// SHINUAN-B1-01｜美術後製管線單元測試與資產清冊驗證。
// 測試影像皆於暫存目錄以程式合成之「測試夾具」，僅用於驗證演算法，不作為任何入庫美術資產。

import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import jpeg from 'jpeg-js';
import { afterAll, describe, expect, it } from 'vitest';
import {
  ALIGN_MAX_ERROR,
  FUR_L_MAX,
  FUR_L_MIN,
  computeStats,
  createImage,
  isResidualGreen,
  measureAlignment,
  processBlackMask,
  processGreenKey,
  processWhiteFur,
  processWhiteLine,
  splitMidline,
  splitQuad,
} from '../../scripts/art-pipeline/algorithms.mjs';
import {
  ALIGNMENT_PAIRS,
  ALL_OUTPUT_IDS,
  RAW_SPECS,
  isGrayscaleLayer,
  isValidOutputName,
  resolveOnly,
} from '../../scripts/art-pipeline/catalog.mjs';
import { main, parseArgs } from '../../scripts/art-pipeline/cli.mjs';
import { decodeImage, encodePng, findRawFile, readPngHeader } from '../../scripts/art-pipeline/image-io.mjs';
import { processAssets, qualityIssues, readManifest, verifyAssets } from '../../scripts/art-pipeline/pipeline.mjs';
import { L_REF, srcOver, tintGrayscale } from '../../scripts/art-pipeline/preview.mjs';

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
describe('art-pipeline catalog（37 組原圖 → 50 張）', () => {
  it('原圖 37 組、輸出 50 張，分組 21/8/8 → 31/11/8', () => {
    expect(RAW_SPECS).toHaveLength(37);
    expect(ALL_OUTPUT_IDS).toHaveLength(50);
    expect(new Set(ALL_OUTPUT_IDS).size).toBe(50);
    const count = (g: string) => RAW_SPECS.filter((s) => s.group === g);
    expect(count('existing')).toHaveLength(21);
    expect(count('required_a')).toHaveLength(8);
    expect(count('optional')).toHaveLength(8);
    expect(count('existing').flatMap((s) => s.outputs)).toHaveLength(31);
    expect(count('required_a').flatMap((s) => s.outputs)).toHaveLength(11);
    expect(count('optional').flatMap((s) => s.outputs)).toHaveLength(8);
  });

  it('全部輸出檔名符合 <part_id>__<variant_id>__<layer>（ANCHOR_01 例外）', () => {
    for (const id of ALL_OUTPUT_IDS) expect(isValidOutputName(id), id).toBe(true);
    expect(isValidOutputName('Head__flat_face__fur_base')).toBe(false);
    expect(isValidOutputName('head_flat_face_fur_base')).toBe(false);
  });

  it('eye_socket 中線切分為 eye_socket_L/R，4-pack 依左上→右上→左下→右下對應表情', () => {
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
    expect(RAW_SPECS.find((s) => s.rawId === 'eyelid_expr__4pack__linework')?.outputs).toEqual([
      'eyelid_expr__happy_squint__linework',
      'eyelid_expr__sleep_closed__linework',
      'eyelid_expr__angry_brow__linework',
      'eyelid_expr__sad_droopy__linework',
    ]);
  });

  it('11 組輪廓對齊配對皆引用清冊內輸出', () => {
    expect(ALIGNMENT_PAIRS).toHaveLength(11);
    for (const p of ALIGNMENT_PAIRS) {
      expect(ALL_OUTPUT_IDS).toContain(p.baseId);
      expect(ALL_OUTPUT_IDS).toContain(p.lineId);
    }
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
    expect(r.missingRaw).toHaveLength(34);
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
});

// ---------------------------------------------------------------------------
describe('CLI 參數', () => {
  it('解析 --allow-partial／--only（可逗號分隔、可重複）／--expect-count，忽略 pnpm 的 --', () => {
    const a = parseArgs(['process', '--', '--allow-partial', '--only', 'ear_L,tail', '--only', 'head', '--raw-dir', 'r']);
    expect(a).toMatchObject({ command: 'process', allowPartial: true, only: ['ear_L', 'tail', 'head'], rawDir: 'r' });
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
  it('依 manifest 完整度執行驗證（階段 1：既有 21 組 → 31 張；階段 2：嚴格 50 張）', () => {
    if (!manifest) return;
    const existing = RAW_SPECS.filter((s) => s.group === 'existing').flatMap((s) => s.outputs);
    for (const id of existing) expect(manifest.assets.map((a) => a.id)).toContain(id);
    const r = verifyAssets(REPO_ASSETS_DIR, { allowPartial: !manifest.complete });
    expect(r.errors).toEqual([]);
    expect(r.ok).toBe(true);
    if (manifest.complete) expect(r.checkedAssets).toBe(50);
    else expect(r.checkedAssets).toBeGreaterThanOrEqual(31);
    expect(manifest.alignment.find((a) => a.part === 'head')?.status).toBe('pass');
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
