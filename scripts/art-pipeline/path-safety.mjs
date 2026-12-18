// SHINUAN-ART-DEV2（#271）｜路徑安全圍堵、跨機器原圖路徑解析與受控讀寫（S14 §3.1～§3.4）。
//
// 所有路徑驗證皆先於任何檔案讀寫；檢查不通過時不得呼叫 readFileSync／writeFileSync／createReadStream。
// 可疑路徑（如使用者目錄、UNC、資料流等）於錯誤訊息中僅顯示欄位與資產 ID，不回顯可疑路徑全文。

import fs from 'node:fs';
import { dirname, isAbsolute, join, normalize, parse, resolve, sep } from 'node:path';

/** Windows 保留裝置名（含副檔名亦無效，例如 CON.png、nul.txt）。 */
const RESERVED_DEVICE_RE = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i;

/** 8.3 短檔名（路徑段含 ~1、~2 等）。 */
const SHORT_83_RE = /~\d+(?:\.[^.\\/]+)?$/i;

/** 使用者目錄樣式（Windows 與 POSIX）。 */
const USER_PROFILE_RE = /^(?:[A-Za-z]:[\\/](?:Users|Documents and Settings)(?:[\\/]|$)|\/(?:home|Users)(?:\/|$))/i;

/** UNC 或 Windows 裝置命名空間路徑（\\server\...、\\?\...、\\.\...、//server/...）。 */
const UNC_OR_DEVICE_RE = /^(?:\\\\|\/\/)/;

/** 磁碟機相對路徑（例如 C:foo，冒號後非斜線）。 */
const DRIVE_RELATIVE_RE = /^[A-Za-z]:(?![\\/])/;

/** 控制字元與 NUL。 */
const CONTROL_CHAR_RE = /[\u0000-\u001F\u007F]/;

/**
 * 預設檔案系統介面（測試可注入 spy 驗證檢查失敗時零 I/O）。
 * @typedef {{
 *   existsSync: typeof fs.existsSync,
 *   lstatSync: typeof fs.lstatSync,
 *   realpathSync: typeof fs.realpathSync,
 *   readFileSync: typeof fs.readFileSync,
 *   writeFileSync: typeof fs.writeFileSync,
 *   mkdirSync: typeof fs.mkdirSync,
 *   readdirSync: typeof fs.readdirSync,
 *   createReadStream?: typeof fs.createReadStream,
 * }} FsOps
 */

/** @returns {FsOps} */
export function defaultFsOps() {
  return {
    existsSync: fs.existsSync,
    lstatSync: fs.lstatSync,
    realpathSync: fs.realpathSync,
    readFileSync: fs.readFileSync,
    writeFileSync: fs.writeFileSync,
    mkdirSync: fs.mkdirSync,
    readdirSync: fs.readdirSync,
    createReadStream: fs.createReadStream,
  };
}

/**
 * @param {string} p
 * @param {boolean} caseInsensitive
 */
function normCase(p, caseInsensitive) {
  return caseInsensitive ? p.toLowerCase() : p;
}

/**
 * 確保路徑結尾帶單一分隔符。
 * @param {string} dir
 * @param {string} [delimiter]
 */
function ensureTrailingSep(dir, delimiter = sep) {
  if (dir.endsWith('\\') || dir.endsWith('/')) return dir;
  return dir + delimiter;
}

/**
 * 檢查路徑是否落在指定根目錄之內（含結尾分隔符比對，避免 `<root>-evil` 前綴假冒）。
 * @param {string} root
 * @param {string} target
 * @param {{ caseInsensitive?: boolean }} [opts]
 * @returns {boolean}
 */
export function isPathWithin(root, target, opts = {}) {
  const ci = opts.caseInsensitive ?? process.platform === 'win32';
  const r = normCase(resolve(root), ci);
  const t = normCase(resolve(target), ci);
  if (t === r) return true;
  const rWithSep = r.endsWith(sep) ? r : r + sep;
  return t.startsWith(rWithSep);
}

