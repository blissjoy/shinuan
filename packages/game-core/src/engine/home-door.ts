/**
 * 家門、自己出門與用掉時段的純函式（PRD v2.1.37 §8.B.4）。
 *
 * 只計算單一時間點的結果：不推進時間、不讀系統時間；推進與寫回狀態由 `GameEngine` 負責。
 */
import type { GameEvent, HomeDoor, PetNeeds, PetState } from '@shinuan/contracts';
import { effectiveFeedingLevel, feedingThresholds } from './bowl/bowl-rules';
import { createSeededRandom, nextRandom } from './prng';
import { TIME_ENGINE_CONSTANTS } from './time/constants';

const { HEALTH_MOOD_SAFE_FLOOR, VALUE_EPSILON } = TIME_ENGINE_CONSTANTS;

/** 一個出門判定時段的長度。 */
export const HOME_DOOR_SLOT_MS = 1_800_000;
/** 飽食或水分低於此值即算餓了、渴了，不自己出門。 */
export const OUTING_MIN_NEED = 40;

const CHANCE = Object.freeze({
  BASE: 0.08,
  PER_CURIOSITY: 0.0025,
  PER_LAZINESS: 0.0015,
  MOOD_BONUS: 0.05,
  MOOD_HIGH: 70,
  MOOD_LOW: 40,
  MIN: 0.05,
  MAX: 0.95,
  WHIM_BASE: 0.03,
  WHIM_PER_CURIOSITY: 0.0005,
});

const DEFAULT_HOME_DOOR: HomeDoor = Object.freeze({ locked: true, lastCheckedSlot: null });

/** 家門狀態；舊存檔缺少時為上鎖、尚未判定過。 */
export function homeDoorOf(pet: Pick<PetState, 'homeDoor'>): HomeDoor {
  return pet.homeDoor ?? DEFAULT_HOME_DOOR;
}

export function homeDoorSlot(unixMs: number): number {
  return Math.floor(unixMs / HOME_DOOR_SLOT_MS);
}

/** 用掉到 `slot` 為止的時段；只往大更新。 */
export function withSlotUsed(door: HomeDoor, slot: number): HomeDoor {
  if (door.lastCheckedSlot !== null && door.lastCheckedSlot >= slot) return door;
  return Object.freeze({ ...door, lastCheckedSlot: slot });
}

export interface OutingChance {
  /** 個性傾向。 */
  readonly nature: number;
  /** 突發奇想。 */
  readonly whim: number;
  /** 兩者合計。 */
  readonly total: number;
}

export function outingChance(pet: Pick<PetState, 'basePersonality' | 'needs'>): OutingChance {
  const { curiosity, laziness } = pet.basePersonality;
  const { mood } = pet.needs;
  const moodAdj = mood >= CHANCE.MOOD_HIGH ? CHANCE.MOOD_BONUS : mood >= CHANCE.MOOD_LOW ? 0 : -CHANCE.MOOD_BONUS;
  const raw = CHANCE.BASE + CHANCE.PER_CURIOSITY * curiosity - CHANCE.PER_LAZINESS * laziness + moodAdj;
  const nature = Math.min(CHANCE.MAX, Math.max(CHANCE.MIN, raw));
  const whim = CHANCE.WHIM_BASE + CHANCE.WHIM_PER_CURIOSITY * curiosity;
  return Object.freeze({ nature, whim, total: 1 - (1 - nature) * (1 - whim) });
}

/** 餓了、渴了：低於 40，或已到該貓當下會自己吃喝的門檻。 */
function isInNeed(pet: PetState, key: keyof Pick<PetNeeds, 'hunger' | 'hydration'>): boolean {
  const value = pet.needs[key];
  const { start } = feedingThresholds(effectiveFeedingLevel(pet, key === 'hunger' ? 'food' : 'water'));
  return value < OUTING_MIN_NEED || value <= start + VALUE_EPSILON;
}

/** 目前狀態是否不能自己出門（§8.B.4 第 3 點；懸浮窗權限由平台提供）。 */
export function isOutingBlocked(pet: PetState, overlayPermitted: boolean): boolean {
  return (
    homeDoorOf(pet).locked ||
    !overlayPermitted ||
    pet.isCarePaused ||
    pet.recoveryState !== 'NORMAL' ||
    pet.health <= HEALTH_MOOD_SAFE_FLOOR + VALUE_EPSILON ||
    isInNeed(pet, 'hunger') ||
    isInNeed(pet, 'hydration')
  );
}

/** 該時段要不要出門；使用獨立亂數，不消耗其他亂數序列。 */
export function rollOuting(pet: PetState, slot: number): boolean {
  const rng = createSeededRandom(`${pet.genetics.seed}:outing:v1:${slot}`);
  const r1 = nextRandom(rng);
  const r2 = nextRandom(rng);
  const { nature, whim } = outingChance(pet);
  return r1 < nature || r2 < whim;
}

/** 放養中的貓是否該回家：本次結算有自己吃喝（§8.B.4 第 6 點），與家門是否上鎖無關。 */
export function shouldReturnHome(events: readonly GameEvent[]): boolean {
  return events.some((event) => event.type === 'PetSelfFed');
}
