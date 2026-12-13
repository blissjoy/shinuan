/**
 * deep link `read` 回傳之建構（Issue #186、PR #189 修正 R1 / D8）。
 *
 * - 純 TS、不 import react-native／compose-service，Node 可單測。
 * - `compose.last`（COMPOSE_LOG 最後一筆）之 `runtimeWarnings`／`comparison` 長度原本沒有上限，
 *   此處比照 `MAX_RUN_DEEPLINKS` 做法設上限（保留較早的 N 筆，其餘以 `*Dropped` 計數，無捨棄時不出現）。
 * - 其他欄位意義不變；verify-s21 使用之 `compose.count`、`compose.last.composeMs` 完整保留。
 * - 長度上限以 UTF-8 bytes 為準（R2）：各字串欄位以「JSON 跳脫後 bytes」截斷（見 bounded-string.ts），
 *   所以 CJK／emoji／跳脫字元不會使整行超過 logcat 單行 bytes 限制。下列 `*_CHARS` 常數同時是字元數與 bytes 上限。
 */

import { cutJsonBytes } from './bounded-string';

/** `runtimeWarnings` 保留筆數上限。 */
export const MAX_READ_WARNINGS = 2;
/** `comparison.runtimeOnly`／`fixtureOnly` 各自保留筆數上限。 */
export const MAX_READ_COMPARE_ITEMS = 1;
/** 單一字串欄位（code／field／fallback／requested 轉字串）長度上限。 */
export const MAX_READ_FIELD_CHARS = 16;
/** 警告 message 長度上限。 */
export const MAX_READ_MESSAGE_CHARS = 24;
/** comparison 單筆字串長度上限。 */
export const MAX_READ_COMPARE_CHARS = 48;
/** kittenId 等識別字串長度上限。 */
export const MAX_READ_ID_CHARS = 32;

/**
 * 整個 `read` 回傳 `data` 的 `JSON.stringify` 字元數設計上限（不含 logcat 前綴與 `DEEPLINK_RESULT` 外包）。
 * logcat 限制是 UTF-8 **bytes**（約 4068，LOGGER_ENTRY_MAX_PAYLOAD），不是 JS 字元數：CJK 每字 3 bytes、
 * emoji 每字 4 bytes。各字串欄位以字元（UTF-16 單元，不切開 surrogate pair）截斷，上限取保守值，
 * 並由測試以 UTF-8 bytes（TextEncoder）驗證「完整 logcat 行」（保守前綴 120 + 事件前綴 + cmd／ok 外包）
 * 在最壞組合（含 CJK、emoji、引號／反斜線跳脫）下仍低於 4068 且留 ≥5% 餘裕。
 * 本常數僅為字元數檢查；真正的判準是測試中的 bytes。
 */
export const READ_DATA_MAX_CHARS = 3600;

export interface ReadWarningLike {
  readonly code: string;
  readonly field: string;
  readonly requested: unknown;
  readonly fallback: string;
  readonly message: string;
}

export interface ReadComposeEntryLike {
  readonly kittenId: string;
  readonly purpose: string;
  readonly composeMs: number;
  readonly snapshotOrEncodeMs: number;
  readonly runtimeWarnings: readonly ReadWarningLike[];
  readonly comparison: {
    readonly equal: boolean;
    readonly runtimeOnly: readonly string[];
    readonly fixtureOnly: readonly string[];
  };
}

/**
 * 截斷：同時受字元數 n 與「JSON 跳脫後 UTF-8 bytes ≤ n」限制（n 同時作為字元上限與 bytes 上限，
 * ASCII 無跳脫時與舊行為相同；CJK／emoji／跳脫字元則依 bytes 更早截斷，不切開 surrogate pair）。
 */
function safeSlice(s: string, n: number): string {
  return cutJsonBytes(s, n, n);
}

const cut = (v: unknown, n: number): string => safeSlice(String(v), n);

/** `requested` 為 unknown：數字／布林／null 原樣保留，其餘轉字串並截斷。 */
function boundRequested(v: unknown): unknown {
  if (v === null || typeof v === 'number' || typeof v === 'boolean') return v;
  if (typeof v === 'string') return safeSlice(v, MAX_READ_FIELD_CHARS);
  let s: string;
  try {
    s = JSON.stringify(v) ?? String(v);
  } catch {
    s = String(v);
  }
  return safeSlice(s, MAX_READ_FIELD_CHARS);
}

function boundStrings(list: readonly string[]): { items: string[]; dropped: number } {
  const items = list.slice(0, MAX_READ_COMPARE_ITEMS).map((s) => cut(s, MAX_READ_COMPARE_CHARS));
  return { items, dropped: Math.max(0, list.length - items.length) };
}

