// SHINUAN-ART-DEV3（#272）S3b｜Antigravity 封存來源鏈（設計 §6；PO 裁定 SHINUAN-ART-DEV3 D5）。
//
// - 封存 zip SHA-256 驗證（DEV1 D10）、`.sha256.txt` 逐檔核對（只核對實際用到的檔）。
// - transcript 解析：以 DEV1 `gemini-genimg.ps1` 第 9～23 行的同一套規則在 Node 重寫（佇列配對 generate_image 呼叫與結果列）。
// - 與 DEV1 `gemini-genimg.csv` 逐筆對帳（設計 §6.1 第 3 點；不一致即 FINDING、停止）。
// - D5／D6 模型時間分界：以第一筆錯誤訊息含 `gemini-nano-banana-3` 的失敗 generate_image 呼叫的「呼叫列送出時間」為分界（D6 不用結果列時間）。
// - 圖名對應規則（設計 §6.2）。
//
// `--antigravity-extract` 可指向 brain 根目錄，或指向其上一層（內含與 zip 同名的 `antigravity-brain-YYYYMMDD/` 目錄）；
// 工具若在上一層找到該目錄即以它為 brain 根目錄（`.sha256.txt` 的路徑相對 brain 根目錄）。

import { basename, join } from 'node:path';
import { EXIT_FINDING, EXIT_INPUT, ExitError, sha256Hex } from './fs-safe.mjs';

/**
 * Antigravity 存檔路徑（transcript 結果列原文）形如 `<磁碟>:\Users\<帳號>\.gemini\antigravity\brain\<相對路徑>`；
 * 以結構與後綴比對取出 brain 相對路徑，程式不寫死使用者帳號目錄（預審 R1 N7）。
 */
const SAVED_PATH_RE = /^[A-Za-z]:\\Users\\[^\\]+\\\.gemini\\antigravity\\brain\\(.+)$/i;

/** 存檔路徑 → brain 相對路徑（`/` 分隔）；不是 Antigravity 存檔路徑回 null。 */
export function savedBrainRel(/** @type {string} */ p) {
  const m = SAVED_PATH_RE.exec(p);
  return m ? m[1].split('\\').join('/') : null;
}

const TRANSCRIPT_RE = /^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/\.system_generated\/logs\/transcript_full\.jsonl$/;
const LINE_FILTER = /generate_image|Generated image is saved at|image failed to generate/i;
const SAVED_RE = /Generated image is saved at (.+?\.(png|jpg|jpeg|webp))/i;
const MODEL_RE = /gemini-[a-z0-9.\-]*image[a-z0-9.\-]*|gemini-nano-banana-[a-z0-9.\-]*[a-z0-9]/gi;

/**
 * `.sha256.txt`：每列 `<64 hex>␠␠<相對 brain 根目錄、/ 分隔的路徑>`。
 * @param {string} text
 * @returns {Map<string, string>}
 */
export function parseShaList(text) {
  /** @type {Map<string, string>} */
  const map = new Map();
  for (const raw of text.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (raw === '') continue;
    const m = /^([0-9a-fA-F]{64}) {2}(.+)$/.exec(raw);
    if (!m) throw new ExitError(EXIT_INPUT, `.sha256.txt 格式不符：${raw.slice(0, 80)}`);
    map.set(m[2], m[1].toLowerCase());
  }
  return map;
}

/**
 * 解析單一 transcript（DEV1 gemini-genimg.ps1 規則）。
 * @param {string} conv 對話 ID
 * @param {string} text transcript 全文
 */
