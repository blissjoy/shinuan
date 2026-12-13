/**
 * R1 每日免費繁育上限、本地日期重置與帳號總免費擁有上限
 * （Master PRD v2.1.31 §8.A.5 第 5 點、§8.C.1 時區公式；S1-04 設計 §4；SPEC-03 §2.2；PO 決策 Q2 = A、Q3 = A）。
 *
 * 全部為純函式：時間與時區一律由呼叫端注入（`nowTimestamp`、`timezoneOffsetMinutes`），
 * 不讀取任何主機時鐘或主機時區；回傳新狀態物件（原子更新），不修改輸入。
 */
import type {
  AccountMeta,
  AdoptionLitter,
  AdoptionSlotPolicy,
  DailyLimits,
  PresetParentCat,
} from '@shinuan/contracts';
import { GeneticsError } from '../domain/genetics-types';
import {
  DAILY_FREE_LITTER_LIMIT,
  DEFAULT_ACCOUNT_ID,
  DEFAULT_MAX_FREE_OWNED_PETS,
  DEFAULT_PURCHASED_EXTRA_PET_SLOTS,
} from '../domain/individual-genetics-constants';
import {
  generateKittenFromParents,
  generateLitterFromParents,
  type IndividualGeneticsConfig,
  type KittenFromParentsResult,
} from './individual-genetics';

const MS_PER_MINUTE = 60_000;
/** 時區偏移合理性上限（±1 日；防呆用，非時區清單）。 */
const MAX_ABS_TIMEZONE_OFFSET_MINUTES = 1440;
const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// ---------------------------------------------------------------------------
// 本地日期（PRD §8.C.1：localMs = utcMs + timezoneOffsetMinutes * 60_000）
// ---------------------------------------------------------------------------

function assertTimestamp(value: unknown, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new GeneticsError('INVALID_TIMESTAMP', `${label} must be a finite number (Unix ms).`);
  }
}

function assertTimezoneOffset(value: unknown): asserts value is number {
  if (
    typeof value !== 'number' ||
    !Number.isInteger(value) ||
    Math.abs(value) > MAX_ABS_TIMEZONE_OFFSET_MINUTES
  ) {
    throw new GeneticsError(
      'INVALID_TIMEZONE_OFFSET',
      `timezoneOffsetMinutes must be an integer within ±${MAX_ABS_TIMEZONE_OFFSET_MINUTES} (e.g. Taipei UTC+8 = 480).`,
    );
  }
}

function pad(value: number, length: number): string {
  return String(value).padStart(length, '0');
}

/**
 * 以注入之時區偏移換算本地日期 `YYYY-MM-DD`：`localMs = utcMs + timezoneOffsetMinutes * 60_000`，
 * 僅讀取 `getUTCFullYear()`／`getUTCMonth()`／`getUTCDate()`，零主機時區依賴（台北 UTC+8 為 `+480`）。
 */
export function toLocalDateString(timestampMs: number, timezoneOffsetMinutes: number): string {
  assertTimestamp(timestampMs, 'timestampMs');
  assertTimezoneOffset(timezoneOffsetMinutes);
  const local = new Date(timestampMs + timezoneOffsetMinutes * MS_PER_MINUTE);
  const year = local.getUTCFullYear();
  if (!Number.isInteger(year) || year < 0 || year > 9999) {
    throw new GeneticsError('INVALID_TIMESTAMP', 'timestampMs is outside the supported local date range (0000-9999).');
  }
  return `${pad(year, 4)}-${pad(local.getUTCMonth() + 1, 2)}-${pad(local.getUTCDate(), 2)}`;
}

// ---------------------------------------------------------------------------
// syncDailyLimitsForDate（SPEC-03 §2.2 原文）
// ---------------------------------------------------------------------------

export type DailyLimitsSyncResult =
  | { readonly ok: true; readonly dailyLimits: DailyLimits; readonly dayRolledOver: boolean }
  | { readonly ok: false; readonly reason: 'CLOCK_OR_DATE_ROLLBACK'; readonly dailyLimits: DailyLimits };

