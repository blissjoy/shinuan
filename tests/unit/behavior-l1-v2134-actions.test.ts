/**
 * L1 新動作（Master PRD v2.1.34 §8.B.1-A「新增動畫觸發與時長」、「待機抽樣規則」、6 個新增動作之表現欄位表）—
 * #325 PR-2b 批 4；PO 決策 D-263-61 P-1 A、P-2 A（選填 `affordances`、缺省全部不可；「決定跳」為 `idle`＋`locomotion:'jump'`）、
 * P-4 B＋D1（`PetCat.gesture: 'double_tap'`）；Manager 技術裁定 D-263-69 (3)（`locomotion` 對照）。
 *
 * 範圍：待機權重、跳台權重（無可跳目標為 0）、雙擊 → `belly_roll`（Priority 40）、`run_chase` ➔ `play_pose` 接續、
 * `affordances` 缺省與非法值、表現欄位、`locomotion` 對照、`GameEngine.setAffordances`。
 * 批 4b：`drowsy`／`waking`／`yawn` 仲裁接入（PO 決策 D-263-70 (2)(3)(4)）、跳台持續到落地（D-263-71 (2)）、
 * 小步密集評估與大步評估皆不丟例外。
 * 批 6（預審修正）：雙擊取代進行中之 `pet`（SPEC-04 Q11-A 例外 (a)）、`PetCat.gesture` 整批預檢、`waking` 排隊被 90／100 中斷不補播
 * （D-263-73）、`queuedInteractions` 逐項驗證與凍結副本、負時區 23:00／07:00。
 */
import { describe, expect, it } from 'vitest';
import type { ValidatedGameConfig } from '../../packages/contracts/src/index';
import { DEFAULT_BEHAVIOR_AFFORDANCES } from '../../packages/contracts/src/index';
import {
  BEHAVIOR_CONSTANTS,
  BehaviorEngineError,
  DROWSY_DECISION,
  WAKING_DECISION,
  YAWN_DECISION,
  adoptNewPet,
  begSlot,
  createBehaviorRuntimeState,
  createGameEngine,
  createInitialDailyLimits,
  createSeededRandom,
  GameEngineError,
  evaluateBehavior,
  idleOptionWeights,
  normalizeBehaviorAffordances,
  type BehaviorRuntimeState,
  type BehaviorStimulus,
} from '../../packages/game-core/src/index';
import { BUILT_IN_DEFAULT_CONFIG } from '../../packages/config-loader/src/defaults';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from '../../packages/config-loader/src/defaults-preset-parents';
import { at, constantRng, makeBehaviorPet, runBehavior } from '../../packages/game-core/test/behavior-helpers';
import { sequenceRng } from '../../packages/game-core/test/helpers';

const TZ = 480;
const EMPTY = createBehaviorRuntimeState();
const NOON = at(1, 12);
const JUMPABLE = Object.freeze({ canWalk: true, canJump: true, onPlatform: false });
const C = BEHAVIOR_CONSTANTS;

/** laziness 0 ➔ 臥息機率 0.3；affection／curiosity 50 ➔ 權重 run 1、belly 1、walk 1（canJump 時 jump 2）。 */
const NEUTRAL = makeBehaviorPet({ basePersonality: { laziness: 0, affection: 50, curiosity: 50 }, needs: { mood: 70 } });
const REST_P = 0.3;

/** 由條件均勻值 `unit ∈ [0, 1)` 反推臥息擲骰值（未命中時 `unit = (u - p) / (1 - p)`）。 */
function rollFor(unit: number): number {
  return REST_P + unit * (1 - REST_P);
}

function evalIdle(values: readonly number[], affordances?: unknown, pet = NEUTRAL, now = NOON) {
  return evaluateBehavior({
    state: EMPTY,
    pet,
    now,
    timezoneOffsetMinutes: TZ,
    rng: sequenceRng(values),
    ...(affordances === undefined ? {} : { affordances: affordances as never }),
  });
}

describe('待機抽樣權重（PRD v2.1.34 §8.B.1-A「待機抽樣規則」）', () => {
  it('walk 1、跳台 2（canJump）、run_chase 1×(0.5+curiosity/100)、belly_roll 1×(0.5+affection/100)', () => {
    const pet = makeBehaviorPet({ basePersonality: { affection: 80, curiosity: 20 } });
    expect(idleOptionWeights(pet, JUMPABLE)).toEqual({ jump: 2, run_chase: 0.7, belly_roll: 1.3, groom: 1, self_play: 0, walk: 1 });
    expect(C.IDLE_WALK_WEIGHT).toBe(1);
    expect(C.IDLE_JUMP_WEIGHT).toBe(2);
  });

  it('無可跳目標（canJump false／affordances 缺省）跳台權重為 0', () => {
    expect(idleOptionWeights(NEUTRAL).jump).toBe(0);
    expect(idleOptionWeights(NEUTRAL, { canWalk: true, canJump: false, onPlatform: true }).jump).toBe(0);
  });

  it('臥息規則不變：擲骰 < 0.3 命中 cat_loaf；未命中才進入權重抽樣（同一擲骰，不另抽）', () => {
    const rest = evalIdle([0.299, 0]);
    expect(rest.decision.animationId).toBe('cat_loaf');
    const rng = sequenceRng([0.3, 0]);
    const miss = evaluateBehavior({ state: EMPTY, pet: NEUTRAL, now: NOON, timezoneOffsetMinutes: TZ, rng });
    expect(miss.decision.animationId).toBe('walk');
    expect(rng.consumed).toBe(2);
  });

  it('缺省 affordances 之機率分布：walk、run_chase、belly_roll、groom 各 1/4，不出現跳台', () => {
    const counts: Record<string, number> = {};
    const n = 400;
    for (let i = 0; i < n; i += 1) {
      const id = evalIdle([rollFor((i + 0.5) / n), 0, 0]).decision.animationId;
      counts[id] = (counts[id] ?? 0) + 1;
    }
    expect(counts).toEqual({ walk: 100, run_chase: 100, belly_roll: 100, groom: 100 });
  });

  it('canJump 時之機率分布：jump 2/6、其餘各 1/6', () => {
    const counts: Record<string, number> = {};
    const n = 600;
    for (let i = 0; i < n; i += 1) {
      const r = evalIdle([rollFor((i + 0.5) / n), 0, 0], JUMPABLE);
      const key = r.decision.locomotion === 'jump' ? 'jump' : r.decision.animationId;
      counts[key] = (counts[key] ?? 0) + 1;
    }
    expect(counts).toEqual({ walk: 100, jump: 200, run_chase: 100, belly_roll: 100, groom: 100 });
  });
});

