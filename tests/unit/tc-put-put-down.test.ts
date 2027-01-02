/**
 * TC-PUT-01～04 拖曳放下後的行為（Master PRD v2.1.39 §8.B.1-C、§8.E.7）核心層。
 * 哪些落地帶 `afterDrag` 由平台決定，不在本檔。時區固定 UTC+8。
 */
import { describe, expect, it } from 'vitest';
import type { BehaviorAffordances, PetState } from '../../packages/contracts/src/index';
import {
  createBehaviorRuntimeState,
  createGameEngine,
  createSeededRandom,
  evaluateBehavior,
  type BehaviorEvaluation,
  type BehaviorRuntimeState,
  type BehaviorStimulus,
  type SelfFeedingInput,
} from '../../packages/game-core/src/index';
import { BUILT_IN_DEFAULT_CONFIG as config } from '../../packages/config-loader/src/defaults';
import { TZ_TAIPEI, at, constantRng, makeBehaviorPet } from '../../packages/game-core/test/behavior-helpers';
import { makeGameState } from '../../packages/game-core/test/save-helpers';

const DAY = at(1, 12);
const NIGHT = at(2, 1);
/** 固定擲出躺姿的亂數與最懶、最親人的貓：沒有禁躺時必定躺下。 */
const LIE_RNG = 0;
const lazy = makeBehaviorPet({ basePersonality: { laziness: 100, affection: 100 } });
const LIE = ['cat_loaf', 'side_sleep', 'belly_roll', 'yawn'];
const WALKABLE: BehaviorAffordances = { canWalk: true, canJump: false, onPlatform: false };

const land = (timestamp: number, dropHeightRatio = 0.1, afterDrag = true): BehaviorStimulus => ({
  type: 'TriggerLanding',
  timestamp,
  dropHeightRatio,
  ...(afterDrag ? { afterDrag } : {}),
});

interface RunOptions {
  readonly pet?: PetState;
  readonly rng?: { next(): number };
  readonly affordances?: BehaviorAffordances;
  readonly selfFeeding?: SelfFeedingInput;
}
/** 逐次評估並保留狀態。 */
function cat(options: RunOptions = {}) {
  let state: BehaviorRuntimeState = createBehaviorRuntimeState();
  const rng = options.rng ?? constantRng(LIE_RNG);
  return (now: number, stimuli: readonly BehaviorStimulus[] = [], extra: RunOptions = {}): BehaviorEvaluation => {
    const { pet = lazy, affordances = WALKABLE, selfFeeding } = { ...options, ...extra };
    const result = evaluateBehavior({
      state, pet, now, timezoneOffsetMinutes: TZ_TAIPEI, rng, stimuli, affordances,
      ...(selfFeeding === undefined ? {} : { selfFeeding }),
    });
    state = result.state;
    return result;
  };
}

describe('TC-PUT-01 白天放下', () => {
  it.each([
    [0, 4_000],
    [0.999_999, 6_000],
  ])('站 1,500 ms ➔ 走路（擲骰 %d 為 %d ms）➔ 恢復待機抽樣', (roll, walkMs) => {
    const run = cat({ rng: constantRng(roll) });
    expect(run(DAY, [land(DAY)])).toMatchObject({
      variant: 'PUT_DOWN_STAND', category: 'IDLE_AND_PATROL', startedAt: DAY, endsAt: DAY + 1_500, changed: true,
      decision: { animationId: 'idle', locomotion: 'none', durationMs: 1_500, interruptible: true },
    });
    expect(run(DAY + 1_499).changed).toBe(false);
    expect(run(DAY + 1_500)).toMatchObject({
      variant: 'PUT_DOWN_WALK', endsAt: DAY + 1_500 + walkMs, decision: { animationId: 'walk', locomotion: 'walk', durationMs: walkMs },
    });
    expect(run(DAY + 1_499 + walkMs).variant).toBe('PUT_DOWN_WALK');
    expect(run(DAY + 1_500 + walkMs).variant).not.toMatch(/^PUT_DOWN/);
  });

  it('不能走時維持站立同樣長度', () => {
    const run = cat({ affordances: { ...WALKABLE, canWalk: false } });
    run(DAY, [land(DAY)]);
    expect(run(DAY + 1_500)).toMatchObject({ variant: 'PUT_DOWN_WALK', endsAt: DAY + 5_500, decision: { animationId: 'idle', locomotion: 'none' } });
  });

  it('著地起 20,000 ms 內不躺；期滿後照常可躺', () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const run = cat({ rng: createSeededRandom(`put-${seed}`) });
      run(DAY, [land(DAY)]);
      for (let t = 100; t < 20_000; t += 100) {
        const result = run(DAY + t);
        if (result.startedAt < DAY + 20_000) expect(LIE).not.toContain(result.decision.animationId);
      }
    }
    // 對照組：同樣亂數、沒有禁躺即躺下
    expect(cat()(DAY).decision.animationId).toBe('cat_loaf');
    const run = cat();
    run(DAY, [land(DAY)]);
    expect(run(DAY + 19_999).decision.animationId).not.toBe('cat_loaf');
    expect(run(DAY + 40_000).decision.animationId).toBe('cat_loaf');
  });

  it('趴著時被放下也會站起來；期間再次放下重新起算', () => {
    const run = cat();
    expect(run(DAY - 1_000).decision.animationId).toBe('cat_loaf');
    run(DAY, [land(DAY)]);
    expect(run(DAY + 3_000).variant).toBe('PUT_DOWN_WALK');
    const again = run(DAY + 4_000, [land(DAY + 4_000)]);
    expect(again).toMatchObject({ variant: 'PUT_DOWN_STAND', startedAt: DAY + 4_000, changed: true });
    expect(again.state.noLieUntil).toBe(DAY + 24_000);
  });
});

