// SHINUAN-ART-DEV3（#272）S1｜由 runtime 清冊與實際檔案在記憶體內建出完整寫入計畫（純函式，不寫檔）。
// 來源欄位（source／processing／license 證據等）一律先標 unknown／na 標記，S2～S4 再回填；不產生任何假資料。

import { basename, join, posix } from 'node:path';
import { createCanonicalizer } from './canonical-json.mjs';
import { sha256Hex } from './fs-safe.mjs';
import { createRawResolver } from './dropbox-index.mjs';
import { applyOverrides, loadManualCollections } from './overrides.mjs';
import { applyS2b } from './s2b.mjs';
import { loadArchive, parseCsv } from './antigravity.mjs';
import { applyS3b } from './s3b.mjs';
import { applyS4b, computeTrace, fieldStats, sweepPending } from './s4b.mjs';
import { applyQa, buildEvidence, buildLegacy } from './evidence.mjs';
import { ExitError, EXIT_INPUT } from './fs-safe.mjs';

const REGISTRY_DIR = 'assets/registry';
const INDEX_FILE = `${REGISTRY_DIR}/index.json`;

const unknown = (/** @type {string} */ reason) => ({ state: 'unknown', reason });
const na = (/** @type {string} */ reason) => ({ state: 'na', reason });

const R_PENDING = 'DEV-3 S1 初始匯入尚未取證，待後續回填段落處理';

/** @param {string} repoRoot @param {string} rel */
const abs = (repoRoot, rel) => join(repoRoot, ...rel.split('/'));

/** @param {string} s */
const sanitize = (s) => s.replace(/[^A-Za-z0-9_]/g, '_');

/** 路徑（含位置前綴）轉 assetId 的 key：apps/<app>/… 加 `<app>__` 前綴。 */
function pathKey(/** @type {string} */ rel) {
  const m = /^apps\/([^/]+)\//.exec(rel);
  const stem = posix.basename(rel).replace(/\.[^.]+$/, '');
  return (m ? `${sanitize(m[1])}__` : '') + sanitize(stem);
}

/** 以 readdir 逐段展開含 `*` 的 glob（回傳排序後的 repo 相對路徑，只含檔案）。 */
async function expandGlob(fs, repoRoot, pattern) {
  let current = [''];
  const segs = pattern.split('/');
  for (let i = 0; i < segs.length; i++) {
    const seg = segs[i];
    const last = i === segs.length - 1;
    /** @type {string[]} */
    const next = [];
    for (const base of current) {
      if (!seg.includes('*')) {
        next.push(base ? `${base}/${seg}` : seg);
        continue;
      }
      const re = new RegExp(`^${seg.split('*').map((p) => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')}$`);
      let ents;
      try {
        ents = await fs.readdir(base ? abs(repoRoot, base) : repoRoot);
      } catch (e) {
        if (/** @type {any} */ (e)?.code === 'ENOENT') continue;
        throw e;
      }
      for (const ent of ents) {
        if (!re.test(ent.name)) continue;
        if (last ? !ent.isFile() : !ent.isDirectory()) continue;
        next.push(base ? `${base}/${ent.name}` : ent.name);
      }
    }
    current = next;
  }
  // 非 glob 的固定路徑需確認存在
  const out = [];
  for (const p of current) {
    try {
      const st = await fs.lstat(abs(repoRoot, p));
      if (st.isFile()) out.push(p);
    } catch (e) {
      if (/** @type {any} */ (e)?.code !== 'ENOENT') throw e;
    }
  }
  return out.sort();
}

async function readJson(fs, repoRoot, rel) {
  return JSON.parse((await fs.readFile(abs(repoRoot, rel))).toString('utf8'));
}

