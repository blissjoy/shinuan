#!/usr/bin/env node
// SHINUAN-ART-SIDEWALK-01（#313，Part of #292）階段 1 合成預覽腳本（PO D8 Q2、D10）。
// 零新依賴：只用 Node 內建模組與既有 `scripts/art-pipeline/image-io.mjs`（pngjs）。
// 產出（寫到 --out 目錄，預設不寫 Repo）：
//   side-stand-assembly.png       側面站立裝配靜態預覽（短毛，不含 optionalParts）
//   side-stand-assembly-long.png  側面站立裝配（長毛，顯示 optionalParts.side_chest_ruff）
//   turn-5-frames.png             轉身 5 格連續對齊圖（正面 → turn_15 → turn_34 → turn_profile → 側面站立，含腳底基準線；D11）
//   slowmo-contact-sheet.png      0.35× 序列逐格 contact sheet（左上起算，格內數字＝序列編號）
//   slowmo-0.35x.gif              0.35× 慢動作 GIF（含 turn_15 橋接幀、側面站立＋走路循環）
//   metrics.json                  AC-1／AC-2 量測數據
// 側面零件依 `assets/cats/side_walk/manifest.json` 的 `layout`（D10）裝配：以來源中心 (512,512) 為基準等比縮放、
// 順時針旋轉 rotDeg、將來源中心放到舞台 (x,y)，依 zOrder 由小到大合成；`optionalParts` 依毛長條件顯示。
// 注意：側面走路循環「只有一組側面零件」，步態為以 layout 的 pivot（舞台座標）旋轉的程序化近似（非真實逐幀美術），
// 僅用於目視判斷零件拆層是否可驅動；真實走路動畫待 Rive 原型（Q3 VM 契約拍板後）。

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { contentBBox } from '../art-pipeline/algorithms.mjs';
import { decodeImage, encodePng, readPngHeader, sha256 } from '../art-pipeline/image-io.mjs';

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));
export const SLOWMO_FACTOR = 0.35;
export const BASE_FPS = 12;
const BG = [236, 240, 245];

const dirs = (root) => ({
  poses: join(root, 'assets', 'cats', 'poses'),
  side: join(root, 'assets', 'cats', 'side_walk'),
  exotic: join(root, 'assets', 'cats', 'exotic_flat_face'),
});

/** 讀取 PNG 為 RGBA 影像。 */
export function loadImage(path) {
  return decodeImage(readFileSync(path));
}

/** 盒狀濾波縮小整數倍（factor 需整除寬高），以 alpha 加權平均避免邊緣發黑。 */
export function boxDownscale(img, factor) {
  if (factor === 1) return img;
  const w = img.width / factor;
  const h = img.height / factor;
  // factor 本身也須為整數：1024/192 之類的倍數寬高雖為整數，但會以小數索引讀像素，極慢且輸出損壞。
  if (!Number.isInteger(factor) || !Number.isInteger(w) || !Number.isInteger(h)) throw new Error(`影像尺寸 ${img.width}x${img.height} 無法整除 ${factor}`);
  const out = new Uint8Array(w * h * 4);
  const n = factor * factor;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let j = 0; j < factor; j++) {
        for (let i = 0; i < factor; i++) {
          const k = ((y * factor + j) * img.width + (x * factor + i)) * 4;
          const al = img.data[k + 3];
          r += img.data[k] * al; g += img.data[k + 1] * al; b += img.data[k + 2] * al; a += al;
        }
      }
      const o = (y * w + x) * 4;
      if (a > 0) { out[o] = Math.round(r / a); out[o + 1] = Math.round(g / a); out[o + 2] = Math.round(b / a); }
      out[o + 3] = Math.round(a / n);
    }
  }
  return { width: w, height: h, data: out };
}

export function newCanvas(w, h, rgb = BG) {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { data[i * 4] = rgb[0]; data[i * 4 + 1] = rgb[1]; data[i * 4 + 2] = rgb[2]; data[i * 4 + 3] = 255; }
  return { width: w, height: h, data };
}

