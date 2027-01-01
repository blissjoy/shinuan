/**
 * TC-AUTO-01～11 自主行為（Master PRD v2.1.44 §8.B.5、§8.E.10）規則部分；時區固定 UTC+8。
 * 畫面呈現、存檔次數、通知由平台端測試。
 */
import { describe, expect, it } from 'vitest';
import type { BehaviorAffordances, BehaviorDestination, GameCommand, PetState } from '../../packages/contracts/src/index';
import {
  AUTONOMOUS_CONSTANTS as A,
  BEHAVIOR_CONSTANTS,
  begProbability,
  begSlot,
  bowlWatchProbability,
  checkHomeToyReturn,
  createBehaviorRuntimeState,
  createGameEngine,
  createSeededRandom,
  desktopSideOf,
  evaluateBehavior,
  favoriteSpotOf,
  homeToyProbability,
  homeToySlot,
  idleDecision,
  idleOptionWeights,
  ignoreProbability,
  isMoodHeartVisible,
  moodHeartSlot,
  napProbability,
  projectPetViewModel,
  rollBeg,
  rollHomeToy,
  rollIgnore,
  rollMoodHeart,
  tapApproachProbability,
  type AutonomousMemory,
  type BehaviorRuntimeState,
  type BehaviorStimulus,
  type BehaviorVariant,
  type EvaluateBehaviorInput,
} from '../../packages/game-core/src/index';
import { BUILT_IN_DEFAULT_CONFIG as config } from '../../packages/config-loader/src/defaults';
import { TZ_TAIPEI, at, makeBehaviorPet } from '../../packages/game-core/test/behavior-helpers';
import { makeGameState } from '../../packages/game-core/test/save-helpers';

const NOON = at(1, 12);
const BASE = makeBehaviorPet({ basePersonality: { laziness: 50, affection: 50, curiosity: 50, tsundere: 0 } });
const catWith = (over: Partial<PetState>): PetState => ({ ...BASE, ...over });
const personality = (over: Partial<PetState['basePersonality']>): PetState => catWith({ basePersonality: { ...BASE.basePersonality, ...over } });
const HUNGRY = catWith({ needs: { ...BASE.needs, hunger: 30 } });
const SICK = catWith({ health: 40 });

const home = (...destinations: BehaviorDestination[]): BehaviorAffordances => ({ canWalk: true, canJump: false, onPlatform: false, destinations });
const NOWHERE = home();
const EVERYWHERE = home('toy', 'front', 'aside', 'favorite', 'bowl', 'tap');

/** 依序給出亂數，用完後固定回傳 `rest`。 */
const script = (values: readonly number[], rest = 0.999_999) => {
  const left = [...values];
  return { next: () => left.shift() ?? rest };
};

interface Scene {
  readonly variant?: BehaviorVariant;
  readonly startedAt?: number;
  readonly endsAt?: number;
  readonly destination?: BehaviorDestination;
  readonly memory?: AutonomousMemory;
}
/** 直接擺好「正在做某個待機動作」的狀態；預設此刻剛做完，撒嬌時段已用掉。 */
function doing({ variant = 'IDLE_WALK', startedAt = NOON - 5_000, endsAt = NOON, destination, memory = {} }: Scene): BehaviorRuntimeState {
  return {
    ...createBehaviorRuntimeState(),
    lastEvaluatedAt: Math.min(NOON, endsAt) - 1,
    activeDecision: { ...idleDecision('walk', endsAt - startedAt), ...(destination === undefined ? {} : { destination }) },
    activeCategory: 'IDLE_AND_PATROL',
    activePriority: 10,
    activeVariant: variant,
    activeStartedAt: startedAt,
    activeEndsAt: endsAt,
    autonomous: { begSlot: begSlot(NOON), ...memory },
  };
}
const act = (state: BehaviorRuntimeState, rolls: readonly number[] = [], over: Partial<EvaluateBehaviorInput> = {}) =>
  evaluateBehavior({ state, pet: BASE, now: NOON, timezoneOffsetMinutes: TZ_TAIPEI, rng: script(rolls), affordances: NOWHERE, ...over });

const NAPPING = doing({ variant: 'IDLE_NAP', startedAt: NOON - 60_000, endsAt: NOON + 120_000, memory: { lastIdle: 'rest' } });
const petCat = (timestamp = NOON): BehaviorStimulus => ({ type: 'PetCat', timestamp });
const poke: BehaviorStimulus = { type: 'PokePet', timestamp: NOON };
const reached = (ok: boolean): BehaviorStimulus => ({ type: 'DestinationReached', timestamp: NOON, reached: ok });
const tap: BehaviorStimulus = { type: 'TapFloor', timestamp: NOON };
/** 抽樣值 1（最後一段）落在走路。 */
const LAST = 0.999_999;

