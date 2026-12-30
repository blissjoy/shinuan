// SHINUAN-ART-DEV2（#271）｜全正式資產驗證、跨清冊完整性檢查、反向影響查詢、循環檢查（D10）與雙格式報告。
//
// 涵蓋清冊：exotic_flat_face、shared_variants、poses、limb_masks、pattern_masks、side_walk、side_rig、scene（全部正式 PNG）
// 及全體登錄冊（assets/registry/*.registry.json）之 Schema、ID/版本唯一、引用完整、依賴循環、SHA 重複與原圖 rawSha256 重驗。
// 啟動圖示 20 張（mipmap-*/*.png）依 D12 排除在範圍外。

import { dirname, join, resolve } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { contentBBox } from './algorithms.mjs';
import { CANVAS_SIZE, targetAnchorFor } from './catalog.mjs';
import { decodeImage, detectImageFormat, readPngHeader, sha256 } from './image-io.mjs';
import { intakeTargetAnchor } from './intake.mjs';
import {
  defaultFsOps,
  loadArtPipelineConfig,
  redactRawPath,
  resolveRawPathForRead,
  safeReadFileSync,
  safeWriteFileSync,
  validateApprovedRawPath,
  validateContainedPath,
  validateRelativeRepoPath,
} from './path-safety.mjs';
import { verifyAssets } from './pipeline.mjs';
import {
  computeDownstreamInvalidations,
  evaluateReleaseGate,
  isValidReleaseMode,
  validateAssetLifecycleState,
} from './lifecycle.mjs';

/**
 * @typedef {import('./path-safety.mjs').FsOps} FsOps
 * @typedef {{
 *   collection: string,
 *   runtimeManifest: string | null,
 *   expectedCount: number,
 *   verifiedCount: number,
 *   errors: string[],
 *   measuredBBoxes: Record<string, import('./algorithms.mjs').BBox | null>,
 * }} CollectionVerifySummary
 * @typedef {{
 *   assetId: string,
 *   directDependents: string[],
 *   transitiveDependents: string[],
 * }} ReverseImpactQueryResult
 * @typedef {{
 *   ok: boolean,
 *   mode: import('./lifecycle.mjs').ReleaseMode,
 *   strictRaw: boolean,
 *   formalPngTotal: number,
 *   formalPngVerified: number,
 *   registryAssetsTotal: number,
 *   excludedPatterns: string[],
 *   collections: CollectionVerifySummary[],
 *   rawVerification: {
 *     status: 'VERIFIED' | 'PARTIALLY_VERIFIED' | 'UNAVAILABLE' | 'FAIL',
 *     rawRootConfigured: boolean,
 *     checked: number,
 *     matched: number,
 *     mismatched: number,
 *     unavailableCount: number,
 *     notApplicableCount: number,
 *     unavailableItems: Array<{ assetId: string, reason: string, relativeTail: string }>,
 *   },
 *   crossManifest: {
 *     uniqueIdChecked: number,
 *     duplicateIds: string[],
 *     duplicateVersionKeys: string[],
 *     brokenReferences: string[],
 *     cycles: string[][],
 *     duplicateShaGroups: Array<{ sha256: string, assetIds: string[], hasFormalPng: boolean }>,
 *     reverseImpactCount: number,
 *   },
 *   lifecycle: {
 *     checkedCount: number,
 *     failedAssetIds: string[],
 *     productionEligibleCount: number,
 *     afterTheFactCount: number,
 *     byStatus: Record<string, number>,
 *   },
 *   derived: Array<ReturnType<import('./lifecycle.mjs').deriveAssetGovernance>>,
 *   downstreamInvalidations: ReturnType<typeof computeDownstreamInvalidations>,
 *   releaseGate: ReturnType<typeof evaluateReleaseGate>,
 *   reverseImpact: Record<string, string[]>,
 *   forceOverwrites: string[],
 *   warnings: string[],
 *   errors: string[],
 * }} VerifyAllResult
 */

// ---------------------------------------------------------------------------
// 跨清冊純函式：循環檢查（D10）、反向影響索引、SHA 重複偵測
// ---------------------------------------------------------------------------

/**
 * 依賴圖循環檢查（D10，三色 DFS）。
 * 支援自環（A -> A）與多節點環（A -> B -> C -> A）；回傳所有偵測到的環路。
 * @param {Map<string, string[]> | Record<string, string[]>} adjacency assetId -> dependsOn assetIds
 * @returns {string[][]}
 */
export function detectDependencyCycles(adjacency) {
  /** @type {Map<string, string[]>} */
  const graph = adjacency instanceof Map ? adjacency : new Map(Object.entries(adjacency));
  /** @type {Map<string, 0 | 1 | 2>} 0=未訪, 1=訪問中, 2=已完成 */
  const color = new Map();
  /** @type {string[]} */
  const stack = [];
  /** @type {string[][]} */
  const cycles = [];
  /** @type {Set<string>} */
  const seenCycles = new Set();

  const allNodes = [...graph.keys()].sort();
  /** @param {string} u */
  function dfs(u) {
    color.set(u, 1);
    stack.push(u);
    const neighbors = [...(graph.get(u) ?? [])].sort();
    for (const v of neighbors) {
      const c = color.get(v) ?? 0;
      if (c === 1) {
        const idx = stack.indexOf(v);
        const cycle = [...stack.slice(idx), v];
        const key = cycle.join(' -> ');
        if (!seenCycles.has(key)) {
          seenCycles.add(key);
          cycles.push(cycle);
        }
      } else if (c === 0) {
        dfs(v);
      }
    }
    stack.pop();
    color.set(u, 2);
  }

  for (const node of allNodes) {
    if ((color.get(node) ?? 0) === 0) dfs(node);
  }
  return cycles;
}

/**
 * 建立反向依賴索引：`targetAssetId -> [依賴它的 assetIds]`（已排序）。
 * @param {Map<string, string[]> | Record<string, string[]>} adjacency assetId -> dependsOn assetIds
 * @returns {Record<string, string[]>}
 */
export function buildReverseImpactIndex(adjacency) {
  /** @type {Map<string, string[]>} */
  const graph = adjacency instanceof Map ? adjacency : new Map(Object.entries(adjacency));
  /** @type {Map<string, Set<string>>} */
  const rev = new Map();
  for (const [src, deps] of graph) {
    for (const dep of deps) {
      if (!rev.has(dep)) rev.set(dep, new Set());
      rev.get(dep).add(src);
    }
  }
  /** @type {Record<string, string[]>} */
  const out = {};
  for (const k of [...rev.keys()].sort()) {
    out[k] = [...rev.get(k)].sort();
  }
  return out;
}

/**
 * 查詢單一資產的反向影響（直接依賴者與遞移依賴者）。
 * @param {Record<string, string[]>} reverseIndex
 * @param {string} assetId
 * @returns {ReverseImpactQueryResult}
 */
export function queryReverseImpact(reverseIndex, assetId) {
  const direct = [...(reverseIndex[assetId] ?? [])].sort();
  /** @type {Set<string>} */
  const visited = new Set();
  const queue = [...direct];
  while (queue.length > 0) {
    const cur = /** @type {string} */ (queue.shift());
    if (visited.has(cur) || cur === assetId) continue;
    visited.add(cur);
    for (const next of reverseIndex[cur] ?? []) {
      if (!visited.has(next) && next !== assetId) queue.push(next);
    }
  }
  return {
    assetId,
    directDependents: direct,
    transitiveDependents: [...visited].sort(),
  };
}

