// SHINUAN-ART-DEV3（#272）S3b｜Antigravity 來源鏈套用：CSV 對帳、圖名對應、byte／像素比對、generator 判定（設計 §6；PO 裁定 D5、D6、Q3 A、Q7、Q9 A、Q17 A、Q18 A）。
//
// - AI 集合（curated.s2b.license.aiCollections）一律 origin=ai-generated。
// - 有 Antigravity 成功呼叫依圖名對應者：generator=antigravity-generate-image，model 依 D5／D6 時間分界；prompt 依比對結果記 verbatim 或 name-matched-record；
//   license.evidence 追加 prompt-record 與 generation-date（archived-copy，ref 指 transcript 副本）。
// - 其餘：generator=gemini-web（ART-01 D9、DEV1 D3）。
// - processing（import-copy／format-convert linkage）不在本段寫入，比對結果以 result.linkage 交給 S4b（含有效候選的 ImagePaths）。
// - 非 Antigravity 的 Prompt（Q7 Dropbox 紀錄）與 Q9 第二筆 prompt-record 由 S4 策展表回填，本段不動 prompt 欄。

import { posix } from 'node:path';
import { candidateKeys, findBoundary, modelFor, normalizeName, reconcileCsv } from './antigravity.mjs';
import { comparePixels, decoderLabel } from './pixel-compare.mjs';

const TAIPEI_OFFSET_MS = 8 * 3600 * 1000;

/** 呼叫時間原文（UTC `…Z`）→ 台北日期 YYYY-MM-DD（只在工具端計算）。 */
export function taipeiDate(/** @type {string} */ iso) {
  const v = Date.parse(iso);
  return new Date(v + TAIPEI_OFFSET_MS).toISOString().slice(0, 10);
}

const fileName = (/** @type {string} */ p) => p.split(/[\\/]/).pop() ?? p;
export const transcriptEvidenceId = (/** @type {string} */ conv) => `antigravity.${conv}.transcript`;
const callId = (/** @type {any} */ c) => `${c.conv}#${c.stepIndex}`;
const byTime = (/** @type {any} */ a, /** @type {any} */ b) => (a.calledAt < b.calledAt ? -1 : a.calledAt > b.calledAt ? 1 : a.conv.localeCompare(b.conv) || a.stepIndex - b.stepIndex);

/** 呼叫可對應的正規化 key：ImageName 與輸出檔名，各取本身與 pair 展開。 */
function callKeys(/** @type {any} */ c) {
  const s = new Set();
  for (const n of [c.imageName, c.outRel ? posix.basename(c.outRel) : ''].filter(Boolean)) {
    s.add(normalizeName(n));
    for (const k of candidateKeys(n)) s.add(k);
  }
  return s;
}

/**
 * @param {object} cfg
 * @param {Record<string, any[]>} cfg.byCollection
 * @param {any} cfg.s3b curated.s3b
 * @param {string[]} cfg.aiCollections
 * @param {any} cfg.archive loadArchive 結果
 * @param {Record<string, string>[]} cfg.csvRows
 * @param {(rawPath: string) => Promise<Buffer>} cfg.readRaw 讀 rawPath 實檔（Dropbox）
 * @param {string[]} cfg.findings
 */
