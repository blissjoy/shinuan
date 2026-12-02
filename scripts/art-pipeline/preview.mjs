// SHINUAN-B1-01｜4 色靜態換色檢核圖生成器（僅供人工肉眼驗收，輸出至 --out-dir，不寫入 Repo）。
// 含 PO 決議第 8 條檢核格：ear_L/R 粉紅耳窩、mouth_expr 粉紅舌頭（疊於著色頭毛）、eyelid_expr × eye_socket 定位。
//
// 依 PHASE-B-RIVE-COMPOSITOR-CONTRACT §2.2 步驟 1～4：
//   shade = clamp(L_fur / 0.88, 0, 1)；C_out = primaryRGB * shade；
//   colorpoint：C_out = lerp(C_out, secondaryRGB * shade, a_mask * 0.85)（僅 a_fur > 0 生效）；
//   linework 以 Porter-Duff SrcOver 覆蓋（永不染色）。
// 本檔僅為美術驗收工具，非 SHINUAN-B1-02 執行期預合成器；只實作 4 色檢核所需之 solid／colorpoint 兩種花色。

import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createImage } from './algorithms.mjs';
import { decodeImage, writePngFile } from './image-io.mjs';

/** §2.2 標準高光基準常數。 */
export const L_REF = 0.88;
/** §2.2 colorpoint 遮罩混合強度。 */
export const COLORPOINT_STRENGTH = 0.85;
/** §1.1 noseColor 向下相容預設值。 */
export const DEFAULT_NOSE_HEX = '#D98E88';
export const DEFAULT_SEAL_NOSE_HEX = '#4A3728';
/** §2.2 B 琥珀虹膜（檢核用固定色）。 */
export const PREVIEW_IRIS_HEX = '#D89438';

/**
 * @typedef {{ key: string, label: string, primaryHex: string, secondaryHex: string | null, pattern: 'solid' | 'colorpoint' }} PreviewPreset
 */

/** @type {ReadonlyArray<PreviewPreset>} */
export const PREVIEW_PRESETS = Object.freeze([
  { key: '01_cream', label: '奶油', primaryHex: '#F7E2BC', secondaryHex: null, pattern: 'solid' },
  { key: '02_seal_colorpoint', label: '海豹重點', primaryHex: '#F7E2BC', secondaryHex: '#5C3D2E', pattern: 'colorpoint' },
  { key: '03_blue_gray', label: '藍灰', primaryHex: '#9EABB8', secondaryHex: null, pattern: 'solid' },
  { key: '04_pure_white', label: '純白', primaryHex: '#FAF6F0', secondaryHex: null, pattern: 'solid' },
]);

/**
 * @param {string} hex
 * @returns {[number, number, number]} 0..1
 */
export function hexToRgb01(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`無效 HEX：${hex}`);
  const v = parseInt(m[1], 16);
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255];
}

/** @param {number} v */
const to8 = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));

/**
 * §2.2 步驟 1～3：灰階底圖著色（含可選遮罩混合）。輸出 Alpha = a_fur。
 * @param {import('./algorithms.mjs').RgbaImage} fur
 * @param {string} primaryHex
 * @param {{ mask: import('./algorithms.mjs').RgbaImage, hex: string, strength: number } | null} [overlay]
 * @returns {import('./algorithms.mjs').RgbaImage}
 */
export function tintGrayscale(fur, primaryHex, overlay = null) {
  const out = createImage(fur.width, fur.height);
  const p = hexToRgb01(primaryHex);
  const s = overlay ? hexToRgb01(overlay.hex) : null;
  const f = fur.data, o = out.data;
  for (let i = 0; i < f.length; i += 4) {
    const aFur = f[i + 3];
    if (aFur === 0) continue;
    const shade = Math.min(1, Math.max(0, f[i] / 255 / L_REF));
    let r = p[0] * shade, g = p[1] * shade, b = p[2] * shade;
    if (overlay && s) {
      const t = (overlay.mask.data[i + 3] / 255) * overlay.strength;
      r = r * (1 - t) + s[0] * shade * t;
      g = g * (1 - t) + s[1] * shade * t;
      b = b * (1 - t) + s[2] * shade * t;
    }
    o[i] = to8(r);
    o[i + 1] = to8(g);
    o[i + 2] = to8(b);
    o[i + 3] = aFur;
  }
  return out;
}

/**
 * §2.2 步驟 4：Porter-Duff SrcOver（非預乘輸入／輸出），dst 原地更新。
 * @param {import('./algorithms.mjs').RgbaImage} dst
 * @param {import('./algorithms.mjs').RgbaImage} src
 */
