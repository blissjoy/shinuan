// SHINUAN-B1-01｜Phase B 測試貓（exotic flat_face）原圖規格清冊。
//
// 依 task-package §3.1、PHASE-B-2D-ART-PIPELINE-SPEC §5.4～§5.5／§6 與 PO 決議第 10 條：
//   - 40 組原圖（既有 20 ＋ 選項 A 必備 12 ＋ 選配 8）→ 50 張入庫透明 PNG。
//   - eyelid_expr 5 款皆為 1.0x 獨立單件原圖（已廢止 4-pack 四宮格來源）；mouth_expr 維持 4-pack。
//   - mode：背景三分法對應之去背模式（white_fur／white_line／green_key／black_mask）。
//   - split：none（1→1）／pair（中線切左右 → `<part>_L`／`<part>_R`）／quad（2×2 象限切 4 款表情）。
//
// 本檔僅為純資料定義，不含任何 I/O。

/** 標準畫布邊長（PHASE-B-2D-ART-PIPELINE-SPEC §1）。 */
export const CANVAS_SIZE = 1024;

/** 去背模式。 */
export const MODES = Object.freeze(['white_fur', 'white_line', 'green_key', 'black_mask']);

/** 原圖分組：既有 21 組、選項 A 必備 8 組、選配 8 組。 */
export const GROUPS = Object.freeze(['existing', 'required_a', 'optional']);

/**
 * @typedef {'white_fur' | 'white_line' | 'green_key' | 'black_mask'} ArtMode
 * @typedef {'none' | 'pair' | 'quad'} ArtSplit
 * @typedef {'existing' | 'required_a' | 'optional'} ArtGroup
 * @typedef {{
 *   rawId: string,
 *   group: ArtGroup,
 *   mode: ArtMode,
 *   split: ArtSplit,
 *   outputs: string[],
 *   parts: string[],
 * }} RawSpec
 */

/**
 * @param {string} rawId
 * @param {ArtGroup} group
 * @param {ArtMode} mode
 * @returns {RawSpec}
 */
function single(rawId, group, mode) {
  const part = rawId.split('__')[0];
  return Object.freeze({ rawId, group, mode, split: 'none', outputs: Object.freeze([rawId]), parts: Object.freeze([part]) });
}

/**
 * 同畫布左右對稱雙件（`<part>_pair__<variant>__<layer>` 或 `eye_socket__<variant>__<layer>`）。
 * 影像左半 → `<part>_L`，右半 → `<part>_R`（對齊 §1 錨點：ear_L 在 x=340、ear_R 在 x=684）。
 * @param {string} rawId
 * @param {ArtGroup} group
 * @param {ArtMode} mode
 * @returns {RawSpec}
 */
function pair(rawId, group, mode) {
  const [rawPart, variant, layer] = rawId.split('__');
  const base = rawPart.replace(/_pair$/, '');
  const parts = [`${base}_L`, `${base}_R`];
  return Object.freeze({
    rawId,
    group,
    mode,
    split: 'pair',
    outputs: Object.freeze(parts.map((p) => `${p}__${variant}__${layer}`)),
    parts: Object.freeze(parts),
  });
}

/**
 * 2×2 四宮格表情包，依「左上 → 右上 → 左下 → 右下」順序對應 variants。
 * @param {string} rawId
 * @param {ArtGroup} group
 * @param {string[]} variants
 * @returns {RawSpec}
 */
function quad(rawId, group, variants) {
  const [part, , layer] = rawId.split('__');
  return Object.freeze({
    rawId,
    group,
    mode: 'white_line',
    split: 'quad',
    outputs: Object.freeze(variants.map((v) => `${part}__${v}__${layer}`)),
    parts: Object.freeze([part]),
  });
}

