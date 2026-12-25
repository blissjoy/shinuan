/**
 * 轉身與歪頭的平滑（L3 播放，#291）：手機首頁與網頁共用；懸浮窗的 `SmoothStance.kt` 為同一算法，
 * 兩端以 `tests/fixtures/behavior-layer/l3/smooth-stance.json` 對照。只負責畫面，不決定動作。
 */
import { CORE_ANIM_INDEX_MAP, LOCAL_MOTION_INDEX_MAP } from './constants';

export const TURN_SPRING = Object.freeze({ stiffness: 22, damping: 6.8 });
export const TILT_SPRING = Object.freeze({ stiffness: 26, damping: 6.5 });

/** 積分子步長（秒）：大間隔下仍穩定，結果與更新頻率幾乎無關。 */
const MAX_STEP_S = 1 / 240;
/** 位置與速度都小於此值時直接停在目標，避免一直重送。 */
const SETTLE_EPS = 0.001;
/** 單次更新的時間上限（秒）：背景或卡頓後不補跑。 */
const MAX_UPDATE_S = 0.25;

export class SpringValue {
  private x = 0;
  private v = 0;
  private goal = 0;

  constructor(private readonly spring: { readonly stiffness: number; readonly damping: number }) {}

  get value(): number {
    return this.x;
  }

  get target(): number {
    return this.goal;
  }

  setTarget(target: number): void {
    if (Number.isFinite(target)) this.goal = target;
  }

  /** 直接停在目標。 */
  settle(): void {
    this.x = this.goal;
    this.v = 0;
  }

  update(ms: number): void {
    if (!Number.isFinite(ms) || ms <= 0 || (this.x === this.goal && this.v === 0)) return;
    const seconds = Math.min(ms / 1000, MAX_UPDATE_S);
    const steps = Math.ceil(seconds / MAX_STEP_S);
    const h = seconds / steps;
    for (let i = 0; i < steps; i++) {
      this.v += ((this.goal - this.x) * this.spring.stiffness - this.v * this.spring.damping) * h;
      this.x += this.v * h;
    }
    if (Math.abs(this.goal - this.x) < SETTLE_EPS && Math.abs(this.v) < SETTLE_EPS) this.settle();
  }
}

const SMOOTH_CORES: ReadonlySet<number> = new Set([
  CORE_ANIM_INDEX_MAP.idle,
  CORE_ANIM_INDEX_MAP.walk,
  CORE_ANIM_INDEX_MAP.sit,
  CORE_ANIM_INDEX_MAP.pet,
  CORE_ANIM_INDEX_MAP.play,
]);
const SMOOTH_LOCALS: ReadonlySet<number> = new Set([LOCAL_MOTION_INDEX_MAP.none, LOCAL_MOTION_INDEX_MAP.run_chase]);

/** 正面站、坐、走的姿勢才能平滑轉身；跳躍圖以轉身值左右翻面，趴、躺與睡姿另有姿勢圖，一律直接切換。 */
export function turnsSmoothly(coreAnimIndex: number, localMotionIndex: number): boolean {
  return SMOOTH_CORES.has(coreAnimIndex) && SMOOTH_LOCALS.has(localMotionIndex);
}

const clampUnit = (n: number): number => Math.min(1, Math.max(-1, n));

export class SmoothStance {
  private readonly turnSpring = new SpringValue(TURN_SPRING);
  private readonly tiltSpring = new SpringValue(TILT_SPRING);
  private smoothPose = true;
  /** 不更新畫面（背景）或減少動態時為 false：所有改變立即生效。 */
  private animated = false;

  get tilt(): number {
    return clampUnit(this.tiltSpring.value);
  }

  /** 轉身輸出；[extra] 為生命動畫張望時附加的轉身。 */
  turn(extra = 0): number {
    return clampUnit(this.turnSpring.value + extra);
  }

  setAnimated(animated: boolean): void {
    this.animated = animated;
    if (!animated) this.settle();
  }

  /** 換姿勢；進出不能平滑轉身的姿勢時，接下來的轉身值直接切換。 */
  setPose(coreAnimIndex: number, localMotionIndex: number, turn: number): void {
    const smooth = turnsSmoothly(coreAnimIndex, localMotionIndex);
    const jump = !smooth || !this.smoothPose;
    this.smoothPose = smooth;
    this.turnSpring.setTarget(turn);
    if (jump || !this.animated) this.turnSpring.settle();
  }

  setTurn(turn: number): void {
    this.turnSpring.setTarget(turn);
    if (!this.smoothPose || !this.animated) this.turnSpring.settle();
  }

  setTilt(tilt: number): void {
    this.tiltSpring.setTarget(tilt);
    if (!this.animated) this.tiltSpring.settle();
  }

  settle(): void {
    this.turnSpring.settle();
    this.tiltSpring.settle();
  }

  update(ms: number): void {
    if (!this.animated) return;
    this.turnSpring.update(ms);
    this.tiltSpring.update(ms);
  }
}
