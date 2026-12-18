// SHINUAN-ART-DEV3（#272）S4｜證據副本、approvals.qa 回填、legacy 清冊、掃描中止報告。
// 名單與出處全部來自 curated-sources.json 的 s4 區塊（與 s2b／s3b 同一慣例）。
// 日期規則（設計 §2.3 第 2、3 點；預審 R1 B1／B2）：新增副本的 copiedAt／secretScan.date／快照檔名取 --as-of；
// 同來源同 sha256 的既有副本沿用 evidence-index 內的舊 id、檔名與日期；既有副本位元組不同一律結束碼 1，不覆寫。

import { join } from 'node:path';
import { sha256Hex } from './fs-safe.mjs';
import { scanBuffer, SECRET_SCAN_METHOD } from './secret-scan.mjs';
import { transcriptEvidenceId } from './s3b.mjs';

const EVIDENCE_ROOT = 'assets/registry/evidence';
const EVIDENCE_INDEX_REL = `${EVIDENCE_ROOT}/index.json`;
/** curated s4.files 的 id／dest 日期佔位，新增副本時代入 --as-of 的 YYYYMMDD。 */
export const DATE_TOKEN = '{date}';
const unknown = (/** @type {string} */ reason) => ({ state: 'unknown', reason });

/** 走訪所有條目，收集被引用的 evidence id 與 po-decision 任務。 */
export function collectRefs(/** @type {Record<string, any[]>} */ byCollection) {
  /** @type {Set<string>} */
  const ids = new Set();
  /** @type {Set<string>} */
  const tasks = new Set();
  const walk = (/** @type {any} */ o) => {
    if (Array.isArray(o)) o.forEach(walk);
    else if (o && typeof o === 'object') {
      if (o.type === 'evidence' && typeof o.id === 'string') ids.add(o.id);
      if (o.type === 'po-decision' && typeof o.task === 'string') tasks.add(o.task);
      Object.values(o).forEach(walk);
    }
  };
  walk(byCollection);
  return { ids, tasks };
}

/**
 * 複製證據、掃描、建 evidence-index 文件。
 * @param {object} cfg
 * @param {any} cfg.s4
 * @param {Record<string, any[]>} cfg.byCollection
 * @param {any | null} cfg.archive loadArchive 結果（沒有 --antigravity-* 為 null）
 * @param {{ zipName: string, zipSha256: string } | null} [cfg.archiveInfo] 封存 zip 檔名與 SHA256（寫入 index 頂層 notes；Q5 A）
 * @param {string} cfg.dropboxRoot
 * @param {string} cfg.repoRoot 讀取既有 evidence-index 與既有副本
 * @param {string | null} [cfg.asOf] --as-of（YYYY-MM-DD）；沒有時不得新增副本（check）
 * @param {{ readFile(p: string): Promise<Buffer> }} cfg.fs
 * @param {string[]} cfg.findings
 */
