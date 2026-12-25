#!/usr/bin/env node
// #292 A-1｜側面組裝素材產生器：把既有母片換算成「固定座標系、可直接上色疊合」的正式零件。
//
// 用法（Repo 根目錄）：
//   node scripts/art-pipeline/build-side-rig.mjs                     產生 assets/cats/side_rig 全部 PNG 與 manifest.json
//   node scripts/art-pipeline/build-side-rig.mjs --verify            重算並與現檔逐位元組比對，不寫檔
//   選項：--only <零件群> 只算一群（不寫清冊）、--out <目錄>、--jobs <n>（預設 3）
//
// 只讀 assets/cats 內的母片；不使用時間、亂數或網路。影像幾何全部在此完成，執行期只上色與疊合（M-292-2）。

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { encodePng, readImageFile, sha256 } from './image-io.mjs';
import * as L from './side-rig/layout.mjs';
import {
  blur, boxToBox, bounds, dilate, emptyLayer, erode, floodRegion, fromFunction, fromPlanes, inverse, lighter, maskLayer,
  MIRROR, mix, mul, multiply, invert, over, placement, polygon, SIZE, threshold, toPlanes, warpLayer, warpPlane,
} from './side-rig/raster.mjs';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const CATS = join(ROOT, 'assets/cats');
const SOURCES = ['side_walk', 'shared_variants', 'exotic_flat_face', 'poses', 'pattern_masks', 'limb_masks'];
export const PIPELINE_VERSION = 'shinuan-side-rig/v1';
const A = 'calico_patch_a';
const B = 'calico_patch_b';
const SHADE = 0.88; // 與合成器 L_REF 相同

// ---- 讀母片 ----
/** @type {Map<string, any>} */
const cache = new Map();
/** 目前產出檔案用到的母片（寫入清冊與登錄冊的依賴）。 @type {Set<string>} */
let used = new Set();
const memo = (key, make) => {
  if (!cache.has(key)) {
    const outer = used;
    used = new Set();
    const value = make();
    cache.set(key, { value, used });
    used = outer;
  }
  const hit = cache.get(key);
  for (const f of hit.used) used.add(f);
  return hit.value;
};
/** @returns {Float32Array[] | null} */
const layer = (name, kind) =>
  memo(`layer:${name}__${kind}`, () => {
    for (const dir of SOURCES) {
      const rel = `${dir}/${name}__${kind}.png`;
      if (!existsSync(join(CATS, rel))) continue;
      used.add(rel);
      return toPlanes(readImageFile(join(CATS, rel)).image);
    }
    return null;
  });
const need = (name, kind) => {
  const l = layer(name, kind);
  if (!l) throw new Error(`缺少母片：${name}__${kind}.png`);
  return l;
};
/** 遮罩強度＝alpha × 亮度（母片遮罩有白底與黑底兩種存法）。預乘後的 r 即為此值。 */
const rawMask = (name, id) => layer(name, `mask_${id}`)?.[0] ?? null;
const needMask = (name, id) => {
  const m = rawMask(name, id);
  if (!m) throw new Error(`缺少母片遮罩：${name}__mask_${id}.png`);
  return m;
};
const furBox = (name) => memo(`box:${name}`, () => bounds(need(name, 'fur_base')[3]));

