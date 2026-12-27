/**
 * L2 單步物理 stepMotion（#324 批 2；契約 docs/architecture/BEHAVIOR-LAYER-CONTRACT.md §4）。
 * 移植自 Kotlin DesktopBehaviorEngine.kt 的 onScreenResized／setPlatforms／onDrag*／startFalling／landOn／
 * tickMove／tickJumpPrep／tickJumpAir／tickFalling（行號見各段註解）；L1 決策部分（休息、打盹、待機抽樣）不移植。
 * 純函式：不改輸入 state，亂數只用 input.rng（映射 design.md §4.4：nextBoolean ≡ next() < 0.5、
 * nextInt(n) ≡ floor(next()·n)、nextFloat ≡ next()）。
 *
 * 單步處理順序（固定）：
 * 1. 首次 step：對應 Kotlin start() 之 startFalling（:212-226）；之後偵測 world.screen 寬高變更，等價 onScreenResized（:169-198，契約 §4 第 5 點）。
 * 2. 站立平台消失（對應 setPlatforms :201-209）→ PlatformLost＋落下。
 * 3. pointer（onDragStart／onDragMove／onDragEnd :230-255）。
 *    走路與奔跑的加減速、折返停頓為 #291 新增，側走時序為 #292 新增，皆不在原 Kotlin 內。
 * 4. intent（只在 grounded／walking 受理；其餘相位忽略，design.md §3.4）。
 * 5. 以 dtMs 推進物理（tick :311-358 之 L2 分支）。
 */
import {
  EDGE_TURN_PAUSE_S,
  GRAVITY_SCREENS_PER_SEC2,
  JUMP_AIR_SAFETY_S,
  JUMP_PREP_MS,
  LAND_SQUASH_MS,
  MAX_DT_MS,
  PEAK_CLEARANCE_RATIO,
  RUN_ACCEL_CATS_PER_SEC2,
  RUN_REVERSE_MIN_S,
  RUN_REVERSE_PAUSE_S,
  RUN_REVERSE_SPAN_S,
  RUN_SPEED_CATS_PER_SEC,
  SCREEN_FLOOR_Y_NORM,
  SIDE_CROUCH_MS,
  SIDE_NO_ROOM_NORM,
  SIDE_RETURN_MS,
  SIDE_RISE_MS,
  SIDE_SETTLE_MS,
  SIDE_TURN_MS,
  WALK_ACCEL_CATS_PER_SEC2,
  WALK_SPEED_CATS_PER_SEC,
} from './constants';
import {
  computeJumpArc,
  findDock,
  findOneWayLandingPlatform,
  jumpTargets,
  platformById,
  walkRange,
} from './geometry';
import type { MotionState, SideWalkState } from './state';
import type { MotionEvent, MotionFrame, MotionIntent, MotionStepInput, MotionStepOutput, MotionWorld, Platform, ScreenBounds, SideStage, WalkRange } from './types';
import type { RandomGenerator } from '@shinuan/contracts';

type Mutable<T> = { -readonly [K in keyof T]: T[K] };
type S = Mutable<MotionState>;

const JUMP_PREP_SEC = JUMP_PREP_MS / 1000;
const LAND_SQUASH_SEC = LAND_SQUASH_MS / 1000;

/** 側走各階段時間（毫秒，#292）；stride 沒有固定時間。 */
const SIDE_STAGE_MS: Readonly<Record<Exclude<SideStage, 'stride'>, number>> = {
  rise: SIDE_RISE_MS,
  turn: SIDE_TURN_MS,
  crouch: SIDE_CROUCH_MS,
  settle: SIDE_SETTLE_MS,
  return: SIDE_RETURN_MS,
};

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(Math.max(n, lo), hi);
}

/** 站立相位：平台消失時須落下（對應 setPlatforms 的 grounded 清單中屬 L2 者，:203-207）。 */
function isStanding(s: S): boolean {
  return s.phase === 'grounded' || s.phase === 'walking' || s.phase === 'landing_squash' || s.phase === 'jump_prep';
}

