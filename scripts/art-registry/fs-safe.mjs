// SHINUAN-ART-DEV3（#272）｜檔案系統圍堵與原子寫入（設計 §2.2、§2.3；S14 §3.3）。
//
// 1. 讀取允許根目錄與寫入允許根目錄先做「字面檢查 → 路徑逐段 lstat（拒絕 junction／symlink）→ realpath 比對」，
//    任一失敗丟 ExitError(2)，且在此之前不得發生任何 readFile／writeFile／rename。
// 2. 之後每一次 I/O 都再檢查目標落在允許根目錄之內；寫入另受白名單規則限制。
// 3. 寫入順序：暫存檔 `.<檔名>.dev3tmp`（wx）→ 讀回驗證 SHA256 與驗證器 → 依固定順序 rename 覆蓋。
//    啟動時先清掉殘留的 `.dev3tmp`（只刪本工具命名規則的暫存檔，且限寫入允許根目錄內）。

import { createHash } from 'node:crypto';
import nodeFs from 'node:fs/promises';
import { dirname, basename, isAbsolute, join, parse, resolve, sep } from 'node:path';

export const EXIT_OK = 0;
export const EXIT_FINDING = 1;
export const EXIT_INPUT = 2;
export const EXIT_FAULT = 3; // 僅測試用：--fault-after-renames 注入

export class ExitError extends Error {
  /**
   * @param {number} code
   * @param {string} message
   */
  constructor(code, message) {
    super(message);
    this.name = 'ExitError';
    this.code = code;
  }
}

export const TMP_SUFFIX = '.dev3tmp';
const TMP_PATTERN = /^\..+\.dev3tmp$/;

/** @param {Buffer | Uint8Array | string} bytes */
export function sha256Hex(bytes) {
  return createHash('sha256').update(bytes).digest('hex');
}

/** 真實 I/O 包裝（測試可換成加了 spy 的版本）。 */
export function createRealIo() {
  return {
    readFile: (/** @type {string} */ p) => nodeFs.readFile(p),
    writeFile: (/** @type {string} */ p, /** @type {Buffer} */ data, /** @type {any} */ opts) => nodeFs.writeFile(p, data, opts),
    rename: (/** @type {string} */ a, /** @type {string} */ b) => nodeFs.rename(a, b),
    mkdir: (/** @type {string} */ p, /** @type {any} */ opts) => nodeFs.mkdir(p, opts),
    readdir: (/** @type {string} */ p) => nodeFs.readdir(p, { withFileTypes: true }),
    lstat: (/** @type {string} */ p) => nodeFs.lstat(p),
    realpath: (/** @type {string} */ p) => nodeFs.realpath(p),
    unlink: (/** @type {string} */ p) => nodeFs.unlink(p),
  };
}