// ---- 小工具 ----
const frameOf = (name) => {
  const f = L.FRAMES[name];
  return /** @type {import('./side-rig/raster.mjs').Affine} */ ([1 / f.scale, 0, 0, 1 / f.scale, -f.x / f.scale, -f.y / f.scale]);
};
const place = (frame, p) => multiply(frameOf(frame), placement(p));
/** 母片頭部座標 → 頭槽貼圖座標。 */
const headAt = (head) => [1, 0, 0, 1, head.dx, head.dy];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
/** 以灰階 L 上色的圖層，alpha 由 `alpha` 平面給。 */
const shaded = (fur, color, alpha) => {
  const c = hex(color);
  return [0, 1, 2, 3].map((i) =>
    i === 3 ? alpha : alpha.map((a, p) => (fur[3][p] > 0 ? Math.min(1, c[i] * Math.min(1, fur[0][p] / fur[3][p] / SHADE)) * a : 0)),
  );
};
const solidLayer = (color, alpha) => {
  const c = hex(color);
  return [0, 1, 2, 3].map((i) => (i === 3 ? alpha : alpha.map((a) => a * c[i])));
};
/** 遮罩輸出：RGB 白、alpha＝強度；裁進毛底，兩塊三花互斥。 */
const maskImage = (plane) => fromPlanes([plane, plane, plane, plane]);
const fromBox = (mask, a, b, mirror, dx) => warpPlane(mask, boxToBox(a, b, mirror, dx), a);

/** 收集一個零件的所有輸出。 */
function emit(out, part, variant, frame, fur, line, masks = {}, kind = 'fur_base') {
  const put = (name, image) => {
    if (!image.data.some((v, i) => i % 4 === 3 && v > 0)) {
      if (!name.startsWith('mask_')) throw new Error(`空圖：${part}__${variant}__${name}`);
      out.push({ emptyMask: `${part}__${variant}__${name}` }); // 該花紋碰不到此零件：記入清冊，與「漏檔」區分
      return;
    }
    out.push({ file: `${part}__${variant}__${name}.png`, partId: part, variantId: variant, layer: name, frame, image, sources: [...used].sort() });
  };
  if (fur) put(kind, fromPlanes(fur));
  if (line) put('linework', fromPlanes(line));
  for (const [name, plane] of Object.entries(masks)) {
    if (!plane) continue;
    // 只裁掉毛底外的像素；不可跟著毛底半透明處變淡，否則腿根會出現灰帶
    let m = fur ? mul(plane, threshold(fur[3], 0.5 / 255)) : plane;
    if (name.startsWith(A) && masks[name.replace(A, B)]) m = mul(m, inverse(masks[name.replace(A, B)]));
    put(`mask_${name}`, maskImage(m));
  }
}

