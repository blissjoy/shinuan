// SHINUAN-ART-DEV3（#272）S4b｜回填 source.references、processing、source.prompt、dependsOn 與其餘 S1 占位（設計 §4、§11；PO 裁定 D3：Q7 A、Q8 A、Q9 A、Q18 A、Q22 A）。
//
// - processing：Antigravity 輸出→Dropbox 原圖的上游步驟（依 S3b result.linkage：byte-identical／pixel-identical／name-only）放最前面，
//   再接各集合在 rawPath 之後的步驟（exotic raw-to-output、shared cutout-to-output、poses／limb／scene import-copy、Rive build、副本 import-copy）。
// - source.prompt：非 Antigravity 條目依策展表 promptDocs／promptComments 回填 name-matched-record；batch-06 有 Antigravity 紀錄者改在
//   license.evidence 追加第二筆 prompt-record（Q9 A）；其餘依 Q8 A 標 unknown。
// - source.references／dependsOn：只處理 Antigravity 候選呼叫的 ImagePaths，依雜湊或 repo 路徑可證者才填 dependsOn（Q22 A）；名稱相符不算。
// - 查無證據者一律寫具體理由的 unknown／na；本段結束後不得留下 S1 占位（最終掃描在 S4 之後執行）。
// - computeTrace／renderTraceReport：設計 §11 L1～L7 正向追溯報告（項目 37），內容只由輸入決定。

import { join, posix } from 'node:path';
import { sha256Hex, ExitError, EXIT_INPUT } from './fs-safe.mjs';
import { savedBrainRel } from './antigravity.mjs';
import { transcriptEvidenceId } from './s3b.mjs';

const isMarker = (/** @type {any} */ v) => v !== null && typeof v === 'object' && !Array.isArray(v) && (v.state === 'unknown' || v.state === 'na') && typeof v.reason === 'string';
const unknown = (/** @type {string} */ reason) => ({ state: 'unknown', reason });
const na = (/** @type {string} */ reason) => ({ state: 'na', reason });
const fileName = (/** @type {string} */ p) => p.split(/[\\/]/).pop() ?? p;
const extOf = (/** @type {string} */ p) => {
  const m = /\.([A-Za-z0-9]+)$/.exec(fileName(p));
  return m ? m[1].toLowerCase() : '';
};
const PNG_COLLECTIONS = ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks', 'pattern_masks', 'scene'];

/** 文件行轉安全錨點文字：去 Markdown 記號、絕對路徑改寫為檔名、壓縮空白、限長。 */
function cleanLine(/** @type {string} */ s) {
  let t = s
    .replace(/^\s*#{1,6}\s*/, '')
    .replace(/^\s*-\s*\[[ xX]\]\s*/, '')
    .replace(/[*`]/g, '')
    .replace(/(?:[A-Za-z]:[\\/]|\\\\)[^\s）)」]*/g, (m) => `…${fileName(m)}`)
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (t.length > 300) t = `${t.slice(0, 300)}…`;
  return t;
}

/**
 * 在 Prompt 文件中找某檔名的錨點行：標題行、`- [x] **` 項目行，或「存檔：」行（回溯最近的標題）。表格列與內文不採用。
 * @param {string} text
 * @param {string} name 檔名（含副檔名）
 * @returns {string | null} 「第 N 行：<文字>」
 */
export function findPromptAnchor(text, name) {
  const lines = text.split(/\r?\n/);
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`(^|[^A-Za-z0-9_])${esc}($|[^A-Za-z0-9_])`, 'i');
  let lastHead = -1;
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    const isHead = /^#{1,6}\s/.test(t);
    if (isHead) lastHead = i;
    if (!re.test(t)) continue;
    if (isHead || /^-\s*\[[ xX]\]\s*\*\*/.test(t)) return `第 ${i + 1} 行：${cleanLine(lines[i])}`;
    if (/^-?\s*存檔[：:]/.test(t.replace(/[*`]/g, '')) && lastHead >= 0) return `第 ${lastHead + 1} 行：${cleanLine(lines[lastHead])}`;
  }
  return null;
}

/**
 * @param {object} cfg
 * @param {Record<string, any[]>} cfg.byCollection
 * @param {any} cfg.s4b curated.s4b
 * @param {any[]} cfg.s4Files curated.s4.files（證據 id 與 Dropbox 來源）
 * @param {Map<string, { it: any, top: any }>} cfg.runtimeItems PNG 條目對應的 runtime 清冊項目與頂層
 * @param {any} cfg.riveManifest Rive runtime 清冊
 * @param {Record<string, any>} cfg.linkage S3b result.linkage
 * @param {any} cfg.archive loadArchive 結果
 * @param {string} cfg.dropboxRoot
 * @param {string} cfg.approvedPrefix
 * @param {string} cfg.repoRoot
 * @param {any} cfg.fs
 * @param {string[]} cfg.findings
 */
