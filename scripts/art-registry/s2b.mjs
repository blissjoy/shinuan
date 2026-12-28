// SHINUAN-ART-DEV3（#272）S2b｜status／待用（D8）／D13 雜湊綁定／授權（D9）／dependsOn／批次核准（Q13 B）。
// 純函式：就地修改 buildPlan 已建好的條目；所有名單與出處來自 curated-sources.json 的 s2b 區塊，程式不內嵌資料。
// generator／prompt／processing／Antigravity 相關 origin 不在本段處理（S3b／S4）。

import { join, posix } from 'node:path';
import { sha256Hex } from './fs-safe.mjs';

const unknown = (/** @type {string} */ reason) => ({ state: 'unknown', reason });

const R_NO_HASH_BIND = '任務層級核准，沒有逐版本雜湊綁定（WP-A-report 第 148 行）';
const R_PO_UNCOVERED = 'Q13 B 未涵蓋：盤點沒有任務層級或逐資產的 PO 核准紀錄可回填';
const R_QA_PENDING = '逐資產 QA 紀錄未回填：QA 報告副本屬 DEV-3 S4 證據，待 PO 裁定是否補登';

/**
 * @param {object} cfg
 * @param {Record<string, any[]>} cfg.byCollection
 * @param {any} cfg.s2b curated.s2b
 * @param {string} cfg.repoRoot
 * @param {{ readFile(p: string): Promise<Buffer> }} cfg.fs
 * @param {((commit: string, path: string) => Promise<Buffer | null>) | null} cfg.gitShow
 * @param {string[]} cfg.findings
 */