describe('TC-AUTO-01 待機關聯', () => {
  it('臥息 20～60 秒；做完不再接臥息', () => {
    const rest = act(doing({}), [0, 0, 0]);
    expect(rest.decision.durationMs).toBe(20_000);
    expect(act(doing({}), [0, 0, LAST]).decision.durationMs).toBe(60_000);
    const after = act(doing({ variant: 'IDLE_CAT_LOAF' }), [LAST, LAST, 0], { pet: personality({ laziness: 100 }) });
    expect(after.variant).toBe('IDLE_WALK');
  });

  it('其他動作不連續同一個', () => {
    for (let i = 0; i < 50; i += 1) {
      const roll = 0.5 + i / 100;
      expect(act(doing({ variant: 'IDLE_WALK' }), [roll]).variant).not.toBe('IDLE_WALK');
      expect(act(doing({ variant: 'IDLE_BELLY_ROLL', memory: { lastIdle: 'belly_roll' } }), [roll]).variant).not.toBe('IDLE_BELLY_ROLL');
      expect(act(doing({ variant: 'IDLE_GROOM', memory: { lastIdle: 'groom' } }), [roll]).variant).not.toBe('IDLE_GROOM');
      expect(act(doing({ variant: 'IDLE_PLAY_POSE', memory: { lastIdle: 'run_chase' } }), [roll]).variant).not.toBe('IDLE_RUN_CHASE');
    }
  });

  it('追逐結束後 120 秒內不再追逐', () => {
    const chased = act(doing({ variant: 'IDLE_RUN_CHASE' }));
    expect(chased.variant).toBe('IDLE_PLAY_POSE');
    expect(chased.state.autonomous?.chaseReadyAt).toBe(NOON + 120_000);
    const variants = (chaseReadyAt: number) =>
      Array.from({ length: 100 }, (_, i) => act(doing({ memory: { chaseReadyAt } }), [i / 100]).variant);
    expect(variants(NOON + 1)).not.toContain('IDLE_RUN_CHASE');
    expect(variants(NOON)).toContain('IDLE_RUN_CHASE');
  });

  it('吃完飼料：50% 洗臉，再 80% 臥息；只喝水不適用', () => {
    const fed = (eatingFood: boolean) => doing({ variant: 'SELF_FEED', memory: eatingFood ? { eatingFood } : {} });
    const wash = act(fed(true), [0.49, 0]);
    expect([wash.variant, wash.decision.groomPose, wash.decision.durationMs]).toEqual(['IDLE_WASH', 'face', 10_000]);
    expect(act(fed(true), [0.5, 0.79, 0, 0]).variant).toBe('IDLE_CAT_LOAF');
    expect(act(fed(true), [0.5, 0.8]).variant).not.toBe('IDLE_CAT_LOAF');
    expect(act(doing({ variant: 'IDLE_WASH' }), [0.79, 0, 0]).variant).toBe('IDLE_CAT_LOAF');
    expect(act(fed(false), [0.49, 0]).variant).not.toBe('IDLE_WASH');
  });
});

