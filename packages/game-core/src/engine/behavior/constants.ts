/**
 * BehaviorEngine 常數與 Q8-A 單一確定性呈現輸出對應表（Master PRD v2.1.34 §8.B.1、§8.B.2（互動時長自 v2.1.34 起依種類區分）；
 * SPEC-04 設計 §2.3；PO 決策 S4-01 Q5-A～Q8-A）。
 *
 * 所有行為仲裁數值一律引用本常數，嚴禁各模組自訂不同數值。
 */
import type { BehaviorDecision, GameCommandType, IconId, SoundId } from '@shinuan/contracts';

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

  /** Priority 10：臥息機率 `30% + laziness * 0.5%`；`side_sleep` 需 `mood >= 80`（Q7-A 各 50%）；持續 `[4000, 8000]` 均勻整數毫秒。 */
  IDLE_REST_BASE_PROBABILITY: 0.3,
  IDLE_REST_PROBABILITY_PER_LAZINESS: 0.005,
  IDLE_SIDE_SLEEP_MIN_MOOD: 80,
  IDLE_SIDE_SLEEP_SHARE: 0.5,
  IDLE_MIN_DURATION_MS: 4_000,
  IDLE_MAX_DURATION_MS: 8_000,

  /**
   * 條件持續型行為（Priority 100／80）之 `durationMs` 輸出值。
   * PO 決策 S4-01 Q9-A：`0` = 無固定時長、持續至條件解除（仲裁器內部依條件重評結束）。
   */
  CONDITION_HELD_DURATION_MS: 0,
} as const);

export type BehaviorConstants = typeof BEHAVIOR_CONSTANTS;

/** Priority 40 同 Tick 佇列序（PRD §8.B.1：`FeedPet > DrinkWater > PlayWithPet > PetCat`）。 */
export const PLAYER_INTERACTION_QUEUE_ORDER = Object.freeze(['FeedPet', 'DrinkWater', 'PlayWithPet', 'PetCat'] as const);
export type PlayerInteractionCommandType = (typeof PLAYER_INTERACTION_QUEUE_ORDER)[number];

/** BehaviorEngine 接受之刺激指令類型（Priority 90 兩種＋Priority 40 四種）。 */
export const BEHAVIOR_STIMULUS_TYPES = Object.freeze([
  'TriggerLanding',
  'PokePet',
  ...PLAYER_INTERACTION_QUEUE_ORDER,
] as const satisfies readonly GameCommandType[]);
export type BehaviorStimulusType = (typeof BEHAVIOR_STIMULUS_TYPES)[number];

/** 行為變體（同一類別下之具體呈現；供除錯、Sandbox 顯示與測試斷言）。 */
export const BEHAVIOR_VARIANTS = Object.freeze([
  'CRITICAL',
  'LANDING',
  'POKE',
  'SLEEP',
  'REMINDER',
  'FEED',
  'DRINK',
  'TSUNDERE_SNIFF',
  'PET',
  'PLAY',
  'IDLE_WALK',
  'IDLE_CAT_LOAF',
  'IDLE_SIDE_SLEEP',
] as const);
export type BehaviorVariant = (typeof BEHAVIOR_VARIANTS)[number];

// ---------------------------------------------------------------------------
// Q8-A 單一確定性呈現輸出對應表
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
  });
}