/** 全部 40 組原圖規格（順序固定，manifest 依此排序）。 */
export const RAW_SPECS = Object.freeze([
  // ---- 既有 20 組 → 27 張 ----
  single('ANCHOR_01_master_grayscale_cat', 'existing', 'white_fur'),
  single('head__flat_face__fur_base', 'existing', 'white_fur'),
  single('head__flat_face__linework', 'existing', 'white_line'),
  single('head__flat_face__mask_colorpoint', 'existing', 'black_mask'),
  single('head__flat_face__mask_tabby_mackerel', 'existing', 'black_mask'),
  single('head__flat_face__mask_bicolor_tuxedo', 'existing', 'black_mask'),
  single('head__flat_face__mask_calico_patch_a', 'existing', 'black_mask'),
  single('head__flat_face__mask_calico_patch_b', 'existing', 'black_mask'),
  single('head__flat_face__mask_starry_rare', 'existing', 'black_mask'),
  pair('ear_pair__small_round__fur_base', 'existing', 'white_fur'),
  pair('eye_socket__big_round__linework', 'existing', 'green_key'),
  single('eye_iris__standard__base', 'existing', 'white_fur'),
  // eyelid_expr 4-pack 已依 PO 決議第 10 條（選項 c）廢止，改由 #87 #17～#20 補 1.0x 獨立單件（見下方必備組）。
  single('nose__standard__base', 'existing', 'white_fur'),
  quad('mouth_expr__4pack__linework', 'existing', ['smile', 'blep_tongue', 'eat_open', 'grumpy_frown']),
  single('whiskers__standard__linework', 'existing', 'white_line'),
  single('body_torso__chubby__fur_base', 'existing', 'white_fur'),
  pair('arm_pair__standard__fur_base', 'existing', 'white_fur'),
  single('paw_pad__standard__base', 'existing', 'white_fur'),
  pair('leg_pair__standard__fur_base', 'existing', 'white_fur'),
  single('tail__short_bobtail__fur_base', 'existing', 'white_fur'),
  // ---- 選項 A 必備 12 組 → 15 張（#87 補圖；含 PO 決議第 10 條追加 #17～#20 眼皮單件） ----
  pair('ear_pair__small_round__linework', 'required_a', 'white_line'),
  single('eye_iris__standard__pupil_highlight', 'required_a', 'green_key'),
  single('eyelid_expr__neutral__linework', 'required_a', 'white_line'),
  single('eyelid_expr__happy_squint__linework', 'required_a', 'white_line'),
  single('eyelid_expr__sleep_closed__linework', 'required_a', 'white_line'),
  single('eyelid_expr__angry_brow__linework', 'required_a', 'white_line'),
  single('eyelid_expr__sad_droopy__linework', 'required_a', 'white_line'),
  single('nose__standard__linework', 'required_a', 'white_line'),
  single('body_torso__chubby__linework', 'required_a', 'white_line'),
  pair('arm_pair__standard__linework', 'required_a', 'white_line'),
  pair('leg_pair__standard__linework', 'required_a', 'white_line'),
  single('tail__short_bobtail__linework', 'required_a', 'white_line'),
  // ---- 選配 8 組 → 8 張（#87 補圖） ----
  single('body_torso__chubby__mask_tabby_mackerel', 'optional', 'black_mask'),
  single('body_torso__chubby__mask_bicolor_tuxedo', 'optional', 'black_mask'),
  single('body_torso__chubby__mask_calico_patch_a', 'optional', 'black_mask'),
  single('body_torso__chubby__mask_calico_patch_b', 'optional', 'black_mask'),
  single('body_torso__chubby__mask_starry_rare', 'optional', 'black_mask'),
  single('paw_pad__standard__mottle_mask', 'optional', 'black_mask'),
  single('chest_ruff__fluffy__fur_base', 'optional', 'white_fur'),
  single('chest_ruff__fluffy__linework', 'optional', 'white_line'),
]);

/** 全部入庫輸出 ID（50 張，順序固定）。 */
export const ALL_OUTPUT_IDS = Object.freeze(RAW_SPECS.flatMap((s) => s.outputs));

/**
 * 11 組輪廓對齊配對（底圖 `fur_base`／`base` ↔ `linework`），task-package §3.2 第 7 點。
 * `openSides`：關節開放無框側（PO 決議第 12 條）。空陣列 = 全封閉件，採實心剪影
 * max(bboxError, centroidError) < 1%；非空 = 關節開放件，採封閉側邊界差 < 1% ＋ 線稿覆蓋率 ≥ 99% 雙指標。
 * @type {ReadonlyArray<{ part: string, baseId: string, lineId: string, openSides: ReadonlyArray<'left' | 'top' | 'right' | 'bottom'> }>}
 */