/** 3x2 仿射矩陣 [a,b,c,d,e,f]：x' = a*x + c*y + e、y' = b*x + d*y + f。 */
export const matMul = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];
export const matInvert = (m) => {
  const det = m[0] * m[3] - m[1] * m[2];
  if (Math.abs(det) < 1e-12) throw new Error('仿射矩陣不可逆');
  const a = m[3] / det, b = -m[1] / det, c = -m[2] / det, d = m[0] / det;
  return [a, b, c, d, -(a * m[4] + c * m[5]), -(b * m[4] + d * m[5])];
};
/** 繞 (px,py) 順時針（螢幕座標 y 向下）旋轉 deg 度。 */
export const rotAbout = (deg, px, py) => {
  const r = (deg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  return [c, s, -s, c, px - (c * px - s * py), py - (s * px + c * py)];
};

/** layout 單一零件的「來源→舞台」矩陣：以來源中心 (512,512) 等比縮放、順時針旋轉，再把來源中心放到 (x,y)。 */
export function layoutMatrix(part) {
  const r = (part.rotDeg * Math.PI) / 180, c = Math.cos(r), s = Math.sin(r);
  const sc = part.scale;
  return [c * sc, s * sc, -s * sc, c * sc, part.x - (c * sc * 512 - s * sc * 512), part.y - (s * sc * 512 + c * sc * 512)];
}

const bboxCache = new WeakMap();
const srcBBox = (img) => {
  if (!bboxCache.has(img)) bboxCache.set(img, contentBBox(img, 1));
  return bboxCache.get(img);
};

/** 以任意仿射矩陣（來源→目標）將 src over 合成到 dst：反向映射＋預乘 alpha 雙線性，範圍限縮在來源內容 bbox 的目標包圍盒。 */
export function compositeAffine(dst, src, m) {
  const bb = srcBBox(src);
  if (!bb) return;
  const inv = matInvert(m);
  const corners = [[bb.x, bb.y], [bb.x + bb.width, bb.y], [bb.x, bb.y + bb.height], [bb.x + bb.width, bb.y + bb.height]]
    .map(([x, y]) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]);
  const x0 = Math.max(0, Math.floor(Math.min(...corners.map((q) => q[0]))) - 1);
  const x1 = Math.min(dst.width - 1, Math.ceil(Math.max(...corners.map((q) => q[0]))) + 1);
  const y0 = Math.max(0, Math.floor(Math.min(...corners.map((q) => q[1]))) - 1);
  const y1 = Math.min(dst.height - 1, Math.ceil(Math.max(...corners.map((q) => q[1]))) + 1);
  const W = src.width, H = src.height, sd = src.data;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const fx = inv[0] * x + inv[2] * y + inv[4];
      const fy = inv[1] * x + inv[3] * y + inv[5];
      if (fx < -1 || fy < -1 || fx > W || fy > H) continue;
      const ix = Math.floor(fx), iy = Math.floor(fy);
      const tx = fx - ix, ty = fy - iy;
      const inX0 = ix >= 0 && ix < W, inX1 = ix + 1 >= 0 && ix + 1 < W;
      const inY0 = iy >= 0 && iy < H, inY1 = iy + 1 >= 0 && iy + 1 < H;
      const k00 = inX0 && inY0 ? (iy * W + ix) * 4 : -1;
      const k10 = inX1 && inY0 ? (iy * W + ix + 1) * 4 : -1;
      const k01 = inX0 && inY1 ? ((iy + 1) * W + ix) * 4 : -1;
      const k11 = inX1 && inY1 ? ((iy + 1) * W + ix + 1) * 4 : -1;
      const a00 = k00 < 0 ? 0 : sd[k00 + 3] * (1 - tx) * (1 - ty);
      const a10 = k10 < 0 ? 0 : sd[k10 + 3] * tx * (1 - ty);
      const a01 = k01 < 0 ? 0 : sd[k01 + 3] * (1 - tx) * ty;
      const a11 = k11 < 0 ? 0 : sd[k11 + 3] * tx * ty;
      const aSum = a00 + a10 + a01 + a11;
      if (aSum <= 0) continue;
      const sa = aSum / 255;
      const ch = (c) => (
        (k00 < 0 ? 0 : sd[k00 + c] * a00) + (k10 < 0 ? 0 : sd[k10 + c] * a10)
        + (k01 < 0 ? 0 : sd[k01 + c] * a01) + (k11 < 0 ? 0 : sd[k11 + c] * a11)
      ) / aSum;
      const o = (y * dst.width + x) * 4;
      const da = dst.data[o + 3] / 255;
      const oa = sa + da * (1 - sa);
      dst.data[o] = Math.round((ch(0) * sa + dst.data[o] * da * (1 - sa)) / oa);
      dst.data[o + 1] = Math.round((ch(1) * sa + dst.data[o + 1] * da * (1 - sa)) / oa);
      dst.data[o + 2] = Math.round((ch(2) * sa + dst.data[o + 2] * da * (1 - sa)) / oa);
      dst.data[o + 3] = Math.round(oa * 255);
    }
  }
}

