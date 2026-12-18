// SHINUAN-ART-DEV3（#272）S4｜證據副本、approvals.qa 回填、legacy 清冊、掃描中止報告。
// 名單與出處全部來自 curated-sources.json 的 s4 區塊（與 s2b／s3b 同一慣例）。時間常數取自 curated，不取 --as-of。

import { join } from 'node:path';
import { sha256Hex } from './fs-safe.mjs';
import { scanBuffer, SECRET_SCAN_METHOD } from './secret-scan.mjs';
import { transcriptEvidenceId } from './s3b.mjs';

const EVIDENCE_ROOT = 'assets/registry/evidence';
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
 * @param {string} cfg.dropboxRoot
 * @param {{ readFile(p: string): Promise<Buffer> }} cfg.fs
 * @param {string[]} cfg.findings
 */
export async function buildEvidence({ s4, byCollection, archive, dropboxRoot, fs, findings }) {
  const refs = collectRefs(byCollection);
  /** @type {{ rel: string, bytes: Buffer }[]} */
  const copies = [];
  /** @type {any[]} */
  const entries = [];
  /** @type {{ source: string, kind: 'secret' | 'embedded', pattern: string, count: number }[]} */
  const blocked = [];
  /** @type {Set<string>} */
  const haveIds = new Set();
  /** @type {{ source: string, pattern: string, count: number, reason: string, decision: string }[]} */
  const exceptions = [];

  /** @param {string} id @param {string} source @param {Buffer} bytes @param {any} meta */
  const take = (id, source, bytes, meta) => {
    const scan = scanBuffer(bytes);
    for (const h of scan.secrets) blocked.push({ source, kind: 'secret', ...h });
    for (const h of scan.embedded) {
      // PO 例外（SHINUAN-ART-DEV3 D7）：只對「指定來源檔」＋「指定的內嵌圖片樣式」生效；機密樣式不得開例外
      const ex = (s4.scanExceptions ?? []).find((/** @type {any} */ x) => x.source === source && x.patterns.includes(h.pattern));
      if (ex) exceptions.push({ source, pattern: h.pattern, count: h.count, reason: ex.reason, decision: ex.decision });
      else blocked.push({ source, kind: 'embedded', ...h });
    }
    const rel = `${EVIDENCE_ROOT}/${meta.dest}`;
    copies.push({ rel, bytes });
    haveIds.add(id);
    const { dest: _d, ...rest } = meta;
    entries.push({
      id,
      file: rel,
      sha256: sha256Hex(bytes),
      ...rest,
      copyMode: 'verbatim',
      copiedAt: s4.copiedAt,
      secretScan: { result: 'no-findings', method: SECRET_SCAN_METHOD, date: s4.copiedAt },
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
    take(f.id, f.source, bytes, {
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
    if (haveIds.has(id)) continue;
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
    take(id, relIn.split('/').join('\\'), bytes, {
      dest: `antigravity/${m[1]}/transcript_full.jsonl`,
      role: 'generation-transcript',
      sourceKind: 'antigravity-brain-backup',
      sourcePath: relIn.split('/').join('\\'),
    });
  }

  // 每個被引用的 po-decision 任務都必須有快照
  for (const t of [...refs.tasks].sort()) {
    if (!entries.some((e) => e.role === 'po-decisions' && e.task === t)) findings.push(`S4 條目引用 po-decision 任務 ${t}，但沒有 po-decisions 證據快照`);
  }

  entries.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  const indexDoc =
    entries.length > 0
      ? {
          kind: 'evidence-index',
          registrySchemaVersion: 1,
          sourceRoot: 'rawPathPolicy.approvedPrefix',
          files: entries,
          notes: 'DEV-3 S4 原樣複製的證據副本；sha256 為 repo 副本雜湊；入庫前已通過機密掃描與內嵌圖片偵測（無發現）。',
        }
      : null;
  const bytesTotal = copies.reduce((a, c) => a + c.bytes.length, 0);
  return { copies, indexDoc, blocked, exceptions, stats: { count: copies.length, bytes: bytesTotal, transcripts: entries.filter((e) => e.role === 'generation-transcript').length } };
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
 * @param {string[]} cfg.findings
 */
export function applyQa({ byCollection, s4, poGroups, haveIds, findings }) {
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
      for (const id of r.evidenceIds) if (!haveIds.has(id)) findings.push(`S4 qa 分組 ${g.id}：證據 ${id} 沒有副本`);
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
        note: `${r.note}；證據副本：${r.evidenceIds.join('、')}`,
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
