/**
 * Phase B Headless JS Mock Event 契約與 2,000 ms 超時降級
 * 規格：PHASE-B-NATIVE-BRIDGE-UI-CONTRACT.md §1.3。
 * 僅記憶體診斷；絕不呼叫 GameEngine.dispatch、不寫檔。
 */

export type PhaseBEchoAnimationId = 'idle' | 'walk' | 'sit' | 'sleep' | 'eat' | 'pet';
const ECHO_ANIMATION_IDS: readonly PhaseBEchoAnimationId[] = ['idle', 'walk', 'sit', 'sleep', 'eat', 'pet'];

export interface PhaseBOverlayMockEventBase {
  readonly contractVersion: 'phase-b-mock-v1';
  readonly eventId: string;
  readonly timestamp: number;
  readonly dryRunMockOnly: true;
}

export type PhaseBOverlayMockEvent =
  | (PhaseBOverlayMockEventBase & { readonly eventType: 'MOCK_HIGH_DROP_LANDING'; readonly dropHeightRatio: number })
  | (PhaseBOverlayMockEventBase & { readonly eventType: 'MOCK_PET_GESTURE'; readonly dropHeightRatio: 0 });

export interface PhaseBOverlayMockAck {
  readonly eventId: string;
  readonly receivedAt: number;
  readonly echoedAnimationId: PhaseBEchoAnimationId;
  readonly persistedToStorage: false;
}

export const HIGH_DROP_MIN_EXCLUSIVE_RATIO = 0.25;
export const HIGH_DROP_MAX_INCLUSIVE_RATIO = 1.0;
export const OVERLAY_TIMEOUT_MS = 2000;

/** 0.25 < ratio <= 1.0 且為有限數才觸發。 */
export function shouldTriggerHighDrop(dropHeightRatio: number): boolean {
  return (
    typeof dropHeightRatio === 'number' &&
    Number.isFinite(dropHeightRatio) &&
    dropHeightRatio > HIGH_DROP_MIN_EXCLUSIVE_RATIO &&
    dropHeightRatio <= HIGH_DROP_MAX_INCLUSIVE_RATIO
  );
}

export interface CreatePhaseBOverlayMockEventInput {
  readonly eventType: 'MOCK_HIGH_DROP_LANDING' | 'MOCK_PET_GESTURE';
  readonly eventId: string;
  readonly timestamp: number;
  /** 僅 MOCK_HIGH_DROP_LANDING 使用 */
  readonly dropHeightRatio?: number;
}

export type CreatePhaseBOverlayMockEventResult =
  | { readonly ok: true; readonly event: PhaseBOverlayMockEvent }
  | {
      readonly ok: false;
      readonly reason: 'invalid_event_id' | 'invalid_timestamp' | 'drop_ratio_rejected' | 'unknown_event_type';
    };

/** RFC 9562 通用格式：8-4-4-4-12 十六進位、version 1～8、variant 10xx、不分大小寫（PO D6）。 */
const UUID_RFC9562_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** eventId 必須為 RFC 9562 UUID；建立端與接收端共用。 */
export function isValidOverlayEventId(id: unknown): id is string {
  return typeof id === 'string' && UUID_RFC9562_PATTERN.test(id);
}
function validId(id: unknown): id is string {
  return isValidOverlayEventId(id);
}
function validTimestamp(t: unknown): t is number {
  return typeof t === 'number' && Number.isFinite(t) && t >= 0;
}

export function createPhaseBOverlayMockEvent(
  input: CreatePhaseBOverlayMockEventInput,
): CreatePhaseBOverlayMockEventResult {
  if (!validId(input.eventId)) return { ok: false, reason: 'invalid_event_id' };
  if (!validTimestamp(input.timestamp)) return { ok: false, reason: 'invalid_timestamp' };
  const base = {
    contractVersion: 'phase-b-mock-v1',
    eventId: input.eventId,
    timestamp: input.timestamp,
    dryRunMockOnly: true,
  } as const;
  if (input.eventType === 'MOCK_PET_GESTURE') {
    return { ok: true, event: { ...base, eventType: 'MOCK_PET_GESTURE', dropHeightRatio: 0 } };
  }
  if (input.eventType === 'MOCK_HIGH_DROP_LANDING') {
    const ratio = input.dropHeightRatio;
    if (ratio === undefined || !shouldTriggerHighDrop(ratio)) return { ok: false, reason: 'drop_ratio_rejected' };
    return { ok: true, event: { ...base, eventType: 'MOCK_HIGH_DROP_LANDING', dropHeightRatio: ratio } };
  }
  return { ok: false, reason: 'unknown_event_type' };
}

