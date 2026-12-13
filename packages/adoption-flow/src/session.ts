/**
 * R1 每日 3 胎的本機紀錄格式、錨點規則與「先存檔、再生效」輔助（#212 PR-2；PO 裁定 D1～D4；
 * 設計草案 §2.1、§5.3、§5.5、§5.6、§5.8）。
 *
 * - 純函式：不讀主機時鐘、不碰平台儲存 API；時間一律來自 App 注入的 {@link ClockSample}，
 *   存取一律經 App 注入的 {@link AdoptionSessionStore}。
 * - 每日上限、跨日與回撥判定一律由 Game Core 提供（`getDailyLitterStatus` 等），本檔不重寫 R1 規則。
 * - 紀錄以單一 key 整筆寫入（一胎、計數、錨點同一次生效）；序列化沿用固定排序的 `stableStringify`。
 */
import type { AdoptionLitter, DailyLimits } from '../../contracts/src/index';
import {
  MAX_ABS_TIMEZONE_OFFSET_MINUTES,
  assessClockForwardJump,
  createInitialDailyLimits,
  getDailyLitterStatus,
  type ClockForwardJumpAssessment,
  type DailyLitterStatus,
} from '../../game-core/src/index';
import type { FlowResult, FlowState } from './flow';
import type { AdoptionSessionStore, ClockSample, MonotonicSample } from './ports';
import { validateLitterShape, type SchemaIssue } from './schema';
import { stableStringify } from './stable-json';

/** R1 紀錄的單一存放 key（設計草案 §5.3）。 */
export const ADOPTION_SESSION_STORAGE_KEY = 'shinuan.vslice.adoptionSession.v1' as const;
export const ADOPTION_SESSION_SCHEMA_VERSION = 1 as const;

/** 單調時鐘錨點（設計草案 §5.5）。 */
export interface ClockAnchor {
  readonly bootId: string | null;
  readonly elapsedMs: number;
  readonly wallMs: number;
}

/** R1 紀錄 v1（設計草案 §5.3；另加 `testMode`，Q21 改 B：跨重啟保存，只限開發測試版）。 */
export interface AdoptionSessionRecordV1 {
  readonly schemaVersion: typeof ADOPTION_SESSION_SCHEMA_VERSION;
  readonly dailyLimits: DailyLimits;
  readonly activePendingLitter: AdoptionLitter | null;
  readonly clockAnchor: ClockAnchor | null;
  readonly testMode: boolean;
}

/** 流程狀態中的 R1 session（只在啟用 R1 時出現於 `FlowState.session`）。 */
export interface FlowSession {
  readonly record: AdoptionSessionRecordV1;
  /** App 判定為開發測試版（設計草案 §5.8）；為 false 時測試工具動作一律 `ILLEGAL_TRANSITION`。 */
  readonly testToolsAllowed: boolean;
}

/** 啟用 R1 的選項（`createInitialFlowState(source, r1Options)` 第二參數）。 */
export interface R1SessionOptions {
  /** 由 {@link parseSessionRecord} 取得的紀錄；新玩家或紀錄已清除時為 `null`。 */
  readonly record: AdoptionSessionRecordV1 | null;
  /** 啟動時取得的一次時鐘樣本（用於新紀錄初始化與錨點校正）。 */
  readonly clock: ClockSample;
  readonly testToolsAllowed: boolean;
}

// ---------------------------------------------------------------------------
// 時鐘樣本快照與驗證
// ---------------------------------------------------------------------------

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * 將外部傳入的時鐘樣本逐欄讀成純資料快照；格式不符回傳 `null`。
 * 讀取 accessor／Proxy 時拋出的例外原樣往外拋，由呼叫端（`dispatchFlowAction`）轉為 `INVALID_ACTION`。
 */