/**
 * 偵測跨清冊相同 SHA-256 的重複資產。
 * @param {Array<{ assetId: string, sha256: string, isFormalPng: boolean }>} items
 * @returns {Array<{ sha256: string, assetIds: string[], hasFormalPng: boolean }>}
 */
export function detectDuplicateShas(items) {
  /** @type {Map<string, Array<{ assetId: string, isFormalPng: boolean }>>} */
  const byHash = new Map();
  for (const item of items) {
    if (!item.sha256) continue;
    if (!byHash.has(item.sha256)) byHash.set(item.sha256, []);
    byHash.get(item.sha256).push({ assetId: item.assetId, isFormalPng: item.isFormalPng });
  }
  /** @type {Array<{ sha256: string, assetIds: string[], hasFormalPng: boolean }>} */
  const dups = [];
  for (const [hash, list] of [...byHash.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (list.length > 1) {
      dups.push({
        sha256: hash,
        assetIds: list.map((x) => x.assetId).sort(),
        hasFormalPng: list.some((x) => x.isFormalPng),
      });
    }
  }
  return dups;
}

// ---------------------------------------------------------------------------
// Runtime 清冊結構驗證（poses／limb_masks／pattern_masks／scene／shared_variants／exotic_flat_face）
// ---------------------------------------------------------------------------

/** 驗證音訊播放清冊與登錄冊的一對一關係。兩者皆為尚待驗證的 JSON。
 * @param {any} audio
 * @param {any} regDoc
 */
export function assertAudioManifest(audio, regDoc) {
  const manifest = 'assets/audio/manifest.json';
  if (audio?.schemaVersion !== 1 || !Array.isArray(audio.assets) || !audio.assets.length) {
    throw new Error('音訊清冊格式錯誤');
  }
  const entries = new Map();
  for (const row of audio.assets) {
    const key = row.event + '__v' + String(row.variant).padStart(2, '0');
    const stem = key + '__r' + String(row.revision).padStart(3, '0');
    if (!/^(bgm|sfx)_[a-z0-9_]+$/.test(row.event) || row.id !== key || entries.has(key) ||
        ![row.variant, row.revision, row.samplesPerChannel].every(n => Number.isSafeInteger(n) && n > 0) ||
        ![stem + '.ogg', stem + '.wav'].includes(row.file) || row.sampleRate !== 44100 ||
        ![1, 2].includes(row.channels) || typeof row.loop !== 'boolean') {
      throw new Error('音訊條目無效或重複：' + key);
    }
    entries.set(key, row);
  }
  for (const asset of regDoc.assets) {
    const ref = asset.runtimeRef;
    const row = entries.get(ref?.key);
    if (!row || ref.manifest !== manifest || ref.keyField !== 'id' || asset.assetId !== 'audio:' + row.id ||
        asset.version !== row.revision || asset.output.file !== 'assets/audio/' + row.file ||
        asset.output.sha256 !== row.sha256 || asset.license.status !== row.license?.status) {
      throw new Error('音訊清冊與登錄不一致：' + asset.assetId);
    }
    entries.delete(row.id);
  }
  if (entries.size) throw new Error('音訊尚未登錄：' + [...entries.keys()].join(', '));
}

/**
 * 驗證 runtime manifest 基本結構（ART-01-41）。
 * @param {string} collection
 * @param {any} manifest
 * @returns {string[]}
 */
export function validateRuntimeManifestSchema(collection, manifest) {
  /** @type {string[]} */
  const errors = [];
  if (!manifest || typeof manifest !== 'object') {
    return [`${collection}: runtime manifest 必須為 JSON 物件`];
  }
  if (typeof manifest.schemaVersion !== 'number' || !Number.isInteger(manifest.schemaVersion)) {
    errors.push(`${collection}: runtime manifest 缺少整數 schemaVersion`);
  }
  if (collection === 'scene') {
    if (!Array.isArray(manifest.assets)) {
      errors.push(`${collection}: runtime manifest 缺少 assets 陣列`);
      return errors;
    }
    for (let i = 0; i < manifest.assets.length; i++) {
      const a = manifest.assets[i];
      const tag = `${collection}.assets[${i}]`;
      if (typeof a?.path !== 'string' || !a.path) errors.push(`${tag}: 缺少 path`);
      if (typeof a?.category !== 'string' || !a.category) errors.push(`${tag}: 缺少 category`);
      if (typeof a?.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(a.sha256)) errors.push(`${tag}: sha256 格式不符`);
      if (!Number.isInteger(a?.width) || a.width <= 0 || !Number.isInteger(a?.height) || a.height <= 0) errors.push(`${tag}: 寬高不合法`);
      if (!Number.isInteger(a?.bitDepth) || !Number.isInteger(a?.colorType)) errors.push(`${tag}: 缺少 bitDepth／colorType`);
      if (typeof a?.hasAlpha !== 'boolean') errors.push(`${tag}: 缺少 hasAlpha`);
    }
    return errors;
  }
  if (collection === 'poses' || collection === 'limb_masks' || collection === 'pattern_masks' || collection === 'side_walk' || collection === 'side_rig') {
    if (!Array.isArray(manifest.files)) {
      errors.push(`${collection}: runtime manifest 缺少 files 陣列`);
      return errors;
    }
    if (typeof manifest.filesCount === 'number' && manifest.filesCount !== manifest.files.length) {
      errors.push(`${collection}: filesCount (${manifest.filesCount}) ≠ files.length (${manifest.files.length})`);
    }
    for (let i = 0; i < manifest.files.length; i++) {
      const f = manifest.files[i];
      const tag = `${collection}.files[${i}]`;
      if (typeof f?.file !== 'string' || !f.file) errors.push(`${tag}: 缺少 file`);
      if (typeof f?.partId !== 'string' || !f.partId) errors.push(`${tag}: 缺少 partId`);
      if (typeof f?.variantId !== 'string' || !f.variantId) errors.push(`${tag}: 缺少 variantId`);
      if (typeof f?.layer !== 'string' || !f.layer) errors.push(`${tag}: 缺少 layer`);
      if (typeof f?.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(f.sha256)) errors.push(`${tag}: sha256 格式不符`);
      if (!Number.isInteger(f?.width) || !Number.isInteger(f?.height)) errors.push(`${tag}: 寬高不合法`);
      if ((collection === 'limb_masks' || collection === 'pattern_masks') && (typeof f?.referenceFurBase !== 'string' || !f.referenceFurBase)) {
        errors.push(`${tag}: 缺少 referenceFurBase`);
      }
    }
    return errors;
  }
  if (collection === 'shared_variants' || collection === 'exotic_flat_face') {
    if (!Array.isArray(manifest.assets)) {
      errors.push(`${collection}: runtime manifest 缺少 assets 陣列`);
      return errors;
    }
    for (let i = 0; i < manifest.assets.length; i++) {
      const a = manifest.assets[i];
      const tag = `${collection}.assets[${i}]`;
      if (typeof a?.id !== 'string' || !a.id) errors.push(`${tag}: 缺少 id`);
      if (typeof a?.file !== 'string' || !a.file) errors.push(`${tag}: 缺少 file`);
      if (typeof a?.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(a.sha256)) errors.push(`${tag}: sha256 格式不符`);
    }
  }
  return errors;
}

// ---------------------------------------------------------------------------
// 單一正式 PNG 清冊驗證（含 poses／limb_masks／pattern_masks／scene／shared_variants／exotic_flat_face）
// ---------------------------------------------------------------------------

/**
 * 遞迴列出目錄下全部 `.png`（回傳相對於 repoRoot 的 POSIX 路徑）。
 * @param {string} dirAbs
 * @param {string} repoRoot
 * @param {FsOps} io
 * @param {boolean} recursive
 * @returns {string[]}
 */
function listPngFiles(dirAbs, repoRoot, io, recursive) {
  /** @type {string[]} */
  const out = [];
  if (!io.existsSync(dirAbs)) return out;
  for (const ent of io.readdirSync(dirAbs, { withFileTypes: true })) {
    const abs = join(dirAbs, ent.name);
    if (ent.isDirectory()) {
      if (recursive) out.push(...listPngFiles(abs, repoRoot, io, true));
    } else if (ent.isFile() && ent.name.toLowerCase().endsWith('.png')) {
      const rel = abs.slice(resolve(repoRoot).length + 1).replace(/\\/g, '/');
      out.push(rel);
    }
  }
  return out.sort();
}

/**
 * 驗證單一正式 PNG collection 的 runtime 清冊與磁碟 PNG。
 * 所有檔案讀取前皆先走 §3.1 與 §3.3 路徑圍堵；檢查失敗絕不讀檔。
 * @param {{
 *   collection: string,
 *   runtimeManifestRel: string,
 *   repoRoot: string,
 *   fsOps: FsOps,
 *   allowPartial?: boolean,
 *   decodedCache: Map<string, import('./algorithms.mjs').RgbaImage>,
 *   actualOutputShasByFile: Map<string, string>,
 * }} ctx
 * @returns {{ summary: CollectionVerifySummary, runtimeMap: Map<string, { sha256: string, relFile: string }> }}
 */
function verifyFormalPngCollection(ctx) {
  const { collection, runtimeManifestRel, repoRoot, fsOps: io, decodedCache, actualOutputShasByFile } = ctx;
  /** @type {string[]} */
  const errors = [];
  /** @type {Record<string, import('./algorithms.mjs').BBox | null>} */
  const measuredBBoxes = {};
  /** @type {Map<string, { sha256: string, relFile: string }>} */
  const runtimeMap = new Map();

  // 先驗證 manifest 路徑本身
  const mRelCheck = validateRelativeRepoPath(runtimeManifestRel, { field: 'runtimeManifest', assetId: collection });
  if (!mRelCheck.ok) {
    errors.push(mRelCheck.message);
    return {
      summary: { collection, runtimeManifest: runtimeManifestRel, expectedCount: 0, verifiedCount: 0, errors, measuredBBoxes },
      runtimeMap,
    };
  }
  let manifest;
  try {
    const raw = /** @type {string} */ (
      safeReadFileSync(resolve(repoRoot, runtimeManifestRel), [repoRoot], {
        field: 'runtimeManifest',
        assetId: collection,
        encoding: 'utf8',
        fsOps: io,
      })
    );
    manifest = JSON.parse(raw);
  } catch (e) {
    errors.push(`${collection}: 無法讀取或解析 runtime manifest：${/** @type {Error} */ (e).message}`);
    return {
      summary: { collection, runtimeManifest: runtimeManifestRel, expectedCount: 0, verifiedCount: 0, errors, measuredBBoxes },
      runtimeMap,
    };
  }

  errors.push(...validateRuntimeManifestSchema(collection, manifest));

  // 若為 exotic_flat_face，同步執行既有完整 pipeline 驗證（輪廓對齊、furTone、linework、placement）
  const manifestDirRel = dirname(runtimeManifestRel).replace(/\\/g, '/');
  const manifestDirAbs = resolve(repoRoot, manifestDirRel);
  if (collection === 'exotic_flat_face') {
    const r = verifyAssets(manifestDirAbs, { allowPartial: ctx.allowPartial ?? false, repoRoot, fsOps: io });
    for (const e of r.errors) errors.push(`[exotic_flat_face] ${e}`);
  }

  const items = Array.isArray(manifest.files) ? manifest.files : Array.isArray(manifest.assets) ? manifest.assets : [];
  /** @type {Set<string>} */
  const seenFiles = new Set();
  /** @type {Map<string, { item: any, relFile: string, img: import('./algorithms.mjs').RgbaImage }>} */
  const decodedItems = new Map();

  /** @param {string} relPath @param {string} assetId @param {string} field */
  const loadPngSafe = (relPath, assetId, field) => {
    const cached = decodedCache.get(relPath);
    if (cached) return { ok: true, img: cached, bytes: null };
    const relCheck = validateRelativeRepoPath(relPath, { field, assetId });
    if (!relCheck.ok) return { ok: false, error: relCheck.message };
    const abs = resolve(repoRoot, relCheck.normalized);
    const cont = validateContainedPath(abs, [repoRoot], { field, assetId, mustExist: true, fsOps: io });
    if (!cont.ok) return { ok: false, error: cont.message };
    const bytes = /** @type {Buffer} */ (io.readFileSync(cont.realPath));
    const fmt = detectImageFormat(bytes);
    if (fmt !== 'png') return { ok: false, error: `${assetId}: 真實格式非 PNG（Magic Bytes 偵測為 ${fmt ?? '未知'}）` };
    let img;
    try {
      img = decodeImage(bytes);
    } catch (e) {
      return { ok: false, error: `${assetId}: PNG 解碼失敗：${/** @type {Error} */ (e).message}` };
    }
    decodedCache.set(relPath, img);
    return { ok: true, img, bytes };
  };

  let verifiedCount = 0;

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const isScene = collection === 'scene';
    const rawFileField = isScene ? item?.path : item?.file;
    const itemKey = isScene ? item?.path : item?.id ?? item?.file ?? `#${i}`;
    const assetLabel = `${collection}:${itemKey}`;
    const fieldName = isScene ? 'path' : 'file';

    // §3.1 + §3.3 路徑檢查必須在任何讀檔之前
    const relCheck = validateRelativeRepoPath(rawFileField, { field: fieldName, assetId: assetLabel });
    if (!relCheck.ok) {
      errors.push(relCheck.message);
      continue;
    }
    const relFile = isScene ? relCheck.normalized : `${manifestDirRel}/${relCheck.normalized}`;
    if (seenFiles.has(relFile)) {
      errors.push(`${assetLabel}: runtime manifest 重複檔案條目（${relFile}）`);
      continue;
    }
    seenFiles.add(relFile);
    runtimeMap.set(isScene ? item.path : item.id ?? item.file, { sha256: item.sha256, relFile });

    const absPath = resolve(repoRoot, relFile);
    const cont = validateContainedPath(absPath, [repoRoot], { field: fieldName, assetId: assetLabel, mustExist: true, fsOps: io });
    if (!cont.ok) {
      errors.push(cont.message);
      continue;
    }

    const bytes = /** @type {Buffer} */ (io.readFileSync(cont.realPath));
    let itemOk = true;

    // SHA-256 與檔案大小
    const actualSha = sha256(bytes);
    actualOutputShasByFile.set(relFile, actualSha);
    if (actualSha !== item.sha256) {
      errors.push(`${assetLabel}: 輸出 SHA-256 不符（清冊 ${item.sha256} ≠ 實測 ${actualSha}）`);
      itemOk = false;
    }
    if (typeof item.bytes === 'number' && bytes.length !== item.bytes) {
      errors.push(`${assetLabel}: 檔案大小 ${bytes.length} ≠ 清冊 ${item.bytes}`);
      itemOk = false;
    }

    // 真實格式（Magic Bytes + IHDR）
    const fmt = detectImageFormat(bytes);
    const header = readPngHeader(bytes);
    if (fmt !== 'png' || !header) {
      errors.push(`${assetLabel}: 不是有效的 PNG 檔案（Magic Bytes 或 IHDR 驗證失敗）`);
      continue;
    }

    // 尺寸與位元深度／色彩類型
    if (isScene) {
      if (header.width !== item.width || header.height !== item.height) {
        errors.push(`${assetLabel}: 尺寸 ${header.width}×${header.height} ≠ 清冊 ${item.width}×${item.height}`);
        itemOk = false;
      }
      if (header.bitDepth !== item.bitDepth || header.colorType !== item.colorType) {
        errors.push(`${assetLabel}: bitDepth/colorType (${header.bitDepth}/${header.colorType}) ≠ 清冊 (${item.bitDepth}/${item.colorType})`);
        itemOk = false;
      }
      if (item.hasAlpha && header.colorType !== 6 && header.colorType !== 4) {
        errors.push(`${assetLabel}: hasAlpha=true 但 colorType=${header.colorType} 不含 Alpha 通道`);
        itemOk = false;
      }
      if (!item.hasAlpha && (header.colorType === 6 || header.colorType === 4)) {
        errors.push(`${assetLabel}: hasAlpha=false 但 colorType=${header.colorType} 含 Alpha 通道`);
        itemOk = false;
      }
    } else {
      if (header.width !== CANVAS_SIZE || header.height !== CANVAS_SIZE) {
        errors.push(`${assetLabel}: 尺寸 ${header.width}×${header.height} ≠ ${CANVAS_SIZE}×${CANVAS_SIZE}`);
        itemOk = false;
      }
      if (header.bitDepth !== 8 || header.colorType !== 6) {
        errors.push(`${assetLabel}: 非 8-bit RGBA PNG（bitDepth=${header.bitDepth}, colorType=${header.colorType}）`);
        itemOk = false;
      }
    }

    // 解碼、Alpha、BBox、Anchor
    let img;
    try {
      img = decodeImage(bytes);
    } catch (e) {
      errors.push(`${assetLabel}: PNG 解碼失敗：${/** @type {Error} */ (e).message}`);
      continue;
    }
    decodedCache.set(relFile, img);
    decodedItems.set(relFile, { item, relFile, img });

    const bbox = contentBBox(img);
    measuredBBoxes[relFile] = bbox;
    if (!isScene || item.hasAlpha) {
      if (!bbox) {
        errors.push(`${assetLabel}: Alpha 驗證失敗（全透明空圖，非透明像素為 0）`);
        itemOk = false;
      }
    }
    if (item.contentBBox !== undefined) {
      if (JSON.stringify(item.contentBBox) !== JSON.stringify(bbox)) {
        errors.push(`${assetLabel}: contentBBox 與重新量測不符`);
        itemOk = false;
      }
    }
    if (item.targetAnchor !== undefined && typeof item.id === 'string') {
      const expectedAnchor = collection === 'shared_variants' ? intakeTargetAnchor(item.id) : targetAnchorFor(item.id);
      if (JSON.stringify(item.targetAnchor) !== JSON.stringify(expectedAnchor)) {
        errors.push(`${assetLabel}: targetAnchor 與 §1 錨點契約不符`);
        itemOk = false;
      }
    }

    // referenceFurBase 引用與雜湊（limb_masks / pattern_masks）
    if (typeof item.referenceFurBase === 'string') {
      const refCheck = validateRelativeRepoPath(item.referenceFurBase, { field: 'referenceFurBase', assetId: assetLabel });
      if (!refCheck.ok) {
        errors.push(refCheck.message);
        itemOk = false;
      } else {
        const refAbs = resolve(repoRoot, refCheck.normalized);
        const refCont = validateContainedPath(refAbs, [repoRoot], { field: 'referenceFurBase', assetId: assetLabel, mustExist: true, fsOps: io });
        if (!refCont.ok) {
          errors.push(refCont.message);
          itemOk = false;
        } else if (typeof item.referenceSha256 === 'string') {
          const refBytes = /** @type {Buffer} */ (io.readFileSync(refCont.realPath));
          const refSha = sha256(refBytes);
          if (refSha !== item.referenceSha256) {
            errors.push(`${assetLabel}: referenceFurBase SHA-256 不符`);
            itemOk = false;
          }
        }
      }
    }

    if (itemOk) verifiedCount++;
  }

  // 遮罩 Alpha 語意檢查（poses／limb_masks／pattern_masks／shared_variants）：相對 fur_base 零溢邊、calico a/b 互斥
  if (collection === 'poses' || collection === 'limb_masks' || collection === 'pattern_masks' || collection === 'shared_variants' || collection === 'side_rig') {
    for (const { item, relFile, img } of decodedItems.values()) {
      const layer = item.layer ?? '';
      if (!layer.startsWith('mask_')) continue;
      const assetLabel = `${collection}:${item.id ?? item.file}`;
      let refRel = typeof item.referenceFurBase === 'string' ? item.referenceFurBase.replace(/\\/g, '/') : null;
      if (!refRel && (item.partId || item.part) && (item.variantId || item.variant)) {
        const p = item.partId ?? item.part;
        const v = item.variantId ?? item.variant;
        const cand = `${manifestDirRel}/${p}__${v}__fur_base.png`;
        if (decodedItems.has(cand)) refRel = cand;
      }
      if (refRel) {
        const loaded = loadPngSafe(refRel, assetLabel, 'referenceFurBase');
        if (loaded.ok && loaded.img) {
          let overflow = 0;
          for (let i = 3; i < img.data.length; i += 4) {
            if (loaded.img.data[i] === 0 && img.data[i] !== 0) overflow++;
          }
          if (overflow > 0) {
            errors.push(`${assetLabel}: 遮罩 Alpha 溢邊（相對 ${refRel} 有 ${overflow} 個溢邊像素）`);
          }
        }
      }
      if (layer === 'mask_calico_patch_a') {
        const pairRel = relFile.replace(/__mask_calico_patch_a\.png$/, '__mask_calico_patch_b.png');
        const pair = decodedItems.get(pairRel);
        if (pair) {
          let overlap = 0;
          for (let i = 3; i < img.data.length; i += 4) {
            if (img.data[i] >= 128 && pair.img.data[i] >= 128) overlap++;
          }
          if (overlap > 0) {
            errors.push(`${assetLabel}: mask_calico_patch_a 與 b 有 ${overlap} 個重疊像素（雙邊 alpha >= 128）`);
          }
        }
      }
    }
  }

  // 目錄 ⇄ 清冊雙向覆蓋：目錄內不得有未列於清冊之多餘 PNG
  const diskPngs = listPngFiles(manifestDirAbs, repoRoot, io, collection === 'scene');
  for (const rel of diskPngs) {
    if (!seenFiles.has(rel)) {
      errors.push(`${collection}: 磁碟有多餘未列於清冊之 PNG（${rel}）`);
    }
  }

  return {
    summary: {
      collection,
      runtimeManifest: runtimeManifestRel,
      expectedCount: items.length,
      verifiedCount,
      errors,
      measuredBBoxes,
    },
    runtimeMap,
  };
}

