/**
 * 特徵發掘規則純函式（PRD v2.1.42 §3.3）。
 *
 * 只處理發掘紀錄與顯示；不改變個性數值、外觀、機率或任何亂數序列。所有函式皆不修改輸入。
 */
import {
  TRAIT_IDS,
  type BasePersonality,
  type GameEvent,
  type PetState,
  type QuirkId,
  type TraitDays,
  type TraitId,
  type TraitRevealedEvent,
} from '@shinuan/contracts';
import { toLocalDateString } from '../adoption-session';
import { deriveEasyGain } from '../body/body-rules';
import { FEEDING_TRAIT_REVEAL_COUNT } from '../bowl/feeding-traits';
import { TIME_ENGINE_CONSTANTS } from '../time/constants';
import { isTraitRevealed, PERSONALITY_TRAIT_IDS, TRAIT_REVEAL_DAYS } from './constants';

const MS_PER_DAY = 24 * TIME_ENGINE_CONSTANTS.MS_PER_HOUR;

/** 看到一次與特徵有關的行為。 */
export interface TraitSighting {
  readonly trait: TraitId;
  readonly timestamp: number;
}

/** 個性由高到低；同分維持 `PERSONALITY_TRAIT_IDS` 的順序。 */
function rankedPersonality(personality: BasePersonality): (typeof PERSONALITY_TRAIT_IDS)[number][] {
  return [...PERSONALITY_TRAIT_IDS].sort((a, b) => personality[b] - personality[a]);
}

/** 剛領養就知道的個性；傳入剛領養時的個性數值（品種天性）。 */
export function initialKnownTrait(personality: BasePersonality): TraitId {
  return rankedPersonality(personality)[0]!;
}

/** 可顯示的特徵：一開始就知道的個性與已揭露者，依 `TRAIT_IDS` 順序。 */
export function revealedTraits(traitDays: TraitDays | undefined, known: TraitId): readonly TraitId[] {
  return Object.freeze(TRAIT_IDS.filter((trait) => trait === known || isTraitRevealed(traitDays, trait)));
}

/** 由已發生的事件找出相關行為；摸摸、嫌棄與戳到生氣沒有專屬事件，由 GameEngine 另行補上。 */
export function sightingsOf(events: readonly GameEvent[], seed: string): readonly TraitSighting[] {
  const seen: TraitSighting[] = [];
  for (const event of events) {
    const { timestamp } = event;
    if (event.type === 'PetWentOut') seen.push({ trait: 'curiosity', timestamp });
    else if (event.type === 'ToyThrown') {
      if (event.joined) seen.push({ trait: 'curiosity', timestamp });
      else if (event.situation === 'awake') seen.push({ trait: 'laziness', timestamp });
    } else if (event.type === 'SleepDisturbed') seen.push({ trait: 'tsundere', timestamp });
    else if (event.type === 'PetSelfFed') seen.push({ trait: event.bowl === 'food' ? 'appetite' : 'thirst', timestamp });
    else if (event.type === 'BodyLevelChanged' && event.from === 0 && deriveEasyGain(seed)) seen.push({ trait: 'easy_gain', timestamp });
  }
  return seen;
}

function revealedEvent(trait: TraitId | QuirkId, timestamp: number): TraitRevealedEvent {
  return Object.freeze({ type: 'TraitRevealed' as const, timestamp, trait });
}

export interface RecordSightingsResult {
  /** 沒有新日期時為原物件。 */
  readonly pet: PetState;
  readonly events: readonly TraitRevealedEvent[];
}

/** 記下看到的日期；同日只記一次，揭露後不再增加。`known` 本來就顯示，不發揭露事件。 */
export function recordSightings(
  pet: PetState,
  sightings: readonly TraitSighting[],
  timezoneOffsetMinutes: number,
  known: TraitId,
): RecordSightingsResult {
  const before: TraitDays = pet.traitDays ?? {};
  let days = before;
  const events: TraitRevealedEvent[] = [];
  for (const { trait, timestamp } of sightings) {
    if (isTraitRevealed(days, trait)) continue;
    const date = toLocalDateString(timestamp, timezoneOffsetMinutes);
    const dates = days[trait] ?? [];
    if (dates.includes(date)) continue;
    days = { ...days, [trait]: Object.freeze([...dates, date]) };
    if (trait !== known && isTraitRevealed(days, trait)) events.push(revealedEvent(trait, timestamp));
  }
  return days === before ? { pet, events } : { pet: Object.freeze({ ...pet, traitDays: Object.freeze(days) }), events };
}

/** 新揭露的小怪癖各一筆事件。 */
export function quirkRevealedEvents(before: PetState, after: PetState, timestamp: number): readonly TraitRevealedEvent[] {
  if (before.discoveredQuirks === after.discoveredQuirks) return [];
  const known = before.discoveredQuirks ?? [];
  return (after.discoveredQuirks ?? []).filter((quirk) => !known.includes(quirk)).map((quirk) => revealedEvent(quirk, timestamp));
}

/**
 * 沒有 `traitDays` 的既有存檔補記一次：原命名畫面顯示過的個性，以及自己吃喝累計已滿次數的食性。
 * `adoptedPersonality` 為剛領養時的個性數值；已有 `traitDays` 者原樣回傳。
 */
export function backfillTraitDays(pet: PetState, adoptedPersonality: BasePersonality, timezoneOffsetMinutes: number): PetState {
  if (pet.traitDays !== undefined) return pet;
  const dates = Object.freeze(
    Array.from({ length: TRAIT_REVEAL_DAYS }, (_, i) =>
      toLocalDateString(pet.lastSimulatedAt - (TRAIT_REVEAL_DAYS - 1 - i) * MS_PER_DAY, timezoneOffsetMinutes),
    ),
  );
  // 原命名畫面最多顯示 2 項，第 2 項為 0 時不顯示
  const shown: TraitId[] = rankedPersonality(adoptedPersonality)
    .slice(0, 2)
    .filter((trait, i) => i === 0 || adoptedPersonality[trait] > 0);
  if ((pet.selfFeedingStats?.meals ?? 0) >= FEEDING_TRAIT_REVEAL_COUNT) shown.push('appetite');
  if ((pet.selfFeedingStats?.drinks ?? 0) >= FEEDING_TRAIT_REVEAL_COUNT) shown.push('thirst');
  return Object.freeze({ ...pet, traitDays: Object.freeze(Object.fromEntries(shown.map((trait) => [trait, dates]))) });
}
