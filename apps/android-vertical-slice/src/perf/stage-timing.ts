/**
 * 首次舞台載入分段計時儀表（Issue #182 第一段：只量測、不優化）。
 *
 * - 純 TS、不 import react-native，時鐘與計時器全部可注入，Node 可單測。
 * - 分段（皆為毫秒）：fetch、nativeDecode、poolBuild（資產池，行程內只做一次）、compose、slotClear、
 *   encodeWrite（原生編碼＋寫檔，17 槽累加）、riveLoad（RiveFileFactory.fromBytes＋ViewModel 契約核對）。
 *   ADR-005：原生解碼／編碼取代 TS pngDecode／encode 與 base64／slotWrite 往返。
 * - 總時間 `stageReadyAfterAdoptMs`：自 `beginStage`（舞台槽位開始合成）至 `endStage('ready')`（Rive 舞台就緒）。
 *   此為 App 內口徑；與 verify-s21 自 deep link adopt 起算之外部口徑差一段「領養→開始合成」的轉場時間。
 * - `encodeWrite` 為 17 槽累加值（另記次數）；`riveLoad` 為單次。
 * - JS 執行緒被佔住時間：以 {@link createEventLoopMonitor}（固定間隔計時器之延遲）估算，
 *   取載入期間最大延遲、延遲總和、超過門檻之次數。
 * - deep link 回應：每個指令記「接獲→結果」耗時、是否 ok、是否發生於舞台載入期間。
 * - 輸出：`endStage` 時以 `[ShinuanVS] STAGE_TIMING {json}` 寫 logcat（tag ReactNativeJS），
 *   並可經 deep link `read` 的 `data.stageTiming` 與診斷面板讀取。
 */

import { cutJsonBytes } from './bounded-string';

export type StageSegment =
  | 'fetch'
  | 'nativeDecode'
  | 'poolBuild'
  | 'compose'
  | 'slotClear'
  | 'encodeWrite'
  | 'rivFetch'
  | 'rivVerify'
  | 'rivLoadImage'
  | 'compositorBuild'
  | 'riveLoad';

export const STAGE_SEGMENTS: readonly StageSegment[] = [
  'fetch',
  'nativeDecode',
  'poolBuild',
  'compose',
  'slotClear',
  'encodeWrite',
  'rivFetch',
  'rivVerify',
  'rivLoadImage',
  'compositorBuild',
  'riveLoad',
];

export type StageOutcome = 'ready' | 'error' | 'superseded' | 'cancelled';

export interface SegmentStat {
  readonly ms: number;
  readonly count: number;
}

export interface EventLoopStats {
  readonly intervalMs: number;
  readonly blockThresholdMs: number;
  readonly ticks: number;
  /** 載入期間單次最大延遲（≈ JS 執行緒最長一次被佔住時間）。 */
  readonly maxLagMs: number;
  readonly totalLagMs: number;
  /** 延遲 ≥ blockThresholdMs 的次數。 */
  readonly blockedCount: number;
}

export interface DeepLinkRecord {
  readonly cmd: string;
  readonly ok: boolean;
  /** 接獲 handler → 結果 log 之耗時。 */
  readonly respondMs: number;
  readonly duringStageLoad: boolean;
}

export interface StageRunTiming {
  readonly stageKey: string;
  readonly outcome: StageOutcome;
  /** 即 stageReadyAfterAdoptMs（App 內口徑）；非 ready 時為已耗時。 */
  readonly stageReadyAfterAdoptMs: number;
  readonly segments: Readonly<Record<StageSegment, SegmentStat>>;
  /** 各分段加總（不含分段間之 JS 排程／渲染空檔）。 */
  readonly segmentSumMs: number;
  /** 總時間扣除分段加總，反映未被量到的空檔。 */
  readonly unaccountedMs: number;
  readonly eventLoop: EventLoopStats | null;
  /** 載入期間之 deep link 回應；最多保留最近 {@link MAX_RUN_DEEPLINKS} 筆（#186，避免 logcat 單行被截斷）。 */
  readonly deepLinks: readonly DeepLinkRecord[];
  /** 因超過上限而捨棄之較早筆數；無捨棄時不出現此欄位。 */
  readonly deepLinksDropped?: number;
}

