// SHINUAN-B1-01｜後製流程（process）與資產清冊驗證（verify）。

import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import {
  ALIGN_MAX_ERROR,
  FUR_L_MAX,
  FUR_L_MIN,
  applyMode,
  applySplit,
  computeStats,
  measureAlignment,
} from './algorithms.mjs';
import {
  ALIGNMENT_PAIRS,
  ALL_OUTPUT_IDS,
  CANVAS_SIZE,
  RAW_SPECS,
  isGrayscaleLayer,
  isValidOutputName,
  resolveOnly,
  specForOutput,
} from './catalog.mjs';
import { decodeImage, findRawFile, readImageFile, readPngHeader, sha256, writePngFile } from './image-io.mjs';

export const PIPELINE_VERSION = 'shinuan-art-pipeline/v1';
export const MANIFEST_FILE = 'manifest.json';
export const MANIFEST_SCHEMA_VERSION = 1;

/**
 * @typedef {import('./algorithms.mjs').RgbaImage} RgbaImage
 * @typedef {import('./catalog.mjs').RawSpec} RawSpec
 * @typedef {{
 *   id: string, file: string, sha256: string, bytes: number,
 *   width: number, height: number, bitDepth: number, colorType: number,
 *   part: string, variant: string, layer: string,
 *   source: { rawId: string, rawFile: string, rawSha256: string, group: string, mode: string, split: string, index: number },
 *   stats: import('./algorithms.mjs').ImageStats,
 * }} ManifestAsset
 * @typedef {{
 *   part: string, baseId: string, lineId: string,
 *   status: 'pass' | 'fail' | 'skipped_missing',
 *   bboxError: number | null, centroidError: number | null, error: number | null,
 * }} ManifestAlignment
 * @typedef {{
 *   schemaVersion: number, task: string, pipelineVersion: string,
 *   canvas: { width: number, height: number, format: string },
 *   thresholds: Record<string, number>,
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
 * @param {string} outDir
 * @param {Set<string>} present
 * @returns {ManifestAlignment[]}
 */