export interface OverlayMockDiagnosticRecord {
  readonly eventId: string;
  readonly eventType: PhaseBOverlayMockEvent['eventType'];
  readonly receivedAt: number;
}

export interface HandlePhaseBOverlayMockOptions {
  /** 注入接收時間（ms） */
  readonly receivedAtMs: number;
  /** 記憶體診斷紀錄（僅 push，不落地） */
  readonly diagnostics?: OverlayMockDiagnosticRecord[];
}

export type HandlePhaseBOverlayMockResult =
  | { readonly ok: true; readonly ack: PhaseBOverlayMockAck }
  | { readonly ok: false; readonly reason: string };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Fail-Closed 處理器：非法事件一律拒絕、不拋錯、不寫入。
 *
 * 設計邊界（SHINUAN-BUG-QA-P1-01 M6-04，Manager 依 PO D1 授權之技術決定）：
 * 本函式為「無狀態純驗證器」，每次呼叫只檢查該次傳入之事件本身，不保留任何跨呼叫狀態。因此：
 * - 同一個 `eventId` 重播：只要事件本身通過驗證，每一次都會被接受（`ok: true`），不做去重；
 * - `timestamp` 倒置（後到事件之 `timestamp` 小於先前事件）：同樣各自驗證、一律接受，不做單調檢查；
 * - 每次 ack 之 `receivedAt` 等於當次 `options.receivedAtMs`；`options.diagnostics` 依呼叫順序逐筆累加；
 * - 不修改傳入之 `event` 物件。
 * 事件去重（eventId）與排序（timestamp）屬呼叫端責任，留待 Phase C 正式通道實作；
 * 本 Headless Mock 僅供契約驗證，不得視為已具備重播或亂序防護。
 *
 * 傳入 `event` 之 getter／Proxy trap 拋錯（Hostile accessor）亦於此邊界內攔截，回傳 `event_read_failed`（M6-03）。
 */
export function handlePhaseBOverlayMockEvent(
  event: unknown,
  options: HandlePhaseBOverlayMockOptions,
): HandlePhaseBOverlayMockResult {
  try {
    return handlePhaseBOverlayMockEventUnsafe(event, options);
  } catch {
    return { ok: false, reason: 'event_read_failed' };
  }
}

function handlePhaseBOverlayMockEventUnsafe(
  event: unknown,
  options: HandlePhaseBOverlayMockOptions,
): HandlePhaseBOverlayMockResult {
  if (!isRecord(event)) return { ok: false, reason: 'event_not_object' };
  if (event['contractVersion'] !== 'phase-b-mock-v1') return { ok: false, reason: 'contract_version_invalid' };
  if (event['dryRunMockOnly'] !== true) return { ok: false, reason: 'dry_run_flag_invalid' };
  const eventId = event['eventId'];
  if (!validId(eventId)) return { ok: false, reason: 'invalid_event_id' };
  if (!validTimestamp(event['timestamp'])) return { ok: false, reason: 'invalid_timestamp' };
  if (!validTimestamp(options.receivedAtMs)) return { ok: false, reason: 'invalid_received_at' };
  const eventType = event['eventType'];
  const ratio = event['dropHeightRatio'];
  let echoed: PhaseBEchoAnimationId;
  let type: PhaseBOverlayMockEvent['eventType'];
  if (eventType === 'MOCK_HIGH_DROP_LANDING') {
    if (typeof ratio !== 'number' || !shouldTriggerHighDrop(ratio)) return { ok: false, reason: 'drop_ratio_rejected' };
    echoed = 'idle';
    type = 'MOCK_HIGH_DROP_LANDING';
  } else if (eventType === 'MOCK_PET_GESTURE') {
    if (ratio !== 0) return { ok: false, reason: 'gesture_drop_ratio_must_be_zero' };
    echoed = 'pet';
    type = 'MOCK_PET_GESTURE';
  } else {
    return { ok: false, reason: 'unknown_event_type' };
  }
  if (!ECHO_ANIMATION_IDS.includes(echoed)) return { ok: false, reason: 'echo_animation_invalid' };
  options.diagnostics?.push({ eventId, eventType: type, receivedAt: options.receivedAtMs });
  return {
    ok: true,
    ack: { eventId, receivedAt: options.receivedAtMs, echoedAnimationId: echoed, persistedToStorage: false },
  };
}

export interface OverlayClock {
  nowMs(): number;
}

/** 注入式排程器；核心不直接呼叫 setTimeout。 */
export interface OverlayScheduler {
  /** 於 delayMs 後執行 callback，回傳可供取消的 handle。 */
  schedule(callback: () => void, delayMs: number): unknown;
  cancel(handle: unknown): void;
}