describe('TC-AUTO-02 打盹', () => {
  const loafDone = (memory: AutonomousMemory = {}) => doing({ variant: 'IDLE_CAT_LOAF', memory });

  it('機率與時長', () => {
    expect(napProbability(personality({ laziness: 0 }))).toBeCloseTo(0.15);
    expect(napProbability(personality({ laziness: 100 }))).toBeCloseTo(0.35);
    const nap = act(loafDone(), [0.249, 0]);
    expect([nap.variant, nap.decision.animationId, nap.decision.durationMs]).toEqual(['IDLE_NAP', 'nap', 120_000]);
    expect(act(loafDone(), [0, LAST]).decision.durationMs).toBe(300_000);
    expect(act(loafDone(), [0.25]).variant).not.toBe('IDLE_NAP');
  });

  it('不成立：醒後 20 分鐘內、進前景 30 秒內、餓或不舒服；沒有前景時不受限', () => {
    expect(act(loafDone({ napReadyAt: NOON + 1 }), [0]).variant).not.toBe('IDLE_NAP');
    expect(act(loafDone(), [0], { foregroundSince: NOON - 29_999 }).variant).not.toBe('IDLE_NAP');
    expect(act(loafDone(), [0], { foregroundSince: NOON - 30_000 }).variant).toBe('IDLE_NAP');
    expect(act(loafDone(), [0], { foregroundSince: null }).variant).toBe('IDLE_NAP');
    expect(act(loafDone(), [0], { pet: HUNGRY }).variant).not.toBe('IDLE_NAP');
    expect(act(loafDone(), [0], { pet: SICK }).variant).not.toBe('IDLE_NAP');
  });

  it('玩家互動直接反應，不經 waking，並起算 20 分鐘', () => {
    const petted = act(NAPPING, [], { stimuli: [petCat()] });
    expect(petted.variant).toBe('PET');
    expect(petted.state.autonomous?.napReadyAt).toBe(NOON + 1_200_000);
    const dropped = act(NAPPING, [], { stimuli: [{ type: 'TriggerLanding', timestamp: NOON, dropHeightRatio: 0.1, afterDrag: true }] });
    expect(dropped.variant).toBe('PUT_DOWN_STAND');
    const wakes: Partial<EvaluateBehaviorInput>[] = [{ stimuli: [poke] }, { nudged: true }, { toyAccepted: true }, { pet: SICK }];
    for (const over of wakes) {
      const woken = act(NAPPING, [], over);
      expect(woken.changed).toBe(true);
      expect(['IDLE_NAP', 'WAKING', 'IDLE_NAP_STRETCH']).not.toContain(woken.variant);
    }
    expect(act(NAPPING, [], { selfFeeding: { foodItemIds: ['dry_basic'], drank: false } }).variant).toBe('SELF_FEED');
    expect(act(NAPPING).variant).toBe('IDLE_NAP');
  });

  it('不算睡眠：isSleeping 為 false、不顯示心情愛心', () => {
    const { decision } = act(doing({ variant: 'IDLE_CAT_LOAF' }), [0, 0]);
    expect(projectPetViewModel(BASE, decision, NOON).display.isSleeping).toBe(false);
    const slot = Array.from({ length: 100 }, (_, i) => moodHeartSlot(NOON) + i).find((s) => rollMoodHeart(BASE.genetics.seed, s))!;
    const heart = { pet: BASE, category: 'IDLE_AND_PATROL' as const, now: slot * BEHAVIOR_CONSTANTS.MOOD_HEART_SLOT_MS, timezoneOffsetMinutes: TZ_TAIPEI };
    expect(isMoodHeartVisible({ ...heart, decision: { iconIds: [] } })).toBe(true);
    expect(isMoodHeartVisible({ ...heart, decision })).toBe(false);
  });

  it('跨過 23:00 直接接 sleep，不經 drowsy；離線跨到早上照常自然醒', () => {
    const bed = at(1, 23);
    const state = { ...doing({ variant: 'IDLE_NAP', startedAt: bed - 60_000, endsAt: bed + 60_000 }), lastEvaluatedAt: bed - 1 };
    const soon = act(state, [], { now: bed + 1 });
    expect([soon.variant, soon.startedAt]).toEqual(['SLEEP', bed]);
    expect(act(state, [], { now: bed + 3_600_000 }).variant).toBe('SLEEP');
    expect(act(state, [], { now: at(2, 7) + 100 }).variant).toBe('WAKING');
  });
});

describe('TC-AUTO-03 自己玩球', () => {
  it('權重依好奇；到不了毛線球旁時為 0；在窗台等處不能漫步但下得去時照算', () => {
    expect(idleOptionWeights(personality({ curiosity: 0 }), EVERYWHERE).self_play).toBeCloseTo(0.5);
    expect(idleOptionWeights(personality({ curiosity: 100 }), EVERYWHERE).self_play).toBeCloseTo(1.5);
    expect(idleOptionWeights(BASE, NOWHERE).self_play).toBe(0);
    expect(idleOptionWeights(BASE, { ...EVERYWHERE, destinations: ['front'] }).self_play).toBe(0);
    expect(idleOptionWeights(BASE, { ...EVERYWHERE, canWalk: false }).self_play).toBe(idleOptionWeights(BASE, EVERYWHERE).self_play);
  });

  it('先走到球旁：20% 只看 3 秒後走開，80% 玩 8～15 秒；到不了則放棄', () => {
    const going = doing({ variant: 'IDLE_GO_TOY', endsAt: NOON + 10_000, destination: 'toy' });
    const watch = act(going, [0.199], { stimuli: [reached(true)] });
    expect([watch.variant, watch.endsAt]).toEqual(['IDLE_TOY_WATCH', NOON + 3_000]);
    expect(evaluateBehavior({ state: watch.state, pet: BASE, now: NOON + 3_000, timezoneOffsetMinutes: TZ_TAIPEI, rng: script([]), affordances: NOWHERE }).variant).toBe('IDLE_WALK');
    expect(watch.state.autonomous?.selfPlayEndedAt).toBeUndefined();
    const play = act(going, [0.2, 0], { stimuli: [reached(true)] });
    expect([play.variant, play.decision.animationId, play.decision.durationMs]).toEqual(['IDLE_SELF_PLAY', 'play', 8_000]);
    expect(play.decision.iconIds).toEqual([]);
    expect(act(going, [0.2, LAST], { stimuli: [reached(true)] }).decision.durationMs).toBe(15_000);
    expect(['IDLE_SELF_PLAY', 'IDLE_TOY_WATCH', 'IDLE_GO_TOY']).not.toContain(act(going, [], { stimuli: [reached(false)], affordances: EVERYWHERE }).variant);
  });

  it('10 分鐘內玩滿 2 次後停 30 分鐘', () => {
    const played = (memory: AutonomousMemory) => act(doing({ variant: 'IDLE_SELF_PLAY', memory })).state.autonomous;
    expect(played({})).toMatchObject({ selfPlayEndedAt: [NOON] });
    expect(played({ selfPlayEndedAt: [NOON - 600_000] })?.selfPlayReadyAt).toBeUndefined();
    expect(played({ selfPlayEndedAt: [NOON - 599_999] })?.selfPlayReadyAt).toBe(NOON + 1_800_000);
    // 結束後隔一段時間才推進：仍以兩次結束的間隔判斷
    const late = doing({ variant: 'IDLE_SELF_PLAY', endsAt: NOON - 5_000, memory: { selfPlayEndedAt: [NOON - 602_000] } });
    expect(act(late).state.autonomous?.selfPlayReadyAt).toBe(NOON - 5_000 + 1_800_000);
    const variants = (selfPlayReadyAt: number) =>
      Array.from({ length: 100 }, (_, i) => act(doing({ memory: { selfPlayReadyAt } }), [i / 100], { affordances: home('toy') }).variant);
    expect(variants(NOON + 1)).not.toContain('IDLE_GO_TOY');
    expect(variants(NOON)).toContain('IDLE_GO_TOY');
  });
});