/** landOn（:555-566）：貼齊平台、夾 walkRange、進入落地擠壓並產出 Landed。 */
function landOn(s: S, p: Platform, world: MotionWorld, events: MotionEvent[]): void {
  s.footYNorm = p.yNorm;
  const range = walkRange(p, world.screen);
  if (range !== null) s.centerXNorm = clamp(s.centerXNorm, range.lo, range.hi);
  const start = s.airStartFootYNorm ?? s.footYNorm;
  const source = s.airSource ?? 'fall';
  s.platformId = p.id;
  s.velocityXNormPerSec = 0;
  s.velocityYNormPerSec = 0;
  s.phase = 'landing_squash';
  s.phaseTimerSec = LAND_SQUASH_SEC;
  s.locomotion = 'none';
  s.jumpTargetId = null;
  s.airStartFootYNorm = null;
  s.airSource = null;
  events.push({ type: 'Landed', platformId: p.id, dropHeightRatio: s.footYNorm - start, source });
}

/**
 * 缺 dock 時之保底落點 yNorm=1（D-263-45 第 3 點）：無平台可站，platformId 為 null。
 * 產出 Landed（platformId=null）：Kotlin 缺 dock 時回退預設格線（DesktopBehaviorEngine.kt:202），貓仍會著陸並觸發落地事件，
 * 故保底落點比照產出，維持落地反應一致（D-263-47）。
 */
function landOnFloor(s: S, events: MotionEvent[]): void {
  const start = s.airStartFootYNorm ?? SCREEN_FLOOR_Y_NORM;
  const source = s.airSource ?? 'fall';
  s.footYNorm = SCREEN_FLOOR_Y_NORM;
  s.platformId = null;
  s.velocityXNormPerSec = 0;
  s.velocityYNormPerSec = 0;
  s.phase = 'landing_squash';
  s.phaseTimerSec = LAND_SQUASH_SEC;
  s.locomotion = 'none';
  s.jumpTargetId = null;
  s.airStartFootYNorm = null;
  s.airSource = null;
  events.push({ type: 'Landed', platformId: null, dropHeightRatio: s.footYNorm - start, source });
}

/** startFalling（:540-553）：清速度；已在 dock 線以下直接落在 dock（缺 dock 時以 yNorm=1 為線）。 */
function startFalling(s: S, world: MotionWorld, events: MotionEvent[]): void {
  const keepStart = s.phase === 'falling' && s.airStartFootYNorm !== null;
  s.phase = 'falling';
  s.velocityXNormPerSec = 0;
  s.velocityYNormPerSec = 0;
  s.airTimeSec = 0;
  s.jumpTargetId = null;
  s.platformId = null;
  s.locomotion = 'none';
  s.airSource = 'fall';
  if (!keepStart) s.airStartFootYNorm = s.footYNorm;
  const dock = findDock(world.platforms);
  if (dock !== null) {
    if (s.footYNorm >= dock.yNorm) landOn(s, dock, world, events);
  } else if (s.footYNorm >= SCREEN_FLOOR_Y_NORM) {
    landOnFloor(s, events);
  }
}

function loseFooting(s: S, world: MotionWorld, events: MotionEvent[]): void {
  if (s.platformId !== null) events.push({ type: 'PlatformLost', platformId: s.platformId });
  startFalling(s, world, events);
}

/** onScreenResized（:169-198）之正規化等價處理（契約 §4 第 5 點）：不再縮放，只夾值與依相位處理。 */
function onScreenResized(s: S, world: MotionWorld, events: MotionEvent[]): void {
  s.centerXNorm = clamp(s.centerXNorm, 0, 1);
  s.footYNorm = clamp(s.footYNorm, 0, 1);
  switch (s.phase) {
    case 'dragging':
      return;
    case 'falling': {
      s.velocityXNormPerSec = 0;
      const dock = findDock(world.platforms);
      if (s.footYNorm >= (dock?.yNorm ?? SCREEN_FLOOR_Y_NORM)) startFalling(s, world, events);
      return;
    }
    case 'jump_prep':
    case 'jump_air':
      startFalling(s, world, events);
      return;
    default: {
      const cur = platformById(world.platforms, s.platformId);
      if (cur === null) {
        if (s.platformId !== null) loseFooting(s, world, events);
        return;
      }
      s.footYNorm = cur.yNorm;
      const range = walkRange(cur, world.screen);
      s.centerXNorm = range !== null ? clamp(s.centerXNorm, range.lo, range.hi) : clamp(s.centerXNorm, cur.x1Norm, cur.x2Norm);
    }
  }
}