export async function applyS3b({ byCollection, s3b, aiCollections, archive, csvRows, readRaw, findings }) {
  const rule = s3b.modelRule;
  const reconcile = reconcileCsv(archive.calls, csvRows);
  const result = {
    reconcile,
    unpaired: archive.unpaired,
    transcripts: archive.transcripts.length,
    zipSha: archive.zipSha,
    boundary: /** @type {any} */ (null),
    rule,
    decoder: decoderLabel(),
    assets: /** @type {any[]} */ ([]),
    unmatchedNames: /** @type {{ name: string, calls: number }[]} */ ([]),
    distribution: /** @type {Record<string, number>} */ ({}),
    linkage: /** @type {Record<string, any>} */ ({}),
    applied: false,
  };
  if (reconcile.missing.length || reconcile.extra.length || reconcile.shaMismatch.length) {
    findings.push(`S3b CSV 對帳不一致：缺 ${reconcile.missing.length}、多 ${reconcile.extra.length}、SHA 不符 ${reconcile.shaMismatch.length}`);
    return result;
  }
  const boundary = findBoundary(archive.calls, rule);
  result.boundary = boundary;
  if (!boundary) {
    findings.push(`S3b 找不到含 ${rule.boundaryModel} 的失敗呼叫，D5 分界無法決定`);
    return result;
  }
  if (boundary.calledAt !== rule.expectedBoundaryCalledAt) {
    findings.push(`S3b 分界呼叫時間 ${boundary.calledAt} 與 PO D6 記載 ${rule.expectedBoundaryCalledAt} 不同`);
    return result;
  }

  // 圖名索引（只收成功呼叫）
  /** @type {Map<string, any[]>} */
  const index = new Map();
  const saved = archive.calls.filter((/** @type {any} */ c) => c.status === 'saved');
  for (const c of saved) for (const k of callKeys(c)) (index.get(k) ?? index.set(k, []).get(k))?.push(c);
  /** @type {Set<string>} */
  const usedCalls = new Set();

  /** @type {Map<string, any>} */
  const cmpCache = new Map();
  const pixelCollections = new Set(s3b.pixelCollections);
  const gw = s3b.geminiWeb;
  const ref = (/** @type {{task: string, decision: string}} */ d) => ({ type: 'po-decision', task: d.task, decision: d.decision });

  for (const collection of aiCollections) {
    for (const e of byCollection[collection] ?? []) {
      e.source.origin = 'ai-generated';
      const rawPath = typeof e.source.rawPath === 'string' ? e.source.rawPath : null;
      const rawSha = typeof e.source.rawSha256 === 'string' ? e.source.rawSha256 : null;
      const assetKeys = new Set([normalizeName(posix.basename(e.output.file))]);
      if (rawPath) assetKeys.add(normalizeName(fileName(rawPath)));
      /** @type {Map<string, any>} */
      const cand = new Map();
      for (const k of assetKeys) for (const c of index.get(k) ?? []) cand.set(callId(c), c);
      const candidates = [...cand.values()].sort(byTime);

      if (candidates.length === 0) {
        e.source.generator = {
          service: 'gemini-web',
          model: { state: 'unknown', reason: gw.modelUnknownReason },
          parameters: { state: 'unknown', reason: gw.parametersUnknownReason },
          basis: gw.basis.map(ref),
        };
        result.distribution['gemini-web'] = (result.distribution['gemini-web'] ?? 0) + 1;
        continue;
      }
      for (const c of candidates) usedCalls.add(callId(c));

      // 比對（byte：輸出 SHA ＝ rawSha256；像素：限 exotic／scene，Q18 A）
      const rows = [];
      for (const c of candidates) {
        let cmp = null;
        if (!c.outExists) cmp = { result: 'no-output' };
        else if (rawSha && c.outSha256 === rawSha) cmp = { result: 'byte-identical' };
        else if (rawPath && rawSha && pixelCollections.has(collection)) {
          const key = `${c.outRel}|${rawSha}`;
          cmp = cmpCache.get(key);
          if (!cmp) {
            cmp = comparePixels(await archive.readVerified(c.outRel), await readRaw(rawPath));
            cmpCache.set(key, cmp);
          }
        } else cmp = { result: 'not-compared' };
        rows.push({ call: c, cmp });
      }
      const bytes = rows.filter((r) => r.cmp.result === 'byte-identical');
      const pixels = rows.filter((r) => r.cmp.result === 'pixel-identical');
      const matched = bytes.length > 0 ? bytes : pixels;
      const eff = (matched.length > 0 ? matched : rows).map((r) => r.call);
      const verbatim = bytes.length === 1;
      const linkageKind = bytes.length > 0 ? 'byte-identical' : pixels.length > 0 ? 'pixel-identical' : 'name-only';
      const fidelity = verbatim ? 'verbatim' : 'name-matched-record';

      const models = [...new Set(eff.map((c) => modelFor(c.calledAt, boundary.calledAt, rule)))];
      if (models.length !== 1) {
        findings.push(`S3b ${e.assetId}：候選呼叫橫跨 D6 分界（${eff.map((c) => c.calledAt).join('、')}），model 無法唯一判定`);
        continue;
      }
      const model = models[0];
      const first = eff[0];
      const convs = [...new Set(eff.map((c) => c.conv))].sort();
      const distinct = (/** @type {string[]} */ xs) => [...new Set(xs.filter(Boolean))].sort().join('／');
      /** @type {Record<string, string|number>} */
      const values = { candidateCount: eff.length };
      const ar = distinct(eff.map((c) => c.aspectRatio));
      if (ar) values.aspectRatio = ar;
      const pm = distinct(eff.map((c) => c.plannerModel));
      if (pm) values.plannerModel = pm;
      values.calledAt = eff.length === 1 ? first.calledAt : `${first.calledAt}～${eff[eff.length - 1].calledAt}`;
      const refs = [...new Set(eff.flatMap((c) => c.imagePaths.map(fileName)))].sort();
      if (refs.length) values.referenceImageNames = refs.join('、');

      e.source.generator = {
        service: 'antigravity-generate-image',
        serviceDetail: `${rule.serviceDetailPrefix}（D6 分界：第一筆 ${rule.boundaryModel} 失敗呼叫的送出時間 ${boundary.calledAt}；早於此記 ${rule.beforeModel}，等於或晚於記 ${rule.afterModel}）${linkageKind === 'name-only' ? '；本條目與呼叫僅依圖名對應、未經位元組或像素確認' : ''}`,
        model,
        parameters: { values },
        basis: [...convs.map((cv) => ({ type: 'evidence', id: transcriptEvidenceId(cv) })), ...rule.decisions.map(ref), ref(s3b.serviceBasis)],
      };
      const describe = (/** @type {any} */ c) => `${c.conv} step ${c.stepIndex} ${c.calledAt} ImageName=${c.imageName}`;
      const anchor = verbatim
        ? `generate_image 呼叫 ${describe(first)}（輸出與 rawPath 原圖位元組相同）`
        : `候選 ${eff.length} 筆（${linkageKind === 'pixel-identical' ? '全圖像素相同' : '只依圖名對應，未經位元組或像素確認'}）：${eff.map(describe).join('；')}`;
      if (anchor.length > 2000) {
        findings.push(`S3b ${e.assetId}：候選錨點超過 2000 字（${eff.length} 筆）`);
        continue;
      }
      const tRef = { type: 'evidence', id: transcriptEvidenceId(first.conv), anchor };
      e.source.prompt = { fidelity, ref: tRef };
      const day = taipeiDate(first.calledAt);
      const lic = e.license;
      if (lic && Array.isArray(lic.evidence)) {
        lic.evidence.push(
          { kind: 'prompt-record', summary: `Antigravity generate_image 呼叫的 Prompt 原文（${fidelity}，候選 ${eff.length} 筆）`, ref: tRef, recordedAt: day, capturedFrom: 'archived-copy' },
          { kind: 'generation-date', summary: `Antigravity 生圖紀錄的呼叫時間（${verbatim ? '位元組比對確認' : '只依圖名對應'}；最早 ${first.calledAt}）`, ref: { type: 'evidence', id: transcriptEvidenceId(first.conv) }, recordedAt: day, capturedFrom: 'archived-copy' },
        );
      }
      result.distribution[`antigravity:${model}`] = (result.distribution[`antigravity:${model}`] ?? 0) + 1;
      result.linkage[e.assetId] = { kind: linkageKind, decoder: linkageKind === 'pixel-identical' ? result.decoder : null, rawSha256: rawSha, calls: matched.map((r) => ({ conv: r.call.conv, stepIndex: r.call.stepIndex, outRel: r.call.outRel, outSha256: r.call.outSha256 })), candidates: eff.map((c) => ({ conv: c.conv, stepIndex: c.stepIndex, outRel: c.outRel, imagePaths: [...c.imagePaths] })) };
      result.assets.push({ assetId: e.assetId, collection, fidelity, model, linkageKind, rows: rows.map((r) => ({ id: callId(r.call), calledAt: r.call.calledAt, imageName: r.call.imageName, outRel: r.call.outRel, cmp: r.cmp, inEff: eff.includes(r.call) })) });
    }
  }

  // 對不到清冊的圖名（只寫報告）
  /** @type {Map<string, number>} */
  const un = new Map();
  for (const c of saved) if (!usedCalls.has(callId(c))) un.set(normalizeName(c.imageName), (un.get(normalizeName(c.imageName)) ?? 0) + 1);
  result.unmatchedNames = [...un.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([name, calls]) => ({ name, calls }));
  result.applied = true;
  return result;
}