// ---- 頭 ----
const NORMAL_HEAD_BOX = [159, 245, 857, 818]; // 標準圓頭（不含畫在頭上的耳）外框
const BAKED_EAR = [[150, 100], [520, 100], [520, 430], [150, 430]];
function headMask(head, id) {
  let m = needMask('side_head__normal', id);
  if (id === 'colorpoint') m = mul(m, inverse(polygon(BAKED_EAR))); // 耳朵自有遮罩，頭上不留舊耳色塊
  const dx = id === 'colorpoint' || id === 'bicolor_tuxedo' ? head.noseDx : 0;
  return fromBox(m, NORMAL_HEAD_BOX, furBox(head.source), false, dx);
}
/** 近側半臉的下方色塊，由正面頭遮罩換算（D-SW03-21）；朝左時露出的是正面圖右半臉。 */
function cheekMask(id, head, left) {
  const round = id === 'standard_round';
  const patch = head;
  return (name) => {
    if ((name === A) === !left && !(round && name === A && !left)) return null;
    if (left && round) return null; // 標準圓頭正面右半臉下方本來就沒有色塊
    const [x0, x1, y0, y1] = patch.cheek;
    const kx = (x1 - x0) / 444;
    const ky = (y1 - y0) / 397;
    const m = [kx, 0, 0, ky, x0 - 68 * kx, y0 - 490 * ky];
    const top = round && name === A ? 485 : 0; // 與頭頂橘塊分開
    const s = needMask(`head__${id}`, name);
    return left ? warpPlane(s, multiply(m, MIRROR), [512, top, SIZE, SIZE]) : warpPlane(s, m, [0, top, 512, SIZE]);
  };
}
function buildHead(out, id) {
  const head = L.HEADS[id];
  used = new Set();
  const toSlot = headAt(head);
  let fur = need(head.source, 'fur_base');
  let line = need(head.source, 'linework');
  if (id === 'square_muzzle') {
    const keep = inverse(polygon(L.SQUARE_MUZZLE_FADE, 9));
    fur = maskLayer(fur, keep);
    line = maskLayer(line, keep);
  }
  // 鼻：亮度併入毛底，另出 mask_nose 供執行期染鼻色；鼻線、嘴、鬍鬚併入線稿
  const [nx, ny] = head.nose;
  const nose = placement({ x: nx, y: ny, sx: head.noseScale, sy: head.noseScale * 1.08, rot: head.noseRot, ax: 512, ay: 519 });
  const noseBase = warpLayer(need('nose__standard', 'base'), nose);
  fur = over(noseBase, fur);
  line = over(warpLayer(need('nose__standard', 'linework'), nose), maskLayer(line, inverse(noseBase[3])));
  if (id === 'standard_round') {
    const f = L.FRAMES.head;
    const m = L.STANDARD_MOUTH;
    line = over(warpLayer(need('side_mouth_closed__normal', 'linework'), placement({ x: (m.x - f.x) / f.scale, y: (m.y - f.y) / f.scale, sx: m.sx / f.scale })), line);
  }
  const whiskers = need('whiskers__standard', 'linework');
  const sides = [[[540, 480, 1024, 870], 0.23, 0.25, 605], [[0, 480, 480, 870], 0.16, 0.22, 420]];
  sides.forEach(([[x0, y0, x1, y1], sx, sy, ax], i) => {
    const part = maskLayer(whiskers, fromFunction((x, y) => (x >= x0 && x < x1 && y >= y0 && y < y1 ? 1 : 0)));
    const [x, y] = head.whiskers[i];
    line = over(warpLayer(part, placement({ x, y, sx: sx / 0.58, sy: sy / 0.58, rot: -4, ax, ay: 545 })), line);
  });
  const masks = { nose: warpPlane(noseBase[3], toSlot) };
  for (const p of ['tabby_mackerel', 'bicolor_tuxedo', 'colorpoint', 'starry_rare']) masks[p] = warpPlane(headMask(head, p), toSlot);
  for (const left of [false, true]) {
    const cheek = cheekMask(id, head, left);
    for (const p of [B, A]) {
      const top = headMask(head, left ? (p === A ? B : A) : p); // 朝左時頭頂兩色對調
      const c = cheek(p);
      masks[left ? `${p}_left` : p] = warpPlane(c ? lighter(top, c) : top, toSlot);
    }
  }
  emit(out, 'side_head', id, 'head', warpLayer(fur, toSlot), warpLayer(line, toSlot), masks);
}

// ---- 耳 ----
function buildEar(out, side, id) {
  const ear = L.EARS[side][id];
  used = new Set();
  const flip = (l) => (ear.mirror ? warpLayer(l, MIRROR) : l);
  const mirrorPts = (pts) => (ear.mirror ? pts.map(([x, y]) => [SIZE - 1 - x, y]) : pts);
  const fur0 = flip(need(ear.source, 'fur_base'));
  const keep = polygon(ear.keep, ear.soft);
  const fur = maskLayer(fur0, keep);
  // 耳內色畫進線稿層（與正面小圓耳相同做法），執行期不需另一條規則
  const inner = mul(fur0[3], polygon(mirrorPts(ear.innerArea), 8)).map((v) => v * ear.innerAlpha);
  const line = maskLayer(over(flip(need(ear.source, 'linework')), shaded(fur0, ear.inner, inner)), keep);
  const to = placement({ x: ear.x, y: ear.y, sx: ear.sx / 0.58, sy: ear.sy / 0.58, rot: ear.rot, ax: ear.ax, ay: ear.ay });
  const target = bounds(fur0[3]);
  const own = (part, name, mirror) => {
    const f = `${part}__${id}`;
    return warpPlane(fromBox(needMask(f, name), furBox(f), target, mirror, 0), to);
  };
  const right = L.EAR_MASK_SOURCE[side];
  const left = L.EAR_MASK_SOURCE[side === 'near' ? 'far' : 'near'];
  const masks = { colorpoint: own(right, 'colorpoint', false) };
  for (const p of [B, A]) {
    masks[p] = own(right, p, false);
    masks[`${p}_left`] = own(left, p, true);
  }
  emit(out, `side_ear_${side}`, id, 'head', warpLayer(fur, to), warpLayer(line, to), masks);
}

