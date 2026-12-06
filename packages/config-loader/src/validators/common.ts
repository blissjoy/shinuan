/**
 * 驗證器共用工具（內部模組）。
 *
 * 所有檢查皆以「收集錯誤、不拋例外」方式進行；未定義之多餘欄位一律回報 `UNKNOWN_FIELD`
 * （S1-02 設計 §4.5 第 1 點），未明列之異常輸入一律 fail-closed（§4.5 第 7 點）。
 */
import type { ConfigValidationError, ValidationResult } from '../types';

export const HEX_COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

/** 錯誤收集器：綁定單一來源檔案標籤。 */
export class ErrorCollector {
  readonly errors: ConfigValidationError[] = [];
  #hasRoot = false;
  #rootInput: unknown = undefined;
  #rootSnapshot: unknown = undefined;

  constructor(readonly file: string) {}

  add(path: string, code: string, message: string): void {
    this.errors.push({ file: this.file, path, code, message });
  }

  get hasErrors(): boolean {
    return this.errors.length > 0;
  }

  /**
   * 取得頂層輸入（`$`）之 own-data 快照：同一輸入只讀取一次並快取，使驗證與 `finish()` 回傳
   * 使用同一份快照樹（S1-02C R2 B-01B）。
   */
  snapshotRoot(input: unknown): unknown {
    if (!this.#hasRoot || this.#rootInput !== input) {
      this.#rootInput = input;
      this.#rootSnapshot = ownDataSnapshot(this, input, '$');
      this.#hasRoot = true;
    }
    return this.#rootSnapshot;
  }
}

/**
 * 將輸入一次性複製為「純 own data」快照樹（S1-02C R2 B-01B）：
 * - 一般物件 → 無原型物件，只含自身可列舉字串鍵；陣列 → 新陣列（保留空洞，交由 `forEachArrayElement` 回報）。
 * - 每個屬性只經 `Object.getOwnPropertyDescriptor` 讀取一次；accessor（get／set）一律回報
 *   `ACCESSOR_PROPERTY_NOT_ALLOWED` 且不讀取其值；循環參照回報 `CIRCULAR_REFERENCE`。
 * - 其他物件（類別實例、Date 等）原樣保留，交由各驗證器以型別錯誤拒絕。
 * 之後所有驗證讀取與最終回傳皆基於此快照，杜絕 getter／Proxy 依讀取次數改變值。
 */
export function ownDataSnapshot(c: ErrorCollector, value: unknown, path: string): unknown {
  return snapshotNode(c, value, path, new Set<object>(), 0);
}

/**
 * 快照遞迴深度上限（SHINUAN-BUG-QA-P1-01 M2-02）：超過即以 `MAX_DEPTH_EXCEEDED` fail-closed，
 * 避免深層巢狀（含未知欄位）造成 `RangeError: Maximum call stack size exceeded`。合法設定深度遠低於此值。
 */
export const MAX_SNAPSHOT_DEPTH = 64;

