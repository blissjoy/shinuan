// SHINUAN-B1-01｜後製流程（process）與資產清冊驗證（verify）。

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import {
  ALIGN_MAX_ERROR,
  ALIGN_OPEN_CONTAINMENT_MIN,
  ALIGN_OPEN_DILATE_PX,
  FUR_L_MAX,
  FUR_L_MIN,
  LINE_NOISE_CORE_ALPHA,
  LINE_NOISE_MIN_PIXELS,
  alignContentCenter,
  applyMode,
  applySplit,
  bboxCenter,
  computeStats,
  contentBBox,
  measureAlignment,
  measureOpenAlignment,
  normalizeRawSize,
  unionBBox,
} from './algorithms.mjs';
import {
  ALIGNMENT_PAIRS,
  ALL_OUTPUT_IDS,
  CANVAS_SIZE,
  EYE_SOCKET_OUTPUT_IDS,
  RAW_SPECS,
  SECTION1_ANCHORS,
  isGrayscaleLayer,
  isValidOutputName,
  placementRuleFor,
  resolveOnly,
  specForOutput,
  targetAnchorFor,
} from './catalog.mjs';
import { decodeImage, findRawFile, readImageFile, readPngHeader, sha256, writePngFile } from './image-io.mjs';

export const PIPELINE_VERSION = 'shinuan-art-pipeline/v2';
export const MANIFEST_FILE = 'manifest.json';
export const MANIFEST_SCHEMA_VERSION = 2;
/** 方案一定位驗證容差（px）：整數平移之中心殘差 ≤ 0.5px，取 1px 為驗收上限。 */
export const PLACEMENT_TOLERANCE_PX = 1;
/** eyelid_expr 1.0x 同尺度套合：眼皮內容框寬度 / eye_socket_L/R 聯集寬度之容許區間（Manager 提案值，待 PO 確認）。 */
export const EYELID_FIT_SCALE_MIN = 0.8;
export const EYELID_FIT_SCALE_MAX = 1.25;

/**
 * @typedef {import('./algorithms.mjs').RgbaImage} RgbaImage
 * @typedef {import('./algorithms.mjs').BBox} BBox
 * @typedef {import('./catalog.mjs').RawSpec} RawSpec
 * @typedef {{
 *   rule: 'none' | 'eye_socket_fit' | 'anchor',
 *   reference: { x: number, y: number } | null,
 *   offset: { dx: number, dy: number },
 * }} ManifestPlacement
 * @typedef {{
 *   id: string, file: string, sha256: string, bytes: number,
 *   width: number, height: number, bitDepth: number, colorType: number,
 *   part: string, variant: string, layer: string,
 *   contentBBox: BBox | null,
 *   targetAnchor: import('./catalog.mjs').TargetAnchor,
 *   placement: ManifestPlacement,
 *   source: {
 *     rawId: string, rawFile: string, rawSha256: string, rawFormat: string,
 *     rawWidth: number, rawHeight: number, resampled: boolean,
 *     group: string, mode: string, split: string, index: number,
 *   },
 *   stats: import('./algorithms.mjs').ImageStats,
 * }} ManifestAsset
 * @typedef {{
 *   part: string, baseId: string, lineId: string,
 *   method: 'closed_silhouette' | 'open_joint',
 *   openSides: string[],
 *   status: 'pass' | 'fail' | 'skipped_missing',
 *   bboxError: number | null, centroidError: number | null,
 *   closedSideError: number | null, containment: number | null,
 *   error: number | null,
 * }} ManifestAlignment
 * @typedef {{
 *   schemaVersion: number, task: string, pipelineVersion: string,
 *   canvas: { width: number, height: number, format: string },
 *   thresholds: Record<string, number>,
 *   anchors: Record<string, { x: number, y: number }>,
 *   catalog: { rawSpecs: number, outputs: number },
 *   complete: boolean, presentOutputs: number, missingOutputs: string[],
 *   assets: ManifestAsset[], alignment: ManifestAlignment[],
 * }} Manifest
 */

/** @param {string} id */
function splitId(id) {
  const [part, variant = '', layer = ''] = id.split('__');
  return { part, variant, layer };
}