// ---- 眼 ----
/** 睜眼：base＝虹膜灰階（鋪滿眼框內），linework＝眼白、瞳孔高光、眼框。 */
function openEye(kind) {
  return memo(`eye:${kind}`, () => {
    const frame = need(`side_eye_open__${kind}`, 'linework');
    const inside = floodRegion(threshold(frame[3], 60 / 255), 545, 560);
    const [x0, y0, x1, y1] = bounds(inside);
    const center = [(x0 + x1) / 2, (y0 + y1) / 2];
    const fill = dilate(inside, 4);
    const base = need('eye_iris__standard', 'base');
    const [bx0, by0, bx1, by1] = bounds(base[3]);
    const s = (Math.min(x1 - x0, y1 - y0) * 1.04) / (bx1 - bx0);
    const at = placement({ x: center[0], y: center[1], sx: s, ax: (bx0 + bx1) / 2, ay: (by0 + by1) / 2 });
    const iris = warpLayer(base, at);
    const white = solidLayer('#F8F5EE', mul(fill, inverse(iris[3])));
    const top = maskLayer(warpLayer(need('eye_iris__standard', 'pupil_highlight'), at), fill);
    // 虹膜外的 base 只在交界像素透出，取虹膜中間灰以免描出暗邊
    const plain = [0, 1, 2, 3].map(() => fill).map((p, i) => (i === 3 ? p : p.map((v) => v * 0.8)));
    return { center, fill, base: maskLayer(over(iris, plain), fill), line: over(frame, over(top, white)) };
  });
}
const stageInHead = (p) => multiply(frameOf('head'), placement(p));
function buildEyes(out, id) {
  const head = L.HEADS[id];
  const shift = headAt(head);
  for (const [eyes, kind] of Object.entries(L.EYES)) {
    used = new Set();
    const e = openEye(kind);
    if (head.eye) {
      const to = multiply(shift, placement({ x: head.eye[0], y: head.eye[1], sx: head.eyeScale / 0.58, sy: (head.eyeScale * 1.05) / 0.58, ax: e.center[0], ay: e.center[1] }));
      emit(out, 'side_eye_open', `${id}_${eyes}`, 'head', warpLayer(e.base, to), warpLayer(e.line, to), {}, 'base');
      continue;
    }
    const near = multiply(shift, stageInHead(L.STANDARD_EYES.near));
    const far = multiply(shift, stageInHead(L.STANDARD_EYES.far));
    const farFill = warpPlane(e.fill, far);
    emit(out, 'side_eye_open', `${id}_${eyes}`, 'head', over(warpLayer(e.base, far), warpLayer(e.base, near)),
      over(warpLayer(e.line, far), warpLayer(e.line, near)), { iris_far: farFill }, 'base');
  }
  used = new Set();
  const closed = need('side_eye_closed__normal', 'linework');
  let line;
  if (head.eye) {
    const [x0, y0, x1, y1] = bounds(closed[3]);
    line = warpLayer(closed, multiply(shift, placement({ x: head.eye[0], y: head.eye[1] + 8, sx: head.eyeScale / 0.58, ax: (x0 + x1) / 2, ay: (y0 + y1) / 2 })));
  } else {
    line = over(warpLayer(closed, multiply(shift, stageInHead(L.STANDARD_CLOSED_EYES.far))), warpLayer(closed, multiply(shift, stageInHead(L.STANDARD_CLOSED_EYES.near))));
  }
  emit(out, 'side_eye_closed', id, 'head', null, line);
}