function applyPointer(s: S, input: MotionStepInput, events: MotionEvent[]): void {
  const pointer = input.pointer;
  if (pointer === undefined) return;
  if (pointer.kind === 'drag_start') {
    if (s.phase === 'dragging') return;
    s.phase = 'dragging';
    s.velocityXNormPerSec = 0;
    s.velocityYNormPerSec = 0;
    s.platformId = null;
    s.locomotion = 'none';
    s.jumpTargetId = null;
    s.airStartFootYNorm = null;
    s.airSource = null;
    events.push({ type: 'DragStarted' });
    return;
  }
  if (s.phase !== 'dragging') return;
  if (pointer.kind === 'drag_move') {
    s.centerXNorm = clamp(pointer.xNorm, 0, 1);
    s.footYNorm = clamp(pointer.yNorm, 0, 1);
    return;
  }
  const after: MotionEvent[] = [];
  startFalling(s, input.world, after);
  const phaseAfter: string = s.phase as string; // startFalling 可能已改相位（TS 窄化不追蹤）
  events.push({ type: 'DragEnded', fell: phaseAfter === 'falling' }, ...after);
}

const drawReverseTimer = (rng: RandomGenerator): number => RUN_REVERSE_MIN_S + rng.next() * RUN_REVERSE_SPAN_S;

function startMove(s: S, kind: 'walk' | 'run', input: MotionStepInput, range: WalkRange): void {
  const rng = input.rng;
  // enterWalk（:483-494）：方向 nextBoolean（:486）；奔跑另抽折返間隔（:487）
  s.moveDir = rng.next() < 0.5 ? 1 : -1;
  if (kind === 'run') s.reverseTimerSec = drawReverseTimer(rng);
  s.side = null;
  if (kind === 'walk' && input.sideWalk === true) {
    const left = s.centerXNorm - range.lo;
    const right = range.hi - s.centerXNorm;
    const [ahead, behind] = s.moveDir === 1 ? [right, left] : [left, right];
    if (ahead <= SIDE_NO_ROOM_NORM && behind > SIDE_NO_ROOM_NORM) s.moveDir = s.moveDir === 1 ? -1 : 1;
    enterSideStage(s, 'rise', 'enter');
  }
  s.facing = s.moveDir;
  s.velocityXNormPerSec = 0;
  s.turnPauseSec = 0;
  s.locomotion = kind;
  s.phase = 'walking';
}

/** 停在原地。 */
function toGrounded(s: S): void {
  s.side = null;
  s.phase = 'grounded';
  s.locomotion = 'none';
  s.velocityXNormPerSec = 0;
  s.turnPauseSec = 0;
}

function enterSideStage(s: S, stage: SideStage, path: SideWalkState['path'], elapsedMs = 0): void {
  s.side = { stage, path, elapsedMs };
  s.velocityXNormPerSec = 0;
}

/** 側走中先處理中斷與停步；回傳 true 表示本步不再處理意圖（契約 §4 第 10 點）。 */
function applySideIntent(s: S, side: SideWalkState, input: MotionStepInput): boolean {
  const { world, intent } = input;
  const cur = platformById(world.platforms, s.platformId);
  if (intent.kind === 'hold' || cur === null || walkRange(cur, world.screen) === null) {
    toGrounded(s);
    return false;
  }
  if (input.sideWalk !== true) {
    if (side.path === 'stop') toGrounded(s);
    else {
      s.side = null;
      s.facing = s.moveDir;
    }
    return false;
  }
  if (side.stage === 'return') {
    if (intent.kind === 'stop') s.side = { ...side, path: 'stop' };
    return true;
  }
  if (intent.kind === 'run' || intent.kind === 'jump_to') {
    s.side = null;
    return false;
  }
  if (intent.kind !== 'stop' || s.velocityXNormPerSec !== 0) return false; // 移動中由 tickMove 減速
  if (side.stage === 'rise' || (side.stage === 'turn' && side.elapsedMs === 0)) return false; // 還是正面，直接站立
  enterSideStage(s, 'return', 'stop', side.stage === 'turn' ? SIDE_RETURN_MS - side.elapsedMs : 0);
  return true;
}

