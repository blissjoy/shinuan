/**
 * 宿主要自行查詢的習性（PRD v2.1.44 §8.B.5 第 7 點）：最愛的位置、桌面偏好側、在外面自己回家玩球。純函式。
 */
import { BEHAVIOR_PRIORITY_BY_CATEGORY, type PetState, type TraitId } from '@shinuan/contracts';
import { homeDoorOf } from '../home-door';
import { createSeededRandom, nextRandom } from '../prng';
import { initialKnownTrait } from '../traits/trait-rules';
import { isUncomfortable } from './autonomous';
import { isSleepPeriod, type BehaviorRuntimeState } from './behavior-engine';
import { AUTONOMOUS_CONSTANTS as A } from './constants';

export type FavoriteSpot = 'windowsill' | 'shelf' | 'bowl' | 'door';

const SPOT_BY_TRAIT: Readonly<Partial<Record<TraitId, FavoriteSpot>>> = Object.freeze({ curiosity: 'windowsill', tsundere: 'shelf', laziness: 'bowl', affection: 'door' });

export function favoriteSpotOf(pet: Pick<PetState, 'basePersonality' | 'quirks'>, now: number, timezoneOffsetMinutes: number): FavoriteSpot {
  if (pet.quirks.includes('sun_bather') && !isSleepPeriod(now, timezoneOffsetMinutes)) return 'windowsill';
  // `initialKnownTrait` 只會是四項基礎性格之一
  return SPOT_BY_TRAIT[initialKnownTrait(pet.basePersonality)]!;
}

export function desktopSideOf(pet: Pick<PetState, 'genetics'>): 'left' | 'right' {
  return nextRandom(createSeededRandom(`${pet.genetics.seed}:desk-side:v1`)) < 0.5 ? 'left' : 'right';
}

export function homeToySlot(unixMs: number): number {
  return Math.floor(unixMs / A.HOME_TOY_SLOT_MS);
}

export function homeToyProbability(pet: Pick<PetState, 'basePersonality'>): number {
  return A.HOME_TOY_BASE_PROBABILITY + A.HOME_TOY_PROBABILITY_PER_CURIOSITY * pet.basePersonality.curiosity;
}

export function rollHomeToy(pet: Pick<PetState, 'basePersonality' | 'genetics'>, slot: number): boolean {
  return nextRandom(createSeededRandom(`${pet.genetics.seed}:home-toy:v1:${slot}`)) < homeToyProbability(pet);
}

export interface HomeToyInput {
  readonly pet: PetState;
  readonly now: number;
  readonly timezoneOffsetMinutes: number;
  /** 上次判定過的時段（宿主記住即可，不需存檔）。 */
  readonly lastSlot: number | null;
  /** 今天（本地日期）已成立的次數，由宿主存放。 */
  readonly playedToday: number;
  readonly isForeground: boolean;
  readonly isTouching: boolean;
  /** 正在進行的行為；生氣、回應玩家等較高優先級與打盹時不判定（PRD §8.B.5 第 1 點）。 */
  readonly behavior: Pick<BehaviorRuntimeState, 'activePriority' | 'activeVariant'>;
}

/** `blocked` 條件不符、不用掉時段；`slot_used` 這段已判定過；`stay` 沒抽中；`go` 回家玩球。 */
export type HomeToyResult = 'blocked' | 'slot_used' | 'stay' | 'go';

/** 放養中是否自己回家玩球；`go` 時宿主接著以 `recordHomeReturn(..., 'self_toy')` 記錄。 */
export function checkHomeToyReturn(input: HomeToyInput): { readonly slot: number; readonly result: HomeToyResult } {
  const { pet, now } = input;
  const slot = homeToySlot(now);
  const blocked =
    homeDoorOf(pet).locked ||
    pet.isCarePaused ||
    input.isForeground ||
    input.isTouching ||
    (input.behavior.activePriority ?? 0) > BEHAVIOR_PRIORITY_BY_CATEGORY.IDLE_AND_PATROL ||
    input.behavior.activeVariant === 'IDLE_NAP' ||
    input.playedToday >= A.HOME_TOY_DAILY_LIMIT ||
    isSleepPeriod(now, input.timezoneOffsetMinutes) ||
    isUncomfortable(pet);
  if (blocked) return { slot, result: 'blocked' };
  if (input.lastSlot !== null && input.lastSlot >= slot) return { slot, result: 'slot_used' };
  return { slot, result: rollHomeToy(pet, slot) ? 'go' : 'stay' };
}