describe('TC-AUTO-04 主動撒嬌', () => {
  /** 自 `NOON` 起第一個抽中撒嬌的時段開頭。 */
  const begTime = (pet: PetState = BASE): number => {
    let slot = begSlot(NOON) + 1;
    while (!rollBeg(pet.genetics.seed, slot, begProbability(pet))) slot += 1;
    return slot * A.BEG_SLOT_MS;
  };
  const idleAt = (now: number, over: Partial<EvaluateBehaviorInput> = {}, memory: AutonomousMemory = {}) =>
    act({ ...doing({ startedAt: now - 5_000, endsAt: now }), autonomous: memory }, [], { now, ...over });

  it('機率', () => {
    expect(begProbability(personality({ affection: 0 }))).toBeCloseTo(0.25);
    expect(begProbability(personality({ affection: 100 }))).toBeCloseTo(0.6);
  });

  it('走到前面坐下 10 秒；到不了或沒有該處則就地坐下', () => {
    const now = begTime();
    const go = idleAt(now, { affordances: EVERYWHERE });
    expect([go.variant, go.decision.destination, go.decision.locomotion]).toEqual(['IDLE_GO_BEG', 'front', 'walk']);
    for (const ok of [true, false]) {
      const sat = act(go.state, [], { now: now + 1, stimuli: [{ type: 'DestinationReached', timestamp: now + 1, reached: ok }] });
      expect([sat.variant, sat.decision.durationMs, sat.state.autonomous?.begged]).toEqual(['IDLE_BEG', 10_000, true]);
    }
    expect(act(go.state, [], { now: go.endsAt! }).variant).toBe('IDLE_BEG');
    const spot = idleAt(now);
    expect([spot.variant, spot.decision.destination]).toEqual(['IDLE_BEG', undefined]);
  });

  it('同一時段只判定一次；心情低於 45、餓、不舒服、夜間不判定', () => {
    const now = begTime();
    expect(idleAt(now, {}, { begSlot: begSlot(now) }).variant).not.toBe('IDLE_BEG');
    for (const pet of [catWith({ needs: { ...BASE.needs, mood: 44.9 } }), HUNGRY, SICK]) {
      const result = idleAt(now, { pet });
      expect(result.variant).not.toBe('IDLE_BEG');
      expect(result.state.autonomous?.begSlot).toBeUndefined();
    }
    expect(idleAt(at(2, 1)).decision.animationId).not.toBe('sit');
  });

  it.each([[0, 120_000], [50, 210_000], [100, 300_000]])('傲嬌 %i：生完氣 %i 毫秒內不判定、不用掉時段，滿了才判定（D-CB-10）', (tsundere, delay) => {
    const pet = personality({ tsundere });
    const ready = begTime(pet) + 60_000;
    const calmAt = ready - delay;
    const hiss = act(doing({ startedAt: calmAt - 9_000, endsAt: calmAt - 3_999 }), [], {
      pet,
      now: calmAt - 4_000,
      stimuli: [{ type: 'TriggerLanding', timestamp: calmAt - 4_000, dropHeightRatio: 0.9 }],
    });
    expect([hiss.variant, hiss.endsAt, hiss.state.autonomous?.begReadyAt]).toEqual(['LANDING', calmAt, ready]);
    const memory = hiss.state.autonomous!;
    const early = idleAt(ready - 1, { pet }, memory);
    expect(early.variant).not.toBe('IDLE_BEG');
    expect(early.state.autonomous?.begSlot).toBeUndefined();
    const calm = idleAt(ready, { pet }, memory);
    expect(calm.variant).toBe('IDLE_BEG');
    expect(calm.state.autonomous?.begReadyAt).toBeUndefined();
  });
});

