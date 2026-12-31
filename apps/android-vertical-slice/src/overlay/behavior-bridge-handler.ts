/**
 * #325 PR-2c：懸浮窗行為橋接的 App 端處理器（純 TS，不 import react-native；不讀系統時間）。
 *
 * 依設計稿 §3.2 與派工包第 8 節：
 * - 逐筆串行處理；同一 `(sessionId, seq)` 重送回同一份回覆，`sessionId` 改變或 `seq` 倒退即重置。
 * - 時鐘（D-263-20、D-263-61 P-3 B）：小幅倒退夾值；超過 `rollbackResetMs` 重建行為狀態，
 *   仍早於寵物時間者回 `rollback_frozen`，不推進、不計分。
 * - 雙擊（PRD §8.B.1-A）：兩次有效摸頭以原始 `nowMs` 計相差 0～800 ms，第 2 下帶 `double_tap`。
 * - 沒有可用 session（含存檔版本較新）回安全 `idle`，不計分；結算例外回上一個有效決策。
 */
import { mapTouchToStimulus } from '@shinuan/motion-physics/orchestration';
import { catCueOf, composeRive, createDoubleTap, readSnapshot, type BehaviorSnapshot, type BridgeOps, type CatCue, type GameSession, type SessionActionResult, type SessionHost } from '@shinuan/pet-session';
import {
  BRIDGE_SCHEMA_VERSION,
  parseRequest,
  serializeReply,
  type BehaviorReply,
  type BehaviorRequest,
  type BridgeClockState,
  type OverlayStimulus,
} from './behavior-bridge-protocol';

/** 時鐘倒退超過此值即重建行為狀態（契約 §7.3 第 3 點初值）。 */
export const ROLLBACK_RESET_MS = 5000;
/** 冪等快取保留筆數。 */
const REPLY_CACHE_LIMIT = 32;

export interface BehaviorBridgeHandlerDeps {
  readonly host: SessionHost;
  readonly log: (message: string) => void;
  readonly rollbackResetMs?: number;
  /** 危急旗標的顯示覆寫（測試指令）；只影響回覆內容，不影響結算。預設原值。 */
  readonly displayCritical?: (actual: boolean) => boolean;
  /** 玩家點了桌面上的貓，貓叫一聲；待機、巡邏與落地不呼叫。 */
  readonly onCat?: (cue: CatCue) => void;
}

export interface BehaviorBridgeHandler {
  /** 回傳回覆 JSON；請求格式或版本不符時為 `null`，呼叫端不送回覆，由懸浮窗逾時降級。不會 reject。 */
  handle(requestJson: string): Promise<string | null>;
}

const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

const safeIdle = (startedAt: number): BehaviorSnapshot => ({
  decision: { animationId: 'idle', tailState: 'neutral', iconIds: [], soundId: null, durationMs: 0 },
  display: { isSleeping: false, isHealthCritical: false },
  startedAt,
  endsAt: null,
  motionIntent: 'hold',
});

const behaviorKey = (s: BehaviorSnapshot): string => JSON.stringify([s.decision, s.startedAt, s.endsAt, s.motionIntent]);

