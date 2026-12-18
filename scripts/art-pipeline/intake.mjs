// SHINUAN-ART-INTAKE-01（#179）PR-2｜B 組 35 張 cutouts 入庫腳本（只入庫、不接線）。
//
// 用法：
//   node scripts/art-pipeline/intake.mjs build  --source <來源根目錄> [--out <輸出目錄>]
//   node scripts/art-pipeline/intake.mjs verify --source <來源根目錄> [--out <輸出目錄>]
//
// 只重用 algorithms.mjs 的 splitMidline／contentBBox、catalog.mjs 的 targetAnchorFor／SECTION1_ANCHORS／
// OUTPUT_NAME_PATTERN 與 image-io.mjs；不做任何去背、縮放、平移或對齊（D3-P3）。
// 檢查邏輯皆為純函式，回傳錯誤字串陣列（空陣列＝通過），不呼叫 process.exit；結束碼由 main 回傳。

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { separateCalico } from './calico-alpha.mjs';
import { contentBBox, splitMidline } from './algorithms.mjs';
import { OUTPUT_NAME_PATTERN, SECTION1_ANCHORS, targetAnchorFor } from './catalog.mjs';
import { decodeImage, encodePng, readPngHeader, sha256 } from './image-io.mjs';

export const TASK_ID = 'SHINUAN-ART-INTAKE-02';
export const PIPELINE_VERSION = 'shinuan-art-intake/v1';
export const CANVAS_SIZE = 1024;
export const MIDLINE_CLEAR_K = 2;
export const MANIFEST_FILE = 'manifest.json';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const DEFAULT_OUT_DIR = join(REPO_ROOT, 'assets', 'cats', 'shared_variants');
export const EXOTIC_DIR = join(REPO_ROOT, 'assets', 'cats', 'exotic_flat_face');

// ---------------------------------------------------------------------------
// 清冊（派工包第 11 節 B-1～B-7，共 35 張來源、47 張輸出）
// ---------------------------------------------------------------------------

/** @typedef {{ name: string, batchDir: string, path: string, split: 'pair' | 'none', outputs: string[] }} SourceEntry */

const FUR_LINE = Object.freeze(['fur_base', 'linework']);
const MASKS_BODY = Object.freeze([
  'mask_tabby_mackerel', 'mask_bicolor_tuxedo', 'mask_calico_patch_a', 'mask_calico_patch_b', 'mask_starry_rare',
]);
const MASKS_HEAD = Object.freeze(['mask_colorpoint', ...MASKS_BODY]);

/**
 * 成對件輸出 part：`<part>_pair` 去掉 `_pair` 後加 `_L`／`_R`；`eye_socket` 直接加 `_L`／`_R`。
 * @param {string} part
 * @returns {[string, string]}
 */
export function pairOutputParts(part) {
  const base = part.endsWith('_pair') ? part.slice(0, -'_pair'.length) : part;
  return [`${base}_L`, `${base}_R`];
}

/**
 * @param {string} batch
 * @param {string} part
 * @param {readonly string[]} variants
 * @param {readonly string[]} layers
 * @param {'pair' | 'none'} split
 * @returns {SourceEntry[]}
 */
function group(batch, part, variants, layers, split) {
  /** @type {SourceEntry[]} */
  const out = [];
  for (const variant of variants) {
    for (const layer of layers) {
      const name = `${part}__${variant}__${layer}`;
      const outputs = split === 'pair'
        ? pairOutputParts(part).map((p) => `${p}__${variant}__${layer}`)
        : [name];
      const batchDir = `art-assets/batches/${batch}/cutouts`;
      out.push({ name, batchDir, path: `${batchDir}/${name}.png`, split, outputs });
    }
  }
  return out;
}