/**
 * 共同字面禁令檢查（§3.1 第 4 點）。
 * 錯誤訊息絕不回顯可疑路徑全文。
 * @param {string} rawValue
 * @param {{ allowAbsolute: boolean, context: string }} opts
 * @returns {{ ok: true } | { ok: false, code: string, message: string }}
 */
function checkLiteralRules(rawValue, { allowAbsolute, context }) {
  if (typeof rawValue !== 'string' || rawValue.length === 0) {
    return { ok: false, code: 'PATH_EMPTY', message: `${context}：路徑不得為空` };
  }
  if (rawValue.includes('\0') || CONTROL_CHAR_RE.test(rawValue)) {
    return { ok: false, code: 'PATH_CONTROL_CHAR', message: `${context}：路徑含 NUL 或控制字元` };
  }
  if (UNC_OR_DEVICE_RE.test(rawValue)) {
    return { ok: false, code: 'PATH_UNC_OR_DEVICE', message: `${context}：禁止 UNC 或裝置路徑` };
  }
  if (USER_PROFILE_RE.test(rawValue)) {
    return { ok: false, code: 'PATH_USER_PROFILE', message: `${context}：禁止使用者目錄路徑` };
  }
  if (DRIVE_RELATIVE_RE.test(rawValue)) {
    return { ok: false, code: 'PATH_DRIVE_RELATIVE', message: `${context}：禁止磁碟機相對路徑` };
  }

  const isWinAbs = /^[A-Za-z]:[\\/]/.test(rawValue);
  const isPosixAbs = rawValue.startsWith('/');
  if (!allowAbsolute && (isWinAbs || isPosixAbs || isAbsolute(rawValue))) {
    return { ok: false, code: 'PATH_ABSOLUTE_FORBIDDEN', message: `${context}：禁止絕對路徑，必須使用 repo 根相對路徑` };
  }
  if (allowAbsolute && !isWinAbs && !isPosixAbs) {
    return { ok: false, code: 'PATH_NOT_ABSOLUTE', message: `${context}：須為絕對路徑` };
  }

  // NTFS Alternate Data Stream：磁碟機冒號（索引 1）以外不可出現冒號
  const bodyAfterDrive = isWinAbs ? rawValue.slice(2) : rawValue;
  if (bodyAfterDrive.includes(':')) {
    return { ok: false, code: 'PATH_NTFS_ADS', message: `${context}：禁止 NTFS 資料流或非法冒號` };
  }

  // 逐段檢查：..、.、保留裝置名、8.3 短檔名、結尾句點或空白
  const rawSegments = bodyAfterDrive.split(/[\\/]+/);
  for (let i = 0; i < rawSegments.length; i++) {
    const seg = rawSegments[i];
    if (seg === '') continue;
    if (seg === '..' || seg === '.') {
      return { ok: false, code: 'PATH_TRAVERSAL', message: `${context}：禁止 . 或 .. 路徑遍歷段落` };
    }
    if (/[. ]$/.test(seg)) {
      return { ok: false, code: 'PATH_TRAILING_DOT_OR_SPACE', message: `${context}：路徑段落不得以句點或空白結尾` };
    }
    if (RESERVED_DEVICE_RE.test(seg)) {
      return { ok: false, code: 'PATH_RESERVED_DEVICE', message: `${context}：路徑含 Windows 保留裝置名` };
    }
    if (SHORT_83_RE.test(seg)) {
      return { ok: false, code: 'PATH_SHORT_83', message: `${context}：禁止 8.3 短檔名` };
    }
  }
  return { ok: true };
}

/**
 * 格式化不含可疑路徑全文的上下文標籤（§3.1 第 5 點）。
 * @param {{ field?: string, assetId?: string, label?: string }} info
 */
function formatContext(info) {
  const parts = [];
  if (info.assetId) parts.push(`資產 ${info.assetId}`);
  if (info.field) parts.push(`欄位 ${info.field}`);
  if (info.label && parts.length === 0) parts.push(info.label);
  return parts.length > 0 ? parts.join(' ') : '路徑驗證';
}

/**
 * 驗證 repo 根相對路徑欄位（`file`、輸出路徑、Reference 路徑等，§3.1 第 1、4、5 點）。
 * @param {unknown} rawValue
 * @param {{ field?: string, assetId?: string, label?: string }} [info]
 * @returns {{ ok: true, normalized: string } | { ok: false, code: string, message: string }}
 */