describe('TC-PUT-02 高處放下', () => {
  it('先生氣 4,000 ms 再站、走，20,000 ms 自生氣結束起算', () => {
    const run = cat();
    expect(run(DAY, [land(DAY, 0.5)])).toMatchObject({ variant: 'LANDING', endsAt: DAY + 4_000, negativeTriggered: 'LANDING' });
    expect(run(DAY + 3_999).variant).toBe('LANDING');
    const stand = run(DAY + 4_000);
    expect(stand).toMatchObject({ variant: 'PUT_DOWN_STAND', startedAt: DAY + 4_000 });
    expect(stand.state.noLieUntil).toBe(DAY + 24_000);
    expect(stand.state).not.toHaveProperty('putDownPending');
    expect(run(DAY + 5_500).variant).toBe('PUT_DOWN_WALK');
  });

  it('生氣中再從低處放下：生氣播完才站，自生氣結束起算', () => {
    const run = cat();
    run(DAY, [land(DAY, 0.5)]);
    const low = run(DAY + 1_000, [land(DAY + 1_000)]);
    expect(low.variant).toBe('LANDING');
    expect(low.state.noLieUntil).toBe(DAY + 24_000);
    expect(run(DAY + 4_000).variant).toBe('PUT_DOWN_STAND');
  });

  it('夜間：生氣 ➔ 站 ➔ 走 4,000 ms ➔ 睡，不播 waking', () => {
    const run = cat();
    expect(run(NIGHT).variant).toBe('SLEEP');
    run(NIGHT + 1_000, [land(NIGHT + 1_000, 0.5)]);
    expect([5_000, 6_500, 10_499, 10_500].map((t) => run(NIGHT + t).variant)).toEqual(['PUT_DOWN_STAND', 'PUT_DOWN_WALK', 'PUT_DOWN_WALK', 'SLEEP']);
  });

  it('很久之後才評估：不補播', () => {
    const run = cat();
    run(DAY, [land(DAY, 0.5)]);
    const late = run(DAY + 3_600_000);
    expect(late.variant).toBe('IDLE_CAT_LOAF');
    expect(late.state).not.toHaveProperty('noLieUntil');
  });
});

