/**
 * 首頁的貓走路、追逐、跳躍與拖曳（手機與網頁共用，#333）：要不要動由 Game Core 決定，怎麼動由 `@shinuan/motion-physics` 計算，
 * 這裡只負責逐格推進並回報位置、朝向與動作階段。位置只留在記憶體，不寫存檔。
 *
 * 側走（#292）：能側走時，走路由移動物理分階段推進，播放規則用 `@shinuan/cat-rive-bridge` 的 `SideWalkPlayback`。
 */
import { SideWalkPlayback, type SideWalkView } from '@shinuan/cat-rive-bridge';
import { createSeededRandom, type RandomGenerator } from '@shinuan/game-core';
import {
  createMotionState,
  jumpTargets,
  MAX_DT_MS,
  platformById,
  queryAffordances,
  stepMotion,
  type MotionAffordances,
  type MotionIntent,
  type MotionPhase,
  type MotionState,
  type MotionWorld,
  type Platform,
  type PointerInput,
  WALK_ACCEL_CATS_PER_SEC2,
} from '@shinuan/motion-physics';
import type { BehaviorDestination } from './behavior-rive';
import { catRoomRect, HOME_CAT, HOME_ROOM_SIZE, HOME_ROOM_VIEW } from './home-room';

export type HomeMoveMode = 'hold' | 'walk' | 'run';

/** 轉身幅度，與懸浮窗相同：走路、蓄力與落地 0.8，空中 1。 */
export const WALK_TURN = 0.8;
const AIR_TURN = 1;

/** 貓離起點（房間中央地板）的距離，以舞台寬、高為 1；畫面依此平移。 */
export interface CatOffset {
  readonly x: number;
  readonly y: number;
  /** 腳離地：不畫腳下陰影。 */
  readonly airborne: boolean;
  /** 側走中的動作與朝向，供點擊判定；不在側走時為 null。 */
  readonly side: { readonly localMotionIndex: number; readonly facing: -1 | 1 } | null;
}

export interface CatPosition {
  get(): CatOffset;
  set(offset: CatOffset): void;
  /** 立即以目前位置呼叫一次，之後每次移動都呼叫；回傳取消函式。 */
  subscribe(listener: (offset: CatOffset) => void): () => void;
}

const HOME_OFFSET: CatOffset = Object.freeze({ x: 0, y: 0, airborne: false, side: null });

const sameOffset = (a: CatOffset, b: CatOffset): boolean =>
  a.x === b.x &&
  a.y === b.y &&
  a.airborne === b.airborne &&
  a.side?.localMotionIndex === b.side?.localMotionIndex &&
  a.side?.facing === b.side?.facing;