export function readClockSample(value: unknown): ClockSample | null {
  if (!isPlainObject(value)) return null;
  const wallMs = value['wallMs'];
  const timezoneOffsetMinutes = value['timezoneOffsetMinutes'];
  const rawMonotonic = value['monotonic'];
  let monotonic: MonotonicSample | null = null;
  if (rawMonotonic !== null) {
    if (!isPlainObject(rawMonotonic)) return null;
    const bootId = rawMonotonic['bootId'];
    const elapsedMs = rawMonotonic['elapsedMs'];
    if (!(bootId === null || typeof bootId === 'string') || !isFiniteNumber(elapsedMs)) return null;
    monotonic = Object.freeze({ bootId, elapsedMs });
  }
  if (
    !isFiniteNumber(wallMs) ||
    typeof timezoneOffsetMinutes !== 'number' ||
    !Number.isInteger(timezoneOffsetMinutes) ||
    Math.abs(timezoneOffsetMinutes) > MAX_ABS_TIMEZONE_OFFSET_MINUTES
  ) {
    return null;
  }
  return Object.freeze({ wallMs, timezoneOffsetMinutes, monotonic });
}

/** 以本次樣本作為錨點；平台取不到單調時鐘時為 `null`。 */
export function anchorFromClockSample(clock: ClockSample): ClockAnchor | null {
  if (clock.monotonic === null) return null;
  return Object.freeze({ bootId: clock.monotonic.bootId, elapsedMs: clock.monotonic.elapsedMs, wallMs: clock.wallMs });
}

export function assessSessionClock(record: AdoptionSessionRecordV1, clock: ClockSample): ClockForwardJumpAssessment {
  return assessClockForwardJump(record.clockAnchor, { wallMs: clock.wallMs, monotonic: clock.monotonic });
}

// ---------------------------------------------------------------------------
// 錨點規則（設計草案 §5.5「錨點更新規則」）
// ---------------------------------------------------------------------------

/**
 * 成功生胎後的錨點：
 * - `NO_ANCHOR`／`REBOOTED` ➔ 本次樣本（重新錨定）；
 * - `CONSISTENT` 且 `|driftMs| ≤ thresholdMs` ➔ 本次樣本；
 * - `CONSISTENT` 且 `driftMs < −thresholdMs`（時間被調慢）➔ 不移動；
 * - `UNAVAILABLE` ➔ 不移動；
 * - `FORWARD_JUMP` 不會走到這裡（流程已拒絕，不寫任何紀錄）。
 */
export function anchorAfterLitter(
  current: ClockAnchor | null,
  assessment: ClockForwardJumpAssessment,
  clock: ClockSample,
  thresholdMs: number,
): ClockAnchor | null {
  switch (assessment.kind) {
    case 'NO_ANCHOR':
    case 'REBOOTED':
      return anchorFromClockSample(clock);
    case 'CONSISTENT':
      return Math.abs(assessment.driftMs) <= thresholdMs ? anchorFromClockSample(clock) : current;
    default:
      return current;
  }
}

/** 全新紀錄（新玩家或清除育種紀錄）：當日 0 胎、無待領養胎、錨點為本次樣本。 */
export function createSessionRecord(clock: ClockSample, testMode = false): AdoptionSessionRecordV1 {
  return Object.freeze({
    schemaVersion: ADOPTION_SESSION_SCHEMA_VERSION,
    dailyLimits: createInitialDailyLimits(clock.wallMs, clock.timezoneOffsetMinutes),
    activePendingLitter: null,
    clockAnchor: anchorFromClockSample(clock),
    testMode,
  });
}

/**
 * 啟動時校正紀錄（設計草案 §5.3 啟動流程第 2 步、§5.5）：
 * - 沒有紀錄 ➔ {@link createSessionRecord}；
 * - `NO_ANCHOR`／`REBOOTED` ➔ 以本次樣本重新錨定；
 * - 同一次開機的 App 重啟（`CONSISTENT`／`FORWARD_JUMP`）或 `UNAVAILABLE` ➔ 沿用舊錨點；
 * - `testToolsAllowed === false` ➔ `testMode` 一律視為 false（§5.8 雙重防護）。
 */
export function restoreSessionRecord(
  record: AdoptionSessionRecordV1 | null,
  clock: ClockSample,
  testToolsAllowed: boolean,
): AdoptionSessionRecordV1 {
  if (record === null) return createSessionRecord(clock);
  const kind = assessSessionClock(record, clock).kind;
  const clockAnchor = kind === 'NO_ANCHOR' || kind === 'REBOOTED' ? anchorFromClockSample(clock) : record.clockAnchor;
  return Object.freeze({ ...record, clockAnchor, testMode: testToolsAllowed && record.testMode });
}

// ---------------------------------------------------------------------------
// 序列化與解析（設計草案 §5.3）
// ---------------------------------------------------------------------------

