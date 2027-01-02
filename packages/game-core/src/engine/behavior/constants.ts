/**
 * BehaviorEngine 常數與 Q8-A 單一確定性呈現輸出對應表（Master PRD v2.1.34 §8.B.1、§8.B.2（互動時長自 v2.1.34 起依種類區分）；
 * SPEC-04 設計 §2.3；PO 決策 S4-01 Q5-A～Q8-A）。
 *
 * 所有行為仲裁數值一律引用本常數，嚴禁各模組自訂不同數值。
 */
import type { BehaviorDecision, BehaviorDestination, GameCommandType, GroomPose, IconId, SoundId } from '@shinuan/contracts';

/** PRD §8.B.1／§8.B.2 原文常數（嚴禁修改任何數值）。 */
export const BEHAVIOR_CONSTANTS = Object.freeze({
  /** Priority 100：`health < 30 || hunger < 15 || hydration < 15`。 */
  CRITICAL_HEALTH_BELOW: 30,
  CRITICAL_HUNGER_BELOW: 15,
  CRITICAL_HYDRATION_BELOW: 15,

  /** Priority 90：`[now - 10000, now]` 內 `PokePet > 3` 次（第 4 次觸發）；`TriggerLanding` 須 `dropHeightRatio > 0.25`。 */
  POKE_WINDOW_MS: 10_000,
  POKE_TRIGGER_MIN_EXCLUSIVE: 3,
  LANDING_DROP_HEIGHT_RATIO_MIN_EXCLUSIVE: 0.25,
  NEGATIVE_REACTION_DURATION_MS: 4_000,
  NEGATIVE_COOLDOWN_MS: 15_000,

  /** Priority 80：本地 `23:00 ~ 07:00`。 */
  SLEEP_START_HOUR: 23,
  SLEEP_END_HOUR: 7,

  /** Priority 60：`hunger < 40 || hydration < 40 || mood < 45`；持續 5,000 ms；共用冷卻 60,000 ms（自 startedAt 起算）。 */
  MODERATE_HUNGER_BELOW: 40,
  MODERATE_HYDRATION_BELOW: 40,
  MODERATE_MOOD_BELOW: 45,
  MODERATE_REMINDER_DURATION_MS: 5_000,
  MODERATE_REMINDER_COOLDOWN_MS: 60_000,

  /**
   * Priority 40 互動時長（Master PRD v2.1.34；PO 決策 D-263-04／D-263-08）：
   * `pet` 1,500 ms；`eat`／`water`／`play` 各 2,000 ms。
   * 傲嬌 `tsundere >= 70` 餵 `free_basic_kibble` 45% 先撇頭 2,000 ms。
   */
  INTERACTION_DURATION_PET_MS: 1_500,
  INTERACTION_DURATION_EAT_MS: 2_000,
  INTERACTION_DURATION_WATER_MS: 2_000,
  INTERACTION_DURATION_PLAY_MS: 2_000,
  TSUNDERE_THRESHOLD: 70,
  TSUNDERE_SNIFF_PROBABILITY: 0.45,
  TSUNDERE_SNIFF_DURATION_MS: 2_000,
  TSUNDERE_SNIFF_ITEM_ID: 'free_basic_kibble',

  /** Priority 10：臥息機率 `30% + laziness * 0.5%`；`side_sleep` 需 `mood >= 80`（Q7-A 各 50%）；臥息持續 `[20000, 60000]`、走路 `[4000, 8000]` 均勻整數毫秒。 */
  IDLE_REST_BASE_PROBABILITY: 0.3,
  IDLE_REST_PROBABILITY_PER_LAZINESS: 0.005,
  IDLE_SIDE_SLEEP_MIN_MOOD: 80,
  IDLE_SIDE_SLEEP_SHARE: 0.5,
  IDLE_REST_MIN_DURATION_MS: 20_000,
  IDLE_REST_MAX_DURATION_MS: 60_000,
  IDLE_MIN_DURATION_MS: 4_000,
  IDLE_MAX_DURATION_MS: 8_000,

  /**
   * Priority 10 未臥息時之權重抽樣（Master PRD v2.1.34 §8.B.1-A「待機抽樣規則」）：
   * `walk` 為 `1`、跳上其他跳台為 `2`（無可跳目標時 `0`）、`run_chase` 為 `1 × (0.5 + curiosity/100)`、
   * `belly_roll` 為 `1 × (0.5 + affection/100)`。
   */
  IDLE_WALK_WEIGHT: 1,
  IDLE_JUMP_WEIGHT: 2,
  IDLE_PERSONALITY_WEIGHT_UNIT: 1,
  IDLE_PERSONALITY_WEIGHT_BASE: 0.5,
  IDLE_PERSONALITY_WEIGHT_DIVISOR: 100,

  /** §8.B.1-A：`belly_roll` 持續 `[4000, 7000]` 均勻整數毫秒（待機與雙擊頭部共用）。 */
  BELLY_ROLL_MIN_DURATION_MS: 4_000,
  BELLY_ROLL_MAX_DURATION_MS: 7_000,
  /** §8.B.1-A：`run_chase` 持續 `3,000 ~ 6,000` 均勻抽樣（比照既有待機取整數毫秒）。 */
  RUN_CHASE_MIN_DURATION_MS: 3_000,
  RUN_CHASE_MAX_DURATION_MS: 6_000,
  /** §8.B.1-A：`play_pose` 於 `run_chase` 正常結束後接續 `2,000 ms`。 */
  PLAY_POSE_DURATION_MS: 2_000,
  /** §8.B.1-A：`drowsy` 1,200 ms（入睡前過場；只在待機中跨過 23:00 時播一次，D-263-70(2)）。 */
  DROWSY_DURATION_MS: 1_200,
  /** §8.B.1-A：`yawn` 1,500 ms；`cat_loaf` 期間每累計滿 8,000 ms 擲一次 20%（跨次累計，哈欠時間計入，D-263-70(4)）。 */
  YAWN_DURATION_MS: 1_500,
  YAWN_CHECK_INTERVAL_MS: 8_000,
  YAWN_PROBABILITY: 0.2,
  /** §8.B.1-A：`waking` 2,300 ms（07:00 自然醒或夜間睡眠中被有效互動喚醒；D-263-70(3)）。 */
  WAKING_DURATION_MS: 2_300,
  /** 答應玩球後最久保持清醒、等 `PlayWithPet` 的時間（SHINUAN-HOME-LIFE-01 丙1b；僅夜間有作用）。 */
  TOY_WAIT_MS: 30_000,

  /** 碗內不新鮮而不吃之撇頭（v2.1.35 §8.B.1「貓自己吃喝的呈現」）：2,000 ms；冷卻 10,000 ms，自開始播放起算。 */
  STALE_BOWL_SNIFF_DURATION_MS: 2_000,
  STALE_BOWL_SNIFF_COOLDOWN_MS: 10_000,

  /** 拖曳放下後（v2.1.39 §8.B.1-C）：站 1,500 ms、走 `[4000, 6000]` 均勻整數毫秒（夜間固定 4,000 ms）；20,000 ms 內不躺。 */
  PUT_DOWN_STAND_DURATION_MS: 1_500,
  PUT_DOWN_WALK_MIN_DURATION_MS: 4_000,
  PUT_DOWN_WALK_MAX_DURATION_MS: 6_000,
  PUT_DOWN_NIGHT_WALK_DURATION_MS: 4_000,
  PUT_DOWN_NO_LIE_MS: 20_000,

  /** 心情愛心（v2.1.39 §8.B.1）：每 30,000 ms 一段，`mood >= 70` 時 1/6 機率於段首顯示 2,000 ms。 */
  MOOD_HEART_SLOT_MS: 30_000,
  MOOD_HEART_DURATION_MS: 2_000,
  MOOD_HEART_PROBABILITY: 1 / 6,
  MOOD_HEART_MIN_MOOD: 70,

  /**
   * 條件持續型行為（Priority 100／80）之 `durationMs` 輸出值。
   * PO 決策 S4-01 Q9-A：`0` = 無固定時長、持續至條件解除（仲裁器內部依條件重評結束）。
   */
  CONDITION_HELD_DURATION_MS: 0,
} as const);