/** @param {number} v */
function round6(v) {
  return Math.round(v * 1e6) / 1e6;
}

/**
 * @param {string} outDir
 * @returns {Manifest | null}
 */
export function readManifest(outDir) {
  const p = join(outDir, MANIFEST_FILE);
  if (!existsSync(p)) return null;
  return JSON.parse(readFileSync(p, 'utf8'));
}

/**
 * 依磁碟上已存在之資產重新量測輪廓對齊。
 * - 全封閉件（openSides 為空，`closed_silhouette`）：實心剪影 max(bboxError, centroidError) < 1%；`error` 即該值。
 * - 關節開放件（`open_joint`，PO 決議第 12 條）：封閉側邊界差 closedSideError < 1% 且線稿覆蓋率
 *   containment ≥ ALIGN_OPEN_CONTAINMENT_MIN；`error` = closedSideError，bboxError／centroidError 不適用（null）。
 * @param {string} outDir
 * @param {Set<string>} present
 * @returns {ManifestAlignment[]}
 */
export function computeAlignment(outDir, present) {
  return ALIGNMENT_PAIRS.map(({ part, baseId, lineId, openSides }) => {
    const method = openSides.length > 0 ? 'open_joint' : 'closed_silhouette';
    const head = { part, baseId, lineId, method, openSides: [...openSides] };
    if (!present.has(baseId) || !present.has(lineId)) {
      return { ...head, status: 'skipped_missing', bboxError: null, centroidError: null, closedSideError: null, containment: null, error: null };
    }
    const base = decodeImage(readFileSync(join(outDir, `${baseId}.png`)));
    const line = decodeImage(readFileSync(join(outDir, `${lineId}.png`)));
    if (method === 'open_joint') {
      const r = measureOpenAlignment(base, line, openSides);
      return {
        ...head,
        status: r.pass ? 'pass' : 'fail',
        bboxError: null,
        centroidError: null,
        closedSideError: round6(r.closedSideError),
        containment: round6(r.containment),
        error: round6(r.closedSideError),
      };
    }
    const r = measureAlignment(base, line);
    return {
      ...head,
      status: r.pass ? 'pass' : 'fail',
      bboxError: round6(r.bboxError),
      centroidError: round6(r.centroidError),
      closedSideError: null,
      containment: null,
      error: round6(r.error),
    };
  });
}

/**
 * 輪廓對齊未通過之說明文字（process／verify／CLI 共用）。
 * @param {ManifestAlignment} a
 * @returns {string}
 */
export function describeAlignment(a) {
  if (a.status === 'skipped_missing') return `輪廓對齊 ${a.part}: 缺件`;
  const pct = (/** @type {number | null} */ v) => `${((v ?? 1) * 100).toFixed(3)}%`;
  if (a.method === 'open_joint') {
    return `輪廓對齊 ${a.part}（開放側 ${a.openSides.join('/')}）: 封閉側誤差 ${pct(a.closedSideError)}（須 < ${ALIGN_MAX_ERROR * 100}%）、線稿覆蓋率 ${pct(a.containment)}（須 ≥ ${ALIGN_OPEN_CONTAINMENT_MIN * 100}%，容差帶 ${ALIGN_OPEN_DILATE_PX}px）`;
  }
  return `輪廓對齊 ${a.part}: 誤差 ${pct(a.error)}（須 < ${ALIGN_MAX_ERROR * 100}%）`;
}

/**
 * 單張輸出之品質問題清單（空陣列 = 合格）。
 * @param {string} id
 * @param {import('./algorithms.mjs').ImageStats} s
 * @returns {string[]}
 */