/** @type {readonly SourceEntry[]} */
export const SOURCE_CATALOG = Object.freeze([
  ...group('batch-03', 'ear_pair', ['folded_tip', 'pointed_medium', 'tufted_large'], FUR_LINE, 'pair'), // B-1：6
  ...group('batch-04', 'eye_socket', ['almond', 'droopy_cute'], ['linework'], 'pair'), // B-2：2
  ...group('batch-04', 'tail', ['fluffy_plume', 'kinked_kirin', 'long_straight'], FUR_LINE, 'none'), // B-3：6
  ...group('batch-05', 'head', ['standard_round', 'chubby_round', 'square_muzzle'], FUR_LINE, 'none'), // B-4：6
  ...group('batch-05', 'body_torso', ['normal', 'short_legs', 'large_fluffy', 'giant_fluffy'], FUR_LINE, 'none'), // B-5：8
  ...group('batch-05', 'arm_pair', ['short_legs'], FUR_LINE, 'pair'), // B-6：2
  ...group('batch-05', 'leg_pair', ['short_legs'], FUR_LINE, 'pair'), // B-6：2
  ...group('batch-05', 'eyelid_expr', ['sleepy_half'], ['linework'], 'none'), // B-7：1
  ...group('batch-05', 'mouth_expr', ['hiss_angry', 'yawn'], ['linework'], 'none'), // B-7：2
  ...group('batch-06', 'head', ['standard_round', 'chubby_round', 'square_muzzle'], MASKS_HEAD, 'none'), // 遮罩：18
  ...group('batch-06', 'body_torso', ['normal', 'short_legs', 'large_fluffy', 'giant_fluffy'], MASKS_BODY, 'none'), // 遮罩：20
]);

/** 全部輸出 ID（依字典序）。 */
export const OUTPUT_IDS = Object.freeze(SOURCE_CATALOG.flatMap((s) => s.outputs).sort());

// ---------------------------------------------------------------------------
// 純檢查函式（回傳錯誤字串陣列；空陣列＝通過）
// ---------------------------------------------------------------------------

/**
 * 來源檔頭：必須為 PNG、1024×1024、bitDepth 8、colorType 6。
 * @param {string} name 檔名或識別名（錯誤訊息用）
 * @param {Uint8Array | Buffer} bytes
 * @returns {string[]}
 */
export function checkSourceBytes(name, bytes) {
  const h = readPngHeader(bytes);
  if (!h) return [`${name}: 不是有效的 PNG（檔頭簽章或 IHDR 不符）`];
  const errors = [];
  if (h.width !== CANVAS_SIZE || h.height !== CANVAS_SIZE) {
    errors.push(`${name}: 尺寸 ${h.width}x${h.height} 不是 ${CANVAS_SIZE}x${CANVAS_SIZE}`);
  }
  if (h.bitDepth !== 8) errors.push(`${name}: bitDepth ${h.bitDepth} 不是 8`);
  if (h.colorType !== 6) errors.push(`${name}: colorType ${h.colorType} 不是 6（RGBA）`);
  return errors;
}

/**
 * 已解碼影像：尺寸須為 1024×1024 且資料長度一致。
 * @param {string} name
 * @param {{ width: number, height: number, data: Uint8Array }} img
 * @returns {string[]}
 */
export function checkSourceImage(name, img) {
  const errors = [];
  if (img.width !== CANVAS_SIZE || img.height !== CANVAS_SIZE) {
    errors.push(`${name}: 尺寸 ${img.width}x${img.height} 不是 ${CANVAS_SIZE}x${CANVAS_SIZE}`);
  }
  if (img.data.length !== img.width * img.height * 4) errors.push(`${name}: 像素資料長度與尺寸不符`);
  return errors;
}

/**
 * 中線淨空：x ∈ [mid-k, mid+k) 的 Alpha 全為 0。
 * @param {string} name
 * @param {{ width: number, height: number, data: Uint8Array }} img
 * @param {number} [k]
 * @returns {string[]}
 */
export function checkMidlineClear(name, img, k = MIDLINE_CLEAR_K) {
  const { width: w, height: h, data } = img;
  const mid = Math.floor(w / 2);
  let count = 0;
  let first = '';
  for (let y = 0; y < h; y++) {
    for (let x = mid - k; x < mid + k; x++) {
      if (data[(y * w + x) * 4 + 3] !== 0) {
        if (count === 0) first = `(${x}, ${y})`;
        count++;
      }
    }
  }
  if (count === 0) return [];
  return [`${name}: 中線帶 x∈[${mid - k}, ${mid + k}) 有 ${count} 個不透明像素（首個 ${first}），不得自動修正`];
}