export type OverlayElapsedClassification = 'ok' | 'timeout';

/** 純判定 helper：elapsedMs >= timeoutMs（預設 2000）或非有限數即逾時。不包覆 task、不計時。 */
export function classifyOverlayElapsed(
  elapsedMs: number,
  timeoutMs: number = OVERLAY_TIMEOUT_MS,
): OverlayElapsedClassification {
  const limit = typeof timeoutMs === 'number' && Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : OVERLAY_TIMEOUT_MS;
  if (typeof elapsedMs !== 'number' || !Number.isFinite(elapsedMs) || elapsedMs >= limit) return 'timeout';
  return 'ok';
}

export interface InvokeWithOverlayDeadlineOptions {
  readonly clock?: OverlayClock;
  readonly scheduler?: OverlayScheduler;
  /** 預設 2000 */
  readonly timeoutMs?: number;
}

export type OverlayDeadlineResult<T> =
  | { readonly status: 'ok'; readonly value: T; readonly elapsedMs: number }
  | { readonly status: 'timeout_degraded'; readonly elapsedMs: number; readonly timeoutMs: number }
  | { readonly status: 'task_error_degraded'; readonly elapsedMs: number }
  /** 未注入 Clock／Scheduler（或其不可用）：Fail-Closed，不執行 task、不回報 elapsedMs。 */
  | { readonly status: 'timing_unavailable_degraded' };

/**
 * Deadline wrapper：以 Promise.race 於 timeoutMs 到達時降級（task 永不 resolve 亦會回傳）。
 * 必須注入 Clock 與 Scheduler，否則 Fail-Closed。實際原生層 deadline 屬 SHINUAN-B3-01b。
 */
export async function invokeWithOverlayDeadline<T>(
  task: () => T | Promise<T>,
  options: InvokeWithOverlayDeadlineOptions = {},
): Promise<OverlayDeadlineResult<T>> {
  const { clock, scheduler } = options;
  if (
    !clock ||
    typeof clock.nowMs !== 'function' ||
    !scheduler ||
    typeof scheduler.schedule !== 'function' ||
    typeof scheduler.cancel !== 'function'
  ) {
    return { status: 'timing_unavailable_degraded' };
  }
  const timeoutMs =
    typeof options.timeoutMs === 'number' && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs
      : OVERLAY_TIMEOUT_MS;
  /** adapter 拋錯一律視為時間不可用（Fail-Closed），不外拋。 */
  const safeNow = (): number | undefined => {
    try {
      const v = clock.nowMs();
      return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
    } catch {
      return undefined;
    }
  };
  const startMs = safeNow();
  if (startMs === undefined) return { status: 'timing_unavailable_degraded' };

  const elapsedNow = (): number | undefined => {
    const now = safeNow();
    return now === undefined ? undefined : now - startMs;
  };
  type Raced = { kind: 'value'; value: T } | { kind: 'error' } | { kind: 'deadline' };

  let handle: unknown;
  let resolveDeadline: (r: Raced) => void = () => undefined;
  const deadline = new Promise<Raced>((resolve) => {
    resolveDeadline = resolve;
  });
  try {
    handle = scheduler.schedule(() => resolveDeadline({ kind: 'deadline' }), timeoutMs);
  } catch {
    // 無法建立 deadline：不得在無保護下執行 task。
    return { status: 'timing_unavailable_degraded' };
  }
  const taskPromise: Promise<Raced> = (async (): Promise<Raced> => {
    try {
      return { kind: 'value', value: await task() };
    } catch {
      return { kind: 'error' };
    }
  })();

  const raced = await Promise.race([taskPromise, deadline]);
  try {
    scheduler.cancel(handle);
  } catch {
    // cancel 失敗不影響結果；已 settle 的 race 不受殘留計時器影響。
  }

  if (raced.kind === 'deadline') {
    const measured = elapsedNow();
    const elapsedMs = measured !== undefined ? Math.max(measured, timeoutMs) : timeoutMs;
    return { status: 'timeout_degraded', elapsedMs, timeoutMs };
  }
  const elapsedMs = elapsedNow();
  // 結束時間不可取得：不回報虛構 elapsed，也不放行 task value。
  if (elapsedMs === undefined) return { status: 'timing_unavailable_degraded' };
  if (raced.kind === 'error') return { status: 'task_error_degraded', elapsedMs };
  if (classifyOverlayElapsed(elapsedMs, timeoutMs) === 'timeout') {
    return { status: 'timeout_degraded', elapsedMs, timeoutMs };
  }
  return { status: 'ok', value: raced.value, elapsedMs };
}
