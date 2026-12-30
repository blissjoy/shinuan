/**
 * SHINUAN-S4-01 唯讀 PetViewModel 投影單元測試（Master PRD v2.1.31 §5.2；SPEC-04 設計 §2.4）。
 */
import { describe, expect, it } from 'vitest';
import {
  BehaviorEngineError,
  FEED_DECISION,
  NEGATIVE_REACTION_DECISION,
  SLEEP_MODE_DECISION,
  projectPetViewModel,
} from '../src/index';
import { at, makeBehaviorPet } from './behavior-helpers';

const T = at(1, 12);

describe('projectPetViewModel', () => {
  it('完整欄位白名單；behavior 嚴格不含 interruptible 與 cooldownMs', () => {
    const pet = makeBehaviorPet({ needs: { hunger: 50, hydration: 60, mood: 70 }, health: 80 });
    const vm = projectPetViewModel(pet, NEGATIVE_REACTION_DECISION, T);
    expect(Object.keys(vm).sort()).toEqual(['appearance', 'behavior', 'bodyLevel', 'display', 'homeDoorLocked', 'litterBox', 'microchipId', 'name', 'needs', 'petId', 'revealedTraits', 'updatedAt']);
    expect(Object.keys(vm.behavior).sort()).toEqual(['animationId', 'durationMs', 'iconIds', 'soundId', 'tailState']);
    expect(vm.behavior).not.toHaveProperty('interruptible');
    expect(vm.behavior).not.toHaveProperty('cooldownMs');
    expect(JSON.stringify(vm)).not.toMatch(/interruptible|cooldownMs/);
    expect(vm.needs).toEqual({ hunger: 50, hydration: 60, mood: 70, health: 80 });
    expect(vm.appearance).toEqual(pet.genetics.appearance);
    expect(vm).toMatchObject({ petId: pet.id, name: pet.name, microchipId: null, updatedAt: T });
  });

  it('display：isSleeping 僅 animationId === sleep；isHealthCritical = health < 40；recoveryState／isCarePaused 原樣', () => {
    expect(projectPetViewModel(makeBehaviorPet(), SLEEP_MODE_DECISION, T).display.isSleeping).toBe(true);
    expect(projectPetViewModel(makeBehaviorPet(), FEED_DECISION, T).display.isSleeping).toBe(false);
    expect(projectPetViewModel(makeBehaviorPet({ health: 39.999 }), FEED_DECISION, T).display.isHealthCritical).toBe(true);
    expect(projectPetViewModel(makeBehaviorPet({ health: 40 }), FEED_DECISION, T).display.isHealthCritical).toBe(false);
    const paused = { ...makeBehaviorPet({ health: 20 }), recoveryState: 'CRITICAL' as const, isCarePaused: true };
    expect(projectPetViewModel(paused, FEED_DECISION, T).display).toEqual({
      isSleeping: false,
      isHealthCritical: true,
      recoveryState: 'CRITICAL',
      isCarePaused: true,
    });
  });

  it('深度凍結且不共用輸入陣列', () => {
    const vm = projectPetViewModel(makeBehaviorPet(), NEGATIVE_REACTION_DECISION, T);
    expect(Object.isFrozen(vm)).toBe(true);
    expect(Object.isFrozen(vm.behavior)).toBe(true);
    expect(Object.isFrozen(vm.behavior.iconIds)).toBe(true);
    expect(Object.isFrozen(vm.needs)).toBe(true);
    expect(Object.isFrozen(vm.display)).toBe(true);
    expect(vm.behavior.iconIds).not.toBe(NEGATIVE_REACTION_DECISION.iconIds);
  });

  it('Fail-Closed：非法決策、寵物與時間戳', () => {
    const pet = makeBehaviorPet();
    expect(() => projectPetViewModel(pet, { ...FEED_DECISION, animationId: 'dance' as never }, T)).toThrow(BehaviorEngineError);
    expect(() => projectPetViewModel(pet, { ...FEED_DECISION, iconIds: ['nope' as never] }, T)).toThrow(BehaviorEngineError);
    expect(() => projectPetViewModel(pet, FEED_DECISION, Number.NaN)).toThrow(BehaviorEngineError);
    expect(() => projectPetViewModel({ ...pet, health: 200 }, FEED_DECISION, T)).toThrow(BehaviorEngineError);
  });
});