/**
 * 無損重組：左半取 left、右半取 right 後等於來源；且兩者互不重疊（對側半邊全為 0）。
 * @param {string} name
 * @param {{ width: number, height: number, data: Uint8Array }} source
 * @param {{ width: number, height: number, data: Uint8Array }} left
 * @param {{ width: number, height: number, data: Uint8Array }} right
 * @returns {string[]}
 */
export function checkRecombine(name, source, left, right) {
  const { width: w, height: h, data } = source;
  if (left.width !== w || left.height !== h || right.width !== w || right.height !== h
    || left.data.length !== data.length || right.data.length !== data.length) {
    return [`${name}: 左右件尺寸與來源不同，無法重組`];
  }
  const mid = Math.floor(w / 2);
  let mismatch = 0;
  let overlap = 0;
  let first = '';
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const own = x < mid ? left.data : right.data;
      const other = x < mid ? right.data : left.data;
      for (let c = 0; c < 4; c++) {
        if (own[i + c] !== data[i + c]) {
          if (mismatch === 0) first = `(${x}, ${y})`;
          mismatch++;
          break;
        }
      }
      if (other[i] | other[i + 1] | other[i + 2] | other[i + 3]) overlap++;
    }
  }
  const errors = [];
  if (mismatch > 0) errors.push(`${name}: 無損重組失敗，${mismatch} 個像素與來源不符（首個 ${first}）`);
  if (overlap > 0) errors.push(`${name}: 左右件互相重疊，對側半邊有 ${overlap} 個非零像素`);
  return errors;
}

/**
 * 左右正確：left 的 contentBBox 完全在 x < mid、right 完全在 x ≥ mid，兩者皆不得為空。
 * @param {string} leftId
 * @param {{ width: number, height: number, data: Uint8Array }} left
 * @param {string} rightId
 * @param {{ width: number, height: number, data: Uint8Array }} right
 * @returns {string[]}
 */
export function checkSideBBox(leftId, left, rightId, right) {
  const errors = [];
  const lb = contentBBox(left);
  const rb = contentBBox(right);
  if (!lb) errors.push(`${leftId}: 左件為空（沒有任何不透明像素）`);
  else if (lb.x + lb.width > Math.floor(left.width / 2)) {
    errors.push(`${leftId}: 左件 contentBBox 越界（x=${lb.x}, width=${lb.width}，須完全在 x < ${Math.floor(left.width / 2)}）`);
  }
  if (!rb) errors.push(`${rightId}: 右件為空（沒有任何不透明像素）`);
  else if (rb.x < Math.floor(right.width / 2)) {
    errors.push(`${rightId}: 右件 contentBBox 越界（x=${rb.x}，須完全在 x ≥ ${Math.floor(right.width / 2)}）`);
  }
  return errors;
}

/**
 * 輸出檔名：須符合 OUTPUT_NAME_PATTERN，且不與既有檔名（exotic_flat_face）重複。
 * @param {string} outputId 不含副檔名
 * @param {ReadonlySet<string> | readonly string[]} existingFileNames 含 `.png` 的既有檔名
 * @returns {string[]}
 */
export function checkOutputName(outputId, existingFileNames) {
  const errors = [];
  if (!OUTPUT_NAME_PATTERN.test(outputId)) errors.push(`${outputId}: 輸出檔名不符 OUTPUT_NAME_PATTERN`);
  const existing = existingFileNames instanceof Set ? existingFileNames : new Set(existingFileNames);
  if (existing.has(`${outputId}.png`)) errors.push(`${outputId}: 與 exotic_flat_face 既有檔名重複`);
  return errors;
}

/**
 * 來源雜湊穩定（Dropbox 可能正在同步）。
 * @param {string} name
 * @param {string} hashBefore
 * @param {string} hashAfter
 * @returns {string[]}
 */