// ---------------------------------------------------------------------------
// 全庫驗證主函式
// ---------------------------------------------------------------------------

/**
 * 執行完整 `art:verify` 驗證（全正式 PNG 清冊 + 登錄冊 Schema + 跨清冊完整性 + 路徑安全 + rawSha256 重驗）。
 * 若指定 `manifestPath`：
 * - 若為登錄冊索引（`kind === 'index'`），改以該檔作為登錄冊索引執行全庫驗證；
 * - 若為任一正式 PNG 清冊的 `runtimeManifest`，僅針對該清冊執行驗證；
 * - 若不在已登記清冊中，判定錯誤並回報。
 * @param {{
 *   repoRoot: string,
 *   rawRoot?: string | null,
 *   strictRaw?: boolean,
 *   allowPartial?: boolean,
 *   manifestPath?: string,
 *   mode?: import('./lifecycle.mjs').ReleaseMode,
 *   env?: Record<string, string | undefined>,
 *   fsOps?: FsOps,
 * }} opts
 * @returns {VerifyAllResult}
 */
export function verifyAllAssets(opts) {
  const io = opts.fsOps ?? defaultFsOps();
  const repoRoot = resolve(opts.repoRoot);
  const env = opts.env ?? process.env;
  const strictRaw = Boolean(opts.strictRaw);
  const mode = opts.mode ?? 'dev';
  if (!isValidReleaseMode(mode)) {
    throw new Error(`不支援的驗證模式：${String(mode)}（允許值：dev、internal、production）`);
  }
  /** @type {string[]} */
  const errors = [];
  /** @type {string[]} */
  const warnings = [];

  const cfg = loadArtPipelineConfig(repoRoot, { fsOps: io });
  const approvedPrefix = cfg.approvedPrefix;
  const localRawRoot = opts.rawRoot !== undefined ? opts.rawRoot : env[cfg.rootEnvVar] ?? null;
  const rawRootConfigured = Boolean(localRawRoot && localRawRoot.trim() && io.existsSync(localRawRoot.trim()));

  // 載入 JSON Schema 與登錄冊索引
  const schemaText = /** @type {string} */ (
    safeReadFileSync(resolve(repoRoot, cfg.registrySchemaPath), [repoRoot], {
      label: 'asset-registry.schema.json',
      encoding: 'utf8',
      fsOps: io,
    })
  );
  const schema = JSON.parse(schemaText);
  const validateSchema = new Ajv2020({ allErrors: true, strict: true }).compile(schema);

  // 若呼叫端指定 --manifest，先檢查是否為自訂登錄冊索引或單一 runtimeManifest
  let indexAbsPath = resolve(repoRoot, cfg.registryIndexPath);
  /** @type {string | null} */
  let targetRuntimeManifestRel = null;
  if (opts.manifestPath) {
    const absManifest = resolve(repoRoot, opts.manifestPath);
    const mCheck = validateContainedPath(absManifest, [repoRoot], {
      label: '--manifest',
      mustExist: true,
      fsOps: io,
    });
    if (!mCheck.ok) {
      errors.push(mCheck.message);
      return {
        ok: false,
        mode,
        strictRaw,
        formalPngTotal: 0,
        formalPngVerified: 0,
        registryAssetsTotal: 0,
        excludedPatterns: [],
        collections: [],
        rawVerification: {
          status: 'FAIL',
          rawRootConfigured,
          checked: 0,
          matched: 0,
          mismatched: 0,
          unavailableCount: 0,
          notApplicableCount: 0,
          unavailableItems: [],
        },
        crossManifest: {
          uniqueIdChecked: 0,
          duplicateIds: [],
          duplicateVersionKeys: [],
          brokenReferences: [],
          cycles: [],
          duplicateShaGroups: [],
          reverseImpactCount: 0,
        },
        lifecycle: {
          checkedCount: 0,
          failedAssetIds: [],
          productionEligibleCount: 0,
          afterTheFactCount: 0,
          byStatus: {},
        },
        derived: [],
        downstreamInvalidations: { invalidatedAssets: [], byUpstream: {} },
        releaseGate: {
          mode,
          ok: false,
          evaluatedReferencedCount: 0,
          eligibleCount: 0,
          blockedCount: 0,
          blockedAssets: [],
          legacyReferencedAssets: [],
          afterTheFactAssets: [],
          warnings: [],
          errors: [],
        },
        reverseImpact: {},
        forceOverwrites: [],
        warnings,
        errors,
      };
    }
    const probeDoc = JSON.parse(/** @type {string} */ (io.readFileSync(mCheck.realPath, 'utf8')));
    if (probeDoc?.kind === 'index') {
      indexAbsPath = mCheck.realPath;
    } else {
      targetRuntimeManifestRel = mCheck.resolvedPath.slice(repoRoot.length + 1).replace(/\\/g, '/');
    }
  }

  const indexText = /** @type {string} */ (
    safeReadFileSync(indexAbsPath, [repoRoot], {
      label: 'assets/registry/index.json',
      encoding: 'utf8',
      fsOps: io,
    })
  );
  const indexDoc = JSON.parse(indexText);
  if (!validateSchema(indexDoc)) {
    errors.push(`assets/registry/index.json: Schema 驗證失敗：${JSON.stringify(validateSchema.errors?.slice(0, 3))}`);
  }

  const excludedPatterns = (indexDoc.exclusions ?? []).map((/** @type {any} */ e) => String(e.pathGlob ?? ''));
  const formalPngSet = new Set(cfg.formalPngCollections);

  /** @type {CollectionVerifySummary[]} */
  const collectionSummaries = [];
  /** @type {Map<string, Map<string, { sha256: string, relFile: string }>>} */
  const runtimeMapsByCollection = new Map();
  /** @type {Map<string, import('./algorithms.mjs').RgbaImage>} */
  const decodedCache = new Map();
  /** @type {Map<string, string>} */
  const actualOutputShasByFile = new Map();

  // 1. 驗證正式 PNG runtime 清冊（若指定 targetRuntimeManifestRel 則僅驗該清冊）
  let formalPngTotal = 0;
  let formalPngVerified = 0;
  let matchedTargetManifest = false;
  for (const col of indexDoc.collections ?? []) {
    if (!formalPngSet.has(col.collection)) continue;
    if (typeof col.runtimeManifest !== 'string') {
      errors.push(`${col.collection}: 正式 PNG 清冊缺少 runtimeManifest 路徑`);
      continue;
    }
    if (targetRuntimeManifestRel && col.runtimeManifest.replace(/\\/g, '/').toLowerCase() !== targetRuntimeManifestRel.toLowerCase()) {
      continue;
    }
    matchedTargetManifest = true;
    const { summary, runtimeMap } = verifyFormalPngCollection({
      collection: col.collection,
      runtimeManifestRel: col.runtimeManifest,
      repoRoot,
      fsOps: io,
      allowPartial: opts.allowPartial,
      decodedCache,
      actualOutputShasByFile,
    });
    collectionSummaries.push(summary);
    runtimeMapsByCollection.set(col.collection, runtimeMap);
    formalPngTotal += summary.expectedCount;
    formalPngVerified += summary.verifiedCount;
    errors.push(...summary.errors);
  }
  if (targetRuntimeManifestRel && !matchedTargetManifest) {
    errors.push(`--manifest 指定之清冊不在登錄索引正式 PNG 清冊範圍內：${targetRuntimeManifestRel}`);
  }

  // 2. 載入並以 Schema 驗證全部登錄冊，同時收集跨清冊資料
  /** @type {Array<{ collection: string, asset: any, isFormalPng: boolean }>} */
  const allRegistryAssets = [];
  for (const col of indexDoc.collections ?? []) {
    const regRelCheck = validateRelativeRepoPath(col.registryFile, { field: 'registryFile', assetId: col.collection });
    if (!regRelCheck.ok) {
      errors.push(regRelCheck.message);
      continue;
    }
    let regDoc;
    try {
      const txt = /** @type {string} */ (
        safeReadFileSync(resolve(repoRoot, regRelCheck.normalized), [repoRoot], {
          field: 'registryFile',
          assetId: col.collection,
          encoding: 'utf8',
          fsOps: io,
        })
      );
      regDoc = JSON.parse(txt);
    } catch (e) {
      errors.push(`${col.collection}: 無法讀取登錄冊：${/** @type {Error} */ (e).message}`);
      continue;
    }
    if (!validateSchema(regDoc)) {
      errors.push(`${col.registryFile}: Schema 驗證失敗：${JSON.stringify(validateSchema.errors?.slice(0, 3))}`);
    }
    if (col.collection === 'audio') {
      const manifest = 'assets/audio/manifest.json';
      try {
        if (regDoc.collection !== 'audio' || col.runtimeManifest !== manifest || regDoc.runtimeManifest !== manifest) {
          throw new Error('音訊清冊路徑或集合不符');
        }
        const text = /** @type {string} */ (safeReadFileSync(resolve(repoRoot, manifest), [repoRoot], {
          field: 'runtimeManifest', assetId: 'audio', encoding: 'utf8', fsOps: io,
        }));
        const audio = JSON.parse(text);
        assertAudioManifest(audio, regDoc);
      } catch (e) {
        errors.push('audio: ' + /** @type {Error} */ (e).message);
      }
    }
    for (const asset of regDoc.assets ?? []) {
      allRegistryAssets.push({
        collection: col.collection,
        asset,
        isFormalPng: formalPngSet.has(col.collection),
      });
    }
  }

  // 3. 跨清冊 ID / (ID, version) 唯一性、路徑安全（§3.1）、runtimeRef 引用、dependsOn 圖、rawSha256 重驗（§3.2）
  /** @type {Map<string, any>} */
  const byAssetId = new Map();
  /** @type {Set<string>} */
  const seenVersionKeys = new Set();
  /** @type {string[]} */
  const duplicateIds = [];
  /** @type {string[]} */
  const duplicateVersionKeys = [];
  /** @type {string[]} */
  const brokenReferences = [];
  /** @type {Map<string, string[]>} */
  const depGraph = new Map();

  let rawChecked = 0;
  let rawMatched = 0;
  let rawMismatched = 0;
  let rawNotApplicable = 0;
  /** @type {Array<{ assetId: string, reason: string, relativeTail: string }>} */
  const rawUnavailableItems = [];

  for (const { collection, asset, isFormalPng } of allRegistryAssets) {
    const id = String(asset.assetId ?? '');
    const verKey = `${id}@${asset.version}`;
    if (byAssetId.has(id)) {
      duplicateIds.push(id);
      errors.push(`跨清冊重複 assetId：${id}`);
    } else {
      byAssetId.set(id, asset);
    }
    if (seenVersionKeys.has(verKey)) {
      duplicateVersionKeys.push(verKey);
      errors.push(`跨清冊重複 (assetId, version)：${verKey}`);
    } else {
      seenVersionKeys.add(verKey);
    }

    // 驗證 output.file（§3.1 僅限 repo 相對路徑 + §3.3 圍堵）
    const outCheck = validateRelativeRepoPath(asset.output?.file, { field: 'output.file', assetId: id });
    if (!outCheck.ok) {
      errors.push(outCheck.message);
    } else {
      const cont = validateContainedPath(resolve(repoRoot, outCheck.normalized), [repoRoot], {
        field: 'output.file',
        assetId: id,
        mustExist: true,
        fsOps: io,
      });
      if (!cont.ok) {
        errors.push(cont.message);
      } else if (!isFormalPng) {
        // 非正式 PNG（rive / fonts / art_references）亦重驗 output.sha256
        const actualSha = sha256(/** @type {Buffer} */ (io.readFileSync(cont.realPath)));
        actualOutputShasByFile.set(outCheck.normalized, actualSha);
        if (actualSha !== asset.output?.sha256) {
          errors.push(`${id}: 輸出檔案 SHA-256 與登錄冊不符`);
        }
      }
    }

    // 驗證 runtimeRef 與 runtime 清冊的一致性
    if (asset.runtimeRef && typeof asset.runtimeRef === 'object' && typeof asset.runtimeRef.manifest === 'string') {
      const rMap = runtimeMapsByCollection.get(collection);
      if (rMap) {
        const entry = rMap.get(asset.runtimeRef.key);
        if (!entry) {
          const msg = `${id}: runtimeRef 指向之條目不存在於 ${asset.runtimeRef.manifest}（key=${asset.runtimeRef.key}）`;
          brokenReferences.push(msg);
          errors.push(msg);
        } else if (entry.sha256 !== asset.output?.sha256) {
          const msg = `${id}: 登錄冊 output.sha256 與 runtime 清冊 sha256 不符`;
          brokenReferences.push(msg);
          errors.push(msg);
        }
      }
    }

    // 記錄依賴邊（供引用完整、反向影響、循環檢查）
    const deps = Array.isArray(asset.dependsOn) ? asset.dependsOn : [];
    depGraph.set(
      id,
      deps.map((/** @type {any} */ d) => String(d.assetId ?? '')).filter(Boolean),
    );

    // 驗證 source.rawPath（§3.1；ART-ASSET-REGISTRY.md §7 L264 大小寫不同通過但出 WARN）與重驗 rawSha256（§3.2）
    const rawPath = asset.source?.rawPath;
    const rawSha = asset.source?.rawSha256;
    if (typeof rawPath === 'string') {
      const rpValid = validateApprovedRawPath(rawPath, {
        approvedPrefix,
        field: 'source.rawPath',
        assetId: id,
      });
      if (!rpValid.ok) {
        errors.push(rpValid.message);
      } else {
        if (rpValid.caseMismatch) {
          warnings.push(`${id}: source.rawPath 核准前綴大小寫與設定不符（Windows 判定等同但出 WARN；相對路徑 ${rpValid.relativeTail}）`);
        }
        if (typeof rawSha === 'string') {
          const resolved = resolveRawPathForRead(rawPath, {
            approvedPrefix,
            localRawRoot,
            field: 'source.rawPath',
            assetId: id,
            fsOps: io,
          });
          if (resolved.status === 'FAIL') {
            rawMismatched++;
            errors.push(resolved.message);
          } else if (resolved.status === 'UNAVAILABLE') {
            rawUnavailableItems.push({
              assetId: id,
              reason: resolved.reason,
              relativeTail: resolved.relativeTail,
            });
          } else {
            rawChecked++;
            const actualRawSha = sha256(/** @type {Buffer} */ (io.readFileSync(resolved.realPath)));
            if (actualRawSha === rawSha) {
              rawMatched++;
            } else {
              rawMismatched++;
              errors.push(`${id}: 原圖 rawSha256 不符（登錄冊 ${rawSha} ≠ 實測 ${actualRawSha}；相對路徑 ${redactRawPath(rawPath, approvedPrefix)}）`);
            }
          }
        } else {
          rawNotApplicable++;
        }
      }
    } else {
      rawNotApplicable++;
    }
  }

  // 4. 驗證 dependsOn 目標存在與 boundSha256 一致
  for (const { asset } of allRegistryAssets) {
    const id = String(asset.assetId ?? '');
    for (const dep of Array.isArray(asset.dependsOn) ? asset.dependsOn : []) {
      const target = byAssetId.get(dep.assetId);
      if (!target) {
        const msg = `${id}: dependsOn 目標不存在（${dep.assetId}）`;
        brokenReferences.push(msg);
        errors.push(msg);
      } else if (typeof dep.boundSha256 === 'string' && target.output?.sha256 !== dep.boundSha256) {
        const msg = `${id}: dependsOn ${dep.assetId} 之 boundSha256 與目標現行 output.sha256 不符`;
        brokenReferences.push(msg);
        errors.push(msg);
      }
    }
  }

  // 5. 循環依賴檢查（D10）
  const cycles = detectDependencyCycles(depGraph);
  for (const cycle of cycles) {
    errors.push(`偵測到循環依賴：${cycle.join(' -> ')}`);
  }

  // 6. 反向影響索引
  const reverseImpact = buildReverseImpactIndex(depGraph);

  // 7. SHA-256 重複偵測
  const duplicateShaGroups = detectDuplicateShas(
    allRegistryAssets.map(({ asset, isFormalPng }) => ({
      assetId: String(asset.assetId ?? ''),
      sha256: String(asset.output?.sha256 ?? ''),
      isFormalPng,
    })),
  );
  for (const grp of duplicateShaGroups) {
    if (grp.hasFormalPng) {
      errors.push(`正式 PNG 偵測到重複 SHA-256（${grp.sha256.slice(0, 12)}…）：${grp.assetIds.join(', ')}`);
    } else {
      warnings.push(`非正式 PNG 偵測到重複 SHA-256（${grp.sha256.slice(0, 12)}…）：${grp.assetIds.join(', ')}`);
    }
  }

  // 8. 原圖 rawSha256 狀態與嚴格模式
  /** @type {'VERIFIED' | 'PARTIALLY_VERIFIED' | 'UNAVAILABLE' | 'FAIL'} */
  let rawStatus = 'VERIFIED';
  if (rawMismatched > 0) {
    rawStatus = 'FAIL';
  } else if (rawUnavailableItems.length > 0 && rawChecked === 0) {
    rawStatus = 'UNAVAILABLE';
  } else if (rawUnavailableItems.length > 0) {
    rawStatus = 'PARTIALLY_VERIFIED';
  }
  if (strictRaw && rawUnavailableItems.length > 0) {
    errors.push(`嚴格原圖模式（--strict-raw）：有 ${rawUnavailableItems.length} 筆原圖 rawSha256 為 UNAVAILABLE`);
  }

  // 9. 生命週期狀態、核准有效性推導、下游失效標記與發布閘門（ART-01 DEV-4 / #273）
  const rawAssetList = allRegistryAssets.map((x) => x.asset);
  /** @type {Array<ReturnType<import('./lifecycle.mjs').deriveAssetGovernance>>} */
  const derived = [];
  /** @type {Map<string, ReturnType<import('./lifecycle.mjs').deriveAssetGovernance>>} */
  const derivedMap = new Map();
  /** @type {string[]} */
  const lifecycleFailedAssetIds = [];
  /** @type {Record<string, number>} */
  const byStatus = {};
  let productionEligibleCount = 0;
  let afterTheFactCount = 0;

  for (const asset of rawAssetList) {
    const id = String(asset.assetId ?? '');
    const st = String(asset.status ?? 'unknown');
    byStatus[st] = (byStatus[st] ?? 0) + 1;
    const outFileNorm = typeof asset.output?.file === 'string' ? asset.output.file.replace(/\\/g, '/') : '';
    const actualOutputSha256 = outFileNorm ? actualOutputShasByFile.get(outFileNorm) : undefined;
    const lc = validateAssetLifecycleState(asset, { actualOutputSha256 });
    derived.push(lc.derived);
    derivedMap.set(id, lc.derived);
    if (lc.derived.productionEligible) productionEligibleCount++;
    if (lc.derived.licenseBasis === 'includes-after-the-fact-statement') afterTheFactCount++;
    if (!lc.ok) {
      lifecycleFailedAssetIds.push(id);
      errors.push(...lc.errors);
    }
    warnings.push(...lc.warnings);
  }

  const downstreamInvalidations = computeDownstreamInvalidations(rawAssetList, reverseImpact, {
    invalidAssetIds: lifecycleFailedAssetIds,
  });
  for (const inv of downstreamInvalidations.invalidatedAssets) {
    const msg = `[downstream-invalid] ${inv.assetId}（${inv.depth}）受上游 ${inv.triggerUpstreamIds.join(', ')} 影響須標記失效重驗（${inv.reasons.join('、')}）`;
    warnings.push(msg);
  }

  const releaseGate = evaluateReleaseGate(rawAssetList, { mode, derivedMap });
  warnings.push(...releaseGate.warnings);
  errors.push(...releaseGate.errors);

  return {
    ok: errors.length === 0,
    mode,
    strictRaw,
    formalPngTotal,
    formalPngVerified,
    registryAssetsTotal: allRegistryAssets.length,
    excludedPatterns,
    collections: collectionSummaries,
    rawVerification: {
      status: rawStatus,
      rawRootConfigured,
      checked: rawChecked,
      matched: rawMatched,
      mismatched: rawMismatched,
      unavailableCount: rawUnavailableItems.length,
      notApplicableCount: rawNotApplicable,
      unavailableItems: rawUnavailableItems,
    },
    crossManifest: {
      uniqueIdChecked: allRegistryAssets.length,
      duplicateIds,
      duplicateVersionKeys,
      brokenReferences,
      cycles,
      duplicateShaGroups,
      reverseImpactCount: Object.keys(reverseImpact).length,
    },
    lifecycle: {
      checkedCount: rawAssetList.length,
      failedAssetIds: lifecycleFailedAssetIds,
      productionEligibleCount,
      afterTheFactCount,
      byStatus,
    },
    derived,
    downstreamInvalidations,
    releaseGate,
    reverseImpact,
    forceOverwrites: [],
    warnings,
    errors,
  };
}