export type BehaviorConstants = typeof BEHAVIOR_CONSTANTS;

/** 自主行為（PRD v2.1.44 §8.B.5）；`DESTINATION_WAIT_MS` 為宿主沒通知時的最長等待，非 PRD 數值。 */
export const AUTONOMOUS_CONSTANTS = Object.freeze({
  DESTINATION_WAIT_MS: 20_000,

  RUN_CHASE_COOLDOWN_MS: 120_000,
  MEAL_WASH_PROBABILITY: 0.5,
  MEAL_REST_PROBABILITY: 0.8,
  FAVORITE_PROBABILITY: 0.5,

  NAP_BASE_PROBABILITY: 0.15,
  NAP_PROBABILITY_PER_LAZINESS: 0.002,
  NAP_MIN_DURATION_MS: 120_000,
  NAP_MAX_DURATION_MS: 300_000,
  NAP_COOLDOWN_MS: 1_200_000,
  NAP_FOREGROUND_GUARD_MS: 30_000,

  STRETCH_DURATION_MS: 1_500,
  STRETCH_AFTER_REST_PROBABILITY: 0.3,

  GROOM_WEIGHT: 1,
  GROOM_MIN_DURATION_MS: 10_000,
  GROOM_MAX_DURATION_MS: 20_000,
  GROOM_COOLDOWN_MS: 180_000,
  GROOM_AFTER_NAP_PROBABILITY: 0.5,
  GROOM_FACE_SHARE: 0.5,
  GROOM_CHEST_SHARE: 0.35,

  TOY_WATCH_PROBABILITY: 0.2,
  TOY_WATCH_DURATION_MS: 3_000,
  SELF_PLAY_MIN_DURATION_MS: 8_000,
  SELF_PLAY_MAX_DURATION_MS: 15_000,
  SELF_PLAY_WINDOW_MS: 600_000,
  SELF_PLAY_WINDOW_LIMIT: 2,
  SELF_PLAY_COOLDOWN_MS: 1_800_000,

  BEG_SLOT_MS: 120_000,
  BEG_BASE_PROBABILITY: 0.25,
  BEG_PROBABILITY_PER_AFFECTION: 0.0035,
  BEG_MIN_MOOD: 45,
  BEG_DURATION_MS: 10_000,
  /** 生氣動畫結束後不撒嬌的時間：`2` 分鐘起，每點傲嬌加 `1.8` 秒，最長 `5` 分鐘（D-CB-10）。 */
  BEG_AFTER_ANGER_MS: 120_000,
  BEG_AFTER_ANGER_MS_PER_TSUNDERE: 1_800,

  IGNORE_BASE_PROBABILITY: 0.03,
  IGNORE_PROBABILITY_PER_TSUNDERE: 0.0009,
  IGNORE_DURATION_MS: 2_000,
  IGNORE_COOLDOWN_MS: 600_000,

  BOWL_WATCH_PROBABILITY: 0.2,
  BOWL_WATCH_DURATION_MS: 5_000,
  FOOD_POURED_WINDOW_MS: 300_000,

  HOME_TOY_SLOT_MS: 1_800_000,
  HOME_TOY_BASE_PROBABILITY: 0.05,
  HOME_TOY_PROBABILITY_PER_CURIOSITY: 0.001,
  HOME_TOY_DAILY_LIMIT: 2,
} as const);