export function checkSourceStable(name, hashBefore, hashAfter) {
  return hashBefore === hashAfter ? [] : [`${name}: 來源雜湊前後不一致（${hashBefore} → ${hashAfter}），可能正在同步`];
}

/**
 * 成對件完整檢查：解碼影像 → 中線淨空 → 切分 → 重組 → 左右 bbox。
 * @param {string} name 來源檔名（不含副檔名）
 * @param {{ width: number, height: number, data: Uint8Array }} img
 * @param {[string, string]} outputIds [左, 右]
 * @returns {{ errors: string[], halves: [typeof img, typeof img] | null }}
 */
export function analyzePair(name, img, outputIds) {
  const errors = [...checkMidlineClear(name, img)];
  const halves = splitMidline(img);
  errors.push(...checkRecombine(name, img, halves[0], halves[1]));
  errors.push(...checkSideBBox(outputIds[0], halves[0], outputIds[1], halves[1]));
  return { errors, halves };
}

// ---------------------------------------------------------------------------
// 計算：讀來源 → 檢查 → 產出輸出（位元組與 manifest 紀錄），先檢查後寫出
// ---------------------------------------------------------------------------

/**
 * @typedef {{
 *   id: string, file: string, bytes: Buffer, record: Record<string, unknown>,
 * }} PlannedOutput
 */

/**
 * @param {string} sourceRoot
 * @param {string} relPath `/` 分隔的相對路徑
 */
function resolveSource(sourceRoot, relPath) {
  return join(sourceRoot, ...relPath.split('/'));
}

/**
 * PO D12：本單未對這兩件做任何對齊或平移，其 targetAnchor.placement 由 targetAnchorFor 的 aligned
 * 改記 in_place；targetAnchor 其餘欄位仍等於 targetAnchorFor(id)。eyelid_expr__sleepy_half 不在此清單。
 */
export const IN_PLACE_TARGET_ANCHOR_IDS = Object.freeze(['mouth_expr__hiss_angry', 'mouth_expr__yawn']);

/**
 * @param {string} outputId
 */
export function intakeTargetAnchor(outputId) {
  const base = targetAnchorFor(outputId);
  const key = outputId.split('__').slice(0, 2).join('__');
  return IN_PLACE_TARGET_ANCHOR_IDS.includes(key) ? { ...base, placement: 'in_place' } : base;
}

/**
 * @param {string} outputId
 * @param {Buffer} bytes
 * @param {{ width: number, height: number, data: Uint8Array }} img
 * @param {SourceEntry} entry
 * @param {string} sourceHash
 * @param {number | null} index
 * @returns {PlannedOutput}
 */
function makeOutput(outputId, bytes, img, entry, sourceHash, index) {
  // 見下方 IN_PLACE_TARGET_ANCHOR_IDS（PO D12）
  const header = /** @type {NonNullable<ReturnType<typeof readPngHeader>>} */ (readPngHeader(bytes));
  const [part, variant, layer] = outputId.split('__');
  const bbox = contentBBox(img);
  /** @type {Record<string, unknown>} */
  const source = { path: entry.path, sha256: sourceHash, split: entry.split };
  if (index !== null) source.index = index;
  return {
    id: outputId,
    file: `${outputId}.png`,
    bytes,
    record: {
      id: outputId,
      file: `${outputId}.png`,
      sha256: sha256(bytes),
      bytes: bytes.length,
      width: header.width,
      height: header.height,
      bitDepth: header.bitDepth,
      colorType: header.colorType,
      part,
      variant,
      layer,
      contentBBox: bbox,
      targetAnchor: intakeTargetAnchor(outputId),
      placement: { rule: 'none', reference: null, offset: { dx: 0, dy: 0 } },
      source,
    },
  };
}

/**
 * 讀取來源並完成第 13 節第 5 點全部檢查（來源雜湊二次讀取除外，見 {@link recheckSourceStability}）。
 * @param {string} sourceRoot
 * @param {{ exoticDir?: string, catalog?: readonly SourceEntry[] }} [options]
 * @returns {{ errors: string[], outputs: PlannedOutput[], sourceHashes: Map<string, string> }}
 */
