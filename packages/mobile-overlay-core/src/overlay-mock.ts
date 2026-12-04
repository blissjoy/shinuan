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

function validId(id: unknown): id is string {
  return typeof id === 'string' && id.trim() !== '';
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

/** Fail-Closed 處理器：非法事件一律拒絕、不拋錯、不寫入。 */
export function handlePhaseBOverlayMockEvent(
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

export interface InvokeWithOverlayTimeoutOptions {
  /** 離線確定性測試：直接注入已耗時（優先於 clock） */
  readonly elapsedMs?: number;
  readonly clock?: OverlayClock;
  /** 預設 2000；elapsedMs >= timeoutMs 即逾時 */
  readonly timeoutMs?: number;
}

export type OverlayTimeoutResult<T> =
  | { readonly status: 'ok'; readonly value: T; readonly elapsedMs: number }
  | { readonly status: 'timeout_degraded'; readonly elapsedMs: number; readonly timeoutMs: number }
  | { readonly status: 'task_error_degraded'; readonly elapsedMs: number };

function measure(options: InvokeWithOverlayTimeoutOptions, startMs: number): number {
  if (options.elapsedMs !== undefined) return options.elapsedMs;
  if (options.clock) return options.clock.nowMs() - startMs;
  return 0;
}

/** elapsedMs >= 2000 即逾時並降級；不拋錯。 */
export async function invokeWithOverlayTimeout<T>(
  task: () => T | Promise<T>,
  options: InvokeWithOverlayTimeoutOptions = {},
): Promise<OverlayTimeoutResult<T>> {
  const timeoutMs =
    typeof options.timeoutMs === 'number' && Number.isFinite(options.timeoutMs) && options.timeoutMs > 0
      ? options.timeoutMs
      : OVERLAY_TIMEOUT_MS;
  const startMs = options.clock?.nowMs() ?? 0;
  let value: T;
  try {
    value = await task();
  } catch {
    return { status: 'task_error_degraded', elapsedMs: measure(options, startMs) };
  }
  const elapsedMs = measure(options, startMs);
  if (!Number.isFinite(elapsedMs) || elapsedMs >= timeoutMs) {
    return { status: 'timeout_degraded', elapsedMs, timeoutMs };
  }
  return { status: 'ok', value, elapsedMs };
}
