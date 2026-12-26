/**
 * L2 移動物理型別（#324；契約 docs/architecture/BEHAVIOR-LAYER-CONTRACT.md §4）。
 * 座標正規化 0..1，Y 向下為正；px 換算只在 L3。公開型別不得含 PetState、需求、人格欄位（契約 §2 第 3 點）。
 */
import type { RandomGenerator } from '@shinuan/contracts';

/** 平台種類（契約大寫，D-263-44）；前三者對應 Kotlin PerchKind（PerchGrid.kt:26），SCENE 為 App 背景跳台預留。 */
export type PlatformKind = 'WIDGET' | 'APP_TILE' | 'DOCK' | 'SCENE';

export interface Platform {
  readonly id: string;
  readonly kind: PlatformKind;
  /** 0..1，左界 */
  readonly x1Norm: number;
  /** 0..1，右界 */
  readonly x2Norm: number;
  /** 0 < y <= 1，著陸上緣（PerchGrid.kt:28-36） */
  readonly yNorm: number;
  readonly enabled: boolean;
}

export interface ScreenBounds {
  readonly widthPx: number;
  readonly heightPx: number;
  /** 承襲 setScreen(widthPx, heightPx, catWidthPx)，DesktopBehaviorEngine.kt:155 */
  readonly catWidthPx: number;
}

export interface MotionWorld {
  readonly screen: ScreenBounds;
  /** 可動態增減；變更以整份替換，不就地修改 */
  readonly platforms: readonly Platform[];
}

/** L2 唯一的「想做什麼」輸入，由編排自 L1 決策映射。 */
export type MotionIntent =
  /** 留在原地；走路中會立即停住（點擊、睡覺等需要馬上反應時用） */
  | { readonly kind: 'hold' }
  /** 走路中先減速，停穩後才轉為 grounded；其餘相位等同 hold（#291） */
  | { readonly kind: 'stop' }
  | { readonly kind: 'walk' }
  /** D-263-41：奔跑，速度 RUN_SPEED_CATS_PER_SEC，依注入 rng 折返 */
  | { readonly kind: 'run' }
  /** platformId 缺省時由 L2 依注入 rng 自選（D-263-10） */
  | { readonly kind: 'jump_to'; readonly platformId?: string };

export type PointerInput =
  | { readonly kind: 'drag_start' }
  | { readonly kind: 'drag_move'; readonly xNorm: number; readonly yNorm: number }
  | { readonly kind: 'drag_end' };

export interface MotionStepInput {
  readonly world: MotionWorld;
  /** 整數 ms，呼叫端須先夾至 [0, MAX_DT_MS] */
  readonly dtMs: number;
  readonly intent: MotionIntent;
  readonly pointer?: PointerInput;
  /** 注入；L2 內亂數只用此 */
  readonly rng: RandomGenerator;
  /** 走路改用側走時序（#292，契約 §4 第 10 點）；未提供或 false 時與原有走路逐值相同 */
  readonly sideWalk?: boolean;
}

/** 側走階段：起身、轉側面、落地、站穩、移動、轉回正面。 */
export type SideStage = 'rise' | 'turn' | 'crouch' | 'settle' | 'stride' | 'return';

export interface SideFrame {
  readonly stage: SideStage;
  /** 本階段已過時間 */
  readonly elapsedMs: number;
  /** 目前實際速度，恆 >= 0 */
  readonly speedCatsPerSec: number;
}

export type MotionPhase =
  | 'grounded'
  | 'walking'
  | 'jump_prep'
  | 'jump_air'
  | 'landing_squash'
  | 'falling'
  | 'dragging';

export interface MotionFrame {
  readonly phase: MotionPhase;
  readonly centerXNorm: number;
  readonly footYNorm: number;
  readonly facing: -1 | 1;
  readonly platformId: string | null;
  readonly velocityYNormPerSec: number;
  /** 只在側走中輸出 */
  readonly side?: SideFrame;
}

/**
 * `Landed` 來源（D-263-42）：
 * - `fall`：落下（拖曳放手、平台消失、初始落下、尺寸變更中止跳躍）產生之著陸，編排轉 TriggerLandingCommand；
 * - `jump`：自主跳躍落地，不轉。
 */
export type LandedSource = 'fall' | 'jump';

export type MotionEvent =
  | { readonly type: 'JumpStarted'; readonly toPlatformId: string }
  | {
      readonly type: 'Landed';
      /** null＝缺 dock 時落在保底落點 yNorm=1（D-263-47） */
      readonly platformId: string | null;
      /** 落下垂直距離 / 螢幕高 */
      readonly dropHeightRatio: number;
      readonly source: LandedSource;
    }
  | { readonly type: 'DragStarted' }
  | { readonly type: 'DragEnded'; readonly fell: boolean }
  | { readonly type: 'PlatformLost'; readonly platformId: string }
  | { readonly type: 'WalkReachedEdge' };

export interface MotionStepOutput {
  readonly frame: MotionFrame;
  readonly events: readonly MotionEvent[];
}

/** 中心可走範圍（X norm，閉區間）。 */
export interface WalkRange {
  readonly lo: number;
  readonly hi: number;
}

/** 拋物線跳躍參數（PerchGrid.kt:39 JumpArc）：vy 向下為正（起跳為負值），tUp／tDown 單位秒。 */
export interface JumpArc {
  readonly vx: number;
  readonly vy: number;
  readonly tUp: number;
  readonly tDown: number;
  readonly apexY: number;
}

/** L1 待機抽樣用之抽象可行性（D-263-45 第 2 點）；不含座標與平台 id。 */
export interface MotionAffordances {
  /** 目前站立平台可走（含 run） */
  readonly canWalk: boolean;
  /** 至少一個合格跳台 */
  readonly canJump: boolean;
  /** 站在平台上（Kotlin belly_roll 前提，DesktopBehaviorEngine.kt:510） */
  readonly onPlatform: boolean;
}
