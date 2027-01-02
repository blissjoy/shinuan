/**
 * 行為決策與呈現識別碼契約（Master PRD v2.1.34 §0、§4.3、§8.B.1、§8.B.1-A、§8.B.3）。
 *
 * 本檔只定義型別與 PRD 原文列舉常數，不含 BehaviorEngine 仲裁邏輯。
 */

// ---------------------------------------------------------------------------
// AnimationId（PRD v2.1.34 §8.B.3 唯一正式清單，v2.1.44 起共 24 支，不設別名）
// ---------------------------------------------------------------------------

/** Phase B 必備核心動畫（P0-B，共 6 支）。 */
export const P0_B_ANIMATION_IDS = Object.freeze([
  'idle',
  'walk',
  'sit',
  'sleep',
  'eat',
  'pet',
] as const);

/** Phase C 必備核心動畫（P0-C，共 2 支）。 */
export const P0_C_ANIMATION_IDS = Object.freeze(['cat_loaf', 'play'] as const);

/**
 * Phase C 進階體驗動畫（P1，共 13 支；PRD v2.1.34 §8.B.3 第 4 點原文順序）。
 * `belly_roll` 起 6 支為 v2.1.34 新增（觸發與時長見 §8.B.1-A）。
 * `jump_prep`／`jump_air`／`land_squash` 屬移動演出（§8.B.1-B），不是 AnimationId。
 */
export const P1_ANIMATION_IDS = Object.freeze([
  'drag',
  'drop',
  'landing',
  'turn_back_angry',
  'sniff_and_turn_away',
  'crouch_alert',
  'side_sleep',
  'belly_roll',
  'play_pose',
  'run_chase',
  'drowsy',
  'yawn',
  'waking',
] as const);

/** 自主行為動畫（共 3 支；PRD v2.1.44 §8.B.3、§8.B.5）。接在最後，既有動畫的順序不變。 */
export const AUTONOMOUS_ANIMATION_IDS = Object.freeze(['nap', 'stretch', 'groom'] as const);

/** 全部 24 支正式 AnimationId（P0-B ➔ P0-C ➔ P1 ➔ 自主行為）。 */
export const ANIMATION_IDS = Object.freeze([
  ...P0_B_ANIMATION_IDS,
  ...P0_C_ANIMATION_IDS,
  ...P1_ANIMATION_IDS,
  ...AUTONOMOUS_ANIMATION_IDS,
] as const);

export type P0BAnimationId = (typeof P0_B_ANIMATION_IDS)[number];
export type P0CAnimationId = (typeof P0_C_ANIMATION_IDS)[number];
export type P1AnimationId = (typeof P1_ANIMATION_IDS)[number];
export type AutonomousAnimationId = (typeof AUTONOMOUS_ANIMATION_IDS)[number];
export type AnimationId = P0BAnimationId | P0CAnimationId | P1AnimationId | AutonomousAnimationId;

/** 理毛的三種姿勢（PRD v2.1.44 §8.B.5 第 10 點）。 */
export const GROOM_POSES = Object.freeze(['face', 'chest', 'leg'] as const);
export type GroomPose = (typeof GROOM_POSES)[number];

// ---------------------------------------------------------------------------
// 尾巴、圖示、音效
// ---------------------------------------------------------------------------

/** 8 種尾巴情緒指標（PRD §4.3、§8.B.1）。 */
export const TAIL_STATES = Object.freeze([
  'neutral',
  'question_mark',
  'question_mark_tremble',
  'slow_sway',
  'fast_whip',
  'tucked_drooped',
  'curled_sleep',
  'puffed_alert',
] as const);
export type TailState = (typeof TAIL_STATES)[number];

/** 動態圖示（PRD §4.3、§8.B.1）。 */
export const ICON_IDS = Object.freeze([
  'fish',
  'water',
  'heart',
  'angry',
  'hospital',
  'sleep_zzz',
  'ball',
  'sweat',
] as const);
export type IconId = (typeof ICON_IDS)[number];

export const SOUND_IDS = Object.freeze([
  'meow_happy',
  'purr',
  'hiss',
  'eat_crunch',
  'drink_lap',
  'alert_meow',
  'play_chirp',
] as const);
export type SoundId = (typeof SOUND_IDS)[number];

// ---------------------------------------------------------------------------
// 優先級與狀態類別（PRD §8.B.1 表格）
// ---------------------------------------------------------------------------