export function planIntake(sourceRoot, options = {}) {
  const catalog = options.catalog ?? SOURCE_CATALOG;
  const exoticDir = options.exoticDir ?? EXOTIC_DIR;
  /** @type {string[]} */
  const errors = [];
  /** @type {PlannedOutput[]} */
  const outputs = [];
  const sourceHashes = new Map();

  /** @type {Set<string>} */
  let exotic = new Set();
  try {
    exotic = new Set(readdirSync(exoticDir));
  } catch (e) {
    errors.push(`無法讀取既有輸出目錄 ${exoticDir}：${/** @type {Error} */ (e).message}`);
  }

  const seen = new Set();
  for (const entry of catalog) {
    for (const id of entry.outputs) {
      errors.push(...checkOutputName(id, exotic));
      if (seen.has(id)) errors.push(`${id}: 輸出檔名在清冊中重複`);
      seen.add(id);
    }
  }

  for (const entry of catalog) {
    const label = `${entry.name}.png`;
    const abs = resolveSource(sourceRoot, entry.path);
    /** @type {Buffer} */
    let bytes;
    try {
      bytes = readFileSync(abs);
    } catch {
      errors.push(`${label}: 來源不存在或無法讀取（${entry.path}）`);
      continue;
    }
    const headerErrors = checkSourceBytes(label, bytes);
    if (headerErrors.length > 0) {
      errors.push(...headerErrors);
      continue;
    }
    let img;
    try {
      img = decodeImage(bytes);
    } catch (e) {
      errors.push(`${label}: 解碼失敗：${/** @type {Error} */ (e).message}`);
      continue;
    }
    const imgErrors = checkSourceImage(label, img);
    if (imgErrors.length > 0) {
      errors.push(...imgErrors);
      continue;
    }
    const hash = sha256(bytes);
    sourceHashes.set(entry.path, hash);

    if (entry.split === 'none') {
      if (contentBBox(img) === null) {
        errors.push(`${label}: 單件影像全透明（contentBBox 為 null）`);
        continue;
      }
      outputs.push(makeOutput(entry.outputs[0], bytes, img, entry, hash, null));
      continue;
    }
    const ids = /** @type {[string, string]} */ (entry.outputs);
    const { errors: pairErrors, halves } = analyzePair(label, img, ids);
    errors.push(...pairErrors);
    if (!halves) continue;
    halves.forEach((half, index) => {
      outputs.push(makeOutput(ids[index], encodePng(half), half, entry, hash, index));
    });
  }
  outputs.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  // #259: only the seven known batch-06 pairs get this postprocess.
  // Preserve provenance. Unrelated complete pairs follow normal intake validation.
  const pinned = JSON.parse(readFileSync(new URL('./calico-shared-hashes.json', import.meta.url), 'utf8'));
  const byId = new Map(outputs.map(o => [o.id, o]));
  for (const a of outputs) {
    if (!pinned[a.id] || !a.id.endsWith('__mask_calico_patch_a')) continue;
    const prefix = a.id.split('__mask_')[0];
    const b = byId.get(prefix + '__mask_calico_patch_b');
    const base = byId.get(prefix + '__fur_base');
    if (!b || !base) continue; // checkMaskOutputs reports missing companions.
    if ([a, b].every(o => o.record.sha256 !== pinned[o.id][0])) continue;
    if ([a, b].some(o => o.record.sha256 !== pinned[o.id][0])) {
      errors.push('Unexpected calico source: ' + prefix);
      continue;
    }
    const left = decodeImage(a.bytes), right = decodeImage(b.bytes);
    separateCalico(left, right, decodeImage(base.bytes));
    for (const [output, image] of [[a, left], [b, right]]) {
      output.bytes = encodePng(image);
      output.record.bytes = output.bytes.length;
      output.record.sha256 = sha256(output.bytes);
      output.record.contentBBox = contentBBox(image);
      if (output.record.sha256 !== pinned[output.id][1]) errors.push('Unexpected calico output: ' + output.id);
    }
  }
  errors.push(...checkMaskOutputs(outputs));
  return { errors, outputs, sourceHashes };
}