export function srcOver(dst, src) {
  const d = dst.data, s = src.data;
  for (let i = 0; i < d.length; i += 4) {
    const aS = s[i + 3] / 255;
    if (aS === 0) continue;
    const aD = d[i + 3] / 255;
    const aF = aS + aD * (1 - aS);
    for (let c = 0; c < 3; c++) {
      d[i + c] = to8((s[i + c] / 255 * aS + d[i + c] / 255 * aD * (1 - aS)) / aF);
    }
    d[i + 3] = to8(aF);
  }
  return dst;
}

/**
 * 2× 盒狀縮小（預乘平均），僅供檢核圖排版。
 * @param {import('./algorithms.mjs').RgbaImage} img
 */
function downscale2x(img) {
  const w = img.width >> 1, h = img.height >> 1;
  const out = createImage(w, h);
  const s = img.data, o = out.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const i = ((2 * y + dy) * img.width + 2 * x + dx) * 4;
        const al = s[i + 3];
        r += s[i] * al; g += s[i + 1] * al; b += s[i + 2] * al; a += al;
      }
      const j = (y * w + x) * 4;
      if (a > 0) {
        o[j] = Math.round(r / a); o[j + 1] = Math.round(g / a); o[j + 2] = Math.round(b / a);
      }
      o[j + 3] = Math.round(a / 4);
    }
  }
  return out;
}

/**
 * @param {string} assetsDir
 * @param {PreviewPreset} preset
 * @returns {{ cells: { name: string, image: import('./algorithms.mjs').RgbaImage }[] }}
 */
export function composePresetCells(assetsDir, preset) {
  /** @type {Map<string, import('./algorithms.mjs').RgbaImage>} */
  const cache = new Map();
  const load = (/** @type {string} */ id) => {
    if (cache.has(id)) return cache.get(id) ?? null;
    const p = join(assetsDir, `${id}.png`);
    const img = existsSync(p) ? decodeImage(readFileSync(p)) : null;
    if (img) cache.set(id, img);
    return img;
  };
  /** @type {{ name: string, image: import('./algorithms.mjs').RgbaImage }[]} */
  const cells = [];
  /** 依花色著色之灰階毛底（colorpoint 時疊遮罩），不存在回傳 null。 */
  const tinted = (/** @type {string} */ fur, /** @type {string | null} */ mask) => {
    const base = load(fur);
    if (!base) return null;
    const m = preset.pattern === 'colorpoint' && mask ? load(mask) : null;
    return tintGrayscale(
      base,
      preset.primaryHex,
      m ? { mask: m, hex: preset.secondaryHex ?? preset.primaryHex, strength: COLORPOINT_STRENGTH } : null,
    );
  };
  /** 多組 [毛底, 線稿] 疊於同一畫布（左右件原位合併為一格）。 */
  const furCell = (/** @type {string} */ name, /** @type {[string, string, string | null][]} */ layers) => {
    let img = null;
    for (const [fur, , mask] of layers) {
      const t = tinted(fur, mask);
      if (t) img = img ? srcOver(img, t) : t;
    }
    if (!img) return;
    for (const [, line] of layers) {
      const l = load(line);
      if (l) srcOver(img, l);
    }
    cells.push({ name, image: img });
  };
  const HEAD_MASK = 'head__flat_face__mask_colorpoint';
  furCell('head', [['head__flat_face__fur_base', 'head__flat_face__linework', HEAD_MASK]]);
  // ear_L/R 粉紅耳窩（#E8A6A0）Color-to-Alpha 顯色檢核：耳毛底著色後疊線稿。
  furCell('ear_L+R', [
    ['ear_L__small_round__fur_base', 'ear_L__small_round__linework', null],
    ['ear_R__small_round__fur_base', 'ear_R__small_round__linework', null],
  ]);
  furCell('body_torso', [['body_torso__chubby__fur_base', 'body_torso__chubby__linework', null]]);
  furCell('chest_ruff', [['chest_ruff__fluffy__fur_base', 'chest_ruff__fluffy__linework', null]]);
  furCell('arm_L+R', [
    ['arm_L__standard__fur_base', 'arm_L__standard__linework', null],
    ['arm_R__standard__fur_base', 'arm_R__standard__linework', null],
  ]);
  furCell('leg_L+R', [
    ['leg_L__standard__fur_base', 'leg_L__standard__linework', null],
    ['leg_R__standard__fur_base', 'leg_R__standard__linework', null],
  ]);
  furCell('tail', [['tail__short_bobtail__fur_base', 'tail__short_bobtail__linework', null]]);

  const noseHex = preset.pattern === 'colorpoint' ? DEFAULT_SEAL_NOSE_HEX : DEFAULT_NOSE_HEX;
  const nose = load('nose__standard__base');
  if (nose) {
    const img = tintGrayscale(nose, noseHex);
    const l = load('nose__standard__linework');
    if (l) srcOver(img, l);
    cells.push({ name: 'nose', image: img });
  }
  const paw = load('paw_pad__standard__base');
  if (paw) cells.push({ name: 'paw_pad', image: tintGrayscale(paw, noseHex) });
  const iris = load('eye_iris__standard__base');
  if (iris) {
    const img = tintGrayscale(iris, PREVIEW_IRIS_HEX);
    const hl = load('eye_iris__standard__pupil_highlight');
    if (hl) srcOver(img, hl);
    cells.push({ name: 'eye_iris', image: img });
  }
  const whiskers = load('whiskers__standard__linework');
  if (whiskers) {
    const bg = tinted('head__flat_face__fur_base', HEAD_MASK) ?? createImage(1024, 1024);
    cells.push({ name: 'whiskers@head_fur', image: srcOver(bg, whiskers) });
  }

  // 方案一定位檢核：著色頭毛 ＋ eye_socket_L/R ＋ 各款 eyelid_expr（同一畫布座標，切換無跳動）。
  const sockets = ['eye_socket_L__big_round__linework', 'eye_socket_R__big_round__linework'].map(load);
  for (const v of EYELID_PREVIEW_VARIANTS) {
    const lid = load(`eyelid_expr__${v}__linework`);
    if (!lid) continue;
    const img = tinted('head__flat_face__fur_base', HEAD_MASK) ?? createImage(1024, 1024);
    for (const s of sockets) if (s) srcOver(img, s);
    cells.push({ name: `eyelid_${v}@eye_socket`, image: srcOver(img, lid) });
  }
  // mouth_expr 粉紅舌頭（#E67B7B）／內口（#8C4A47）Color-to-Alpha 顯色檢核：疊於著色頭毛上。
  for (const v of MOUTH_PREVIEW_VARIANTS) {
    const mouth = load(`mouth_expr__${v}__linework`);
    if (!mouth) continue;
    const img = tinted('head__flat_face__fur_base', HEAD_MASK) ?? createImage(1024, 1024);
    cells.push({ name: `mouth_${v}@head_fur`, image: srcOver(img, mouth) });
  }
  return { cells };
}