describe('跳台決策（D-263-61 P-2 A）', () => {
  it('決定跳為 animationId idle＋locomotion jump，持續到落地（endsAt null、不抽時長）', () => {
    const rng = sequenceRng([rollFor(0.2)]);
    const r = evaluateBehavior({ state: EMPTY, pet: NEUTRAL, now: NOON, timezoneOffsetMinutes: TZ, rng, affordances: JUMPABLE });
    expect(r.decision).toMatchObject({ animationId: 'idle', locomotion: 'jump' });
    expect(r.priority).toBe(10);
    expect(r.variant).toBe('IDLE_JUMP');
    expect(r.endsAt).toBeNull();
    expect(rng.consumed).toBe(1);
  });
});

describe('affordances 缺省與驗證', () => {
  it('缺省為 DEFAULT_BEHAVIOR_AFFORDANCES（全部不可、凍結）', () => {
    const d = normalizeBehaviorAffordances(undefined);
    expect(d).toEqual({ canWalk: false, canJump: false, onPlatform: false });
    expect(d).toBe(DEFAULT_BEHAVIOR_AFFORDANCES);
    expect(Object.isFrozen(normalizeBehaviorAffordances({ canWalk: true, canJump: false, onPlatform: false }))).toBe(true);
  });

  it('非物件或欄位非 boolean ➔ BehaviorEngineError（Fail-Closed）', () => {
    for (const bad of [null, 1, 'x', {}, { canWalk: true, canJump: 1, onPlatform: false }, { canWalk: true, canJump: true }]) {
      expect(() => normalizeBehaviorAffordances(bad)).toThrow(BehaviorEngineError);
      expect(() => evalIdle([0.9, 0], bad)).toThrow(BehaviorEngineError);
    }
  });
});

describe('雙擊頭部 ➔ belly_roll（Priority 40；D-263-61 P-4 B＋D1）', () => {
  function tap(gesture: unknown, values: readonly number[]) {
    const stimuli = [{ type: 'PetCat', timestamp: NOON, gesture } as unknown as BehaviorStimulus];
    return evaluateBehavior({ state: EMPTY, pet: NEUTRAL, now: NOON, timezoneOffsetMinutes: TZ, rng: sequenceRng(values), stimuli });
  }

  it('gesture double_tap ➔ belly_roll、Priority 40、interruptible false、時長 [4000, 7000] 均勻整數', () => {
    const min = tap('double_tap', [0]);
    expect(min.priority).toBe(40);
    expect(min.variant).toBe('PET_DOUBLE_TAP');
    expect(min.decision).toMatchObject({
      animationId: 'belly_roll',
      tailState: 'question_mark',
      iconIds: ['heart'],
      soundId: 'purr',
      interruptible: false,
      cooldownMs: 0,
      locomotion: 'none',
      durationMs: 4000,
    });
    expect(tap('double_tap', [0.999999999]).decision.durationMs).toBe(7000);
  });

  it('無 gesture 之 PetCat 仍為 pet', () => {
    const stimuli: BehaviorStimulus[] = [{ type: 'PetCat', timestamp: NOON }];
    const r = evaluateBehavior({ state: EMPTY, pet: NEUTRAL, now: NOON, timezoneOffsetMinutes: TZ, rng: constantRng(0.5), stimuli });
    expect(r.decision.animationId).toBe('pet');
  });

  it('gesture 非 double_tap ➔ BehaviorEngineError', () => {
    for (const bad of ['triple_tap', 1, null]) expect(() => tap(bad, [0])).toThrow(BehaviorEngineError);
  });
});

/** 以正午領養之新貓建立 `GameEngine`；`rng.value` 可調，`rng.calls` 計數。 */
function makeEngine() {
  const config: ValidatedGameConfig = { ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS };
  const adopted = adoptNewPet(
    config,
    { dailyLimits: createInitialDailyLimits(NOON, TZ) },
    { mode: 'purebred', fatherBreed: 'domestic', motherBreed: 'munchkin', seed: 'unit-seed', name: '咪咪' },
    NOON,
  );
  if (!adopted.ok) throw new Error(adopted.reason);
  const rng = {
    value: 0.99,
    calls: 0,
    next(): number {
      rng.calls += 1;
      return rng.value;
    },
  };
  const clock = { now: () => NOON, getTimezoneOffsetMinutes: () => TZ };
  const engine = createGameEngine({ clock, rng, config, initialState: adopted.state });
  return { engine, rng };
}