describe('TC-AUTO-05 不想理你', () => {
  const shy = personality({ tsundere: 100 });
  const NEGATIVE_FREE: AutonomousMemory = { begged: true };
  /** 自 `NOON` 起第一個抽中不理你的時間點。 */
  const ignoreTime = (): number => {
    let now = NOON;
    while (!rollIgnore(shy.genetics.seed, now, ignoreProbability(shy))) now += 1;
    return now;
  };
  const now = ignoreTime();
  const petAt = (memory: AutonomousMemory, over: Partial<EvaluateBehaviorInput> = {}, scene: Scene = {}) =>
    act({ ...doing({ startedAt: now - 1_000, endsAt: now + 5_000, ...scene }), lastEvaluatedAt: now - 1, autonomous: memory }, [0], { now, pet: shy, stimuli: [petCat(now)], ...over });

  it('機率與表現：無圖示、2 秒後走開', () => {
    expect(ignoreProbability(personality({ tsundere: 0 }))).toBeCloseTo(0.03);
    expect(ignoreProbability(shy)).toBeCloseTo(0.12);
    const ignored = petAt(NEGATIVE_FREE);
    expect([ignored.variant, ignored.priority, ignored.decision.durationMs, ignored.decision.iconIds]).toEqual(['PET_IGNORED', 40, 2_000, []]);
    expect(ignored.state.autonomous).toMatchObject({ lastIgnoredAt: now });
    expect(ignored.state.autonomous?.begged).toBeUndefined();
    expect(act(ignored.state, [], { now: now + 2_000, pet: shy }).variant).toBe('IDLE_WALK');
  });

  it('不判定的情況一律照常被摸', () => {
    expect(petAt({}).variant).toBe('PET');
    expect(petAt({ begged: true, lastIgnoredAt: now - 599_999 }).variant).toBe('PET');
    expect(petAt({ begged: true, lastIgnoredAt: now - 600_000 }).variant).toBe('PET_IGNORED');
    expect(petAt(NEGATIVE_FREE, {}, { variant: 'IDLE_BEG' }).variant).toBe('PET');
    expect(petAt(NEGATIVE_FREE, {}, { variant: 'IDLE_GO_BEG', destination: 'front' }).variant).toBe('PET');
    expect(petAt(NEGATIVE_FREE, { pet: { ...shy, needs: { ...shy.needs, hydration: 39 } } }).variant).toBe('PET');
    expect(petAt(NEGATIVE_FREE, { stimuli: [{ type: 'PetCat', timestamp: now, gesture: 'double_tap' }] }).variant).toBe('PET_DOUBLE_TAP');
  });

  it('進前景後第一次摸一定不會不理你，第二次起才判定', () => {
    const since = now - 60_000;
    const first = petAt(NEGATIVE_FREE, { foregroundSince: since });
    expect(first.variant).toBe('PET');
    expect(first.state.autonomous?.pettedForeground).toBe(since);
    expect(petAt({ ...NEGATIVE_FREE, pettedForeground: since }, { foregroundSince: since }).variant).toBe('PET_IGNORED');
    expect(petAt({ ...NEGATIVE_FREE, pettedForeground: since }, { foregroundSince: since + 1 }).variant).toBe('PET');
  });
});

describe('TC-AUTO-06 最愛的位置', () => {
  it('依最高性格；同分依固定順序；曬太陽的貓白天一律窗邊', () => {
    const only = (key: keyof PetState['basePersonality']) => catWith({ basePersonality: { curiosity: 0, tsundere: 0, laziness: 0, affection: 0, [key]: 90 } });
    expect((['curiosity', 'tsundere', 'laziness', 'affection'] as const).map((k) => favoriteSpotOf(only(k), NOON, TZ_TAIPEI))).toEqual(['windowsill', 'shelf', 'bowl', 'door']);
    const sunny = { ...only('tsundere'), quirks: ['sun_bather' as const] };
    expect(favoriteSpotOf(sunny, NOON, TZ_TAIPEI)).toBe('windowsill');
    expect(favoriteSpotOf(sunny, at(2, 1), TZ_TAIPEI)).toBe('shelf');
  });

  it('臥息前 50% 先走過去；到不到都躺下', () => {
    const go = act(doing({}), [0, 0.499], { affordances: EVERYWHERE });
    expect([go.variant, go.decision.destination]).toEqual(['IDLE_GO_FAVORITE', 'favorite']);
    expect(act(doing({}), [0, 0.5, 0, 0], { affordances: EVERYWHERE }).variant).toBe('IDLE_CAT_LOAF');
    for (const ok of [true, false]) {
      expect(act({ ...go.state, lastEvaluatedAt: NOON }, [0, 0], { stimuli: [reached(ok)] }).variant).toBe('IDLE_CAT_LOAF');
    }
  });

  it('桌面偏好側固定，兩側約各半', () => {
    const sides = Array.from({ length: 1_000 }, (_, i) => desktopSideOf({ genetics: { ...BASE.genetics, seed: `cat-${i}` } }));
    const left = sides.filter((s) => s === 'left').length;
    expect(left).toBeGreaterThan(440);
    expect(left).toBeLessThan(560);
    expect(desktopSideOf(BASE)).toBe(desktopSideOf(BASE));
  });
});