/** 讀取 side_walk manifest 的 layout 對位表。 */
export function loadLayout(root = REPO_ROOT) {
  const m = JSON.parse(readFileSync(join(dirs(root).side, 'manifest.json'), 'utf8'));
  if (!m.layout || !Array.isArray(m.layout.parts)) throw new Error('side_walk/manifest.json 缺少 layout.parts');
  return m.layout;
}

const sideFile = (slot, layer) => `${slot}__normal__${layer}.png`;

/** 載入圖層：側面零件保持 1024 全解析（依 layout 於 1024 舞台裝配後再縮到輸出）；整貓中間幀與正面參考縮到輸出尺寸。 */
export function loadStage1Layers(root = REPO_ROOT, size = 512) {
  const d = dirs(root);
  const factor = 1024 / size;
  const L = (dir, name) => boxDownscale(loadImage(join(dir, name)), factor);
  const layout = loadLayout(root);
  const sideImg = {};
  const need = (slot, layer) => {
    const f = sideFile(slot, layer);
    if (!sideImg[f]) sideImg[f] = loadImage(join(d.side, f));
  };
  for (const part of [...layout.parts, ...Object.values(layout.optionalParts ?? {})]) for (const layer of part.layers) need(part.slot, layer);
  for (const alt of Object.values(layout.alternateExpressions ?? {})) need(alt.slot, 'linework');
  const poses = {};
  for (const p of ['pose_turn_15', 'pose_turn_34', 'pose_turn_profile', 'pose_side_crouch']) {
    poses[p] = [L(d.poses, `body_torso__${p}__fur_base.png`), L(d.poses, `body_torso__${p}__linework.png`)];
  }
  // 正面參考：ANCHOR_01 灰階整貓（唯讀），僅供對齊腳底基準線
  const front = { anchor: [L(d.exotic, 'ANCHOR_01_master_grayscale_cat.png')] };
  return { size, factor, layout, sideImg, poses, front };
}

/** 將整張影像（不旋轉）疊到 canvas。 */
function stack(canvas, imgs) {
  for (const im of imgs) compositeAffine(canvas, im, [1, 0, 0, 1, 0, 0]);
}

/** 正面貓（參考）。 */
export function renderFront(layers) {
  const c = newCanvas(layers.size, layers.size);
  stack(c, layers.front.anchor);
  return c;
}

/** 整貓中間幀（turn_15、turn_34、turn_profile、side_crouch）。 */
export function renderPose(layers, poseId) {
  const c = newCanvas(layers.size, layers.size);
  stack(c, layers.poses[poseId]);
  return c;
}

