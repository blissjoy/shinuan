/**
 * deep link `read` 回傳之建構（Issue #186、PR #189 修正 R1 / D8）。
 *
 * - 純 TS、不 import react-native／compose-service，Node 可單測。
 * - `compose.last`（COMPOSE_LOG 最後一筆）之 `runtimeWarnings`／`comparison` 長度原本沒有上限，
 *   此處比照 `MAX_RUN_DEEPLINKS` 做法設上限（保留較早的 N 筆，其餘以 `*Dropped` 計數，無捨棄時不出現）。
 * - 其他欄位意義不變；verify-s21 使用之 `compose.count`、`compose.last.composeMs` 完整保留。
 */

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
 * 整個 `read` 回傳 `data` 的 `JSON.stringify` 長度設計上限（不含 logcat 前綴與 `DEEPLINK_RESULT` 外包）。
 * logcat 單行約 4068 bytes（LOGGER_ENTRY_MAX_PAYLOAD）；扣除前綴（保守 120）、事件名前綴與
 * cmd／ok 外包（約 65）後，data 3600 使整行 ≤ 約 3790（約 7% 餘裕）。JSON 跳脫已計入 JSON.stringify 長度。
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

const cut = (v: unknown, n: number): string => String(v).slice(0, n);

/** `requested` 為 unknown：數字／布林／null 原樣保留，其餘轉字串並截斷。 */
function boundRequested(v: unknown): unknown {
  if (v === null || typeof v === 'number' || typeof v === 'boolean') return v;
  if (typeof v === 'string') return v.slice(0, MAX_READ_FIELD_CHARS);
  let s: string;
  try {
    s = JSON.stringify(v) ?? String(v);
  } catch {
    s = String(v);
  }
  return s.slice(0, MAX_READ_FIELD_CHARS);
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
  readonly pool: unknown;
  readonly stageTiming: unknown;
  readonly riveInstances: unknown;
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
    compose: { count: i.composeCount, last: boundComposeEntry(i.composeLast), pool: i.pool },
    stageTiming: i.stageTiming,
    riveInstances: i.riveInstances,
  };
}