// ---- 身體與胸毛 ----
const TORSO_MASKS = ['tabby_mackerel', 'bicolor_tuxedo', 'starry_rare', B, A];
const torsoAt = (id) => placement({ ...L.TORSO_AT, sx: L.TORSOS[id].sx, sy: L.TORSOS[id].sy });
const torsoAlpha = (id) => memo(`torso:${id}`, () => warpPlane(need(L.TORSOS[id].source, 'fur_base')[3], torsoAt(id)));
const torsoMask = (id, p) =>
  memo(`torso:${id}:${p}`, () => {
    const { source } = L.TORSOS[id];
    const m = needMask('side_torso__normal', p);
    return warpPlane(source === 'side_torso__normal' ? m : fromBox(m, furBox('side_torso__normal'), furBox(source), false, 0), torsoAt(id));
  });
function buildTorso(out, id) {
  used = new Set();
  const { source } = L.TORSOS[id];
  const to = torsoAt(id);
  const fur = warpLayer(need(source, 'fur_base'), to);
  const line = warpLayer(need(source, 'linework'), to);
  emit(out, 'side_torso', id, 'body', fur, line, Object.fromEntries(TORSO_MASKS.map((p) => [p, torsoMask(id, p)])));
}
function buildRuff(out) {
  const ruff = placement(L.RUFF_AT);
  const views = { side: ruff };
  for (const [pose, { headAt: h }] of Object.entries(L.POSES)) {
    const k = h.width / L.SIDE_HEAD_AT.width;
    views[pose] = multiply(placement({ x: h.x, y: h.y, sx: k, ax: L.SIDE_HEAD_AT.x, ay: L.SIDE_HEAD_AT.y }), ruff);
  }
  for (const [view, to] of Object.entries(views)) {
    used = new Set();
    const fur = warpLayer(need('side_chest_ruff__normal', 'fur_base'), to);
    // 賓士胸毛整片為白（不得是主色黑塊）
    emit(out, 'side_chest_ruff', view, 'body', fur, warpLayer(need('side_chest_ruff__normal', 'linework'), to), { bicolor_tuxedo: fur[3] });
  }
}

