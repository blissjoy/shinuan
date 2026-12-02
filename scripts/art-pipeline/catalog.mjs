// SHINUAN-B1-01｜Phase B 測試貓（exotic flat_face）原圖規格清冊。
//
// 依 task-package §3.1 與 PHASE-B-2D-ART-PIPELINE-SPEC §5.4～§5.5／§6：
//   - 37 組原圖（既有 21 ＋ 選項 A 必備 8 ＋ 選配 8）→ 50 張入庫透明 PNG。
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

/** 全部 37 組原圖規格（順序固定，manifest 依此排序）。 */
export const RAW_SPECS = Object.freeze([
  // ---- 既有 21 組 → 31 張 ----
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
  quad('eyelid_expr__4pack__linework', 'existing', ['happy_squint', 'sleep_closed', 'angry_brow', 'sad_droopy']),
  single('nose__standard__base', 'existing', 'white_fur'),
  quad('mouth_expr__4pack__linework', 'existing', ['smile', 'blep_tongue', 'eat_open', 'grumpy_frown']),
  single('whiskers__standard__linework', 'existing', 'white_line'),
  single('body_torso__chubby__fur_base', 'existing', 'white_fur'),
  pair('arm_pair__standard__fur_base', 'existing', 'white_fur'),
  single('paw_pad__standard__base', 'existing', 'white_fur'),
  pair('leg_pair__standard__fur_base', 'existing', 'white_fur'),
  single('tail__short_bobtail__fur_base', 'existing', 'white_fur'),
  // ---- 選項 A 必備 8 組 → 11 張（#87 補圖） ----
  pair('ear_pair__small_round__linework', 'required_a', 'white_line'),
  single('eye_iris__standard__pupil_highlight', 'required_a', 'green_key'),
  single('eyelid_expr__neutral__linework', 'required_a', 'white_line'),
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
 * @type {ReadonlyArray<{ part: string, baseId: string, lineId: string }>}
 */
export const ALIGNMENT_PAIRS = Object.freeze(
  [
    ['head', 'head__flat_face__fur_base', 'head__flat_face__linework'],
    ['ear_L', 'ear_L__small_round__fur_base', 'ear_L__small_round__linework'],
    ['ear_R', 'ear_R__small_round__fur_base', 'ear_R__small_round__linework'],
    ['nose', 'nose__standard__base', 'nose__standard__linework'],
    ['body_torso', 'body_torso__chubby__fur_base', 'body_torso__chubby__linework'],
    ['arm_L', 'arm_L__standard__fur_base', 'arm_L__standard__linework'],
    ['arm_R', 'arm_R__standard__fur_base', 'arm_R__standard__linework'],
    ['leg_L', 'leg_L__standard__fur_base', 'leg_L__standard__linework'],
    ['leg_R', 'leg_R__standard__fur_base', 'leg_R__standard__linework'],
    ['tail', 'tail__short_bobtail__fur_base', 'tail__short_bobtail__linework'],
    ['chest_ruff', 'chest_ruff__fluffy__fur_base', 'chest_ruff__fluffy__linework'],
  ].map(([part, baseId, lineId]) => Object.freeze({ part, baseId, lineId })),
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