/** 固定排序 JSON（同一紀錄必得相同位元組）。 */
export function serializeSessionRecord(record: AdoptionSessionRecordV1): string {
  return stableStringify(record);
}

export type SessionRecordParseFailure = 'MALFORMED_JSON' | 'UNSUPPORTED_SCHEMA_VERSION' | 'INVALID_RECORD';

export type SessionRecordParseResult =
  | { readonly ok: true; readonly record: AdoptionSessionRecordV1 }
  | { readonly ok: false; readonly reason: SessionRecordParseFailure; readonly issues: readonly SchemaIssue[] };

export interface ParseSessionRecordOptions {
  /** 為 false 時載入的 `testMode` 一律視為 false（§5.8）。 */
  readonly testToolsAllowed: boolean;
}

const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

function isNonEmptyText(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function isTextList(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string');
}

function validateDailyLimits(value: unknown, path: string, issues: SchemaIssue[]): void {
  if (!isPlainObject(value)) {
    issues.push({ path, message: 'dailyLimits must be an object.' });
    return;
  }
  for (const key of ['localDate', 'lastActiveLocalDate'] as const) {
    const v = value[key];
    if (typeof v !== 'string' || !LOCAL_DATE.test(v)) issues.push({ path: `${path}.${key}`, message: 'must be a YYYY-MM-DD string.' });
  }
  const lastClaimedLocalDate = value['lastClaimedLocalDate'];
  if (!(lastClaimedLocalDate === null || (typeof lastClaimedLocalDate === 'string' && LOCAL_DATE.test(lastClaimedLocalDate)))) {
    issues.push({ path: `${path}.lastClaimedLocalDate`, message: 'must be a YYYY-MM-DD string or null.' });
  }
  for (const key of ['lastClaimedTimestamp', 'lastLitterGeneratedAt'] as const) {
    const v = value[key];
    const optional = key === 'lastLitterGeneratedAt' && v === undefined;
    if (!optional && !(v === null || isFiniteNumber(v))) issues.push({ path: `${path}.${key}`, message: 'must be a finite number or null.' });
  }
  for (const key of ['claimedRewardIds', 'exploredProductIds'] as const) {
    if (!isTextList(value[key])) issues.push({ path: `${path}.${key}`, message: 'must be an array of strings.' });
  }
  for (const key of ['shopOpenedToday', 'dailyHighHealthRewardClaimed'] as const) {
    if (typeof value[key] !== 'boolean') issues.push({ path: `${path}.${key}`, message: 'must be a boolean.' });
  }
  for (const key of ['explorationCoinsEarned', 'interactionCoinsEarned'] as const) {
    if (!isNonNegativeInt(value[key])) issues.push({ path: `${path}.${key}`, message: 'must be a non-negative integer.' });
  }
  const count = value['littersGeneratedToday'];
  if (count !== undefined && !isNonNegativeInt(count)) {
    issues.push({ path: `${path}.littersGeneratedToday`, message: 'must be a non-negative integer.' });
  }
}

function validatePendingLitter(value: unknown, path: string, issues: SchemaIssue[]): void {
  if (value === null) return;
  if (!isPlainObject(value)) {
    issues.push({ path, message: 'activePendingLitter must be an object or null.' });
    return;
  }
  for (const key of ['litterSeed', 'fatherParentId', 'motherParentId'] as const) {
    if (!isNonEmptyText(value[key])) issues.push({ path: `${path}.${key}`, message: 'must be a non-empty string.' });
  }
  validateLitterShape(value, path, issues);
}

function validateClockAnchor(value: unknown, path: string, issues: SchemaIssue[]): void {
  if (value === null) return;
  if (!isPlainObject(value)) {
    issues.push({ path, message: 'clockAnchor must be an object or null.' });
    return;
  }
  const bootId = value['bootId'];
  if (!(bootId === null || typeof bootId === 'string')) issues.push({ path: `${path}.bootId`, message: 'must be a string or null.' });
  for (const key of ['elapsedMs', 'wallMs'] as const) {
    if (!isFiniteNumber(value[key])) issues.push({ path: `${path}.${key}`, message: 'must be a finite number.' });
  }
}

/**
 * 解析 R1 紀錄（不丟例外）：JSON 損壞、版本不符或欄位不符時回傳明確的失敗結果，
 * 損壞紀錄的呈現方式（Q17）屬 App 層。只保留已知欄位。
 */
export function parseSessionRecord(text: string, options: ParseSessionRecordOptions): SessionRecordParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return Object.freeze({ ok: false, reason: 'MALFORMED_JSON', issues: Object.freeze([{ path: '$', message: 'not valid JSON.' }]) });
  }
  if (!isPlainObject(raw)) {
    return Object.freeze({ ok: false, reason: 'INVALID_RECORD', issues: Object.freeze([{ path: '$', message: 'record must be an object.' }]) });
  }
  if (raw['schemaVersion'] !== ADOPTION_SESSION_SCHEMA_VERSION) {
    return Object.freeze({
      ok: false,
      reason: 'UNSUPPORTED_SCHEMA_VERSION',
      issues: Object.freeze([{ path: '$.schemaVersion', message: `must equal ${ADOPTION_SESSION_SCHEMA_VERSION}.` }]),
    });
  }
  const issues: SchemaIssue[] = [];
  validateDailyLimits(raw['dailyLimits'], '$.dailyLimits', issues);
  validatePendingLitter(raw['activePendingLitter'], '$.activePendingLitter', issues);
  validateClockAnchor(raw['clockAnchor'], '$.clockAnchor', issues);
  if (typeof raw['testMode'] !== 'boolean') issues.push({ path: '$.testMode', message: 'must be a boolean.' });
  if (issues.length > 0) return Object.freeze({ ok: false, reason: 'INVALID_RECORD', issues: Object.freeze(issues) });
  return Object.freeze({
    ok: true,
    record: Object.freeze({
      schemaVersion: ADOPTION_SESSION_SCHEMA_VERSION,
      dailyLimits: raw['dailyLimits'] as DailyLimits,
      activePendingLitter: raw['activePendingLitter'] as AdoptionLitter | null,
      clockAnchor: raw['clockAnchor'] as ClockAnchor | null,
      testMode: options.testToolsAllowed === true && raw['testMode'] === true,
    }),
  });
}