function applyIntent(s: S, input: MotionStepInput, events: MotionEvent[]): void {
  if (s.phase !== 'grounded' && s.phase !== 'walking') return;
  if (s.side !== null && applySideIntent(s, s.side, input)) return;
  const { world, intent, rng } = input;
  const cur = platformById(world.platforms, s.platformId);
  switch (intent.kind) {
    case 'hold':
      toGrounded(s);
      return;
    case 'stop':
      if (s.velocityXNormPerSec === 0) toGrounded(s); // 還在動時由 tickMove 減速
      return;
    case 'walk':
    case 'run': {
      // 不可走（窄方塊或範圍不成立）視同 hold（:506、:580-583）
      const range = cur !== null ? walkRange(cur, world.screen) : null;
      if (range === null) {
        toGrounded(s);
        return;
      }
      if (s.phase === 'walking' && s.locomotion === intent.kind) return;
      startMove(s, intent.kind, input, range);
      return;
    }
    case 'jump_to': {
      const targets = jumpTargets(cur, s.centerXNorm, world.platforms, world.screen);
      if (targets.length === 0) return;
      let target: Platform | undefined;
      if (intent.platformId !== undefined) {
        target = targets.find(p => p.id === intent.platformId);
      } else {
        target = targets[Math.min(Math.floor(rng.next() * targets.length), targets.length - 1)]; // :520
      }
      if (target === undefined) return; // 指定目標不合格：不做任何事（design.md §3.4）
      // enterJumpPrep（:526-538）
      const range = walkRange(target, world.screen);
      const tx = range !== null ? range.lo + rng.next() * (range.hi - range.lo) : (target.x1Norm + target.x2Norm) / 2;
      s.jumpTargetId = target.id;
      s.jumpTargetXNorm = tx;
      s.jumpTargetFootYNorm = target.yNorm;
      s.phase = 'jump_prep';
      s.phaseTimerSec = JUMP_PREP_SEC;
      s.locomotion = 'none';
      s.velocityXNormPerSec = 0;
      s.facing = tx >= s.centerXNorm ? 1 : -1;
      events.push({ type: 'JumpStarted', toPlatformId: target.id });
      return;
    }
  }
}

/** 已停住：轉身，停頓後才往回走。 */
function turnAround(s: S, dir: -1 | 1, pauseSec: number, rng: RandomGenerator): void {
  s.velocityXNormPerSec = 0;
  s.moveDir = dir;
  s.facing = dir;
  s.turnPauseSec = pauseSec;
  if (s.locomotion === 'run' && s.reverseTimerSec <= 0) s.reverseTimerSec = drawReverseTimer(rng);
}

/** 推進不移動的側走階段；剩餘時間帶到下一階段，回傳可用於移動的毫秒數。 */
function tickSideStages(s: S, dtMs: number, intent: MotionIntent): number {
  let left = dtMs;
  while (s.side !== null && s.side.stage !== 'stride') {
    const { stage, path, elapsedMs } = s.side;
    const need = SIDE_STAGE_MS[stage] - elapsedMs;
    if (left < need) {
      s.side = { stage, path, elapsedMs: elapsedMs + left };
      return 0;
    }
    left -= need;
    switch (stage) {
      case 'rise':
        enterSideStage(s, 'turn', path);
        break;
      case 'turn':
        enterSideStage(s, 'crouch', path);
        break;
      case 'crouch':
        enterSideStage(s, path === 'reverse' ? 'stride' : 'settle', path);
        break;
      case 'settle':
        enterSideStage(s, 'stride', path);
        break;
      case 'return':
        if (path === 'stop' || intent.kind !== 'walk') {
          toGrounded(s); // 新動作從下一步開始處理
          return 0;
        }
        s.facing = s.moveDir;
        enterSideStage(s, 'turn', path);
    }
  }
  return left;
}