describe('雙擊取代進行中之 pet（PRD v2.1.34 L536；SPEC-04 Q11-A 例外 (a)）', () => {
  const plain = (timestamp: number): BehaviorStimulus => ({ type: 'PetCat', timestamp });
  const double = (timestamp: number): BehaviorStimulus => ({ type: 'PetCat', timestamp, gesture: 'double_tap' });
  const feed = (timestamp: number): BehaviorStimulus => ({ type: 'FeedPet', timestamp, itemId: 'canned_food' });
  const start = (stimulus: BehaviorStimulus) => runBehavior(EMPTY, NEUTRAL, NOON, sequenceRng([]), [stimulus]);

  it('第 1 下後 500 ms 雙擊 ➔ 自當下起 belly_roll，亂數耗用 1 次，播完才回待機', () => {
    const first = start(plain(NOON));
    expect(first).toMatchObject({ variant: 'PET', endsAt: NOON + 1500 });
    const rng = constantRng(0);
    const second = runBehavior(first.state, NEUTRAL, NOON + 500, rng, [double(NOON + 500)]);
    expect(second).toMatchObject({
      variant: 'PET_DOUBLE_TAP', priority: 40, changed: true, startedAt: NOON + 500, endsAt: NOON + 4500,
      decision: { animationId: 'belly_roll', durationMs: 4000, interruptible: false },
    });
    expect(second.events).toEqual([{ type: 'BehaviorDecided', timestamp: NOON + 500, decision: second.decision }]);
    expect(rng.calls).toBe(1);
    expect(runBehavior(second.state, NEUTRAL, NOON + 4499, sequenceRng([])).variant).toBe('PET_DOUBLE_TAP');
    expect(runBehavior(second.state, NEUTRAL, NOON + 4500, constantRng(0)).category).toBe('IDLE_AND_PATROL');
  });

  it('一般第 2 下 PetCat 不取代、不耗亂數', () => {
    const r = runBehavior(start(plain(NOON)).state, NEUTRAL, NOON + 500, sequenceRng([]), [plain(NOON + 500)]);
    expect(r).toMatchObject({ variant: 'PET', changed: false, startedAt: NOON, endsAt: NOON + 1500 });
  });

  it('Game Core 不重複計 800 ms：pet 進行中（間隔 1,200 ms）帶標記即取代', () => {
    const r = runBehavior(start(plain(NOON)).state, NEUTRAL, NOON + 1200, constantRng(0), [double(NOON + 1200)]);
    expect(r).toMatchObject({ variant: 'PET_DOUBLE_TAP', startedAt: NOON + 1200 });
  });

  it.each<[string, BehaviorStimulus, string]>([
    ['eat', feed(NOON), 'eat'],
    ['drink', { type: 'DrinkWater', timestamp: NOON }, 'eat'],
    ['play', { type: 'PlayWithPet', timestamp: NOON }, 'play'],
  ])('%s 進行中之雙擊直接丟棄（Q11-A）', (_label, stimulus, animationId) => {
    const first = start(stimulus);
    const r = runBehavior(first.state, NEUTRAL, NOON + 500, sequenceRng([]), [double(NOON + 500)]);
    expect(r).toMatchObject({ variant: first.variant, changed: false, startedAt: NOON, endsAt: NOON + 2000, decision: { animationId } });
    expect(r.state).not.toHaveProperty('queuedInteractions');
  });

  it('傲嬌撇頭進行中之雙擊丟棄，且仍接續 eat', () => {
    const picky = makeBehaviorPet({ basePersonality: { tsundere: 70 } });
    const sniff = runBehavior(EMPTY, picky, NOON, sequenceRng([0]), [{ type: 'FeedPet', timestamp: NOON, itemId: 'free_basic_kibble' }]);
    expect(sniff.variant).toBe('TSUNDERE_SNIFF');
    const r = runBehavior(sniff.state, picky, NOON + 500, sequenceRng([]), [double(NOON + 500)]);
    expect(r).toMatchObject({ variant: 'TSUNDERE_SNIFF', changed: false, startedAt: NOON });
    expect(runBehavior(r.state, picky, NOON + 2000, sequenceRng([]))).toMatchObject({ variant: 'FEED', startedAt: NOON + 2000 });
  });

  it('進行中之雙擊 belly_roll 不被再次雙擊取代、不重新計時', () => {
    const first = runBehavior(EMPTY, NEUTRAL, NOON, constantRng(0), [double(NOON)]);
    const r = runBehavior(first.state, NEUTRAL, NOON + 500, sequenceRng([]), [double(NOON + 500)]);
    expect(r).toMatchObject({ variant: 'PET_DOUBLE_TAP', changed: false, startedAt: NOON, endsAt: NOON + 4000 });
  });

  it('同一時間戳同時有一般 PetCat 與雙擊 ➔ 播雙擊（不論輸入順序、不論 pet 是否進行中）；FeedPet 仍優先', () => {
    for (const make of [(t: number) => [plain(t), double(t)], (t: number) => [double(t), plain(t)]]) {
      expect(runBehavior(EMPTY, NEUTRAL, NOON, constantRng(0), make(NOON)).variant).toBe('PET_DOUBLE_TAP');
      expect(runBehavior(start(plain(NOON)).state, NEUTRAL, NOON + 500, constantRng(0), make(NOON + 500)).variant).toBe('PET_DOUBLE_TAP');
    }
    expect(runBehavior(EMPTY, NEUTRAL, NOON, sequenceRng([]), [double(NOON), feed(NOON)]).variant).toBe('FEED');
  });

  it('pet 進行中，同一時間戳另有較優先之互動與雙擊 ➔ 佇列首位依 Q11-A 丟棄，pet 不被取代、不耗亂數', () => {
    const others: BehaviorStimulus[] = [
      feed(NOON + 500),
      { type: 'DrinkWater', timestamp: NOON + 500 },
      { type: 'PlayWithPet', timestamp: NOON + 500 },
    ];
    for (const other of others) {
      for (const stimuli of [[other, double(NOON + 500)], [double(NOON + 500), other]]) {
        const r = runBehavior(start(plain(NOON)).state, NEUTRAL, NOON + 500, sequenceRng([]), stimuli);
        expect(r).toMatchObject({ variant: 'PET', changed: false, startedAt: NOON, endsAt: NOON + 1500 });
      }
    }
  });

  it('GameEngine.dispatch 端到端：改播 belly_roll，數值結算與一般第 2 下 PetCat 完全相同', () => {
    const run = (gesture?: 'double_tap') => {
      const { engine, rng } = makeEngine();
      // 新貓 mood 已達上限 100；降至 70 才能觀察 +3
      const fresh = engine.getState();
      engine.replaceState({ ...fresh, pet: { ...fresh.pet, needs: { ...fresh.pet.needs, mood: 70 } } });
      engine.dispatch({ type: 'PetCat', timestamp: NOON });
      expect(engine.getBehaviorState().activeVariant).toBe('PET');
      const before = engine.getState();
      rng.calls = 0;
      const result = engine.dispatch({ type: 'PetCat', timestamp: NOON + 500, ...(gesture === undefined ? {} : { gesture }) });
      return { engine, before, result, draws: rng.calls };
    };
    const tapped = run('double_tap');
    const control = run();
    expect(control.engine.getLastDecision().animationId).toBe('pet');
    expect(control.draws).toBe(0);
    expect(tapped.engine.getLastDecision()).toMatchObject({ animationId: 'belly_roll', durationMs: 6970 });
    expect(tapped.engine.getBehaviorState()).toMatchObject({ activeVariant: 'PET_DOUBLE_TAP', activeStartedAt: NOON + 500, activeEndsAt: NOON + 7470 });
    expect(tapped.result.events.filter((e) => e.type === 'BehaviorDecided')).toHaveLength(1);
    expect(tapped.draws).toBe(1);
    expect(tapped.result.state).toEqual(control.result.state);
    expect(tapped.result.outcomes[0]!.status).toBe(control.result.outcomes[0]!.status);
    expect(tapped.result.state.pet.memories.totalPets).toBe(tapped.before.pet.memories.totalPets + 1);
    // PRD L705：每次有效互動 +5 積分
    expect(tapped.result.state.dailyLimits.interactionCoinsEarned - tapped.before.dailyLimits.interactionCoinsEarned).toBe(5);
    // PRD L705：每次有效互動 mood +3（500 ms 衰退遠小於 0.01）
    expect(tapped.result.state.pet.needs.mood - tapped.before.pet.needs.mood).toBeCloseTo(3, 2);
  });
});

