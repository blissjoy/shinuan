/**
 * 自主行為的機率與判定（PRD v2.1.44 §8.B.5）。
 *
 * 純函式；標有種子者各自獨立抽 1 次，不消耗待機抽樣的亂數序列。
 */
import type { PetState } from '@shinuan/contracts';
import { isSick } from '../bowl/bowl-rules';
import { MVP_QUIRK_DEFINITIONS, QUIRK_MODIFIER_CONSTANTS, applyQuirkModifiers, combineQuirkModifiers } from '../personality/quirk-modifiers';
import { createSeededRandom, nextRandom } from '../prng';
import { AUTONOMOUS_CONSTANTS as A, BEHAVIOR_CONSTANTS as C } from './constants';

type Personality = Pick<PetState, 'basePersonality'>;

/** 餓、渴或不舒服（§8.B.5 第 1 點）；低於 15 已包含在低於 40 內。 */
export function isUncomfortable(pet: Pick<PetState, 'needs' | 'recoveryState' | 'health'>): boolean {
  return pet.needs.hunger < C.MODERATE_HUNGER_BELOW || pet.needs.hydration < C.MODERATE_HYDRATION_BELOW || isSick(pet);
}

export function napProbability(pet: Personality): number {
  return A.NAP_BASE_PROBABILITY + A.NAP_PROBABILITY_PER_LAZINESS * pet.basePersonality.laziness;
}

export function begSlot(unixMs: number): number {
  return Math.floor(unixMs / A.BEG_SLOT_MS);
}

/** `foodPouredRecently`：5 分鐘內倒過飼料，只影響 `treat_lover` 持有者。 */
export function begProbability(pet: Personality & Pick<PetState, 'quirks'>, foodPouredRecently = false): number {
  const base = A.BEG_BASE_PROBABILITY + A.BEG_PROBABILITY_PER_AFFECTION * pet.basePersonality.affection;
  const quirks = pet.quirks.filter((q) => q === 'shy_observer' || (q === 'treat_lover' && foodPouredRecently));
  return quirks.length === 0 ? base : combineQuirkModifiers(base, quirks.map((q) => MVP_QUIRK_DEFINITIONS[q]));
}

export function rollBeg(seed: string, slot: number, probability: number): boolean {
  return nextRandom(createSeededRandom(`${seed}:beg:v1:${slot}`)) < probability;
}

/** 生氣結束後多久內不撒嬌（毫秒）。 */
export function begDelayAfterAnger(pet: PetState): number {
  return A.BEG_AFTER_ANGER_MS + Math.round(pet.basePersonality.tsundere * A.BEG_AFTER_ANGER_MS_PER_TSUNDERE);
}

export function ignoreProbability(pet: Personality): number {
  return A.IGNORE_BASE_PROBABILITY + A.IGNORE_PROBABILITY_PER_TSUNDERE * pet.basePersonality.tsundere;
}

export function rollIgnore(seed: string, now: number, probability: number): boolean {
  return nextRandom(createSeededRandom(`${seed}:ignore:v1:${now}`)) < probability;
}

/** 走到玩家點的地板。 */
export function tapApproachProbability(pet: Pick<PetState, 'quirks'>): number {
  return applyQuirkModifiers(QUIRK_MODIFIER_CONSTANTS.CURSOR_APPROACH_BASE_PROBABILITY, pet.quirks, 'cursor_approach').probability;
}

/** 倒了飼料但沒吃時跑去看碗；`treat_lover` 必定（不套用 0.95 上限）。 */
export function bowlWatchProbability(pet: Pick<PetState, 'quirks'>): number {
  return pet.quirks.includes('treat_lover') ? 1 : A.BOWL_WATCH_PROBABILITY;
}