/** 走路與奔跑一步：起步加速、停步與折返先減速，到平台邊剛好停住（#291）。 */
function tickMove(s: S, dtMs: number, input: MotionStepInput, events: MotionEvent[]): void {
  const { world, rng } = input;
  const cur = platformById(world.platforms, s.platformId);
  const range = cur !== null ? walkRange(cur, world.screen) : null;
  if (range === null) {
    toGrounded(s);
    return;
  }
  s.centerXNorm = clamp(s.centerXNorm, range.lo, range.hi); // 途中平台換位置或變窄時立即回到範圍內
  const moveMs = s.side !== null ? tickSideStages(s, dtMs, input.intent) : dtMs;
  if (moveMs === 0) return;
  const dt = moveMs / 1000;
  if (s.side !== null) s.side = { ...s.side, elapsedMs: s.side.elapsedMs + moveMs };
  const catW = world.screen.catWidthPx / world.screen.widthPx;
  const run = s.locomotion === 'run';
  const accel = catW * (run ? RUN_ACCEL_CATS_PER_SEC2 : WALK_ACCEL_CATS_PER_SEC2);
  const stopping = input.intent.kind === 'stop';

  if (s.turnPauseSec > 0) {
    s.turnPauseSec -= dt;
    return;
  }
  if (run && !stopping) s.reverseTimerSec -= dt;
  const braking = stopping || (run && s.reverseTimerSec <= 0);

  // 速度大小：依加速度趨近目標，並不得超過在平台邊停得住的速度。
  const before = Math.abs(s.velocityXNormPerSec);
  const toEdge = Math.max(0, s.moveDir === 1 ? range.hi - s.centerXNorm : s.centerXNorm - range.lo);
  const wanted = braking
    ? Math.max(0, before - accel * dt)
    : Math.min(before + accel * dt, catW * (run ? RUN_SPEED_CATS_PER_SEC : WALK_SPEED_CATS_PER_SEC));
  const speed = Math.min(wanted, Math.sqrt(2 * accel * toEdge));
  s.velocityXNormPerSec = s.moveDir * speed;
  const reachedEdge = speed * dt >= toEdge;
  s.centerXNorm = reachedEdge ? (s.moveDir === 1 ? range.hi : range.lo) : s.centerXNorm + s.moveDir * speed * dt;

  if (stopping) {
    if (speed !== 0 && !reachedEdge) return;
    if (s.side !== null) enterSideStage(s, 'return', 'stop');
    else toGrounded(s);
  } else if (reachedEdge) {
    if (s.side !== null) {
      s.moveDir = s.moveDir === 1 ? -1 : 1; // facing 到 turn 才換
      enterSideStage(s, 'return', 'reverse');
    } else turnAround(s, s.moveDir === 1 ? -1 : 1, EDGE_TURN_PAUSE_S, rng);
    events.push({ type: 'WalkReachedEdge' });
  } else if (braking && speed === 0) {
    turnAround(s, s.moveDir === 1 ? -1 : 1, RUN_REVERSE_PAUSE_S, rng);
  }
}

/** tickJumpPrep（:609-623）。 */
function tickJumpPrep(s: S, dt: number): void {
  s.phaseTimerSec -= dt;
  if (s.phaseTimerSec > 0) return;
  const arc = computeJumpArc(
    s.centerXNorm,
    s.footYNorm,
    s.jumpTargetXNorm,
    s.jumpTargetFootYNorm,
    GRAVITY_SCREENS_PER_SEC2,
    PEAK_CLEARANCE_RATIO,
  );
  s.velocityXNormPerSec = arc.vx;
  s.velocityYNormPerSec = arc.vy;
  s.arcTotalSec = arc.tUp + arc.tDown;
  s.airTimeSec = 0;
  s.phase = 'jump_air';
  s.platformId = null;
  s.airStartFootYNorm = s.footYNorm;
  s.airSource = 'jump';
  s.facing = s.jumpTargetXNorm < s.centerXNorm ? -1 : 1;
}

/** tickJumpAir（:625-651）。 */
function tickJumpAir(s: S, dt: number, world: MotionWorld, events: MotionEvent[]): void {
  const prevY = s.footYNorm;
  const prevVy = s.velocityYNormPerSec;
  s.velocityYNormPerSec += GRAVITY_SCREENS_PER_SEC2 * dt;
  s.footYNorm += s.velocityYNormPerSec * dt;
  s.centerXNorm = clamp(s.centerXNorm + s.velocityXNormPerSec * dt, 0, 1);
  s.airTimeSec += dt;
  const landing =
    s.velocityYNormPerSec > 0
      ? findOneWayLandingPlatform(world.platforms, prevY, s.footYNorm, s.velocityYNormPerSec, s.centerXNorm, s.jumpTargetId)
      : null;
  if (landing !== null) {
    landOn(s, landing, world, events);
    return;
  }
  if (s.airTimeSec > s.arcTotalSec + JUMP_AIR_SAFETY_S || (prevVy > 0 && s.footYNorm >= SCREEN_FLOOR_Y_NORM)) {
    const t = platformById(world.platforms, s.jumpTargetId) ?? findDock(world.platforms);
    if (t !== null) {
      s.centerXNorm = clamp(s.jumpTargetXNorm, 0, 1);
      landOn(s, t, world, events);
    } else if (s.footYNorm >= SCREEN_FLOOR_Y_NORM) {
      landOnFloor(s, events);
    }
  }
}