/**
 * batch-06 遮罩檢核（檔頭 1024×1024／8-bit／colorType 6 已由 checkSourceBytes 檢查）：
 * ② 非空（alpha 非零像素 > 0）；③ 相對同變體 fur_base 零 Alpha 溢邊；
 * ④ 同變體 mask_calico_patch_a／b 互斥（雙邊 alpha 皆 >= 128 之重疊像素為 0）。
 * @param {readonly PlannedOutput[]} outputs
 * @returns {string[]}
 */
export function checkMaskOutputs(outputs) {
  /** @type {string[]} */
  const errors = [];
  const byId = new Map(outputs.map((o) => [o.id, o]));
  /** @type {Map<string, Uint8Array>} */
  const cache = new Map();
  const alphaOf = (/** @type {PlannedOutput} */ o) => {
    let d = cache.get(o.id);
    if (!d) {
      d = decodeImage(o.bytes).data;
      cache.set(o.id, d);
    }
    return d;
  };
  for (const o of outputs) {
    const [part, variant, layer] = o.id.split('__');
    if (!layer.startsWith('mask_')) continue;
    const label = `${o.id}.png`;
    const header = readPngHeader(o.bytes);
    if (!header || header.width !== CANVAS_SIZE || header.height !== CANVAS_SIZE
      || header.bitDepth !== 8 || header.colorType !== 6) {
      errors.push(`${label}: 遮罩須為 ${CANVAS_SIZE}x${CANVAS_SIZE}、8-bit、colorType 6`);
      continue;
    }
    const data = alphaOf(o);
    let nz = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] !== 0) nz++;
    if (nz === 0) errors.push(`${label}: 遮罩為空（nz = 0）`);
    const fur = byId.get(`${part}__${variant}__fur_base`);
    if (!fur) {
      errors.push(`${label}: 找不到同變體 fur_base，無法檢核 Alpha 溢邊`);
    } else {
      const f = alphaOf(fur);
      let over = 0;
      for (let i = 3; i < data.length; i += 4) if (f[i] === 0 && data[i] !== 0) over++;
      if (over > 0) errors.push(`${label}: 相對 ${fur.id}.png 有 ${over} 個 Alpha 溢邊像素（fur_base alpha 為 0 處遮罩 alpha 須為 0）`);
    }
    if (layer === 'mask_calico_patch_a') {
      const b = byId.get(`${part}__${variant}__mask_calico_patch_b`);
      if (!b) {
        errors.push(`${label}: 缺少配對的 mask_calico_patch_b`);
      } else {
        const bd = alphaOf(b);
        let overlap = 0;
        for (let i = 3; i < data.length; i += 4) if (data[i] >= 128 && bd[i] >= 128) overlap++;
        if (overlap > 0) errors.push(`${part}__${variant}: mask_calico_patch_a 與 b 有 ${overlap} 個重疊像素（雙邊 alpha >= 128）`);
      }
    }
  }
  return errors;
}

/**
 * 寫出前再讀一次每個來源並比對 SHA-256。
 * @param {string} sourceRoot
 * @param {Map<string, string>} sourceHashes path → hash
 * @returns {string[]}
 */
export function recheckSourceStability(sourceRoot, sourceHashes) {
  /** @type {string[]} */
  const errors = [];
  for (const [path, before] of sourceHashes) {
    let after;
    try {
      after = sha256(readFileSync(resolveSource(sourceRoot, path)));
    } catch {
      errors.push(`${path}: 二次讀取失敗`);
      continue;
    }
    errors.push(...checkSourceStable(path, before, after));
  }
  return errors;
}

/**
 * @param {readonly PlannedOutput[]} outputs
 * @param {readonly SourceEntry[]} [catalog]
 * @returns {Record<string, unknown>}
 */