/**
 * 依 layout 於 1024 舞台繪製側面貓（canvas 須為 1024x1024，可透明底或有底色）。
 * pose：{ legNear, legFar, armNear, armFar, tail（度，繞 layout.pivot 順時針）, bob（舞台像素，向下為正）,
 *         eyeClosed, mouthOpen, longCoat（顯示 optionalParts.side_chest_ruff）, face（預設 true） }。
 * 被擺動的零件 id：side_tail／side_leg_near／side_leg_far／side_arm_near／side_arm_far；其餘零件僅隨 bob 位移。
 */
export function paintSide(canvas, layers, pose = {}) {
  const { legNear = 0, legFar = 0, armNear = 0, armFar = 0, tail = 0, bob = 0, eyeClosed = false, mouthOpen = false, longCoat = false, face = true } = pose;
  const { layout } = layers;
  const swing = { side_tail: tail, side_leg_near: legNear, side_leg_far: legFar, side_arm_near: armNear, side_arm_far: armFar };
  const alt = layout.alternateExpressions ?? {};
  const items = [];
  for (const p of layout.parts) {
    if (!face && /^side_(eye|mouth)/.test(p.slot)) continue;
    let cur = p;
    if (p.slot === 'side_eye_open' && eyeClosed) {
      const a = alt[p.id.replace('side_eye_open_', 'side_eye_closed_')];
      if (a) cur = { ...p, ...a, slot: a.slot, layers: ['linework'] };
    }
    if (p.slot === 'side_mouth_closed' && mouthOpen && alt.side_mouth_open) cur = { ...p, ...alt.side_mouth_open, slot: alt.side_mouth_open.slot, layers: ['linework'] };
    items.push({ ...cur, id: p.id });
  }
  if (longCoat && layout.optionalParts?.side_chest_ruff) items.push({ id: 'side_chest_ruff', ...layout.optionalParts.side_chest_ruff });
  items.sort((a, b) => a.zOrder - b.zOrder);
  for (const it of items) {
    let m = layoutMatrix(it);
    const ang = swing[it.id] ?? 0;
    if (ang) m = matMul(rotAbout(ang, it.pivot.x, it.pivot.y), m);
    if (bob) m = matMul([1, 0, 0, 1, 0, bob], m);
    for (const layer of it.layers) compositeAffine(canvas, layers.sideImg[sideFile(it.slot, layer)], m);
  }
}

/** 側面貓（輸出尺寸）：1024 舞台繪製後以 alpha 加權盒狀濾波縮小。 */
export function renderSide(layers, pose = {}, { transparent = false } = {}) {
  const stage = transparent ? { width: 1024, height: 1024, data: new Uint8Array(1024 * 1024 * 4) } : newCanvas(1024, 1024);
  paintSide(stage, layers, pose);
  return boxDownscale(stage, layers.factor);
}

/** 走路循環第 i/n 格的程序化姿態（腿手反相、身體上下起伏、尾巴輕擺）；bob 單位為 1024 舞台像素。 */
export function walkPose(i, n = 8) {
  const p = (i / n) * Math.PI * 2;
  return {
    legNear: 16 * Math.sin(p),
    legFar: -16 * Math.sin(p),
    armNear: -12 * Math.sin(p),
    armFar: 12 * Math.sin(p),
    tail: 5 * Math.sin(p + Math.PI / 2),
    bob: -Math.abs(Math.sin(p)) * 8,
    eyeClosed: i === 5,
  };
}

/** 在畫布上畫水平基準線（半透明紅）。 */
export function drawBaseline(canvas, y, rgb = [220, 40, 40]) {
  if (y < 0 || y >= canvas.height) return;
  for (let x = 0; x < canvas.width; x++) {
    const o = (y * canvas.width + x) * 4;
    for (let c = 0; c < 3; c++) canvas.data[o + c] = Math.round(canvas.data[o + c] * 0.4 + rgb[c] * 0.6);
  }
}