// ---------------------------------------------------------------------------
// 剩餘胎數（供 PR-3 畫面「今日剩餘 n／3 胎」）
// ---------------------------------------------------------------------------

export interface R1LitterStatus extends DailyLitterStatus {
  readonly testMode: boolean;
}

/**
 * 以本次時鐘樣本查詢剩餘胎數（包 Game Core `getDailyLitterStatus`，不修改狀態）。
 * 未啟用 R1 或時鐘樣本無法換算本地日期時回傳 `null`。
 */
export function getR1LitterStatus(state: FlowState, clock: ClockSample): R1LitterStatus | null {
  const session = state.session;
  if (session === undefined) return null;
  try {
    const status = getDailyLitterStatus(session.record, clock.wallMs, clock.timezoneOffsetMinutes);
    return Object.freeze({ ...status, testMode: session.record.testMode });
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 先存檔、再生效（設計草案 §2.1）
// ---------------------------------------------------------------------------

/**
 * 把流程結果中的 R1 紀錄寫入 store，成功才讓新狀態生效：
 * - `result.ok === false`、未啟用 R1，或紀錄位元組與 `previousState` 相同 ➔ 不寫入，原樣回傳 `result`；
 * - 寫入失敗（同步拋錯或 Promise 拒絕）➔ 回傳 `SESSION_PERSIST_FAILED`，`state` 為 `previousState`（保留原狀態）；
 *   `previousState` 為 `null`（啟動時首次寫入）則以 `result.state` 作為回傳狀態。
 */
export async function commitFlowResult(
  result: FlowResult,
  store: AdoptionSessionStore,
  previousState: FlowState | null,
): Promise<FlowResult> {
  if (!result.ok) return result;
  const session = result.state.session;
  if (session === undefined) return result;
  const text = serializeSessionRecord(session.record);
  const previousSession = previousState?.session;
  if (previousSession !== undefined && serializeSessionRecord(previousSession.record) === text) return result;
  try {
    await store.save(text);
  } catch (error) {
    return {
      ok: false,
      error: {
        code: 'SESSION_PERSIST_FAILED',
        message: error instanceof Error ? `Saving the breeding record failed: ${error.message}` : 'Saving the breeding record failed.',
      },
      state: previousState ?? result.state,
    };
  }
  return result;
}