function assertDailyLimits(value: unknown): asserts value is DailyLimits {
  const fail = (detail: string): never => {
    throw new GeneticsError('INVALID_DAILY_LIMITS', `dailyLimits ${detail}.`);
  };
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail('must be an object');
  const d = value as Record<string, unknown>;
  for (const key of ['localDate', 'lastActiveLocalDate'] as const) {
    const v = d[key];
    if (typeof v !== 'string' || !LOCAL_DATE_PATTERN.test(v)) fail(`${key} must be a YYYY-MM-DD string`);
  }
  const count = d['littersGeneratedToday'];
  if (count !== undefined && (typeof count !== 'number' || !Number.isInteger(count) || count < 0)) {
    fail('littersGeneratedToday must be a non-negative integer');
  }
  const last = d['lastLitterGeneratedAt'];
  if (last !== undefined && last !== null && (typeof last !== 'number' || !Number.isFinite(last))) {
    fail('lastLitterGeneratedAt must be a finite number or null');
  }
}

/** 補齊 S1-04 選填欄位預設值（`littersGeneratedToday ?? 0`、`lastLitterGeneratedAt ?? null`）。 */
function withLitterDefaults(dailyLimits: DailyLimits): DailyLimits {
  return Object.freeze({
    ...dailyLimits,
    littersGeneratedToday: dailyLimits.littersGeneratedToday ?? 0,
    lastLitterGeneratedAt: dailyLimits.lastLitterGeneratedAt ?? null,
  });
}

/**
 * 本地日期重置與防倒退護欄（完全對齊 SPEC-03 §2.2）：
 * 1. `currentLocalDate < localDate`、`< lastActiveLocalDate`，或 `lastLitterGeneratedAt !== null && now < lastLitterGeneratedAt`
 *    ➔ 時鐘／日期倒退：絕不重置任何當日上限，回傳 `CLOCK_OR_DATE_ROLLBACK`（dailyLimits 原樣回傳）。
 * 2. `currentLocalDate > localDate` ➔ 重置全部當日計數欄位（含 `littersGeneratedToday = 0`），
 *    完整保留 `lastClaimedLocalDate`、`lastClaimedTimestamp` 與 `lastLitterGeneratedAt`。
 * 3. 同一本地日 ➔ 不變更（僅補齊選填預設值）。
 */
export function syncDailyLimitsForDate(
  dailyLimits: DailyLimits,
  nowTimestamp: number,
  timezoneOffsetMinutes: number,
): DailyLimitsSyncResult {
  assertDailyLimits(dailyLimits);
  const currentLocalDate = toLocalDateString(nowTimestamp, timezoneOffsetMinutes);
  const lastLitterGeneratedAt = dailyLimits.lastLitterGeneratedAt ?? null;
  if (
    currentLocalDate < dailyLimits.localDate ||
    currentLocalDate < dailyLimits.lastActiveLocalDate ||
    (lastLitterGeneratedAt !== null && nowTimestamp < lastLitterGeneratedAt)
  ) {
    return Object.freeze({ ok: false, reason: 'CLOCK_OR_DATE_ROLLBACK', dailyLimits });
  }
  if (currentLocalDate > dailyLimits.localDate) {
    return Object.freeze({
      ok: true,
      dayRolledOver: true,
      dailyLimits: Object.freeze({
        ...dailyLimits,
        localDate: currentLocalDate,
        lastActiveLocalDate: currentLocalDate,
        claimedRewardIds: Object.freeze([]),
        exploredProductIds: Object.freeze([]),
        shopOpenedToday: false,
        explorationCoinsEarned: 0,
        interactionCoinsEarned: 0,
        dailyHighHealthRewardClaimed: false,
        littersGeneratedToday: 0,
        lastLitterGeneratedAt,
      }),
    });
  }
  return Object.freeze({ ok: true, dayRolledOver: false, dailyLimits: withLitterDefaults(dailyLimits) });
}

/** 全新開局之 DailyLimits（R1 欄位初始化為 0／null；S1-04 §4 第 1 點）。 */
export function createInitialDailyLimits(nowTimestamp: number, timezoneOffsetMinutes: number): DailyLimits {
  const localDate = toLocalDateString(nowTimestamp, timezoneOffsetMinutes);
  return Object.freeze({
    localDate,
    lastClaimedLocalDate: null,
    lastClaimedTimestamp: null,
    lastActiveLocalDate: localDate,
    claimedRewardIds: Object.freeze([]),
    exploredProductIds: Object.freeze([]),
    shopOpenedToday: false,
    explorationCoinsEarned: 0,
    interactionCoinsEarned: 0,
    dailyHighHealthRewardClaimed: false,
    littersGeneratedToday: 0,
    lastLitterGeneratedAt: null,
  });
}

