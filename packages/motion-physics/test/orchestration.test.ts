import { describe, expect, expectTypeOf, it } from 'vitest';
import { ANIMATION_IDS, type AnimationId, type LocomotionKind as ContractsLocomotionKind } from '@shinuan/contracts';
import type { TouchRegion } from '../../cat-rive-bridge/src/touch';
import type { MotionEvent, MotionPhase } from '../src/index';
import {
  displayAnimationOverride,
  mapBehaviorToIntent,
  mapLandedToCommand,
  mapTouchToStimulus,
  type LandedEvent,
  type LocomotionKind,
  type TouchRegionId,
} from '../src/orchestration/index';

const ALL_PHASES: readonly MotionPhase[] = [
  'grounded',
  'walking',
  'jump_prep',
  'jump_air',
  'landing_squash',
  'falling',
  'dragging',
];

describe('mapBehaviorToIntent（BehaviorDecision → MotionIntent）', () => {
  it('型別對照成立', () => {
    // 編譯期斷言（由 pnpm typecheck 保護）：本地 TouchRegionId 與 L3 TouchRegion 相同（design.md §5）
    expectTypeOf<TouchRegionId>().toEqualTypeOf<TouchRegion>();
    // LandedEvent 確為 MotionEvent 之 Landed 成員
    expectTypeOf<LandedEvent>().toEqualTypeOf<Extract<MotionEvent, { type: 'Landed' }>>();
    // D-263-48(1)：LocomotionKind 已移至 contracts，motion-physics 轉出須與之相同
    expectTypeOf<LocomotionKind>().toEqualTypeOf<ContractsLocomotionKind>();
  });

  it.each<[LocomotionKind, string]>([
    ['none', 'hold'],
    ['walk', 'walk'],
    ['run', 'run'],
    ['jump', 'jump_to'],
  ])('locomotion=%s → %s（與 animationId 無關）', (locomotion, kind) => {
    for (const animationId of ['idle', 'walk', 'cat_loaf'] as const) {
      expect(mapBehaviorToIntent({ animationId, locomotion })).toEqual({ kind });
    }
  });

  it('jump 不帶 platformId（由 L2 自選，D-263-10）', () => {
    const intent = mapBehaviorToIntent({ animationId: 'idle', locomotion: 'jump' });
    expect(intent).toEqual({ kind: 'jump_to' });
    expect('platformId' in intent).toBe(false);
  });

  it('缺省 locomotion：walk → walk，其餘全部正式 AnimationId → hold', () => {
    for (const animationId of ANIMATION_IDS as readonly AnimationId[]) {
      const expected = animationId === 'walk' ? 'walk' : 'hold';
      expect(mapBehaviorToIntent({ animationId })).toEqual({ kind: expected });
    }
  });
});

describe('mapLandedToCommand（MotionEvent.Landed → TriggerLandingCommand，D-263-42、D-263-81）', () => {
  it('source=fall 轉指令，timestamp 取呼叫端 nowMs', () => {
    expect(
      mapLandedToCommand({ type: 'Landed', platformId: 'dock', dropHeightRatio: 0.42, source: 'fall' }, 1234),
    ).toEqual({ type: 'TriggerLanding', timestamp: 1234, dropHeightRatio: 0.42 });
  });

  it('source=fall 且 platformId=null（缺 dock 保底落點，D-263-47(1)）仍轉指令', () => {
    expect(
      mapLandedToCommand({ type: 'Landed', platformId: null, dropHeightRatio: 0.3, source: 'fall' }, 5),
    ).toEqual({ type: 'TriggerLanding', timestamp: 5, dropHeightRatio: 0.3 });
  });

  it('source=fall 負落差夾至 0（D-263-47(2)）', () => {
    const cmd = mapLandedToCommand(
      { type: 'Landed', platformId: 'w1', dropHeightRatio: -0.2, source: 'fall' },
      9,
    );
    expect(cmd).toEqual({ type: 'TriggerLanding', timestamp: 9, dropHeightRatio: 0 });
    expect(Object.is(cmd.dropHeightRatio, -0)).toBe(false);
  });

  it.each([0.5, 0.26, 0, -0.1])('source=jump（落差 %d）轉為高度比 0：只結束跳台決策，不觸發掉落反應（D-263-81）', (dropHeightRatio) => {
    const cmd = mapLandedToCommand({ type: 'Landed', platformId: 'w1', dropHeightRatio, source: 'jump' }, 7);
    expect(cmd).toEqual({ type: 'TriggerLanding', timestamp: 7, dropHeightRatio: 0 });
    expect(Object.is(cmd.dropHeightRatio, -0)).toBe(false);
  });
});

describe('mapTouchToStimulus（TouchRegion → 指令，契約 §5.3）', () => {
  it.each<[TouchRegionId, string]>([
    ['head', 'PetCat'],
    ['back', 'PokePet'],
    ['tail', 'PokePet'],
  ])('%s → %s，timestamp 取呼叫端 nowMs', (region, type) => {
    expect(mapTouchToStimulus(region, 777)).toEqual({ type, timestamp: 777 });
  });
});

describe('displayAnimationOverride（drag／drop 顯示覆寫，D-263-16）', () => {
  it('dragging → drag、falling → drop，其餘 phase → null', () => {
    const expected: Record<MotionPhase, 'drag' | 'drop' | null> = {
      grounded: null,
      walking: null,
      jump_prep: null,
      jump_air: null,
      landing_squash: null,
      falling: 'drop',
      dragging: 'drag',
    };
    for (const phase of ALL_PHASES) {
      expect(displayAnimationOverride(phase)).toBe(expected[phase]);
    }
  });

  it('覆寫值皆為正式 AnimationId', () => {
    for (const phase of ALL_PHASES) {
      const id = displayAnimationOverride(phase);
      if (id !== null) expect((ANIMATION_IDS as readonly string[]).includes(id)).toBe(true);
    }
  });
});