/** 檢核格 eyelid_expr 款式（neutral 由 #87 補圖，存在才出格）。 */
export const EYELID_PREVIEW_VARIANTS = Object.freeze(['neutral', 'happy_squint', 'sleep_closed', 'angry_brow', 'sad_droopy']);
/** 檢核格 mouth_expr 款式。 */
export const MOUTH_PREVIEW_VARIANTS = Object.freeze(['smile', 'blep_tongue', 'eat_open', 'grumpy_frown']);
/** 檢核圖每列格數與每格邊長（px）。 */
export const PREVIEW_COLUMNS = 5;
export const PREVIEW_CELL = 512;

/**
 * 產出 4 張 RGBA 檢核圖（每列 5 格、每格 512×512，寬 2560，高依格數而定；完整 50 張時 20 格 = 2560×2048）。
 * @param {{ assetsDir: string, outDir: string, log?: (m: string) => void }} opts
 * @returns {{ files: string[], cellsPerSheet: number }}
 */
export function generatePreviews(opts) {
  const log = opts.log ?? (() => {});
  mkdirSync(opts.outDir, { recursive: true });
  /** @type {string[]} */
  const files = [];
  let cellsPerSheet = 0;
  for (const preset of PREVIEW_PRESETS) {
    const { cells } = composePresetCells(opts.assetsDir, preset);
    if (cells.length === 0) throw new Error(`${opts.assetsDir} 無可用資產，無法產生檢核圖`);
    cellsPerSheet = cells.length;
    const C = PREVIEW_CELL;
    const sheetW = PREVIEW_COLUMNS * C;
    const sheet = createImage(sheetW, Math.ceil(cells.length / PREVIEW_COLUMNS) * C);
    cells.forEach((cell, idx) => {
      const small = downscale2x(cell.image);
      const ox = (idx % PREVIEW_COLUMNS) * C, oy = Math.floor(idx / PREVIEW_COLUMNS) * C;
      for (let y = 0; y < C; y++) {
        sheet.data.set(small.data.subarray(y * C * 4, (y + 1) * C * 4), ((oy + y) * sheetW + ox) * 4);
      }
    });
    const file = join(opts.outDir, `preview_${preset.key}.png`);
    writePngFile(file, sheet);
    files.push(file);
    log(`✔ ${preset.label} ${preset.primaryHex}${preset.secondaryHex ? ' + ' + preset.secondaryHex : ''} → ${file}（${cells.map((c) => c.name).join(', ')}）`);
  }
  return { files, cellsPerSheet };
}
