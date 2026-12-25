/**
 * 首頁的貓在地板上移動（手機與網頁共用，#333）：走不走由 Game Core 決定，怎麼走由 `@shinuan/motion-physics` 計算，
 * 這裡只負責逐格推進並回報位置與朝向。位置只留在記憶體，不寫存檔。
 */
import { createSeededRandom } from '@shinuan/game-core';
import { createMotionState, MAX_DT_MS, stepMotion, type MotionIntent, type MotionState, type MotionWorld } from '@shinuan/motion-physics';
import { catRoomRect, HOME_CAT, HOME_ROOM_SIZE } from './home-room';

export type HomeMoveMode = 'hold' | 'walk' | 'run';

/** 走路時的轉身幅度，與懸浮窗相同。 */
export const WALK_TURN = 0.8;

/** 貓離房間中央的水平距離，以房間寬為 1；畫面依此平移。 */
export interface CatPosition {
  get(): number;
  set(offset: number): void;
  /** 立即以目前位置呼叫一次，之後每次移動都呼叫；回傳取消函式。 */
  subscribe(listener: (offset: number) => void): () => void;
}

export function createCatPosition(): CatPosition {
  let current = 0;
  const listeners = new Set<(offset: number) => void>();
  return {
    get: () => current,
    set(offset) {
      if (offset === current) return;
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

/** 貓中心可到的範圍（房間座標）：整張貓圖（含尾巴）都留在房間內。 */
const CAT_HALF = catRoomRect().width / 2;
export const HOME_WALK_RANGE = Object.freeze({ left: Math.ceil(CAT_HALF), right: Math.floor(HOME_ROOM_SIZE.width - CAT_HALF) });

const FLOOR_Y = HOME_CAT.roomFeetY / HOME_ROOM_SIZE.height;
const WORLD: MotionWorld = Object.freeze({
  screen: Object.freeze({ widthPx: HOME_ROOM_SIZE.width, heightPx: HOME_ROOM_SIZE.height, catWidthPx: HOME_CAT.roomBodyWidth }),
  platforms: Object.freeze([
    Object.freeze({
      id: 'home-floor',
      kind: 'DOCK' as const,
      x1Norm: (HOME_WALK_RANGE.left - HOME_CAT.roomBodyWidth / 2) / HOME_ROOM_SIZE.width,
      x2Norm: (HOME_WALK_RANGE.right + HOME_CAT.roomBodyWidth / 2) / HOME_ROOM_SIZE.width,
      yNorm: FLOOR_Y,
      enabled: true,
    }),
  ]),
});
const START_X = HOME_CAT.roomCenterX / HOME_ROOM_SIZE.width;

export interface HomeMotionDeps {
  /** 毫秒時間，只用來算兩格之間的間隔與亂數種子。 */
  readonly now: () => number;
  readonly requestFrame: (fn: () => void) => unknown;
  readonly cancelFrame: (handle: unknown) => void;
  readonly position: CatPosition;
  /** 開始移動與每次轉向時回報轉身值（往左為負、往右為正）。 */
  readonly onTurn: (turnDir: number) => void;
}

export interface HomeMotion {
  /** 切換移動方式；`hold` 停在原地並停止逐格計算。 */
  setMode(mode: HomeMoveMode): void;
  dispose(): void;
}

export function createHomeMotion(deps: HomeMotionDeps): HomeMotion {
  const rng = createSeededRandom(`home-motion-${Math.floor(deps.now())}`);
  const step = (state: MotionState, dtMs: number, intent: MotionIntent): MotionState => stepMotion(state, { world: WORLD, dtMs, intent, rng }).state;
  // 物理從落下開始；先走完著地，讓貓一出現就站在地板上。
  let state = createMotionState(START_X, FLOOR_Y);
  do state = step(state, MAX_DT_MS, { kind: 'hold' });
  while (state.phase !== 'grounded');

  let mode: HomeMoveMode = 'hold';
  let handle: unknown = null;
  let last = 0;
  deps.position.set(0);

  const tick = (): void => {
    handle = null;
    if (mode === 'hold') return;
    const now = deps.now();
    // 背景或卡頓後的第一格只算一小步，不會瞬間移動。
    const dt = Math.min(MAX_DT_MS, Math.max(0, Math.round(now - last)));
    last = now;
    const { facing, phase } = state;
    state = step(state, dt, { kind: mode });
    deps.position.set(state.centerXNorm - START_X);
    if (state.facing !== facing || state.phase !== phase) deps.onTurn(state.facing * WALK_TURN);
    handle = deps.requestFrame(tick);
  };

  return {
    setMode(next) {
      if (next === mode) return;
      mode = next;
      if (mode === 'hold') {
        if (handle !== null) deps.cancelFrame(handle);
        handle = null;
        state = step(state, 0, { kind: 'hold' });
        return;
      }
      last = deps.now();
      if (handle === null) tick();
      else deps.onTurn(state.facing * WALK_TURN);
    },
    dispose() {
      this.setMode('hold');
    },
  };
}