/** #186：單筆 run 內 deepLinks 保留筆數上限（保留最近者）。 */
export const MAX_RUN_DEEPLINKS = 6;
/** #186：精簡版頂層 deepLinks 僅取最近此筆數（完整 snapshot() 仍維持最近 50 筆）。 */
export const COMPACT_DEEPLINKS = 5;
/** #186：精簡版 runs 摘要筆數。 */
export const COMPACT_RUNS = 3;
/** #186：cmd／stageKey 字串長度上限（防止不受控輸入撐大單行）。 */
export const MAX_CMD_CHARS = 24;
export const MAX_KEY_CHARS = 64;
/** #186 R2：logcat 限制為 UTF-8 bytes；cmd／stageKey 另以「JSON 跳脫後 bytes」截斷（CJK 3、emoji 4、跳脫 2～6）。 */
export const MAX_CMD_JSON_BYTES = 24;
export const MAX_KEY_JSON_BYTES = 64;
const cutKey = (s: string): string => cutJsonBytes(s, MAX_KEY_JSON_BYTES, MAX_KEY_CHARS);
const cutCmd = (s: string): string => cutJsonBytes(s, MAX_CMD_JSON_BYTES, MAX_CMD_CHARS);

/** #186：`read` 回傳用精簡快照；`last` 為完整（deepLinks 已受上限）紀錄，runs 僅摘要且不重複序列化。 */
export interface StageRunSummary {
  readonly stageKey: string;
  readonly outcome: StageOutcome;
  readonly stageReadyAfterAdoptMs: number;
}

export interface StageTimingCompactSnapshot {
  readonly active: { readonly stageKey: string; readonly elapsedMs: number } | null;
  readonly runCount: number;
  readonly runs: readonly StageRunSummary[];
  readonly last: StageRunTiming | null;
  readonly deepLinks: readonly DeepLinkRecord[];
}

export interface StageTimingSnapshot {
  readonly active: { readonly stageKey: string; readonly elapsedMs: number } | null;
  readonly runs: readonly StageRunTiming[];
  /** 最近一次完成之紀錄；尚無則 null。 */
  readonly last: StageRunTiming | null;
  /** 最近 50 筆 deep link 回應（含非載入期間）。 */
  readonly deepLinks: readonly DeepLinkRecord[];
}

// ---------------------------------------------------------------------------
// 事件迴圈延遲監看（JS 執行緒被佔住時間）
// ---------------------------------------------------------------------------

export interface EventLoopMonitorEnv {
  readonly now: () => number;
  readonly setInterval: (fn: () => void, ms: number) => unknown;
  readonly clearInterval: (handle: unknown) => void;
  readonly intervalMs?: number;
  readonly blockThresholdMs?: number;
}

export interface EventLoopMonitor {
  start(): void;
  /** 停止並回傳統計；未 start 回傳全零統計。 */
  stop(): EventLoopStats;
}

export const DEFAULT_LOOP_INTERVAL_MS = 50;
export const DEFAULT_BLOCK_THRESHOLD_MS = 100;

export function createEventLoopMonitor(env: EventLoopMonitorEnv): EventLoopMonitor {
  const intervalMs = env.intervalMs ?? DEFAULT_LOOP_INTERVAL_MS;
  const blockThresholdMs = env.blockThresholdMs ?? DEFAULT_BLOCK_THRESHOLD_MS;
  let handle: unknown = null;
  let running = false;
  let last = 0;
  let ticks = 0;
  let maxLag = 0;
  let totalLag = 0;
  let blocked = 0;

  const tick = (): void => {
    const t = env.now();
    const lag = Math.max(0, t - last - intervalMs);
    last = t;
    ticks += 1;
    totalLag += lag;
    if (lag > maxLag) maxLag = lag;
    if (lag >= blockThresholdMs) blocked += 1;
  };

  return {
    start() {
      if (running) return;
      running = true;
      ticks = 0;
      maxLag = 0;
      totalLag = 0;
      blocked = 0;
      last = env.now();
      handle = env.setInterval(tick, intervalMs);
    },
    stop() {
      if (running) {
        // 停止當下補算一次：若計時器尚未觸發即結束，仍能反映最後一段被佔住的時間
        tick();
        ticks -= 1;
        env.clearInterval(handle);
        handle = null;
        running = false;
      }
      return { intervalMs, blockThresholdMs, ticks, maxLagMs: maxLag, totalLagMs: totalLag, blockedCount: blocked };
    },
  };
}