describe('GameEngine 整批預檢 PetCat.gesture', () => {
  it('第 2 個 Tick 之 gesture 非法 ➔ 整批不寫入', () => {
    for (const bad of ['triple_tap', 1, null]) {
      const { engine, rng } = makeEngine();
      const state = engine.getState();
      const behavior = engine.getBehaviorState();
      rng.calls = 0;
      const batch = [
        { type: 'PetCat', timestamp: NOON + 1000 },
        { type: 'PetCat', timestamp: NOON + 2000, gesture: bad },
      ] as never;
      expect(() => engine.dispatchBatch(batch)).toThrow(GameEngineError);
      expect(engine.getState()).toBe(state);
      expect(engine.getBehaviorState()).toEqual(behavior);
      expect(rng.calls).toBe(0);
    }
  });
});

describe('run_chase ➔ play_pose（PRD v2.1.34 §8.B.1-A）', () => {
  // unit 0.3 落在 run_chase 區段（walk 0.5／run 1／belly 1／groom 1／walk 0.5，總 4）
  const RUN = rollFor(0.3);

  it('run_chase 時長 [3000, 6000]；locomotion run；表現欄位比照 walk', () => {
    const min = evalIdle([RUN, 0]);
    expect(min.variant).toBe('IDLE_RUN_CHASE');
    expect(min.decision).toMatchObject({
      animationId: 'run_chase',
      tailState: 'question_mark',
      iconIds: [],
      soundId: null,
      interruptible: true,
      cooldownMs: 0,
      locomotion: 'run',
      durationMs: 3000,
    });
    expect(evalIdle([RUN, 0.999999999]).decision.durationMs).toBe(6000);
  });

  it('正常結束後於原 endsAt 接續 play_pose 2000 ms', () => {
    const first = evalIdle([RUN, 0]);
    const end = first.endsAt!;
    const next = evaluateBehavior({ state: first.state, pet: NEUTRAL, now: end + 500, timezoneOffsetMinutes: TZ, rng: sequenceRng([]) });
    expect(next.variant).toBe('IDLE_PLAY_POSE');
    expect(next.changed).toBe(true);
    expect(next.startedAt).toBe(end);
    expect(next.endsAt).toBe(end + C.PLAY_POSE_DURATION_MS);
    expect(next.decision).toMatchObject({
      animationId: 'play_pose',
      tailState: 'question_mark',
      iconIds: [],
      soundId: null,
      interruptible: true,
      cooldownMs: 0,
      locomotion: 'none',
      durationMs: 2000,
    });
  });

  it('被中斷（Priority 40 互動）時不接續 play_pose', () => {
    const first = evalIdle([RUN, 0]);
    const stimuli: BehaviorStimulus[] = [{ type: 'PetCat', timestamp: NOON + 1000 }];
    const pet = evaluateBehavior({ state: first.state, pet: NEUTRAL, now: NOON + 1000, timezoneOffsetMinutes: TZ, rng: constantRng(0.5), stimuli });
    expect(pet.decision.animationId).toBe('pet');
    const after = evaluateBehavior({ state: pet.state, pet: NEUTRAL, now: pet.endsAt!, timezoneOffsetMinutes: TZ, rng: constantRng(0.99) });
    expect(after.decision.animationId).not.toBe('play_pose');
  });
});