/** Priority 40 同 Tick 佇列序（PRD §8.B.1：`FeedPet > DrinkWater > PlayWithPet > PetCat`）。 */
export const PLAYER_INTERACTION_QUEUE_ORDER = Object.freeze(['FeedPet', 'DrinkWater', 'PlayWithPet', 'PetCat'] as const);
export type PlayerInteractionCommandType = (typeof PLAYER_INTERACTION_QUEUE_ORDER)[number];

/** BehaviorEngine 接受之刺激指令類型（Priority 90 兩種、Priority 40 四種、自主行為兩種）。 */
export const BEHAVIOR_STIMULUS_TYPES = Object.freeze([
  'TriggerLanding',
  'PokePet',
  ...PLAYER_INTERACTION_QUEUE_ORDER,
  'DestinationReached',
  'TapFloor',
] as const satisfies readonly GameCommandType[]);
export type BehaviorStimulusType = (typeof BEHAVIOR_STIMULUS_TYPES)[number];

/** 行為變體（同一類別下之具體呈現；供除錯、Sandbox 顯示與測試斷言）。 */
export const BEHAVIOR_VARIANTS = Object.freeze([
  'CRITICAL',
  'LANDING',
  'POKE',
  'SLEEP',
  'DROWSY',
  'WAKING',
  'REMINDER',
  'FEED',
  'DRINK',
  'TSUNDERE_SNIFF',
  'PET',
  'PET_DOUBLE_TAP',
  'PLAY',
  'IDLE_WALK',
  'IDLE_CAT_LOAF',
  'IDLE_YAWN',
  'IDLE_SIDE_SLEEP',
  'IDLE_JUMP',
  'IDLE_RUN_CHASE',
  'IDLE_BELLY_ROLL',
  'IDLE_PLAY_POSE',
  'SELF_FEED',
  'SELF_FEED_SNIFF',
  'STALE_BOWL_SNIFF',
  'PUT_DOWN_STAND',
  'TOY_WAIT',
  'PUT_DOWN_WALK',
  'PET_IGNORED',
  'IDLE_NAP',
  'IDLE_STRETCH',
  'IDLE_NAP_STRETCH',
  'IDLE_GROOM',
  'IDLE_WASH',
  'IDLE_SELF_PLAY',
  'IDLE_TOY_WATCH',
  'IDLE_BEG',
  'IDLE_BOWL_WATCH',
  'IDLE_GO_TOY',
  'IDLE_GO_BEG',
  'IDLE_GO_FAVORITE',
  'IDLE_GO_BOWL',
  'IDLE_GO_TAP',
] as const);
export type BehaviorVariant = (typeof BEHAVIOR_VARIANTS)[number];