describe('TC-PUT-03 夜間放下', () => {
  it('站 1,500 ms、走 4,000 ms 後回到 sleep，不播 waking，不抽亂數', () => {
    const rng = constantRng(0.9);
    const run = cat({ rng });
    expect(run(NIGHT).variant).toBe('SLEEP');
    const seen = [run(NIGHT + 1_000, [land(NIGHT + 1_000)])];
    for (let t = 1_100; t <= 8_000; t += 100) seen.push(run(NIGHT + t));
    const starts = seen.filter((r) => r.changed).map((r) => [r.variant, r.startedAt - NIGHT]);
    expect(starts).toEqual([['PUT_DOWN_STAND', 1_000], ['PUT_DOWN_WALK', 2_500], ['SLEEP', 6_500]]);
    expect(rng.calls).toBe(0);
  });

  it('走路途中的互動直接播放（貓是醒的）；走完入睡後的互動才播 waking', () => {
    const pat = (timestamp: number): BehaviorStimulus => ({ type: 'PetCat', timestamp });
    const awake = cat();
    awake(NIGHT);
    awake(NIGHT + 1_000, [land(NIGHT + 1_000)]);
    expect(awake(NIGHT + 3_000, [pat(NIGHT + 3_000)]).variant).toBe('PET');
    expect(awake(NIGHT + 4_500).variant).toBe('SLEEP');
    const asleep = cat();
    asleep(NIGHT);
    asleep(NIGHT + 1_000, [land(NIGHT + 1_000)]);
    expect(asleep(NIGHT + 9_000, [pat(NIGHT + 9_000)]).variant).toBe('WAKING');
  });

  it('23:00 前已開始者，跨過 23:00 照原規則播 drowsy 後入睡', () => {
    const run = cat();
    const t = at(1, 23) - 1_000;
    run(t, [land(t)]);
    expect(run(t + 1_100).variant).toBe('DROWSY');
    expect(run(t + 2_200).variant).toBe('SLEEP');
  });

  it('睡著後跨過 07:00 仍自然醒；走路中跨過 07:00 則走完', () => {
    const seven = at(2, 7);
    const slept = cat();
    slept(seven - 10_000, [land(seven - 10_000)]);
    slept(seven - 1_000);
    expect(slept(seven + 100).variant).toBe('WAKING');
    const walking = cat();
    walking(seven - 2_000, [land(seven - 2_000)]);
    walking(seven - 400);
    expect(walking(seven + 100)).toMatchObject({ variant: 'PUT_DOWN_WALK', endsAt: seven + 3_500 });
  });

  it('數值與積分和沒有拖曳的貓相同', () => {
    const make = () => {
      const base = makeGameState();
      return createGameEngine({
        clock: { now: () => NIGHT, getTimezoneOffsetMinutes: () => TZ_TAIPEI },
        rng: createSeededRandom('put'),
        config,
        initialState: { ...base, pet: { ...base.pet, lastSimulatedAt: NIGHT } },
      });
    };
    const [put, still] = [make(), make()];
    put.dispatch({ type: 'TriggerLanding', timestamp: NIGHT + 1_000, dropHeightRatio: 0.1, afterDrag: true });
    expect(put.getBehaviorState().activeVariant).toBe('PUT_DOWN_STAND');
    still.advanceTo(NIGHT + 1_000);
    for (const engine of [put, still]) engine.advanceTo(NIGHT + 10_000);
    expect(put.getState()).toEqual(still.getState());
    expect(() => put.dispatch({ type: 'TriggerLanding', timestamp: NIGHT + 11_000, dropHeightRatio: 0.1, afterDrag: 1 } as never)).toThrow();
  });
});

describe('TC-PUT-04 不受影響', () => {
  it('沒帶旗標（或為 false）：不站不走、執行期狀態沒有新欄位、亂數次數不變', () => {
    const rngs = [constantRng(LIE_RNG), constantRng(LIE_RNG), constantRng(LIE_RNG)];
    const [tick, plain, off] = rngs.map((rng) => cat({ rng })(DAY, rng === rngs[0] ? [] : rng === rngs[1] ? [land(DAY, 0.1, false)] : [{ ...land(DAY), afterDrag: false } as BehaviorStimulus]));
    expect(plain).toEqual(tick);
    expect(off).toEqual(tick);
    expect(rngs.map((rng) => rng.calls)).toEqual([rngs[0]!.calls, rngs[0]!.calls, rngs[0]!.calls]);
    expect(plain!.state).not.toHaveProperty('noLieUntil');
    // 換一隻這個時段沒抽中撒嬌的貓
    const run = cat({ pet: { ...lazy, genetics: { ...lazy.genetics, seed: 'no-beg-0' } } });
    run(DAY, [land(DAY, 0.5, false)]);
    expect(run(DAY + 4_000).variant).toBe('IDLE_CAT_LOAF');
  });

  it('Priority 100：立即搶佔並取消等待；解除後不補播', () => {
    const critical = makeBehaviorPet({ health: 20 });
    const run = cat();
    run(DAY, [land(DAY, 0.5)]);
    expect(run(DAY + 1_000, [], { pet: critical }).variant).toBe('CRITICAL');
    expect(run(DAY + 2_000).variant).not.toMatch(/^PUT_DOWN/);
  });

  it('Priority 90 與玩家互動可中斷站立、走路，之後不補播', () => {
    const run = cat();
    run(DAY, [land(DAY)]);
    expect(run(DAY + 500, [{ type: 'PetCat', timestamp: DAY + 500 }]).variant).toBe('PET');
    const after = run(DAY + 2_000);
    expect(after.variant).not.toMatch(/^PUT_DOWN/);
    expect(LIE).not.toContain(after.decision.animationId);
    const angry = cat();
    angry(DAY, [land(DAY)]);
    expect(angry(DAY + 500, [land(DAY + 500, 0.5, false)]).variant).toBe('LANDING');
    expect(angry(DAY + 4_500).variant).not.toMatch(/^PUT_DOWN/);
  });

  it('需求提醒先播，播完才站', () => {
    const run = cat({ pet: makeBehaviorPet({ needs: { hunger: 30 } }) });
    expect(run(DAY, [land(DAY)]).variant).toBe('REMINDER');
    expect(run(DAY + 5_000).variant).toBe('PUT_DOWN_STAND');
  });

  it('自己吃喝先播，播完才站', () => {
    const run = cat();
    expect(run(DAY, [land(DAY)], { selfFeeding: { foodItemIds: [], drank: true } }).variant).toBe('SELF_FEED');
    expect(run(DAY + 2_000).variant).toBe('PUT_DOWN_STAND');
  });
});