describe('TC-AUTO-07 自己回家玩球', () => {
  const OUTSIDE = catWith({ homeDoor: { locked: false, lastCheckedSlot: null } });
  const ask = (over: Partial<Parameters<typeof checkHomeToyReturn>[0]> = {}) =>
    checkHomeToyReturn({ pet: OUTSIDE, now: NOON, timezoneOffsetMinutes: TZ_TAIPEI, lastSlot: null, playedToday: 0, isForeground: false, isTouching: false, behavior: { activePriority: 10, activeVariant: 'IDLE_WALK' }, ...over }).result;

  it('機率、時段與結果', () => {
    expect(homeToyProbability(personality({ curiosity: 0 }))).toBeCloseTo(0.05);
    expect(homeToyProbability(personality({ curiosity: 100 }))).toBeCloseTo(0.15);
    const slot = homeToySlot(NOON);
    const hit = Array.from({ length: 500 }, (_, i) => slot + i).find((s) => rollHomeToy(BASE, s) && Math.floor(((s + 16) % 48) / 2) >= 7 && (s + 16) % 48 < 46)!;
    expect(ask({ now: hit * A.HOME_TOY_SLOT_MS })).toBe('go');
    expect(ask({ now: hit * A.HOME_TOY_SLOT_MS, lastSlot: hit })).toBe('slot_used');
  });

  it('條件不符時不判定', () => {
    for (const over of [
      { playedToday: 2 },
      { isForeground: true },
      { isTouching: true },
      { behavior: { activePriority: 90, activeVariant: null } },
      { behavior: { activePriority: 40, activeVariant: null } },
      { behavior: { activePriority: 10, activeVariant: 'IDLE_NAP' } },
      { behavior: { activePriority: 10, activeVariant: 'PUT_DOWN_STAND' } },
      { behavior: { activePriority: 10, activeVariant: 'PUT_DOWN_WALK' } },
      { now: at(2, 1) },
      { pet: HUNGRY },
      { pet: SICK },
      { pet: catWith({ isCarePaused: true }) },
      { pet: catWith({ homeDoor: { locked: true, lastCheckedSlot: null } }) },
    ]) {
      expect(ask(over as Parameters<typeof ask>[0])).toBe('blocked');
    }
  });

  it('回家原因為 self_toy', () => {
    const engine = createGameEngine({
      clock: { now: () => NOON, getTimezoneOffsetMinutes: () => TZ_TAIPEI },
      rng: createSeededRandom('toy'),
      config,
      initialState: { ...makeGameState(), pet: { ...makeGameState().pet, lastSimulatedAt: NOON } },
    });
    expect(engine.recordHomeReturn(NOON, 'self_toy').events).toEqual([{ type: 'PetReturnedHome', timestamp: NOON, reason: 'self_toy' }]);
  });
});

describe('TC-AUTO-08 三種小怪癖', () => {
  const having = (quirk: PetState['quirks'][number]) => catWith({ quirks: [quirk], discoveredQuirks: [] });

  it('追游標：一般 20%、持有者 50% 走到點的地方並揭露', () => {
    const hunter = having('cursor_hunter');
    expect([tapApproachProbability(BASE), tapApproachProbability(hunter)]).toEqual([0.2, 0.5]);
    const idle = doing({ endsAt: NOON + 5_000 });
    const over = { stimuli: [tap], affordances: EVERYWHERE };
    const plain = act(idle, [0.199], over);
    expect([plain.variant, plain.decision.destination, plain.pet]).toEqual(['IDLE_GO_TAP', 'tap', BASE]);
    expect(act(idle, [0.2], over).variant).toBe('IDLE_WALK');
    expect(act(idle, [0.499], { ...over, pet: hunter }).pet.discoveredQuirks).toEqual(['cursor_hunter']);
    expect(act(idle, [0], { stimuli: [tap] }).variant).toBe('IDLE_WALK');
    expect(act(NAPPING, [0], over).variant).toBe('IDLE_NAP');
  });

  it('小老饕：倒了沒吃 20%／必定去看碗 5 秒，5 分鐘內撒嬌 ×1.25', () => {
    const lover = having('treat_lover');
    expect([bowlWatchProbability(BASE), bowlWatchProbability(lover)]).toEqual([0.2, 1]);
    const idle = doing({ endsAt: NOON + 5_000 });
    const over = { foodPoured: 'uneaten', affordances: EVERYWHERE } as const;
    expect(act(idle, [0.2], over).variant).toBe('IDLE_WALK');
    expect(act(idle, [0.199], over).variant).toBe('IDLE_GO_BOWL');
    const going = act(idle, [LAST], { ...over, pet: lover });
    expect(going.state.autonomous?.foodPouredAt).toBe(NOON);
    const there = act(going.state, [], { pet: lover, stimuli: [reached(true)] });
    expect([there.variant, there.decision.durationMs, there.pet.discoveredQuirks]).toEqual(['IDLE_BOWL_WATCH', 5_000, ['treat_lover']]);
    expect(act(going.state, [], { pet: lover, stimuli: [reached(false)] }).variant).not.toBe('IDLE_BOWL_WATCH');
    expect(begProbability(lover, true)).toBeCloseTo(0.425 * 1.25);
    expect([begProbability(lover), begProbability(BASE, true)]).toEqual([begProbability(BASE), begProbability(BASE)]);
  });

  it('害羞：撒嬌 −0.15，停在旁邊，坐下時揭露', () => {
    const timid = having('shy_observer');
    expect(begProbability(timid)).toBeCloseTo(0.275);
    let slot = begSlot(NOON) + 1;
    while (!rollBeg(timid.genetics.seed, slot, begProbability(timid))) slot += 1;
    const now = slot * A.BEG_SLOT_MS;
    const go = act(doing({ startedAt: now - 5_000, endsAt: now }), [], { now, pet: timid, affordances: EVERYWHERE });
    expect(go.decision.destination).toBe('aside');
    const sat = act(go.state, [], { now, pet: timid, stimuli: [{ type: 'DestinationReached', timestamp: now, reached: true }] });
    expect(sat.pet.discoveredQuirks).toEqual(['shy_observer']);
  });
});