/** linkage 報告（內容只由輸入決定，不含執行時間）。 */
export function renderLinkageReport(/** @type {any} */ r) {
  const L = [];
  const rc = r.reconcile;
  L.push('# Antigravity 來源鏈對應報告（SHINUAN-ART-DEV3 S3b）', '');
  L.push('本檔由 `scripts/art-registry/migrate.mjs build` 產生，內容只由輸入決定。', '');
  L.push('## 1. 封存與對帳', '');
  L.push(`- 封存 zip SHA-256：\`${r.zipSha}\`（DEV1 D10）；transcript ${r.transcripts} 份，皆與 \`.sha256.txt\` 相符。`);
  L.push(`- 工具重建呼叫 ${rc.ours} 筆（成功 ${rc.saved}、失敗 ${rc.error}、輸出檔仍在 ${rc.exists}）；CSV ${rc.csvRows} 列。`);
  L.push(`- 對帳：缺 ${rc.missing.length}、多 ${rc.extra.length}、輸出 SHA 不符 ${rc.shaMismatch.length}；沒有結果列的呼叫 ${r.unpaired} 筆。`);
  for (const k of [...rc.missing.map((/** @type {string} */ x) => `缺：${x}`), ...rc.extra.map((/** @type {string} */ x) => `多：${x}`), ...rc.shaMismatch.map((/** @type {string} */ x) => `SHA 不符：${x}`)]) L.push(`  - ${k}`);
  L.push('', '## 2. 生圖模型時間分界（PO 裁定 SHINUAN-ART-DEV3 D5、D6）', '');
  const b = r.boundary;
  if (b) {
    L.push(`- 分界呼叫：對話 \`${b.conv}\` step ${b.stepIndex}，ImageName=\`${b.imageName}\`。`);
    L.push(`- 呼叫列送出時間（分界，原文）：\`${b.calledAt}\``);
    L.push(`- 結果列 created_at（原文，D6 不採用）：\`${b.resultCreatedAt}\`；結果列 step ${b.resultStepIndex}。`);
    L.push(`- 結果列 error 原文：\`${String(b.error).replace(/`/g, "'").replace(/\s+/g, ' ').trim()}\``);
    L.push(`- 規則：成功呼叫的呼叫時間早於分界記 \`${r.rule.beforeModel}\`；等於（含同秒平行呼叫）或晚於分界記 \`${r.rule.afterModel}\`。成功呼叫本身未記錄生圖模型。`);
  } else L.push('- 未決定（見 FINDING）。');
  L.push('', '## 3. 圖名對應規則（設計 §6.2）', '');
  L.push('1. 正規化：小寫、去副檔名、去尾端 `_<13 位以上數字>`、連續底線壓成單一 `_`、去尾端 `_v2`／`_v3`。');
  L.push('2. 呼叫 key＝ImageName 與輸出檔名各自的正規化結果，加上 `<part>_pair_…` 展開的 `<part>_l_…`／`<part>_r_…`；資產 key＝輸出檔名與 rawPath 檔名的正規化結果；交集即候選（同一呼叫去重），只收成功呼叫。');
  L.push('3. 比對：輸出 SHA-256＝rawSha256 為 byte-identical；否則限 exotic_flat_face 與 scene 以全圖像素比對（Q18 A），差異 0 才算 pixel-identical（Q17 A）。有比對成功者以其為準，否則全部候選寫進錨點。');
  L.push(`4. 像素解碼器：${r.decoder}。`);
  L.push('', '## 4. generator／model 分布', '');
  for (const [k, v] of Object.entries(r.distribution).sort()) L.push(`- ${k}：${v}`);
  const fid = /** @type {Record<string, number>} */ ({});
  const lk = /** @type {Record<string, number>} */ ({});
  for (const a of r.assets) {
    fid[a.fidelity] = (fid[a.fidelity] ?? 0) + 1;
    lk[a.linkageKind] = (lk[a.linkageKind] ?? 0) + 1;
  }
  L.push('', `- Prompt fidelity：${Object.entries(fid).sort().map(([k, v]) => `${k} ${v}`).join('、') || '無'}`);
  L.push(`- 比對結果：${Object.entries(lk).sort().map(([k, v]) => `${k} ${v}`).join('、') || '無'}`);
  L.push('', '## 5. 逐張對應', '');
  L.push('| assetId | model | fidelity | 比對 | 候選（呼叫／時間／ImageName／輸出／比對結果） |', '| --- | --- | --- | --- | --- |');
  for (const a of [...r.assets].sort((x, y) => x.assetId.localeCompare(y.assetId))) {
    const cells = a.rows.map((/** @type {any} */ w) => {
      const c = w.cmp;
      const det = c.result === 'pixel-different' ? `pixel-different 差異像素 ${c.diffPixels}、最大通道差 ${c.maxChannelDiff}${c.alphaNot255 ? `、alpha≠255 ${c.alphaNot255}` : ''}、${c.sizeA}` : c.result === 'size-different' ? `size-different ${c.sizeA} vs ${c.sizeB}` : c.result;
      return `${w.inEff ? '' : '（排除）'}${w.id} ${w.calledAt} ${w.imageName} ${w.outRel || '-'} ${det}`;
    });
    L.push(`| ${a.assetId} | ${a.model} | ${a.fidelity} | ${a.linkageKind} | ${cells.join('<br>')} |`);
  }
  L.push('', '## 6. 對不到清冊的圖名（只列報告，不登錄）', '');
  if (r.unmatchedNames.length === 0) L.push('- 無');
  for (const u of r.unmatchedNames) L.push(`- \`${u.name}\`：成功呼叫 ${u.calls} 筆`);
  L.push('');
  return L.join('\n');
}