/** 建立單一資產條目（來源欄位全標記）。 */
function makeEntry({ assetId, status, classification, runtimeRef, file, sha256, raw }) {
  return {
    assetId,
    version: 1,
    status,
    classification,
    runtimeRef,
    output: { file, sha256 },
    source: {
      origin: unknown(R_PENDING),
      rawPath: raw?.rawPath ?? unknown(R_PENDING),
      rawSha256: raw?.rawSha256 ?? unknown(R_PENDING),
      rawStage: raw?.rawStage ?? unknown(R_PENDING),
      prompt: unknown(R_PENDING),
      generator: unknown(R_PENDING),
      references: unknown(R_PENDING),
      retouch: unknown('沒有人工修圖紀錄（WP-A S03 第 146 行）'),
    },
    processing: unknown(R_PENDING),
    dependsOn: unknown(R_PENDING),
    license: { status: 'unknown', evidence: unknown('授權證據尚未取證，S1 不聲明任何授權狀態') },
    approvals: { qa: unknown(R_PENDING), po: unknown(R_PENDING) },
    history: na('登錄前歷史不回推（DEV1 D2 Q11）'),
  };
}

/**
 * @param {object} cfg
 * @param {{ readFile(p: string): Promise<Buffer>, readdir(p: string): Promise<any[]>, lstat(p: string): Promise<any> }} cfg.fs
 * @param {string} cfg.repoRoot
 * @param {any} cfg.schema
 * @param {any} cfg.curated curated-sources.json 內容
 * @param {string | null} [cfg.dropboxRoot] 有值才回填 rawPath／rawSha256／rawStage（S2a）；null 維持 S1 標記
 * @param {((commit: string, path: string) => Promise<Buffer | null>) | null} [cfg.gitShow] S2b：以 git 讀取指定 commit 的檔案位元組（D13），不存在回 null
 * @param {{ extractRoot: string, zipPath: string, shaListPath: string } | null} [cfg.antigravity] S3b：有值才解析封存並套用 Antigravity 來源鏈（需 dropboxRoot 與 curated.s3b）
 * @param {string | null} [cfg.asOf] --as-of（YYYY-MM-DD）；S4 新增證據副本的 copiedAt／secretScan.date／快照檔名日期（預審 R1 B2）
 * @returns {Promise<{ s2b: any, s3b: any, files: { path: string, rel: string, bytes: Buffer }[], findings: string[], counts: Record<string, number>, rawStats: Record<string, { total: number, matched: number }>, rawNotes: string[], rawUnreferenced: string[] }>}
 */
