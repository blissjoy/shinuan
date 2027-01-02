#!/usr/bin/env node
// 拾暖完整性守門腳本（零外部依賴 Node ESM）。
//
// 檢查項目：
//   (a) 根目錄 .gitignore 必含 `/docs/PO-step-by-step/` 排除規則。
//       本腳本只讀取 .gitignore 文字，絕不進入、列舉或掃描 docs/PO-step-by-step/。
//   (b) packages/game-core 內零禁用 API：
//       window、document、fs、path、process、Date.now、Math.random、getTimezoneOffset、react、fetch，
//       以及獨立識別字 globalThis／global（含別名與計算式存取）與任何動態 import(...) 呼叫（SHINUAN-S1-02C N-01、R2 NB-01）。
//       字串與樣板字面值（含 `${...}` 內嵌表達式）一律原樣納入掃描，不剝除。
//   (b2) packages/game-core/package.json 不得宣告外部 runtime 依賴：dependencies／peerDependencies／
//       optionalDependencies 僅允許內部契約 `@shinuan/contracts`（且須為 `workspace:` 連結）（SHINUAN-S1-02C N-01）。
//   (b3)～(b6) packages/motion-physics（#324）：src 零禁用 API；import 僅允許套件 src 內相對路徑與 @shinuan/contracts；
//       runtime 依賴僅 @shinuan/contracts、exports 恰為 . 與 ./orchestration；缺目錄／package.json 即失敗；game-core 不得 import motion-physics。
//   (b7) 資產登錄列出的側面圖檔都必須存在（#292）；清單直接取自登錄，不另列檔名。
//   (b8) `.riv` 必備的 9 張嘴線與閉眼線圖檔都必須存在（#395）。
//   (c) Master PRD 標題必為 `Master PRD v2.1.45`，且檔案為 UTF-8 無 BOM。
//
// 限制：本腳本為零依賴之字串／正規表示式掃描，非 TypeScript AST 分析；誤判方向設計為「多報」而非漏報。
//   self／eval／Function 與 x.Date／x['Math'] 等經物件取得內建之寫法亦一律違規（R1 P1）。
//   Date／Math 僅允許 `new Date(<args>)`、`Date.UTC`、`Math.<非 random 成員>`；其餘裸用（別名、解構、計算式存取、
//   無參數 new Date()、getHours 等主機時區方法）一律視為違規（SHINUAN-BUG-QA-P1-01 M1-01～M1-03）。
//   反射入口 getPrototypeOf、setPrototypeOf、getOwnPropertyDescriptor(s)、__proto__、defineProperty 一律違規（含 `.` 前綴成員存取；PO D3）。
//
// 威脅模型（PO D3，2026-12-06，作為後續審查判準）：
//   - 本守門的用途，是防止開發者或 Agent「意外或直接」使用禁用 API 的靜態護欄。
//   - 它不保證能防住刻意以字串拼接、動態索引或反射組合的程式碼；這類情況由 Code Review 與獨立 QA 把關。
//   - PO 接受這項剩餘風險。測試期執行期護欄（替換 Date.now／Math.random 為拋錯版本）另開 Issue 處理，不在本檔範圍。
//
// 用法：node scripts/check-shinuan-integrity.mjs [repoRoot]
// 全部通過退出碼 0；任一失敗退出碼 1。

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REQUIRED_GITIGNORE_RULE = '/docs/PO-step-by-step/';
export const PROTECTED_DIR_SEGMENTS = Object.freeze(['docs', 'PO-step-by-step']);
export const GAME_CORE_DIR = join('packages', 'game-core');
export const PRD_RELATIVE_PATH = join('docs', 'PRD', 'AI_虛擬桌寵專案規格與需求書 (Master PRD).md');
export const REQUIRED_PRD_VERSION = 'v2.1.45';

const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.mts', '.cts', '.js', '.jsx', '.mjs', '.cjs']);
const SKIPPED_DIR_NAMES = new Set(['node_modules', 'dist', 'coverage', '.turbo']);

// 禁用模組（import / require / 動態 import 的模組指定字串）
const FORBIDDEN_MODULE_PATTERN =
  /^(?:node:)?(?:fs|path)(?:\/.*)?$|^(?:react|react-dom|react-native)(?:\/.*)?$|^@types\/react(?:\/.*)?$/;