/** tickFalling（:653-671）：只改 Y。 */
function tickFalling(s: S, dt: number, world: MotionWorld, events: MotionEvent[]): void {
  const prevY = s.footYNorm;
  s.velocityYNormPerSec += GRAVITY_SCREENS_PER_SEC2 * dt;
  s.footYNorm += s.velocityYNormPerSec * dt;
  const landing = findOneWayLandingPlatform(world.platforms, prevY, s.footYNorm, s.velocityYNormPerSec, s.centerXNorm, null);
  if (landing !== null) {
    landOn(s, landing, world, events);
    return;
  }
  if (s.footYNorm >= SCREEN_FLOOR_Y_NORM) {
    const dock = findDock(world.platforms);
    if (dock !== null) landOn(s, dock, world, events);
    else landOnFloor(s, events);
  }
}

function toFrame(s: S, screen: ScreenBounds): MotionFrame {
  return {
    phase: s.phase,
    centerXNorm: s.centerXNorm,
    footYNorm: s.footYNorm,
    facing: s.facing,
    platformId: s.platformId,
    velocityYNormPerSec: s.velocityYNormPerSec,
    ...(s.side !== null
      ? { side: { stage: s.side.stage, elapsedMs: s.side.elapsedMs, speedCatsPerSec: (Math.abs(s.velocityXNormPerSec) * screen.widthPx) / screen.catWidthPx } }
      : {}),
  };
}

/** 單一尺寸有效性（對應 Kotlin setScreen :155-165：isFinite 且 > 0 才採用，否則保留前值）。 */
function validDim(v: number): boolean {
  return Number.isFinite(v) && v > 0;
}

export function stepMotion(state: MotionState, rawInput: MotionStepInput): { state: MotionState; output: MotionStepOutput } {
  const s: S = { ...state };
  const events: MotionEvent[] = [];
  // 入口防護：寬／高／貓寬各自非有限或 <=0 時保留前次有效值（無前值則沿用輸入）。
  const prev = state.screen;
  const raw = rawInput.world.screen;
  const screen = {
    widthPx: validDim(raw.widthPx) || prev === null ? raw.widthPx : prev.widthPx,
    heightPx: validDim(raw.heightPx) || prev === null ? raw.heightPx : prev.heightPx,
    catWidthPx: validDim(raw.catWidthPx) || prev === null ? raw.catWidthPx : prev.catWidthPx,
  };
  const world: MotionWorld = { ...rawInput.world, screen };
  const input: MotionStepInput = { ...rawInput, world };

  if (s.screen === null) {
    if (s.phase === 'falling') startFalling(s, world, events); // start()（:224）
  } else if (s.screen.widthPx !== screen.widthPx || s.screen.heightPx !== screen.heightPx) {
    onScreenResized(s, world, events); // setScreen（:161）只在寬高變更時重對齊
  }
  s.screen = { widthPx: screen.widthPx, heightPx: screen.heightPx, catWidthPx: screen.catWidthPx };

  if (isStanding(s) && s.platformId !== null && platformById(world.platforms, s.platformId) === null) {
    loseFooting(s, world, events);
  }

  applyPointer(s, input, events);
  if (s.phase !== 'walking') s.side = null; // 拖曳、平台消失
  applyIntent(s, input, events);

  const dtMs = clamp(Number.isFinite(input.dtMs) ? input.dtMs : 0, 0, MAX_DT_MS);
  const dt = dtMs / 1000;
  if (dt > 0) {
    switch (s.phase) {
      case 'walking':
        tickMove(s, dtMs, input, events);
        break;
      case 'jump_prep':
        tickJumpPrep(s, dt);
        break;
      case 'jump_air':
        tickJumpAir(s, dt, world, events);
        break;
      case 'falling':
        tickFalling(s, dt, world, events);
        break;
      case 'landing_squash':
        s.phaseTimerSec -= dt;
        if (s.phaseTimerSec <= 0) s.phase = 'grounded';
        break;
      case 'grounded':
      case 'dragging':
        break;
    }
  }

  return { state: s, output: { frame: toFrame(s, screen), events } };
}