// ---------------------------------------------------------------------------
// JSON ＋ Markdown 雙格式報告（ART-01-55）
// ---------------------------------------------------------------------------

/**
 * 產出確定性 JSON 報告字串（不含本機絕對路徑全文與敏感路徑）。
 * @param {VerifyAllResult} result
 * @returns {string}
 */
export function formatVerifyReportJson(result) {
  return `${JSON.stringify(result, null, 2)}\n`;
}

/**
 * 產出 Markdown 報告字串。
 * @param {VerifyAllResult} result
 * @returns {string}
 */
export function formatVerifyReportMarkdown(result) {
  const modeLabel = result.mode ?? 'dev';
  const lines = [
    '# 拾暖伴伴 `art:verify` 資產驗證報告',
    '',
    `- **總結果：** ${result.ok ? 'PASS' : 'FAIL'}`,
    `- **驗證模式：** \`${modeLabel}\``,
    `- **正式 PNG 驗證：** ${result.formalPngVerified}/${result.formalPngTotal} 張（排除規則：${result.excludedPatterns.join('、') || '無'}）`,
    `- **登錄冊總資產數：** ${result.registryAssetsTotal} 筆`,
    ...(result.releaseGate
      ? [
          `- **生命週期與發布閘門：** 閘門=${result.releaseGate.ok ? 'PASS' : 'BLOCKED'}、引用素材可正式發布=${result.releaseGate.eligibleCount}/${result.releaseGate.evaluatedReferencedCount}、阻擋／警告數=${result.releaseGate.blockedCount}、依賴事後聲明=${result.releaseGate.afterTheFactAssets.length}、下游失效標記=${result.downstreamInvalidations?.invalidatedAssets?.length ?? 0}`,
        ]
      : []),
    `- **原圖 rawSha256 重驗狀態：** \`${result.rawVerification.status}\`（已驗證 ${result.rawVerification.checked}、相符 ${result.rawVerification.matched}、失配 ${result.rawVerification.mismatched}、UNAVAILABLE ${result.rawVerification.unavailableCount}、不適用 ${result.rawVerification.notApplicableCount}；嚴格模式=${result.strictRaw}）`,
    `- **跨清冊檢查：** ID 唯一=${result.crossManifest.duplicateIds.length === 0 ? 'PASS' : 'FAIL'}、版本唯一=${result.crossManifest.duplicateVersionKeys.length === 0 ? 'PASS' : 'FAIL'}、引用完整=${result.crossManifest.brokenReferences.length === 0 ? 'PASS' : 'FAIL'}、循環依賴=${result.crossManifest.cycles.length === 0 ? 'PASS（0 環）' : `FAIL（${result.crossManifest.cycles.length} 環）`}、反向影響節點=${result.crossManifest.reverseImpactCount}、重複 SHA 組數=${result.crossManifest.duplicateShaGroups.length}`,
    '',
    '## 各正式 PNG 清冊明細',
    '',
    '| 清冊 | Runtime Manifest | 通過／預期 | 錯誤數 |',
    '| --- | --- | --- | --- |',
    ...result.collections.map(
      (c) => `| \`${c.collection}\` | \`${c.runtimeManifest ?? 'N/A'}\` | ${c.verifiedCount}/${c.expectedCount} | ${c.errors.length} |`,
    ),
    '',
  ];

  if ((result.downstreamInvalidations?.invalidatedAssets?.length ?? 0) > 0) {
    lines.push('## 下游失效標記', '');
    for (const inv of result.downstreamInvalidations.invalidatedAssets) {
      lines.push(`- \`${inv.assetId}\`（${inv.depth}）：上游 ${inv.triggerUpstreamIds.join(', ')}（${inv.reasons.join('、')}）`);
    }
    lines.push('');
  }

  if ((result.releaseGate?.afterTheFactAssets?.length ?? 0) > 0) {
    lines.push('## 依賴 PO 事後聲明之引用素材（ART-01 D20）', '');
    for (const id of result.releaseGate.afterTheFactAssets) lines.push(`- \`${id}\``);
    lines.push('');
  }

  if (result.forceOverwrites.length > 0) {
    lines.push('## `--force` 覆寫紀錄', '');
    for (const p of result.forceOverwrites) lines.push(`- ${p}`);
    lines.push('');
  }

  if (result.warnings.length > 0) {
    lines.push('## 警告（非阻擋）', '');
    for (const w of result.warnings) lines.push(`- ${w}`);
    lines.push('');
  }

  if (result.errors.length > 0) {
    lines.push('## 錯誤清單', '');
    for (const e of result.errors) lines.push(`- ${e}`);
    lines.push('');
  } else {
    lines.push('## 錯誤清單', '', '無。', '');
  }

  return lines.join('\n');
}

