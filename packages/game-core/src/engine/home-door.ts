/**
 * 家門、自己出門、用掉時段與回家停留時間的純函式（PRD v2.1.39 §8.B.4、SHINUAN-HOME-LIFE-01 §1、§4）。
 *
 * 只計算單一時間點的結果：不推進時間、不讀系統時間；推進與寫回狀態由 `GameEngine` 負責。
 */
import type { BowlKind, GameEvent, HomeDoor, PetState } from '@shinuan/contracts';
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
  /** 出門機率為基礎機率的倍數（v2.1.39）。 */
  MULTIPLIER: 2,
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
  /** 出門機率：兩者合計的 2 倍。 */
  readonly total: number;
}

export function outingChance(pet: Pick<PetState, 'basePersonality' | 'needs'>): OutingChance {
  const { curiosity, laziness } = pet.basePersonality;
  const { mood } = pet.needs;
  const moodAdj = mood >= CHANCE.MOOD_HIGH ? CHANCE.MOOD_BONUS : mood >= CHANCE.MOOD_LOW ? 0 : -CHANCE.MOOD_BONUS;
  const raw = CHANCE.BASE + CHANCE.PER_CURIOSITY * curiosity - CHANCE.PER_LAZINESS * laziness + moodAdj;
  const nature = Math.min(CHANCE.MAX, Math.max(CHANCE.MIN, raw));
  const whim = CHANCE.WHIM_BASE + CHANCE.WHIM_PER_CURIOSITY * curiosity;
  return Object.freeze({ nature, whim, total: CHANCE.MULTIPLIER * (1 - (1 - nature) * (1 - whim)) });
}

/** 餓了、渴了：低於 40，或已到該貓當下會自己吃喝的門檻且碗裡有可吃的東西。 */
function isInNeed(pet: PetState, kind: BowlKind, hasEdible: (kind: BowlKind) => boolean): boolean {
  const value = kind === 'food' ? pet.needs.hunger : pet.needs.hydration;
  if (value < OUTING_MIN_NEED) return true;
  return value <= feedingThresholds(effectiveFeedingLevel(pet, kind)).start + VALUE_EPSILON && hasEdible(kind);
}

/**
 * 目前狀態是否不能自己出門（§8.B.4 第 3 點；懸浮窗權限由平台提供）。
 * `hasEdible`：該碗當下是否有份數且新鮮度 `>= 30`。
 */
export function isOutingBlocked(
  pet: PetState,
  overlayPermitted: boolean,
  hasEdible: (kind: BowlKind) => boolean,
): boolean {
  return (
    homeDoorOf(pet).locked ||
    !overlayPermitted ||
    pet.isCarePaused ||
    pet.recoveryState !== 'NORMAL' ||
    pet.health <= HEALTH_MOOD_SAFE_FLOOR + VALUE_EPSILON ||
    isInNeed(pet, 'food', hasEdible) ||
    isInNeed(pet, 'water', hasEdible)
  );
}

/** 該時段要不要出門；使用獨立亂數，不消耗其他亂數序列。 */
export function rollOuting(pet: PetState, slot: number): boolean {
  const rng = createSeededRandom(`${pet.genetics.seed}:outing:v1:${slot}`);
  return nextRandom(rng) < outingChance(pet).total;
}

/** 放養中的貓是否該回家：本次結算有自己吃喝（§8.B.4 第 6 點），與家門是否上鎖無關。 */
export function shouldReturnHome(events: readonly GameEvent[]): boolean {
  return events.some((event) => event.type === 'PetSelfFed');
}

/** 回家停留的分鐘數範圍，依 `curiosity − laziness` 決定。 */
const HOME_STAY_MINUTES = Object.freeze({
  ACTIVE: Object.freeze([3, 10] as const),
  NORMAL: Object.freeze([5, 20] as const),
  LAZY: Object.freeze([10, 30] as const),
  /** 差距達此值（正或負）即為活潑或慵懶。 */
  NATURE_GAP: 20,
});

/** 這隻貓回家吃喝後在家停留的分鐘數範圍 `[最短, 最長]`（SHINUAN-HOME-LIFE-01 §4）。 */
export function homeStayMinutesRange({ basePersonality }: Pick<PetState, 'basePersonality'>): readonly [number, number] {
  const gap = basePersonality.curiosity - basePersonality.laziness;
  if (gap >= HOME_STAY_MINUTES.NATURE_GAP) return HOME_STAY_MINUTES.ACTIVE;
  return gap <= -HOME_STAY_MINUTES.NATURE_GAP ? HOME_STAY_MINUTES.LAZY : HOME_STAY_MINUTES.NORMAL;
}

/**
 * 於 `returnedAt` 回家吃喝後，在家停留的毫秒數；範圍內均勻分布，同一 `seed` 與回家時間結果恆定。
 * 使用獨立亂數，不消耗其他亂數序列。
 */
export function homeStayMs(pet: Pick<PetState, 'basePersonality' | 'genetics'>, returnedAt: number): number {
  const [min, max] = homeStayMinutesRange(pet);
  const r = nextRandom(createSeededRandom(`${pet.genetics.seed}:home-stay:v1:${returnedAt}`));
  return Math.round((min + r * (max - min)) * 60_000);
}