function snapshotNode(
  c: ErrorCollector,
  value: unknown,
  path: string,
  ancestors: Set<object>,
  depth: number,
): unknown {
  if (typeof value !== 'object' || value === null) return value;
  if (depth > MAX_SNAPSHOT_DEPTH) {
    c.add(path, 'MAX_DEPTH_EXCEEDED', `Nesting deeper than ${MAX_SNAPSHOT_DEPTH} levels is not allowed.`);
    return undefined;
  }
  let isArray: boolean;
  try {
    isArray = Array.isArray(value);
  } catch (error) {
    // 已撤銷之 Proxy：Array.isArray 會拋 TypeError，一律 fail-closed（M2-01）
    const detail = error instanceof Error ? error.message : String(error);
    c.add(path, 'HOSTILE_OBJECT', `Object could not be safely inspected: ${detail}`);
    return undefined;
  }
  if (!isArray && !isPlainObject(value)) return value;
  if (ancestors.has(value)) {
    c.add(path, 'CIRCULAR_REFERENCE', 'Circular reference is not allowed.');
    return undefined;
  }
  ancestors.add(value);
  try {
    if (isArray) {
      const lengthDesc = Object.getOwnPropertyDescriptor(value, 'length');
      const length = typeof lengthDesc?.value === 'number' ? lengthDesc.value : 0;
      const out: unknown[] = new Array<unknown>(length);
      for (let i = 0; i < length; i += 1) {
        const childPath = `${path}[${i}]`;
        const desc = Object.getOwnPropertyDescriptor(value, i);
        if (desc === undefined) continue; // 空洞：保留，由 forEachArrayElement 回報
        if (!('value' in desc)) {
          c.add(childPath, 'ACCESSOR_PROPERTY_NOT_ALLOWED', 'Accessor (getter/setter) properties are not allowed.');
          continue;
        }
        out[i] = snapshotNode(c, desc.value, childPath, ancestors, depth + 1);
      }
      return out;
    }
    const out = Object.create(null) as Record<string, unknown>;
    for (const key of Object.keys(value)) {
      const childPath = `${path}.${key}`;
      const desc = Object.getOwnPropertyDescriptor(value, key);
      if (desc === undefined) continue;
      if (!('value' in desc)) {
        c.add(childPath, 'ACCESSOR_PROPERTY_NOT_ALLOWED', 'Accessor (getter/setter) properties are not allowed.');
        continue;
      }
      out[key] = snapshotNode(c, desc.value, childPath, ancestors, depth + 1);
    }
    return out;
  } catch (error) {
    // Hostile Proxy（ownKeys／getOwnPropertyDescriptor／getPrototypeOf 等 trap 拋錯）一律 fail-closed（M2-01）
    const detail = error instanceof Error ? error.message : String(error);
    c.add(path, 'HOSTILE_OBJECT', `Object could not be safely inspected: ${detail}`);
    return undefined;
  } finally {
    ancestors.delete(value);
  }
}

export function describeValue(value: unknown): string {
  if (value === null) return 'null';
  try {
    if (Array.isArray(value)) return 'array';
  } catch {
    return 'object'; // 已撤銷 Proxy：Array.isArray 會拋錯，描述為 object（M2-01）
  }
  if (typeof value === 'number' && !Number.isFinite(value)) return String(value);
  return typeof value;
}

/** 僅接受一般物件（原型為 Object.prototype 或 null），排除陣列、類別實例等。 */
export function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null) return false;
  try {
    if (Array.isArray(value)) return false;
    const proto: unknown = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
  } catch {
    return false; // Hostile Proxy 之 getPrototypeOf trap 拋錯：視為非一般物件（M2-01）
  }
}

/**
 * 只讀取物件「自身」屬性（own property）；繼承自原型鏈之同名屬性一律視為不存在（回傳 undefined）。
 * 用於隔離 `Object.prototype` 汙染（SHINUAN-S1-02C B-01）。
 */
export function ownValue(value: object, key: PropertyKey): unknown {
  return Object.hasOwn(value, key) ? (value as Record<PropertyKey, unknown>)[key] : undefined;
}

/**
 * 建立只含自身可列舉字串鍵之「無原型」快照，使呼叫端後續之 `obj[key]` 讀取不會命中原型鏈繼承屬性
 * （SHINUAN-S1-02C B-01）。值本身不複製（巢狀物件仍由各自之 `expectObject` 再行隔離）。
 */
function ownSnapshot(value: Record<string, unknown>): Record<string, unknown> {
  const snapshot = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) snapshot[key] = value[key];
  return snapshot;
}

/**
 * 檢查物件結構：必須為一般物件、只含 `keys` 所列欄位且全部以自身屬性存在（值為 undefined 視同缺漏；
 * 僅存在於原型鏈之同名屬性亦視同缺漏）。
 * 只要是一般物件即回傳其自身屬性之無原型快照（即使有缺漏或多餘欄位），供呼叫端繼續檢查既有欄位。
 */
export function expectObject(
  c: ErrorCollector,
  value: unknown,
  path: string,
  keys: readonly string[],
): Record<string, unknown> | undefined {
  if (value === undefined) return undefined; // 缺漏已由上層回報 MISSING_FIELD
  // 頂層一律先轉為 own-data 快照，後續所有讀取與 finish() 回傳皆基於同一快照（B-01B）
  if (path === '$') value = c.snapshotRoot(value);
  if (!isPlainObject(value)) {
    c.add(path, 'INVALID_TYPE', `Expected object but got ${describeValue(value)}.`);
    return undefined;
  }
  const allowed = new Set(keys);
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) {
      c.add(`${path}.${key}`, 'UNKNOWN_FIELD', `Unknown field "${key}" is not allowed.`);
    }
  }
  for (const key of keys) {
    if (!Object.hasOwn(value, key) || value[key] === undefined) {
      c.add(`${path}.${key}`, 'MISSING_FIELD', `Required field "${key}" is missing.`);
    }
  }
  return ownSnapshot(value);
}