export function qualityIssues(id, s) {
  /** @type {string[]} */
  const issues = [];
  if (s.width !== CANVAS_SIZE || s.height !== CANVAS_SIZE) issues.push(`${id}: 尺寸 ${s.width}×${s.height} ≠ ${CANVAS_SIZE}×${CANVAS_SIZE}`);
  if (s.nonTransparentPixels === 0) issues.push(`${id}: 空圖（無任何非透明像素）`);
  if (s.cornerAlpha.some((a) => a !== 0)) issues.push(`${id}: 四角 Alpha ≠ 0（${s.cornerAlpha.join(',')}）`);
  if (s.residualGreenPixels !== 0) issues.push(`${id}: 殘綠像素 ${s.residualGreenPixels} ≠ 0`);
  if (isGrayscaleLayer(id)) {
    if (s.maxChromaFg !== 0) issues.push(`${id}: 灰階層 maxChromaFg ${s.maxChromaFg} ≠ 0`);
    if (s.minLumaFg !== null && s.maxLumaFg !== null && (s.minLumaFg < FUR_L_MIN || s.maxLumaFg > FUR_L_MAX)) {
      issues.push(`${id}: 灰階層亮度 [${s.minLumaFg}, ${s.maxLumaFg}] 超出 [${FUR_L_MIN}, ${FUR_L_MAX}]`);
    }
  }
  return issues;
}

/**
 * 定位／套合檢核（process 與 verify 共用；輸入為各輸出之 contentBBox）：
 *   - eyelid_expr（eye_socket_fit，原生座標不平移）：與 eye_socket_L/R 內容框聯集比較，
 *     水平中心差 ≤ 畫布 1%、寬度比 ∈ [EYELID_FIT_SCALE_MIN, EYELID_FIT_SCALE_MAX]（1.0x 同尺度）、
 *     垂直中心落於 eye_socket 聯集上下界內；
 *   - mouth_expr（anchor）：內容框中心與 §1 (512, 445) 差 ≤ PLACEMENT_TOLERANCE_PX。
 * eye_socket 缺件時 eyelid 檢核記為問題（無法驗證套合）。
 * @param {Map<string, BBox>} boxes
 * @returns {string[]}
 */
export function placementIssues(boxes) {
  /** @type {string[]} */
  const issues = [];
  const sb = EYE_SOCKET_OUTPUT_IDS.map((id) => boxes.get(id));
  const socket = sb[0] && sb[1] ? unionBBox(sb[0], sb[1]) : null;
  for (const [id, box] of boxes) {
    const rule = placementRuleFor(id);
    if (!rule) continue;
    const c = bboxCenter(box);
    if (rule.rule === 'anchor') {
      const d = Math.max(Math.abs(c.x - rule.x), Math.abs(c.y - rule.y));
      if (d > PLACEMENT_TOLERANCE_PX) {
        issues.push(`${id}: 方案一定位偏差 ${d}px > ${PLACEMENT_TOLERANCE_PX}px（中心 (${c.x}, ${c.y}) ≠ 目標 (${rule.x}, ${rule.y})）`);
      }
      continue;
    }
    if (!socket) {
      issues.push(`${id}: 缺 eye_socket_L/R，無法驗證眼皮套合`);
      continue;
    }
    const sc = bboxCenter(socket);
    const dx = Math.abs(c.x - sc.x);
    if (dx > ALIGN_MAX_ERROR * CANVAS_SIZE) {
      issues.push(`${id}: 眼皮與 eye_socket 水平中心差 ${dx}px > ${ALIGN_MAX_ERROR * CANVAS_SIZE}px（畫布 1%）`);
    }
    const ratio = round6(box.width / socket.width);
    if (ratio < EYELID_FIT_SCALE_MIN || ratio > EYELID_FIT_SCALE_MAX) {
      issues.push(`${id}: 眼皮寬度 / eye_socket 寬度 = ${ratio}，超出 1.0x 同尺度容許 [${EYELID_FIT_SCALE_MIN}, ${EYELID_FIT_SCALE_MAX}]`);
    }
    if (c.y < socket.y || c.y > socket.y + socket.height) {
      issues.push(`${id}: 眼皮垂直中心 y=${c.y} 不在 eye_socket 範圍 [${socket.y}, ${socket.y + socket.height}]`);
    }
  }
  return issues;
}

/**
 * @typedef {{ image: RgbaImage, placement: ManifestPlacement }} ProcessedOutput
 */

/**
 * 處理單一原圖規格，回傳各輸出影像與定位紀錄（不寫檔）：
 * 尺寸正規化（> 1024 正方形降採樣）→ 去背模式 → 切分 → mouth_expr 定位平移（eyelid_expr 維持原生座標）。
 * @param {RawSpec} spec
 * @param {RgbaImage} raw
 * @returns {ProcessedOutput[]}
 */