/** 水平拼接多格（每格間距 gap），底色灰藍。 */
export function tile(frames, { cols = frames.length, gap = 4 } = {}) {
  const w = frames[0].width, h = frames[0].height;
  const rows = Math.ceil(frames.length / cols);
  const out = newCanvas(cols * w + (cols + 1) * gap, rows * h + (rows + 1) * gap, [200, 205, 212]);
  frames.forEach((f, idx) => {
    const ox = gap + (idx % cols) * (w + gap), oy = gap + Math.floor(idx / cols) * (h + gap);
    for (let y = 0; y < h; y++) {
      out.data.set(f.data.subarray(y * w * 4, (y + 1) * w * 4), ((oy + y) * out.width + ox) * 4);
    }
  });
  return out;
}

// 3x5 數字點陣（序列編號標記）
const DIGITS = {
  0: '111101101101111', 1: '010110010010111', 2: '111001111100111', 3: '111001111001111', 4: '101101111001001',
  5: '111100111001111', 6: '111100111101111', 7: '111001001001001', 8: '111101111101111', 9: '111101111001111',
};
export function drawNumber(canvas, n, x0, y0, scale = 3) {
  let cx = x0;
  for (const ch of String(n)) {
    const bits = DIGITS[ch];
    for (let i = 0; i < 15; i++) {
      if (bits[i] !== '1') continue;
      const gx = i % 3, gy = Math.floor(i / 3);
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
        const x = cx + gx * scale + dx, y = y0 + gy * scale + dy;
        if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) continue;
        const o = (y * canvas.width + x) * 4;
        canvas.data[o] = 20; canvas.data[o + 1] = 20; canvas.data[o + 2] = 160;
      }
    }
    cx += 4 * scale;
  }
}

// ---------- GIF89a 編碼（固定 256 色盤：6×6×6 色立方 ＋ 40 階灰） ----------
function buildPalette() {
  const pal = new Uint8Array(256 * 3);
  let i = 0;
  for (let r = 0; r < 6; r++) for (let g = 0; g < 6; g++) for (let b = 0; b < 6; b++) { pal[i++] = r * 51; pal[i++] = g * 51; pal[i++] = b * 51; }
  for (let v = 0; v < 40; v++) { const y = Math.round((v / 39) * 255); pal[i++] = y; pal[i++] = y; pal[i++] = y; }
  return pal;
}
export function quantize(r, g, b) {
  if (Math.max(r, g, b) - Math.min(r, g, b) < 10) return 216 + Math.round(((r + g + b) / 3 / 255) * 39);
  return Math.round(r / 51) * 36 + Math.round(g / 51) * 6 + Math.round(b / 51);
}
function lzw(indices, minCode) {
  const clear = 1 << minCode, eoi = clear + 1;
  const out = [];
  let cur = 0, nbits = 0;
  const emit = (code, size) => { cur |= code << nbits; nbits += size; while (nbits >= 8) { out.push(cur & 255); cur >>= 8; nbits -= 8; } };
  let size = minCode + 1, next = eoi + 1;
  let dict = new Map();
  emit(clear, size);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k; // prefix<4096、k<256 → 唯一
    const hit = dict.get(key);
    if (hit !== undefined) { prefix = hit; continue; }
    emit(prefix, size);
    if (next < 4096) {
      dict.set(key, next++);
      if (next - 1 === 1 << size && size < 12) size++;
    } else {
      emit(clear, size); dict = new Map(); size = minCode + 1; next = eoi + 1;
    }
    prefix = k;
  }
  emit(prefix, size);
  emit(eoi, size);
  if (nbits > 0) out.push(cur & 255);
  return out;
}
/** frames：[{ canvas, delayCs }]；無限循環。 */
export function encodeGif(frames) {
  const { width: w, height: h } = frames[0].canvas;
  const b = [];
  const u16 = (v) => b.push(v & 255, (v >> 8) & 255);
  b.push(...Buffer.from('GIF89a'));
  u16(w); u16(h);
  b.push(0xf7, 0, 0); // 全域色盤 256 色
  b.push(...buildPalette());
  b.push(0x21, 0xff, 0x0b, ...Buffer.from('NETSCAPE2.0'), 3, 1, 0, 0, 0);
  for (const { canvas, delayCs } of frames) {
    b.push(0x21, 0xf9, 4, 0, delayCs & 255, (delayCs >> 8) & 255, 0, 0);
    b.push(0x2c); u16(0); u16(0); u16(w); u16(h); b.push(0);
    const idx = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) idx[i] = quantize(canvas.data[i * 4], canvas.data[i * 4 + 1], canvas.data[i * 4 + 2]);
    b.push(8);
    const data = lzw(idx, 8);
    for (let o = 0; o < data.length; o += 255) { const chunk = data.slice(o, o + 255); b.push(chunk.length, ...chunk); }
    b.push(0);
  }
  b.push(0x3b);
  return Buffer.from(b);
}