export const ALIGNMENT_PAIRS = Object.freeze(
  /** @type {Array<[string, string, string, Array<'left' | 'top' | 'right' | 'bottom'>]>} */ ([
    ['head', 'head__flat_face__fur_base', 'head__flat_face__linework', []],
    ['ear_L', 'ear_L__small_round__fur_base', 'ear_L__small_round__linework', ['bottom', 'right']],
    ['ear_R', 'ear_R__small_round__fur_base', 'ear_R__small_round__linework', ['bottom', 'left']],
    ['nose', 'nose__standard__base', 'nose__standard__linework', []],
    ['body_torso', 'body_torso__chubby__fur_base', 'body_torso__chubby__linework', ['top']],
    ['arm_L', 'arm_L__standard__fur_base', 'arm_L__standard__linework', ['top']],
    ['arm_R', 'arm_R__standard__fur_base', 'arm_R__standard__linework', ['top']],
    ['leg_L', 'leg_L__standard__fur_base', 'leg_L__standard__linework', ['top']],
    ['leg_R', 'leg_R__standard__fur_base', 'leg_R__standard__linework', ['top']],
    ['tail', 'tail__short_bobtail__fur_base', 'tail__short_bobtail__linework', ['left']],
    ['chest_ruff', 'chest_ruff__fluffy__fur_base', 'chest_ruff__fluffy__linework', ['top']],
  ]).map(([part, baseId, lineId, openSides]) => Object.freeze({ part, baseId, lineId, openSides: Object.freeze(openSides) })),
);

/** 入庫檔名規則：`<part_id>__<variant_id>__<layer>.png`（ANCHOR_01 例外）。 */
export const OUTPUT_NAME_PATTERN = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*(?:_[LR])?__[a-z0-9]+(?:_[a-z0-9]+)*__[a-z0-9]+(?:_[a-z0-9]+)*$/;
export const ANCHOR_OUTPUT_ID = 'ANCHOR_01_master_grayscale_cat';

/**
 * @param {string} outputId
 * @returns {boolean}
 */
export function isValidOutputName(outputId) {
  return outputId === ANCHOR_OUTPUT_ID || OUTPUT_NAME_PATTERN.test(outputId);
}

/**
 * 灰階底圖層（須 S=0 且 L∈[148,240]）：`fur_base`、`base` 與 ANCHOR_01。
 * @param {string} outputId
 * @returns {boolean}
 */
export function isGrayscaleLayer(outputId) {
  if (outputId === ANCHOR_OUTPUT_ID) return true;
  const layer = outputId.split('__')[2];
  return layer === 'fur_base' || layer === 'base';
}

/**
 * @param {string} outputId
 * @returns {RawSpec | undefined}
 */
export function specForOutput(outputId) {
  return RAW_SPECS.find((s) => s.outputs.includes(outputId));
}

// ---------------------------------------------------------------------------
// §1 錨點契約（PO 決議第 8 條：contentBBox／targetAnchor 單一座標真相）
// ---------------------------------------------------------------------------

/** PHASE-B-2D-ART-PIPELINE-SPEC §1「統一錨點基準框」原文座標（1024×1024 畫布）。 */
export const SECTION1_ANCHORS = Object.freeze({
  pelvis: Object.freeze({ x: 512, y: 690 }),
  neck: Object.freeze({ x: 512, y: 520 }),
  ear_root_L: Object.freeze({ x: 340, y: 225 }),
  ear_root_R: Object.freeze({ x: 684, y: 225 }),
  eye_center_L: Object.freeze({ x: 418, y: 395 }),
  eye_center_R: Object.freeze({ x: 606, y: 395 }),
  nose_mouth_center: Object.freeze({ x: 512, y: 445 }),
  tail_root: Object.freeze({ x: 675, y: 765 }),
});

/**
 * @typedef {keyof typeof SECTION1_ANCHORS | 'eye_center_mid'} AnchorName
 * @typedef {'section1' | 'section1_midpoint' | 'section1_parent_bone'} AnchorBasis
 * @typedef {'in_place' | 'closeup' | 'aligned'} AnchorPlacement
 * @typedef {{
 *   name: AnchorName, x: number, y: number,
 *   basis: AnchorBasis, placement: AnchorPlacement,
 *   mirror?: { name: AnchorName, x: number, y: number },
 * }} TargetAnchor
 */

/**
 * 零件 → §1 錨點對照：
 *   - basis `section1`：§1 原文直接列出之錨點；
 *   - basis `section1_midpoint`：§1 左右眼眶中心之中點（eyelid_expr 為雙眼成對線稿）；
 *   - basis `section1_parent_bone`：§1 未列之零件，取 §4.1 骨架樹中最近且具 §1 座標之祖先骨（pelvis）。
 *   - placement `in_place`：維持原圖畫布位置；`closeup`：高解析特寫件（不縮小，畫布中心為件內樞軸）；
 *     `aligned`：管線已依方案一平移定位（mouth_expr → §1 (512, 445)）。
 *     eyelid_expr 為鎖定 eye_socket 繪製之 1.0x 單件，維持原生座標（`in_place`），由 verify 檢核套合。
 * @type {Readonly<Record<string, readonly [AnchorName, AnchorBasis, AnchorPlacement, AnchorName?]>>}
 */