export async function applyS4b({ byCollection, s4b, s4Files, runtimeItems, riveManifest, linkage, archive, dropboxRoot, approvedPrefix, repoRoot, fs, findings, manualBound = new Set() }) {
  // 策展表缺理由鍵時記 FINDING，不得以 undefined 寫入登記冊。
  const R = new Proxy(s4b.reasons, {
    get(t, k) {
      if (typeof k === 'string' && typeof t[k] !== 'string') findings.push(`S4b 策展表 s4b.reasons 缺少 ${k}`);
      return t[k];
    },
  });
  const A = s4b.anchors;
  const pending = s4b.pendingReason;
  const isPending = (/** @type {any} */ v) => isMarker(v) && v.state === 'unknown' && v.reason === pending;
  const evIds = new Set(s4Files.map((/** @type {any} */ f) => f.id));
  /** @param {string} id @param {string} [anchor] */
  const ev = (id, anchor) => {
    if (!evIds.has(id)) findings.push(`S4b 引用的證據 ${id} 不在 curated s4.files`);
    return anchor ? { type: 'evidence', id, anchor } : { type: 'evidence', id };
  };

  /** @type {Map<string, any>} */
  const byId = new Map();
  /** @type {Map<string, string[]>} */
  const byOutSha = new Map();
  /** @type {Map<string, string[]>} */
  const byRawSha = new Map();
  /** @type {Map<string, string>} */
  const byFile = new Map();
  for (const list of Object.values(byCollection)) {
    for (const e of list) {
      byId.set(e.assetId, e);
      (byOutSha.get(e.output.sha256) ?? byOutSha.set(e.output.sha256, []).get(e.output.sha256))?.push(e.assetId);
      if (typeof e.source.rawSha256 === 'string') (byRawSha.get(e.source.rawSha256) ?? byRawSha.set(e.source.rawSha256, []).get(e.source.rawSha256))?.push(e.assetId);
      byFile.set(e.output.file.toLowerCase(), e.assetId);
    }
  }

  const stats = {
    upstream: /** @type {Record<string, number>} */ ({}),
    promptDoc: 0,
    promptComment: 0,
    promptLicenseSecond: 0,
    promptDocMiss: /** @type {string[]} */ ([]),
    referencesArrays: 0,
    referenceItems: /** @type {Record<string, number>} */ ({}),
    dependsOnAdded: /** @type {Record<string, number>} */ ({}),
    judgement: /** @type {string[]} */ ([]),
  };
  /** @type {Map<string, number>} */
  const upstreamCount = new Map();
  const bump = (/** @type {Record<string, number>} */ o, /** @type {string} */ k) => (o[k] = (o[k] ?? 0) + 1);

  // ── Prompt 文件（讀 Dropbox 原檔，錨點行號與證據副本相同位元組）
  /** @type {Map<string, string>} */
  const docText = new Map();
  async function readDoc(/** @type {string} */ id) {
    if (docText.has(id)) return docText.get(id);
    const f = s4Files.find((/** @type {any} */ x) => x.id === id);
    if (!f) throw new ExitError(EXIT_INPUT, `S4b promptDocs 的 ${id} 不在 curated s4.files`);
    let bytes;
    try {
      bytes = await fs.readFile(join(dropboxRoot, ...f.source.split('\\')));
    } catch (e) {
      if (/** @type {any} */ (e)?.code === 'ENOENT') throw new ExitError(EXIT_INPUT, `Prompt 文件不存在：${f.source}`);
      throw e;
    }
    const text = bytes.toString('utf8');
    docText.set(id, text);
    return text;
  }
  const dirOf = (/** @type {string} */ rawPath) => {
    if (!rawPath.toLowerCase().startsWith(approvedPrefix.toLowerCase())) return '';
    return rawPath.slice(approvedPrefix.length).replace(/[^\\]+$/, '').toLowerCase();
  };
  const sameDir = (/** @type {string} */ a, /** @type {string} */ b) => a === b.toLowerCase();

  // ── 上傳參考圖 ImagePaths → references／dependsOn
  /** @type {Map<string, string | null>} */
  const fileShaCache = new Map();
  async function shaOfFile(/** @type {string} */ absPath) {
    if (fileShaCache.has(absPath)) return fileShaCache.get(absPath) ?? null;
    let v = null;
    try {
      v = sha256Hex(await fs.readFile(absPath));
    } catch (e) {
      if (/** @type {any} */ (e)?.code !== 'ENOENT') throw e;
    }
    fileShaCache.set(absPath, v);
    return v;
  }

  /**
   * @param {any} e
   * @param {any} L S3b linkage
   */
  async function uploads(e, L) {
    /** @type {Map<string, any>} */
    const refs = new Map();
    /** @type {Map<string, any>} */
    const deps = new Map();
    const lowerApproved = approvedPrefix.toLowerCase();
    // 預審 R1 N7：repo 上傳路徑以後綴標記（s4b.repoUploadMarker）比對，不寫死本機 repo 路徑
    const lowerMarker = s4b.repoUploadMarker.toLowerCase();
    const candidateNote = L.kind === 'name-only' ? '（候選呼叫只依圖名對應）' : '';
    /** @param {string} sha @param {'out'|'raw'} kind @param {any} bound @param {string} how */
    const addDeps = (sha, kind, bound, how) => {
      for (const id of (kind === 'out' ? byOutSha : byRawSha).get(sha) ?? []) {
        if (id === e.assetId || deps.has(id)) continue;
        deps.set(id, { assetId: id, relation: 'generation-reference', boundSha256: bound });
        bump(stats.dependsOnAdded, how);
        if (how !== 'brain-output' || candidateNote) stats.judgement.push(`${e.assetId} → ${id}：${how}${candidateNote}`);
      }
    };
    for (const c of L.candidates) {
      for (const p of c.imagePaths) {
        const lower = p.toLowerCase();
        const tAnchor = { type: 'evidence', id: transcriptEvidenceId(c.conv), anchor: `上傳參考圖 ${fileName(p)}：${c.conv} step ${c.stepIndex} 的 ImagePaths（上傳檔未保存）` };
        const brainRel = savedBrainRel(p);
        const markerAt = lower.indexOf(lowerMarker);
        if (brainRel !== null) {
          const rel = brainRel;
          const sha = archive.list.get(rel);
          if (!sha) {
            if (!refs.has(`t:${p}`)) refs.set(`t:${p}`, tAnchor);
            bump(stats.referenceItems, 'transcript（封存無此檔）');
            continue;
          }
          if (!refs.has(sha)) {
            refs.set(sha, { type: 'content-hash', sha256: sha, label: `上傳參考圖 Antigravity 封存 ${rel}（封存副本雜湊）` });
            bump(stats.referenceItems, 'content-hash（Antigravity 封存）');
          }
          addDeps(sha, 'out', sha, 'brain-output');
          addDeps(sha, 'raw', unknown(R.boundRawMatch), 'brain-raw');
        } else if (lower.startsWith(lowerApproved)) {
          const rel = p.slice(approvedPrefix.length);
          const sha = await shaOfFile(join(dropboxRoot, ...rel.split('\\')));
          if (!sha) {
            if (!refs.has(`t:${p}`)) refs.set(`t:${p}`, tAnchor);
            bump(stats.referenceItems, 'transcript（Dropbox 檔已不存在）');
            continue;
          }
          if (!refs.has(sha)) {
            refs.set(sha, { type: 'content-hash', sha256: sha, label: `上傳參考 ${rel.split('\\').join('/')}（現存檔雜湊，上傳當時位元組未保存）` });
            bump(stats.referenceItems, 'content-hash（Dropbox 現存檔）');
          }
          addDeps(sha, 'out', unknown(R.boundUploadUnsaved), 'dropbox-output');
          addDeps(sha, 'raw', unknown(R.boundRawMatch), 'dropbox-raw');
        } else if (/^[a-z]:\\/.test(lower) && markerAt > 0) {
          const repoRel = p.slice(markerAt + lowerMarker.length).split('\\').join('/');
          const target = byFile.get(repoRel.toLowerCase());
          if (target && target !== e.assetId && !deps.has(target)) {
            deps.set(target, { assetId: target, relation: 'generation-reference', boundSha256: unknown(R.boundRepoPath) });
            bump(stats.dependsOnAdded, 'repo-path');
            stats.judgement.push(`${e.assetId} → ${target}：repo-path（上傳路徑即該資產 repo 檔）${candidateNote}`);
          }
          const sha = await shaOfFile(join(repoRoot, ...repoRel.split('/')));
          if (!sha) {
            if (!refs.has(`t:${p}`)) refs.set(`t:${p}`, tAnchor);
            bump(stats.referenceItems, 'transcript（repo 檔已不存在）');
            continue;
          }
          if (!refs.has(sha)) {
            refs.set(sha, { type: 'content-hash', sha256: sha, label: `上傳參考 repo ${repoRel}（現存檔雜湊，上傳當時位元組未保存）` });
            bump(stats.referenceItems, 'content-hash（repo 現存檔）');
          }
        } else {
          if (!refs.has(`t:${p}`)) refs.set(`t:${p}`, tAnchor);
          bump(stats.referenceItems, 'transcript（路徑不在已知前綴）');
        }
      }
    }
    return { refs: [...refs.values()], deps: [...deps.values()] };
  }

  /** Antigravity 輸出→Dropbox 原圖的上游步驟。 */
  function upstreamStep(/** @type {any} */ e, /** @type {any} */ L) {
    const rawPath = /** @type {string} */ (e.source.rawPath);
    const calls = L.kind === 'name-only' ? L.candidates : L.calls;
    const first = calls[0];
    const tRef = { type: 'evidence', id: transcriptEvidenceId(first.conv), anchor: `generate_image 呼叫 ${first.conv} step ${first.stepIndex}` };
    const outExt = calls.map((/** @type {any} */ c) => (c.outRel ? extOf(c.outRel) : '')).find(Boolean) ?? '';
    const differ = outExt !== '' && outExt !== extOf(rawPath);
    const M = unknown(R.upstreamTool);
    if (L.kind === 'byte-identical') {
      bump(stats.upstream, 'byte-identical');
      return {
        stage: 'import-copy',
        tool: M,
        parameters: M,
        linkage: { method: 'byte-identical', basis: [{ type: 'content-hash', sha256: L.rawSha256, label: 'Antigravity 輸出檔與 Dropbox 原圖 SHA-256 相同（DEV-3 工具重算）' }, tRef] },
      };
    }
    if (L.kind === 'pixel-identical') {
      bump(stats.upstream, 'pixel-identical');
      return {
        stage: differ ? 'format-convert' : 'import-copy',
        tool: M,
        parameters: M,
        linkage: { method: 'pixel-identical', basis: [tRef], note: `Antigravity 輸出與 Dropbox 原圖全圖像素相同（解碼器：${L.decoder}）` },
      };
    }
    bump(stats.upstream, 'name-only');
    return {
      stage: e.source.rawStage === 'cutout' ? 'raw-to-cutout' : differ ? 'format-convert' : 'import-copy',
      tool: M,
      parameters: M,
      linkage: { method: 'name-only', basis: [tRef], note: R.upstreamNameOnlyNote },
    };
  }

  /** @param {Record<string, any>} src @param {string[]} keys */
  const pick = (src, keys) => {
    /** @type {Record<string, any>} */
    const v = {};
    for (const k of keys) if (src && (typeof src[k] === 'string' || typeof src[k] === 'number' || typeof src[k] === 'boolean')) v[k] = src[k];
    return Object.keys(v).length ? { values: v } : null;
  };
  const toolOf = (/** @type {string} */ pv) => {
    const i = pv.lastIndexOf('/');
    return i > 0 ? { name: pv.slice(0, i), version: pv.slice(i + 1) } : null;
  };
  const rawCutoutM = () => ({ stage: 'raw-to-cutout', tool: unknown(R.rawCutoutTool), parameters: unknown(R.rawCutoutTool), linkage: unknown(R.rawCutoutTool) });
  const importStep = (/** @type {any} */ e, /** @type {string} */ anchor) => {
    if (e.source.rawSha256 !== e.output.sha256) {
      // D3①：以覆寫資料綁定「cutout 後另有後處理」者不列 finding，linkage 仍標 unknown
      if (!manualBound.has(e.assetId)) findings.push(`S4b ${e.assetId}：rawSha256 與 output.sha256 不同，import-copy 無法以位元組相同認定`);
      return { stage: 'import-copy', tool: unknown(R.importTool), parameters: unknown(R.importTool), linkage: unknown('原圖與輸出位元組不同，複製入庫的對應無法認定') };
    }
    return {
      stage: 'import-copy',
      tool: unknown(R.importTool),
      parameters: unknown(R.importTool),
      linkage: { method: 'byte-identical', basis: [{ type: 'content-hash', sha256: e.output.sha256, label: 'Dropbox 原圖與 repo 輸出 SHA-256 相同（DEV-3 工具重算）' }, ev(s4b.wpA, anchor)] },
    };
  };

  // ── PNG 六集合
  for (const collection of PNG_COLLECTIONS) {
    for (const e of byCollection[collection] ?? []) {
      if (collection === 'pattern_masks') {
        // ART-02 只證實 cutout 雜湊及毛底依賴，不能推論生成來源或上傳參考。
        upstreamCount.set(e.assetId, 0);
        const reasons = {
          origin: '來源原始素材類型未經獨立取證；僅保留 runtime manifest 的來源檔名與雜湊',
          rawPath: 'pattern_masks runtime manifest 未提供可核驗的 Dropbox 絕對來源路徑',
          prompt: '未取得可逐資產對應的原始 Prompt 證據',
          generator: '未取得可逐資產驗證的生成器紀錄',
          references: 'runtime manifest 僅提供毛底參照，不代表生成時上傳參考',
        };
        for (const [key, reason] of Object.entries(reasons)) {
          if (isPending(e.source[key])) e.source[key] = unknown(reason);
        }
        e.source.retouch = unknown('未取得逐資產人工修圖紀錄');
        if (isPending(e.processing)) e.processing = unknown('pattern_masks 的匯入與遮罩產製程序由 ART-02 工具管理；尚未建立符合 registry processing schema 的逐資產加工證據');
        if (isPending(e.dependsOn)) e.dependsOn = unknown(R.dependsOnNone);
        e.license = { status: 'unknown', evidence: unknown('pattern_masks 原始來源授權證據尚未完成核驗') };
        continue;
      }
      const L = linkage[e.assetId] ?? null;
      const rt = runtimeItems.get(e.assetId);
      const rawPath = typeof e.source.rawPath === 'string' ? e.source.rawPath : null;
      /** @type {any[]} */
      const steps = [];
      if (L && rawPath) steps.push(upstreamStep(e, L));
      upstreamCount.set(e.assetId, steps.length);
      if (collection === 'exotic_flat_face') {
        const tool = rt ? toolOf(String(rt.top.pipelineVersion ?? '')) : null;
        const params = rt ? pick(rt.it.source, ['mode', 'split', 'index', 'resampled']) : null;
        if (!tool) findings.push(`S4b ${e.assetId}：runtime 清冊缺 pipelineVersion`);
        steps.push({
          stage: 'raw-to-output',
          tool: tool ?? unknown('runtime 清冊缺 pipelineVersion'),
          parameters: params ?? unknown('runtime 清冊沒有轉換參數'),
          linkage: { method: 'reproducible-rerun', basis: [ev(s4b.wpD, A.wpdExotic)] },
        });
      } else if (collection === 'shared_variants') {
        if (!(L && rawPath)) steps.push(rawCutoutM());
        const tool = rt ? toolOf(String(rt.top.pipelineVersion ?? '')) : null;
        const params = rt ? pick(rt.it.source, ['split', 'index']) : null;
        if (!tool) findings.push(`S4b ${e.assetId}：runtime 清冊缺 pipelineVersion`);
        steps.push({
          stage: 'cutout-to-output',
          tool: tool ?? unknown('runtime 清冊缺 pipelineVersion'),
          parameters: params ?? unknown('runtime 清冊沒有轉換參數'),
          linkage: { method: 'reproducible-rerun', basis: [ev(s4b.wpD, A.wpdShared)] },
        });
      } else {
        // poses／limb_masks／scene：cutout 先去背（M），再原樣複製入庫；scene 背景只有複製
        if (e.source.rawStage === 'cutout' && !(L && rawPath)) steps.push(rawCutoutM());
        if (rawPath) steps.push(importStep(e, collection === 'scene' ? A.wpaScene : A.wpaS04));
      }
      if (isPending(e.processing)) {
        if (steps.length) e.processing = steps;
        else e.processing = unknown('沒有原圖路徑，後製流程無法認定');
      }

      // prompt
      if (isPending(e.source.prompt) || (L && rawPath)) {
        const dir = rawPath ? dirOf(rawPath) : '';
        const docSpec = s4b.promptDocs.find((/** @type {any} */ d) => sameDir(dir, d.rawDir));
        const cm = s4b.promptComments.find((/** @type {any} */ d) => sameDir(dir, d.rawDir));
        const unk = s4b.promptUnknownDirs.find((/** @type {any} */ d) => sameDir(dir, d.rawDir));
        const anchor = docSpec && rawPath ? findPromptAnchor(await readDoc(docSpec.evidenceId), fileName(rawPath)) : null;
        if (docSpec && rawPath && !anchor) stats.promptDocMiss.push(`${e.assetId}（${docSpec.evidenceId} 沒有 ${fileName(rawPath)} 的標題、項目或存檔行）`);
        if (docSpec && anchor) {
          const ref = ev(docSpec.evidenceId, anchor);
          if (L && docSpec.use === 'license-second') {
            const lic = e.license;
            if (lic && Array.isArray(lic.evidence)) {
              lic.evidence.push({ kind: 'prompt-record', summary: docSpec.summary, ref, recordedAt: docSpec.recordedAt, capturedFrom: 'archived-copy' });
              stats.promptLicenseSecond++;
            } else findings.push(`S4b ${e.assetId}：license.evidence 不是陣列，無法追加第二筆 prompt-record`);
          } else if (isPending(e.source.prompt)) {
            e.source.prompt = { fidelity: 'name-matched-record', ref };
            stats.promptDoc++;
          }
        } else if (docSpec && rawPath && isPending(e.source.prompt) && !(L && docSpec.use === 'license-second')) {
          e.source.prompt = unknown(`${R.promptDocNoEntry}（${docSpec.evidenceId}）`);
        } else if (cm && isPending(e.source.prompt)) {
          e.source.prompt = { fidelity: 'name-matched-record', ref: { type: 'issue-comment', issue: cm.issue, commentId: cm.commentId } };
          stats.promptComment++;
        } else if (unk && isPending(e.source.prompt)) {
          e.source.prompt = unknown(unk.reason);
        } else if (isPending(e.source.prompt)) {
          e.source.prompt = unknown(R.promptQ8);
        }
      }

      // references／dependsOn
      /** @type {any[]} */
      let deps = [];
      if (L) {
        const u = await uploads(e, L);
        deps = u.deps;
        if (isPending(e.source.references)) {
          if (u.refs.length) {
            e.source.references = u.refs;
            stats.referencesArrays++;
          } else e.source.references = unknown(R.referencesNoUpload);
        }
      } else if (isPending(e.source.references)) e.source.references = unknown(R.referencesNonAntigravity);
      if (deps.length) {
        const cur = Array.isArray(e.dependsOn) ? e.dependsOn : [];
        const have = new Set(cur.map((/** @type {any} */ d) => d.assetId));
        e.dependsOn = [...cur, ...deps.filter((d) => !have.has(d.assetId))].sort((a, b) => a.assetId.localeCompare(b.assetId));
      } else if (isPending(e.dependsOn)) e.dependsOn = unknown(R.dependsOnNone);
    }
  }

  // ── 副本（Rive spike、Android 字型）：在 assets/ 之下有相同位元組的正本
  /** @param {any} e */
  const masterOf = (e) => {
    if (!e.output.file.startsWith('apps/')) return null;
    const ids = (byOutSha.get(e.output.sha256) ?? []).filter((id) => id !== e.assetId && byId.get(id).output.file.startsWith('assets/'));
    return ids.length ? byId.get(ids.sort()[0]) : null;
  };
  /** @param {any} e @param {any} m */
  const applyCopy = (e, m) => {
    if (isPending(e.processing)) {
      e.processing = [
        {
          stage: 'import-copy',
          tool: unknown(R.copyTool),
          parameters: unknown(R.copyTool),
          linkage: { method: 'byte-identical', basis: [{ type: 'content-hash', sha256: e.output.sha256, label: `與 ${m.output.file} 位元組相同（DEV-3 工具重算）` }] },
        },
      ];
    }
    if (isPending(e.dependsOn)) {
      e.dependsOn = [{ assetId: m.assetId, relation: 'byte-identical-copy', boundSha256: m.output.sha256 }];
      bump(stats.dependsOnAdded, 'byte-identical-copy');
    }
  };
  const setSource = (/** @type {any} */ e, /** @type {string[]} */ keys, /** @type {any} */ marker) => {
    for (const k of keys) if (isPending(e.source[k])) e.source[k] = marker;
  };
  const SRC_KEYS = ['origin', 'rawPath', 'rawSha256', 'rawStage', 'prompt', 'generator', 'references'];

  // ── Rive
  for (const e of byCollection.rive ?? []) {
    setSource(e, SRC_KEYS, unknown(R.riveSource));
    upstreamCount.set(e.assetId, 0);
    const m = masterOf(e);
    if (e.classification === 'formal') {
      if (isPending(e.processing)) {
        e.processing = [
          {
            stage: 'build',
            tool: { name: 'rive-cli', version: String(riveManifest.riveCliVersion), ref: { type: 'repo-file', path: 'scripts/rive-build.mjs', anchor: A.riveBuildScript } },
            parameters: unknown(R.riveParams),
            linkage: unknown(R.riveLinkage),
          },
        ];
      }
    } else if (m) applyCopy(e, m);
    else if (isPending(e.processing)) e.processing = unknown(R.riveSource);
    if (isPending(e.dependsOn)) e.dependsOn = unknown(R.dependsOnNone);
  }

  // ── 字型
  for (const e of byCollection.fonts ?? []) {
    setSource(e, ['rawPath', 'rawSha256', 'rawStage', 'prompt', 'generator', 'references'], na(R.fontsNa));
    upstreamCount.set(e.assetId, 0);
    const m = masterOf(e);
    if (m) applyCopy(e, m);
    else {
      if (isPending(e.processing)) e.processing = na(R.fontsNa);
      if (isPending(e.dependsOn)) e.dependsOn = na(R.fontsNa);
    }
  }

  // ── 參考圖
  for (const e of byCollection.art_references ?? []) {
    setSource(e, ['origin', 'rawStage', 'prompt', 'generator', 'references'], unknown(R.artRefSource));
    setSource(e, ['rawPath', 'rawSha256'], unknown(R.artRefRawPath));
    upstreamCount.set(e.assetId, 0);
    if (isPending(e.processing)) e.processing = unknown(R.artRefSource);
    if (isPending(e.dependsOn)) e.dependsOn = unknown(R.artRefSource);
  }

  // ── dependsOn 目標存在與循環檢查
  /** @type {Map<string, string[]>} */
  const graph = new Map();
  for (const e of byId.values()) {
    if (!Array.isArray(e.dependsOn)) continue;
    for (const d of e.dependsOn) {
      if (!byId.has(d.assetId)) findings.push(`S4b ${e.assetId}：dependsOn 目標 ${d.assetId} 不存在`);
      if (d.assetId === e.assetId) findings.push(`S4b ${e.assetId}：dependsOn 指向自身`);
    }
    graph.set(e.assetId, e.dependsOn.map((/** @type {any} */ d) => d.assetId));
  }
  /** @type {Map<string, number>} */
  const color = new Map();
  /** @type {string[]} */
  const cycles = [];
  const dfs = (/** @type {string} */ n, /** @type {string[]} */ path) => {
    color.set(n, 1);
    for (const m of graph.get(n) ?? []) {
      if (color.get(m) === 1) cycles.push([...path.slice(path.indexOf(m)), m].join(' → '));
      else if (!color.get(m)) dfs(m, [...path, m]);
    }
    color.set(n, 2);
  };
  for (const n of [...graph.keys()].sort()) if (!color.get(n)) dfs(n, [n]);
  for (const c of cycles) findings.push(`S4b dependsOn 循環：${c}`);

  stats.judgement.sort();
  return { applied: true, stats, upstreamCount, cycles: cycles.length };
}