export function buildManifestObject(outputs, catalog = SOURCE_CATALOG) {
  return {
    schemaVersion: 2,
    task: TASK_ID,
    pipelineVersion: PIPELINE_VERSION,
    canvas: { width: CANVAS_SIZE, height: CANVAS_SIZE, format: 'PNG RGBA 8-bit (colorType 6), sRGB, non-premultiplied' },
    anchors: SECTION1_ANCHORS,
    catalog: { sources: catalog.length, outputs: catalog.reduce((n, s) => n + s.outputs.length, 0) },
    assets: outputs.map((o) => o.record),
  };
}

/** @param {Record<string, unknown>} manifest */
export function serializeManifest(manifest) {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

// ---------------------------------------------------------------------------
// 指令
// ---------------------------------------------------------------------------

/**
 * @param {string[]} argv
 * @returns {{ command: string, source?: string, out?: string, error?: string }}
 */
export function parseArgs(argv) {
  const [command, ...rest] = argv;
  /** @type {{ command: string, source?: string, out?: string, error?: string }} */
  const parsed = { command: command ?? '' };
  for (let i = 0; i < rest.length; i++) {
    const flag = rest[i];
    if (flag === '--source' || flag === '--out') {
      const value = rest[i + 1];
      if (value === undefined || value.startsWith('--')) return { ...parsed, error: `${flag} 缺少參數值` };
      parsed[flag === '--source' ? 'source' : 'out'] = value;
      i++;
    } else {
      return { ...parsed, error: `未知參數：${flag}` };
    }
  }
  return parsed;
}

/**
 * @param {string} outDir
 * @param {readonly PlannedOutput[]} outputs
 * @param {string} manifestText
 * @returns {string[]}
 */
function verifyOutDir(outDir, outputs, manifestText) {
  /** @type {string[]} */
  const errors = [];
  if (!existsSync(outDir)) return [`輸出目錄不存在：${outDir}`];
  const expected = new Set([...outputs.map((o) => o.file), MANIFEST_FILE]);
  const actual = readdirSync(outDir);
  for (const f of actual) {
    if (!expected.has(f)) errors.push(`${f}: 輸出目錄有多餘檔案或子目錄`);
    else if (statSync(join(outDir, f)).isDirectory()) errors.push(`${f}: 應為檔案卻是目錄`);
  }
  for (const f of expected) if (!actual.includes(f)) errors.push(`${f}: 輸出目錄缺少此檔`);
  for (const o of outputs) {
    const p = join(outDir, o.file);
    if (!existsSync(p) || statSync(p).isDirectory()) continue;
    if (sha256(readFileSync(p)) !== o.record.sha256) errors.push(`${o.file}: 檔案內容與重新計算結果不符`);
  }
  const mp = join(outDir, MANIFEST_FILE);
  if (existsSync(mp) && !statSync(mp).isDirectory()) {
    const text = readFileSync(mp, 'utf8');
    if (text !== manifestText) {
      errors.push(`${MANIFEST_FILE}: 與重新計算結果不符${describeManifestDiff(text, outputs)}`);
    }
  }
  return errors;
}

/**
 * @param {string} text
 * @param {readonly PlannedOutput[]} outputs
 */
function describeManifestDiff(text, outputs) {
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    return '（無法解析為 JSON）';
  }
  const bad = [];
  const byId = new Map((parsed.assets ?? []).map((a) => [a.id, a]));
  for (const o of outputs) {
    const a = byId.get(o.id);
    if (!a) {
      bad.push(`${o.id}（缺）`);
      continue;
    }
    const keys = new Set([...Object.keys(o.record), ...Object.keys(a)]);
    for (const k of keys) {
      if (JSON.stringify(a[k]) !== JSON.stringify(o.record[k])) bad.push(`${o.id}.${k}`);
    }
  }
  for (const id of byId.keys()) if (!outputs.some((o) => o.id === id)) bad.push(`${id}（多）`);
  return bad.length > 0 ? `：${bad.slice(0, 20).join('、')}${bad.length > 20 ? ` 等 ${bad.length} 處` : ''}` : '（頂層欄位或格式不同）';
}