const PART_ANCHOR_TABLE = Object.freeze({
  ANCHOR_01_master_grayscale_cat: ['pelvis', 'section1', 'in_place'],
  head: ['neck', 'section1', 'in_place'],
  ear_L: ['ear_root_L', 'section1', 'in_place'],
  ear_R: ['ear_root_R', 'section1', 'in_place'],
  eye_socket_L: ['eye_center_L', 'section1', 'in_place'],
  eye_socket_R: ['eye_center_R', 'section1', 'in_place'],
  eye_iris: ['eye_center_L', 'section1', 'closeup', 'eye_center_R'],
  eyelid_expr: ['eye_center_mid', 'section1_midpoint', 'in_place'],
  nose: ['nose_mouth_center', 'section1', 'closeup'],
  mouth_expr: ['nose_mouth_center', 'section1', 'aligned'],
  whiskers: ['nose_mouth_center', 'section1', 'in_place'],
  body_torso: ['pelvis', 'section1', 'in_place'],
  chest_ruff: ['pelvis', 'section1_parent_bone', 'in_place'],
  arm_L: ['pelvis', 'section1_parent_bone', 'in_place'],
  arm_R: ['pelvis', 'section1_parent_bone', 'in_place'],
  paw_pad: ['pelvis', 'section1_parent_bone', 'closeup'],
  leg_L: ['pelvis', 'section1_parent_bone', 'in_place'],
  leg_R: ['pelvis', 'section1_parent_bone', 'in_place'],
  tail: ['tail_root', 'section1', 'in_place'],
});

/** @param {AnchorName} name @returns {{ x: number, y: number }} */
function anchorPoint(name) {
  if (name === 'eye_center_mid') {
    const l = SECTION1_ANCHORS.eye_center_L, r = SECTION1_ANCHORS.eye_center_R;
    return { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 };
  }
  return SECTION1_ANCHORS[name];
}

/**
 * 輸出 ID → targetAnchor（manifest 欄位，供 B1-02／B2-01 消費）。
 * @param {string} outputId
 * @returns {TargetAnchor}
 */
export function targetAnchorFor(outputId) {
  const part = outputId === ANCHOR_OUTPUT_ID ? ANCHOR_OUTPUT_ID : outputId.split('__')[0];
  const row = PART_ANCHOR_TABLE[part];
  if (!row) throw new Error(`${outputId}: 零件 ${part} 無 §1 錨點對照`);
  const [name, basis, placement, mirror] = row;
  const p = anchorPoint(name);
  /** @type {TargetAnchor} */
  const out = { name, x: p.x, y: p.y, basis, placement };
  if (mirror) out.mirror = { name: mirror, ...anchorPoint(mirror) };
  return out;
}

/** eyelid_expr 套合參考：eye_socket 左右件（內容框聯集）。 */
export const EYE_SOCKET_OUTPUT_IDS = Object.freeze(['eye_socket_L__big_round__linework', 'eye_socket_R__big_round__linework']);

/**
 * @typedef {{ rule: 'eye_socket_fit' } | { rule: 'anchor', anchor: AnchorName, x: number, y: number }} PlacementRule
 */

/**
 * 定位規則（PO 決議第 8、10 條）：
 *   - `eyelid_expr` 5 款：1.0x 獨立單件，維持 eye_socket 原生座標不平移（`eye_socket_fit`），
 *     由 process／verify 檢核與 eye_socket_L/R 之水平中心與寬度尺度套合；
 *   - `mouth_expr` 4 款：內容框中心整數平移 → §1 鼻嘴中心 (512, 445)；
 *   - 其餘：無（維持原位）。
 * @param {string} outputId
 * @returns {PlacementRule | null}
 */
export function placementRuleFor(outputId) {
  const part = outputId.split('__')[0];
  if (part === 'eyelid_expr') return { rule: 'eye_socket_fit' };
  if (part === 'mouth_expr') return { rule: 'anchor', anchor: 'nose_mouth_center', ...SECTION1_ANCHORS.nose_mouth_center };
  return null;
}

/**
 * 解析 `--only <partOrId>`：可接受原圖 ID、輸出 ID、零件 ID（含 `_L`／`_R`／`_pair`）。
 * @param {string} key
 * @returns {RawSpec[]}
 */
export function resolveOnly(key) {
  const k = String(key).trim().replace(/\.(png|jpe?g)$/i, '');
  if (!k) return [];
  return RAW_SPECS.filter(
    (s) =>
      s.rawId === k ||
      s.outputs.includes(k) ||
      s.parts.includes(k) ||
      s.rawId.split('__')[0] === k,
  );
}