/** 掃描殘留的 S1 占位（S4 之後執行）。 */
export function sweepPending(/** @type {Record<string, any[]>} */ byCollection, /** @type {string} */ pendingReason) {
  /** @type {string[]} */
  const hits = [];
  const walk = (/** @type {any} */ v, /** @type {string} */ path) => {
    if (v === null || typeof v !== 'object') return;
    if (!Array.isArray(v) && v.state === 'unknown' && v.reason === pendingReason) {
      hits.push(path);
      return;
    }
    for (const [k, x] of Object.entries(v)) walk(x, `${path}.${k}`);
  };
  for (const list of Object.values(byCollection)) for (const e of list) walk(e, e.assetId);
  return hits;
}

/**
 * 設計 §11 L1～L7（REG 第 330 行定義）。
 * @param {object} cfg
 * @param {Record<string, any[]>} cfg.byCollection
 * @param {Map<string, string>} cfg.realSha assetId → DEV-3 工具重算的檔案 SHA-256
 * @param {Map<string, string | null>} cfg.runtimeSha assetId → runtime 清冊記載的 SHA-256（沒有清冊者 null）
 * @param {Map<string, number>} cfg.upstreamCount assetId → processing 前段屬 rawPath 之前（Antigravity 上游）的步驟數
 */