export async function buildPlan({ fs, repoRoot, schema, curated, dropboxRoot = null, gitShow = null, antigravity = null, asOf = null, overrides = null }) {
  const manual = overrides?.entries ?? {};
  const manualNames = new Set(overrides?.manualCollections ?? []);
  const canon = createCanonicalizer(schema);
  const resolver = dropboxRoot
    ? await createRawResolver({ fs, dropboxRoot, approvedPrefix: curated.index.rawPathPolicy.approvedPrefix, sources: curated.dropboxSources })
    : null;
  /** @type {string[]} */
  const findings = [];
  /** @type {Record<string, any[]>} */
  const byCollection = {};
  /** @type {Map<string, string>} */
  const seen = new Map();
  /** @type {Record<string, string>} */
  const hashCache = {};
  /** @type {Map<string, { it: any, top: any }>} */
  const runtimeItems = new Map();
  /** @type {Map<string, string | null>} */
  const runtimeShaMap = new Map();

  async function realSha(/** @type {string} */ rel) {
    if (!hashCache[rel]) hashCache[rel] = sha256Hex(await fs.readFile(abs(repoRoot, rel)));
    return hashCache[rel];
  }

  /** 加入條目並檢查：assetId 不重複、雜湊與 runtime 清冊一致。 */
  async function add(collection, spec, runtimeSha) {
    const real = await realSha(spec.file);
    if (runtimeSha && runtimeSha !== real) findings.push(`${collection}：${spec.file} 實際雜湊與 runtime 清冊不一致`);
    const assetId = `${collection}:${spec.key}`;
    if (seen.has(assetId)) findings.push(`assetId 衝突：${assetId}（${seen.get(assetId)} 與 ${spec.file}）`);
    seen.set(assetId, spec.file);
    runtimeShaMap.set(assetId, runtimeSha ?? null);
    (byCollection[collection] ??= []).push(
      makeEntry({ assetId, status: spec.status, classification: spec.classification, runtimeRef: spec.runtimeRef, file: spec.file, sha256: real, raw: spec.raw }),
    );
  }

  const idx = curated.index;
  /** @param {string} name */
  const globsOf = (name) => idx.collections.find((c) => c.collection === name).coverageGlobs;

  /** @param {string} collection @param {string[]} manifestFiles */
  async function checkCoverage(collection, manifestFiles) {
    /** @type {Set<string>} */
    const onDisk = new Set();
    for (const g of globsOf(collection)) for (const f of await expandGlob(fs, repoRoot, g)) onDisk.add(f);
    const inManifest = new Set(manifestFiles);
    for (const f of onDisk) if (!inManifest.has(f)) findings.push(`${collection}：${f} 在 coverageGlobs 內但不在 runtime 清冊`);
    for (const f of inManifest) if (!onDisk.has(f)) findings.push(`${collection}：${f} 在 runtime 清冊內但不在 coverageGlobs`);
  }

  // 六份 PNG runtime 清冊（含 ART-02 pattern_masks）
  const pngSpecs = [
    { collection: 'exotic_flat_face', manifest: 'assets/cats/exotic_flat_face/manifest.json', list: 'assets', keyField: 'id' },
    { collection: 'shared_variants', manifest: 'assets/cats/shared_variants/manifest.json', list: 'assets', keyField: 'id' },
    { collection: 'poses', manifest: 'assets/cats/poses/manifest.json', list: 'files', keyField: 'file' },
    { collection: 'limb_masks', manifest: 'assets/cats/limb_masks/manifest.json', list: 'files', keyField: 'file' },
    { collection: 'pattern_masks', manifest: 'assets/cats/pattern_masks/manifest.json', list: 'files', keyField: 'file' },
    { collection: 'scene', manifest: 'assets/scene/manifest.json', list: 'assets', keyField: 'path' },
  ];
  for (const s of pngSpecs) {
    const m = await readJson(fs, repoRoot, s.manifest);
    const dir = posix.dirname(s.manifest);
    /** @type {string[]} */
    const files = [];
    for (const it of m[s.list]) {
      const file = s.keyField === 'path' ? it.path : `${dir}/${it.file}`;
      files.push(file);
      const keyValue = it[s.keyField];
      const key = s.keyField === 'id' ? keyValue : sanitize(posix.basename(file).replace(/\.png$/, ''));
      const assetId = `${s.collection}:${key}`;
      runtimeItems.set(assetId, { it, top: m });
      /** @type {any} */
      let raw = null;
      if (s.collection === 'pattern_masks') raw = { rawSha256: it.sourceSha256, rawStage: 'cutout' };
      else if (resolver) {
        if (s.collection === 'exotic_flat_face') raw = resolver.exotic(assetId, it.source);
        else if (s.collection === 'shared_variants' || s.collection === 'scene') raw = await resolver.byPath(s.collection, assetId, it.source);
        else if (typeof manual[assetId]?.fields['source.rawPath'] === 'string') {
          // D3①：cutout 之後另有後處理者，以覆寫資料綁定（套用時驗證原圖雜湊）
          const f = manual[assetId].fields;
          raw = { rawPath: f['source.rawPath'], rawSha256: f['source.rawSha256'], rawStage: f['source.rawStage'] };
        } else raw = resolver.cutoutByOutput(/** @type {'poses'|'limb_masks'} */ (s.collection), assetId, it.sha256);
      }
      await add(
        s.collection,
        {
          key,
          file,
          status: 'processed',
          classification: 'formal',
          runtimeRef: { manifest: s.manifest, keyField: s.keyField, key: keyValue },
          raw,
        },
        it.sha256,
      );
    }
    await checkCoverage(s.collection, files);
  }

  // Rive
  const riveManifestPath = 'assets/rive/shinuan_cat_core.manifest.json';
  const rm = await readJson(fs, repoRoot, riveManifestPath);
  const riveFormal = new Map([
    [`assets/rive/${rm.file}`, 'file'],
    [`assets/rive/${rm.versionedFile}`, 'versionedFile'],
  ]);
  const riveFiles = [];
  for (const g of globsOf('rive')) riveFiles.push(...(await expandGlob(fs, repoRoot, g)));
  for (const f of riveFormal.keys()) if (!riveFiles.includes(f)) findings.push(`rive：runtime 清冊的 ${f} 不在 coverageGlobs`);
  for (const f of riveFiles.sort()) {
    const keyField = riveFormal.get(f);
    await add(
      'rive',
      {
        key: pathKey(f),
        file: f,
        status: 'processed',
        classification: keyField ? 'formal' : 'test',
        runtimeRef: keyField
          ? { manifest: riveManifestPath, keyField, key: posix.basename(f) }
          : na('Rive 探針或 spike 副本不在 runtime 清冊內（DEV-3 S1 分類為 test）'),
      },
      keyField ? rm.sha256 : null,
    );
  }

  // 參考圖與字型（沒有 JSON runtime 清冊）
  for (const [collection, status, classification, why] of [
    ['art_references', 'raw', 'reference', '參考圖沒有 JSON runtime 清冊'],
    ['fonts', 'processed', 'formal', '字型沒有 JSON runtime 清冊'],
  ]) {
    /** @type {string[]} */
    const list = [];
    for (const g of globsOf(collection)) list.push(...(await expandGlob(fs, repoRoot, g)));
    for (const f of list.sort()) {
      await add(collection, { key: pathKey(f), file: f, status, classification, runtimeRef: na(why) }, null);
    }
  }

  for (const e of byCollection.pattern_masks ?? []) {
    e.history = na('首次納入資產登錄，沒有可回推的登錄前版本歷史');
  }

  // 只繼承版本鏈。來源、狀態與核准仍由策展資料及 Git 證據重建。
  for (const c of idx.collections) {
    let prior;
    try {
      prior = await readJson(fs, repoRoot, c.registryFile);
    } catch (err) {
      if (/** @type {any} */ (err)?.code === 'ENOENT') continue;
      throw err;
    }
    if (prior.collection !== c.collection || !Array.isArray(prior.assets)) {
      throw new ExitError(EXIT_INPUT, `既有清冊結構不符：${c.registryFile}`);
    }
    const previous = new Map();
    for (const old of prior.assets) {
      const chain = Array.isArray(old.history) ? old.history : [];
      if (previous.has(old.assetId) || old.version !== chain.length + 1 ||
          chain.some((/** @type {any} */ h, /** @type {number} */ i) => h.version !== i + 1) ||
          !/^[a-f0-9]{64}$/.test(old.output?.sha256)) {
        throw new ExitError(EXIT_INPUT, `既有清冊版本鏈不符：${old.assetId}`);
      }
      previous.set(old.assetId, old);
    }
    for (const e of byCollection[c.collection] ?? []) {
      const old = previous.get(e.assetId);
      if (!old) continue;
      e.version = old.version;
      if (old.version > 1) e.history = old.history;
      if (old.output.sha256 === e.output.sha256) continue;
      e.history = [...(Array.isArray(old.history) ? old.history : []), {
        version: old.version,
        sha256: old.output.sha256,
        retiredAt: asOf ?? unknown('未指定換版日期'),
        reason: '重建時輸出 SHA-256 與前版不同，保留前版雜湊供追溯。',
        basis: [{ type: 'po-decision', task: 'SHINUAN-ART-DEV3', decision: 'D12' }],
      }];
      e.version++;
    }
  }

  // S2b 回填（curated 有 s2b 區塊才套用）
  const s2bResult = curated.s2b ? await applyS2b({ byCollection, s2b: curated.s2b, repoRoot, fs, gitShow, findings }) : null;

  // S3b 回填（有 --antigravity-* 才套用）
  let s3bResult = null;
  /** @type {any} */
  let archive = null;
  if (antigravity) {
    if (!curated.s3b) throw new ExitError(EXIT_INPUT, '策展表缺 s3b 區塊，無法套用 Antigravity 來源鏈');
    if (!dropboxRoot) throw new ExitError(EXIT_INPUT, '--antigravity-* 必須搭配 --dropbox-root');
    archive = await loadArchive({ fs, ...antigravity, expectedZipSha256: curated.s3b.archiveZipSha256 });
    let csvBytes;
    try {
      csvBytes = await fs.readFile(join(dropboxRoot, ...curated.s3b.csvPath.split('\\')));
    } catch (e) {
      if (/** @type {any} */ (e)?.code === 'ENOENT') throw new ExitError(EXIT_INPUT, `對帳 CSV 不存在：${curated.s3b.csvPath}`);
      throw e;
    }
    const prefix = curated.index.rawPathPolicy.approvedPrefix;
    const readRaw = async (/** @type {string} */ rawPath) => {
      if (!rawPath.toLowerCase().startsWith(prefix.toLowerCase())) throw new ExitError(EXIT_INPUT, `rawPath 不在核准前綴下：${rawPath}`);
      return fs.readFile(join(dropboxRoot, ...rawPath.slice(prefix.length).split('\\')));
    };
    s3bResult = await applyS3b({
      byCollection,
      s3b: curated.s3b,
      aiCollections: curated.s2b?.license?.aiCollections ?? [],
      archive,
      csvRows: parseCsv(csvBytes.toString('utf8')),
      readRaw,
      findings,
    });
  }

  // S4b：references／processing／prompt／dependsOn 與其餘 S1 占位回填（curated 有 s4b 區塊才套用；需 S3b 與 S4）
  /** @type {any} */
  let s4bResult = null;
  if (curated.s4b) {
    if (!antigravity || !s3bResult || !dropboxRoot) throw new ExitError(EXIT_INPUT, 'curated 含 s4b 區塊時必須指定 --dropbox-root 與 --antigravity-*');
    if (!curated.s4) throw new ExitError(EXIT_INPUT, 'curated 含 s4b 區塊時必須同時有 s4 區塊（證據 id 來源）');
    if (curated.s4b.pendingReason !== R_PENDING) throw new ExitError(EXIT_INPUT, 'curated s4b.pendingReason 與 S1 占位理由不一致');
    s4bResult = await applyS4b({
      manualBound: new Set(Object.entries(manual).filter(([id, o]) => /^(poses|limb_masks):/.test(id) && o.fields['source.rawPath']).map(([id]) => id)),
      byCollection,
      s4b: curated.s4b,
      s4Files: curated.s4.files,
      runtimeItems,
      riveManifest: rm,
      linkage: s3bResult.linkage,
      archive,
      dropboxRoot,
      approvedPrefix: curated.index.rawPathPolicy.approvedPrefix,
      repoRoot,
      fs,
      findings,
    });
  }

  // S4：證據副本、approvals.qa 回填、legacy 清冊（curated 有 s4 區塊才套用）
  /** @type {{ rel: string, path: string, bytes: Buffer }[]} */
  const extra = [];
  /** @type {any} */
  let s4Result = null;
  /** @type {any} */
  let evidenceIndexDoc = null;
  if (curated.s4) {
    if (!dropboxRoot) throw new ExitError(EXIT_INPUT, 'curated 含 s4 區塊時必須指定 --dropbox-root');
    const ev = await buildEvidence({
      s4: curated.s4,
      byCollection,
      archive,
      archiveInfo: antigravity ? { zipName: basename(antigravity.zipPath), zipSha256: curated.s3b.archiveZipSha256 } : null,
      dropboxRoot,
      repoRoot,
      asOf,
      fs,
      findings,
    });
    s4Result = { evidence: ev.stats, blocked: ev.blocked, exceptions: ev.exceptions, excluded: ev.excluded, qa: null, legacy: null };
    if (ev.blocked.length === 0) {
      for (const c of ev.copies) extra.push({ rel: c.rel, path: abs(repoRoot, c.rel), bytes: c.bytes });
      evidenceIndexDoc = ev.indexDoc;
      s4Result.qa = applyQa({ byCollection, s4: curated.s4, poGroups: curated.s2b?.poApprovals ?? [], haveIds: new Set((ev.indexDoc?.files ?? []).map((/** @type {any} */ f) => f.id)), idMap: ev.idMap, findings });
      const lg = curated.s4.legacy;
      let csvBytes;
      try {
        csvBytes = await fs.readFile(join(dropboxRoot, ...lg.csvPath.split('\\')));
      } catch (e) {
        if (/** @type {any} */ (e)?.code === 'ENOENT') throw new ExitError(EXIT_INPUT, `legacy 盤點 CSV 不存在：${lg.csvPath}`);
        throw e;
      }
      const legacy = await buildLegacy({ legacy: lg, csvRows: parseCsv(csvBytes.toString('utf8')), dropboxRoot, fs, findings });
      extra.push({ rel: lg.output, path: abs(repoRoot, lg.output), bytes: legacy.bytes });
      s4Result.legacy = { count: legacy.count, byKind: legacy.byKind };
    }
  }

  // S4 策展的舊批次 QA 僅適用首次登錄版本。
  if (s4Result) {
    for (const e of Object.values(byCollection).flat()) {
      if (e.version > 1 && Array.isArray(e.approvals.qa)) {
        for (const record of e.approvals.qa) record.assetVersion = 1;
      }
    }
  }

  for (const e of byCollection.pattern_masks ?? []) {
    if (s4Result && !Array.isArray(e.approvals.qa)) e.approvals.qa = unknown('本次整合尚無獨立 QA 紀錄');
  }

  await applyOverrides({
    byCollection,
    entries: manual,
    findings,
    readRaw: dropboxRoot
      ? (rawPath) => fs.readFile(join(dropboxRoot, ...rawPath.slice(curated.index.rawPathPolicy.approvedPrefix.length).split('\\')))
      : null,
  });

  // S4b 最終掃描（S4 applyQa 之後）與 L1～L7 追溯計算
  /** @type {any} */
  let trace = null;
  if (s4bResult) {
    const pending = sweepPending(byCollection, curated.s4b.pendingReason);
    for (const p of pending) findings.push(`S4b 之後仍有 S1 占位：${p}`);
    /** @type {Map<string, string>} */
    const realShaMap = new Map();
    for (const list of Object.values(byCollection)) for (const e of list) realShaMap.set(e.assetId, await realSha(e.output.file));
    trace = { rows: computeTrace({ byCollection, realSha: realShaMap, runtimeSha: runtimeShaMap, upstreamCount: s4bResult.upstreamCount }), fields: fieldStats(byCollection), s4b: s4bResult, pending };
  }

  Object.assign(byCollection, await loadManualCollections({ collections: idx.collections.filter((c) => manualNames.has(c.collection)), readRepoJson: (rel) => readJson(fs, repoRoot, rel), realSha, checkCoverage, findings }));

  // 組成各份文件
  /** @type {{ rel: string, doc: any }[]} */
  const docs = [];
  for (const c of idx.collections) {
    docs.push({
      rel: c.registryFile,
      doc: {
        kind: 'collection',
        registrySchemaVersion: 1,
        collection: c.collection,
        runtimeManifest: c.runtimeManifest,
        assets: byCollection[c.collection] ?? [],
      },
    });
  }
  if (evidenceIndexDoc) docs.push({ rel: idx.evidenceIndexFile, doc: evidenceIndexDoc });
  docs.push({ rel: INDEX_FILE, doc: idx });

  const files = docs.map(({ rel, doc }) => ({ rel, path: abs(repoRoot, rel), bytes: Buffer.from(canon.serialize(doc), 'utf8'), doc }));
  /** @type {Record<string, number>} */
  const counts = {};
  for (const [k, v] of Object.entries(byCollection)) counts[k] = v.length;
  if (resolver) findings.push(...resolver.findings);
  return {
    s2b: s2bResult,
    s3b: s3bResult,
    s4: s4Result,
    s4b: s4bResult,
    trace,
    extra,
    files,
    findings,
    counts,
    rawStats: resolver?.stats ?? {},
    rawNotes: resolver?.notes ?? [],
    rawUnreferenced: resolver?.unreferenced() ?? [],
  };
}