export function validateRelativeRepoPath(rawValue, info = {}) {
  const context = formatContext(info);
  const lit = checkLiteralRules(/** @type {string} */ (rawValue), { allowAbsolute: false, context });
  if (!lit.ok) return lit;
  const str = /** @type {string} */ (rawValue);
  // 統一以 `/` 表示相對路徑
  const normalized = str.replace(/\\/g, '/');
  if (normalized.startsWith('/')) {
    return { ok: false, code: 'PATH_ABSOLUTE_FORBIDDEN', message: `${context}：禁止絕對路徑` };
  }
  return { ok: true, normalized };
}

/**
 * 驗證 `source.rawPath`（§3.1 第 2、3、4、5 點；ART-ASSET-REGISTRY.md §7 L264）：
 * 必須以設定檔定義的唯一核准前綴（含結尾分隔符）開頭，Windows 不分大小寫；
 * 大小寫與設定不符時判定等同、通過但標記 `caseMismatch: true` 供呼叫端產出 WARN。
 * @param {unknown} rawValue
 * @param {{ approvedPrefix: string, caseInsensitive?: boolean, field?: string, assetId?: string, label?: string }} opts
 * @returns {{ ok: true, relativeTail: string, caseMismatch: boolean } | { ok: false, code: string, message: string }}
 */