describe('待機 belly_roll 與表現欄位（PRD v2.1.34 6 個新增動作之表現欄位表）', () => {
  it('待機 belly_roll：question_mark／heart／purr／interruptible true；時長 [4000, 7000]', () => {
    const r = evalIdle([rollFor(0.5), 0]);
    expect(r.variant).toBe('IDLE_BELLY_ROLL');
    expect(r.priority).toBe(10);
    expect(r.decision).toMatchObject({
      animationId: 'belly_roll',
      tailState: 'question_mark',
      iconIds: ['heart'],
      soundId: 'purr',
      interruptible: true,
      cooldownMs: 0,
      locomotion: 'none',
      durationMs: 4000,
    });
  });

  it('drowsy／yawn／waking 表現欄位與時長常數', () => {
    expect(DROWSY_DECISION).toMatchObject({ animationId: 'drowsy', tailState: 'curled_sleep', iconIds: [], soundId: null, interruptible: true, cooldownMs: 0, durationMs: 1200, locomotion: 'none' });
    expect(YAWN_DECISION).toMatchObject({ animationId: 'yawn', tailState: 'neutral', iconIds: [], soundId: null, interruptible: true, cooldownMs: 0, durationMs: 1500, locomotion: 'none' });
    expect(WAKING_DECISION).toMatchObject({ animationId: 'waking', tailState: 'neutral', iconIds: [], soundId: null, interruptible: false, cooldownMs: 0, durationMs: 2300, locomotion: 'none' });
    expect(C.YAWN_CHECK_INTERVAL_MS).toBe(8000);
    expect(C.YAWN_PROBABILITY).toBe(0.2);
  });
});

describe('locomotion 對照（D-263-69 (3)）', () => {
  it('walk ➔ walk；臥息與互動 ➔ none', () => {
    expect(evalIdle([rollFor(0.1), 0]).decision.locomotion).toBe('walk');
    expect(evalIdle([0.1, 0]).decision.locomotion).toBe('none');
    const stimuli: BehaviorStimulus[] = [{ type: 'PetCat', timestamp: NOON }];
    expect(evaluateBehavior({ state: EMPTY, pet: NEUTRAL, now: NOON, timezoneOffsetMinutes: TZ, rng: constantRng(0.5), stimuli }).decision.locomotion).toBe('none');
  });
});

describe('GameEngine.setAffordances（D-263-61 P-2 A）', () => {
  function jumpsOverGrid(engine: ReturnType<typeof createGameEngine>, rng: { value: number }): number {
    let jumps = 0;
    for (let i = 0; i < 100; i += 1) {
      rng.value = (i + 0.5) / 100;
      engine.replaceState(engine.getState());
      if (engine.getLastDecision().locomotion === 'jump') jumps += 1;
    }
    return jumps;
  }

  it('缺省不跳；設定 canJump 後重新仲裁可抽中跳台；傳 undefined 回到缺省', () => {
    const { engine, rng } = makeEngine();
    expect(jumpsOverGrid(engine, rng)).toBe(0);
    engine.setAffordances(JUMPABLE);
    expect(jumpsOverGrid(engine, rng)).toBeGreaterThan(0);
    engine.setAffordances(undefined);
    expect(jumpsOverGrid(engine, rng)).toBe(0);
  });

  it('非法 affordances ➔ BehaviorEngineError，且不改變既有設定', () => {
    const { engine, rng } = makeEngine();
    engine.setAffordances(JUMPABLE);
    expect(() => engine.setAffordances({ canWalk: true } as never)).toThrow(BehaviorEngineError);
    expect(jumpsOverGrid(engine, rng)).toBeGreaterThan(0);
  });
});

/** 23:00 前 1 秒開始之待機 `cat_loaf`（擲骰 0 ➔ 臥息、最短 4,000 ms），跨過 23:00 時仍在播放。 */
function idleBefore23() {
  return runBehavior(EMPTY, NEUTRAL, at(1, 22, 59, 59), constantRng(0));
}

describe('drowsy（D-263-70 (2)）', () => {
  const NIGHT = at(1, 23);

  it('待機中跨過 23:00 ➔ 自 23:00 起播 drowsy 1,200 ms，播畢進入 sleep，且只播一次', () => {
    const rng = constantRng(0);
    const drowsy = runBehavior(idleBefore23().state, NEUTRAL, NIGHT + 100, rng);
    expect(drowsy.decision).toEqual(DROWSY_DECISION);
    expect(drowsy).toMatchObject({ category: 'SLEEP_MODE', priority: 80, startedAt: NIGHT, endsAt: NIGHT + 1200, changed: true });
    const still = runBehavior(drowsy.state, NEUTRAL, NIGHT + 1199, rng);
    expect(still).toMatchObject({ changed: false, decision: { animationId: 'drowsy' } });
    const asleep = runBehavior(still.state, NEUTRAL, NIGHT + 1200, rng);
    expect(asleep).toMatchObject({ changed: true, startedAt: NIGHT + 1200, endsAt: null, decision: { animationId: 'sleep' } });
    expect(runBehavior(asleep.state, NEUTRAL, NIGHT + 60_000, rng)).toMatchObject({ changed: false, decision: { animationId: 'sleep' } });
    expect(rng.calls).toBe(0);
  });

  it('跳台持續中跨過 23:00 同樣視為待機 ➔ drowsy', () => {
    const jump = evaluateBehavior({
      state: EMPTY, pet: NEUTRAL, now: NIGHT - 1000, timezoneOffsetMinutes: TZ, rng: sequenceRng([rollFor(0.3)]), affordances: JUMPABLE,
    });
    expect(jump.decision.locomotion).toBe('jump');
    expect(runBehavior(jump.state, NEUTRAL, NIGHT, constantRng(0)).decision.animationId).toBe('drowsy');
  });

  it('重開 App（空狀態）直接 sleep', () => {
    expect(runBehavior(EMPTY, NEUTRAL, NIGHT + 100, constantRng(0)).decision.animationId).toBe('sleep');
  });

  it('進食跨過 23:00 才結束 ➔ 直接 sleep', () => {
    const eat = runBehavior(EMPTY, NEUTRAL, NIGHT - 500, constantRng(0), [{ type: 'DrinkWater', timestamp: NIGHT - 500 }]);
    const during = runBehavior(eat.state, NEUTRAL, NIGHT + 100, constantRng(0));
    expect(during.decision.animationId).toBe('eat');
    expect(runBehavior(during.state, NEUTRAL, NIGHT + 1500, constantRng(0)).decision.animationId).toBe('sleep');
  });

  it('drowsy 期間之有效互動直接進入 40，不播 waking；結束後直接 sleep', () => {
    const drowsy = runBehavior(idleBefore23().state, NEUTRAL, NIGHT + 100, constantRng(0));
    const pet = runBehavior(drowsy.state, NEUTRAL, NIGHT + 200, constantRng(0), [{ type: 'PetCat', timestamp: NIGHT + 200 }]);
    expect(pet).toMatchObject({ priority: 40, decision: { animationId: 'pet' } });
    expect(runBehavior(pet.state, NEUTRAL, pet.endsAt!, constantRng(0)).decision.animationId).toBe('sleep');
  });
});