export function processRawImage(spec, raw) {
  let normalized;
  try {
    normalized = normalizeRawSize(raw, CANVAS_SIZE).image;
  } catch (e) {
    throw new Error(`${spec.rawId}: ${/** @type {Error} */ (e).message}`);
  }
  const outs = applySplit(spec.split, applyMode(spec.mode, normalized));
  if (outs.length !== spec.outputs.length) throw new Error(`${spec.rawId}: 切分數量 ${outs.length} ≠ ${spec.outputs.length}`);
  return outs.map((img, index) => {
    const id = spec.outputs[index];
    const rule = placementRuleFor(id);
    if (!rule) return { image: img, placement: { rule: 'none', reference: null, offset: { dx: 0, dy: 0 } } };
    if (rule.rule === 'eye_socket_fit') {
      return { image: img, placement: { rule: rule.rule, reference: null, offset: { dx: 0, dy: 0 } } };
    }
    const reference = { x: rule.x, y: rule.y };
    let aligned;
    try {
      aligned = alignContentCenter(img, reference);
    } catch (e) {
      throw new Error(`${id}: ${/** @type {Error} */ (e).message}`);
    }
    return { image: aligned.image, placement: { rule: rule.rule, reference, offset: { dx: aligned.dx, dy: aligned.dy } } };
  });
}

/**
 * @typedef {{
 *   rawDir: string,
 *   outDir: string,
 *   allowPartial?: boolean,
 *   only?: string[],
 *   exclude?: string[],
 *   log?: (msg: string) => void,
 * }} ProcessOptions
 * @typedef {{
 *   ok: boolean,
 *   processedRaw: string[],
 *   writtenOutputs: string[],
 *   missingRaw: string[],
 *   excludedRaw: string[],
 *   issues: string[],
 *   manifest: Manifest,
 * }} ProcessResult
 */

/**
 * @param {string[]} keys
 * @param {string} flag
 * @returns {Set<RawSpec>}
 */
function resolveKeys(keys, flag) {
  /** @type {Set<RawSpec>} */
  const set = new Set();
  for (const k of keys) {
    const found = resolveOnly(k);
    if (found.length === 0) throw new Error(`${flag} ${k}：清冊中找不到對應零件／原圖／輸出 ID`);
    for (const s of found) set.add(s);
  }
  return set;
}

/**
 * 執行後製：讀 raw → 去背／校準 → 切分 → 寫入 1024×1024 RGBA PNG → 更新 manifest.json。
 * - 預設嚴格完整模式：任一原圖缺件即中止且不寫入任何檔案。
 * - `allowPartial`：略過缺件原圖（階段 1）。
 * - `only`：僅重跑指定零件／原圖／輸出，其他 manifest 條目原樣保留（增量重跑）。
 * @param {ProcessOptions} opts
 * @returns {ProcessResult}
 */