export async function buildEvidence({ s4, byCollection, archive, archiveInfo = null, dropboxRoot, repoRoot, asOf = null, fs, findings }) {
  const refs = collectRefs(byCollection);
  /** @type {{ rel: string, bytes: Buffer }[]} */
  const copies = [];
  /** @type {any[]} */
  const entries = [];
  /** @type {{ source: string, kind: 'secret' | 'embedded', pattern: string, count: number }[]} */
  const blocked = [];
  /** curated 樣板 id（含 transcript id）是否已處理 */
  /** @type {Set<string>} */
  const taken = new Set();
  /** 樣板 id → 實際 id（{date} 代入後或沿用舊條目） */
  /** @type {Map<string, string>} */
  const idMap = new Map();
  /** @type {{ source: string, pattern: string, count: number, reason: string, decision: string }[]} */
  const exceptions = [];
  const stamp = asOf ? asOf.split('-').join('') : null;

  /** 讀 repo 內檔案；不存在回 null。 */
  const readRepo = async (/** @type {string} */ rel) => {
    try {
      return await fs.readFile(join(repoRoot, ...rel.split('/')));
    } catch (e) {
      if (/** @type {any} */ (e)?.code === 'ENOENT') return null;
      throw e;
    }
  };
  const priorBytes = await readRepo(EVIDENCE_INDEX_REL);
  /** @type {any[]} */
  const prior = priorBytes ? (JSON.parse(priorBytes.toString('utf8')).files ?? []) : [];
  /** 已被本次沿用的既有條目（以 file 識別） */
  /** @type {Set<string>} */
  const reused = new Set();

  /** @param {string} tmplId @param {string} source @param {Buffer} bytes @param {any} meta */
  const take = async (tmplId, source, bytes, meta) => {
    taken.add(tmplId);
    const sha = sha256Hex(bytes);
    const scan = scanBuffer(bytes);
    for (const h of scan.secrets) blocked.push({ source, kind: 'secret', ...h });
    /** @type {string[]} */
    const exNotes = [];
    for (const h of scan.embedded) {
      // PO 例外（SHINUAN-ART-DEV3 D7）：只對「指定來源檔＋釘住的來源 sha256」＋「指定的內嵌圖片樣式」生效；機密樣式不得開例外（預審 R1 N3）
      const ex = (s4.scanExceptions ?? []).find((/** @type {any} */ x) => x.source === source && x.sha256 === sha && x.patterns.includes(h.pattern));
      if (ex) {
        exceptions.push({ source, pattern: h.pattern, count: h.count, reason: ex.reason, decision: ex.decision });
        exNotes.push(`內嵌圖片偵測有 1 個樣式命中 ${h.count} 次，依 ${ex.decision} 例外放行（例外只對此來源檔與 sha256 生效）：${ex.reason}`);
      } else blocked.push({ source, kind: 'embedded', ...h });
    }

    // 同來源同 sha256 的既有條目：沿用舊 id、檔名與日期（設計 §2.3 第 2 點）
    const old = prior.find((p) => !reused.has(p.file) && p.sourceKind === meta.sourceKind && p.sourcePath === meta.sourcePath && p.sha256 === sha);
    let id;
    let rel;
    let copiedAt;
    let scanDate;
    if (old) {
      reused.add(old.file);
      id = old.id;
      rel = old.file;
      copiedAt = old.copiedAt;
      scanDate = old.secretScan?.date ?? old.copiedAt;
    } else {
      if (!asOf || !stamp) {
        findings.push(`S4 證據 ${tmplId}（${source}）需要新增副本，但未提供 --as-of；check 只核對既有副本`);
        return;
      }
      id = tmplId.split(DATE_TOKEN).join(stamp);
      rel = `${EVIDENCE_ROOT}/${meta.dest.split(DATE_TOKEN).join(stamp)}`;
      copiedAt = asOf;
      scanDate = asOf;
      if (prior.some((p) => p.id === id || p.file === rel)) {
        findings.push(`S4 證據 ${id}：evidence-index 已有同 id 或同檔名、但來源 SHA256 不同的副本，不得覆寫（REG §3.4 第 7 點）；請以其他日期另存新快照`);
        idMap.set(tmplId, id);
        return;
      }
    }
    idMap.set(tmplId, id);
    // 副本不可覆寫（設計 §2.3 第 3 點）：目標已存在且 SHA256 不同 → 結束碼 1，不寫入
    const disk = await readRepo(rel);
    if (disk && sha256Hex(disk) !== sha) {
      findings.push(`S4 證據副本 ${rel} 已存在且 SHA256 與${old ? ' evidence-index 記錄' : '本次來源'}不同，不得覆寫（REG §3.4 第 7 點）；來源有增修時請另存帶日期的新快照`);
      return;
    }
    copies.push({ rel, bytes });
    const { dest: _d, notes: baseNotes, ...rest } = meta;
    const notes = [baseNotes, ...exNotes].filter(Boolean).join('；');
    entries.push({
      id,
      file: rel,
      sha256: sha,
      ...rest,
      copyMode: 'verbatim',
      copiedAt,
      secretScan: { result: 'no-findings', method: SECRET_SCAN_METHOD, date: scanDate },
      ...(notes ? { notes } : {}),
    });
  };

  for (const f of s4.files) {
    let bytes;
    try {
      bytes = await fs.readFile(join(dropboxRoot, ...f.source.split('\\')));
    } catch (e) {
      if (/** @type {any} */ (e)?.code === 'ENOENT') {
        findings.push(`S4 證據來源不存在：${f.source}`);
        continue;
      }
      throw e;
    }
    await take(f.id, f.source, bytes, {
      dest: f.dest,
      role: f.role,
      ...(f.task ? { task: f.task } : {}),
      sourceKind: 'dropbox',
      sourcePath: f.source,
      ...(f.notes ? { notes: f.notes } : {}),
    });
  }

  // 被條目引用的 transcript：以雜湊驗證讀取（archive.readVerified）
  for (const id of [...refs.ids].sort()) {
    if (taken.has(id)) continue;
    const m = /^antigravity\.(.+)\.transcript$/.exec(id);
    if (!m || transcriptEvidenceId(m[1]) !== id) {
      findings.push(`S4 條目引用的證據 ${id} 沒有對應的 curated s4.files 項目`);
      continue;
    }
    if (!archive) {
      findings.push(`S4 條目引用 ${id}，但未提供 --antigravity-* 封存`);
      continue;
    }
    const relIn = `${m[1]}/.system_generated/logs/transcript_full.jsonl`;
    const bytes = await archive.readVerified(relIn);
    await take(id, relIn.split('/').join('\\'), bytes, {
      dest: `antigravity/${m[1]}/transcript_full.jsonl`,
      role: 'generation-transcript',
      sourceKind: 'antigravity-brain-backup',
      sourcePath: relIn.split('/').join('\\'),
    });
  }

  // 未被本次沿用的既有條目（例如來源增修前的舊快照）：保留，不刪不改；先核對磁碟副本
  let carried = 0;
  for (const p of prior) {
    if (reused.has(p.file)) continue;
    const disk = await readRepo(p.file);
    if (!disk) {
      findings.push(`S4 evidence-index 既有條目 ${p.id} 的副本 ${p.file} 不存在`);
      continue;
    }
    if (sha256Hex(disk) !== p.sha256) {
      findings.push(`S4 證據副本 ${p.file} 的 SHA256 與 evidence-index 記錄不同，不得覆寫（REG §3.4 第 7 點）`);
      continue;
    }
    entries.push(p);
    carried++;
  }

  // 每個被引用的 po-decision 任務都必須有快照
  for (const t of [...refs.tasks].sort()) {
    if (!entries.some((e) => e.role === 'po-decisions' && e.task === t)) findings.push(`S4 條目引用 po-decision 任務 ${t}，但沒有 po-decisions 證據快照`);
  }

  // 排除清單（只列名稱與原因，供報告引用）：封存內未被條目引用的 transcript；策展表列出但沒有條目或 qa 分組引用的檔案
  const qaIds = new Set((s4.qaApprovals ?? []).flatMap((/** @type {any} */ g) => g.records.flatMap((/** @type {any} */ r) => r.evidenceIds)));
  const excluded = {
    transcripts: archive ? archive.transcripts.filter((/** @type {string} */ rel) => !refs.ids.has(transcriptEvidenceId(rel.split('/')[0]))) : [],
    curatedUnreferenced: s4.files
      .filter((/** @type {any} */ f) => !refs.ids.has(f.id) && !qaIds.has(f.id) && !(f.role === 'po-decisions' && refs.tasks.has(f.task)))
      .map((/** @type {any} */ f) => f.source),
  };

  entries.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  const scanNote = exceptions.length > 0 ? '機密掃描無命中；內嵌圖片偵測只有 PO 例外檔（原因見該條目 notes），其餘無命中' : '機密掃描與內嵌圖片偵測皆無命中';
  const archiveNote = archiveInfo
    ? `generation-transcript 取自 Antigravity 封存 ${archiveInfo.zipName}（SHA256 ${archiveInfo.zipSha256}），sourcePath 相對封存內 brain 根目錄；封存檔名、位置與雜湊依 SHINUAN-ART-DEV1 D10（見 SHINUAN-ART-DEV1 po-decisions 快照）。`
    : '';
  const indexDoc =
    entries.length > 0
      ? {
          kind: 'evidence-index',
          registrySchemaVersion: 1,
          sourceRoot: 'rawPathPolicy.approvedPrefix',
          files: entries,
          notes: `DEV-3 S4 原樣複製的證據副本；sha256 為 repo 副本雜湊；副本不可覆寫，來源增修時另存帶日期的新快照；入庫前${scanNote}。${archiveNote}`,
        }
      : null;
  const bytesTotal = copies.reduce((a, c) => a + c.bytes.length, 0);
  return {
    copies,
    indexDoc,
    blocked,
    exceptions,
    excluded,
    idMap,
    stats: { count: copies.length, bytes: bytesTotal, transcripts: entries.filter((e) => e.role === 'generation-transcript').length, carried, indexed: entries.length },
  };
}