export async function applyS2b({ byCollection, s2b, repoRoot, fs, gitShow, findings }) {
  /** @type {Map<string, any>} */
  const byFile = new Map();
  /** @type {Map<string, any>} */
  const byId = new Map();
  for (const list of Object.values(byCollection)) {
    for (const e of list) {
      byFile.set(e.output.file, e);
      byId.set(e.assetId, e);
    }
  }
  const all = [...byId.values()];
  for (const e of all) {
    e.approvals.po = unknown(R_PO_UNCOVERED);
    e.approvals.qa = unknown(R_QA_PENDING);
  }

  for (const e of byCollection.pattern_masks ?? []) {
    e.approvals.po = unknown('尚無逐資產 PO 核准紀錄');
    e.approvals.qa = unknown('本次整合尚無獨立 QA 紀錄');
  }

  // Q13 B 批次核准
  let poFilled = 0;
  for (const g of s2b.poApprovals) {
    for (const file of g.files) {
      const e = byFile.get(file);
      if (!e) {
        findings.push(`S2b 批次核准 ${g.id}：${file} 不在登錄內`);
        continue;
      }
      if (Array.isArray(e.approvals.po)) {
        findings.push(`S2b 批次核准重複：${e.assetId} 同時屬於多個分組`);
        continue;
      }
      e.approvals.po = g.records.map((/** @type {any} */ r) => ({
        decision: r.decision,
        approver: 'PO',
        date: g.date,
        basis: r.basis,
        boundSha256: unknown(R_NO_HASH_BIND),
        assetVersion: 1, // Q13 B 只涵蓋原始批次
        note: r.note,
      }));
      poFilled++;
    }
  }

  // D13：poses 以 git 實查位元組 SHA-256
  /** @type {{ file: string, assetId: string, outputSha: string, commitSha: string, match: boolean }[]} */
  const d13Rows = [];
  const d = s2b.d13;
  const poses = byCollection[d.collection] ?? [];
  // D3②：原版姿勢綁 d.commit；之後新增者改綁各自入庫 commit（不追認 PO 核准）
  const intakeOf = (/** @type {any} */ e) => (d.intake ?? []).find((/** @type {any} */ g) => new RegExp(g.match).test(e.output.file.split('/').pop()));
  const originals = poses.filter((e) => !intakeOf(e));
  if (originals.length !== d.expectedCount) findings.push(`S2b D13：${d.collection} 預期原版 ${d.expectedCount} 筆，實際 ${originals.length} 筆`);
  if (!gitShow) throw new Error('D13 需要 git 查詢能力（gitShow）');
  for (const g of d.intake ?? []) {
    const added = poses.filter((e) => intakeOf(e) === g);
    if (added.length !== g.expectedCount) findings.push(`S2b D13：入庫 ${g.commit.slice(0, 8)} 預期 ${g.expectedCount} 筆，實際 ${added.length} 筆`);
    for (const e of added) {
      const blob = await gitShow(g.commit, e.output.file);
      if (!blob || sha256Hex(blob) !== e.output.sha256) findings.push(`S2b D13：${e.output.file} 與入庫 commit ${g.commit} 內容不一致`);
    }
  }
  // N-8：已換圖而沒有升版的原版須在 replaced 明列，且目前位元組等於換圖 commit 內容；未列名而不符者報錯
  const replaced = new Set(d.replaced?.files ?? []);
  const unusedReplaced = new Set(replaced);
  for (const e of originals) {
    const blob = await gitShow(d.commit, e.output.file);
    if (!blob) {
      findings.push(`S2b D13：${e.output.file} 在 commit ${d.commit} 不存在`);
      continue;
    }
    const commitSha = sha256Hex(blob);
    const match = commitSha === e.output.sha256;
    d13Rows.push({ file: e.output.file, assetId: e.assetId, outputSha: e.output.sha256, commitSha, match });
    // D13 僅追認原版。即使換版後又還原相同位元組，也不能沿用舊核准。
    const original = e.version === 1 ? e.output : e.history[0];
    const listed = replaced.has(e.output.file);
    unusedReplaced.delete(e.output.file);
    if (original.sha256 !== commitSha) {
      if (!listed) {
        findings.push(`S2b D13：${e.output.file} 與 commit ${d.commit} 內容不一致，且未列於換圖清單`);
        continue;
      }
      const next = await gitShow(d.replaced.commit, e.output.file);
      if (!next || sha256Hex(next) !== e.output.sha256) findings.push(`S2b D13：${e.output.file} 與換圖 commit ${d.replaced.commit} 內容不一致`);
      continue;
    }
    if (listed) findings.push(`S2b D13：${e.output.file} 列於換圖清單，但原版仍與 commit ${d.commit} 相同`);
    if (e.version === 1) e.status = 'approved';
    const po = Array.isArray(e.approvals.po) ? e.approvals.po : [];
    po.push({
      decision: 'approved',
      approver: 'PO',
      date: d.recordDate,
      basis: [
        { type: 'pr', number: d.prNumber, mergeCommit: d.commit },
        { type: 'po-decision', task: d.task, decision: d.decision },
      ],
      boundSha256: commitSha,
      assetVersion: 1,
      note: d.note,
    });
    e.approvals.po = po;
  }

  for (const file of unusedReplaced) findings.push(`S2b D13：換圖清單的 ${file} 不是原版姿勢`);

  // D8：待用
  const rs = s2b.reserved;
  let reservedCount = 0;
  for (const rule of rs.rules) {
    for (const e of byCollection[rule.collection] ?? []) {
      const key = e.assetId.slice(e.assetId.indexOf(':') + 1);
      const hit = rule.keyPrefixes === undefined && rule.keys === undefined
        ? true
        : (rule.keyPrefixes ?? []).some((/** @type {string} */ p) => key.startsWith(p)) || (rule.keys ?? []).includes(key);
      if (!hit || (rule.excludeKeys ?? []).includes(key)) continue;
      if (e.status === 'reserved') {
        findings.push(`S2b D8：${e.assetId} 被多條規則命中`);
        continue;
      }
      e.status = 'reserved';
      e.reserved = { reason: rs.reason, basis: rs.basis, wiring: unknown('尚無對應功能 Issue 編號，待接線時指定') };
      reservedCount++;
    }
  }
  if (reservedCount !== rs.expectedCount) findings.push(`S2b D8：待用預期 ${rs.expectedCount} 筆，實際 ${reservedCount} 筆`);

  // dependsOn：既有 limb_masks 與 ART-02 pattern_masks 均以 runtime manifest 的 referenceFurBase 綁定。
  let depCount = 0;
  const dep = s2b.dependsOn;
  const depSpecs = [
    { collection: dep.limbReferenceFurBase.collection, manifest: null, manifestField: dep.limbReferenceFurBase.manifestField, referenceShaField: null },
    ...(dep.patternMaskReferenceFurBase ? [dep.patternMaskReferenceFurBase] : []),
  ];
  for (const spec of depSpecs) {
    const entries = byCollection[spec.collection] ?? [];
    if (entries.length === 0) continue;
    const manifestPath = spec.manifest ?? entries[0].runtimeRef.manifest;
    const manifest = JSON.parse((await fs.readFile(join(repoRoot, ...manifestPath.split('/')))).toString('utf8'));
    const dir = posix.dirname(manifestPath);
    const refByFile = new Map();
    for (const it of manifest.files ?? []) {
      refByFile.set(`${dir}/${it.file}`, {
        file: it[spec.manifestField],
        sha256: spec.referenceShaField ? it[spec.referenceShaField] : null,
      });
    }
    for (const e of entries) {
      const ref = refByFile.get(e.output.file);
      const target = ref?.file ? byFile.get(ref.file) : undefined;
      if (!target) {
        findings.push(`S2b dependsOn：${e.assetId} 的 ${spec.manifestField}（${ref?.file}）不在登錄內`);
        continue;
      }
      if (ref.sha256 && ref.sha256 !== target.output.sha256) {
        findings.push(`S2b dependsOn：${e.assetId} 的 referenceSha256 與目標 ${target.assetId} output SHA-256 不一致`);
        continue;
      }
      e.dependsOn = [{ assetId: target.assetId, relation: 'reference-fur-base', boundSha256: target.output.sha256 }];
      depCount++;
    }
  }
  for (const c of dep.byteIdenticalCopies) {
    const copy = byId.get(c.copy);
    const orig = byId.get(c.original);
    if (!copy || !orig) {
      findings.push(`S2b dependsOn：副本組 ${c.copy} → ${c.original} 不在登錄內`);
      continue;
    }
    if (copy.output.sha256 !== orig.output.sha256) {
      findings.push(`S2b dependsOn：${c.copy} 與 ${c.original} 位元組不同，不能標 byte-identical-copy`);
      continue;
    }
    copy.dependsOn = [{ assetId: orig.assetId, relation: 'byte-identical-copy', boundSha256: orig.output.sha256 }];
    depCount++;
  }

  // 授權
  const lic = s2b.license;
  const d9 = lic.d9;
  for (const c of lic.aiCollections) {
    for (const e of byCollection[c] ?? []) {
      e.license = {
        status: 'provisional',
        evidence: [
          {
            kind: d9.kind,
            summary: d9.summary,
            ref: { type: 'po-decision', task: d9.task, decision: d9.decision },
            recordedAt: d9.recordedAt,
            capturedFrom: 'after-the-fact-statement',
            statedBy: 'PO',
          },
        ],
      };
    }
  }
  const fe = lic.font.evidence;
  for (const e of byCollection[lic.font.collection] ?? []) {
    e.source.origin = 'third-party';
    e.license = {
      status: 'verified',
      evidence: [{ kind: fe.kind, summary: fe.summary, ref: { type: 'repo-file', path: fe.path }, recordedAt: fe.recordedAt, capturedFrom: fe.capturedFrom }],
    };
  }
  for (const e of byCollection.rive ?? []) e.license = { status: 'unknown', evidence: unknown(lic.riveUnknownReason) };
  for (const e of byCollection.art_references ?? []) e.license = { status: 'unknown', evidence: unknown(lic.referenceUnknownReason) };

  /** @type {Record<string, number>} */
  const statusCounts = {};
  for (const e of all) statusCounts[e.status] = (statusCounts[e.status] ?? 0) + 1;

  return { d13Rows, statusCounts, poFilled, reservedCount, depCount };
}
