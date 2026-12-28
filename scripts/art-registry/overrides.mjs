// SHINUAN-ART-REGISTRY-398（D4）｜人工補登覆寫：資料在 manual-overrides.json，產生器套用後才比對。
import { join } from 'node:path';
import { sha256Hex } from './fs-safe.mjs';

/** 可覆寫欄位。assetId、output、runtimeRef 一律由產生器決定，不可覆寫。 */
export const OVERRIDE_FIELDS = [
  'version', 'status', 'classification', 'reserved',
  'source.origin', 'source.rawPath', 'source.rawSha256', 'source.rawStage', 'source.prompt', 'source.generator', 'source.references', 'source.retouch',
  'processing', 'dependsOn', 'license', 'approvals.qa', 'approvals.po', 'history',
];

const getField = (/** @type {any} */ o, /** @type {string} */ path) => path.split('.').reduce((v, k) => v?.[k], o);

function setField(/** @type {any} */ o, /** @type {string} */ path, /** @type {any} */ value) {
  const keys = path.split('.');
  const last = /** @type {string} */ (keys.pop());
  const target = keys.reduce((v, k) => v[k], o);
  target[last] = value;
}

/** 物件鍵排序後序列化，只用於判斷兩個值是否相同。 */
function stable(/** @type {any} */ v) {
  if (Array.isArray(v)) return `[${v.map(stable).join(',')}]`;
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${stable(v[k])}`).join(',')}}`;
  return JSON.stringify(v) ?? 'undefined';
}

/**
 * 套用覆寫。條目不存在、輸出雜湊已換版、欄位不在白名單、覆寫的原圖無法以雜湊驗證，一律記為 finding。
 * @param {object} cfg
 * @param {Record<string, any[]>} cfg.byCollection
 * @param {Record<string, { outputSha256: string, fields: Record<string, any> }>} cfg.entries
 * @param {string[]} cfg.findings
 * @param {((rawPath: string) => Promise<Buffer>) | null} cfg.readRaw
 */
export async function applyOverrides({ byCollection, entries, findings, readRaw }) {
  const byId = new Map(Object.values(byCollection).flat().map((e) => [e.assetId, e]));
  for (const [assetId, o] of Object.entries(entries)) {
    const e = byId.get(assetId);
    if (!e) {
      findings.push(`覆寫：${assetId} 沒有對應的登錄條目`);
      continue;
    }
    if (o.outputSha256 !== e.output.sha256) {
      findings.push(`覆寫：${assetId} 的輸出已換版，覆寫資料須重新補登`);
      continue;
    }
    for (const [field, value] of Object.entries(o.fields)) {
      if (!OVERRIDE_FIELDS.includes(field)) {
        findings.push(`覆寫：${assetId} 不允許覆寫 ${field}`);
        continue;
      }
      setField(e, field, structuredClone(value));
    }
    const rawPath = o.fields['source.rawPath'];
    if (readRaw && typeof rawPath === 'string') {
      let actual = null;
      try {
        actual = sha256Hex(await readRaw(rawPath));
      } catch (err) {
        if (!['ENOENT', undefined].includes(/** @type {any} */ (err)?.code)) throw err;
      }
      if (actual !== e.source.rawSha256) findings.push(`覆寫：${assetId} 的原圖不存在或 SHA-256 不符`);
    }
  }
}

/**
 * 整份由人工維護的集合：原樣保留，但逐筆驗證 runtime 清冊、實檔雜湊與 coverageGlobs。
 * @param {object} cfg
 * @param {any[]} cfg.collections curated.index.collections 中列為人工維護者
 * @param {(rel: string) => Promise<any>} cfg.readRepoJson
 * @param {(rel: string) => Promise<string>} cfg.realSha
 * @param {(collection: string, manifestFiles: string[]) => Promise<void>} cfg.checkCoverage
 * @param {string[]} cfg.findings
 */
export async function loadManualCollections({ collections, readRepoJson, realSha, checkCoverage, findings }) {
  /** @type {Record<string, any[]>} */
  const out = {};
  for (const c of collections) {
    const doc = await readRepoJson(c.registryFile);
    const manifest = await readRepoJson(c.runtimeManifest);
    const listed = new Set((manifest.files ?? manifest.assets).map((/** @type {any} */ it) => it.path ?? join(c.runtimeManifest, '..', it.file).replaceAll('\\', '/')));
    await checkCoverage(c.collection, [...listed]);
    for (const e of doc.assets) {
      if (!listed.delete(e.output.file)) findings.push(`${c.collection}：${e.output.file} 不在 runtime 清冊或重複登錄`);
      if ((await realSha(e.output.file)) !== e.output.sha256) findings.push(`${c.collection}：${e.output.file} 實際雜湊與登錄不一致`);
    }
    for (const f of listed) findings.push(`${c.collection}：${f} 在 runtime 清冊內但沒有登錄條目`);
    out[c.collection] = doc.assets;
  }
  return out;
}

/**
 * 比較產生結果與 repo 既有清冊，取出人工補登的差異（產生覆寫資料檔用）。
 * @param {{ doc: any }[]} generated
 * @param {(rel: string) => Promise<any>} readRepoJson
 */
export async function extractOverrides(generated, readRepoJson) {
  /** @type {Record<string, { outputSha256: string, fields: Record<string, any> }>} */
  const entries = {};
  for (const { rel, doc } of /** @type {any[]} */ (generated)) {
    if (doc.kind !== 'collection') continue;
    const prior = new Map((await readRepoJson(rel)).assets.map((/** @type {any} */ a) => [a.assetId, a]));
    for (const e of doc.assets) {
      const old = /** @type {any} */ (prior.get(e.assetId));
      if (!old) continue;
      /** @type {Record<string, any>} */
      const fields = {};
      for (const f of OVERRIDE_FIELDS) {
        const value = getField(old, f);
        if (value !== undefined && stable(value) !== stable(getField(e, f))) fields[f] = value;
      }
      // 原圖三欄一組：有覆寫路徑時一併保存雜湊與階段
      if ('source.rawPath' in fields) for (const f of ['source.rawSha256', 'source.rawStage']) fields[f] = getField(old, f);
      if (Object.keys(fields).length) entries[e.assetId] = { outputSha256: old.output.sha256, fields };
    }
  }
  return entries;
}