/** 機密／內嵌圖片命中時的中止報告（只列檔名、樣式名稱、次數，不含內容）。 */
export function renderBlockedReport(/** @type {{ source: string, kind: string, pattern: string, count: number }[]} */ blocked) {
  const L = ['# DEV-3 S4 證據掃描中止報告', '', '機密掃描或內嵌圖片偵測有命中，依 PO 裁定 Q16 A 整批停止：未複製任何證據、未寫入 evidence-index。本報告只列檔名、樣式名稱與命中次數，不含命中內容。', '', '| 來源檔（相對核准前綴／封存根目錄） | 類別 | 樣式 | 命中次數 |', '| --- | --- | --- | --- |'];
  for (const b of [...blocked].sort((x, y) => (x.source + x.pattern < y.source + y.pattern ? -1 : 1))) {
    L.push(`| ${b.source.replace(/\|/g, '\\|')} | ${b.kind === 'secret' ? '機密' : '內嵌圖片'} | ${b.pattern.replace(/\|/g, '\\|')} | ${b.count} |`);
  }
  return `${L.join('\n')}\n`;
}

/**
 * approvals.qa 回填（Q13 B；task-package §7.6 第 11 點）。
 * @param {object} cfg
 * @param {Record<string, any[]>} cfg.byCollection
 * @param {any} cfg.s4
 * @param {any[]} cfg.poGroups curated.s2b.poApprovals
 * @param {Set<string>} cfg.haveIds 已有副本的證據 id
 * @param {Map<string, string>} [cfg.idMap] curated 樣板 id（含 {date}）→ 實際證據 id
 * @param {string[]} cfg.findings
 */