/** 將 compose 紀錄最後一筆限制為有上限之形狀；null 原樣回傳。 */
export function boundComposeEntry(e: ReadComposeEntryLike | null): Record<string, unknown> | null {
  if (!e) return null;
  const warnings = e.runtimeWarnings.slice(0, MAX_READ_WARNINGS).map((w) => ({
    code: cut(w.code, MAX_READ_FIELD_CHARS),
    field: cut(w.field, MAX_READ_FIELD_CHARS),
    requested: boundRequested(w.requested),
    fallback: cut(w.fallback, MAX_READ_FIELD_CHARS),
    message: cut(w.message, MAX_READ_MESSAGE_CHARS),
  }));
  const warningsDropped = e.runtimeWarnings.length - warnings.length;
  const ro = boundStrings(e.comparison.runtimeOnly);
  const fo = boundStrings(e.comparison.fixtureOnly);
  return {
    kittenId: cut(e.kittenId, MAX_READ_ID_CHARS),
    purpose: cut(e.purpose, MAX_READ_FIELD_CHARS),
    composeMs: e.composeMs,
    snapshotOrEncodeMs: e.snapshotOrEncodeMs,
    runtimeWarnings: warnings,
    ...(warningsDropped > 0 ? { runtimeWarningsDropped: warningsDropped } : {}),
    comparison: {
      equal: e.comparison.equal,
      runtimeOnly: ro.items,
      fixtureOnly: fo.items,
      ...(ro.dropped > 0 ? { runtimeOnlyDropped: ro.dropped } : {}),
      ...(fo.dropped > 0 ? { fixtureOnlyDropped: fo.dropped } : {}),
    },
  };
}

/** #212 PR-3：`read` 的 R1 區段（皆有界：數字、布林、固定列舉；配對預覽因 PIT-017 行長上限改由 `r1-status` 回傳）。 */

export type R1SessionLoadKind = 'corrupt' | 'new-player' | 'restored' | 'load-failed';

export interface R1ReadInput {
  readonly sessionLoad: R1SessionLoadKind | null;
  readonly sessionSaveCount: number;
  readonly sessionSaveLastMs: number | null;
  readonly clockSampleLastMs: number | null;
  /** 最近一次「誕生」提交（含存檔）耗時。 */
  readonly litterLastMs: number | null;
}

/** 毫秒欄位上限（約 100 秒）：超過視為異常，仍以上限呈現，確保 `read` 單行長度有界（PIT-017）。 */
const R1_MS_CAP = 99999.9;
const R1_COUNT_CAP = 9999;
const r1ms = (v: number | null): number | null => (v === null || !Number.isFinite(v) ? null : Math.min(R1_MS_CAP, Math.round(v * 10) / 10));
const r1n = (v: number): number => Math.min(R1_COUNT_CAP, Math.max(0, Math.trunc(v)));

export function buildR1ReadSection(r: R1ReadInput): Record<string, unknown> {
  return {
    sessionLoad: r.sessionLoad,
    sessionSave: { count: r1n(r.sessionSaveCount), lastMs: r1ms(r.sessionSaveLastMs) },
    clockSample: { lastMs: r1ms(r.clockSampleLastMs) },
    litterLastMs: r1ms(r.litterLastMs),
  };
}

export interface ReadPayloadInput {
  readonly stage: {
    readonly coreAnimIndex: number | null;
    readonly isSleeping: boolean | null;
  } | null;
  readonly expression: {
    readonly eyelidExprIndex: number | null;
    readonly mouthExprIndex: number | null;
  } | null;
  readonly home: unknown;
  readonly step: string;
  readonly composeCount: number;
  readonly composeLast: ReadComposeEntryLike | null;
  /** D21：COMPOSE_LOG 中 purpose='card' 的筆數（卡牌圖已合成並寫檔）；缺省視為 0。 */
  readonly cardsDone?: number;
  /** #194：卡牌 Image 已 onLoad 的不同小貓數（以 kittenId 去重、reset 歸零）；缺省視為 0。 */
  readonly cardsShown?: number;
  readonly pool: unknown;
  readonly stageTiming: unknown;
  readonly riveInstances: unknown;
  /** #212 PR-3：R1 區段；缺省時 `read` 不含 `r1` 欄位（既有測試與呼叫端不受影響）。 */
  readonly r1?: R1ReadInput;
}

/** 建構 `read` 指令回傳之 data；欄位名稱與意義同 #183／#186 前，僅 `compose.last` 的兩個欄位受上限。 */
export function buildReadPayload(i: ReadPayloadInput): Record<string, unknown> {
  return {
    coreAnimIndex: i.stage?.coreAnimIndex ?? null,
    isSleeping: i.stage?.isSleeping ?? null,
    eyelidExprIndex: i.expression?.eyelidExprIndex ?? null,
    mouthExprIndex: i.expression?.mouthExprIndex ?? null,
    home: i.home ?? null,
    step: i.step,
    compose: { count: i.composeCount, cardsDone: i.cardsDone ?? 0, cardsShown: i.cardsShown ?? 0, last: boundComposeEntry(i.composeLast), pool: i.pool },
    stageTiming: i.stageTiming,
    riveInstances: i.riveInstances,
    ...(i.r1 ? { r1: buildR1ReadSection(i.r1) } : {}),
  };
}