/**
 * 允許部分欄位之物件（用於相容規則 when/set）：只檢查型別與未知欄位。
 * 允許之鍵若「存在但值為 undefined」（如 `{ head: undefined }`）一律回報 `INVALID_TYPE`，
 * 不得視同未提供而靜默略過（S1-02B DEF-01）。
 */
export function expectPartialObject(
  c: ErrorCollector,
  value: unknown,
  path: string,
  keys: readonly string[],
): Record<string, unknown> | undefined {
  if (value === undefined) return undefined;
  if (!isPlainObject(value)) {
    c.add(path, 'INVALID_TYPE', `Expected object but got ${describeValue(value)}.`);
    return undefined;
  }
  const allowed = new Set(keys);
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) {
      c.add(`${path}.${key}`, 'UNKNOWN_FIELD', `Unknown field "${key}" is not allowed.`);
    } else if (value[key] === undefined) {
      c.add(`${path}.${key}`, 'INVALID_TYPE', `Field "${key}" must not be explicitly undefined.`);
    }
  }
  return ownSnapshot(value);
}

/**
 * 頂層輸入為 `undefined` 時回報 `$` 之 `INVALID_TYPE` 並回傳 true（呼叫端應立即結束驗證）。
 * 用於各 `validateXxxConfig`，避免依賴 `expectObject` 對 `undefined` 之靜默略過（S1-02B DEF-01）。
 */
export function rejectUndefinedRoot(c: ErrorCollector, input: unknown): boolean {
  if (input !== undefined) return false;
  c.add('$', 'INVALID_TYPE', 'Expected object but got undefined.');
  return true;
}

/**
 * 以索引式走訪陣列（含稀疏陣列空洞）：
 * 空洞（`!Object.hasOwn(arr, i)`；即使 `Array.prototype[i]` 遭汙染亦視為空洞）或值為 `undefined` 之元素
 * 一律回報 `${basePath}[i]` 之 `INVALID_TYPE` 且不呼叫 `visit`；其餘元素依序呼叫 `visit(value, index, path)`。
 * 回傳是否所有元素皆存在且非 `undefined`（S1-02B DEF-01／OBS-01；S1-02C B-01）。
 */
export function forEachArrayElement(
  c: ErrorCollector,
  arr: readonly unknown[],
  basePath: string,
  visit: (value: unknown, index: number, path: string) => void,
): boolean {
  let allPresent = true;
  for (let i = 0; i < arr.length; i += 1) {
    const path = `${basePath}[${i}]`;
    const present = Object.hasOwn(arr, i);
    if (!present || arr[i] === undefined) {
      c.add(path, 'INVALID_TYPE', !present ? 'Sparse array hole is not allowed.' : 'Expected a value but got undefined.');
      allPresent = false;
      continue;
    }
    visit(arr[i], i, path);
  }
  return allPresent;
}

export function expectArray(c: ErrorCollector, value: unknown, path: string): readonly unknown[] | undefined {
  if (value === undefined) return undefined;
  let isArr = false;
  try {
    isArr = Array.isArray(value);
  } catch {
    isArr = false; // 已撤銷 Proxy（M2-01）
  }
  if (!isArr) {
    c.add(path, 'INVALID_TYPE', `Expected array but got ${describeValue(value)}.`);
    return undefined;
  }
  return value as readonly unknown[];
}

/** 字串檢查；`nonEmpty` 時去除前後空白後不得為空（回報 `EMPTY_STRING`）。 */
export function expectString(
  c: ErrorCollector,
  value: unknown,
  path: string,
  options: { readonly nonEmpty?: boolean } = {},
): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    c.add(path, 'INVALID_TYPE', `Expected string but got ${describeValue(value)}.`);
    return undefined;
  }
  if (options.nonEmpty === true && value.trim() === '') {
    c.add(path, 'EMPTY_STRING', 'Value must be a non-empty string.');
    return undefined;
  }
  return value;
}