// ---------------------------------------------------------------------------
// Q8-A 單一確定性呈現輸出對應表
//
// `locomotion`（D-263-61 P-2 A；Manager 技術裁定 D-263-69(3)）：`walk` ➔ `'walk'`、`run_chase` ➔ `'run'`、
// 自主跳台決策（`idle`）➔ `'jump'`，其餘一律 `'none'`。
// ---------------------------------------------------------------------------

function decision(d: BehaviorDecision): BehaviorDecision {
  return Object.freeze({ ...d, iconIds: Object.freeze([...d.iconIds]) });
}

const C = BEHAVIOR_CONSTANTS;

/** 100（CRITICAL_NEEDS）：`iconIds` 依 `health → hydration → hunger` 序合併。 */
export function criticalNeedsDecision(iconIds: readonly IconId[]): BehaviorDecision {
  return decision({
    animationId: 'crouch_alert',
    tailState: 'tucked_drooped',
    iconIds,
    soundId: 'alert_meow',
    durationMs: C.CONDITION_HELD_DURATION_MS,
    interruptible: false,
    cooldownMs: 0,
    locomotion: 'none',
  });
}

/** 90（NEGATIVE_REACTION）：`LANDING` 與 `POKE` 呈現相同。 */
export const NEGATIVE_REACTION_DECISION: BehaviorDecision = decision({
  animationId: 'turn_back_angry',
  tailState: 'fast_whip',
  iconIds: ['angry'],
  soundId: 'hiss',
  durationMs: C.NEGATIVE_REACTION_DURATION_MS,
  interruptible: false,
  cooldownMs: C.NEGATIVE_COOLDOWN_MS,
  locomotion: 'none',
});