/** 路徑字面檢查（S14 §3.3）：只允許 Windows 磁碟絕對路徑，不得有 `..`、NUL、控制字元、UNC／裝置路徑、資料流。8.3 alias 由 realpath 核對，不以 `~N` 字串猜測。 */
export function literalCheck(/** @type {unknown} */ p, /** @type {string} */ label) {
  if (typeof p !== 'string' || p.length === 0) throw new ExitError(EXIT_INPUT, `${label}：路徑不得為空`);
  if (/[\u0000-\u001F]/.test(p)) throw new ExitError(EXIT_INPUT, `${label}：路徑含 NUL 或控制字元`);
  if (/^[\\/]{2}/.test(p)) throw new ExitError(EXIT_INPUT, `${label}：不接受 UNC 或裝置命名空間路徑`);
  if (!/^[A-Za-z]:[\\/]/.test(p)) throw new ExitError(EXIT_INPUT, `${label}：須為磁碟絕對路徑`);
  if (/:/.test(p.slice(2))) throw new ExitError(EXIT_INPUT, `${label}：路徑含冒號（疑似資料流）`);
  if (/[*?"<>|]/.test(p)) throw new ExitError(EXIT_INPUT, `${label}：路徑含萬用字元或非法字元`);
  for (const seg of p.split(/[\\/]+/)) {
    if (seg === '..' || seg === '.') throw new ExitError(EXIT_INPUT, `${label}：路徑含 . 或 .. 段落`);
    if (seg.length > 0 && /[. ]$/.test(seg)) throw new ExitError(EXIT_INPUT, `${label}：路徑段落以句點或空白結尾`);
  }
}

/** 是否位於使用者設定檔目錄（C:\Users\… 一類）。 */
export function isUserProfilePath(/** @type {string} */ p) {
  return /^[A-Za-z]:[\\/](Users|Documents and Settings)([\\/]|$)/i.test(p);
}

const lower = (/** @type {string} */ s) => (process.platform === 'win32' ? s.toLowerCase() : s);

/** target 是否等於 root 或在其下（字面比較，不分大小寫於 Windows）。 */
export function isWithin(/** @type {string} */ root, /** @type {string} */ target) {
  const r = lower(resolve(root));
  const t = lower(resolve(target));
  return t === r || t.startsWith(r.endsWith(sep) ? r : r + sep);
}

/**
 * 檢查一個目錄根目錄是否安全：字面、逐段 lstat（拒絕 junction／symlink）、realpath 相同。
 * 只用 lstat／realpath，不讀寫任何檔案內容。
 * @param {ReturnType<typeof createRealIo>} io
 * @param {string} root
 * @param {string} label
 * @param {{ allowUserProfile?: boolean, mustExist?: boolean }} [opts]
 */
export async function assertRootSafe(io, root, label, opts = {}) {
  literalCheck(root, label);
  const abs = resolve(root);
  if (!opts.allowUserProfile && isUserProfilePath(abs)) {
    throw new ExitError(EXIT_INPUT, `${label}：不得位於使用者設定檔目錄`);
  }
  const { root: drive } = parse(abs);
  const segments = abs.slice(drive.length).split(sep).filter(Boolean);
  let cur = drive;
  let exists = true;
  for (const seg of segments) {
    cur = join(cur, seg);
    let st;
    try {
      st = await io.lstat(cur);
    } catch (e) {
      if (/** @type {any} */ (e)?.code === 'ENOENT') {
        exists = false;
        break;
      }
      throw new ExitError(EXIT_INPUT, `${label}：無法檢查路徑（${/** @type {any} */ (e)?.code ?? 'ERR'}）`);
    }
    if (st.isSymbolicLink()) throw new ExitError(EXIT_INPUT, `${label}：路徑含 junction 或 symbolic link`);
  }
  if (!exists) {
    if (opts.mustExist) throw new ExitError(EXIT_INPUT, `${label}：目錄不存在`);
    return abs;
  }
  const real = await io.realpath(abs);
  if (lower(real.replace(/[\\/]+$/, '')) !== lower(abs.replace(/[\\/]+$/, ''))) {
    throw new ExitError(EXIT_INPUT, `${label}：realpath 與指定路徑不同（疑似 junction 或 8.3 短檔名）`);
  }
  return abs;
}

/**
 * 檢查允許根目錄內的每一個既存路徑元件，拒絕根目錄下的 junction／symlink。
 * 不讀寫檔案內容；遇到尚未建立的尾端路徑即交由後續 I/O 回報。
 * @param {ReturnType<typeof createRealIo>} io
 * @param {string} root
 * @param {string} target
 * @param {string} label
 */
async function assertNoSymlinkComponents(io, root, target, label) {
  const absRoot = resolve(root);
  const absTarget = resolve(target);
  if (!isWithin(absRoot, absTarget)) throw new ExitError(EXIT_INPUT, `${label}：目標不在安全根目錄內`);
  const rel = absTarget.slice(absRoot.length).split(sep).filter(Boolean);
  let cur = absRoot;
  const paths = [cur];
  for (const segment of rel) {
    cur = join(cur, segment);
    paths.push(cur);
  }
  for (const p of paths) {
    let st;
    try {
      st = await io.lstat(p);
    } catch (e) {
      if (/** @type {any} */ (e)?.code === 'ENOENT') return;
      throw new ExitError(EXIT_INPUT, `${label}：無法檢查路徑元件（${/** @type {any} */ (e)?.code ?? 'ERR'}）`);
    }
    if (st.isSymbolicLink()) throw new ExitError(EXIT_INPUT, `${label}：路徑含巢狀 junction 或 symbolic link`);
    const real = await io.realpath(p);
    if (lower(real.replace(/[\\/]+$/, '')) !== lower(resolve(p).replace(/[\\/]+$/, ''))) {
      throw new ExitError(EXIT_INPUT, `${label}：路徑元件 realpath 不同（疑似 junction 或 8.3 短檔名）`);
    }
  }
}

/** 找出涵蓋目標且最上層的已授權根目錄，避免略過根目錄與目標之間的中間元件。 */
function safeCheckRoot(p, roots, fallback) {
  const matches = roots.filter((r) => isWithin(r, p)).sort((a, b) => resolve(a).length - resolve(b).length);
  return matches[0] ?? fallback;
}

/**
 * 建立受圍堵的 I/O。
 * @param {object} cfg
 * @param {ReturnType<typeof createRealIo>} cfg.io
 * @param {string[]} cfg.readRoots 讀取允許根目錄
 * @param {string[]} [cfg.readFiles] 讀取允許的確切檔案（不放行所在目錄；預審 R1 N8）
 * @param {{ root: string, allow: (relPosix: string) => boolean, allowDir?: (relPosix: string) => boolean }[]} cfg.writeRules 寫入白名單（根目錄＋相對路徑判斷）
 */
export function createSafeFs({ io, readRoots, readFiles = [], writeRules }) {
  const exactFiles = new Set(readFiles.map((f) => lower(resolve(f))));
  /** @param {string} p */
  function assertReadable(p) {
    literalCheck(p, '讀取目標');
    const exact = exactFiles.has(lower(resolve(p)));
    const roots = [...readRoots, ...writeRules.map((w) => w.root), ...(exact ? [dirname(resolve(p))] : [])];
    const root = safeCheckRoot(p, roots, null);
    if (!exact && !root) throw new ExitError(EXIT_INPUT, '讀取目標不在允許根目錄內');
    if (exact && !root) throw new ExitError(EXIT_INPUT, '精確讀取目標不在安全根目錄內');
    return root;
  }
  /** @param {string} p */
  function assertWritable(p) {
    literalCheck(p, '寫入目標');
    const abs = resolve(p);
    let matched = false;
    for (const rule of writeRules) {
      if (!isWithin(rule.root, abs)) continue;
      const rel = abs.slice(resolve(rule.root).length + 1).split(sep).join('/');
      // 暫存檔 `.<名>.dev3tmp` 以其目的檔名判斷白名單
      const name = basename(rel);
      const targetRel = TMP_PATTERN.test(name) ? [...rel.split('/').slice(0, -1), name.slice(1, -TMP_SUFFIX.length)].join('/') : rel;
      if (rule.allow(targetRel)) { matched = true; break; }
    }
    if (!matched) throw new ExitError(EXIT_INPUT, '寫入目標不在白名單內');
    const roots = [...readRoots, ...writeRules.map((w) => w.root)];
    const root = safeCheckRoot(abs, roots, null);
    if (!root) throw new ExitError(EXIT_INPUT, '寫入目標不在安全根目錄內');
    return root;
  }
  return {
    readFile: (/** @type {string} */ p) => {
      const root = assertReadable(p);
      return (async () => { await assertNoSymlinkComponents(io, root, p, '讀取目標'); return io.readFile(p); })();
    },
    readdir: (/** @type {string} */ p) => {
      const root = assertReadable(p);
      return (async () => { await assertNoSymlinkComponents(io, root, p, '列舉目標'); return io.readdir(p); })();
    },
    lstat: (/** @type {string} */ p) => {
      const root = assertReadable(p);
      return (async () => { await assertNoSymlinkComponents(io, root, p, '檢查目標'); return io.lstat(p); })();
    },
    writeFile: (/** @type {string} */ p, /** @type {Buffer} */ d, /** @type {any} */ o) => {
      const root = assertWritable(p);
      return (async () => { await assertNoSymlinkComponents(io, root, p, '寫入目標'); return io.writeFile(p, d, o); })();
    },
    rename: (/** @type {string} */ a, /** @type {string} */ b) => {
      const rootA = assertWritable(a);
      const rootB = assertWritable(b);
      return (async () => {
        await assertNoSymlinkComponents(io, rootA, a, '重新命名來源');
        await assertNoSymlinkComponents(io, rootB, b, '重新命名目標');
        return io.rename(a, b);
      })();
    },
    mkdir: (/** @type {string} */ p, /** @type {any} */ o) => {
      literalCheck(p, '建立目錄目標');
      if (!writeRules.some((w) => {
        if (!isWithin(w.root, p)) return false;
        const rel = resolve(p).slice(resolve(w.root).length + 1).split(sep).join('/');
        return !rel || w.allowDir?.(rel);
      })) throw new ExitError(EXIT_INPUT, '建立目錄目標不在白名單內');
      const root = safeCheckRoot(p, [...readRoots, ...writeRules.map((w) => w.root)], null);
      if (!root) throw new ExitError(EXIT_INPUT, '建立目錄目標不在安全根目錄內');
      return (async () => { await assertNoSymlinkComponents(io, root, p, '建立目錄目標'); return io.mkdir(p, o); })();
    },
    unlink: (/** @type {string} */ p) => {
      const root = assertWritable(p);
      return (async () => { await assertNoSymlinkComponents(io, root, p, '刪除目標'); return io.unlink(p); })();
    },
  };
}

/** @param {unknown} e */
const isEnoent = (e) => /** @type {any} */ (e)?.code === 'ENOENT';

/** 暫存檔路徑：同目錄 `.<檔名>.dev3tmp`。 */
export function tmpPathFor(/** @type {string} */ target) {
  return join(dirname(target), `.${basename(target)}${TMP_SUFFIX}`);
}

/**
 * 依序套用寫入計畫（設計 §2.3 第 4～5 點）。
 * @param {object} cfg
 * @param {ReturnType<typeof createSafeFs>} cfg.fs
 * @param {{ path: string, bytes: Buffer }[]} cfg.plan 已依固定順序排列
 * @param {string[]} [cfg.cleanDirs] 額外要清除殘留暫存檔的目錄
 * @param {(path: string, bytes: Buffer) => void} [cfg.validate] 讀回後的驗證器（丟例外即中止）
 * @param {number | null} [cfg.faultAfterRenames] 測試專用：第 k 次 rename 後丟例外
 * @returns {Promise<{ written: string[], unchanged: string[] }>}
 */
export async function applyPlan({ fs, plan, cleanDirs = [], validate, faultAfterRenames = null }) {
  const dirs = [...new Set([...plan.map((f) => dirname(f.path)), ...cleanDirs])];
  // (d) 清掉殘留暫存檔
  for (const d of dirs) {
    let entries;
    try {
      entries = await fs.readdir(d);
    } catch (e) {
      if (isEnoent(e)) continue;
      throw e;
    }
    for (const ent of entries) {
      if (ent.isFile() && TMP_PATTERN.test(ent.name)) await fs.unlink(join(d, ent.name));
    }
  }
  // 找出需要寫入者（內容相同則略過，不碰檔案）
  /** @type {{ path: string, bytes: Buffer }[]} */
  const changed = [];
  /** @type {string[]} */
  const unchanged = [];
  for (const f of plan) {
    let cur = null;
    try {
      cur = await fs.readFile(f.path);
    } catch (e) {
      if (!isEnoent(e)) throw e;
    }
    if (cur && Buffer.compare(cur, f.bytes) === 0) unchanged.push(f.path);
    else changed.push(f);
  }
  // (a) 寫暫存檔，(b) 讀回驗證
  for (const f of changed) {
    await fs.mkdir(dirname(f.path), { recursive: true });
    const tmp = tmpPathFor(f.path);
    await fs.writeFile(tmp, f.bytes, { flag: 'wx' });
    const back = await fs.readFile(tmp);
    if (sha256Hex(back) !== sha256Hex(f.bytes)) throw new ExitError(EXIT_FINDING, '暫存檔讀回雜湊不符');
    if (validate) validate(f.path, back);
  }
  // (c) 依固定順序 rename
  /** @type {string[]} */
  const written = [];
  if (faultAfterRenames === 0 && changed.length > 0) throw new ExitError(EXIT_FAULT, '測試注入：第 0 次 rename 後中斷');
  for (const f of changed) {
    await fs.rename(tmpPathFor(f.path), f.path);
    written.push(f.path);
    if (faultAfterRenames !== null && written.length === faultAfterRenames && written.length < changed.length) {
      throw new ExitError(EXIT_FAULT, `測試注入：第 ${faultAfterRenames} 次 rename 後中斷`);
    }
  }
  return { written, unchanged };
}

export { isAbsolute };