// 禁用識別字／API（於移除註解後的原始碼中比對）
const FORBIDDEN_TOKEN_RULES = Object.freeze([
  { name: 'window', pattern: /(?<![\w$])window(?![\w$])/ },
  { name: 'document', pattern: /(?<![\w$])document(?![\w$])/ },
  { name: 'process', pattern: /(?<![\w$])process(?![\w$])/ },
  { name: 'Date.now', pattern: /(?<![\w$])Date\s*\.\s*now(?![\w$])/ },
  { name: 'Math.random', pattern: /(?<![\w$])Math\s*\.\s*random(?![\w$])/ },
  { name: 'getTimezoneOffset', pattern: /(?<![\w$])getTimezoneOffset(?![\w$])/ },
  { name: 'fetch', pattern: /(?<![\w$])fetch(?![\w$])/ },
  // 全域物件識別字一律禁止（含 globalThis['win' + 'dow']、const g = globalThis; g[key] 等別名繞過；
  // 屬性名 obj.global 不受影響）（N-01；S1-02C R2 NB-01）
  { name: 'globalThis/global', pattern: /(?<![\w$.])(?:globalThis|global)(?![\w$])/ },
  // 其他全域入口：self（Worker／瀏覽器）、eval 與 Function 建構式（可取回全域物件）一律禁止（R1 P1）
  { name: 'global-entry:self', pattern: /(?<![\w$.])self(?![\w$])/ },
  { name: 'global-entry:eval', pattern: /(?<![\w$.])eval(?![\w$])/ },
  { name: 'global-entry:Function', pattern: /(?<![\w$.])Function(?![\w$])/ },
  // Reflect 可取回內建物件（Reflect.get(...)）；成員名 x.Reflect 不在此列（R1 修正補強）
  { name: 'global-entry:Reflect', pattern: /(?<![\w$.])Reflect(?![\w$])/ },
  // 原型／屬性描述子反射入口（PO D3；ChatGPT R2）：含 Object.getPrototypeOf 等 `.` 前綴成員存取，
  // 以及 `__proto__`、defineProperty；可組合出取回 Function 建構式與全域物件之路徑。
  { name: 'reflection:getPrototypeOf', pattern: /(?<![\w$])getPrototypeOf(?![\w$])/ },
  { name: 'reflection:setPrototypeOf', pattern: /(?<![\w$])setPrototypeOf(?![\w$])/ },
  { name: 'reflection:getOwnPropertyDescriptor', pattern: /(?<![\w$])getOwnPropertyDescriptor(?![\w$])/ },
  { name: 'reflection:getOwnPropertyDescriptors', pattern: /(?<![\w$])getOwnPropertyDescriptors(?![\w$])/ },
  // 前綴限定為 `.`、空白或程式碼分隔符號；緊鄰引號或全形標點之字串文字內 '__proto__'（陣列元素、說明文字）不在此列。
  // x['__proto__'] 計算式存取由 scanIntrinsicBypasses 攔截。
  { name: 'reflection:__proto__', pattern: /(?<=^|[.\s{,;=(:[!?&|])__proto__(?![\w$'"`])/ },
  { name: 'reflection:defineProperty', pattern: /(?<![\w$])defineProperty(?![\w$])/ },
  // 任何動態 import(...)（含非字面值或組合式模組指定），一律視為違規（N-01）
  { name: 'dynamic-import', pattern: /(?<![\w$.])import\s*\(/ },
]);

/** game-core 唯一允許之 runtime 依賴（內部契約，須為 workspace 連結；N-01）。 */
export const GAME_CORE_ALLOWED_RUNTIME_DEPENDENCIES = Object.freeze(['@shinuan/contracts']);
const RUNTIME_DEPENDENCY_FIELDS = Object.freeze(['dependencies', 'peerDependencies', 'optionalDependencies']);

const MODULE_SPECIFIER_PATTERNS = Object.freeze([
  /\bfrom\s*(['"])([^'"]+)\1/g,
  /\bimport\s*(['"])([^'"]+)\1/g,
  /\bimport\s*\(\s*(['"])([^'"]+)\1\s*\)/g,
  /\brequire\s*\(\s*(['"])([^'"]+)\1\s*\)/g,
]);

// ---------------------------------------------------------------------------
// (a) .gitignore
// ---------------------------------------------------------------------------

/**
 * @param {string} gitignoreText
 * @returns {boolean}
 */
export function gitignoreHasProtectedRule(gitignoreText) {
  return String(gitignoreText)
    .split(/\r?\n/)
    .some((line) => line.trim() === REQUIRED_GITIGNORE_RULE);
}

// ---------------------------------------------------------------------------
// (b) Game Core 禁用 API
// ---------------------------------------------------------------------------

/**
 * 以空白取代 JS/TS 註解（保留換行以維持行號），字串與樣板字面值原樣保留。
 * 註：簡易狀態機，不處理正規表示式字面值中的引號或斜線；誤判方向為「多報」而非漏報。
 * @param {string} source
 * @returns {string}
 */
export function stripComments(source) {
  let out = '';
  let i = 0;
  const n = source.length;
  /** @type {null | '"' | "'" | '`'} */
  let quote = null;
  while (i < n) {
    const ch = source[i];
    const next = source[i + 1];
    if (quote !== null) {
      out += ch;
      if (ch === '\\' && i + 1 < n) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
      out += ch;
      i += 1;
      continue;
    }
    if (ch === '/' && next === '/') {
      while (i < n && source[i] !== '\n') {
        out += ' ';
        i += 1;
      }
      continue;
    }
    if (ch === '/' && next === '*') {
      out += '  ';
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
        out += source[i] === '\n' ? '\n' : ' ';
        i += 1;
      }
      if (i < n) {
        out += '  ';
        i += 2;
      }
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

// SHINUAN-BUG-QA-P1-01（M1-01～M1-03）：跨行／計算式／別名繞過之補強規則。
// 因 typescript@7 之公開套件不提供穩定的同步 JS AST API，且本腳本須維持零外部依賴，
// 此處以「整份（已去註解）原始碼文字」之詞法規則實作，方向仍為「多報」而非漏報。
const HOST_TIMEZONE_METHOD_PATTERN =
  /(?<![\w$])(?:get(?:Hours|Minutes|Seconds|Milliseconds|Day|Date|Month|FullYear|Year)|set(?:Hours|Minutes|Seconds|Milliseconds|Date|Month|FullYear|Year)|toLocale(?:Date|Time)?String|toDateString|toTimeString)\s*\(/g;

// 其後的 `[` 屬陣列字面值而非成員存取之關鍵字
const NON_ACCESS_KEYWORDS = new Set(['of', 'in', 'return', 'typeof', 'void', 'yield', 'await', 'case', 'else', 'do', 'throw', 'new', 'delete', 'instanceof']);

function lineOfIndex(text, index) {
  let line = 1;
  for (let i = 0; i < index; i += 1) if (text.charCodeAt(i) === 10) line += 1;
  return line;
}

/**
 * 整份文字層級之補強掃描：計算式存取、Date／Math 別名、主機時區 API、無參數 new Date()。
 * Date／Math 僅允許 `new Date(<args>)`、`Date.UTC`、`Math.<非 random 的具名成員>`。
 * @param {string} text 已移除註解之原始碼
 * @returns {{ line: number, rule: string, text: string }[]}
 */
function scanIntrinsicBypasses(text) {
  const findings = [];
  const lines = text.split(/\r?\n/);
  const add = (index, rule) => {
    const line = lineOfIndex(text, index);
    findings.push({ line, rule, text: (lines[line - 1] ?? '').trim() });
  };
  // 計算式存取：Date[...]、Math?.[...]（M1-01）
  for (const m of text.matchAll(/(?<![\w$.])(?:Date|Math)\s*(?:\?\.\s*)?\[/g)) add(m.index, 'computed-intrinsic-access');
  // 經由任意物件取得內建：x.Date、x?.Math、跨行 .Date、x['Date']、x[`Math`]（R1 P1；self／globalThis 等入口另受禁用）
  for (const m of text.matchAll(/\.\s*(?:Date|Math)(?![\w$])/g)) add(m.index, 'member-intrinsic-access');
  for (const m of text.matchAll(/\[\s*(['"`])\s*(?:Date|Math)\s*\1\s*\]/g)) add(m.index, 'member-intrinsic-access');
  // 原型鏈取回 Function 建構式／全域：x.constructor、x?.constructor、跨行 .constructor（R1 修正補強）
  // class 的 constructor( 宣告前無 `.`，不受影響。
  for (const m of text.matchAll(/\.\s*constructor(?![\w$])/g)) add(m.index, 'prototype-constructor-access');
  // 計算式 x['constructor']：僅在識別字、`)`、`]` 之後（排除 of／return 等關鍵字後之陣列字面值）才視為存取
  for (const m of text.matchAll(/([\w$)\]]+)\s*(?:\?\.\s*)?\[\s*(['"`])constructor\2\s*\]/g)) {
    if (NON_ACCESS_KEYWORDS.has(m[1])) continue;
    add(m.index, 'prototype-constructor-access');
  }
  // 計算式 x['__proto__']（規則同上，排除關鍵字後之陣列字面值）（PO D3）
  for (const m of text.matchAll(/([\w$)\]]+)\s*(?:\?\.\s*)?\[\s*(['"`])__proto__\2\s*\]/g)) {
    if (NON_ACCESS_KEYWORDS.has(m[1])) continue;
    add(m.index, 'reflection-proto-access');
  }
  // 主機時區方法（M1-02）
  for (const m of text.matchAll(HOST_TIMEZONE_METHOD_PATTERN)) add(m.index, 'host-timezone-api');
  // 無參數 new Date()／new Date（M1-02）
  for (const m of text.matchAll(/(?<![\w$.])new\s+Date\s*\(\s*\)/g)) add(m.index, 'new-Date-without-args');
  for (const m of text.matchAll(/(?<![\w$.])new\s+Date(?![\w$])(?!\s*\()/g)) add(m.index, 'new-Date-without-args');
  // Date 別名／裸用（M1-03）
  for (const m of text.matchAll(/(?<![\w$.])Date(?![\w$])/g)) {
    const before = text.slice(0, m.index);
    const after = text.slice(m.index + 4);
    if (/(?<![\w$.])new\s+$/.test(before)) continue; // new Date(...) 形式由上方規則把關
    if (/^\s*\.\s*UTC(?![\w$])/.test(after)) continue;
    if (/^[ \t]*\.[ \t]*now(?![\w$])/.test(after)) continue; // 同行 Date.now 已由 Date.now 規則回報
    add(m.index, 'Date-alias-or-unsafe-use');
  }
  // Math 別名／裸用（M1-03）
  for (const m of text.matchAll(/(?<![\w$.])Math(?![\w$])/g)) {
    const member = /^\s*\.\s*([A-Za-z_$][\w$]*)/.exec(text.slice(m.index + 4));
    if (member && member[1] !== 'random') continue;
    if (/^[ \t]*\.[ \t]*random(?![\w$])/.test(text.slice(m.index + 4))) continue; // 同行 Math.random 已由 Math.random 規則回報
    add(m.index, 'Math-alias-or-unsafe-use');
  }
  return findings;
}

/**
 * 掃描單一原始碼字串中的禁用 API。
 * @param {string} source
 * @returns {{ line: number, rule: string, text: string }[]}
 */
export function scanSourceForForbiddenApis(source) {
  const findings = [];
  const stripped = stripComments(String(source));
  const lines = stripped.split(/\r?\n/);
  lines.forEach((lineText, index) => {
    for (const { name, pattern } of FORBIDDEN_TOKEN_RULES) {
      if (pattern.test(lineText)) {
        findings.push({ line: index + 1, rule: name, text: lineText.trim() });
      }
    }
    for (const specPattern of MODULE_SPECIFIER_PATTERNS) {
      specPattern.lastIndex = 0;
      let match;
      while ((match = specPattern.exec(lineText)) !== null) {
        const specifier = match[2] ?? '';
        if (FORBIDDEN_MODULE_PATTERN.test(specifier)) {
          findings.push({ line: index + 1, rule: `module:${specifier}`, text: lineText.trim() });
        }
      }
    }
  });
  findings.push(...scanIntrinsicBypasses(stripped));
  return findings;
}

/**
 * 檢查 game-core package.json 文字之 runtime 依賴宣告（N-01）。
 * @param {string} packageJsonText
 * @returns {string[]} 錯誤訊息（空陣列代表通過）
 */
export function checkGameCoreRuntimeDependencies(packageJsonText) {
  return checkRuntimeDependencies(packageJsonText, 'packages/game-core/package.json', GAME_CORE_ALLOWED_RUNTIME_DEPENDENCIES);
}

/**
 * 泛化之 runtime 依賴檢查（#324 b5）：僅允許 allowed 內之內部套件，且須為 workspace: 連結。
 * @param {string} packageJsonText
 * @param {string} label package.json 之相對路徑（僅用於錯誤訊息）
 * @param {readonly string[]} allowed
 * @returns {string[]} 錯誤訊息（空陣列代表通過）
 */
export function checkRuntimeDependencies(packageJsonText, label, allowed) {
  let pkg;
  try {
    pkg = JSON.parse(String(packageJsonText));
  } catch {
    return [`${label} is not valid JSON.`];
  }
  if (typeof pkg !== 'object' || pkg === null || Array.isArray(pkg)) {
    return [`${label} must be a JSON object.`];
  }
  const errors = [];
  for (const field of RUNTIME_DEPENDENCY_FIELDS) {
    if (!Object.hasOwn(pkg, field)) continue;
    const deps = pkg[field];
    if (typeof deps !== 'object' || deps === null || Array.isArray(deps)) {
      errors.push(`${field} must be an object.`);
      continue;
    }
    for (const [name, spec] of Object.entries(deps)) {
      if (!allowed.includes(name)) {
        errors.push(`${field} declares forbidden runtime dependency "${name}" (only internal ${allowed.join(', ')} allowed).`);
      } else if (typeof spec !== 'string' || !spec.startsWith('workspace:')) {
        errors.push(`${field}["${name}"] must be a workspace: link (got ${JSON.stringify(spec)}).`);
      }
    }
  }
  return errors;
}

/**
 * 判斷路徑是否落在受保護目錄 docs/PO-step-by-step 之內（相對 repoRoot）。
 * @param {string} repoRoot
 * @param {string} target
 */
export function isInsideProtectedDir(repoRoot, target) {
  const rel = relative(resolve(repoRoot), resolve(target)).split(sep).join('/');
  return rel === PROTECTED_DIR_SEGMENTS.join('/') || rel.startsWith(`${PROTECTED_DIR_SEGMENTS.join('/')}/`);
}

/**
 * 遞迴列出 dir 內原始碼檔案（略過 node_modules 等；拒絕進入受保護目錄）。
 * @param {string} repoRoot
 * @param {string} dir
 * @returns {string[]}
 */
function listSourceFiles(repoRoot, dir) {
  if (isInsideProtectedDir(repoRoot, dir)) {
    throw new Error('Refusing to scan protected directory docs/PO-step-by-step/');
  }
  const files = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      if (SKIPPED_DIR_NAMES.has(entry.name)) continue;
      files.push(...listSourceFiles(repoRoot, full));
    } else if (entry.isFile()) {
      const dot = entry.name.lastIndexOf('.');
      const ext = dot >= 0 ? entry.name.slice(dot) : '';
      if (SOURCE_EXTENSIONS.has(ext)) files.push(full);
    }
  }
  return files;
}

// ---------------------------------------------------------------------------
// (c) Master PRD 版本與編碼
// ---------------------------------------------------------------------------

/**
 * @param {Uint8Array} bytes
 * @returns {string[]} 錯誤訊息（空陣列代表通過）
 */
export function checkPrdBytes(bytes) {
  const errors = [];
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    errors.push('Master PRD has a UTF-8 BOM (must be UTF-8 without BOM).');
  }
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    errors.push('Master PRD is not valid UTF-8.');
    return errors;
  }
  const title = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .find((line) => line.trim() !== '');
  const escapedVersion = REQUIRED_PRD_VERSION.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const titlePattern = new RegExp(`^#\\s.*Master PRD ${escapedVersion}(?![0-9.])`);
  if (title === undefined || !titlePattern.test(title)) {
    errors.push(
      `Master PRD title must contain "Master PRD ${REQUIRED_PRD_VERSION}" (found: ${JSON.stringify(title ?? '')}).`,
    );
  }
  return errors;
}

// ---------------------------------------------------------------------------
// 彙整
// ---------------------------------------------------------------------------

/**
 * @param {string} repoRoot
 * @returns {{ check: string, ok: boolean, details: string[] }[]}
 */
export function runIntegrityCheck(repoRoot) {
  const results = [];

  // (a)
  const gitignorePath = join(repoRoot, '.gitignore');
  if (!existsSync(gitignorePath)) {
    results.push({ check: 'gitignore', ok: false, details: ['.gitignore not found at repo root.'] });
  } else {
    const ok = gitignoreHasProtectedRule(readFileSync(gitignorePath, 'utf8'));
    results.push({
      check: 'gitignore',
      ok,
      details: ok ? [] : [`.gitignore must contain the line "${REQUIRED_GITIGNORE_RULE}".`],
    });
  }

  // (b)
  const gameCoreDir = join(repoRoot, GAME_CORE_DIR);
  if (!existsSync(gameCoreDir) || !statSync(gameCoreDir).isDirectory()) {
    results.push({ check: 'game-core-purity', ok: false, details: [`${GAME_CORE_DIR} not found.`] });
  } else {
    const details = [];
    for (const file of listSourceFiles(repoRoot, gameCoreDir)) {
      for (const f of scanSourceForForbiddenApis(readFileSync(file, 'utf8'))) {
        const rel = relative(repoRoot, file).split(sep).join('/');
        details.push(`${rel}:${f.line} [${f.rule}] ${f.text}`);
      }
    }
    results.push({ check: 'game-core-purity', ok: details.length === 0, details });
  }

  // (b2)
  const gameCorePackageJson = join(repoRoot, GAME_CORE_DIR, 'package.json');
  if (!existsSync(gameCorePackageJson)) {
    results.push({ check: 'game-core-runtime-deps', ok: false, details: [`${GAME_CORE_DIR}/package.json not found.`] });
  } else {
    const details = checkGameCoreRuntimeDependencies(readFileSync(gameCorePackageJson, 'utf8'));
    results.push({ check: 'game-core-runtime-deps', ok: details.length === 0, details });
  }

  // (c)
  const prdPath = join(repoRoot, PRD_RELATIVE_PATH);
  if (!existsSync(prdPath)) {
    results.push({ check: 'master-prd', ok: false, details: [`${PRD_RELATIVE_PATH} not found.`] });
  } else {
    const details = checkPrdBytes(readFileSync(prdPath));
    results.push({ check: 'master-prd', ok: details.length === 0, details });
  }

  return results;
}

// ---------------------------------------------------------------------------
// (b3)～(b6) packages/motion-physics 守門（#324，D-263-45；設計稿 §7）
// ---------------------------------------------------------------------------

export const MOTION_PHYSICS_DIR = join('packages', 'motion-physics');
export const MOTION_PHYSICS_ALLOWED_RUNTIME_DEPENDENCIES = Object.freeze(['@shinuan/contracts']);
export const MOTION_PHYSICS_EXPECTED_EXPORT_KEYS = Object.freeze(['.', './orchestration']);

const CONTRACTS_SPECIFIER_PATTERN = /^@shinuan\/contracts(\/|$)/;
const MOTION_PHYSICS_SPECIFIER_PATTERN = /^@shinuan\/motion-physics(\/|$)/;

/**
 * 取出原始碼中所有 import／export-from／動態 import／require 之指定字串（先剝除註解；多報不漏報）。
 * @param {string} source
 * @returns {{ line: number, specifier: string }[]}
 */
export function collectModuleSpecifiers(source) {
  const found = [];
  // 對整份文字比對（\s 可跨行），使 from／import( 與字串分行的寫法也能擷取；行號取比對起點所在行。
  const text = stripComments(String(source));
  for (const specPattern of MODULE_SPECIFIER_PATTERNS) {
    specPattern.lastIndex = 0;
    let match;
    while ((match = specPattern.exec(text)) !== null) {
      const line = text.slice(0, match.index).split(/\r?\n/).length;
      found.push({ line, specifier: match[2] ?? '' });
    }
  }
  found.sort((x, y) => x.line - y.line);
  return found;
}

function isInsideDir(dir, target) {
  const rel = relative(resolve(dir), resolve(target));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

/**
 * (b3) 掃描 repoRoot/relDir 內全部原始碼之禁用 API（沿用 game-core 全部規則；目錄缺失即失敗）。
 * @param {string} repoRoot
 * @param {string} relDir
 * @param {string} checkName
 */
export function scanDirForForbiddenApis(repoRoot, relDir, checkName) {
  const dir = join(repoRoot, relDir);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    return { check: checkName, ok: false, details: [`${relDir} not found.`] };
  }
  const details = [];
  for (const file of listSourceFiles(repoRoot, dir)) {
    for (const f of scanSourceForForbiddenApis(readFileSync(file, 'utf8'))) {
      details.push(`${relative(repoRoot, file).split(sep).join('/')}:${f.line} [${f.rule}] ${f.text}`);
    }
  }
  return { check: checkName, ok: details.length === 0, details };
}

/**
 * (b4) 單一檔案之 import 白名單檢查。
 * @param {string} source
 * @param {string} filePath 檔案絕對路徑
 * @param {string} srcDir packages/motion-physics/src 絕對路徑
 * @returns {string[]} 違規描述（不含檔名前綴）
 */
export function checkMotionPhysicsImports(source, filePath, srcDir) {
  const errors = [];
  const orchestrationDir = join(srcDir, 'orchestration');
  const inOrchestration = isInsideDir(orchestrationDir, filePath);
  for (const { line, specifier } of collectModuleSpecifiers(source)) {
    if (CONTRACTS_SPECIFIER_PATTERN.test(specifier)) continue;
    if (specifier.startsWith('./') || specifier.startsWith('../') || specifier === '.' || specifier === '..') {
      const target = resolve(dirname(filePath), specifier);
      if (!isInsideDir(srcDir, target)) {
        errors.push(`${line} [import-escapes-package-src] "${specifier}"`);
      } else if (!inOrchestration && isInsideDir(orchestrationDir, target)) {
        errors.push(`${line} [main-entry-imports-orchestration] "${specifier}"`);
      }
      continue;
    }
    errors.push(`${line} [forbidden-import] "${specifier}" (only relative paths inside src and @shinuan/contracts allowed)`);
  }
  return errors;
}

/**
 * (b5) exports 須恰為 . 與 ./orchestration（JSON 無效另由 checkRuntimeDependencies 回報）。
 * @param {string} packageJsonText
 * @returns {string[]}
 */
export function checkMotionPhysicsExports(packageJsonText) {
  let pkg;
  try {
    pkg = JSON.parse(String(packageJsonText));
  } catch {
    return [];
  }
  const exp = typeof pkg === 'object' && pkg !== null ? pkg.exports : undefined;
  const expected = [...MOTION_PHYSICS_EXPECTED_EXPORT_KEYS].sort();
  if (typeof exp !== 'object' || exp === null || Array.isArray(exp)) {
    return [`exports must be an object with exactly ${expected.join(', ')}.`];
  }
  const keys = Object.keys(exp).sort();
  return keys.length === expected.length && keys.every((k, i) => k === expected[i])
    ? []
    : [`exports keys must be exactly ${expected.join(', ')} (got ${keys.join(', ') || 'none'}).`];
}

/**
 * game-core 反向規則：不得 import @shinuan/motion-physics（含相對路徑進入 packages/motion-physics）。
 * @param {string} source
 * @param {string} filePath
 * @param {string} motionPhysicsDir packages/motion-physics 絕對路徑
 * @returns {string[]}
 */
export function checkGameCoreNoMotionPhysics(source, filePath, motionPhysicsDir) {
  const errors = [];
  for (const { line, specifier } of collectModuleSpecifiers(source)) {
    const relativeHit =
      (specifier.startsWith('.') && isInsideDir(motionPhysicsDir, resolve(dirname(filePath), specifier))) ||
      /(^|\/)motion-physics(\/|$)/.test(specifier);
    if (MOTION_PHYSICS_SPECIFIER_PATTERN.test(specifier) || relativeHit) {
      errors.push(`${line} [game-core-imports-motion-physics] "${specifier}"`);
    }
  }
  return errors;
}

/**
 * (b3)～(b6) 與 game-core 反向規則。缺目錄或 package.json 一律失敗（fail-closed）。
 * 與 runIntegrityCheck 分開匯出，使既有 4 項結果與其測試夾具不受影響；CLI 兩者皆執行。
 * @param {string} repoRoot
 * @returns {{ check: string, ok: boolean, details: string[] }[]}
 */
export function runMotionPhysicsChecks(repoRoot) {
  const results = [];
  const mpDir = join(repoRoot, MOTION_PHYSICS_DIR);
  const mpRel = MOTION_PHYSICS_DIR.split(sep).join('/');
  const srcDir = join(mpDir, 'src');
  const pkgPath = join(mpDir, 'package.json');
  const toRel = (file) => relative(repoRoot, file).split(sep).join('/');
  const srcExists = existsSync(srcDir) && statSync(srcDir).isDirectory();

  // (b3) 純度（含 (b6) 目錄缺失 fail-closed）
  results.push(scanDirForForbiddenApis(repoRoot, `${mpRel}/src`, 'motion-physics-purity'));

  // (b4) import 白名單
  if (!srcExists) {
    results.push({ check: 'motion-physics-imports', ok: false, details: [`${mpRel}/src not found.`] });
  } else {
    const details = [];
    for (const file of listSourceFiles(repoRoot, srcDir)) {
      for (const e of checkMotionPhysicsImports(readFileSync(file, 'utf8'), file, srcDir)) {
        details.push(`${toRel(file)}:${e}`);
      }
    }
    results.push({ check: 'motion-physics-imports', ok: details.length === 0, details });
  }

  // (b5) runtime 依賴 + exports（(b6) package.json 缺失 fail-closed）
  if (!existsSync(pkgPath)) {
    results.push({ check: 'motion-physics-runtime-deps', ok: false, details: [`${mpRel}/package.json not found.`] });
  } else {
    const text = readFileSync(pkgPath, 'utf8');
    const details = [
      ...checkRuntimeDependencies(text, `${mpRel}/package.json`, MOTION_PHYSICS_ALLOWED_RUNTIME_DEPENDENCIES),
      ...checkMotionPhysicsExports(text),
    ];
    results.push({ check: 'motion-physics-runtime-deps', ok: details.length === 0, details });
  }

  // game-core 反向規則
  const gameCoreDir = join(repoRoot, GAME_CORE_DIR);
  if (!existsSync(gameCoreDir) || !statSync(gameCoreDir).isDirectory()) {
    results.push({ check: 'game-core-no-motion-physics', ok: false, details: [`${GAME_CORE_DIR} not found.`] });
  } else {
    const details = [];
    for (const file of listSourceFiles(repoRoot, gameCoreDir)) {
      for (const e of checkGameCoreNoMotionPhysics(readFileSync(file, 'utf8'), file, mpDir)) {
        details.push(`${toRel(file)}:${e}`);
      }
    }
    const gcPkg = join(gameCoreDir, 'package.json');
    if (existsSync(gcPkg) && /@shinuan\/motion-physics/.test(readFileSync(gcPkg, 'utf8'))) {
      details.push('packages/game-core/package.json references @shinuan/motion-physics.');
    }
    results.push({ check: 'game-core-no-motion-physics', ok: details.length === 0, details });
  }

  return results;
}

// ---------------------------------------------------------------------------
// (b7) Kotlin L2 純淨度（#324 PR-2 批 4，D-263-52 P-7）
// ---------------------------------------------------------------------------

export const KOTLIN_MOTION_DIR = join('apps', 'android-vertical-slice', 'android', 'app', 'src', 'main', 'java', 'com', 'shinuan', 'vslice', 'overlay', 'motion');

/** Kotlin L2 禁用清單（與 PR-2 批 2 驗收同一份）：不得依賴 Kotlin 內建亂數、Android 平台或系統時鐘。 */
export const KOTLIN_MOTION_FORBIDDEN = [
  { name: 'kotlin.random', pattern: /\bkotlin\s*\.\s*random\b/ },
  { name: 'android.', pattern: /\bandroid\s*\./ },
  { name: 'System.currentTimeMillis', pattern: /\bSystem\s*\.\s*currentTimeMillis\b/ },
  { name: 'System.nanoTime', pattern: /\bSystem\s*\.\s*nanoTime\b/ },
  { name: 'SystemClock', pattern: /\bSystemClock\b/ },
  { name: 'Math.random', pattern: /\bMath\s*\.\s*random\b/ },
  { name: 'java.util.Random', pattern: /\bjava\s*\.\s*util\s*\.\s*Random\b/ },
  { name: 'ThreadLocalRandom', pattern: /\bThreadLocalRandom\b/ },
  { name: 'java.time.', pattern: /\bjava\s*\.\s*time\s*\./ }, // 涵蓋 Instant.now()、Clock 等系統時鐘
];

/**
 * 掃描單一 Kotlin 原始碼字串：不去除註解、不辨識字串，逐行直接比對原始內容（fail-closed，D-263-54）。
 * 註解或字串中出現禁用字一樣攔截；這是刻意取捨，以免字串／註解辨識的邊界情況造成漏報
 * （#334 Codex R1～R3 三次退回皆屬此類）。
 * @param {string} source
 * @returns {{ line: number, rule: string, text: string }[]}
 */
export function scanKotlinMotionSource(source) {
  const text = String(source);
  const findings = [];
  text.split(/\r?\n/).forEach((lineText, index) => {
    for (const { name, pattern } of KOTLIN_MOTION_FORBIDDEN) {
      if (pattern.test(lineText)) findings.push({ line: index + 1, rule: name, text: lineText.trim() });
    }
  });
  return findings;
}

/**
 * (b7) 掃描 `overlay/motion/**` 內全部 .kt；目錄缺失 fail-closed。
 * @param {string} repoRoot
 * @returns {{ check: string, ok: boolean, details: string[] }}
 */
export function checkKotlinMotionPurity(repoRoot) {
  const check = 'motion-kotlin-purity';
  const rel = KOTLIN_MOTION_DIR.split(sep).join('/');
  const dir = join(repoRoot, KOTLIN_MOTION_DIR);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    return { check, ok: false, details: [`${rel} not found.`] };
  }
  const details = [];
  const walk = (d) => {
    if (isInsideProtectedDir(repoRoot, d)) throw new Error('Refusing to scan protected directory docs/PO-step-by-step/');
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile() && entry.name.endsWith('.kt')) {
        for (const f of scanKotlinMotionSource(readFileSync(full, 'utf8'))) {
          details.push(`${relative(repoRoot, full).split(sep).join('/')}:${f.line} [${f.rule}] ${f.text}`);
        }
      }
    }
  };
  walk(dir);
  return { check, ok: details.length === 0, details };
}

// ---------------------------------------------------------------------------
// (b8) 懸浮窗 Kotlin 不得含 L1 行為決策（#325 PR-2c 批 6，設計稿 §1.4、§10）
// ---------------------------------------------------------------------------

export const KOTLIN_OVERLAY_DIR = join('apps', 'android-vertical-slice', 'android', 'app', 'src', 'main', 'java', 'com', 'shinuan', 'vslice', 'overlay');

/** 內建亂數來源，以及已移到 App 端 Game Core 的 L1 規則識別字。L3 生命動畫使用注入的 `random()`，不在此列。 */
export const KOTLIN_OVERLAY_L1_FORBIDDEN = [
  { name: 'builtin-random', pattern: /\bkotlin\s*\.\s*random\b|\bjava\s*\.\s*util\s*\.\s*(Random|SplittableRandom)\b|\bMath\s*\.\s*random\s*\(|\b(ThreadLocalRandom|SecureRandom|SplittableRandom)\b|\bRandom\s*[.(]|\.\s*(random|randomOrNull|shuffled|shuffle)\s*\(/ },
  { name: 'nap-counter', pattern: /actionCount|sleepAfter/i },
  { name: 'sleep-transition', pattern: /\b(DROWSY|SLEEP|WAKING|SIDE_SLEEP|YAWN)(_[A-Z_]+)?\b|sideSleep/ },
  { name: 'loaf-sampling', pattern: /\bLOAF|loafYawn|\benterRest\b/ },
  { name: 'poke-window-cooldown', pattern: /\bHISS|\bPOKE_|pokeTimes|pokeCount|cooldown/i },
  { name: 'pet-and-double-tap', pattern: /\bPET(_[A-Z_]+)?\b|BELLY_ROLL|lastHeadTap|doubleTap|DoubleTap|DOUBLE_TAP|double_tap/ },
  { name: 'idle-weights', pattern: /chooseNextAction|idleWeight|actionWeight/i },
  { name: 'dwell-timer', pattern: /stateTimer|restTimer|restDuration|dwellMs|PLAY_POSE/i },
];

/**
 * 掃描單一 Kotlin 原始碼字串：逐行比對原始內容，不辨識註解與字串（同 scanKotlinMotionSource）。
 * @param {string} source
 * @returns {{ line: number, rule: string, text: string }[]}
 */
export function scanKotlinOverlayL1Source(source) {
  const findings = [];
  String(source).split(/\r?\n/).forEach((lineText, index) => {
    for (const { name, pattern } of KOTLIN_OVERLAY_L1_FORBIDDEN) {
      if (pattern.test(lineText)) findings.push({ line: index + 1, rule: name, text: lineText.trim() });
    }
  });
  return findings;
}

/**
 * (b8) 掃描 `overlay/**` 的 .kt（`motion/**` 由 (b7) 負責）；目錄缺失 fail-closed。
 * @param {string} repoRoot
 * @returns {{ check: string, ok: boolean, details: string[] }}
 */
export function checkOverlayKotlinNoL1(repoRoot) {
  const check = 'overlay-kotlin-no-l1';
  const dir = join(repoRoot, KOTLIN_OVERLAY_DIR);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) {
    return { check, ok: false, details: [`${KOTLIN_OVERLAY_DIR.split(sep).join('/')} not found.`] };
  }
  const motionDir = join(repoRoot, KOTLIN_MOTION_DIR);
  const details = [];
  const walk = (d) => {
    if (isInsideProtectedDir(repoRoot, d)) throw new Error('Refusing to scan protected directory docs/PO-step-by-step/');
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const full = join(d, entry.name);
      if (entry.isDirectory()) {
        if (full !== motionDir) walk(full);
      } else if (entry.isFile() && entry.name.endsWith('.kt')) {
        for (const f of scanKotlinOverlayL1Source(readFileSync(full, 'utf8'))) {
          details.push(`${relative(repoRoot, full).split(sep).join('/')}:${f.line} [${f.rule}] ${f.text}`);
        }
      }
    }
  };
  walk(dir);
  return { check, ok: details.length === 0, details };
}

// ---------------------------------------------------------------------------
// (d) .riv manifest SHA-256 核對（#120 R-3、ADR-004 P-10；fail-closed）
// ---------------------------------------------------------------------------

export const RIV_MANIFEST_RELATIVE_PATH = 'assets/rive/shinuan_cat_core.manifest.json';

/** `.riv` 必備的 9 張嘴線與閉眼線（#395），順序即 assetId 45..53，與 cat-compositor 的 FACE_LINE_SLOT_NAMES 相同。 */
export const FACE_LINE_FILES = Object.freeze(
  [
    ['exotic_flat_face', 'mouth_expr__smile__linework'],
    ['exotic_flat_face', 'mouth_expr__blep_tongue__linework'],
    ['exotic_flat_face', 'mouth_expr__eat_open__linework'],
    ['exotic_flat_face', 'mouth_expr__grumpy_frown__linework'],
    ['shared_variants', 'mouth_expr__hiss_angry__linework'],
    ['shared_variants', 'mouth_expr__yawn__linework'],
    ['exotic_flat_face', 'eyelid_expr__happy_squint__linework'],
    ['exotic_flat_face', 'eyelid_expr__sleep_closed__linework'],
    ['shared_variants', 'eyelid_expr__sleepy_half__linework'],
  ].map(([dir, name]) => Object.freeze({ name, file: `assets/cats/${dir}/${name}.png` })),
);

/**
 * 核對 9 張嘴線與閉眼線圖檔都存在，缺檔逐一列出（不丟例外）。
 * @param {string} repoRoot
 * @returns {{ check: string, ok: boolean, details: string[] }}
 */
export function checkFaceLineFiles(repoRoot) {
  const details = FACE_LINE_FILES.filter(({ file }) => !statSync(join(repoRoot, file), { throwIfNoEntry: false })?.isFile()).map(
    ({ file }) => `missing ${file}.`,
  );
  return { check: 'face line files exist (9 required)', ok: details.length === 0, details };
}

/**
 * 核對 `assets/rive/shinuan_cat_core.manifest.json` 與其對應的實體 `.riv`（`file`、`versionedFile`）：
 * manifest 必須存在且可解析；sha256 為 64 碼小寫十六進位；version 為 sha256 前 12 碼；
 * 兩個實體檔皆存在且 size／SHA-256 逐一相符；56 槽 assetId 為 1..56、uniqueName 為 `<name>-<assetId>`，assetId 45..53 依序為 FACE_LINE_FILES。
 * 任一不符一律失敗（fail-closed）。
 * @param {string} repoRoot
 * @returns {{ check: string, ok: boolean, details: string[] }}
 */
export function checkRivManifest(repoRoot) {
  const check = 'riv-manifest-sha256';
  const manifestPath = join(repoRoot, RIV_MANIFEST_RELATIVE_PATH);
  if (!existsSync(manifestPath)) {
    return { check, ok: false, details: [`${RIV_MANIFEST_RELATIVE_PATH} not found.`] };
  }
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  } catch (e) {
    return { check, ok: false, details: [`${RIV_MANIFEST_RELATIVE_PATH} is not valid JSON: ${e instanceof Error ? e.message : String(e)}`] };
  }
  const details = [];
  if (typeof manifest !== 'object' || manifest === null) {
    return { check, ok: false, details: ['manifest is not an object.'] };
  }
  if (typeof manifest.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(manifest.sha256)) {
    details.push('sha256 must be 64 lowercase hex characters.');
  }
  if (typeof manifest.size !== 'number' || !Number.isInteger(manifest.size) || manifest.size <= 0) {
    details.push('size must be a positive integer.');
  }
  if (typeof manifest.sha256 === 'string' && manifest.version !== manifest.sha256.slice(0, 12)) {
    details.push('version must equal the first 12 characters of sha256.');
  }
  if (manifest.file !== 'shinuan_cat_core.riv') details.push('file must be "shinuan_cat_core.riv".');
  if (manifest.versionedFile !== `shinuan_cat_core.${String(manifest.version)}.riv`) {
    details.push('versionedFile must be "shinuan_cat_core.<version>.riv".');
  }
  const slots = manifest.slots;
  if (!Array.isArray(slots) || slots.length !== 56) {
    details.push('slots must contain exactly 56 entries (17 base + 7 pose + 20 side + 9 face line + 3 groom slots; #252, #262, #292, #395).');
  } else {
    slots.forEach((s, i) => {
      if (!s || s.assetId !== i + 1 || s.uniqueName !== `${s.name}-${i + 1}`) {
        details.push(`slots[${i}] must have assetId ${i + 1} and uniqueName "<name>-${i + 1}".`);
      }
    });
    FACE_LINE_FILES.forEach(({ name }, i) => {
      if (slots[44 + i]?.name !== name) details.push(`slots[${44 + i}] must be ${name}.`);
    });
  }
  if (!Array.isArray(manifest.vmProperties) || manifest.vmProperties.length !== 14) {
    details.push('vmProperties must contain exactly 14 entries.');
  }
  if (details.length === 0) {
    for (const f of [manifest.file, manifest.versionedFile]) {
      const p = join(repoRoot, 'assets', 'rive', f);
      if (!existsSync(p)) {
        details.push(`${f} not found next to the manifest.`);
        continue;
      }
      const bytes = readFileSync(p);
      if (bytes.length !== manifest.size) details.push(`${f} size mismatch: manifest ${manifest.size}, actual ${bytes.length}.`);
      const actual = createHash('sha256').update(bytes).digest('hex');
      if (actual !== manifest.sha256) details.push(`${f} SHA-256 mismatch: manifest ${manifest.sha256}, actual ${actual}.`);
    }
  }
  return { check, ok: details.length === 0, details };
}

// ---------------------------------------------------------------------------
// (e) .riv 契約副本一致性（D-262-05）：generated manifest、rive-assets.ts、registry 與 manifest 同步
// ---------------------------------------------------------------------------

export const RIV_GENERATED_SPIKE_PATH = 'apps/android-rive-spike/src/rivManifest.generated.ts';
export const RIV_GENERATED_SLICE_PATH = 'apps/android-vertical-slice/src/rive-stage/rivManifest.generated.ts';
export const RIV_ASSETS_TS_PATH = 'apps/android-vertical-slice/src/rive-stage/rive-assets.ts';
export const RIV_REGISTRY_PATH = 'assets/registry/rive.registry.json';

/**
 * 核對 .riv 契約副本與 manifest 一致（純 Node，不呼叫子程序；不丟例外）：
 * a. 兩份 rivManifest.generated.ts 的 RIV_MANIFEST_SHA256／SIZE 等於 manifest 的 sha256／size；
 * b. 兩份 generated 檔自第一個 `export const RIV_MANIFEST_SHA256` 起逐字相同；
 * c. rive-assets.ts 的 require 版本號等於 manifest.version；
 * d. rive.registry.json 指向 versioned .riv 的項目 sha256／版本號與 manifest 一致。
 * @param {string} repoRoot
 * @returns {{ check: string, ok: boolean, details: string[] }}
 */
export function checkRivContractCopies(repoRoot) {
  const check = 'riv contract copies (generated/rive-assets/registry)';
  const details = [];
  const readText = (rel) => {
    const p = join(repoRoot, rel);
    if (!existsSync(p)) {
      details.push(`${rel} not found.`);
      return undefined;
    }
    try {
      return readFileSync(p, 'utf8');
    } catch (e) {
      details.push(`${rel} unreadable: ${e instanceof Error ? e.message : String(e)}`);
      return undefined;
    }
  };
  const readJson = (rel) => {
    const text = readText(rel);
    if (text === undefined) return undefined;
    try {
      return JSON.parse(text);
    } catch (e) {
      details.push(`${rel} is not valid JSON: ${e instanceof Error ? e.message : String(e)}`);
      return undefined;
    }
  };

  const manifest = readJson(RIV_MANIFEST_RELATIVE_PATH);
  if (manifest !== undefined && (typeof manifest !== 'object' || manifest === null)) {
    details.push(`${RIV_MANIFEST_RELATIVE_PATH} is not an object.`);
  }
  const mOk = manifest && typeof manifest === 'object' && typeof manifest.sha256 === 'string'
    && typeof manifest.version === 'string' && typeof manifest.size === 'number';
  if (manifest !== undefined && !mOk && details.length === 0) {
    details.push(`${RIV_MANIFEST_RELATIVE_PATH} lacks string sha256/version or numeric size.`);
  }

  const spike = readText(RIV_GENERATED_SPIKE_PATH);
  const slice = readText(RIV_GENERATED_SLICE_PATH);
  const marker = 'export const RIV_MANIFEST_SHA256';
  const bodies = {};
  for (const [rel, text] of [[RIV_GENERATED_SPIKE_PATH, spike], [RIV_GENERATED_SLICE_PATH, slice]]) {
    if (text === undefined) continue;
    const idx = text.indexOf(marker);
    if (idx < 0) {
      details.push(`${rel} has no "${marker}".`);
      continue;
    }
    bodies[rel] = text.slice(idx).replace(/\r\n/g, '\n');
    if (mOk) {
      const sha = /export const RIV_MANIFEST_SHA256\s*=\s*"([^"]*)"/.exec(text)?.[1];
      const size = /export const RIV_MANIFEST_SIZE\s*=\s*(\d+)/.exec(text)?.[1];
      if (sha !== manifest.sha256) details.push(`${rel} RIV_MANIFEST_SHA256 ${String(sha)} != manifest ${manifest.sha256}.`);
      if (size === undefined || Number(size) !== manifest.size) {
        details.push(`${rel} RIV_MANIFEST_SIZE ${String(size)} != manifest ${manifest.size}.`);
      }
    }
  }
  if (bodies[RIV_GENERATED_SPIKE_PATH] !== undefined && bodies[RIV_GENERATED_SLICE_PATH] !== undefined
    && bodies[RIV_GENERATED_SPIKE_PATH] !== bodies[RIV_GENERATED_SLICE_PATH]) {
    details.push(`${RIV_GENERATED_SPIKE_PATH} and ${RIV_GENERATED_SLICE_PATH} differ from "${marker}" onward.`);
  }

  const assetsTs = readText(RIV_ASSETS_TS_PATH);
  if (assetsTs !== undefined && mOk) {
    const versions = [...assetsTs.matchAll(/require\(\s*['"][^'"]*assets\/rive\/shinuan_cat_core\.([0-9a-f]+)\.riv['"]\s*\)/g)].map((m) => m[1]);
    if (versions.length === 0) details.push(`${RIV_ASSETS_TS_PATH} has no require() of shinuan_cat_core.<version>.riv.`);
    for (const v of versions) {
      if (v !== manifest.version) details.push(`${RIV_ASSETS_TS_PATH} requires version ${v} != manifest ${manifest.version}.`);
    }
  }

  const registry = readJson(RIV_REGISTRY_PATH);
  if (registry !== undefined && mOk) {
    const assets = Array.isArray(registry?.assets) ? registry.assets : [];
    const entries = assets.filter((a) => typeof a?.output?.file === 'string'
      && /^assets\/rive\/shinuan_cat_core\.[0-9a-f]+\.riv$/.test(a.output.file));
    const mine = entries.filter((a) => a.output.file === `assets/rive/shinuan_cat_core.${manifest.version}.riv`);
    if (mine.length === 0) {
      details.push(`${RIV_REGISTRY_PATH} has no entry for assets/rive/shinuan_cat_core.${manifest.version}.riv.`);
    }
    for (const a of mine) {
      if (a.output.sha256 !== manifest.sha256) details.push(`${RIV_REGISTRY_PATH} sha256 ${String(a.output.sha256)} != manifest ${manifest.sha256}.`);
    }
  }
  return { check, ok: details.length === 0, details };
}

/** 有側面圖檔的登錄；`only` 篩出該登錄中的側面圖，未提供時整份都是。 */
export const SIDE_ASSET_REGISTRIES = Object.freeze([
  Object.freeze({ registry: 'assets/registry/side_rig.registry.json' }),
  Object.freeze({ registry: 'assets/registry/side_walk.registry.json' }),
  Object.freeze({ registry: 'assets/registry/poses.registry.json', only: /__pose_side_/ }),
]);

/**
 * 核對登錄的側面圖檔都存在，缺檔逐一列出（不丟例外）。
 * 登錄讀不到或沒有任何側面圖也算失敗，避免清單空了卻通過。
 * @param {string} repoRoot
 * @returns {{ check: string, ok: boolean, details: string[] }}
 */
export function checkSideAssetFiles(repoRoot) {
  const details = [];
  let total = 0;
  for (const { registry, only } of SIDE_ASSET_REGISTRIES) {
    let assets;
    try {
      assets = JSON.parse(readFileSync(join(repoRoot, registry), 'utf8'))?.assets;
    } catch (e) {
      details.push(`${registry} unreadable: ${e instanceof Error ? e.message : String(e)}`);
      continue;
    }
    const all = Array.isArray(assets) ? assets.map((a) => a?.output?.file) : [];
    if (all.some((f) => typeof f !== 'string')) details.push(`${registry} has an entry without output.file.`);
    const files = all.filter((f) => typeof f === 'string' && (only === undefined || only.test(f)));
    if (files.length === 0) details.push(`${registry} lists no side asset files.`);
    total += files.length;
    for (const file of files) {
      if (!statSync(join(repoRoot, file), { throwIfNoEntry: false })?.isFile()) details.push(`missing ${file} (listed in ${registry}).`);
    }
  }
  return { check: `side asset files exist (${total} registered)`, ok: details.length === 0, details };
}

function isDirectRun() {
  const entry = process.argv[1];
  return entry !== undefined && pathToFileURL(resolve(entry)).href === import.meta.url;
}

if (isDirectRun()) {
  const defaultRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const repoRoot = resolve(process.argv[2] ?? defaultRoot);
  const results = [...runIntegrityCheck(repoRoot), ...runMotionPhysicsChecks(repoRoot), checkKotlinMotionPurity(repoRoot), checkOverlayKotlinNoL1(repoRoot), checkRivManifest(repoRoot), checkRivContractCopies(repoRoot), checkSideAssetFiles(repoRoot), checkFaceLineFiles(repoRoot)];
  {
    const tsxCli = createRequire(import.meta.url).resolve('tsx/cli');
    const r = spawnSync(process.execPath, [tsxCli, 'apps/android-rive-spike/scripts/prepare-assets.ts', 'check-contract'], { cwd: repoRoot, encoding: 'utf8' });
    const ok = r.status === 0;
    const tail = `${r.stdout ?? ''}\n${r.stderr ?? ''}${r.error ? `\n${String(r.error)}` : ''}`.split(/\r?\n/).filter((l) => l.trim() !== '').slice(-8);
    results.push({ check: 'riv contract (prepare-assets check-contract)', ok, details: ok ? [] : [`exit ${String(r.status)}`, ...tail] });
  }
  const { tsImport } = await import('tsx/esm/api');
  const { checkPatternCoverage } = await tsImport('./check-pattern-coverage.ts', import.meta.url);
  const { missing, failures, matrix } = checkPatternCoverage(join(repoRoot, 'assets', 'cats'));
  const details = [...missing, ...failures];
  results.push({ check: `pattern coverage (${matrix.length} combinations)`, ok: details.length === 0, details });
  for (const r of results) {
    console.log(`[${r.ok ? 'PASS' : 'FAIL'}] ${r.check}`);
    for (const d of r.details) console.log(`       - ${d}`);
  }
  const failed = results.filter((r) => !r.ok).length;
  console.log(failed === 0 ? 'shinuan integrity: ALL PASS' : `shinuan integrity: ${failed} check(s) FAILED`);
  process.exitCode = failed === 0 ? 0 : 1;
}