/** 80（SLEEP_MODE）。 */
export const SLEEP_MODE_DECISION: BehaviorDecision = decision({
  animationId: 'sleep',
  tailState: 'curled_sleep',
  iconIds: ['sleep_zzz'],
  soundId: null,
  durationMs: C.CONDITION_HELD_DURATION_MS,
  interruptible: true,
  cooldownMs: 0,
  locomotion: 'none',
});

/** 60（MODERATE_NEEDS）：`iconIds` 依 `hydration → hunger → mood` 序合併。 */
export function moderateNeedsDecision(iconIds: readonly IconId[]): BehaviorDecision {
  return decision({
    animationId: 'sit',
    tailState: 'slow_sway',
    iconIds,
    soundId: 'meow_happy',
    durationMs: C.MODERATE_REMINDER_DURATION_MS,
    interruptible: true,
    cooldownMs: C.MODERATE_REMINDER_COOLDOWN_MS,
    locomotion: 'none',
  });
}

function eatDecision(soundId: SoundId, durationMs: number): BehaviorDecision {
  return decision({
    animationId: 'eat',
    tailState: 'question_mark_tremble',
    iconIds: [],
    soundId,
    durationMs,
    interruptible: false,
    cooldownMs: 0,
    locomotion: 'none',
  });
}

/** 40 FeedPet ➔ `eat` ＋ `eat_crunch`。 */
export const FEED_DECISION: BehaviorDecision = eatDecision('eat_crunch', C.INTERACTION_DURATION_EAT_MS);
/** 40 DrinkWater ➔ `eat` ＋ `drink_lap`。 */
export const DRINK_DECISION: BehaviorDecision = eatDecision('drink_lap', C.INTERACTION_DURATION_WATER_MS);

/** 40 FeedPet 傲嬌前段（2,000 ms）。 */
export const TSUNDERE_SNIFF_DECISION: BehaviorDecision = decision({
  animationId: 'sniff_and_turn_away',
  tailState: 'neutral',
  iconIds: ['sweat'],
  soundId: null,
  durationMs: C.TSUNDERE_SNIFF_DURATION_MS,
  interruptible: false,
  cooldownMs: 0,
  locomotion: 'none',
});

/**
 * 貓自己吃喝之 `eat`（v2.1.35 §8.B.1；吃與喝共用，表現欄位與 `FeedPet` 的 `eat` 相同）。
 * 白天屬 Priority 10、可被中斷；夜間歸 Priority 80、只可被 100／90 中斷。
 */
export function selfFeedDecision(overnight: boolean): BehaviorDecision {
  return decision({ ...FEED_DECISION, interruptible: !overnight });
}

/** 傲嬌貓自己吃免費乾糧之前段撇頭（§8.C.4 第 8 點；表現欄位同 §8.B.2 第 1 點）。 */
export function selfFeedSniffDecision(overnight: boolean): BehaviorDecision {
  return decision({ ...TSUNDERE_SNIFF_DECISION, interruptible: !overnight });
}

/** 10 碗內不新鮮而不吃（v2.1.35 §8.B.1；表現欄位同 §8.B.2 第 1 點的撇頭）。 */
export const STALE_BOWL_SNIFF_DECISION: BehaviorDecision = decision({
  ...TSUNDERE_SNIFF_DECISION,
  durationMs: C.STALE_BOWL_SNIFF_DURATION_MS,
  interruptible: true,
  cooldownMs: C.STALE_BOWL_SNIFF_COOLDOWN_MS,
});

/** 40 PetCat。 */
export const PET_DECISION: BehaviorDecision = decision({
  animationId: 'pet',
  tailState: 'question_mark',
  iconIds: ['heart'],
  soundId: 'purr',
  durationMs: C.INTERACTION_DURATION_PET_MS,
  interruptible: false,
  cooldownMs: 0,
  locomotion: 'none',
});