// ---------------------------------------------------------------------------
// R1：每日 3 胎上限、防重入與放棄保底（S1-04 §4 第 2～4 點）
// ---------------------------------------------------------------------------

/** R1 純函式之最小狀態（GameState 亦相容）。 */
export interface AdoptionSessionState {
  readonly dailyLimits: DailyLimits;
  readonly activePendingLitter?: AdoptionLitter | null;
}

export interface DailyLitterRequest {
  readonly father: PresetParentCat;
  readonly mother: PresetParentCat;
  readonly litterSeed: string;
  readonly nowTimestamp: number;
  readonly timezoneOffsetMinutes: number;
  /** 已有未領養之當胎時，玩家須於珍視感提醒後明確確認放棄（預設 false）。 */
  readonly abandonCurrentLitter?: boolean;
}

export type DailyLitterRejectionReason = 'CLOCK_OR_DATE_ROLLBACK' | 'DAILY_LITTER_LIMIT_REACHED' | 'PENDING_LITTER_EXISTS';

export type DailyLitterResult<S extends AdoptionSessionState> =
  | { readonly ok: true; readonly state: S; readonly litter: AdoptionLitter; readonly reused: boolean }
  | { readonly ok: false; readonly reason: DailyLitterRejectionReason; readonly state: S };

export interface DailyLitterStatus {
  readonly limit: number;
  readonly localDate: string;
  readonly littersGeneratedToday: number;
  readonly remainingLitters: number;
  readonly rollbackDetected: boolean;
  readonly hasPendingLitter: boolean;
  /** 可再繁育一胎（未回撥且未達上限）。 */
  readonly canGenerateLitter: boolean;
  /** 可放棄當胎換下一胎（有當胎、未回撥且未達上限；達上限時保留當胎供領養）。 */
  readonly canAbandonPendingLitter: boolean;
}

/** R1 狀態摘要（供 UI 顯示額度；不修改狀態）。 */
export function getDailyLitterStatus(
  state: AdoptionSessionState,
  nowTimestamp: number,
  timezoneOffsetMinutes: number,
): DailyLitterStatus {
  const synced = syncDailyLimitsForDate(state.dailyLimits, nowTimestamp, timezoneOffsetMinutes);
  const limits = withLitterDefaults(synced.dailyLimits);
  const count = limits.littersGeneratedToday ?? 0;
  const hasPendingLitter = state.activePendingLitter !== undefined && state.activePendingLitter !== null;
  const canGenerateLitter = synced.ok && count < DAILY_FREE_LITTER_LIMIT;
  return Object.freeze({
    limit: DAILY_FREE_LITTER_LIMIT,
    localDate: limits.localDate,
    littersGeneratedToday: count,
    remainingLitters: Math.max(0, DAILY_FREE_LITTER_LIMIT - count),
    rollbackDetected: !synced.ok,
    hasPendingLitter,
    canGenerateLitter,
    canAbandonPendingLitter: hasPendingLitter && canGenerateLitter,
  });
}

function isSameLitterRequest(pending: AdoptionLitter, request: DailyLitterRequest): boolean {
  return (
    pending.litterSeed === request.litterSeed &&
    pending.fatherParentId === request.father.parentId &&
    pending.motherParentId === request.mother.parentId
  );
}

/**
 * 依 R1 規則請求一胎（檢查順序固定）：
 * 1. 一律先執行 `syncDailyLimitsForDate`；時鐘回撥 ➔ `CLOCK_OR_DATE_ROLLBACK`（含同 seed 重播，state 原樣回傳）。
 * 2. 同一 `litterSeed`（且同父母）之重複點擊／重啟還原 ➔ 回傳既有當胎，不重複扣減（`reused: true`）；
 *    同日（含已達 3 胎）回傳原 state；跨本地日則回傳僅同步跨日後 `dailyLimits` 之新 state（胎數不增加）。
 * - `littersGeneratedToday >= 3` ➔ `DAILY_LITTER_LIMIT_REACHED`（保留當胎供領養，不卡死新手）。
 * - 已有當胎且未確認放棄 ➔ `PENDING_LITTER_EXISTS`。
 * - 成功 ➔ 原子寫入 `activePendingLitter`、`littersGeneratedToday += 1`、`lastLitterGeneratedAt = nowTimestamp`。
 * 拒絕時回傳之 state 與輸入完全相同（零部分寫入）。
 */
