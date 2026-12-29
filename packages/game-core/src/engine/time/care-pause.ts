/**
 * 無懲罰照護暫停 `CarePause` 開關（Master PRD v2.1.31 §4.2、§8.C.1 步驟 5.6；SPEC-02 設計 §4 第 2 點；PO 決策 S2-02 §2 #4）。
 *
 * - 先檢核非法輸入（`TimeEngineError`）與時鐘回撥（回撥發 `ClockRollbackDetectedEvent`、不改狀態）。
 * - 未回撥且同狀態重複呼叫：原樣回傳 `{ pet, events: [] }`（冪等）。
 * - `false → true`：先 `advancePetStateTo(pet, timestamp)` 完成此前離線結算，再設 `isCarePaused = true` 並附 `CarePauseToggledEvent`。
 * - `true → false`：不補算暫停期間，設 `isCarePaused = false`、`lastSimulatedAt = timestamp`，呼叫 `evaluateRecoveryState`
 *   後再附 `CarePauseToggledEvent`。
 * - 貓碗（PRD v2.1.35 §8.C.4 第 6 點）：解除時先將兩碗 `placedAt` 順延暫停時長，評估狀態機後才判定自動吃喝，
 *   不補做放入當下的吃喝；吃喝事件接在 `CarePauseToggledEvent` 之後。
 * - 貓砂盆（PRD v2.1.41 §8.C.5）：解除時 `pending[].dueAt` 與 `dirtySince` 同步順延暫停時長。
 */
import type {
  BowlState,
  CarePauseToggledEvent,
  ClockRollbackDetectedEvent,
  FoodCatalogItem,
  GameEvent,
  PetState,
} from '@shinuan/contracts';
import { postponeLitterBox } from '../litter/litter-rules';
import { settleBowlsAt } from './bowl-settlement';
import { TimeEngineError } from './errors';
import { assertFiniteTimestamp, assertSupportedTimestamp, assertTimezoneOffsetMinutes } from './local-time';
import { assertPetState } from './pet-guard';
import { evaluateRecoveryState } from './recovery-state';
import { advancePetStateTo } from './time-engine';

export interface ToggleCarePauseResult {
  readonly pet: PetState;
  readonly events: readonly GameEvent[];
}

function postponeBowl(bowl: BowlState, pausedMs: number): BowlState {
  return Object.freeze({ ...bowl, placedAt: bowl.placedAt + pausedMs });
}

export function toggleCarePause(
  pet: PetState,
  enabled: boolean,
  timestamp: number,
  timezoneOffsetMinutes: number,
  foodCatalog?: readonly FoodCatalogItem[],
): ToggleCarePauseResult {
  assertPetState(pet);
  if (typeof enabled !== 'boolean') {
    throw new TimeEngineError('INVALID_OPTIONS', 'enabled must be a boolean.');
  }
  assertFiniteTimestamp(timestamp, 'timestamp');
  assertTimezoneOffsetMinutes(timezoneOffsetMinutes);
  assertSupportedTimestamp(timestamp, timezoneOffsetMinutes, 'timestamp');
  assertSupportedTimestamp(pet.lastSimulatedAt, timezoneOffsetMinutes, 'pet.lastSimulatedAt');

  if (timestamp < pet.lastSimulatedAt) {
    const rollback: ClockRollbackDetectedEvent = Object.freeze({
      type: 'ClockRollbackDetected',
      timestamp,
      lastKnownTimestamp: pet.lastSimulatedAt,
      observedTimestamp: timestamp,
    });
    return Object.freeze({ pet, events: Object.freeze([rollback]) });
  }
  if (pet.isCarePaused === enabled) {
    return Object.freeze({ pet, events: Object.freeze([]) });
  }

  const toggled: CarePauseToggledEvent = Object.freeze({ type: 'CarePauseToggled', timestamp, enabled });
  if (enabled) {
    const advanced = advancePetStateTo(
      pet,
      timestamp,
      timezoneOffsetMinutes,
      foodCatalog === undefined ? undefined : { foodCatalog },
    );
    const paused: PetState = Object.freeze({ ...advanced.pet, isCarePaused: true });
    return Object.freeze({ pet: paused, events: Object.freeze([...advanced.events, toggled]) });
  }

  const pausedMs = timestamp - pet.lastSimulatedAt;
  const resumed: PetState = Object.freeze({
    ...pet,
    ...(pet.foodBowl ? { foodBowl: postponeBowl(pet.foodBowl, pausedMs) } : {}),
    ...(pet.waterBowl ? { waterBowl: postponeBowl(pet.waterBowl, pausedMs) } : {}),
    ...(pet.litterBox ? { litterBox: postponeLitterBox(pet.litterBox, pausedMs) } : {}),
    isCarePaused: false,
    lastSimulatedAt: timestamp,
  });
  const evaluated = evaluateRecoveryState(resumed, timestamp);
  const settled = settleBowlsAt(evaluated.pet, timestamp, foodCatalog);
  return Object.freeze({
    pet: settled.pet,
    events: Object.freeze([...evaluated.events, toggled, ...settled.events]),
  });
}