/** 40 PlayWithPet。 */
export const PLAY_DECISION: BehaviorDecision = decision({
  animationId: 'play',
  tailState: 'question_mark',
  iconIds: ['ball'],
  soundId: 'play_chirp',
  durationMs: C.INTERACTION_DURATION_PLAY_MS,
  interruptible: false,
  cooldownMs: 0,
  locomotion: 'none',
});

/** 10（IDLE_AND_PATROL）：`walk` ➔ `question_mark`；臥息（`cat_loaf`／`side_sleep`）➔ `neutral`。 */
export function idleDecision(animationId: 'walk' | 'cat_loaf' | 'side_sleep', durationMs: number): BehaviorDecision {
  return decision({
    animationId,
    tailState: animationId === 'walk' ? 'question_mark' : 'neutral',
    iconIds: [],
    soundId: null,
    durationMs,
    interruptible: true,
    cooldownMs: 0,
    locomotion: animationId === 'walk' ? 'walk' : 'none',
  });
}

/**
 * 10 待機 `belly_roll`（Master PRD v2.1.34 §8.B.1-A 表現欄位「`belly_roll`（待機）」列；持續 `[4000, 7000]`）。
 */
export function idleBellyRollDecision(durationMs: number): BehaviorDecision {
  return decision({
    animationId: 'belly_roll',
    tailState: 'question_mark',
    iconIds: ['heart'],
    soundId: 'purr',
    durationMs,
    interruptible: true,
    cooldownMs: 0,
    locomotion: 'none',
  });
}

/**
 * 40 雙擊頭部（`PetCat` 帶 `gesture: 'double_tap'`）➔ `belly_roll`（§8.B.1-A 表現欄位「`belly_roll`（雙擊，Priority 40）」列；
 * 不可中斷；持續 `[4000, 7000]`；數值結算沿用 `PetCat`，本引擎不涉及）。
 */
export function doubleTapBellyRollDecision(durationMs: number): BehaviorDecision {
  return decision({
    animationId: 'belly_roll',
    tailState: 'question_mark',
    iconIds: ['heart'],
    soundId: 'purr',
    durationMs,
    interruptible: false,
    cooldownMs: 0,
    locomotion: 'none',
  });
}

/** 10 待機 `run_chase`（§8.B.1-A 表現欄位；持續 `3,000 ~ 6,000`；`locomotion: 'run'`）。 */
export function runChaseDecision(durationMs: number): BehaviorDecision {
  return decision({
    animationId: 'run_chase',
    tailState: 'question_mark',
    iconIds: [],
    soundId: null,
    durationMs,
    interruptible: true,
    cooldownMs: 0,
    locomotion: 'run',
  });
}

/** 10 `play_pose`：僅於 `run_chase` 正常結束後接續 `2,000 ms`（§8.B.1-A）。 */
export const PLAY_POSE_DECISION: BehaviorDecision = decision({
  animationId: 'play_pose',
  tailState: 'question_mark',
  iconIds: [],
  soundId: null,
  durationMs: C.PLAY_POSE_DURATION_MS,
  interruptible: true,
  cooldownMs: 0,
  locomotion: 'none',
});

/**
 * 10 自主跳台決策（D-263-61 P-2 A；契約 §3.1）：`animationId: 'idle'`＋`locomotion: 'jump'`，持續到落地
 * （`durationMs = 0` 無固定時長；直到收到 `TriggerLanding` 或被更高優先級取代，期間不重抽）。
 * `tailState`／`iconIds`／`soundId`／`interruptible` PRD 未列，比照 `cat_loaf` 之中性值（Manager 技術裁定 D-263-71(2)(3)）。
 */
export const IDLE_JUMP_DECISION: BehaviorDecision = decision({
  animationId: 'idle',
  tailState: 'neutral',
  iconIds: [],
  soundId: null,
  durationMs: C.CONDITION_HELD_DURATION_MS,
  interruptible: true,
  cooldownMs: 0,
  locomotion: 'jump',
});