export function requestDailyLitter<S extends AdoptionSessionState>(
  config: IndividualGeneticsConfig,
  state: S,
  request: DailyLitterRequest,
): DailyLitterResult<S> {
  assertTimestamp(request.nowTimestamp, 'nowTimestamp');
  const synced = syncDailyLimitsForDate(state.dailyLimits, request.nowTimestamp, request.timezoneOffsetMinutes);
  if (!synced.ok) return Object.freeze({ ok: false, reason: synced.reason, state });
  const pending = state.activePendingLitter ?? null;
  if (pending !== null && isSameLitterRequest(pending, request)) {
    if (!synced.dayRolledOver) return Object.freeze({ ok: true, state, litter: pending, reused: true });
    const rolledState = Object.freeze({ ...state, dailyLimits: synced.dailyLimits }) as S;
    return Object.freeze({ ok: true, state: rolledState, litter: pending, reused: true });
  }
  const count = synced.dailyLimits.littersGeneratedToday ?? 0;
  if (count >= DAILY_FREE_LITTER_LIMIT) {
    return Object.freeze({ ok: false, reason: 'DAILY_LITTER_LIMIT_REACHED', state });
  }
  if (pending !== null && request.abandonCurrentLitter !== true) {
    return Object.freeze({ ok: false, reason: 'PENDING_LITTER_EXISTS', state });
  }
  const litter = generateLitterFromParents(config, {
    father: request.father,
    mother: request.mother,
    litterSeed: request.litterSeed,
  });
  const nextState = Object.freeze({
    ...state,
    dailyLimits: Object.freeze({
      ...synced.dailyLimits,
      littersGeneratedToday: count + 1,
      lastLitterGeneratedAt: request.nowTimestamp,
    }),
    activePendingLitter: litter,
  }) as S;
  return Object.freeze({ ok: true, state: nextState, litter, reused: false });
}

// ---------------------------------------------------------------------------
// 帳號總免費擁有上限（AdoptionSlotPolicy／AccountMeta；S1-04 §4）
// ---------------------------------------------------------------------------

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function assertAccountMeta(value: unknown): asserts value is AccountMeta {
  const fail = (detail: string): never => {
    throw new GeneticsError('INVALID_ACCOUNT_META', `accountMeta ${detail}.`);
  };
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail('must be an object');
  const a = value as Record<string, unknown>;
  if (typeof a['accountId'] !== 'string' || a['accountId'].length === 0) fail('accountId must be a non-empty string');
  if (!isNonNegativeInteger(a['maxFreeOwnedPets'])) fail('maxFreeOwnedPets must be a non-negative integer');
  if (!isNonNegativeInteger(a['purchasedExtraPetSlots'])) fail('purchasedExtraPetSlots must be a non-negative integer');
  const owned = a['ownedPetIds'];
  if (!Array.isArray(owned) || !owned.every((id) => typeof id === 'string' && id.length > 0)) {
    fail('ownedPetIds must be an array of non-empty strings');
  }
}

function dedupe(ids: readonly string[]): readonly string[] {
  return Object.freeze([...new Set(ids)]);
}

/**
 * 取得帳號名額封裝欄位（含舊存檔遷移預設）：
 * - 缺失 `accountMeta` ➔ `{ accountId: 'local-default-account', maxFreeOwnedPets: 1, purchasedExtraPetSlots: 0,
 *   ownedPetIds: pet?.id ? [pet.id] : [] }`；
 * - 既有活躍 `pet.id` 一律去重回填至 `ownedPetIds`（嚴禁舊存檔憑空重獲額外免費名額）。
 */