export function computeTrace({ byCollection, realSha, runtimeSha, upstreamCount }) {
  const GOOD = new Set(['byte-identical', 'pixel-identical', 'reproducible-rerun']);
  /** @type {any[]} */
  const rows = [];
  for (const [collection, list] of Object.entries(byCollection)) {
    for (const e of list) {
      const rt = runtimeSha.get(e.assetId);
      const L1 = realSha.get(e.assetId) === e.output.sha256 && (rt == null || rt === e.output.sha256);
      const L2 = typeof e.source.rawSha256 === 'string';
      let L3 = false;
      if (e.source.rawStage === 'generated-raw' && Array.isArray(e.processing)) {
        const after = e.processing.slice(upstreamCount.get(e.assetId) ?? 0);
        L3 = after.length > 0 && after.every((/** @type {any} */ s) => !isMarker(s.linkage) && GOOD.has(s.linkage.method));
      }
      const p = e.source.prompt;
      const L4 = !isMarker(p) && p.fidelity === 'verbatim';
      const g = e.source.generator;
      const L5 = !isMarker(g) && !isMarker(g.model) && !isMarker(g.parameters);
      const L6 = e.license?.status === 'verified';
      const ev = Array.isArray(e.license?.evidence) ? e.license.evidence : [];
      const licenseBasis = !L6 ? null : ev.some((/** @type {any} */ x) => x.capturedFrom === 'after-the-fact-statement') ? 'includes-after-the-fact-statement' : 'records-only';
      const po = Array.isArray(e.approvals?.po) ? e.approvals.po : [];
      const L7 = po.some((/** @type {any} */ r) => r.decision === 'approved' && r.boundSha256 === e.output.sha256 && r.assetVersion === e.version);
      rows.push({ assetId: e.assetId, collection, png: PNG_COLLECTIONS.includes(collection), L1, L2, L3, L4, L5, L6, L7, licenseBasis });
    }
  }
  return rows;
}