export function createCatPosition(): CatPosition {
  let current = HOME_OFFSET;
  const listeners = new Set<(offset: CatOffset) => void>();
  return {
    get: () => current,
    set(offset) {
      if (sameOffset(offset, current)) return;
      current = offset;
      listeners.forEach((fn) => fn(offset));
    },
    subscribe(listener) {
      listeners.add(listener);
      listener(current);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

/** 貓中心在地板上可到的範圍（房間座標）：整張貓圖（含尾巴）都留在房間內。 */
const CAT_RECT = catRoomRect();
const CAT_HALF = CAT_RECT.width / 2;
export const HOME_WALK_RANGE = Object.freeze({ left: Math.ceil(CAT_HALF), right: Math.floor(HOME_ROOM_SIZE.width - CAT_HALF) });

/** 拖曳時腳底可到的範圍（房間座標）：整張貓圖都留在首頁可視範圍，最低為地板。 */
export const HOME_DRAG_FEET = Object.freeze({
  top: Math.ceil(HOME_ROOM_VIEW.top + HOME_CAT.roomFeetY - CAT_RECT.top),
  bottom: HOME_CAT.roomFeetY,
});

/** 可站立位置（房間座標；Issue #333「房間家具零件化」）：y 為腳底；左、右為平台兩端，比貓身寬時腳底中心再各內縮半個貓身，否則整段都可落腳。 */
export interface HomePerch {
  readonly id: 'home-floor' | 'cushion' | 'sill' | 'shelf';
  readonly left: number;
  readonly right: number;
  readonly footY: number;
}
const HALF_BODY = HOME_CAT.roomBodyWidth / 2;
export const HOME_PERCHES: readonly HomePerch[] = Object.freeze([
  Object.freeze({ id: 'home-floor' as const, left: HOME_WALK_RANGE.left - HALF_BODY, right: HOME_WALK_RANGE.right + HALF_BODY, footY: HOME_CAT.roomFeetY }),
  // 坐墊與跳台靠近房間右緣：和地板用同一條右界，側躺睡的尾巴才不會被切掉（#384）。
  Object.freeze({ id: 'cushion' as const, left: HOME_WALK_RANGE.right - HALF_BODY, right: HOME_WALK_RANGE.right + HALF_BODY, footY: 1200 }),
  Object.freeze({ id: 'sill' as const, left: 118, right: 298, footY: 842 }),
  Object.freeze({ id: 'shelf' as const, left: 425, right: HOME_WALK_RANGE.right + HALF_BODY, footY: 650 }),
]);

const toPlatform = (p: HomePerch): Platform =>
  Object.freeze({
    id: p.id,
    kind: p.id === 'home-floor' ? ('DOCK' as const) : ('SCENE' as const),
    x1Norm: p.left / HOME_ROOM_SIZE.width,
    x2Norm: p.right / HOME_ROOM_SIZE.width,
    yNorm: p.footY / HOME_ROOM_SIZE.height,
    enabled: true,
  });
const WORLD: MotionWorld = Object.freeze({
  screen: Object.freeze({ widthPx: HOME_ROOM_SIZE.width, heightPx: HOME_ROOM_SIZE.height, catWidthPx: HOME_CAT.roomBodyWidth }),
  platforms: Object.freeze(HOME_PERCHES.map(toPlatform)),
});
const START_X = HOME_CAT.roomCenterX / HOME_ROOM_SIZE.width;
const FLOOR_Y = HOME_CAT.roomFeetY / HOME_ROOM_SIZE.height;
const CAT_WIDTH_RATIO = HOME_CAT.roomBodyWidth / CAT_RECT.width;
const VIEW_PER_ROOM = HOME_ROOM_SIZE.height / (HOME_ROOM_VIEW.bottom - HOME_ROOM_VIEW.top);

export type HomeAffordances = MotionAffordances & {
  /** 首頁的貓目前走得到或跳得到的地方（§8.B.5）；只有控制器會填。 */
  readonly destinations?: readonly BehaviorDestination[];
};
export const NO_AFFORDANCES: HomeAffordances = Object.freeze({ canWalk: false, canJump: false, onPlatform: false });

/** 離地動作的階段；拖曳與落下沿用跳躍騰空，與桌面放養相同（D-333-10）。 */
export type JumpPhase = Extract<MotionPhase, 'jump_prep' | 'jump_air' | 'landing_squash'>;
const jumpPhaseOf = (phase: MotionPhase): JumpPhase | null =>
  phase === 'dragging' || phase === 'falling' ? 'jump_air' : phase === 'jump_prep' || phase === 'jump_air' || phase === 'landing_squash' ? phase : null;
/** 離目標多近就算到了（房間座標），不再起步。 */
const WALK_TO_NEAR = 10;
/** 走路減速度（X norm/s²），用來算提早多少開始減速。 */
const WALK_DECEL = (WALK_ACCEL_CATS_PER_SEC2 * HOME_CAT.roomBodyWidth) / HOME_ROOM_SIZE.width;
const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

export interface HomeMotionDeps {
  /** 毫秒時間，只用來算兩格之間的間隔與亂數種子。 */
  readonly now: () => number;
  readonly requestFrame: (fn: () => void) => unknown;
  readonly cancelFrame: (handle: unknown) => void;
  readonly position: CatPosition;
  /** 開始移動、每次轉向與跳躍換階段時回報轉身值（往左為負、往右為正）。 */
  readonly onTurn: (turnDir: number) => void;
  /** 跳躍、拖曳或落下換階段；null 表示站穩了。 */
  readonly onJumpPhase: (phase: JumpPhase | null) => void;
  /** 現在能不能側走（有側面圖且未開啟減少動態）；未提供時一律正面走路。途中變成可以時，下次起步才側走。 */
  readonly sideWalk?: () => boolean;
  /** 側走要寫入舞台的值有變時回報，null 表示離開側面。同一步內先於其他回報。 */
  readonly onSideWalk?: (view: SideWalkView | null) => void;
  /** 起跳那一刻再確認一次；false 表示這次不跳。未提供視為可以。 */
  readonly mayJump?: () => boolean;
  /** 落地站穩，或這次沒有跳：Game Core 的跳躍決策可以結束了。站穩後才回報，下一個動作才會用新位置的條件決定。[afterDrag]：玩家拖曳放下的。 */
  readonly onLanded: (afterDrag: boolean) => void;
  /** 走路或追逐已停下，貓站穩了；`walkTo` 走到時也由這裡回報。 */
  readonly onStopped: () => void;
}

export interface HomeMotion {
  /** 切換地面移動方式；`hold` 停在原地，[gentle] 時先減速再停。跳躍途中會先跳完。 */
  setMode(mode: HomeMoveMode, gentle?: boolean): void;
  /**
   * 在地板上走到指定位置（房間座標），停穩後回報 `onStopped`；正在走動時先停穩再出發。
   * `there`：已經在那裡，不移動；`blocked`：不在地板上、離地或看不到首頁，不移動。
   * 之後呼叫 `setMode`、`jump`、`grab` 或離開首頁即取消。
   */
  walkTo(roomX: number): 'walking' | 'there' | 'blocked';
  /** 從坐墊、窗台或跳台跳到地板的指定位置（房間座標），落地後回報 `onLanded`；不在這些地方或離地時回傳 false，不跳。 */
  hopToFloor(roomX: number): boolean;
  /** 現在腳下的位置；離地時為起跳前的位置。 */
  platformId(): HomePerch['id'] | null;
  /** 現在能不能從這裡跳到該位置；已經在上面為 false。 */
  canHopTo(platformId: HomePerch['id']): boolean;
  /** 跳到指定位置，落地後回報 `onLanded`；跳不到時回傳 false，不跳。 */
  hopTo(platformId: HomePerch['id']): boolean;
  /** 直接把貓放在地板的指定位置（房間座標）站好，中止進行中的走路、跳躍與拖曳；看不到首頁時也可以。不回報 `onStopped` 與 `onLanded`。 */
  placeOnFloor(roomX: number): void;
  /** 貓中心目前的位置（房間座標）。 */
  roomX(): number;
  /** 正在走路或追逐（含減速與轉回正面）。 */
  isWalking(): boolean;
  /** 跳到另一個可站立的位置，由移動物理挑選。 */
  jump(): void;
  /** 抓起貓；進行中的走路與跳躍到此為止。 */
  grab(): void;
  /** 貓移到抓起時的位置加上這段位移（房間座標），不超出可視範圍。 */
  dragTo(dx: number, dy: number): void;
  /** 放手落下；[instant] 時直接站到落點，已在落下中也一樣，側走則立即回正面；[byPlayer]：玩家放手，不是離開畫面。 */
  drop(instant?: boolean, byPlayer?: boolean): void;
  /** 從抓起到放手站穩為止。 */
  isHeld(): boolean;
  /** 首頁看得到時才推進；暫停期間位置與跳躍階段保留，拖曳或落下中則直接站到落點。 */
  setActive(active: boolean): void;
  /** 目前能不能走、能不能跳；跳躍途中回報起跳前的結果。 */
  affordances(): HomeAffordances;
  dispose(): void;
}

export function createHomeMotion(deps: HomeMotionDeps): HomeMotion {
  const random = createSeededRandom(`home-motion-${Math.floor(deps.now())}`);
  /** 站在地板上的狀態：物理從落下開始，先走完著地，讓貓一出現就站好。 */
  const standingAt = (xNorm: number): MotionState => {
    let s = createMotionState(xNorm, FLOOR_Y);
    do s = stepMotion(s, { world: WORLD, dtMs: MAX_DT_MS, intent: { kind: 'hold' }, rng: random }).state;
    while (s.phase !== 'grounded');
    return s;
  };
  let state = standingAt(START_X);

  let mode: HomeMoveMode = 'hold';
  /** `hold` 時先減速再停。 */
  let gentleStop = false;
  let active = false;
  let jumpRequested = false;
  /** 指定要跳去的位置；`at` 為落點在可走範圍內的比例，null 由物理抽籤。一般跳躍整個為 null。 */
  let aim: { readonly platformId: HomePerch['id']; readonly at: number | null } | null = null;
  let held = false;
  /** 玩家放手後正在落下；途中離開畫面就不算。 */
  let putDown = false;
  /** `walkTo` 的目標（X norm）；`dir` 為出發方向，還沒出發為 null；`braking`：開始減速。 */
  let goal: { readonly x: number; readonly dir: -1 | 1 | null; readonly braking: boolean } | null = null;
  let grabbedAt = { x: START_X, y: FLOOR_Y };
  let handle: unknown = null;
  let last = 0;
  let ability = queryAffordances(state, WORLD);
  deps.position.set(HOME_OFFSET);
  const playback = new SideWalkPlayback();
  let sideView: SideWalkView | null = null;
  const canSideWalk = (): boolean => deps.sideWalk?.() === true;

  const standing = (): boolean => state.phase === 'grounded' || state.phase === 'walking';
  const stepping = (): boolean => active && state.phase !== 'dragging' && (goal !== null || mode !== 'hold' || jumpRequested || !standing() || (gentleStop && state.phase === 'walking'));
  const schedule = (): void => {
    if (handle === null && stepping()) handle = deps.requestFrame(tick);
  };

  /** 推進一步並回報；[toStanding] 時一次算到站穩，只回報結果。 */
  const advance = (dtMs: number, intent: MotionIntent, pointer?: PointerInput, toStanding = false, rng: RandomGenerator = random): void => {
    const { facing, phase } = state;
    const sideWalk = canSideWalk();
    let step = stepMotion(state, { world: WORLD, dtMs, intent, rng, sideWalk, ...(pointer && { pointer }) });
    // 剛落地或剛轉回正面又要走路：同一格就起步，不會閃過一格正面走路。
    if (sideWalk && intent.kind === 'walk' && step.state.phase === 'grounded') step = stepMotion(step.state, { world: WORLD, dtMs: 0, intent, rng, sideWalk });
    state = step.state;
    while (toStanding && !standing()) state = stepMotion(state, { world: WORLD, dtMs: MAX_DT_MS, intent, rng }).state;
    const airborne = jumpPhaseOf(state.phase) === 'jump_air';
    if (standing()) {
      held = false;
      ability = queryAffordances(state, WORLD);
    }
    if (!sideWalk) playback.reset();
    const view = playback.update({ side: step.output.frame.side ?? null, facing: state.facing, widthRatio: CAT_WIDTH_RATIO });
    const viewChanged =
      view?.localMotionIndex !== sideView?.localMotionIndex || view?.turnDir !== sideView?.turnDir || view?.sideWalkSpeed !== sideView?.sideWalkSpeed;
    sideView = view;
    deps.position.set({
      x: state.centerXNorm - START_X,
      y: (state.footYNorm - FLOOR_Y) * VIEW_PER_ROOM,
      airborne,
      side: view && { localMotionIndex: view.localMotionIndex, facing: state.facing },
    });
    if (viewChanged) deps.onSideWalk?.(view);
    if (state.phase !== phase && jumpPhaseOf(state.phase) !== jumpPhaseOf(phase)) deps.onJumpPhase(jumpPhaseOf(state.phase));
    if (state.facing !== facing || state.phase !== phase) deps.onTurn(state.facing * (airborne ? AIR_TURN : WALK_TURN));
    if (jumpPhaseOf(phase) !== null && standing()) {
      const afterDrag = putDown;
      putDown = false;
      deps.onLanded(afterDrag);
    }
    if (phase === 'walking' && state.phase !== 'walking') {
      if (goal !== null && goal.dir === null) return; // 出發前先停穩，不算走到
      goal = null;
      deps.onStopped();
    }
  };

  const isNear = (x: number): boolean => Math.abs(x - state.centerXNorm) * HOME_ROOM_SIZE.width <= WALK_TO_NEAR;
  /** 朝目標推進一格：站穩後朝目標起步，快到時減速。 */
  const advanceToGoal = (dtMs: number): void => {
    if (goal === null) return;
    if (goal.dir === null && state.phase === 'grounded') {
      if (isNear(goal.x)) {
        goal = null;
        deps.onStopped();
        return;
      }
      goal = { ...goal, dir: goal.x > state.centerXNorm ? 1 : -1 };
    }
    const { dir } = goal;
    if (dir === null) {
      advance(dtMs, { kind: 'stop' });
      return;
    }
    if (state.phase === 'walking' && !goal.braking) {
      const speed = Math.abs(state.velocityXNormPerSec);
      const left = (goal.x - state.centerXNorm) * dir - (speed * dtMs) / 1000;
      if (left <= (speed * speed) / (2 * WALK_DECEL) || state.moveDir !== dir) goal = { ...goal, braking: true };
    }
    // 起步方向由移動物理抽籤，這裡固定抽到朝目標的那一邊。
    advance(dtMs, { kind: goal.braking ? 'stop' : 'walk' }, undefined, false, { next: () => (dir === 1 ? 0 : 0.99) });
  };

  const tick = (): void => {
    handle = null;
    if (!stepping()) return;
    const now = deps.now();
    // 背景或卡頓後的第一格只算一小步，不會瞬間移動。
    const dt = Math.min(MAX_DT_MS, Math.max(0, Math.round(now - last)));
    last = now;
    if (goal !== null) {
      advanceToGoal(dt);
      schedule();
      return;
    }
    const due = jumpRequested && standing() && state.side === null;
    if (due) jumpRequested = false;
    // 側走中要跳：先停穩並轉回正面。
    const turningBack = jumpRequested && state.side !== null;
    const kind = turningBack || (mode === 'hold' && gentleStop) ? 'stop' : mode;
    const hop = due ? aim : null;
    if (due) aim = null;
    if (!due || deps.mayJump?.() === false) advance(dt, { kind });
    else if (hop === null) advance(dt, { kind: 'jump_to' });
    else {
      const { platformId, at } = hop;
      advance(dt, { kind: 'jump_to', platformId }, undefined, false, at === null ? random : { next: () => at });
    }
    if (due && standing()) deps.onLanded(false);
    schedule();
  };
  /** 狀態改變後開始逐格推進，或在不需要時停下。 */
  const refresh = (): void => {
    if (!stepping()) {
      if (handle !== null) deps.cancelFrame(handle);
      handle = null;
      if (state.phase === 'walking') advance(0, { kind: 'hold' });
      return;
    }
    if (handle === null) last = deps.now();
    // 側走從轉身開始；現在就起步，畫面不會先出現一格正面走路。
    if (goal !== null) {
      if (state.phase === 'grounded' && canSideWalk()) advanceToGoal(0);
    } else if (mode === 'walk' && state.phase === 'grounded' && !jumpRequested && canSideWalk()) advance(0, { kind: 'walk' });
    schedule();
  };

  const drop = (instant: boolean, byPlayer: boolean): void => {
    putDown = held && byPlayer;
    if (held) advance(0, { kind: 'hold' }, { kind: 'drag_end' }, instant);
    else if (instant && state.side !== null) {
      playback.reset();
      advance(0, { kind: 'hold' });
    } else return;
    refresh();
  };
  const setActive = (next: boolean): void => {
    if (next === active) return;
    active = next;
    goal = null;
    if (!active) drop(true, false);
    refresh();
  };

  const canHopTo = (platformId: HomePerch['id']): boolean =>
    active &&
    !held &&
    !jumpRequested &&
    standing() &&
    jumpTargets(platformById(WORLD.platforms, state.platformId), state.centerXNorm, WORLD.platforms, WORLD.screen).some((p) => p.id === platformId);
  const requestHop = (next: NonNullable<typeof aim>): void => {
    goal = null;
    aim = next;
    jumpRequested = true;
    refresh();
  };

  return {
    setMode(next, gentle = false) {
      if (goal === null && next === mode && gentle === gentleStop) return;
      goal = null;
      mode = next;
      gentleStop = gentle;
      refresh();
    },
    walkTo(roomX) {
      if (!active || held || jumpRequested || !standing() || state.platformId !== 'home-floor') return 'blocked';
      const x = clamp(roomX, HOME_WALK_RANGE.left, HOME_WALK_RANGE.right) / HOME_ROOM_SIZE.width;
      if (state.phase === 'grounded' && isNear(x)) return 'there';
      mode = 'hold';
      gentleStop = false;
      goal = { x, dir: null, braking: false };
      refresh();
      return 'walking';
    },
    hopToFloor(roomX) {
      if (!active || held || jumpRequested || !standing() || state.platformId === 'home-floor') return false;
      const { left, right } = HOME_WALK_RANGE;
      requestHop({ platformId: 'home-floor', at: (clamp(roomX, left, right) - left) / (right - left) });
      return true;
    },
    platformId: () => state.platformId as HomePerch['id'] | null,
    canHopTo,
    hopTo(platformId) {
      if (!canHopTo(platformId)) return false;
      requestHop({ platformId, at: null });
      return true;
    },
    placeOnFloor(roomX) {
      const wasJumping = jumpPhaseOf(state.phase) !== null;
      const wasSide = sideView !== null;
      goal = null;
      aim = null;
      jumpRequested = false;
      held = false;
      putDown = false;
      mode = 'hold';
      gentleStop = false;
      playback.reset();
      sideView = null;
      state = standingAt(clamp(roomX, HOME_WALK_RANGE.left, HOME_WALK_RANGE.right) / HOME_ROOM_SIZE.width);
      ability = queryAffordances(state, WORLD);
      deps.position.set({ x: state.centerXNorm - START_X, y: 0, airborne: false, side: null });
      refresh();
      if (wasSide) deps.onSideWalk?.(null);
      if (wasJumping) deps.onJumpPhase(null);
    },
    roomX: () => state.centerXNorm * HOME_ROOM_SIZE.width,
    isWalking: () => state.phase === 'walking',
    jump() {
      goal = null;
      aim = null;
      jumpRequested = true;
      refresh();
    },
    grab() {
      goal = null;
      jumpRequested = false;
      held = true;
      putDown = false;
      playback.reset();
      grabbedAt = { x: state.centerXNorm, y: state.footYNorm };
      advance(0, { kind: 'hold' }, { kind: 'drag_start' });
      refresh();
    },
    dragTo(dx, dy) {
      if (state.phase !== 'dragging' || !Number.isFinite(dx + dy)) return;
      const { width, height } = HOME_ROOM_SIZE;
      const xNorm = clamp(grabbedAt.x + dx / width, HOME_WALK_RANGE.left / width, HOME_WALK_RANGE.right / width);
      const yNorm = clamp(grabbedAt.y + dy / height, HOME_DRAG_FEET.top / height, HOME_DRAG_FEET.bottom / height);
      advance(0, { kind: 'hold' }, { kind: 'drag_move', xNorm, yNorm });
    },
    drop: (instant = false, byPlayer = false) => drop(instant, byPlayer),
    isHeld: () => held,
    setActive,
    affordances: () => ability,
    dispose: () => setActive(false),
  };
}