/**
 * @param {string[]} argv 不含 node 與腳本路徑
 * @param {{
 *   log?: (m: string) => void,
 *   error?: (m: string) => void,
 *   exoticDir?: string,
 *   defaultOutDir?: string,
 *   writeFileSync?: typeof writeFileSync,
 * }} [io]
 * @returns {number} 結束碼
 */
export function main(argv, io = {}) {
  const log = io.log ?? ((m) => console.log(m));
  const error = io.error ?? ((m) => console.error(m));
  const writeFile = io.writeFileSync ?? writeFileSync;
  const parsed = parseArgs(argv);
  if (parsed.error) {
    error(`錯誤：${parsed.error}`);
    return 2;
  }
  if (parsed.command !== 'build' && parsed.command !== 'verify') {
    error('用法：intake.mjs <build|verify> --source <來源根目錄> [--out <輸出目錄>]');
    return 2;
  }
  if (!parsed.source) {
    error('錯誤：--source 為必填（來源根目錄）');
    return 2;
  }
  const outDir = resolve(parsed.out ?? io.defaultOutDir ?? DEFAULT_OUT_DIR);
  const sourceRoot = resolve(parsed.source);

  if (existsSync(outDir) && !statSync(outDir).isDirectory()) {
    error(`錯誤：輸出路徑已存在但不是目錄：${outDir}`);
    return 1;
  }
  const plan = planIntake(sourceRoot, { exoticDir: io.exoticDir });
  if (plan.errors.length > 0) {
    error(`檢查未通過（${plan.errors.length} 項），未寫出任何檔案：`);
    for (const e of plan.errors) error(`  - ${e}`);
    return 1;
  }
  if (parsed.command === 'build' && existsSync(outDir)) {
    // 安全重建：僅允許目錄內全為本清冊預期檔名，且既有同名 PNG 位元組須與重新計算結果一致
    const expected = new Map(plan.outputs.map((o) => [o.file, o.bytes]));
    for (const name of readdirSync(outDir)) {
      const entryPath = join(outDir, name);
      if (statSync(entryPath).isDirectory()) {
        error(`錯誤：輸出目錄已存在同名子目錄，拒絕覆寫：${outDir}（${name}）`);
        return 1;
      }
      if (name === MANIFEST_FILE) continue;
      const want = expected.get(name);
      if (!want || !readFileSync(entryPath).equals(want)) {
        error(`錯誤：輸出目錄已存在且含非預期或內容不同的檔案，拒絕覆寫：${outDir}（${name}）`);
        return 1;
      }
    }
  }
  const manifestText = serializeManifest(buildManifestObject(plan.outputs));

  if (parsed.command === 'verify') {
    const errors = verifyOutDir(outDir, plan.outputs, manifestText);
    if (errors.length > 0) {
      error(`verify 失敗（${errors.length} 項）：`);
      for (const e of errors) error(`  - ${e}`);
      return 1;
    }
    log(`verify 通過：${SOURCE_CATALOG.length} 張來源、${plan.outputs.length} 張輸出與 manifest 一致`);
    return 0;
  }

  const stability = recheckSourceStability(sourceRoot, plan.sourceHashes);
  if (stability.length > 0) {
    error('來源雜湊不穩定，未寫出任何檔案：');
    for (const e of stability) error(`  - ${e}`);
    return 1;
  }
  /** @type {string[]} */
  const written = [];
  try {
    mkdirSync(outDir, { recursive: true });
    for (const o of plan.outputs) {
      const p = join(outDir, o.file);
      written.push(p);
      writeFile(p, o.bytes);
    }
    const mp = join(outDir, MANIFEST_FILE);
    written.push(mp);
    writeFile(mp, manifestText);
  } catch (e) {
    for (const p of written) {
      try {
        rmSync(p, { force: true });
      } catch {
        // 清理盡力而為
      }
    }
    error(`寫出失敗，已刪除本次已寫出的檔案：${/** @type {Error} */ (e).message}`);
    return 1;
  }
  log(`build 完成：${plan.outputs.length} 張輸出與 ${MANIFEST_FILE} 已寫入 ${outDir}`);
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  process.exitCode = main(process.argv.slice(2));
}
