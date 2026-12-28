// SHINUAN-ART-DEV3（#272）S2a｜Dropbox 原圖雜湊索引與 rawPath 解析（設計 §4.2、§4.4、§4.5、§5）。
// 只讀 Dropbox；一律以實檔位元組重算 SHA256，檔名只用來縮小範圍，相符與否以雜湊為準。
// 查不到或雜湊不符時回傳 marker 與 finding，不猜測、不降級。

import { join, resolve, sep } from 'node:path';
import { ExitError, EXIT_INPUT, isWithin, sha256Hex } from './fs-safe.mjs';

/** @param {string} reason */
const unknown = (reason) => ({ state: 'unknown', reason });

/** Dropbox 根相對路徑（/ 分隔）→ 本機實際路徑。 */
const localPath = (/** @type {string} */ root, /** @type {string} */ rel) => join(root, ...rel.split('/'));

/** 核准前綴＋相對路徑 → 登錄用 rawPath（反斜線，設計 §5.1）。 */
export function toRawPath(/** @type {string} */ approvedPrefix, /** @type {string} */ rel) {
  const prefix = approvedPrefix.endsWith('\\') ? approvedPrefix : `${approvedPrefix}\\`;
  return prefix + rel.split('/').join('\\');
}

/**
 * 已移到封存區的 Dropbox 批次：Dropbox 沒有該檔（ENOENT）時，改讀封存根下的對應位置（#395）。
 * 呼叫端仍以 Dropbox 相對路徑運作，登錄的 rawPath 不變；相符與否照樣由 SHA256 決定。寫入不受影響。
 * @template {{ readFile(p: string): Promise<Buffer>, readdir(p: string): Promise<any[]> }} T
 * @param {T} fs
 * @param {{ dropboxRoot: string, archiveRoot: string, map: Record<string, string> }} cfg map：Dropbox 相對目錄 → 封存相對目錄（/ 分隔）
 * @returns {T}
 */
export function withArchiveFallback(fs, { dropboxRoot, archiveRoot, map }) {
  const dirs = Object.entries(map).map(([from, to]) => ({ from: resolve(localPath(dropboxRoot, from)), to: resolve(localPath(archiveRoot, to)) }));
  /** @param {string} p */
  function archived(p) {
    const abs = resolve(p);
    const d = dirs.find((x) => isWithin(x.from, abs));
    return d ? join(d.to, ...abs.slice(d.from.length).split(sep).filter(Boolean)) : null;
  }
  /** @param {(p: string) => Promise<any>} read */
  const fallback = (read) => async (/** @type {string} */ p) => {
    try {
      return await read(p);
    } catch (e) {
      const alt = /** @type {any} */ (e)?.code === 'ENOENT' ? archived(p) : null;
      if (alt === null) throw e;
      return read(alt);
    }
  };
  return { ...fs, readFile: fallback(fs.readFile), readdir: fallback(fs.readdir) };
}

/**
 * 建立多個目錄的雜湊索引（不遞迴；只含一般檔案）。目錄不存在 → ExitError(2)（必要輸入缺席）。
 * @param {{ readFile(p: string): Promise<Buffer>, readdir(p: string): Promise<any[]> }} fs
 * @param {string} dropboxRoot
 * @param {string[]} relDirs 依候選順序
 * @returns {Promise<{ entries: { rel: string, name: string, sha256: string }[], bySha: Map<string, string[]> }>}
 */
export async function buildHashIndex(fs, dropboxRoot, relDirs) {
  /** @type {{ rel: string, name: string, sha256: string }[]} */
  const entries = [];
  for (const dir of relDirs) {
    let ents;
    try {
      ents = await fs.readdir(localPath(dropboxRoot, dir));
    } catch (e) {
      if (/** @type {any} */ (e)?.code === 'ENOENT') throw new ExitError(EXIT_INPUT, `Dropbox 候選目錄不存在：${dir}（若已移到封存區，請以 --archive-root 指定封存根目錄）`);
      throw e;
    }
    const names = ents.filter((x) => x.isFile()).map((x) => x.name).sort();
    for (const name of names) {
      const rel = `${dir}/${name}`;
      entries.push({ rel, name, sha256: sha256Hex(await fs.readFile(localPath(dropboxRoot, rel))) });
    }
  }
  /** @type {Map<string, string[]>} */
  const bySha = new Map();
  for (const e of entries) bySha.set(e.sha256, [...(bySha.get(e.sha256) ?? []), e.rel]);
  return { entries, bySha };
}

/**
 * @typedef {{ rawPath: any, rawSha256: any, rawStage: any }} RawSource
 * @typedef {{ collection: string, assetId: string, text: string }} Finding
 */

/**
 * 建立 rawPath 解析器。報告資料（matched／unmatched／extras／未被引用檔）累積在 stats。
 * @param {object} cfg
 * @param {{ readFile(p: string): Promise<Buffer>, readdir(p: string): Promise<any[]> }} cfg.fs
 * @param {string} cfg.dropboxRoot
 * @param {string} cfg.approvedPrefix
 * @param {{ exoticRawDirs: string[], poseCutoutDirs: string[], limbCutoutDirs: string[] }} cfg.sources
 */