export function ensureAccountMeta(state: {
  readonly accountMeta?: AccountMeta | null;
  readonly pet?: { readonly id?: unknown } | null;
}): AccountMeta {
  const petId = typeof state.pet?.id === 'string' && state.pet.id.length > 0 ? state.pet.id : null;
  const existing = state.accountMeta ?? null;
  if (existing === null) {
    return Object.freeze({
      accountId: DEFAULT_ACCOUNT_ID,
      maxFreeOwnedPets: DEFAULT_MAX_FREE_OWNED_PETS,
      purchasedExtraPetSlots: DEFAULT_PURCHASED_EXTRA_PET_SLOTS,
      ownedPetIds: Object.freeze(petId === null ? [] : [petId]),
    });
  }
  assertAccountMeta(existing);
  return Object.freeze({
    accountId: existing.accountId,
    maxFreeOwnedPets: existing.maxFreeOwnedPets,
    purchasedExtraPetSlots: existing.purchasedExtraPetSlots,
    ownedPetIds: dedupe(petId === null ? existing.ownedPetIds : [...existing.ownedPetIds, petId]),
  });
}

/** `totalAllowedPets = maxFreeOwnedPets + purchasedExtraPetSlots`；`remainingSlots = max(0, total - owned)`。 */
export function calculateAdoptionSlotPolicy(accountMeta: AccountMeta): AdoptionSlotPolicy {
  assertAccountMeta(accountMeta);
  const totalAllowedPets = accountMeta.maxFreeOwnedPets + accountMeta.purchasedExtraPetSlots;
  const ownedPetCount = new Set(accountMeta.ownedPetIds).size;
  return Object.freeze({
    maxFreeOwnedPets: accountMeta.maxFreeOwnedPets,
    purchasedExtraPetSlots: accountMeta.purchasedExtraPetSlots,
    totalAllowedPets,
    ownedPetCount,
    remainingSlots: Math.max(0, totalAllowedPets - ownedPetCount),
  });
}

export interface LitterAdoptionState extends AdoptionSessionState {
  readonly accountMeta?: AccountMeta;
  readonly pet?: { readonly id: string } | null;
}

export interface LitterAdoptionRequest {
  readonly kittenIds: readonly string[];
  /** 已驗證之父母池（依當胎 fatherParentId／motherParentId 查找父母以重建完整小貓）。 */
  readonly presetParents: readonly PresetParentCat[];
}

export type LitterAdoptionRejectionReason =
  | 'NO_PENDING_LITTER'
  | 'INVALID_KITTEN_SELECTION'
  | 'ADOPTION_SLOT_LIMIT_REACHED'
  | 'PRESET_PARENT_NOT_FOUND';

export type LitterAdoptionResult<S extends LitterAdoptionState> =
  | {
      readonly ok: true;
      readonly state: S;
      /** 領養確認後才揭露之完整小貓（含 quirks，供寫入存檔）。 */
      readonly adoptedKittens: readonly KittenFromParentsResult[];
      /** 本胎未被領養之兄弟姊妹數（將由其他玩家領養）。 */
      readonly unadoptedSiblingCount: number;
      readonly slotPolicy: AdoptionSlotPolicy;
    }
  | { readonly ok: false; readonly reason: LitterAdoptionRejectionReason; readonly state: S };

/**
 * 確認領養當胎中的指定小貓：檢查帳號總名額後，以各自 kittenSeed 確定性重建完整小貓（含 quirks），
 * 將其 kittenId 去重寫入 `accountMeta.ownedPetIds` 並清空 `activePendingLitter`（原子更新）。
 */