export function parseTranscript(conv, text) {
  /** @type {any[]} */
  const calls = [];
  /** @type {{ o: any, a: any }[]} */
  const pending = [];
  /** @type {{ conv: string, stepIndex: number, createdAt: string, status: string, isError: boolean, models: string[] }[]} */
  const modelLines = [];
  for (const line of text.split('\n')) {
    const mm = line.match(MODEL_RE);
    if (mm) {
      let o = null;
      try {
        o = JSON.parse(line);
      } catch {
        /* 非 JSON 列不計 */
      }
      if (o) {
        const isError = typeof o.error === 'string' && o.error.length > 0;
        modelLines.push({ conv, stepIndex: o.step_index, createdAt: String(o.created_at), status: String(o.status), isError, models: [...new Set(mm.map((s) => s.toLowerCase()))].sort() });
      }
    }
    if (!LINE_FILTER.test(line)) continue;
    let o;
    try {
      o = JSON.parse(line);
    } catch {
      continue;
    }
    for (const tc of Array.isArray(o.tool_calls) ? o.tool_calls : o.tool_calls ? [o.tool_calls] : []) {
      if (tc && tc.name === 'generate_image') pending.push({ o, a: tc.args ?? {} });
    }
    const content = typeof o.content === 'string' ? o.content : o.content == null ? '' : String(o.content);
    const error = typeof o.error === 'string' ? o.error : o.error == null ? '' : String(o.error);
    const saved = SAVED_RE.exec(content);
    if (String(o.type).toUpperCase() === 'GENERIC' && pending.length > 0 && (saved || /image failed/i.test(error))) {
      const c = /** @type {{ o: any, a: any }} */ (pending.shift());
      const a = c.a;
      const outPath = saved ? saved[1] : '';
      calls.push({
        conv,
        stepIndex: c.o.step_index,
        calledAt: String(c.o.created_at),
        plannerModel: c.o.model == null ? '' : String(c.o.model),
        imageName: a.ImageName == null ? '' : String(a.ImageName),
        aspectRatio: a.AspectRatio == null ? '' : String(a.AspectRatio),
        imagePaths: Array.isArray(a.ImagePaths) ? a.ImagePaths.map(String) : [],
        prompt: a.Prompt == null ? '' : String(a.Prompt),
        status: outPath ? 'saved' : 'error',
        resultStepIndex: o.step_index,
        resultCreatedAt: String(o.created_at),
        error,
        outPath,
      });
    }
  }
  return { calls, unpaired: pending.length, modelLines };
}