export function createBehaviorBridgeHandler(deps: BehaviorBridgeHandlerDeps): BehaviorBridgeHandler {
  const { host } = deps;
  const rollbackResetMs = deps.rollbackResetMs ?? ROLLBACK_RESET_MS;
  const displayCritical = deps.displayCritical ?? ((actual: boolean): boolean => actual);
  const log = (message: string): void => {
    try {
      deps.log(`behavior-bridge: ${message}`);
    } catch {
      // 診斷輸出失敗不影響回覆。
    }
  };

  // --- 每個懸浮窗 sessionId 的狀態 ---
  let overlayId: string | null = null;
  let maxSeq = 0;
  const cache = new Map<number, string>();
  let previousCore = 0;
  let lastKey: string | null = null;

  // --- 每個 Game Session 的狀態 ---
  let gameSession: GameSession | null = null;
  /** 以原始 `nowMs` 判斷。 */
  const headTaps = createDoubleTap();
  let lastGood: BehaviorSnapshot | null = null;
  /** 時鐘大幅回退凍結中；避免凍結期間每次請求都重建。 */
  let frozen = false;

  const resetOverlay = (id: string): void => {
    overlayId = id;
    maxSeq = 0;
    cache.clear();
    previousCore = 0;
    lastKey = null;
    headTaps.reset();
  };

  const bindGameSession = (session: GameSession | null): void => {
    if (session === gameSession) return;
    gameSession = session;
    headTaps.reset();
    lastGood = null;
    frozen = false;
  };

  const compose = (
    req: BehaviorRequest,
    s: BehaviorSnapshot,
    opts: { readonly now: number; readonly changed: boolean; readonly clockState?: BridgeClockState },
  ): BehaviorReply => {
    const display = { ...s.display, isHealthCritical: displayCritical(s.display.isHealthCritical) };
    const reply: BehaviorReply = {
      schemaVersion: BRIDGE_SCHEMA_VERSION,
      sessionId: req.sessionId,
      seq: req.seq,
      clockState: opts.clockState ?? 'ok',
      decision: s.decision,
      isHealthCritical: display.isHealthCritical,
      startedAt: s.startedAt,
      endsAt: s.endsAt,
      changed: opts.changed,
      motionIntent: s.motionIntent,
      ...composeRive({ ...s, display }, opts.now, previousCore),
      ...(gameSession?.needsReturnHome() === true && {
        returnHome: gameSession.getEngine().getBehaviorState().activePriority === 90 ? 'after_action' : 'now',
      }),
      ...(s.iconChangesAt != null && s.iconChangesAt > opts.now && { iconChangesAt: s.iconChangesAt }),
    };
    previousCore = reply.rive.coreAnimIndex;
    return reply;
  };

  /** 安全待機的起始時間固定為首次使用時：每次都換新會讓懸浮窗視為新決策，重置眨眼與觸碰反應。 */
  let safeSince: number | null = null;
  const stableSafeIdle = (now: number): BehaviorSnapshot => safeIdle((safeSince ??= now));

  /** 沒有可用 session：安全決策，不計分。 */
  const safeReply = (req: BehaviorRequest): BehaviorReply => {
    bindGameSession(null);
    lastKey = null;
    return compose(req, stableSafeIdle(req.nowMs), { now: req.nowMs, changed: false });
  };

  /** 結算例外：上一個有效決策；尚無則安全 `idle`。 */
  const fallbackReply = (req: BehaviorRequest, now: number): BehaviorReply => {
    headTaps.reset();
    return compose(req, lastGood ?? stableSafeIdle(now), { now, changed: false });
  };

  const applyStimulus = async (
    session: GameSession,
    ops: BridgeOps,
    stimulus: OverlayStimulus,
    req: BehaviorRequest,
    now: number,
  ): Promise<SessionActionResult | null> => {
    const sample = { wallMs: now, timezoneOffsetMinutes: req.timezoneOffsetMinutes };
    switch (stimulus.kind) {
      case 'double_tap':
        log('收到保留刺激 double_tap，略過');
        return null;
      case 'landed':
        return ops.applyLanding(stimulus.dropHeightRatio, sample, stimulus.afterDrag === true);
      case 'touch': {
        const before = session.getEngine().getState().pet;
        const heard = (kind: 'pet' | 'poke', result: SessionActionResult): SessionActionResult => {
          const cue = catCueOf(kind, before, result);
          if (cue !== null) deps.onCat?.(cue);
          return result;
        };
        if (mapTouchToStimulus(stimulus.region, now).type === 'PokePet') {
          headTaps.reset();
          return heard('poke', await ops.applyInteraction('poke', sample));
        }
        const result = await ops.applyInteraction('pet', sample, headTaps.isSecond(req.nowMs) ? 'double_tap' : undefined);
        headTaps.note(req.nowMs, result.ok && result.outcome?.status === 'executed');
        return heard('pet', result);
      }
    }
  };

  const settle = async (
    req: BehaviorRequest,
    session: GameSession,
    ops: BridgeOps,
  ): Promise<{ readonly reply: BehaviorReply; readonly settled: boolean }> => {
    const engine = session.getEngine();
    const { lastEvaluatedAt } = engine.getBehaviorState();
    if (!frozen && lastEvaluatedAt !== null && lastEvaluatedAt - req.nowMs > rollbackResetMs) {
      log(`時鐘倒退 ${lastEvaluatedAt - req.nowMs} ms，重建行為狀態`);
      ops.resetBehaviorRuntime();
      headTaps.reset();
    }
    const known = Math.max(engine.getBehaviorState().lastEvaluatedAt ?? -Infinity, engine.getState().pet.lastSimulatedAt);
    if (known - req.nowMs > rollbackResetMs) {
      frozen = true;
      headTaps.reset();
      const reply = compose(req, readSnapshot(session, known), { now: known, changed: false, clockState: 'rollback_frozen' });
      return { reply, settled: false };
    }
    frozen = false;

    const now = Math.max(req.nowMs, known);
    let settled = false;
    let engineFailed = false;
    const note = (result: SessionActionResult): void => {
      if (result.ok) {
        settled = true;
        if (result.saveFailed) log('跨日存檔失敗，下次再試');
        return;
      }
      log(`結算失敗（${result.kind}）`);
      if (result.kind === 'ENGINE_ERROR') engineFailed = true;
    };
    let handled = false;
    for (const stimulus of req.stimuli) {
      const result = await applyStimulus(session, ops, stimulus, req, now);
      if (result === null) continue;
      handled = true;
      note(result);
      if (engineFailed) break;
    }
    if (!handled) note(await ops.advanceForBridge({ wallMs: now, timezoneOffsetMinutes: req.timezoneOffsetMinutes }));
    if (engineFailed) return { reply: fallbackReply(req, now), settled };

    const snapshot = readSnapshot(session, now);
    const key = behaviorKey(snapshot);
    const reply = compose(req, snapshot, { now, changed: key !== lastKey });
    lastKey = key;
    lastGood = snapshot;
    return { reply, settled };
  };

  const process = async (req: BehaviorRequest): Promise<BehaviorReply> => {
    const session = host.getSession();
    if (session === null) return safeReply(req);
    bindGameSession(session);
    try {
      const done = await session.runBridge(req.affordances, async (ops) =>
        // 排隊期間可能已重置或換貓。
        host.getSession() === session ? settle(req, session, ops) : null,
      );
      if (done === null || host.getSession() !== session) return safeReply(req);
      if (done.settled) host.notifySettled(session);
      return done.reply;
    } catch (e) {
      log(`處理例外（${errorText(e)}）`);
      return fallbackReply(req, req.nowMs);
    }
  };

  const handleOne = async (requestJson: string): Promise<string | null> => {
    const parsed = parseRequest(requestJson);
    if (!parsed.ok) {
      log(`請求不處理（${parsed.kind}：${parsed.detail}）`);
      return null;
    }
    const req = parsed.request;
    if (req.sessionId !== overlayId) resetOverlay(req.sessionId);
    const cached = cache.get(req.seq);
    if (cached !== undefined) return cached;
    if (req.seq < maxSeq) {
      log(`seq 倒退（${maxSeq} → ${req.seq}），重置`);
      resetOverlay(req.sessionId);
    }
    const json = serializeReply(await process(req));
    maxSeq = req.seq;
    cache.set(req.seq, json);
    for (const oldest of cache.keys()) {
      if (cache.size <= REPLY_CACHE_LIMIT) break;
      cache.delete(oldest);
    }
    return json;
  };

  let tail: Promise<unknown> = Promise.resolve();
  return {
    handle: (requestJson) => {
      const run = tail.then(() => handleOne(requestJson));
      tail = run.catch(() => undefined);
      return run;
    },
  };
}