/** 0.35× 慢動作逐格延遲（百分之一秒）：baseTicks 為 12fps 基準 tick 數。 */
export function slowmoDelayCs(baseTicks, factor = SLOWMO_FACTOR, fps = BASE_FPS) {
  return Math.max(2, Math.round(((baseTicks * 1000) / fps / factor) / 10));
}

/** 內容 bbox（以透明底重繪取 alpha）。 */
function alphaBBoxOf(layers, painter) {
  const c = { width: layers.size, height: layers.size, data: new Uint8Array(layers.size * layers.size * 4) };
  painter(c);
  return contentBBox(c, 8);
}

/** 有效像素平均亮度（alpha>=200）。 */
export function meanLuma(img) {
  let sum = 0, n = 0;
  for (let i = 0; i < img.data.length; i += 4) {
    if (img.data[i + 3] < 200) continue;
    sum += 0.299 * img.data[i] + 0.587 * img.data[i + 1] + 0.114 * img.data[i + 2];
    n++;
  }
  return n ? sum / n : 0;
}

/** 讀兩份 manifest 並逐檔核對 31 檔（A 組 8 ＋ B 組 23，D11；尺寸、colorType=6、bitDepth=8、SHA-256）。 */
export function verifyStage1Assets(root = REPO_ROOT) {
  const d = dirs(root);
  const posesManifest = JSON.parse(readFileSync(join(d.poses, 'manifest.json'), 'utf8'));
  const sideManifest = JSON.parse(readFileSync(join(d.side, 'manifest.json'), 'utf8'));
  const newPoseFiles = ['turn_15', 'turn_34', 'turn_profile', 'side_crouch'].flatMap((p) => ['fur_base', 'linework'].map((l) => `body_torso__pose_${p}__${l}.png`));
  const rows = [];
  const check = (dir, name, entry) => {
    const path = join(dir, name);
    const row = { file: name, exists: existsSync(path), width: null, height: null, bitDepth: null, colorType: null, sha256: null, manifestSha: entry?.sha256 ?? null, ok: false };
    if (row.exists) {
      const bytes = readFileSync(path);
      const h = readPngHeader(bytes);
      Object.assign(row, { width: h?.width ?? null, height: h?.height ?? null, bitDepth: h?.bitDepth ?? null, colorType: h?.colorType ?? null, sha256: sha256(bytes) });
      row.ok = !!entry && h?.width === 1024 && h?.height === 1024 && h?.bitDepth === 8 && h?.colorType === 6 && row.sha256 === entry.sha256;
    }
    rows.push(row);
  };
  for (const name of newPoseFiles) check(d.poses, name, posesManifest.files.find((f) => f.file === name));
  for (const e of sideManifest.files) check(d.side, e.file, e);
  return { rows, total: rows.length, passed: rows.filter((r) => r.ok).length, sideManifestFilesCount: sideManifest.files.length };
}