export async function createRawResolver({ fs, dropboxRoot, approvedPrefix, sources }) {
  const exotic = await buildHashIndex(fs, dropboxRoot, sources.exoticRawDirs);
  const poses = await buildHashIndex(fs, dropboxRoot, sources.poseCutoutDirs);
  const limbs = await buildHashIndex(fs, dropboxRoot, sources.limbCutoutDirs);

  /** @type {Record<string, { total: number, matched: number }>} */
  const stats = {};
  /** @type {string[]} */
  const findings = [];
  /** @type {string[]} */
  const notes = [];
  /** @type {Set<string>} */
  const referenced = new Set();

  function count(/** @type {string} */ collection, /** @type {boolean} */ ok) {
    const s = (stats[collection] ??= { total: 0, matched: 0 });
    s.total++;
    if (ok) s.matched++;
  }

  /** @param {string} collection @param {string} assetId @param {string} why @param {any} rawSha @param {any} rawStage */
  function miss(collection, assetId, why, rawSha, rawStage) {
    count(collection, false);
    findings.push(`${assetId}：${why}`);
    return { rawPath: unknown(why), rawSha256: rawSha ?? unknown(why), rawStage };
  }

  /** @param {string} collection @param {string} assetId @param {string[]} hits @param {string} sha @param {any} rawStage */
  function hit(collection, assetId, hits, sha, rawStage) {
    count(collection, true);
    for (const h of hits) referenced.add(h);
    if (hits.length > 1) notes.push(`${assetId}：多個相符檔，取第一個，其餘 ${hits.slice(1).join('、')}`);
    return { rawPath: toRawPath(approvedPrefix, hits[0]), rawSha256: sha, rawStage };
  }

  return {
    stats,
    findings,
    notes,
    /** exotic：以 rawFile 在候選目錄依序找，雜湊等於 rawSha256 為準（§4.2）。 */
    exotic(/** @type {string} */ assetId, /** @type {any} */ src) {
      const rawFile = src?.rawFile;
      const rawSha = src?.rawSha256;
      const stage = 'generated-raw';
      if (typeof rawFile !== 'string' || typeof rawSha !== 'string') {
        return miss('exotic_flat_face', assetId, 'runtime 清冊缺 rawFile／rawSha256', undefined, stage);
      }
      const hits = exotic.entries.filter((e) => e.name === rawFile && e.sha256 === rawSha).map((e) => e.rel);
      if (hits.length === 0) return miss('exotic_flat_face', assetId, 'Dropbox 候選目錄無 SHA256 相符檔', rawSha, stage);
      return hit('exotic_flat_face', assetId, hits, rawSha, stage);
    },
    /** shared／scene：R 的 source.path（Dropbox 根相對）＋ source.sha256，重算實檔確認（§4.3、§4.6）。 */
    async byPath(/** @type {string} */ collection, /** @type {string} */ assetId, /** @type {any} */ src) {
      const rel = src?.path;
      const rawSha = src?.sha256;
      // 26 張 scene cutouts 與 shared 的 batch cutouts 為 cutout；背景成品（batch 頂層）rawStage 標 unknown
      const stage = typeof rel === 'string' && /\/cutouts\/[^/]+$/.test(rel) ? 'cutout' : unknown('來源不在 cutouts 目錄（批次頂層成品，DEV-1 樣例同處理）');
      if (typeof rel !== 'string' || typeof rawSha !== 'string' || !/^[A-Za-z0-9_][A-Za-z0-9_.\-]*(\/[A-Za-z0-9_][A-Za-z0-9_.\-]*)+$/.test(rel) || rel.includes('..')) {
        return miss(collection, assetId, 'runtime 清冊 source.path／sha256 缺漏或格式不合', undefined, stage);
      }
      let bytes;
      try {
        bytes = await fs.readFile(localPath(dropboxRoot, rel));
      } catch (e) {
        if (/** @type {any} */ (e)?.code === 'ENOENT') return miss(collection, assetId, `Dropbox 找不到 ${rel}`, rawSha, stage);
        throw e;
      }
      if (sha256Hex(bytes) !== rawSha) return miss(collection, assetId, `${rel} 實檔 SHA256 與 runtime 清冊不符`, rawSha, stage);
      return hit(collection, assetId, [rel], rawSha, stage);
    },
    /** poses／limb_masks：以輸出檔 SHA256 在 cutout 目錄找位元組相同者（§4.4、§4.5）。 */
    cutoutByOutput(/** @type {'poses'|'limb_masks'} */ collection, /** @type {string} */ assetId, /** @type {string} */ outSha) {
      const idx = collection === 'poses' ? poses : limbs;
      const hits = idx.bySha.get(outSha) ?? [];
      if (hits.length === 0) return miss(collection, assetId, 'Dropbox cutout 目錄無位元組相同檔', outSha, 'cutout');
      return hit(collection, assetId, hits, outSha, 'cutout');
    },
    /** 候選目錄內沒有任何條目引用的檔案（報告用）。 */
    unreferenced() {
      const all = [...exotic.entries, ...poses.entries, ...limbs.entries].map((e) => e.rel);
      return [...new Set(all)].filter((r) => !referenced.has(r)).sort();
    },
  };
}