describe('TC-AUTO-09 伸懶腰', () => {
  it('打盹自然結束必定；臥息自然結束沒打盹 30%', () => {
    const woke = act(doing({ variant: 'IDLE_NAP' }));
    expect([woke.variant, woke.decision.animationId, woke.decision.durationMs]).toEqual(['IDLE_NAP_STRETCH', 'stretch', 1_500]);
    expect(act(doing({ variant: 'IDLE_CAT_LOAF' }), [LAST, 0.299]).variant).toBe('IDLE_STRETCH');
    expect(act(doing({ variant: 'IDLE_CAT_LOAF' }), [LAST, 0.3]).variant).not.toBe('IDLE_STRETCH');
  });

  it('07:00 自然醒：waking 播完必定接 1.5 秒，逾時不補播', () => {
    const dawn = at(2, 7);
    const asleep = act(createBehaviorRuntimeState(), [], { now: at(2, 1) }).state;
    const waking = act(asleep, [], { now: dawn });
    expect(waking.variant).toBe('WAKING');
    expect(act(waking.state, [], { now: waking.endsAt! }).variant).toBe('IDLE_STRETCH');
    expect(act(asleep, [], { now: waking.endsAt! + 1_499 })).toMatchObject({ variant: 'IDLE_STRETCH', startedAt: waking.endsAt });
    expect(act(asleep, [], { now: waking.endsAt! + 1_500 }).variant).not.toBe('IDLE_STRETCH');
  });
});

describe('TC-AUTO-10 理毛', () => {
  it('打盹醒來伸完懶腰後 50%；姿勢 50／35／15；10～20 秒', () => {
    const next = (...rolls: number[]) => act(doing({ variant: 'IDLE_NAP_STRETCH', memory: { lastIdle: 'rest' } }), rolls);
    expect([0, 0.499, 0.5, 0.849, 0.85].map((roll) => next(0.499, roll, 0).decision.groomPose)).toEqual(['face', 'face', 'chest', 'chest', 'leg']);
    expect([next(0, 0, 0).decision.durationMs, next(0, 0, LAST).decision.durationMs]).toEqual([10_000, 20_000]);
    expect(next(0.5).variant).not.toBe('IDLE_GROOM');
    const { decision } = next(0, 0.6);
    expect(projectPetViewModel(BASE, decision, NOON).behavior.groomPose).toBe('chest');
  });

  it('結束後 180 秒內、餓或不舒服時不理毛（含吃完洗臉）', () => {
    expect(act(doing({ variant: 'IDLE_GROOM' })).state.autonomous?.groomReadyAt).toBe(NOON + 180_000);
    const all = (memory: AutonomousMemory, pet = BASE) => Array.from({ length: 100 }, (_, i) => act(doing({ memory }), [i / 100], { pet }).variant);
    expect(all({})).toContain('IDLE_GROOM');
    expect(all({ groomReadyAt: NOON + 1 })).not.toContain('IDLE_GROOM');
    expect(all({}, SICK)).not.toContain('IDLE_GROOM');
    expect(act(doing({ variant: 'SELF_FEED', memory: { eatingFood: true, groomReadyAt: NOON + 1 } }), [0, 0, 0]).variant).toBe('IDLE_CAT_LOAF');
  });
});