/** 建立 0.35× 序列定義：[{ label, canvas, ticks }]。 */
export function buildSequence(layers) {
  const seq = [];
  const hold = 4; // 每個關鍵姿勢停留 4 tick（12fps 基準）
  seq.push({ label: 'front', canvas: renderFront(layers), ticks: hold });
  seq.push({ label: 'turn_15', canvas: renderPose(layers, 'pose_turn_15'), ticks: hold });
  seq.push({ label: 'turn_34', canvas: renderPose(layers, 'pose_turn_34'), ticks: hold });
  seq.push({ label: 'turn_profile', canvas: renderPose(layers, 'pose_turn_profile'), ticks: hold });
  seq.push({ label: 'side_crouch', canvas: renderPose(layers, 'pose_side_crouch'), ticks: hold });
  seq.push({ label: 'side_stand', canvas: renderSide(layers, {}), ticks: hold });
  for (let cycle = 0; cycle < 2; cycle++) {
    for (let i = 0; i < 8; i++) seq.push({ label: `walk_${cycle}_${i}`, canvas: renderSide(layers, walkPose(i, 8)), ticks: 2 });
  }
  return seq;
}

export function runPreview({ root = REPO_ROOT, out, size = 512 } = {}) {
  if (!out) throw new Error('必須指定 --out 輸出目錄');
  const outDir = resolve(out);
  mkdirSync(outDir, { recursive: true });
  const verify = verifyStage1Assets(root);
  const layers = loadStage1Layers(root, size);
  const k = size / 1024;

  // 腳底基準（透明底 bbox 底邊，輸出座標）
  const sideTransparent = (pose) => (c) => {
    const t = renderSide(layers, pose, { transparent: true });
    c.data.set(t.data);
  };
  const bboxes = {
    front: alphaBBoxOf(layers, (c) => stack(c, layers.front.anchor)),
    pose_turn_15: alphaBBoxOf(layers, (c) => stack(c, layers.poses.pose_turn_15)),
    pose_turn_34: alphaBBoxOf(layers, (c) => stack(c, layers.poses.pose_turn_34)),
    pose_turn_profile: alphaBBoxOf(layers, (c) => stack(c, layers.poses.pose_turn_profile)),
    pose_side_crouch: alphaBBoxOf(layers, (c) => stack(c, layers.poses.pose_side_crouch)),
    side_stand: alphaBBoxOf(layers, sideTransparent({})),
    side_stand_long_coat: alphaBBoxOf(layers, sideTransparent({ longCoat: true })),
  };
  const layoutFoot = layers.layout.canvas.footBaselineY * k;
  const baselineY = bboxes.front ? bboxes.front.y + bboxes.front.height - 1 : size - 1;
  const bottoms = Object.fromEntries(Object.entries(bboxes).map(([name, b]) => [name, b ? b.y + b.height - 1 : null]));
  const overflow = Object.fromEntries(Object.entries(bboxes).map(([name, b]) => [name, !b || b.x <= 0 || b.y <= 0 || b.x + b.width >= size || b.y + b.height >= size]));

  // 遠／近側色階
  const sideDir = dirs(root).side;
  const tone = {};
  for (const part of ['arm', 'leg']) for (const layer of ['fur_base', 'linework']) {
    const nearA = decodeImage(readFileSync(join(sideDir, `side_${part}_near__normal__${layer}.png`)));
    const farA = decodeImage(readFileSync(join(sideDir, `side_${part}_far__normal__${layer}.png`)));
    const near = meanLuma(nearA), far = meanLuma(farA);
    let alphaDiff = 0;
    for (let i = 3; i < nearA.data.length; i += 4) if (nearA.data[i] !== farA.data[i]) alphaDiff++;
    tone[`${part}_${layer}`] = { nearLuma: +near.toFixed(2), farLuma: +far.toFixed(2), darker: far < near, alphaDifferingPixels: alphaDiff };
  }

  const seq = buildSequence(layers);
  const bySeq = (label) => seq.find((s) => s.label === label).canvas;
  const stand = bySeq('side_stand');
  const front = bySeq('front');
  const standLong = renderSide(layers, { longCoat: true });
  const withLine = (c, y = baselineY) => { const kk = { width: c.width, height: c.height, data: new Uint8Array(c.data) }; drawBaseline(kk, y); return kk; };

  const files = {};
  const writePng = (name, canvas) => { const bytes = encodePng(canvas); writeFileSync(join(outDir, name), bytes); files[name] = { bytes: bytes.length, sha256: sha256(bytes) }; };
  writePng('side-stand-assembly.png', withLine(stand, Math.round(layoutFoot)));
  writePng('side-stand-assembly-long.png', withLine(standLong, Math.round(layoutFoot)));
  writePng('turn-5-frames.png', tile([front, bySeq('turn_15'), bySeq('turn_34'), bySeq('turn_profile'), stand].map((c) => withLine(c)), { cols: 5 }));
  const sheet = tile(seq.map((s) => withLine(s.canvas)), { cols: 5 });
  const cell = size + 4;
  seq.forEach((_, i) => drawNumber(sheet, i, 4 + (i % 5) * cell + 6, 4 + Math.floor(i / 5) * cell + 6));
  writePng('slowmo-contact-sheet.png', sheet);
  const gifFrames = seq.map((s) => ({ canvas: withLine(s.canvas), delayCs: slowmoDelayCs(s.ticks) }));
  const gif = encodeGif(gifFrames);
  writeFileSync(join(outDir, 'slowmo-0.35x.gif'), gif);
  files['slowmo-0.35x.gif'] = { bytes: gif.length, sha256: sha256(gif) };

  const metrics = {
    task: 'SHINUAN-ART-SIDEWALK-01',
    outputSize: size,
    slowmoFactor: SLOWMO_FACTOR,
    baseFps: BASE_FPS,
    assets: { total: verify.total, passed: verify.passed, sideManifestFilesCount: verify.sideManifestFilesCount, failed: verify.rows.filter((r) => !r.ok).map((r) => r.file) },
    layout: { partCount: layers.layout.parts.length, optionalParts: Object.keys(layers.layout.optionalParts ?? {}), footBaselineY1024: layers.layout.canvas.footBaselineY, footBaselineYOutput: layoutFoot },
    footBaseline: {
      referenceFront: baselineY,
      bottoms,
      deltaFromFront: Object.fromEntries(Object.entries(bottoms).map(([name, v]) => [name, v === null ? null : v - baselineY])),
      sideStandDeltaFromLayoutFoot: bottoms.side_stand === null ? null : +(bottoms.side_stand - layoutFoot).toFixed(1),
    },
    bboxes,
    canvasOverflowOrTouchingEdge: overflow,
    farTone: tone,
    sequence: seq.map((s, i) => ({ index: i, label: s.label, ticks: s.ticks, delayCs: slowmoDelayCs(s.ticks) })),
    note: '側面走路循環為依 layout pivot 旋轉的程序化近似（僅一組側面零件），非真實逐幀美術。',
    files,
  };
  writeFileSync(join(outDir, 'metrics.json'), `${JSON.stringify(metrics, null, 2)}\n`);
  return metrics;
}

function parseArgs(argv) {
  const o = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') o.out = argv[++i];
    else if (argv[i] === '--size') o.size = Number(argv[++i]);
    else if (argv[i] === '--root') o.root = argv[++i];
  }
  return o;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const m = runPreview(parseArgs(process.argv.slice(2)));
    console.log(`OK 31 檔核對 ${m.assets.passed}/${m.assets.total}；輸出 ${Object.keys(m.files).join(', ')}`);
    process.exit(m.assets.passed === m.assets.total ? 0 : 1);
  } catch (e) {
    console.error(`FAIL: ${e instanceof Error ? e.message : String(e)}`);
    process.exit(2);
  }
}