// ---- 四肢 ----
/** 四肢在舞台上的擺放；先量腳底再整體下移到基準線。 */
function limbPlacement(part, variant) {
  return memo(`limb:${part}:${variant}`, () => {
    const p = L.LIMBS[part];
    const v = L.LIMB_VARIANTS[variant];
    const at = placement({ x: p.x, y: p.y, sx: p.scale * v.wide, sy: p.scale, rot: p.rot });
    const fur = need(`${part}__${v.source}`, 'fur_base')[3];
    const box = bounds(warpPlane(fur, at), 127);
    const dy = L.FOOT_BASELINE_Y - box[3];
    return { at: multiply([1, 0, 0, 1, 0, dy], at), top: box[1] + dy, bottom: box[3] + dy };
  });
}
/** 短腿貓的身體、頭、尾一起下移的距離。 */
export const shortLegsDrop = () => Math.round((limbPlacement('side_arm_near', 'short_legs').top - limbPlacement('side_arm_near', 'normal').top) * 0.9);
/** 正面腿的花紋取每列代表值（75 百分位）攤成橫帶，兩側不會缺一塊。 */
function limbBand(front, id, target) {
  const s = rawMask(front, id);
  if (!s) return null;
  const fur = need(front, 'fur_base')[3];
  const [x0, y0, x1, y1] = furBox(front);
  const rows = [];
  for (let y = y0; y < y1; y++) {
    const v = [];
    for (let x = x0; x < x1; x++) if (fur[y * SIZE + x] > 200 / 255) v.push(s[y * SIZE + x]);
    v.sort((p, q) => p - q);
    rows.push(v.length ? v[Math.floor((v.length * 3) / 4)] : 0);
  }
  const [, t0, , t1] = target;
  return fromFunction((_, y) => {
    const r = ((y + 0.5 - t0) * rows.length) / (t1 - t0) - 0.5;
    if (r < -0.5 || r > rows.length - 0.5) return 0;
    const i = Math.min(rows.length - 2, Math.max(0, Math.floor(r)));
    const t = Math.min(1, Math.max(0, r - i));
    return rows[i] * (1 - t) + rows[i + 1] * t;
  });
}
function buildLimb(out, part, variant) {
  used = new Set();
  const v = L.LIMB_VARIANTS[variant];
  const src = `${part}__${v.source}`;
  const near = part.endsWith('_near');
  const { at, top, bottom } = limbPlacement(part, variant);
  const to = multiply(frameOf(part), at);
  const drop = variant === 'short_legs' ? shortLegsDrop() : 0;
  const bodyToSlot = multiply(frameOf(part), [1, 0, 0, 1, 0, drop]);
  let fur = warpLayer(need(src, 'fur_base'), to);
  let line = warpLayer(need(src, 'linework'), to);
  let joint = null;
  if (near) {
    // 腿根疊在身體內的部分漸淡，且花紋改用身體的，往下才換成腿自己的
    const alpha = warpPlane(torsoAlpha(v.torso), bodyToSlot);
    const f = L.FRAMES[part];
    const inner = blur(erode(threshold(alpha, 200 / 255), Math.round(4 / f.scale)), 5 / f.scale);
    const h = bottom - top;
    const grow = fromFunction((_, y) => (f.y + (y + 0.5) * f.scale - (top + h * 0.12)) / (h * 0.38));
    const keep = inverse(mul(inverse(grow), inner));
    fur = maskLayer(fur, keep);
    line = maskLayer(line, keep);
    joint = mul(blur(erode(threshold(alpha, 200 / 255), Math.round(14 / f.scale)), 12 / f.scale), fromFunction((x, y) => {
      const fur = 5 * Math.sin(x / 31) + 4 * Math.sin(x / 12.7 + 1) + 2 * Math.sin(x / 4.3); // 交界做成毛流狀，避免一條平直的線
      return 1 - (f.y + (y + 0.5) * f.scale + fur - (top + h * 0.5)) / (h * 0.05);
    }));
  }
  const front = `${L.LIMBS[part].front}__${v.front}`;
  const own = (id) => {
    if (id === 'starry_rare' || id === 'tortoiseshell') return null; // 正面規則：四肢沒有此花紋
    if (!id.startsWith('calico')) {
      const m = limbBand(front, id, furBox(src));
      return m && warpPlane(m, to);
    }
    const m = rawMask(front, id);
    return m && warpPlane(fromBox(m, furBox(front), furBox(src), false, 0), to);
  };
  const masks = {};
  for (const id of ['tabby_mackerel', 'bicolor_tuxedo', 'colorpoint', B, A, ...(near ? ['tortoiseshell', 'starry_rare'] : [])]) {
    const mine = own(id);
    if (!joint) {
      masks[id] = mine;
      continue;
    }
    const zero = new Float32Array(SIZE * SIZE);
    const body = id === 'colorpoint' ? zero : warpPlane(torsoMask(v.torso, id === 'tortoiseshell' ? B : id), bodyToSlot);
    masks[id] = mix(mine ?? zero, body, joint);
  }
  emit(out, part, variant, part, fur, line, masks);
}

// ---- 尾 ----
function buildTail(out, id) {
  used = new Set();
  const t = L.TAILS[id];
  const to = multiply(place('tail', t), t.mirror ? MIRROR : [1, 0, 0, 1, 0, 0]);
  const masks = {};
  const box = furBox(t.source);
  for (const p of ['tabby_mackerel', 'starry_rare', 'colorpoint', B, A]) {
    let m;
    if (t.front) {
      m = p === 'colorpoint'
        ? fromFunction((_, y) => (y < box[1] ? 1 : Math.max(0.15, ((box[3] - y) / (box[3] - box[1])) * 1.7)))
        : fromBox(needMask(t.front, p), furBox(t.front), box, true, 0);
    } else m = needMask(t.source, p);
    masks[p] = warpPlane(m, to);
  }
  emit(out, 'side_tail', id, 'tail', warpLayer(need(t.source, 'fur_base'), to), warpLayer(need(t.source, 'linework'), to), masks);
}