describe('TC-AUTO-11 其他互動', () => {
  it('等玩球期間不躺、不自己做事；答應時放下手邊的事', () => {
    for (const variant of ['IDLE_CAT_LOAF', 'IDLE_GO_TOY', 'IDLE_BEG', 'IDLE_GROOM'] as const) {
      const called = act(doing({ variant, endsAt: NOON + 9_000 }), [0], { toyAccepted: true, affordances: EVERYWHERE });
      expect(['IDLE_WALK', 'IDLE_RUN_CHASE']).toContain(called.variant);
    }
  });

  it('被放下後 20 秒內不走去最愛位置躺', () => {
    const state = { ...doing({ variant: 'PUT_DOWN_WALK' }), noLieUntil: NOON + 1 };
    expect(act(state, [0, 0, 0], { affordances: EVERYWHERE }).variant).toBe('IDLE_WALK');
  });

  it('宿主一直沒通知：20 秒後視同到不了', () => {
    const go = act(doing({}), [0, 0], { affordances: EVERYWHERE });
    expect(go.endsAt).toBe(NOON + A.DESTINATION_WAIT_MS);
    expect(act(go.state, [0, 0], { now: go.endsAt! }).variant).toBe('IDLE_CAT_LOAF');
  });

  it('cat_loaf 哈欠可跨多次門檻，離線結算不延長趴姿', () => {
    const loaf = { ...doing({ variant: 'IDLE_CAT_LOAF', startedAt: NOON, endsAt: NOON + 60_000 }), lastEvaluatedAt: NOON };
    const yawn = act(loaf, [LAST, LAST, 0], { now: NOON + 24_100 });
    expect([yawn.variant, yawn.startedAt, yawn.endsAt]).toEqual(['IDLE_YAWN', NOON + 24_000, NOON + 25_500]);
    const back = act(yawn.state, [], { now: NOON + 27_000 });
    expect([back.variant, back.endsAt]).toEqual(['IDLE_CAT_LOAF', NOON + 60_000]);
  });
});

describe('自主行為的執行期記憶', () => {
  it.each([
    ['不是物件', [], 'INVALID_STATE'],
    ['selfPlayEndedAt 不是陣列', { selfPlayEndedAt: NOON }, 'INVALID_STATE'],
    ['selfPlayEndedAt 含非數字', { selfPlayEndedAt: [NOON - 1, 'x'] }, 'INVALID_TIMESTAMP'],
    ['napReadyAt 不是數字', { napReadyAt: 'x' }, 'INVALID_TIMESTAMP'],
    ['begSlot 不是有限數', { begSlot: Number.NaN }, 'INVALID_TIMESTAMP'],
    ['begged 不是布林', { begged: 1 }, 'INVALID_STATE'],
    ['eatingFood 不是布林', { eatingFood: 'yes' }, 'INVALID_STATE'],
    ['lastIdle 不在清單', { lastIdle: 'fly' }, 'INVALID_STATE'],
  ])('%s ➔ 拒絕', (_name, autonomous, code) => {
    const state = { ...doing({}), autonomous } as unknown as BehaviorRuntimeState;
    expect(() => act(state)).toThrow(expect.objectContaining({ name: 'BehaviorEngineError', code }));
  });

  it('各欄位都合法時照常評估', () => {
    const memory: AutonomousMemory = { lastIdle: 'rest', selfPlayEndedAt: [NOON - 60_000], begged: true, eatingFood: false };
    expect(() => act(doing({ memory }))).not.toThrow();
  });
});

describe('GameEngine 指令', () => {
  const engineOf = (pet: PetState = BASE) => {
    const engine = createGameEngine({
      clock: { now: () => NOON, getTimezoneOffsetMinutes: () => TZ_TAIPEI },
      rng: script([0.6]),
      config,
      initialState: { ...makeGameState(), pet: { ...pet, lastSimulatedAt: NOON } },
    });
    engine.setAffordances(EVERYWHERE);
    return engine;
  };

  it('倒飼料沒吃：小老饕必定去看碗；倒水不會', () => {
    const lover = catWith({ quirks: ['treat_lover'], needs: { hunger: 95, hydration: 95, mood: 60 } });
    const fill = (itemId: string, bowl: 'food' | 'water') => {
      const engine = engineOf(lover);
      engine.dispatch({ type: 'FillBowl', timestamp: NOON + 1, bowl, itemId } as GameCommand);
      return engine.getLastDecision().destination;
    };
    expect(fill('free_basic_kibble', 'food')).toBe('bowl');
    expect(fill('free_fresh_water', 'water')).not.toBe('bowl');
  });

  it('DestinationReached、TapFloor 不改數值、積分與照顧紀錄；欄位不符即拒絕', () => {
    const engine = engineOf();
    const before = engine.advanceTo(NOON + 1).state;
    const after = engine.dispatchBatch([
      { type: 'TapFloor', timestamp: NOON + 1 },
      { type: 'DestinationReached', timestamp: NOON + 1, reached: true },
    ]).state;
    expect(after).toEqual(before);
    expect(() => engine.dispatch({ type: 'DestinationReached', timestamp: NOON + 2 } as unknown as GameCommand)).toThrow(/reached/);
  });
});