export function confirmLitterAdoption<S extends LitterAdoptionState>(
  config: IndividualGeneticsConfig,
  state: S,
  request: LitterAdoptionRequest,
): LitterAdoptionResult<S> {
  const pending = state.activePendingLitter ?? null;
  if (pending === null) return Object.freeze({ ok: false, reason: 'NO_PENDING_LITTER', state });
  const ids = request.kittenIds;
  const known = new Set(pending.kittens.map((k) => k.kittenId));
  if (
    !Array.isArray(ids) ||
    ids.length === 0 ||
    new Set(ids).size !== ids.length ||
    !ids.every((id) => typeof id === 'string' && known.has(id))
  ) {
    return Object.freeze({ ok: false, reason: 'INVALID_KITTEN_SELECTION', state });
  }
  const accountMeta = ensureAccountMeta(state);
  const policy = calculateAdoptionSlotPolicy(accountMeta);
  if (ids.length > policy.remainingSlots) {
    return Object.freeze({ ok: false, reason: 'ADOPTION_SLOT_LIMIT_REACHED', state });
  }
  const father = request.presetParents.find((p) => p.parentId === pending.fatherParentId);
  const mother = request.presetParents.find((p) => p.parentId === pending.motherParentId);
  if (father === undefined || mother === undefined) {
    return Object.freeze({ ok: false, reason: 'PRESET_PARENT_NOT_FOUND', state });
  }
  const adoptedKittens = ids.map((id) => generateKittenFromParents(config, { father, mother, seed: id }));
  const nextAccountMeta: AccountMeta = Object.freeze({
    ...accountMeta,
    ownedPetIds: dedupe([...accountMeta.ownedPetIds, ...ids]),
  });
  const nextState = Object.freeze({ ...state, accountMeta: nextAccountMeta, activePendingLitter: null }) as S;
  return Object.freeze({
    ok: true,
    state: nextState,
    adoptedKittens: Object.freeze(adoptedKittens),
    unadoptedSiblingCount: pending.kittens.length - ids.length,
    slotPolicy: calculateAdoptionSlotPolicy(nextAccountMeta),
  });
}

// ---------------------------------------------------------------------------
// R1 時間調快偵測（#212 D3 方案 A；設計草案 §5.5；Q16 A、Q20 1 小時）
// ---------------------------------------------------------------------------

/** 牆上時鐘比單調時鐘多走超過此值（毫秒）即判定為時間被調快（1 小時）。 */
export const CLOCK_FORWARD_JUMP_THRESHOLD_MS = 3_600_000;

export type ClockForwardJumpAssessment =
  | { readonly kind: 'NO_ANCHOR' | 'REBOOTED' | 'UNAVAILABLE' }
  | { readonly kind: 'CONSISTENT'; readonly driftMs: number }
  | { readonly kind: 'FORWARD_JUMP'; readonly driftMs: number };

export interface ClockForwardJumpAnchor {
  readonly bootId: string | null;
  readonly elapsedMs: number;
  readonly wallMs: number;
}

export interface ClockForwardJumpSample {
  readonly wallMs: number;
  readonly monotonic: { readonly bootId: string | null; readonly elapsedMs: number } | null;
}

/**
 * 判定牆上時鐘是否在同一次開機中被調快（純函式，不讀主機時鐘；判定規則依序）：
 * 1. `sample.monotonic === null` ➔ `UNAVAILABLE`；
 * 2. `anchor === null` ➔ `NO_ANCHOR`；
 * 3. 雙方 `bootId` 皆非 null 且不相等，或 `sample.monotonic.elapsedMs < anchor.elapsedMs` ➔ `REBOOTED`；
 * 4. `driftMs = (sample.wallMs − anchor.wallMs) − (sample.monotonic.elapsedMs − anchor.elapsedMs)`；
 * 5. `driftMs > thresholdMs` ➔ `FORWARD_JUMP`；其餘 ➔ `CONSISTENT`（負值交由既有回撥規則處理）。
 */
export function assessClockForwardJump(
  anchor: ClockForwardJumpAnchor | null,
  sample: ClockForwardJumpSample,
  thresholdMs: number = CLOCK_FORWARD_JUMP_THRESHOLD_MS,
): ClockForwardJumpAssessment {
  const monotonic = sample.monotonic;
  if (monotonic === null) return Object.freeze({ kind: 'UNAVAILABLE' });
  if (anchor === null) return Object.freeze({ kind: 'NO_ANCHOR' });
  const bootChanged = anchor.bootId !== null && monotonic.bootId !== null && anchor.bootId !== monotonic.bootId;
  if (bootChanged || monotonic.elapsedMs < anchor.elapsedMs) return Object.freeze({ kind: 'REBOOTED' });
  const driftMs = sample.wallMs - anchor.wallMs - (monotonic.elapsedMs - anchor.elapsedMs);
  if (driftMs > thresholdMs) return Object.freeze({ kind: 'FORWARD_JUMP', driftMs });
  return Object.freeze({ kind: 'CONSISTENT', driftMs });
}