describe('waking（D-263-70 (3)；PRD v2.1.34 §8.B.1-A）', () => {
  const T = at(2, 2);
  const MORNING = at(2, 7);
  const asleep = () => runBehavior(EMPTY, NEUTRAL, T, constantRng(0)).state;
  const ev = (state: BehaviorRuntimeState, now: number, ...types: ('PetCat' | 'DrinkWater' | 'PlayWithPet' | 'PokePet')[]) =>
    runBehavior(state, NEUTRAL, now, constantRng(0.5), types.map((type) => ({ type, timestamp: now })));

  it('夜間睡眠中有效互動 ➔ waking 2,300 ms ➔ 互動動作 ➔ sleep', () => {
    const waking = ev(asleep(), T + 1000, 'PetCat');
    expect(waking.decision).toEqual(WAKING_DECISION);
    expect(waking).toMatchObject({ category: 'SLEEP_MODE', startedAt: T + 1000, endsAt: T + 3300, changed: true });
    const pet = ev(waking.state, T + 3300);
    expect(pet).toMatchObject({ priority: 40, startedAt: T + 3300, decision: { animationId: 'pet' } });
    expect(pet.state).not.toHaveProperty('queuedInteractions');
    expect(ev(pet.state, pet.endsAt!).decision.animationId).toBe('sleep');
  });

  it('waking 期間到達之互動排隊、不丟棄，播完依到達序逐一執行；waking 不重新計時', () => {
    let r = ev(asleep(), T + 1000, 'PetCat');
    r = ev(r.state, T + 2000, 'DrinkWater');
    expect(r).toMatchObject({ changed: false, endsAt: T + 3300, decision: { animationId: 'waking' } });
    r = ev(r.state, T + 3000, 'PlayWithPet');
    const seen: string[] = [];
    for (let now = T + 3300; now < T + 60_000; now += 100) {
      r = ev(r.state, now);
      if (r.changed) seen.push(r.decision.animationId);
    }
    expect(seen).toEqual(['pet', 'eat', 'play', 'sleep']);
  });

  it('PokePet（未達門檻）不得以 waking 叫醒；第 4 次仍依 Priority 90，結束後回 sleep', () => {
    let state = asleep();
    for (let i = 1; i <= 3; i += 1) {
      const r = ev(state, T + i * 1000, 'PokePet');
      expect(r.decision.animationId).toBe('sleep');
      state = r.state;
    }
    const angry = ev(state, T + 4000, 'PokePet');
    expect(angry.priority).toBe(90);
    expect(ev(angry.state, angry.endsAt!).decision.animationId).toBe('sleep');
  });

  it('07:00 自然醒 ➔ 自 07:00 起播 waking，期間互動排隊，無互動則回待機', () => {
    const before = ev(asleep(), MORNING - 100);
    expect(before.decision.animationId).toBe('sleep');
    const waking = ev(before.state, MORNING + 50);
    expect(waking).toMatchObject({ startedAt: MORNING, endsAt: MORNING + 2300, decision: { animationId: 'waking' } });
    expect(ev(waking.state, MORNING + 2300).category).toBe('IDLE_AND_PATROL');
    const queued = ev(waking.state, MORNING + 1000, 'PetCat');
    expect(queued.decision.animationId).toBe('waking');
    expect(ev(queued.state, MORNING + 2300).decision.animationId).toBe('pet');
  });

  it('07:00 後才首次評估且 waking 已播完 ➔ 不補播；非睡眠中跨過 07:00 不播', () => {
    expect(ev(asleep(), MORNING + 2300).category).toBe('IDLE_AND_PATROL');
    expect(ev(EMPTY, MORNING + 50).category).toBe('IDLE_AND_PATROL');
  });

  /** 自 `from` 起每 100 ms 評估一次至 `to`，回傳新開始之動畫。 */
  function animationsAfter(state: BehaviorRuntimeState, from: number, to: number): string[] {
    const seen: string[] = [];
    let r = ev(state, from);
    if (r.changed) seen.push(r.decision.animationId);
    for (let now = from + 100; now <= to; now += 100) {
      r = ev(r.state, now);
      if (r.changed) seen.push(r.decision.animationId);
    }
    return seen;
  }

  it('排隊中被第 4 次戳貓（90）中斷 ➔ 排隊互動丟棄、不補播（D-263-73）', () => {
    let r = ev(asleep(), T + 1000, 'PetCat');
    expect(r.state.queuedInteractions).toHaveLength(1);
    for (let i = 1; i <= 4; i += 1) r = ev(r.state, T + 1000 + i * 100, 'PokePet');
    expect(r).toMatchObject({ priority: 90, startedAt: T + 1400, changed: true });
    expect(r.state).not.toHaveProperty('queuedInteractions');
    expect(animationsAfter(r.state, T + 1500, T + 30_000)).toEqual(['sleep']);
  });

  it('排隊中被緊急求救（100）中斷 ➔ 排隊互動丟棄、解除後不補播（D-263-73）', () => {
    const waking = ev(asleep(), T + 1000, 'PetCat');
    const sick = makeBehaviorPet({ health: 29 });
    const critical = runBehavior(waking.state, sick, T + 1500, constantRng(0.5));
    expect(critical).toMatchObject({ priority: 100, changed: true });
    expect(critical.state).not.toHaveProperty('queuedInteractions');
    expect(animationsAfter(critical.state, T + 2000, T + 30_000)).toEqual(['sleep']);
  });

  it('queuedInteractions 元素不合法 ➔ BehaviorEngineError INVALID_STATE；合法者可接續播放', () => {
    const waking = ev(asleep(), T + 1000, 'PetCat').state;
    const withQueue = (item: unknown) => ({ ...waking, queuedInteractions: [{ type: 'PetCat', timestamp: T + 1000 }, item] }) as unknown as BehaviorRuntimeState;
    for (const bad of [
      null,
      'PetCat',
      { timestamp: T },
      { type: 'Bogus', timestamp: T },
      { type: 'PokePet', timestamp: T },
      { type: 'FeedPet', timestamp: T },
      { type: 'FeedPet', timestamp: T, itemId: 1 },
      { type: 'PetCat', timestamp: T, gesture: 'triple_tap' },
    ]) {
      expect(() => ev(withQueue(bad), T + 1100)).toThrow(expect.objectContaining({ name: 'BehaviorEngineError', code: 'INVALID_STATE' }));
    }
    expect(() => ev(withQueue({ type: 'PetCat' }), T + 1100)).toThrow(BehaviorEngineError);
    const ok = withQueue({ type: 'FeedPet', timestamp: T + 1000, itemId: 'canned_food' });
    expect(animationsAfter(ok, T + 1100, T + 10_000)).toEqual(['pet', 'eat', 'sleep']);
  });

  it('入列存凍結副本：呼叫端事後改動指令物件不影響排隊動畫', () => {
    const first: { type: 'PetCat'; timestamp: number; gesture?: 'double_tap' } = { type: 'PetCat', timestamp: T + 1000 };
    const second: { type: 'PetCat'; timestamp: number; gesture?: 'double_tap' } = { type: 'PetCat', timestamp: T + 2000 };
    let r = runBehavior(asleep(), NEUTRAL, T + 1000, sequenceRng([]), [first]);
    r = runBehavior(r.state, NEUTRAL, T + 2000, sequenceRng([]), [second]);
    first.gesture = 'double_tap';
    second.gesture = 'double_tap';
    expect(r.state.queuedInteractions).toEqual([{ type: 'PetCat', timestamp: T + 1000 }, { type: 'PetCat', timestamp: T + 2000 }]);
    expect(r.state.queuedInteractions!.every((s) => Object.isFrozen(s))).toBe(true);
    expect(animationsAfter(r.state, T + 3300, T + 10_000)).toEqual(['pet', 'pet', 'sleep']);
  });
});