/** 最小 RFC 4180 CSV 解析（支援引號內換行與 `""`）。 */
export function parseCsv(/** @type {string} */ text) {
  const s = text.replace(/^\uFEFF/, '');
  /** @type {string[][]} */
  const rows = [];
  /** @type {string[]} */
  let row = [];
  let field = '';
  let q = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (q) {
      if (ch === '"') {
        if (s[i + 1] === '"') {
          field += '"';
          i++;
        } else q = false;
      } else field += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else field += ch;
  }
  if (field !== '' || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  const [head, ...body] = rows;
  return body.filter((r) => r.length > 1).map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

/**
 * CSV 的 called_at（PowerShell 依地區設定輸出，例：`2026/12/7 上午 09:18:22`，時刻與 transcript UTC 原文相同）→ ISO `…Z`。
 * @param {string} s
 */
export function csvTimeToIso(s) {
  const m = /^(\d{4})\/(\d{1,2})\/(\d{1,2}) (上午|下午) (\d{1,2}):(\d{2}):(\d{2})$/.exec(s.trim());
  if (!m) return null;
  let h = Number(m[5]) % 12;
  if (m[4] === '下午') h += 12;
  const p = (/** @type {number|string} */ n) => String(n).padStart(2, '0');
  return `${m[1]}-${p(m[2])}-${p(m[3])}T${p(h)}:${m[6]}:${m[7]}Z`;
}

/**
 * 圖名正規化（設計 §6.2 第 1 點）：小寫；去副檔名；去尾端 `_<13 位以上數字>`；`__` 與 `_` 視為等同；去尾端 `_v2`／`_v3`。
 * @param {string} name
 */
export function normalizeName(name) {
  let s = name.toLowerCase().replace(/\.(png|jpg|jpeg|webp)$/, '');
  s = s.replace(/_\d{13,}$/, '');
  s = s.replace(/_+/g, '_');
  s = s.replace(/_v[23]$/, '');
  return s;
}

/**
 * 呼叫圖名 → 可能對應的正規化 key（設計 §6.2 第 2 點：`<part>_pair__…` 對應 `<part>_L__…` 與 `<part>_R__…`）。
 * @param {string} imageName
 * @returns {string[]}
 */
export function candidateKeys(imageName) {
  const n = normalizeName(imageName);
  const m = /^(.+?)_pair_(.+)$/.exec(n);
  return m ? [`${m[1]}_l_${m[2]}`, `${m[1]}_r_${m[2]}`] : [n];
}

/** 由 created_at 原文取 epoch 毫秒（只在工具端比較時間先後；不寫入登錄）。 */
const t = (/** @type {string} */ iso) => {
  const v = Date.parse(iso);
  if (Number.isNaN(v)) throw new ExitError(EXIT_FINDING, `transcript created_at 無法解析：${iso}`);
  return v;
};

/**
 * D5／D6 模型時間分界：第一筆「失敗且錯誤訊息含 boundaryModel」的 generate_image 呼叫，
 * 以其**呼叫列送出時間**（calledAt）為分界（PO D6，不用結果列時間）。
 * @param {any[]} calls parseTranscript／loadArchive 的呼叫
 * @param {{ boundaryModel: string }} rule
 * @returns {any|null} 分界呼叫（含 calledAt、resultCreatedAt、error 原文）
 */
export function findBoundary(calls, rule) {
  const needle = rule.boundaryModel.toLowerCase();
  const hits = calls.filter((c) => c.status === 'error' && c.error.toLowerCase().includes(needle));
  if (hits.length === 0) return null;
  hits.sort((a, b) => t(a.calledAt) - t(b.calledAt) || a.conv.localeCompare(b.conv) || a.stepIndex - b.stepIndex);
  return hits[0];
}

/**
 * D5／D6：成功呼叫的生圖模型。呼叫時間早於分界 → beforeModel；等於（含同秒平行呼叫）或晚於 → afterModel。
 * @param {string} calledAt
 * @param {string} boundaryAt
 * @param {{ beforeModel: string, afterModel: string }} rule
 */
export function modelFor(calledAt, boundaryAt, rule) {
  return t(calledAt) < t(boundaryAt) ? rule.beforeModel : rule.afterModel;
}

/**
 * 載入封存：驗 zip、讀 `.sha256.txt`、決定 brain 根目錄、逐份 transcript 核對雜湊並解析。
 * @param {object} cfg
 * @param {{ readFile(p: string): Promise<Buffer>, lstat(p: string): Promise<any> }} cfg.fs
 * @param {string} cfg.extractRoot
 * @param {string} cfg.zipPath
 * @param {string} cfg.shaListPath
 * @param {string} cfg.expectedZipSha256
 */
export async function loadArchive({ fs, extractRoot, zipPath, shaListPath, expectedZipSha256 }) {
  const zipSha = sha256Hex(await readOrInput(fs, zipPath, '封存 zip'));
  if (zipSha !== expectedZipSha256) throw new ExitError(EXIT_INPUT, `封存 zip SHA-256 與 DEV1 D10 記載不同（實際 ${zipSha}）`);
  const shaListBytes = await readOrInput(fs, shaListPath, '.sha256.txt');
  const list = parseShaList(shaListBytes.toString('utf8'));

  // brain 根目錄：extract 本身，或其下與 zip 同名的目錄
  const inner = join(extractRoot, basename(zipPath).replace(/\.zip$/i, ''));
  let brainRoot = extractRoot;
  try {
    const st = await fs.lstat(inner);
    if (st.isDirectory()) brainRoot = inner;
  } catch (e) {
    if (/** @type {any} */ (e)?.code !== 'ENOENT') throw e;
  }

  /** 讀 brain 內檔案並核對 `.sha256.txt`；不在清單或雜湊不符 → 結束碼 2。 */
  async function readVerified(/** @type {string} */ rel) {
    const want = list.get(rel);
    if (!want) throw new ExitError(EXIT_INPUT, `解壓檔不在 .sha256.txt：${rel}`);
    const bytes = await readOrInput(fs, join(brainRoot, ...rel.split('/')), `解壓檔 ${rel}`);
    if (sha256Hex(bytes) !== want) throw new ExitError(EXIT_INPUT, `解壓檔 SHA-256 與 .sha256.txt 不符：${rel}`);
    return bytes;
  }

  const transcripts = [...list.keys()].filter((k) => TRANSCRIPT_RE.test(k)).sort();
  /** @type {any[]} */
  const calls = [];
  /** @type {any[]} */
  const modelLines = [];
  let unpaired = 0;
  for (const rel of transcripts) {
    const conv = /** @type {RegExpExecArray} */ (TRANSCRIPT_RE.exec(rel))[1];
    const parsed = parseTranscript(conv, (await readVerified(rel)).toString('utf8'));
    for (const c of parsed.calls) calls.push({ ...c, transcriptRel: rel, transcriptSha256: list.get(rel) });
    modelLines.push(...parsed.modelLines);
    unpaired += parsed.unpaired;
  }
  // 輸出檔：存檔路徑換成 brain 相對路徑
  for (const c of calls) {
    c.outRel = '';
    c.outSha256 = '';
    c.outExists = false;
    if (c.status !== 'saved') continue;
    const rel = savedBrainRel(c.outPath);
    if (rel === null) continue;
    c.outRel = rel;
    const want = list.get(c.outRel);
    if (!want) continue;
    c.outSha256 = want;
    c.outExists = true;
  }
  return { zipSha, brainRoot, list, transcripts, calls, modelLines, unpaired, readVerified };
}

async function readOrInput(/** @type {{ readFile(p: string): Promise<Buffer> }} */ fs, /** @type {string} */ p, /** @type {string} */ label) {
  try {
    return await fs.readFile(p);
  } catch (e) {
    if (/** @type {any} */ (e)?.code === 'ENOENT') throw new ExitError(EXIT_INPUT, `${label} 不存在`);
    throw e;
  }
}

/**
 * 與 DEV1 gemini-genimg.csv 逐筆對帳（對話 ID＋呼叫時間＋ImageName＋狀態＋輸出 SHA-256）。
 * @param {any[]} calls
 * @param {Record<string, string>[]} csvRows
 * @returns {{ csvRows: number, ours: number, saved: number, error: number, exists: number, missing: string[], extra: string[], shaMismatch: string[] }}
 */
export function reconcileCsv(calls, csvRows) {
  const key = (/** @type {string} */ conv, /** @type {string} */ at, /** @type {string} */ name, /** @type {string} */ st) => `${conv}|${at}|${name}|${st}`;
  /** @type {Map<string, string[]>} */
  const ours = new Map();
  for (const c of calls) {
    const k = key(c.conv, c.calledAt, c.imageName, c.status);
    (ours.get(k) ?? ours.set(k, []).get(k))?.push(c.outSha256);
  }
  /** @type {string[]} */
  const missing = [];
  /** @type {string[]} */
  const shaMismatch = [];
  for (const r of csvRows) {
    const iso = csvTimeToIso(r.called_at) ?? `UNPARSED:${r.called_at}`;
    const k = key(r.conv, iso, r.image_name, r.status);
    const list = ours.get(k);
    if (!list || list.length === 0) {
      missing.push(k);
      continue;
    }
    const csvSha = (r.out_sha256 ?? '').toLowerCase();
    const idx = list.indexOf(csvSha);
    if (idx < 0) {
      shaMismatch.push(k);
      list.shift();
    } else list.splice(idx, 1);
  }
  /** @type {string[]} */
  const extra = [];
  for (const [k, v] of ours) for (let i = 0; i < v.length; i++) extra.push(k);
  return {
    csvRows: csvRows.length,
    ours: calls.length,
    saved: calls.filter((c) => c.status === 'saved').length,
    error: calls.filter((c) => c.status === 'error').length,
    exists: calls.filter((c) => c.outExists).length,
    missing,
    extra: extra.sort(),
    shaMismatch,
  };
}