export function validateApprovedRawPath(rawValue, opts) {
  const context = formatContext(opts);
  const lit = checkLiteralRules(/** @type {string} */ (rawValue), { allowAbsolute: true, context });
  if (!lit.ok) return lit;

  const str = /** @type {string} */ (rawValue);
  if (!opts.approvedPrefix || typeof opts.approvedPrefix !== 'string') {
    return { ok: false, code: 'CONFIG_MISSING_PREFIX', message: `${context}：未設定核准原圖前綴` };
  }
  const ci = opts.caseInsensitive ?? true;
  // 前綴必須含結尾分隔符；統一以 `\` 比對 Windows 路徑，避免 `/` 與 `\` 差異或 `-evil` 假冒
  const prefixNorm = ensureTrailingSep(opts.approvedPrefix.replace(/\//g, '\\'), '\\');
  const valueNorm = str.replace(/\//g, '\\');
  if (!normCase(valueNorm, ci).startsWith(normCase(prefixNorm, ci))) {
    return { ok: false, code: 'PATH_PREFIX_MISMATCH', message: `${context}：原圖路徑未以核准前綴（含結尾分隔符）開頭` };
  }
  const caseMismatch = !valueNorm.startsWith(prefixNorm);
  const tail = valueNorm.slice(prefixNorm.length);
  if (!tail || tail.startsWith('\\')) {
    return { ok: false, code: 'PATH_PREFIX_EMPTY_TAIL', message: `${context}：核准前綴之後缺少相對路徑` };
  }
  return { ok: true, relativeTail: tail.replace(/\\/g, '/'), caseMismatch };
}

/**
 * 報告脫敏：將絕對路徑去除核准前綴，僅回顯前綴之後的部分（§3.1 第 6 點）。
 * 若不符合核准前綴，回傳 `<REDACTED>`，絕不洩漏本機或使用者目錄全文。
 * @param {string} rawPath
 * @param {string} approvedPrefix
 * @returns {string}
 */
export function redactRawPath(rawPath, approvedPrefix) {
  const res = validateApprovedRawPath(rawPath, { approvedPrefix });
  return res.ok ? res.relativeTail : '<REDACTED>';
}

/**
 * §3.3 讀寫前驗證與 realpath／逐段 lstat 圍堵。
 * 檢查順序：
 *   1. 字面檢查
 *   2. 解析成絕對路徑並確認落在允許根目錄內
 *   3. 逐段 lstat（允許根目錄之下的任何一段若是 symlink／junction 即拒絕；根目錄本身依 allowRootSymlink 設定）
 *   4. realpath 確認真實路徑仍在允許根目錄的 realpath 之內（含結尾分隔符）
 *
 * 檢查不通過時回傳 `{ ok: false, code, message }`，且不執行任何檔案內容讀寫。
 *
 * @param {string} inputPath
 * @param {string[]} allowedRoots
 * @param {{
 *   label?: string,
 *   field?: string,
 *   assetId?: string,
 *   baseDir?: string,
 *   allowAbsoluteInput?: boolean,
 *   allowRootSymlink?: boolean,
 *   allowUserProfile?: boolean,
 *   mustExist?: boolean,
 *   fsOps?: FsOps,
 * }} [opts]
 * @returns {{ ok: true, resolvedPath: string, realPath: string, matchedRoot: string } | { ok: false, code: string, message: string }}
 */
export function validateContainedPath(inputPath, allowedRoots, opts = {}) {
  const context = formatContext(opts);
  const io = opts.fsOps ?? defaultFsOps();
  const ci = process.platform === 'win32';
  const allowAbs = opts.allowAbsoluteInput ?? true;

  if (typeof inputPath !== 'string' || inputPath.length === 0) {
    return { ok: false, code: 'PATH_EMPTY', message: `${context}：路徑不得為空` };
  }
  if (inputPath.includes('\0') || CONTROL_CHAR_RE.test(inputPath)) {
    return { ok: false, code: 'PATH_CONTROL_CHAR', message: `${context}：路徑含 NUL 或控制字元` };
  }
  if (UNC_OR_DEVICE_RE.test(inputPath)) {
    return { ok: false, code: 'PATH_UNC_OR_DEVICE', message: `${context}：禁止 UNC 或裝置路徑` };
  }
  if (!opts.allowUserProfile && USER_PROFILE_RE.test(inputPath)) {
    return { ok: false, code: 'PATH_USER_PROFILE', message: `${context}：禁止使用者目錄路徑` };
  }
  if (DRIVE_RELATIVE_RE.test(inputPath)) {
    return { ok: false, code: 'PATH_DRIVE_RELATIVE', message: `${context}：禁止磁碟機相對路徑` };
  }

  const isWinAbs = /^[A-Za-z]:[\\/]/.test(inputPath);
  const isPosixAbs = inputPath.startsWith('/');
  if (!allowAbs && (isWinAbs || isPosixAbs || isAbsolute(inputPath))) {
    return { ok: false, code: 'PATH_ABSOLUTE_FORBIDDEN', message: `${context}：禁止絕對路徑` };
  }
  const bodyAfterDrive = isWinAbs ? inputPath.slice(2) : inputPath;
  if (bodyAfterDrive.includes(':')) {
    return { ok: false, code: 'PATH_NTFS_ADS', message: `${context}：禁止 NTFS 資料流或非法冒號` };
  }
  for (const seg of bodyAfterDrive.split(/[\\/]+/)) {
    if (!seg) continue;
    if (seg === '..') {
      return { ok: false, code: 'PATH_TRAVERSAL', message: `${context}：禁止 .. 路徑遍歷` };
    }
    if (/[. ]$/.test(seg)) {
      return { ok: false, code: 'PATH_TRAILING_DOT_OR_SPACE', message: `${context}：路徑段落不得以句點或空白結尾` };
    }
    if (RESERVED_DEVICE_RE.test(seg)) {
      return { ok: false, code: 'PATH_RESERVED_DEVICE', message: `${context}：路徑含 Windows 保留裝置名` };
    }
    if (SHORT_83_RE.test(seg)) {
      return { ok: false, code: 'PATH_SHORT_83', message: `${context}：禁止 8.3 短檔名` };
    }
  }

  // Step 2: 解析成絕對路徑
  const baseDir = opts.baseDir ?? allowedRoots[0] ?? process.cwd();
  const resolvedTarget = isAbsolute(inputPath) ? normalize(resolve(inputPath)) : resolve(baseDir, inputPath);

  // 找出匹配的允許根目錄
  const resolvedRoots = allowedRoots.map((r) => resolve(r));
  const matchedRoot = resolvedRoots.find((r) => isPathWithin(r, resolvedTarget, { caseInsensitive: ci }));
  if (!matchedRoot) {
    return { ok: false, code: 'PATH_OUTSIDE_ROOT', message: `${context}：路徑超出允許根目錄範圍` };
  }

  // 取得允許根目錄之 realpath（必須存在）
  let realRoot;
  try {
    realRoot = io.realpathSync(matchedRoot);
  } catch (e) {
    return { ok: false, code: 'ROOT_UNAVAILABLE', message: `${context}：允許根目錄無法解析（${/** @type {any} */ (e)?.code ?? 'ERR'}）` };
  }

  // 若不允許根目錄本身為 symlink，檢查根目錄本身
  if (opts.allowRootSymlink === false) {
    try {
      const rootStat = io.lstatSync(matchedRoot);
      if (rootStat.isSymbolicLink()) {
        return { ok: false, code: 'ROOT_IS_SYMLINK', message: `${context}：允許根目錄本身為 symlink 或 junction` };
      }
    } catch (e) {
      return { ok: false, code: 'ROOT_STAT_FAILED', message: `${context}：無法檢查根目錄（${/** @type {any} */ (e)?.code ?? 'ERR'}）` };
    }
  }

  // Step 3: 逐段 lstat（自 matchedRoot 之下每一段，任一段為 symlink／junction 即拒絕）
  const relFromRoot = resolvedTarget.slice(matchedRoot.length).split(/[\\/]+/).filter(Boolean);
  let cur = matchedRoot;
  let deepestExisting = matchedRoot;
  let targetExists = true;
  for (const seg of relFromRoot) {
    cur = join(cur, seg);
    let st;
    try {
      st = io.lstatSync(cur);
    } catch (e) {
      if (/** @type {any} */ (e)?.code === 'ENOENT') {
        targetExists = false;
        break;
      }
      return { ok: false, code: 'PATH_STAT_ERROR', message: `${context}：無法檢查路徑元件（${/** @type {any} */ (e)?.code ?? 'ERR'}）` };
    }
    if (st.isSymbolicLink()) {
      return { ok: false, code: 'PATH_SYMLINK_OR_JUNCTION', message: `${context}：禁止經過 symlink 或 junction 讀寫` };
    }
    deepestExisting = cur;
  }

  if (opts.mustExist !== false && !targetExists) {
    return { ok: false, code: 'PATH_NOT_FOUND', message: `${context}：目標路徑不存在` };
  }

  // Step 4: realpath 圍堵（真實路徑必須在 realRoot 之內，含分隔符）
  let realDeepest;
  try {
    realDeepest = io.realpathSync(deepestExisting);
  } catch (e) {
    return { ok: false, code: 'PATH_REALPATH_ERROR', message: `${context}：無法解析真實路徑（${/** @type {any} */ (e)?.code ?? 'ERR'}）` };
  }
  if (!isPathWithin(realRoot, realDeepest, { caseInsensitive: ci })) {
    return { ok: false, code: 'PATH_REALPATH_ESCAPE', message: `${context}：真實路徑逃逸出允許根目錄` };
  }

  // 合成最終真實路徑（若目標尚未建立，以 realDeepest 接上剩餘不存在段落）
  const remaining = targetExists
    ? []
    : resolvedTarget.slice(deepestExisting.length).split(/[\\/]+/).filter(Boolean);
  const realPath = remaining.length > 0 ? join(realDeepest, ...remaining) : realDeepest;

  return { ok: true, resolvedPath: resolvedTarget, realPath, matchedRoot };
}

/**
 * §3.2 跨機器原圖路徑解析：
 * 核准前綴 → 本機原圖根目錄 → §3.3 圍堵檢查。
 * @param {string} rawPath
 * @param {{
 *   approvedPrefix: string,
 *   localRawRoot?: string | null,
 *   field?: string,
 *   assetId?: string,
 *   fsOps?: FsOps,
 * }} opts
 * @returns {
 *   | { status: 'OK', resolvedPath: string, realPath: string, relativeTail: string }
 *   | { status: 'UNAVAILABLE', reason: string, relativeTail: string }
 *   | { status: 'FAIL', code: string, message: string }
 * }
 */
export function resolveRawPathForRead(rawPath, opts) {
  const io = opts.fsOps ?? defaultFsOps();
  const validated = validateApprovedRawPath(rawPath, {
    approvedPrefix: opts.approvedPrefix,
    field: opts.field ?? 'source.rawPath',
    assetId: opts.assetId,
  });
  if (!validated.ok) {
    return { status: 'FAIL', code: validated.code, message: validated.message };
  }
  const localRoot = opts.localRawRoot?.trim();
  if (!localRoot || !io.existsSync(localRoot)) {
    return {
      status: 'UNAVAILABLE',
      reason: localRoot ? '本機原圖根目錄不存在' : '未設定本機原圖根目錄（SHINUAN_ART_RAW_ROOT）',
      relativeTail: validated.relativeTail,
    };
  }
  const mapped = join(resolve(localRoot), ...validated.relativeTail.split('/'));
  const contained = validateContainedPath(mapped, [resolve(localRoot)], {
    field: opts.field ?? 'source.rawPath',
    assetId: opts.assetId,
    allowAbsoluteInput: true,
    allowUserProfile: USER_PROFILE_RE.test(resolve(localRoot)),
    mustExist: true,
    fsOps: io,
  });
  if (!contained.ok) {
    return { status: 'FAIL', code: contained.code, message: contained.message };
  }
  return {
    status: 'OK',
    resolvedPath: contained.resolvedPath,
    realPath: contained.realPath,
    relativeTail: validated.relativeTail,
  };
}

/**
 * 受控讀取：先走 §3.3 圍堵驗證，通過後才呼叫 `readFileSync`。
 * @param {string} inputPath
 * @param {string[]} allowedRoots
 * @param {Parameters<typeof validateContainedPath>[2] & { encoding?: BufferEncoding }} [opts]
 * @returns {Buffer | string}
 */
export function safeReadFileSync(inputPath, allowedRoots, opts = {}) {
  const io = opts.fsOps ?? defaultFsOps();
  const check = validateContainedPath(inputPath, allowedRoots, { ...opts, mustExist: true, fsOps: io });
  if (!check.ok) {
    const err = new Error(check.message);
    /** @type {any} */ (err).code = check.code;
    throw err;
  }
  return opts.encoding ? io.readFileSync(check.realPath, opts.encoding) : io.readFileSync(check.realPath);
}

/**
 * 受控寫入（§3.3 寫入要求）：
 * - 先走 §3.3 圍堵驗證（拒絕經過既有 symlink／junction 寫入）。
 * - 預設使用 `wx` 旗標建立新檔；已存在且未加 `force: true` 時拒絕覆寫（N-09）。
 * - `force: true` 時允許覆寫非 symlink 的既有檔案，並回傳 `overwritten: true` 供報告記錄。
 *
 * @param {string} inputPath
 * @param {Buffer | Uint8Array | string} data
 * @param {string[]} allowedRoots
 * @param {Parameters<typeof validateContainedPath>[2] & { force?: boolean }} [opts]
 * @returns {{ path: string, overwritten: boolean }}
 */
export function safeWriteFileSync(inputPath, data, allowedRoots, opts = {}) {
  const io = opts.fsOps ?? defaultFsOps();
  const check = validateContainedPath(inputPath, allowedRoots, { ...opts, mustExist: false, fsOps: io });
  if (!check.ok) {
    const err = new Error(check.message);
    /** @type {any} */ (err).code = check.code;
    throw err;
  }

  const target = check.resolvedPath;
  const parentDir = dirname(target);
  if (!io.existsSync(parentDir)) {
    io.mkdirSync(parentDir, { recursive: true });
  }

  // 再次確認目標本身若已存在，非 symlink／junction 且非目錄
  let existed = false;
  try {
    const st = io.lstatSync(target);
    if (st.isSymbolicLink()) {
      const err = new Error(`${formatContext(opts)}：拒絕覆寫 symlink 或 junction`);
      /** @type {any} */ (err).code = 'PATH_SYMLINK_OR_JUNCTION';
      throw err;
    }
    if (st.isDirectory()) {
      const err = new Error(`${formatContext(opts)}：目標路徑是目錄而非檔案`);
      /** @type {any} */ (err).code = 'EISDIR';
      throw err;
    }
    existed = true;
  } catch (e) {
    if (/** @type {any} */ (e)?.code !== 'ENOENT') throw e;
  }

  if (existed && !opts.force) {
    const err = new Error(`${formatContext(opts)}：輸出檔已存在且未加 --force，拒絕覆寫`);
    /** @type {any} */ (err).code = 'EEXIST';
    throw err;
  }

  const flag = opts.force ? 'w' : 'wx';
  io.writeFileSync(target, data, { flag });
  return { path: target, overwritten: existed };
}

/**
 * 讀取美術管線設定（自 `pipeline-config.json` 與 `assets/registry/index.json`），不寫死本機絕對路徑。
 * @param {string} repoRoot
 * @param {{ fsOps?: FsOps }} [opts]
 */
export function loadArtPipelineConfig(repoRoot, opts = {}) {
  const io = opts.fsOps ?? defaultFsOps();
  const absRoot = resolve(repoRoot);
  const cfgPath = resolve(absRoot, 'scripts', 'art-pipeline', 'pipeline-config.json');
  const cfg = JSON.parse(/** @type {string} */ (safeReadFileSync(cfgPath, [absRoot], { label: 'pipeline-config.json', encoding: 'utf8', fsOps: io })));
  const indexPath = resolve(absRoot, cfg.registryIndexPath);
  const registryIndex = JSON.parse(/** @type {string} */ (safeReadFileSync(indexPath, [absRoot], { label: 'assets/registry/index.json', encoding: 'utf8', fsOps: io })));
  const rawPathPolicy = registryIndex.rawPathPolicy ?? {};
  return {
    repoRoot: absRoot,
    registryIndexPath: cfg.registryIndexPath,
    registrySchemaPath: cfg.registrySchemaPath,
    exoticAssetsSubpath: cfg.exoticAssetsSubpath,
    exoticRawSubpath: cfg.exoticRawSubpath,
    formalPngCollections: cfg.formalPngCollections,
    approvedPrefix: String(rawPathPolicy.approvedPrefix ?? ''),
    rootEnvVar: String(rawPathPolicy.rootEnvVar ?? 'SHINUAN_ART_RAW_ROOT'),
    comparison: String(rawPathPolicy.comparison ?? 'windows-case-insensitive-with-trailing-separator'),
  };
}

/**
 * 解析預設原圖目錄（移除 cli.mjs 寫死的本機路徑，改讀設定與環境變數）。
 * 優先序：explicitRawDir → env.SHINUAN_ART_RAW_DIR → join(env[rootEnvVar], exoticRawSubpath)。
 * @param {string} repoRoot
 * @param {Record<string, string | undefined>} env
 * @param {{ explicitRawDir?: string, fsOps?: FsOps }} [opts]
 * @returns {{ rawDir: string, allowedRawRoot: string }}
 */
export function resolveConfiguredRawDir(repoRoot, env = process.env, opts = {}) {
  const cfg = loadArtPipelineConfig(repoRoot, { fsOps: opts.fsOps });
  if (opts.explicitRawDir) {
    const rawDir = resolve(opts.explicitRawDir);
    const rootEnv = env[cfg.rootEnvVar]?.trim();
    const allowedRawRoot = rootEnv ? resolve(rootEnv) : parse(rawDir).root === rawDir ? rawDir : rawDir;
    return { rawDir, allowedRawRoot };
  }
  const direct = env.SHINUAN_ART_RAW_DIR?.trim();
  if (direct) {
    const rawDir = resolve(direct);
    return { rawDir, allowedRawRoot: rawDir };
  }
  const rawRoot = env[cfg.rootEnvVar]?.trim();
  if (rawRoot) {
    const allowedRawRoot = resolve(rawRoot);
    const rawDir = join(allowedRawRoot, ...cfg.exoticRawSubpath.split('/'));
    return { rawDir, allowedRawRoot };
  }
  throw new Error(`未設定原圖目錄：請傳入 --raw-dir，或設定環境變數 ${cfg.rootEnvVar}（或 SHINUAN_ART_RAW_DIR）`);
}
