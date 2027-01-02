/**
 * 唯讀 `PetViewModel` 投影（Master PRD v2.1.31 §5.2；SPEC-04 設計 §2.4）。
 *
 * - 以白名單逐欄複製：`behavior` 嚴格只含 `animationId`／`tailState`／`iconIds`／`soundId`／`durationMs`，
 *   **絕不**包含 Game Core 內部仲裁欄位 `interruptible` 與 `cooldownMs`。
 * - `display.isSleeping = (behavior.animationId === "sleep")`、`display.isHealthCritical = (pet.health < 40)`、
 *   `display.recoveryState = pet.recoveryState`、`display.isCarePaused = pet.isCarePaused`。
 * - 傳入 `catalogItems` 時另帶 `bowls` 與 `revealedFeedingTraits`；未傳則不輸出。
 * - 回傳深度凍結之新物件；不修改輸入。
 */
import {
  ANIMATION_IDS,
  ICON_IDS,
  SOUND_IDS,
  TAIL_STATES,
  type BehaviorDecision,
  type FoodCatalogItem,
  type PetState,
  type PetViewModel,
  type TraitId,
} from '@shinuan/contracts';
import { bodyOf } from '../body/body-rules';
import { projectFeedingView } from '../bowl/bowl-view';
import { homeDoorOf } from '../home-door';
import { projectLitterBoxView } from '../litter/litter-rules';
import { assertPetState, isPlainObject } from '../time/pet-guard';
import { initialKnownTrait, revealedTraits } from '../traits/trait-rules';
import { BehaviorEngineError } from './errors';

/** `display.isHealthCritical` 門檻（PRD §5.2：`pet.health < 40`）。 */
export const VIEW_MODEL_HEALTH_CRITICAL_BELOW = 40;

function fail(code: ConstructorParameters<typeof BehaviorEngineError>[0], message: string): never {
  throw new BehaviorEngineError(code, message);
}

function assertDecision(value: unknown): asserts value is BehaviorDecision {
  if (!isPlainObject(value)) fail('INVALID_DECISION', 'decision must be an object.');
  if (!(ANIMATION_IDS as readonly unknown[]).includes(value['animationId'])) fail('INVALID_DECISION', 'decision.animationId is invalid.');
  if (!(TAIL_STATES as readonly unknown[]).includes(value['tailState'])) fail('INVALID_DECISION', 'decision.tailState is invalid.');
  const icons = value['iconIds'];
  if (!Array.isArray(icons) || !icons.every((icon) => (ICON_IDS as readonly unknown[]).includes(icon))) {
    fail('INVALID_DECISION', 'decision.iconIds must be an array of IconId.');
  }
  const sound = value['soundId'];
  if (sound !== null && !(SOUND_IDS as readonly unknown[]).includes(sound)) fail('INVALID_DECISION', 'decision.soundId is invalid.');
  const duration = value['durationMs'];
  if (typeof duration !== 'number' || !Number.isFinite(duration) || duration < 0) {
    fail('INVALID_DECISION', 'decision.durationMs must be a finite non-negative number.');
  }
}

/**
 * 由寵物狀態與行為決策投影唯讀 `PetViewModel`（PRD §5.2）。
 * `knownTrait` 為剛領養就知道的個性；未傳時以目前個性最高者代替。
 */
export function projectPetViewModel(
  pet: PetState,
  decision: BehaviorDecision,
  updatedAt: number,
  catalogItems?: readonly FoodCatalogItem[],
  knownTrait?: TraitId,
): PetViewModel {
  try {
    assertPetState(pet);
  } catch (error) {
    fail('INVALID_PET', `pet is invalid: ${error instanceof Error ? error.message : String(error)}`);
  }
  assertDecision(decision);
  if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt)) fail('INVALID_TIMESTAMP', 'updatedAt must be a finite number (Unix ms).');
  const genetics: unknown = pet.genetics;
  if (!isPlainObject(genetics) || !isPlainObject(genetics['appearance'])) fail('INVALID_PET', 'pet.genetics.appearance must be an object.');

  const appearance = pet.genetics.appearance;
  return Object.freeze({
    petId: pet.id,
    name: pet.name,
    microchipId: pet.microchipId,
    appearance: Object.freeze({ ...appearance, colorParams: Object.freeze({ ...appearance.colorParams }) }),
    needs: Object.freeze({
      hunger: pet.needs.hunger,
      hydration: pet.needs.hydration,
      mood: pet.needs.mood,
      health: pet.health,
    }),
    // 白名單：嚴格剔除 interruptible 與 cooldownMs
    behavior: Object.freeze({
      animationId: decision.animationId,
      tailState: decision.tailState,
      iconIds: Object.freeze([...decision.iconIds]),
      soundId: decision.soundId,
      durationMs: decision.durationMs,
      ...(decision.groomPose === undefined ? {} : { groomPose: decision.groomPose }),
    }),
    display: Object.freeze({
      isSleeping: decision.animationId === 'sleep',
      isHealthCritical: pet.health < VIEW_MODEL_HEALTH_CRITICAL_BELOW,
      recoveryState: pet.recoveryState,
      isCarePaused: pet.isCarePaused,
    }),
    ...(catalogItems !== undefined ? projectFeedingView(pet, catalogItems, updatedAt) : {}),
    homeDoorLocked: homeDoorOf(pet).locked,
    litterBox: projectLitterBoxView(pet, updatedAt),
    bodyLevel: bodyOf(pet).level,
    revealedTraits: revealedTraits(pet.traitDays, knownTrait ?? initialKnownTrait(pet.basePersonality)),
    updatedAt,
  });
}