/** 10 拖曳放下後的原地站立（v2.1.39 §8.B.1-C）；不能走時也用來代替走路。 */
export function putDownStandDecision(durationMs: number): BehaviorDecision {
  return decision({ ...IDLE_JUMP_DECISION, durationMs, locomotion: 'none' });
}

/** 80 入睡前過場 `drowsy`（§8.B.1-A 表現欄位；D-263-70(2)）。 */
export const DROWSY_DECISION: BehaviorDecision = decision({
  animationId: 'drowsy',
  tailState: 'curled_sleep',
  iconIds: [],
  soundId: null,
  durationMs: C.DROWSY_DURATION_MS,
  interruptible: true,
  cooldownMs: 0,
  locomotion: 'none',
});

/** 10 `cat_loaf` 附屬 `yawn`（§8.B.1-A 表現欄位；D-263-70(4)）。 */
export const YAWN_DECISION: BehaviorDecision = decision({
  animationId: 'yawn',
  tailState: 'neutral',
  iconIds: [],
  soundId: null,
  durationMs: C.YAWN_DURATION_MS,
  interruptible: true,
  cooldownMs: 0,
  locomotion: 'none',
});

/** 80 ➔ 40 入睡結束過場 `waking`（§8.B.1-A 表現欄位；D-263-70(3)）。 */
export const WAKING_DECISION: BehaviorDecision = decision({
  animationId: 'waking',
  tailState: 'neutral',
  iconIds: [],
  soundId: null,
  durationMs: C.WAKING_DURATION_MS,
  interruptible: false,
  cooldownMs: 0,
  locomotion: 'none',
});

// ---------------------------------------------------------------------------
// 自主行為（PRD v2.1.44 §8.B.5）
// ---------------------------------------------------------------------------

const A = AUTONOMOUS_CONSTANTS;

function quietDecision(animationId: 'nap' | 'stretch' | 'groom' | 'sit', durationMs: number, tailState: BehaviorDecision['tailState'] = 'neutral'): BehaviorDecision {
  return decision({ ...IDLE_JUMP_DECISION, animationId, tailState, durationMs, locomotion: 'none' });
}

export function napDecision(durationMs: number): BehaviorDecision {
  return quietDecision('nap', durationMs, 'curled_sleep');
}

export const STRETCH_DECISION: BehaviorDecision = quietDecision('stretch', A.STRETCH_DURATION_MS);

export function groomDecision(groomPose: GroomPose, durationMs: number): BehaviorDecision {
  return decision({ ...quietDecision('groom', durationMs), groomPose });
}

/** 自己玩球：動畫沿用 `play`，但不發聲、不顯示玩家陪玩的 🧶。 */
export function selfPlayDecision(durationMs: number): BehaviorDecision {
  return decision({ ...PLAY_DECISION, iconIds: [], soundId: null, durationMs, interruptible: true });
}

export const TOY_WATCH_DECISION: BehaviorDecision = quietDecision('sit', A.TOY_WATCH_DURATION_MS);
export const BOWL_WATCH_DECISION: BehaviorDecision = quietDecision('sit', A.BOWL_WATCH_DURATION_MS);
export const BEG_DECISION: BehaviorDecision = quietDecision('sit', A.BEG_DURATION_MS, 'slow_sway');

/** 走去某處：等宿主送 `DestinationReached`，逾時視同到不了。 */
export function goDecision(destination: BehaviorDestination): BehaviorDecision {
  return decision({ ...idleDecision('walk', A.DESTINATION_WAIT_MS), destination });
}

/** 40 不想理你：取代 `pet`，不顯示圖示。 */
export const PET_IGNORED_DECISION: BehaviorDecision = decision({
  ...TSUNDERE_SNIFF_DECISION,
  iconIds: [],
  durationMs: A.IGNORE_DURATION_MS,
});