// ---------------------------------------------------------------------------
// 分段紀錄器
// ---------------------------------------------------------------------------

export interface StageTimingRecorderEnv {
  readonly now: () => number;
  /** 提供則於 beginStage／endStage 啟停事件迴圈監看。 */
  readonly createMonitor?: () => EventLoopMonitor;
  /** 結構化輸出（例如 logEvent）；endStage 時呼叫 `('STAGE_TIMING', run)`。 */
  readonly log?: (event: string, data: unknown) => void;
  /** 保留之完成紀錄筆數上限，預設 20。 */
  readonly maxRuns?: number;
}

export interface StageTimingRecorder {
  beginStage(stageKey: string): void;
  /** 記錄一段耗時（同分段可多次累加）；非舞台載入期間時忽略。 */
  record(segment: StageSegment, ms: number): void;
  /** 資產池分段（行程內一次）；任何時間皆保留。 */
  recordPool(t: { readonly fetchMs: number; readonly decodeMs: number; readonly poolMs: number }): void;
  /** 計時包裝：同步或非同步 fn 皆可，例外照常拋出且仍記錄耗時。 */
  time<T>(segment: StageSegment, fn: () => T): T;
  /** 給 stageKey 時，僅當目前進行中的舞台為同一 key 才結束（避免舊舞台之延遲回呼誤結束新舞台）。 */
  endStage(outcome: StageOutcome, stageKey?: string): StageRunTiming | null;
  recordDeepLink(cmd: string, ok: boolean, respondMs: number): void;
  isActive(): boolean;
  snapshot(): StageTimingSnapshot;
  /** #186：長度有固定上限之精簡快照（deep link `read` 回傳用）。 */
  snapshotCompact(): StageTimingCompactSnapshot;
  reset(): void;
}

/** 診斷面板用單行摘要；無紀錄回 `—`。 */
export function formatStageTimingLine(run: StageRunTiming | null): string {
  if (!run) return '—';
  const parts = STAGE_SEGMENTS.map((s) => `${s} ${run.segments[s].ms}`);
  const loop = run.eventLoop ? `／最大阻塞 ${run.eventLoop.maxLagMs.toFixed(0)}ms` : '';
  return `${run.outcome} 總 ${run.stageReadyAfterAdoptMs}ms（${parts.join('、')}）${loop}`;
}

function emptySegments(): Record<StageSegment, SegmentStat> {
  const o = {} as Record<StageSegment, SegmentStat>;
  for (const s of STAGE_SEGMENTS) o[s] = { ms: 0, count: 0 };
  return o;
}

const round = (n: number): number => Math.round(n * 100) / 100;