/**
 * 以 §3.3 受控寫入（`wx`／`--force`）寫出 JSON 與／或 Markdown 報告。
 * @param {VerifyAllResult} result
 * @param {{
 *   reportJsonPath?: string,
 *   reportMdPath?: string,
 *   allowedWriteRoots: string[],
 *   force?: boolean,
 *   fsOps?: FsOps,
 * }} opts
 * @returns {{ written: string[], forceOverwrites: string[] }}
 */
export function writeVerifyReports(result, opts) {
  const io = opts.fsOps ?? defaultFsOps();
  /** @type {string[]} */
  const written = [];
  /** @type {string[]} */
  const forceOverwrites = [];

  if (opts.reportJsonPath) {
    const r = safeWriteFileSync(opts.reportJsonPath, formatVerifyReportJson(result), opts.allowedWriteRoots, {
      label: '--report-json',
      force: opts.force,
      fsOps: io,
    });
    written.push(r.path);
    if (r.overwritten) forceOverwrites.push('--report-json');
  }

  if (opts.reportMdPath) {
    const withOverwrites = forceOverwrites.length > 0 ? { ...result, forceOverwrites } : result;
    const r = safeWriteFileSync(opts.reportMdPath, formatVerifyReportMarkdown(withOverwrites), opts.allowedWriteRoots, {
      label: '--report-md',
      force: opts.force,
      fsOps: io,
    });
    written.push(r.path);
    if (r.overwritten) forceOverwrites.push('--report-md');
  }

  if (forceOverwrites.length > 0 && opts.reportJsonPath) {
    // 若 JSON 已寫且後續有覆寫紀錄，補記 forceOverwrites（僅當原已要求 --force）
    result.forceOverwrites = [...forceOverwrites];
    if (opts.force) {
      safeWriteFileSync(opts.reportJsonPath, formatVerifyReportJson(result), opts.allowedWriteRoots, {
        label: '--report-json',
        force: true,
        fsOps: io,
      });
    }
  }

  return { written, forceOverwrites };
}