export function computeAlignment(outDir, present) {
  return ALIGNMENT_PAIRS.map(({ part, baseId, lineId }) => {
    if (!present.has(baseId) || !present.has(lineId)) {
      return { part, baseId, lineId, status: 'skipped_missing', bboxError: null, centroidError: null, error: null };
    }
    const base = decodeImage(readFileSync(join(outDir, `${baseId}.png`)));
    const line = decodeImage(readFileSync(join(outDir, `${lineId}.png`)));
    const r = measureAlignment(base, line);
    return {
      part,
      baseId,
      lineId,
      status: r.pass ? 'pass' : 'fail',
      bboxError: round6(r.bboxError),
      centroidError: round6(r.centroidError),
      error: round6(r.error),
    };
  });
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
 * 處理單一原圖規格，回傳各輸出影像（不寫檔）。
 * @param {RawSpec} spec
 * @param {RgbaImage} raw
 * @returns {RgbaImage[]}
 */
export function processRawImage(spec, raw) {
  if (raw.width !== CANVAS_SIZE || raw.height !== CANVAS_SIZE) {
    throw new Error(`${spec.rawId}: 原圖尺寸 ${raw.width}×${raw.height} ≠ ${CANVAS_SIZE}×${CANVAS_SIZE}（不做縮放以維持無損）`);
  }
  const outs = applySplit(spec.split, applyMode(spec.mode, raw));
  if (outs.length !== spec.outputs.length) throw new Error(`${spec.rawId}: 切分數量 ${outs.length} ≠ ${spec.outputs.length}`);
  return outs;
}

/**
 * @typedef {{
 *   rawDir: string,
 *   outDir: string,
 *   allowPartial?: boolean,
 *   only?: string[],
 *   log?: (msg: string) => void,
 * }} ProcessOptions
 * @typedef {{
 *   ok: boolean,
 *   processedRaw: string[],
 *   writtenOutputs: string[],
 *   missingRaw: string[],
 *   issues: string[],
 *   manifest: Manifest,
 * }} ProcessResult
 */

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
  /** @type {RawSpec[]} */
  let specs;
  if (onlyKeys.length > 0) {
    const set = new Set();
    for (const k of onlyKeys) {
      const found = resolveOnly(k);
      if (found.length === 0) throw new Error(`--only ${k}：清冊中找不到對應零件／原圖／輸出 ID`);
      for (const s of found) set.add(s);
    }
    specs = RAW_SPECS.filter((s) => set.has(s));
  } else {
    specs = [...RAW_SPECS];
  }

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
    const { image, sha256: rawSha } = readImageFile(file);
    const outs = processRawImage(spec, image);
    outs.forEach((img, index) => {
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
        source: {
          rawId: spec.rawId,
          rawFile: basename(file),
          rawSha256: rawSha,
          group: spec.group,
          mode: spec.mode,
          split: spec.split,
          index,
        },
        stats,
      });
      writtenOutputs.push(id);
    });
    log(`✔ ${basename(file)} → ${spec.outputs.join(', ')}`);
  }

  const assets = ALL_OUTPUT_IDS.filter((id) => entries.has(id)).map((id) => /** @type {ManifestAsset} */ (entries.get(id)));
  const present = new Set(assets.map((a) => a.id));
  const alignment = computeAlignment(opts.outDir, present);
  for (const a of alignment) {
    if (a.status === 'fail') issues.push(`輪廓對齊 ${a.part}: 誤差 ${((a.error ?? 1) * 100).toFixed(3)}% ≥ 1%`);
  }
  /** @type {Manifest} */
  const manifest = {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    task: 'SHINUAN-B1-01',
    pipelineVersion: PIPELINE_VERSION,
    canvas: { width: CANVAS_SIZE, height: CANVAS_SIZE, format: 'PNG RGBA 8-bit (colorType 6), sRGB, non-premultiplied' },
    thresholds: { furLumaMin: FUR_L_MIN, furLumaMax: FUR_L_MAX, alignmentMaxError: ALIGN_MAX_ERROR },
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

  const seen = new Set();
  for (const a of manifest.assets) {
    if (seen.has(a.id)) errors.push(`${a.id}: manifest 重複條目`);
    seen.add(a.id);
    if (!ALL_OUTPUT_IDS.includes(a.id)) errors.push(`${a.id}: 不在 50 張清冊內`);
    if (!isValidOutputName(a.id)) errors.push(`${a.id}: 檔名不符 <part_id>__<variant_id>__<layer>.png`);
    if (a.file !== `${a.id}.png`) errors.push(`${a.id}: file 欄位 ${a.file} 不符`);
    const spec = specForOutput(a.id);
    if (spec && (a.source?.rawId !== spec.rawId || a.source?.mode !== spec.mode)) errors.push(`${a.id}: 來源原圖／模式與清冊不符`);
    const p = join(outDir, a.file);
    if (!existsSync(p)) {
      errors.push(`${a.id}: 檔案不存在`);
      continue;
    }
    const bytes = readFileSync(p);
    if (sha256(bytes) !== a.sha256) errors.push(`${a.id}: SHA-256 與 manifest 不符`);
    const header = readPngHeader(bytes);
    if (!header || header.colorType !== 6 || header.bitDepth !== 8) errors.push(`${a.id}: 非 32-bit RGBA PNG（colorType 6／bitDepth 8）`);
    errors.push(...qualityIssues(a.id, computeStats(decodeImage(bytes))));
  }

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
    if (a.status === 'fail') errors.push(`輪廓對齊 ${a.part}: 誤差 ${((a.error ?? 1) * 100).toFixed(3)}% ≥ 1%`);
    if (a.status === 'skipped_missing' && !opts.allowPartial) errors.push(`輪廓對齊 ${a.part}: 缺件無法檢核（嚴格完整模式）`);
    const recorded = manifest.alignment?.find((m) => m.part === a.part);
    if (!recorded || recorded.status !== a.status || recorded.error !== a.error) {
      errors.push(`輪廓對齊 ${a.part}: manifest 紀錄與重新量測不一致`);
    }
  }

  return { ok: errors.length === 0, errors, checkedAssets: manifest.assets.length, alignment, complete };
}