export const BEHAVIOR_CATEGORIES = Object.freeze([
  'CRITICAL_NEEDS',
  'NEGATIVE_REACTION',
  'SLEEP_MODE',
  'MODERATE_NEEDS',
  'PLAYER_INTERACTION',
  'IDLE_AND_PATROL',
] as const);
export type BehaviorCategory = (typeof BEHAVIOR_CATEGORIES)[number];

export const BEHAVIOR_PRIORITIES = Object.freeze([100, 90, 80, 60, 40, 10] as const);
export type BehaviorPriority = (typeof BEHAVIOR_PRIORITIES)[number];

/** 各狀態類別對應之優先級。 */
export const BEHAVIOR_PRIORITY_BY_CATEGORY = Object.freeze({
  CRITICAL_NEEDS: 100,
  NEGATIVE_REACTION: 90,
  SLEEP_MODE: 80,
  MODERATE_NEEDS: 60,
  PLAYER_INTERACTION: 40,
  IDLE_AND_PATROL: 10,
} as const satisfies { readonly [K in BehaviorCategory]: BehaviorPriority });

// ---------------------------------------------------------------------------
// L1 抽象移動與環境可行性（D-263-48(1)、D-263-61 P-2 A；契約 §3.1）
// ---------------------------------------------------------------------------

/**
 * L1 抽象移動種類：只表達「是否走／跑／跳」，不含座標、速度、平台資訊（PRD §8.B.1-A、§8.B.1-B；
 * 契約 §2 第 4 點）。原定義於 `motion-physics` 編排子路徑，依 D-263-48(1) 移至此處。
 */
export type LocomotionKind = 'none' | 'walk' | 'run' | 'jump';

/**
 * 宿主編排層提供給 L1 的環境可行性（D-263-61 P-2 A）。
 * L1 待機抽樣依此篩選選項（PRD §8.B.1-A「待機抽樣規則」：無可跳目標時跳的權重為 0）。
 * Game Core 輸入中為選填；缺省時視為全部不可（見 `DEFAULT_BEHAVIOR_AFFORDANCES`）。
 */
export interface BehaviorAffordances {
  /** 目前位置可漫步／奔跑。 */
  readonly canWalk: boolean;
  /** 存在可跳上的其他跳台。 */
  readonly canJump: boolean;
  /** 目前站在平台上。 */
  readonly onPlatform: boolean;
  /** 目前走得到的地方；缺省視為都到不了。 */
  readonly destinations?: readonly BehaviorDestination[];
}

/**
 * 自主行為要走去的地方（PRD v2.1.44 §8.B.5）；實際位置由宿主決定。
 * `toy` 毛線球旁、`front` 畫面前方中央、`aside` 畫面旁邊、`favorite` 最愛的位置、`bowl` 碗旁、`tap` 玩家點的地板。
 */
export type BehaviorDestination = 'toy' | 'front' | 'aside' | 'favorite' | 'bowl' | 'tap';

/** `affordances` 缺省值：全部不可（D-263-61 P-2 A）。 */
export const DEFAULT_BEHAVIOR_AFFORDANCES: Readonly<BehaviorAffordances> = Object.freeze({
  canWalk: false,
  canJump: false,
  onPlatform: false,
});

// ---------------------------------------------------------------------------
// BehaviorDecision（PRD §0、§8.B.1）
// ---------------------------------------------------------------------------

/**
 * BehaviorEngine 輸出的完整行為決策。
 * `interruptible` 與 `cooldownMs` 僅供 Game Core 內部仲裁，不得拋出至 PetViewModel（PRD §5.2）。
 * `locomotion`：L1 抽象移動（D-263-61 P-2 A）；「決定跳」為 `animationId: 'idle'`＋`locomotion: 'jump'`，
 * 持續到落地（由下一次評估更新；契約 §3.1）。
 */
export interface BehaviorDecision {
  readonly animationId: AnimationId;
  readonly tailState: TailState;
  readonly iconIds: readonly IconId[];
  readonly soundId: SoundId | null;
  readonly durationMs: number;
  readonly interruptible: boolean;
  readonly cooldownMs: number;
  readonly locomotion: LocomotionKind;
  /** 只在走去某處時有值：到達或到不了由宿主通知，之後才開始要做的事。 */
  readonly destination?: BehaviorDestination;
  /** 只在 `groom` 時有值。 */
  readonly groomPose?: GroomPose;
}