export function createStageTimingRecorder(env: StageTimingRecorderEnv): StageTimingRecorder {
  const maxRuns = env.maxRuns ?? 20;
  let poolSegs: Partial<Record<StageSegment, SegmentStat>> = {};
  let active: {
    key: string;
    t0: number;
    segs: Record<StageSegment, SegmentStat>;
    monitor: EventLoopMonitor | null;
    deepLinks: DeepLinkRecord[];
    deepLinksDropped: number;
  } | null = null;
  let runs: StageRunTiming[] = [];
  let deepLinkAll: DeepLinkRecord[] = [];

  const add = (segs: Record<StageSegment, SegmentStat>, seg: StageSegment, ms: number): void => {
    // 只接受有限且非負之耗時；其餘忽略（不累加、不計 count）
    if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 0) return;
    const cur = segs[seg];
    segs[seg] = { ms: cur.ms + ms, count: cur.count + 1 };
  };

  const finish = (outcome: StageOutcome): StageRunTiming | null => {
    if (!active) return null;
    const a = active;
    active = null;
    const total = env.now() - a.t0;
    const eventLoop = a.monitor ? a.monitor.stop() : null;
    const segments = emptySegments();
    let sum = 0;
    for (const s of STAGE_SEGMENTS) {
      const st = a.segs[s].count > 0 ? a.segs[s] : poolSegs[s] ?? a.segs[s];
      segments[s] = { ms: round(st.ms), count: st.count };
      sum += st.ms;
    }
    const run: StageRunTiming = {
      stageKey: cutKey(a.key),
      outcome,
      stageReadyAfterAdoptMs: round(total),
      segments,
      segmentSumMs: round(sum),
      unaccountedMs: round(total - sum),
      eventLoop,
      deepLinks: a.deepLinks,
      ...(a.deepLinksDropped > 0 ? { deepLinksDropped: a.deepLinksDropped } : {}),
    };
    runs = [...runs, run].slice(-maxRuns);
    env.log?.('STAGE_TIMING', run);
    return run;
  };

  return {
    beginStage(stageKey) {
      if (active) finish('superseded');
      const monitor = env.createMonitor ? env.createMonitor() : null;
      active = { key: stageKey, t0: env.now(), segs: emptySegments(), monitor, deepLinks: [], deepLinksDropped: 0 };
      monitor?.start();
    },
    record(segment, ms) {
      if (active) add(active.segs, segment, ms);
    },
    recordPool(t) {
      const valid = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;
      const next: Partial<Record<StageSegment, SegmentStat>> = {};
      if (valid(t.fetchMs)) next.fetch = { ms: t.fetchMs, count: 1 };
      if (valid(t.decodeMs)) next.nativeDecode ={ ms: t.decodeMs, count: 1 };
      if (valid(t.poolMs)) next.poolBuild = { ms: t.poolMs, count: 1 };
      poolSegs = next;
    },
    time(segment, fn) {
      const t0 = env.now();
      // 記住啟動時之 stage 物件身分；完成時若已被 superseded／結束（active 不同）則忽略
      const owner = active;
      const done = (): void => {
        if (owner && active === owner) add(owner.segs, segment, env.now() - t0);
      };
      let r: ReturnType<typeof fn>;
      try {
        r = fn();
      } catch (e) {
        done();
        throw e;
      }
      if (r && typeof (r as { then?: unknown }).then === 'function') {
        return (r as unknown as Promise<unknown>).then(
          (v) => {
            done();
            return v;
          },
          (e: unknown) => {
            done();
            throw e;
          },
        ) as unknown as ReturnType<typeof fn>;
      }
      done();
      return r;
    },
    endStage(outcome, stageKey) {
      if (stageKey !== undefined && active?.key !== stageKey) return null;
      return finish(outcome);
    },
    recordDeepLink(cmd, ok, respondMs) {
      const rec: DeepLinkRecord = { cmd: cutCmd(String(cmd)), ok, respondMs: round(respondMs), duringStageLoad: active !== null };
      if (active) {
        active.deepLinks.push(rec);
        if (active.deepLinks.length > MAX_RUN_DEEPLINKS) {
          active.deepLinks.shift();
          active.deepLinksDropped += 1;
        }
      }
      deepLinkAll = [...deepLinkAll, rec].slice(-50);
    },
    isActive: () => active !== null,
    snapshot() {
      return {
        active: active ? { stageKey: active.key, elapsedMs: round(env.now() - active.t0) } : null,
        runs,
        last: runs.length > 0 ? (runs[runs.length - 1] ?? null) : null,
        deepLinks: deepLinkAll,
      };
    },
    snapshotCompact() {
      return {
        active: active ? { stageKey: cutKey(active.key), elapsedMs: round(env.now() - active.t0) } : null,
        runCount: runs.length,
        runs: runs.slice(-COMPACT_RUNS).map((r) => ({ stageKey: r.stageKey, outcome: r.outcome, stageReadyAfterAdoptMs: r.stageReadyAfterAdoptMs })),
        last: runs.length > 0 ? (runs[runs.length - 1] ?? null) : null,
        deepLinks: deepLinkAll.slice(-COMPACT_DEEPLINKS),
      };
    },
    reset() {
      if (active) active.monitor?.stop();
      active = null;
      poolSegs = {};
      runs = [];
      deepLinkAll = [];
    },
  };
}