/** `string | null` 檢查；回傳 `null`、字串或 `undefined`（型別錯誤）。 */
export function expectNullableString(
  c: ErrorCollector,
  value: unknown,
  path: string,
  options: { readonly nonEmpty?: boolean } = {},
): string | null | undefined {
  if (value === null) return null;
  return expectString(c, value, path, options);
}

/** 有限數值檢查（拒絕 NaN / Infinity）。 */
export function expectFiniteNumber(c: ErrorCollector, value: unknown, path: string): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'number') {
    c.add(path, 'INVALID_TYPE', `Expected number but got ${describeValue(value)}.`);
    return undefined;
  }
  if (!Number.isFinite(value)) {
    c.add(path, 'NOT_FINITE_NUMBER', `Expected a finite number but got ${String(value)}.`);
    return undefined;
  }
  return value;
}

export function expectEnum<T extends string>(
  c: ErrorCollector,
  value: unknown,
  path: string,
  allowed: readonly T[],
): T | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'string') {
    c.add(path, 'INVALID_TYPE', `Expected string but got ${describeValue(value)}.`);
    return undefined;
  }
  if (!(allowed as readonly string[]).includes(value)) {
    c.add(path, 'INVALID_ENUM_VALUE', `"${value}" is not one of: ${allowed.join(', ')}.`);
    return undefined;
  }
  return value as T;
}

export function expectHex(c: ErrorCollector, value: unknown, path: string): string | undefined {
  const s = expectString(c, value, path);
  if (s === undefined) return undefined;
  if (!HEX_COLOR_PATTERN.test(s)) {
    c.add(path, 'INVALID_HEX_COLOR', `"${s}" is not a #RRGGBB hex color.`);
    return undefined;
  }
  return s;
}

/** 共通 `version` 檢查：非空字串（設計 §4.2）。 */
export function checkVersion(c: ErrorCollector, value: unknown, path: string): void {
  if (value === undefined) return;
  if (typeof value !== 'string' || value.trim() === '') {
    c.add(path, 'INVALID_VERSION', 'version must be a non-empty string.');
  }
}

// ---------------------------------------------------------------------------
// 日期與時間格式
// ---------------------------------------------------------------------------

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  const days = [31, isLeapYear(year) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= (days[month - 1] ?? 0);
}

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** 有效 `YYYY-MM-DD` 日曆日期。 */
export function isValidIsoDate(value: string): boolean {
  const m = DATE_PATTERN.exec(value);
  if (m === null) return false;
  return isValidCalendarDate(Number(m[1]), Number(m[2]), Number(m[3]));
}

const TIMESTAMP_PATTERN =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(\.\d+)?(Z|([+-])(\d{2}):(\d{2}))$/;

/**
 * 有效完整 ISO-8601 時間戳：日期、`T`、時分秒、可選小數秒、時區 `Z` 或 `±HH:MM`；
 * 日曆日期須有效，時 00–23、分 00–59、秒 00–59（不接受閏秒 60），偏移時 00–23、分 00–59。
 */
export function isValidIsoTimestamp(value: string): boolean {
  const m = TIMESTAMP_PATTERN.exec(value);
  if (m === null) return false;
  if (!isValidCalendarDate(Number(m[1]), Number(m[2]), Number(m[3]))) return false;
  if (Number(m[4]) > 23 || Number(m[5]) > 59 || Number(m[6]) > 59) return false;
  if (m[8] !== 'Z' && (Number(m[10]) > 23 || Number(m[11]) > 59)) return false;
  return true;
}

/** `http://` 或 `https://` 開頭且可解析、具主機名稱之 URL。 */
export function isValidHttpUrl(value: string): boolean {
  if (!/^https?:\/\//.test(value)) return false;
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname !== '';
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// 結果封裝
// ---------------------------------------------------------------------------

/** 遞迴凍結（回傳之驗證後資料一律不可變）。 */
export function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}

/**
 * 驗證通過時回傳深複製且深凍結之資料，避免呼叫端後續修改來源物件影響已驗證設定。
 * 複製來源為驗證時使用之同一份 own-data 快照（`c.snapshotRoot(input)`），不再重新讀取原始輸入（S1-02C R2 B-01B）。
 */
export function finish<T>(c: ErrorCollector, input: unknown): ValidationResult<T> {
  const validated = c.snapshotRoot(input);
  if (c.hasErrors) return { ok: false, errors: [...c.errors] };
  return { ok: true, data: deepFreeze(structuredClone(validated) as T) };
}