// ---- 轉身／蹲伏 ----
function poseCut(id) {
  return memo(`cut:${id}`, () => mul(inverse(polygon(L.POSES[id].head, 1)), inverse(polygon(L.POSES[id].tail, L.POSES[id].tailSoft))));
}
/** 毛底：清掉下巴下方殘留的舊鬍鬚暗紋，改用周圍毛色。 */
function cleanFur(fur, band) {
  const soft = fur.map((c) => blur(c, 14));
  return fur.map((c, i) => (i === 3 ? c : c.map((v, p) => v + ((soft[3][p] > 0 ? (soft[i][p] / soft[3][p]) * fur[3][p] : 0) - v) * band[p])));
}
function poseLayer(id, kind) {
  return memo(`pose:${id}:${kind}`, () => {
    const pose = L.POSES[id];
    const band = polygon(pose.whiskers, 4);
    let l;
    if (kind.startsWith('mask_')) {
      const m = needMask(`body_torso__${id}`, kind.slice(5));
      l = [m, m, m, m];
    } else {
      l = need(`body_torso__${id}`, kind);
      l = kind === 'linework' ? maskLayer(l, inverse(band)) : cleanFur(l, band);
    }
    l = maskLayer(l, poseCut(id));
    if (id === 'pose_turn_15' && kind !== 'mask_tabby_mackerel') { // 虎斑橫紋會錯開，不套補片
      const { dx, dy, area } = L.TURN_15_PATCH;
      l = over(l, maskLayer(warpLayer(poseLayer('pose_side_crouch', kind), [1, 0, 0, 1, dx, dy]), polygon(area, 3)));
    }
    return l;
  });
}
function buildPose(out, id) {
  used = new Set();
  const paws = blur(fromFunction((x, y) => (L.POSES[id].paws.some(([cx, cy]) => ((x - cx) / 72) ** 2 + ((y - cy - 4) / 66) ** 2 <= 1) ? 1 : 0)), 16);
  const masks = Object.fromEntries(['tabby_mackerel', 'bicolor_tuxedo', 'starry_rare', B, A].map((p) => [p, poseLayer(id, `mask_${p}`)[3]]));
  emit(out, 'side_torso', id, 'body', poseLayer(id, 'fur_base'), poseLayer(id, 'linework'), { ...masks, colorpoint: paws });
}

// ---- 工作清單 ----
export const GROUPS = [
  ...Object.keys(L.HEADS).flatMap((id) => [['head', id], ['eyes', id]]),
  ...Object.keys(L.EARS).flatMap((s) => Object.keys(L.EARS[s]).map((id) => ['ear', s, id])),
  ...Object.keys(L.TORSOS).map((id) => ['torso', id]),
  ...Object.keys(L.LIMBS).flatMap((p) => Object.keys(L.LIMB_VARIANTS).map((v) => ['limb', p, v])),
  ...Object.keys(L.TAILS).map((id) => ['tail', id]),
  ...Object.keys(L.POSES).map((id) => ['pose', id]),
  ['ruff'],
];
const BUILD = { head: buildHead, eyes: buildEyes, ear: buildEar, torso: buildTorso, limb: buildLimb, tail: buildTail, pose: buildPose, ruff: buildRuff };

/** 計算一群零件。 @returns {Array<{ bytes: Buffer, entry: Record<string, any> }>} */
export function buildGroup([kind, ...args]) {
  const out = [];
  BUILD[kind](out, ...args);
  return out.map(({ image, sources, ...rest }) => {
    if (!image) return { bytes: null, entry: rest };
    const bytes = encodePng(image);
    return { bytes, entry: { ...rest, width: SIZE, height: SIZE, bytes: bytes.length, sha256: sha256(bytes), sources } };
  });
}