export function processAssets(opts) {
  const log = opts.log ?? (() => {});
  const onlyKeys = (opts.only ?? []).filter((k) => String(k).trim() !== '');
  const excludeKeys = (opts.exclude ?? []).filter((k) => String(k).trim() !== '');
  if (excludeKeys.length > 0 && onlyKeys.length === 0 && !opts.allowPartial) {
    throw new Error('--exclude 僅能搭配 --allow-partial 或 --only 使用（嚴格完整模式不得排除任何原圖）');
  }
  const excluded = resolveKeys(excludeKeys, '--exclude');
  /** @type {RawSpec[]} */
  let specs;
  if (onlyKeys.length > 0) {
    const set = resolveKeys(onlyKeys, '--only');
    specs = RAW_SPECS.filter((s) => set.has(s));
  } else {
    specs = [...RAW_SPECS];
  }
  const excludedRaw = specs.filter((s) => excluded.has(s)).map((s) => s.rawId);
  specs = specs.filter((s) => !excluded.has(s));

  /** @type {{ spec: RawSpec, file: string }[]} */
  const jobs = [];
  /** @type {string[]} */
  const missingRaw = [];
  for (const spec of specs) {
    const file = findRawFile(opts.rawDir, spec.rawId);
    if (file) jobs.push({ spec, file });
    else missingRaw.push(spec.rawId);
  }
  if (onlyKeys.length > 0) {
    // --only：每個指定鍵至少須命中 1 組現存原圖；同零件下尚未補圖之其他圖層僅列為略過（不影響既有條目）。
    const present = new Set(jobs.map((j) => j.spec));
    const dead = onlyKeys.filter((k) => !resolveOnly(k).some((s) => present.has(s)));
    if (dead.length > 0) {
      throw new Error(`原圖缺件：--only ${dead.join(', ')} 指定件於原圖目錄中無任何對應原圖`);
    }
  } else if (missingRaw.length > 0 && !opts.allowPartial) {
    throw new Error(`原圖缺件 ${missingRaw.length} 組（嚴格完整模式；階段性執行請加 --allow-partial）：\n  - ${missingRaw.join('\n  - ')}`);
  }

  mkdirSync(opts.outDir, { recursive: true });
  const previous = onlyKeys.length > 0 ? readManifest(opts.outDir) : null;
  /** @type {Map<string, ManifestAsset>} */
  const entries = new Map();
  if (previous) for (const a of previous.assets) entries.set(a.id, a);

  /** @type {string[]} */
  const issues = [];
  /** @type {string[]} */
  const writtenOutputs = [];
  for (const { spec, file } of jobs) {
    const { image, sha256: rawSha, format } = readImageFile(file);
    const outs = processRawImage(spec, image);
    const resampled = image.width !== CANVAS_SIZE || image.height !== CANVAS_SIZE;
    outs.forEach(({ image: img, placement }, index) => {
      const id = spec.outputs[index];
      const bytes = writePngFile(join(opts.outDir, `${id}.png`), img);
      const header = readPngHeader(bytes);
      const stats = computeStats(img);
      issues.push(...qualityIssues(id, stats));
      entries.set(id, {
        id,
        file: `${id}.png`,
        sha256: sha256(bytes),
        bytes: bytes.length,
        width: img.width,
        height: img.height,
        bitDepth: header?.bitDepth ?? 0,
        colorType: header?.colorType ?? 0,
        ...splitId(id),
        contentBBox: contentBBox(img),
        targetAnchor: targetAnchorFor(id),
        placement,
        source: {
          rawId: spec.rawId,
          rawFile: basename(file),
          rawSha256: rawSha,
          rawFormat: format,
          rawWidth: image.width,
          rawHeight: image.height,
          resampled,
          group: spec.group,
          mode: spec.mode,
          split: spec.split,
          index,
        },
        stats,
      });
      writtenOutputs.push(id);
    });
    const ext = basename(file).split('.').pop()?.toLowerCase();
    const extFormat = ext === 'png' ? 'png' : 'jpeg';
    const notes = [
      resampled ? `${image.width}×${image.height} → ${CANVAS_SIZE}×${CANVAS_SIZE} 降採樣` : '',
      extFormat !== format ? `副檔名與實際格式不符（實為 ${format.toUpperCase()}，已依 Magic Bytes 解碼）` : '',
    ].filter(Boolean);
    log(`✔ ${basename(file)} → ${spec.outputs.join(', ')}${notes.length ? `（${notes.join('；')}）` : ''}`);
  }
  if (excludedRaw.length > 0) log(`⚠ 依 --exclude 排除 ${excludedRaw.length} 組：${excludedRaw.join(', ')}`);

  const assets = ALL_OUTPUT_IDS.filter((id) => entries.has(id)).map((id) => /** @type {ManifestAsset} */ (entries.get(id)));
  const present = new Set(assets.map((a) => a.id));
  const alignment = computeAlignment(opts.outDir, present);
  for (const a of alignment) {
    if (a.status === 'fail') issues.push(describeAlignment(a));
  }
  /** @type {Map<string, BBox>} */
  const placedBoxes = new Map();
  for (const a of assets) if (a.contentBBox) placedBoxes.set(a.id, a.contentBBox);
  issues.push(...placementIssues(placedBoxes));
  /** @type {Manifest} */
  const manifest = {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    task: 'SHINUAN-B1-01',
    pipelineVersion: PIPELINE_VERSION,
    canvas: { width: CANVAS_SIZE, height: CANVAS_SIZE, format: 'PNG RGBA 8-bit (colorType 6), sRGB, non-premultiplied' },
    thresholds: {
      furLumaMin: FUR_L_MIN,
      furLumaMax: FUR_L_MAX,
      alignmentMaxError: ALIGN_MAX_ERROR,
      alignmentOpenContainmentMin: ALIGN_OPEN_CONTAINMENT_MIN,
      alignmentOpenDilatePx: ALIGN_OPEN_DILATE_PX,
      placementTolerancePx: PLACEMENT_TOLERANCE_PX,
      eyelidFitScaleMin: EYELID_FIT_SCALE_MIN,
      eyelidFitScaleMax: EYELID_FIT_SCALE_MAX,
      lineNoiseCoreAlpha: LINE_NOISE_CORE_ALPHA,
      lineNoiseMinPixels: LINE_NOISE_MIN_PIXELS,
    },
    anchors: SECTION1_ANCHORS,
    catalog: { rawSpecs: RAW_SPECS.length, outputs: ALL_OUTPUT_IDS.length },
    complete: assets.length === ALL_OUTPUT_IDS.length,
    presentOutputs: assets.length,
    missingOutputs: ALL_OUTPUT_IDS.filter((id) => !present.has(id)),
    assets,
    alignment,
  };
  writeFileSync(join(opts.outDir, MANIFEST_FILE), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  return {
    ok: issues.length === 0,
    processedRaw: jobs.map((j) => j.spec.rawId),
    writtenOutputs,
    missingRaw,
    excludedRaw,
    issues,
    manifest,
  };
}

/**
 * @typedef {{ allowPartial?: boolean, expectCount?: number }} VerifyOptions
 * @typedef {{ ok: boolean, errors: string[], checkedAssets: number, alignment: ManifestAlignment[], complete: boolean }} VerifyResult
 */

/**
 * 資產清冊驗證（不信任 manifest 內數值，一律自磁碟重新解碼與量測）。
 * 嚴格完整模式：50 張全數到位且 11 組輪廓對齊全數 < 1%；`allowPartial` 僅驗已入庫子集。
 * @param {string} outDir
 * @param {VerifyOptions} [opts]
 * @returns {VerifyResult}
 */
export function verifyAssets(outDir, opts = {}) {
  /** @type {string[]} */
  const errors = [];
  const manifest = readManifest(outDir);
  if (!manifest) {
    return { ok: false, errors: [`找不到 ${join(outDir, MANIFEST_FILE)}`], checkedAssets: 0, alignment: [], complete: false };
  }
  if (manifest.schemaVersion !== MANIFEST_SCHEMA_VERSION) errors.push(`manifest schemaVersion ${manifest.schemaVersion} ≠ ${MANIFEST_SCHEMA_VERSION}`);
  if (manifest.catalog?.rawSpecs !== RAW_SPECS.length || manifest.catalog?.outputs !== ALL_OUTPUT_IDS.length) {
    errors.push(`manifest catalog 與清冊不符（應為 ${RAW_SPECS.length} 組原圖 → ${ALL_OUTPUT_IDS.length} 張）`);
  }

  if (JSON.stringify(manifest.anchors) !== JSON.stringify(SECTION1_ANCHORS)) errors.push('manifest.anchors 與 §1 錨點基準框不符');

  const seen = new Set();
  /** @type {Map<string, BBox>} 自磁碟重算之 contentBBox */
  const boxes = new Map();
  for (const a of manifest.assets) {
    if (seen.has(a.id)) errors.push(`${a.id}: manifest 重複條目`);
    seen.add(a.id);
    if (!ALL_OUTPUT_IDS.includes(a.id)) errors.push(`${a.id}: 不在 50 張清冊內`);
    if (!isValidOutputName(a.id)) errors.push(`${a.id}: 檔名不符 <part_id>__<variant_id>__<layer>.png`);
    if (a.file !== `${a.id}.png`) errors.push(`${a.id}: file 欄位 ${a.file} 不符`);
    const spec = specForOutput(a.id);
    if (spec && (a.source?.rawId !== spec.rawId || a.source?.mode !== spec.mode)) errors.push(`${a.id}: 來源原圖／模式與清冊不符`);
    if (ALL_OUTPUT_IDS.includes(a.id)) {
      if (JSON.stringify(a.targetAnchor) !== JSON.stringify(targetAnchorFor(a.id))) errors.push(`${a.id}: targetAnchor 與 §1 錨點對照不符`);
      const rule = placementRuleFor(a.id);
      if ((a.placement?.rule ?? null) !== (rule ? rule.rule : 'none')) errors.push(`${a.id}: placement.rule 與方案一定位規則不符`);
    }
    const p = join(outDir, a.file);
    if (!existsSync(p)) {
      errors.push(`${a.id}: 檔案不存在`);
      continue;
    }
    const bytes = readFileSync(p);
    if (sha256(bytes) !== a.sha256) errors.push(`${a.id}: SHA-256 與 manifest 不符`);
    const header = readPngHeader(bytes);
    if (!header || header.colorType !== 6 || header.bitDepth !== 8) errors.push(`${a.id}: 非 32-bit RGBA PNG（colorType 6／bitDepth 8）`);
    const img = decodeImage(bytes);
    errors.push(...qualityIssues(a.id, computeStats(img)));
    const box = contentBBox(img);
    if (box) boxes.set(a.id, box);
    if (JSON.stringify(a.contentBBox ?? null) !== JSON.stringify(box)) {
      errors.push(`${a.id}: contentBBox ${JSON.stringify(a.contentBBox ?? null)} 與重新量測 ${JSON.stringify(box)} 不符`);
    }
  }

  // 定位／套合：eyelid_expr 與 eye_socket_L/R 1.0x 同尺度套合；mouth_expr 中心 = §1 (512, 445)。
  errors.push(...placementIssues(boxes));

  const pngOnDisk = existsSync(outDir) ? readdirSync(outDir).filter((f) => f.toLowerCase().endsWith('.png')) : [];
  for (const f of pngOnDisk) if (!seen.has(f.replace(/\.png$/i, ''))) errors.push(`${f}: 未列於 manifest 之多餘檔案`);

  const complete = ALL_OUTPUT_IDS.every((id) => seen.has(id));
  if (manifest.complete !== complete) errors.push(`manifest.complete=${manifest.complete} 與實際 ${complete} 不符`);
  if (manifest.presentOutputs !== manifest.assets.length) errors.push('manifest.presentOutputs 與 assets 數量不符');
  if (!opts.allowPartial && !complete) {
    errors.push(`嚴格完整模式：缺 ${ALL_OUTPUT_IDS.length - seen.size} 張（${ALL_OUTPUT_IDS.filter((id) => !seen.has(id)).join(', ')}）`);
  }
  if (opts.expectCount !== undefined && manifest.assets.length !== opts.expectCount) {
    errors.push(`入庫張數 ${manifest.assets.length} ≠ 預期 ${opts.expectCount}`);
  }

  const alignment = computeAlignment(outDir, new Set([...seen].filter((id) => existsSync(join(outDir, `${id}.png`)))));
  for (const a of alignment) {
    if (a.status === 'fail') errors.push(describeAlignment(a));
    if (a.status === 'skipped_missing' && !opts.allowPartial) errors.push(`輪廓對齊 ${a.part}: 缺件無法檢核（嚴格完整模式）`);
    const recorded = manifest.alignment?.find((m) => m.part === a.part);
    if (
      !recorded ||
      recorded.status !== a.status ||
      recorded.method !== a.method ||
      recorded.error !== a.error ||
      recorded.containment !== a.containment ||
      JSON.stringify(recorded.openSides) !== JSON.stringify(a.openSides)
    ) {
      errors.push(`輪廓對齊 ${a.part}: manifest 紀錄與重新量測不一致`);
    }
  }

  return { ok: errors.length === 0, errors, checkedAssets: manifest.assets.length, alignment, complete };
}