describe('負時區之 23:00 與 07:00（注入時區）', () => {
  // UTC-5（-300）與 UTC-3:30（-210）：本地 23:00 皆已跨入 UTC 隔日
  it.each([-300, -210])('時區 %i 分鐘：待機跨 23:00 ➔ drowsy ➔ sleep；07:00 ➔ waking ➔ 待機', (tz) => {
    const local = (day: number, hour: number) => Date.UTC(2026, 11, day, hour) - tz * 60_000;
    const run = (state: BehaviorRuntimeState, now: number) =>
      evaluateBehavior({ state, pet: NEUTRAL, now, timezoneOffsetMinutes: tz, rng: constantRng(0) });
    const night = local(1, 23);
    const morning = local(2, 7);
    const idle = run(EMPTY, night - 1000);
    expect(idle.category).toBe('IDLE_AND_PATROL');
    expect(run(idle.state, night - 1).category).toBe('IDLE_AND_PATROL');
    const drowsy = run(idle.state, night);
    expect(drowsy).toMatchObject({ startedAt: night, endsAt: night + 1200, decision: { animationId: 'drowsy' } });
    const asleep = run(drowsy.state, night + 1200);
    expect(asleep).toMatchObject({ startedAt: night + 1200, decision: { animationId: 'sleep' } });
    const last = run(asleep.state, morning - 1);
    expect(last).toMatchObject({ changed: false, decision: { animationId: 'sleep' } });
    const waking = run(last.state, morning);
    expect(waking).toMatchObject({ startedAt: morning, endsAt: morning + 2300, decision: { animationId: 'waking' } });
    expect(run(waking.state, morning + 2300).category).toBe('IDLE_AND_PATROL');
  });
});