/** 內容完全相同的檔只留一份，其餘記為別名（正式素材不得有重複內容）。 */
export function splitAliases(entries) {
  const first = new Map();
  const files = [];
  /** @type {Record<string, string>} */
  const aliases = {};
  for (const e of [...entries].sort((a, b) => (a.file < b.file ? -1 : 1))) {
    if (first.has(e.sha256)) aliases[e.file] = first.get(e.sha256);
    else {
      first.set(e.sha256, e.file);
      files.push(e);
    }
  }
  return { files, aliases };
}

export function manifestOf(all) {
  const { files, aliases } = splitAliases(all.filter((e) => e.file));
  return {
    schemaVersion: 2,
    task: 'SHINUAN-ART-SIDEWALK-03',
    pipelineVersion: PIPELINE_VERSION,
    canvas: { width: SIZE, height: SIZE, format: 'PNG RGBA 8-bit (colorType 6), sRGB, non-premultiplied' },
    filesCount: files.length,
    layout: {
      footBaselineY: L.FOOT_BASELINE_Y,
      transformRule: 'stage = (frame.x, frame.y) + pixel * frame.scale; composite in ascending zOrder; facing left = use *_left masks, swap iris colours, then mirror the whole cat',
      frames: L.FRAMES,
      slots: L.SLOTS,
      shortLegsDropY: shortLegsDrop(),
      poses: Object.fromEntries(Object.entries(L.POSES).map(([id, { headAt: h, tailAt }]) => [id, { head: h, tail: tailAt }])),
      sideHead: L.SIDE_HEAD_AT,
    },
    emptyMasks: all.filter((e) => e.emptyMask).map((e) => e.emptyMask).sort(),
    aliases,
    files,
  };
}

async function main(argv) {
  const opt = (name) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : null);
  const verify = argv.includes('--verify');
  const only = opt('--only');
  const outDir = resolve(ROOT, opt('--out') ?? 'assets/cats/side_rig');
  const queue = GROUPS.map((g, i) => [g, i]).filter(([g]) => !only || g.join(':').startsWith(only));
  if (!queue.length) throw new Error(`沒有符合的零件群：${only}`);
  const jobs = Math.min(queue.length, Math.max(1, Number(opt('--jobs') ?? 3)));
  if (!verify) mkdirSync(outDir, { recursive: true });
  /** @type {any[][]} */
  const results = [];
  const bad = [];
  await Promise.all(Array.from({ length: jobs }, () => new Promise((done, fail) => {
    const w = new Worker(fileURLToPath(import.meta.url), { workerData: 'side-rig' });
    const next = () => {
      const item = queue.shift();
      if (!item) return void w.terminate().then(done);
      w.once('message', (list) => {
        results[item[1]] = list;
        next();
      });
      w.postMessage(item[0]);
    };
    w.once('error', fail);
    next();
  })));
  const all = results.flat().map((r) => r.entry);
  const bytesOf = new Map(results.flat().map((r) => [r.entry.file, r.bytes]));
  const entries = splitAliases(all.filter((e) => e.file)).files;
  for (const { file: name } of entries) {
    const file = join(outDir, name);
    const bytes = Buffer.from(bytesOf.get(name));
    if (!verify) writeFileSync(file, bytes);
    else if (!existsSync(file) || !readFileSync(file).equals(bytes)) bad.push(name);
  }
  if (!only) {
    const text = `${JSON.stringify(manifestOf(all), null, 2)}\n`;
    const file = join(outDir, 'manifest.json');
    if (!verify) writeFileSync(file, text);
    else if (readFileSync(file, 'utf8') !== text) bad.push('manifest.json');
  }
  if (bad.length) throw new Error(`重算結果與現檔不同：${bad.join('、')}`);
  process.stdout.write(`${verify ? '逐位元組相符' : '已產生'} ${entries.length} 檔（${(entries.reduce((s, e) => s + e.bytes, 0) / 1e6).toFixed(1)} MB）\n`);
}

if (!isMainThread && workerData === 'side-rig') {
  parentPort?.on('message', (group) => parentPort?.postMessage(buildGroup(group)));
} else if (isMainThread && process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main(process.argv.slice(2));
}
