/**
 * 貓要不要過來玩（PRD v2.1.42 §8.D「玩具」）：在家醒著、在外面、睡覺各有一式機率；睡覺時一直被打擾會生氣。
 *
 * 純函式；亂數獨立產生、不消耗其他亂數序列，也不改任何狀態。
 */
import type { PetState } from '@shinuan/contracts';
import { isSleepPeriod, lastLocalHour } from './behavior/behavior-engine';
import { isSick } from './bowl/bowl-rules';
import { createSeededRandom, nextRandom } from './prng';

/** 睡覺被打擾的規則數值（PRD v2.1.42 §8.D「打擾」）。 */
export const SLEEP_DISTURB_CONSTANTS = Object.freeze({
  /** 計數窗口（含端點）。 */
  WINDOW_MS: 10_000,
  /** 窗口內滿幾次就生氣。 */
  TRIGGER_COUNT: 4,
  MOOD_DELTA: -3,
  /** 心情不會因打擾低於此值；原本 `<=` 此值者不扣。 */
  MOOD_FLOOR: 40,
  /** 非夜間生氣後，「同一段睡眠」持續多久。 */
  DAYTIME_SAME_SLEEP_MS: 2 * 3_600_000,
} as const);

const NIGHT_END_HOUR = 7;
const MS_PER_DAY = 86_400_000;

const clamp = (value: number, min: number, max: number): number => Math.min(max, Math.max(min, value));
const moodAdjustment = (mood: number): number => (mood >= 70 ? 0.15 : mood >= 40 ? 0 : -0.15);

/** 玩家拿出玩具時，貓過來玩的機率：越好奇越高、越慵懶越低，心情好壞再加減。 */
export function toyJoinProbability({ basePersonality: { curiosity, laziness }, needs: { mood } }: Pick<PetState, 'basePersonality' | 'needs'>): number {
  return clamp(0.55 + 0.003 * (curiosity - laziness) + moodAdjustment(mood), 0.2, 1);
}

/** 這一次會不會過來玩；同一 `seed` 與時間結果恆定。 */
export function rollToyJoin(pet: Pick<PetState, 'basePersonality' | 'needs' | 'genetics'>, now: number): boolean {
  return nextRandom(createSeededRandom(`${pet.genetics.seed}:toy:v1:${now}`)) < toyJoinProbability(pet);
}

/** 貓在外面時，回家玩的機率。 */
export function toyAwayProbability({ basePersonality: { curiosity, laziness }, needs: { mood } }: Pick<PetState, 'basePersonality' | 'needs'>): number {
  return clamp(0.35 + 0.006 * (curiosity - laziness) + moodAdjustment(mood), 0.1, 0.95);
}

/** 貓在外面時，這一次會不會回家玩；同一 `seed` 與時間結果恆定。 */
export function rollToyAway(pet: Pick<PetState, 'basePersonality' | 'needs' | 'genetics'>, now: number): boolean {
  return nextRandom(createSeededRandom(`${pet.genetics.seed}:toy-away:v1:${now}`)) < toyAwayProbability(pet);
}

/** 貓在睡覺時，醒來玩的機率；本地 `23:00～07:00` 減半，生病時為 0。 */
export function toySleepProbability(
  pet: Pick<PetState, 'basePersonality' | 'recoveryState' | 'health'>,
  now: number,
  timezoneOffsetMinutes: number,
): number {
  if (isSick(pet)) return 0;
  const { curiosity, laziness } = pet.basePersonality;
  const p = clamp(0.15 + 0.005 * (curiosity - laziness), 0.03, 0.4);
  return isSleepPeriod(now, timezoneOffsetMinutes) ? p * 0.5 : p;
}

/** 貓在睡覺時，這一次會不會醒來玩；同一 `seed` 與時間結果恆定。 */
export function rollToySleep(
  pet: Pick<PetState, 'basePersonality' | 'genetics' | 'recoveryState' | 'health'>,
  now: number,
  timezoneOffsetMinutes: number,
): boolean {
  return nextRandom(createSeededRandom(`${pet.genetics.seed}:toy-sleep:v1:${now}`)) < toySleepProbability(pet, now, timezoneOffsetMinutes);
}

/** 睡覺被打擾的執行期紀錄；不寫入存檔，重開 App 即重算。 */
export interface SleepDisturbState {
  /** 窗口內的打擾時間。 */
  readonly timestamps: readonly number[];
  /** 生氣後，同一段睡眠到此時間前（不含）不會醒來玩；`null` 為沒有生氣過。 */
  readonly refusesUntil: number | null;
}

export const NO_SLEEP_DISTURB: SleepDisturbState = Object.freeze({ timestamps: Object.freeze([]), refusesUntil: null });

/** 生氣後「同一段睡眠」的結束時間：夜間為下一個本地 `07:00`，其他時段為 2 小時後。 */
export function sameSleepEndsAt(now: number, timezoneOffsetMinutes: number): number {
  return isSleepPeriod(now, timezoneOffsetMinutes)
    ? lastLocalHour(now, timezoneOffsetMinutes, NIGHT_END_HOUR) + MS_PER_DAY
    : now + SLEEP_DISTURB_CONSTANTS.DAYTIME_SAME_SLEEP_MS;
}

/** 記 1 次打擾；`angry` 為這次剛好滿 4 次（計數歸零）。 */
export function recordSleepDisturb(
  state: SleepDisturbState,
  now: number,
  timezoneOffsetMinutes: number,
): { readonly state: SleepDisturbState; readonly angry: boolean } {
  const timestamps = [...state.timestamps.filter((t) => t >= now - SLEEP_DISTURB_CONSTANTS.WINDOW_MS && t <= now), now];
  if (timestamps.length < SLEEP_DISTURB_CONSTANTS.TRIGGER_COUNT) return { state: { ...state, timestamps }, angry: false };
  return { state: { timestamps: [], refusesUntil: sameSleepEndsAt(now, timezoneOffsetMinutes) }, angry: true };
}

/** 被打擾到生氣後的心情。 */
export function moodAfterSleepDisturb(mood: number): number {
  const { MOOD_DELTA, MOOD_FLOOR } = SLEEP_DISTURB_CONSTANTS;
  return mood <= MOOD_FLOOR ? mood : Math.max(MOOD_FLOOR, mood + MOOD_DELTA);
}