describe('yawn（D-263-70 (4)）', () => {
  /** 首次 `cat_loaf` 20,000 ms；撒嬌時段已用掉。 */
  const loaf = () => {
    const { state } = runBehavior(EMPTY, NEUTRAL, NOON, sequenceRng([0, 0]));
    return { ...state, autonomous: { ...state.autonomous, begSlot: begSlot(NOON) } };
  };

  it('累計跨次接續：前一次留下 4,000 ms，第二次再趴 4,000 ms 即擲骰', () => {
    let r = runBehavior(loaf(), NEUTRAL, NOON + 8000, sequenceRng([0.2]));
    r = runBehavior(r.state, NEUTRAL, NOON + 16_000, sequenceRng([0.2]));
    // 臥息後不得再臥息：不打盹、不伸懶腰，走 4,000 ms 後才有第二次
    r = runBehavior(r.state, NEUTRAL, NOON + 20_000, sequenceRng([0.99, 0.99, 0.99, 0]));
    expect(r).toMatchObject({ variant: 'IDLE_WALK', endsAt: NOON + 24_000 });
    expect(r.state.catLoafAccumulatedMs).toBe(4000);
    r = runBehavior(r.state, NEUTRAL, NOON + 24_000, sequenceRng([0, 0]));
    r = runBehavior(r.state, NEUTRAL, NOON + 27_999, sequenceRng([]));
    expect(r.decision.animationId).toBe('cat_loaf');
    const roll = sequenceRng([0.1999]);
    const yawn = runBehavior(r.state, NEUTRAL, NOON + 28_000, roll);
    expect(roll.consumed).toBe(1);
    expect(yawn.decision).toEqual(YAWN_DECISION);
    expect(yawn).toMatchObject({ priority: 10, startedAt: NOON + 28_000, endsAt: NOON + 29_500, changed: true });
    // 播完回到原趴姿，總時長不變；哈欠時間計入累計
    const back = runBehavior(yawn.state, NEUTRAL, NOON + 29_500, sequenceRng([]));
    expect(back).toMatchObject({ endsAt: NOON + 44_000, changed: true, decision: { animationId: 'cat_loaf' } });
    expect(back.state.catLoafAccumulatedMs).toBe(1500);
    expect(back.state).not.toHaveProperty('yawningCatLoaf');
    expect(runBehavior(back.state, NEUTRAL, NOON + 35_999, sequenceRng([])).decision.animationId).toBe('cat_loaf');
  });

  it('擲骰 0.2 未命中 ➔ 維持 cat_loaf，且同一門檻不重擲', () => {
    const miss = runBehavior(loaf(), NEUTRAL, NOON + 8000, sequenceRng([0.2]));
    expect(miss).toMatchObject({ changed: false, decision: { animationId: 'cat_loaf' } });
    expect(runBehavior(miss.state, NEUTRAL, NOON + 8100, sequenceRng([])).decision.animationId).toBe('cat_loaf');
  });

  it('哈欠可被互動中斷，不回到趴姿', () => {
    const yawn = runBehavior(loaf(), NEUTRAL, NOON + 8000, sequenceRng([0]));
    expect(yawn.decision.animationId).toBe('yawn');
    const pet = runBehavior(yawn.state, NEUTRAL, NOON + 8100, sequenceRng([]), [{ type: 'PetCat', timestamp: NOON + 8100 }]);
    expect(pet.decision.animationId).toBe('pet');
    expect(pet.state).not.toHaveProperty('yawningCatLoaf');
  });
});

describe('跳台持續到落地（D-263-71 (2)）', () => {
  const step = (state: BehaviorRuntimeState, now: number, values: readonly number[], stimuli: readonly BehaviorStimulus[] = []) =>
    evaluateBehavior({ state, pet: NEUTRAL, now, timezoneOffsetMinutes: TZ, rng: sequenceRng(values), affordances: JUMPABLE, stimuli });
  const jumping = () => step(EMPTY, NOON, [rollFor(0.3)]);

  it('密集評估不重抽、不耗亂數；低於門檻之落地 ➔ 結束並重新抽選', () => {
    let r = jumping();
    for (let i = 1; i <= 200; i += 1) {
      r = step(r.state, NOON + i * 16, []);
      expect(r).toMatchObject({ changed: false, startedAt: NOON, decision: { locomotion: 'jump' } });
    }
    const landed = step({ ...r.state, autonomous: { begSlot: begSlot(NOON) } }, NOON + 4000, [0, 0], [{ type: 'TriggerLanding', timestamp: NOON + 4000, dropHeightRatio: 0.1 }]);
    expect(landed).toMatchObject({ changed: true, decision: { animationId: 'cat_loaf' } });
  });

  it('高度比超過門檻 ➔ Priority 90；有效互動（40）可取代', () => {
    expect(step(jumping().state, NOON + 500, [], [{ type: 'TriggerLanding', timestamp: NOON + 500, dropHeightRatio: 0.3 }]).priority).toBe(90);
    expect(step(jumping().state, NOON + 500, [], [{ type: 'PetCat', timestamp: NOON + 500 }]).priority).toBe(40);
  });
});

describe('評估步長（D-263-70／71）', () => {
  it.each([50, 1000, 7_919, 61_000, 3_600_000, 30_000_000])('步長 %i ms 連續評估皆不丟例外，且日間不為 sleep', (stepMs) => {
    const rng = createSeededRandom(`step-${stepMs}`);
    // 小步僅涵蓋 23:00 與 07:00 前後，大步涵蓋 3 日
    const spans = stepMs < 1000 ? [[at(1, 22, 58), at(1, 23, 2)], [at(2, 6, 58), at(2, 7, 2)]] : [[at(1, 12), at(4, 12)]];
    let state = EMPTY;
    for (const [from, to] of spans) {
      for (let now = from!, i = 0; now < to!; now += stepMs, i += 1) {
        const stimuli: BehaviorStimulus[] = i % 7 === 3 ? [{ type: 'FeedPet', timestamp: now, itemId: 'canned_food' }] : [];
        const r = evaluateBehavior({ state, pet: NEUTRAL, now, timezoneOffsetMinutes: TZ, rng, stimuli, affordances: JUMPABLE });
        expect(r.endsAt === null || r.endsAt > now).toBe(true);
        const hour = new Date(now + TZ * 60_000).getUTCHours();
        if (hour >= 7 && hour < 23) expect(r.decision.animationId).not.toBe('sleep');
        state = r.state;
      }
    }
  });
});
