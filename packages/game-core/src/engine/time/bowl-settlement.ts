/**
 * 貓碗的零時差結算（PRD v2.1.35 §8.C.4 第 3、4、6 點；§8.C.1 交點第 6 項）。
 *
 * 供時間推進、解除 Care Pause 與指令共用：只處理單一時間點，不推進時間、不修改輸入。
 */
import type {
  BowlKind,
  BowlState,
  FoodCatalogItem,
  GameEvent,
  NeedsUpdatedEvent,
  PetSelfFedEvent,
  PetState,
} from '@shinuan/contracts';
import { BOWL_FULL_EFFECT_FRESHNESS, BOWL_STALE_FRESHNESS, freshHoursOf, settleBowl } from '../bowl/bowl-rules';
import { bodyLevelEvents } from '../body/body-rules';
import { TIME_ENGINE_CONSTANTS } from './constants';
import { TimeEngineError } from './errors';
import { assertFiniteTimestamp } from './local-time';
import { assertPetState } from './pet-guard';
import { evaluateRecoveryState } from './recovery-state';

const { MS_PER_HOUR } = TIME_ENGINE_CONSTANTS;

/** 單一時間點的重複判定上限：兩碗合計至多 7 份，其餘供狀態轉換與最後一次穩定確認。 */
const MAX_SETTLEMENT_PASSES = 16;

export interface SettleBowlsResult {
  /** 毫無變化時為原物件。 */
  readonly pet: PetState;
  /** 依發生順序之 `PetSelfFed`／`RecoveryStateChanged`；有吃喝時接著 `BodyLevelChanged`（體型有變才發）與結尾 1 筆 `NeedsUpdated`。 */
  readonly events: readonly GameEvent[];
}

export function getBowl(pet: PetState, kind: BowlKind): BowlState | null {
  return (kind === 'food' ? pet.foodBowl : pet.waterBowl) ?? null;
}

export function hasBowlServings(pet: PetState): boolean {
  return getBowl(pet, 'food') !== null || getBowl(pet, 'water') !== null;
}

/** 取得碗內商品；未提供目錄、查無商品或類別不符時拋錯，不得當成空碗。 */
export function requireBowlItem(
  bowl: BowlState,
  kind: BowlKind,
  foodCatalog: readonly FoodCatalogItem[] | undefined,
): FoodCatalogItem {
  if (foodCatalog === undefined) {
    throw new TimeEngineError('INVALID_OPTIONS', `foodCatalog is required while the ${kind} bowl has servings.`);
  }
  if (!Array.isArray(foodCatalog)) {
    throw new TimeEngineError('INVALID_OPTIONS', 'foodCatalog must be an array when provided.');
  }
  const item = foodCatalog.find((candidate) => candidate.itemId === bowl.itemId);
  if (item === undefined) {
    throw new TimeEngineError('INVALID_OPTIONS', `foodCatalog has no item "${bowl.itemId}" for the ${kind} bowl.`);
  }
  if ((item.gameBalance.category === 'water') !== (kind === 'water')) {
    throw new TimeEngineError('INVALID_PET_STATE', `item "${bowl.itemId}" does not belong in the ${kind} bowl.`);
  }
  return item;
}

/** 檢核兩碗內容皆可由目錄解析；兩碗皆空時不要求目錄。 */
export function assertBowlItems(pet: PetState, foodCatalog: readonly FoodCatalogItem[] | undefined): void {
  for (const kind of ['food', 'water'] as const) {
    const bowl = getBowl(pet, kind);
    if (bowl !== null) requireBowlItem(bowl, kind, foodCatalog);
  }
}

/** 碗內新鮮度抵達 70 與 30 的時間點。 */
export function bowlFreshnessCrossings(bowl: BowlState, item: FoodCatalogItem): readonly number[] {
  const freshMs = freshHoursOf(item.gameBalance.category) * MS_PER_HOUR;
  return [BOWL_FULL_EFFECT_FRESHNESS, BOWL_STALE_FRESHNESS].map(
    (threshold) => bowl.placedAt + (freshMs * (100 - threshold)) / 100,
  );
}

/** 每吃 1 份產生 1 筆 `PetSelfFed`；`servingsBefore` 為吃之前的份數。 */
export function toPetSelfFedEvents(
  bowl: BowlKind,
  itemId: string,
  servingsBefore: number,
  eaten: number,
  timestamp: number,
): PetSelfFedEvent[] {
  return Array.from({ length: eaten }, (_, i) =>
    Object.freeze({
      type: 'PetSelfFed' as const,
      timestamp,
      bowl,
      itemId,
      remainingServings: servingsBefore - i - 1,
    }),
  );
}

/**
 * 於 `timestamp` 結算兩碗的自動吃喝：食物碗 → 水碗 → 健康狀態機，重複至穩定。
 *
 * - 呼叫端須先將 `pet` 推進至 `timestamp`。
 * - Care Pause 期間或兩碗皆空時原樣回傳（兩碗皆空不重評狀態機，由呼叫端依既有流程處理）。
 */
export function settleBowlsAt(
  pet: PetState,
  timestamp: number,
  foodCatalog: readonly FoodCatalogItem[] | undefined,
): SettleBowlsResult {
  assertFiniteTimestamp(timestamp, 'timestamp');
  assertPetState(pet);
  const events: GameEvent[] = [];
  let current = pet;
  let hasEaten = false;

  if (!pet.isCarePaused && hasBowlServings(pet)) {
    assertBowlItems(pet, foodCatalog);
    for (let pass = 1; ; pass += 1) {
      if (pass > MAX_SETTLEMENT_PASSES) {
        throw new TimeEngineError('SIMULATION_LOOP_LIMIT', `Bowl settlement did not stabilize in ${MAX_SETTLEMENT_PASSES} passes.`);
      }
      const eventsBefore = events.length;
      for (const kind of ['food', 'water'] as const) {
        const bowl = getBowl(current, kind);
        if (bowl === null) continue;
        const settled = settleBowl(current, kind, requireBowlItem(bowl, kind, foodCatalog), timestamp, 'auto');
        if (settled.servings.length === 0) continue;
        current = settled.pet;
        hasEaten = true;
        events.push(...toPetSelfFedEvents(kind, bowl.itemId, bowl.servings, settled.servings.length, timestamp));
      }
      const evaluated = evaluateRecoveryState(current, timestamp);
      current = evaluated.pet;
      events.push(...evaluated.events);
      if (events.length === eventsBefore) break;
    }
  }

  if (hasEaten) {
    current = Object.freeze({ ...current, needs: Object.freeze({ ...current.needs }) });
    const needsUpdated: NeedsUpdatedEvent = Object.freeze({
      type: 'NeedsUpdated',
      timestamp,
      needs: current.needs,
      health: current.health,
    });
    events.push(...bodyLevelEvents(pet, current, timestamp), needsUpdated);
  }
  return Object.freeze({ pet: current, events: Object.freeze(events) });
}