export function applyQa({ byCollection, s4, poGroups, haveIds, idMap = new Map(), findings }) {
  const real = (/** @type {string} */ id) => idMap.get(id) ?? id;
  /** @type {Map<string, any>} */
  const byFile = new Map();
  for (const list of Object.values(byCollection)) for (const e of list) byFile.set(e.output.file, e);
  /** @type {Record<string, number>} */
  const perGroup = {};
  const hashBind = unknown(s4.qaNoHashReason);
  for (const g of s4.qaApprovals) {
    /** @type {string[]} */
    let files = g.files ?? [];
    if (g.poGroup) {
      const src = poGroups.find((p) => p.id === g.poGroup);
      if (!src) {
        findings.push(`S4 qa 分組 ${g.id}：找不到 s2b 批次核准分組 ${g.poGroup}`);
        continue;
      }
      files = src.files;
    }
    for (const r of g.records) {
      for (const id of r.evidenceIds.map(real)) if (!haveIds.has(id)) findings.push(`S4 qa 分組 ${g.id}：證據 ${id} 沒有副本`);
    }
    let n = 0;
    for (const file of files) {
      const e = byFile.get(file);
      if (!e) {
        findings.push(`S4 qa 分組 ${g.id}：${file} 不在登錄內`);
        continue;
      }
      const recs = g.records.map((/** @type {any} */ r) => ({
        result: r.result,
        method: r.method,
        actor: r.actor ?? unknown(s4.qaActorUnknownReason),
        date: r.date ?? unknown(s4.qaDateUnknownReason),
        basis: r.basis,
        boundSha256: hashBind,
        assetVersion: e.version,
        note: `${r.note}；證據副本：${r.evidenceIds.map(real).join('、')}`,
      }));
      if (Array.isArray(e.approvals.qa)) {
        if (!g.append) {
          findings.push(`S4 qa 重複：${e.assetId} 同時屬於多個分組`);
          continue;
        }
        e.approvals.qa.push(...recs);
      } else {
        e.approvals.qa = recs;
      }
      n++;
    }
    perGroup[g.id] = n;
  }
  /** @type {string[]} */
  const stillUnknown = [];
  for (const list of Object.values(byCollection)) {
    for (const e of list) {
      if (!Array.isArray(e.approvals.qa)) {
        e.approvals.qa = unknown(s4.qaNotFoundReason);
        stillUnknown.push(e.assetId);
      }
    }
  }
  return { perGroup, filled: Object.values(byCollection).flat().length - stillUnknown.length, stillUnknown: stillUnknown.sort() };
}