/** 欄位回填統計：已取證（非標記）與標記（依 state＋理由分組）。 */
export function fieldStats(/** @type {Record<string, any[]>} */ byCollection) {
  const fields = [
    ['source.references', (/** @type {any} */ e) => e.source.references],
    ['processing', (/** @type {any} */ e) => e.processing],
    ['source.prompt', (/** @type {any} */ e) => e.source.prompt],
    ['dependsOn', (/** @type {any} */ e) => e.dependsOn],
  ];
  /** @type {Record<string, { evidenced: number, markers: Record<string, number> }>} */
  const out = {};
  for (const [name, get] of fields) {
    const s = { evidenced: 0, markers: /** @type {Record<string, number>} */ ({}) };
    for (const list of Object.values(byCollection)) {
      for (const e of list) {
        const v = /** @type {any} */ (get)(e);
        if (isMarker(v)) {
          const k = `${v.state}｜${v.reason}`;
          s.markers[k] = (s.markers[k] ?? 0) + 1;
        } else s.evidenced++;
      }
    }
    out[/** @type {string} */ (name)] = s;
  }
  return out;
}

/** 追溯報告（內容只由輸入決定，不含執行時間）。 */
export function renderTraceReport(/** @type {{ rows: any[], fields: any, s4b: any, pending: string[] }} */ t) {
  const LV = ['L1', 'L2', 'L3', 'L4', 'L5', 'L6', 'L7'];
  const WPA = { L1: 204, L2: 204, L3: 50, L4: 75, L5: 0, L6: 0, L7: 0 };
  const count = (/** @type {any[]} */ rs, /** @type {string} */ k) => rs.filter((r) => r[k]).length;
  const pct = (/** @type {number} */ n, /** @type {number} */ d) => (d ? `${((n / d) * 100).toFixed(1)}%` : '-');
  const png = t.rows.filter((r) => r.png);
  const all = t.rows;
  const L = [];
  L.push('# 正向追溯分級報告（SHINUAN-ART-DEV3 S4b；設計 §11 L1～L7，項目 37）', '');
  L.push('本檔由 `scripts/art-registry/migrate.mjs build` 產生，內容只由輸入決定（登記冊條目與 runtime 清冊）。', '');
  L.push('## 1. 定義（docs/architecture/ART-ASSET-REGISTRY.md 第 330 行）', '');
  L.push('- L1：`output.sha256` 與 DEV-3 工具重算的檔案雜湊相同，且與 runtime 清冊記載相同（沒有清冊者只比重算值）。');
  L.push('- L2：`source.rawSha256` 已知。');
  L.push('- L3：`rawStage=generated-raw`，且 rawPath 之後每一步 `linkage` 為 `byte-identical`、`pixel-identical` 或 `reproducible-rerun`（`pixel-identical-sampled` 不算）。Antigravity 輸出→Dropbox 原圖的上游步驟在 rawPath 之前，不列入計算。');
  L.push('- L4：`source.prompt.fidelity=verbatim`。');
  L.push('- L5：`generator.model` 與 `generator.parameters` 皆已知（非標記）。');
  L.push('- L6：`license.status=verified`；另列 `licenseBasis`。');
  L.push('- L7：`approvals.po` 有 `decision=approved`、`boundSha256`＝`output.sha256`、`assetVersion`＝`version` 的紀錄。');
  L.push('', '## 2. 分母 ' + png.length + '（PNG runtime 清冊，WP-A 欄保留原始基準）', '');
  L.push(`分母實數：${png.length}。`, '');
  L.push('| 等級 | 分子／分母 | 比率 | WP-A 原值（SHINUAN-ART-01 WP-A-report.md 第 162～168 行） |', '| --- | --- | --- | --- |');
  for (const k of LV) L.push(`| ${k} | ${count(png, k)}／${png.length} | ${pct(count(png, k), png.length)} | ${/** @type {any} */ (WPA)[k]}／204 |`);
  L.push('', '## 3. 分母 ' + t.rows.length + '（登記冊全部條目）', '');
  L.push(`分母實數：${all.length}。`, '');
  L.push('| 等級 | 分子／分母 | 比率 |', '| --- | --- | --- |');
  for (const k of LV) L.push(`| ${k} | ${count(all, k)}／${all.length} | ${pct(count(all, k), all.length)} |`);
  L.push('', '## 4. 各集合明細', '');
  L.push(`| 集合 | 筆數 | ${LV.join(' | ')} |`, `| --- | --- | ${LV.map(() => '---').join(' | ')} |`);
  const cols = [...new Set(all.map((r) => r.collection))].sort();
  for (const c of cols) {
    const rs = all.filter((r) => r.collection === c);
    L.push(`| ${c} | ${rs.length} | ${LV.map((k) => count(rs, k)).join(' | ')} |`);
  }
  L.push('', '## 5. L6 licenseBasis', '');
  const lb = /** @type {Record<string, number>} */ ({});
  for (const r of all) if (r.licenseBasis) lb[r.licenseBasis] = (lb[r.licenseBasis] ?? 0) + 1;
  if (Object.keys(lb).length === 0) L.push('- 無 verified 條目');
  for (const [k, v] of Object.entries(lb).sort()) L.push(`- ${k}：${v}`);
  L.push('', '## 6. 欄位回填統計（分母 ' + t.rows.length + '）', '');
  for (const [name, s] of Object.entries(t.fields)) {
    const mk = Object.entries(/** @type {any} */ (s).markers).sort();
    const mTotal = mk.reduce((a, [, v]) => a + /** @type {number} */ (v), 0);
    L.push(`### ${name}`, '', `- 已取證：${/** @type {any} */ (s).evidenced}`, `- 標記（具體理由）：${mTotal}`);
    for (const [k, v] of mk) L.push(`  - ${v}｜${k}`);
    L.push('');
  }
  L.push('## 7. S4b 回填明細', '');
  const st = t.s4b?.stats;
  if (!st) L.push('- S4b 未套用。');
  else {
    L.push(`- Antigravity 上游步驟：${Object.entries(st.upstream).sort().map(([k, v]) => `${k} ${v}`).join('、') || '無'}`);
    L.push(`- Prompt 文件回填 name-matched-record：${st.promptDoc}；Issue 留言回填：${st.promptComment}；batch-06 第二筆 prompt-record（Q9 A）：${st.promptLicenseSecond}`);
    L.push(`- references 陣列：${st.referencesArrays} 筆條目；參照項：${Object.entries(st.referenceItems).sort().map(([k, v]) => `${k} ${v}`).join('、') || '無'}`);
    L.push(`- dependsOn 新增：${Object.entries(st.dependsOnAdded).sort().map(([k, v]) => `${k} ${v}`).join('、') || '無'}`);
    L.push('', `### Prompt 文件沒有對應紀錄（改標 unknown；${st.promptDocMiss.length} 筆）`, '');
    if (st.promptDocMiss.length === 0) L.push('- 無');
    for (const x of [...st.promptDocMiss].sort()) L.push(`- ${x}`);
    L.push('', '### 判斷性依賴（雜湊對到原圖、路徑對應或候選呼叫只依圖名對應者，逐筆揭露）', '');
    if (st.judgement.length === 0) L.push('- 無');
    for (const j of st.judgement) L.push(`- ${j}`);
  }
  L.push('', '## 8. 殘留 S1 占位', '');
  L.push(t.pending.length === 0 ? '- 無' : t.pending.map((p) => `- ${p}`).join('\n'));
  L.push('');
  return L.join('\n');
}