const KIND_ORDER = ['superseded-raw', 'abandoned', 'historical-batch', 'pilot'];

/**
 * legacy 清冊（設計 §9；Q14 A）。雜湊由工具重算並與 CSV 比對。
 * @param {object} cfg
 * @param {any} cfg.legacy
 * @param {Record<string, string>[]} cfg.csvRows
 * @param {string} cfg.dropboxRoot
 * @param {{ readFile(p: string): Promise<Buffer> }} cfg.fs
 * @param {string[]} cfg.findings
 */
export async function buildLegacy({ legacy, csvRows, dropboxRoot, fs, findings }) {
  /** @type {Map<string, any>} */
  const picked = new Map();
  const explicit = new Map(legacy.explicit.map((/** @type {any} */ x) => [x.inventoryId, x]));
  for (const r of csvRows) {
    if (!r.inventory_id) continue;
    const excluded = legacy.excludePathContains.some((/** @type {string} */ s) => r.path.includes(s));
    if (explicit.has(r.inventory_id) || (r.class === legacy.csvClass && !excluded)) picked.set(r.inventory_id, r);
  }
  for (const id of explicit.keys()) if (!picked.has(/** @type {string} */ (id))) findings.push(`S4 legacy：CSV 找不到 ${id}`);
  /** @type {any[]} */
  const rows = [];
  for (const [id, r] of picked) {
    const ex = explicit.get(id);
    let bytes;
    try {
      bytes = await fs.readFile(join(dropboxRoot, ...r.path.split('/')));
    } catch (e) {
      if (/** @type {any} */ (e)?.code === 'ENOENT') {
        findings.push(`S4 legacy：檔案不存在 ${r.path}`);
        continue;
      }
      throw e;
    }
    const sha = sha256Hex(bytes);
    if (sha !== r.sha256_bytes) findings.push(`S4 legacy：${r.path} 重算 SHA-256 與盤點 CSV 不符`);
    rows.push({
      kind: ex?.kind ?? (r.path.startsWith(legacy.pilotPrefix) ? 'pilot' : 'historical-batch'),
      location: r.path.split('/').join('\\'),
      sha,
      replacedBy: ex && ex.replacedBy.length > 0 ? ex.replacedBy.join('、') : '無',
      basis: ex?.basis ?? `ART-01 盤點 CSV class=${legacy.csvClass}（${r.subclass}）`,
      notes: `CSV ${id}；${bytes.length} bytes${ex?.note ? `；${ex.note}` : ''}`,
    });
  }
  rows.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || (a.location < b.location ? -1 : a.location > b.location ? 1 : 0));
  const esc = (/** @type {string} */ s) => s.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const L = [
    '# ART-LEGACY-INVENTORY｜美術 legacy 清冊',
    '',
    '本檔由 `scripts/art-registry/migrate.mjs build` 產生（DEV-3 S4，Q14 A），內容只取決於輸入，不含時間。收錄已被取代、已放棄、歷史批次與試產（pilot）的檔案；這些檔案不進入資產登錄（asset registry）。SHA256 由工具對核准前綴下的檔案位元組重算，並與 ART-01 盤點 CSV 比對一致。',
    '',
    `共 ${rows.length} 筆。`,
    '',
    '| legacyId | 位置（相對核准前綴） | SHA256 | 種類 | 取代者（assetId） | 依據 | 備註 |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];
  rows.forEach((r, i) => L.push(`| LEG-${String(i + 1).padStart(4, '0')} | ${esc(r.location)} | ${r.sha} | ${r.kind} | ${esc(r.replacedBy)} | ${esc(r.basis)} | ${esc(r.notes)} |`));
  return { bytes: Buffer.from(`${L.join('\n')}\n`, 'utf8'), count: rows.length, byKind: Object.fromEntries(KIND_ORDER.map((k) => [k, rows.filter((r) => r.kind === k).length])) };
}
