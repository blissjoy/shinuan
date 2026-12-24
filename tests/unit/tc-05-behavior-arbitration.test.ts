/**
 * TC-05（行為仲裁、滑動窗口與冷卻邊界）— Master PRD v2.1.31 §8.E.2 TC-05、§8.B.1；SPEC-04 設計 §2.3；
 * PO 決策 S4-01 Q5-A、Q6-A、Q8-A、Q10-A、Q13-A、Q14-A。
 *
 * 驗證 Priority `100 > 90 > 80 > 60 > 40 > 10`；Priority 100 多項條件 `iconIds` 合併且主動畫依固定序；
 * `PokePet` 10 秒滑動窗口第 4 次觸發 Priority 90；`eat` 跨過 `23:00` 不被睡眠中斷；Priority 90 結束後 15 秒互動冷卻
 * （冷卻期間再 Poke 不延長）之 5 子斷言；同級合併 `iconIds`；Q5-A 40 搶佔 60；PetViewModel 剔除 interruptible／cooldownMs。
 *
 * 15 秒冷卻子斷言以 game-core `executeEconomyCommand`（`inNegativeCooldown` 取自 BehaviorEngine）實測 Mood／積分。
 * Q10-A／Q13-A（PR #71 Code Review B-01）：冷卻末期 Landing 重播跨越原冷卻終點之回歸測試，完整經過
 * BehaviorEngine ➔ EconomyEngine ➔ deriveMemoryInteraction／applyMemoryInteraction 記帳路徑。
 */
import { describe, expect, it } from 'vitest';
import { BEHAVIOR_PRIORITY_BY_CATEGORY, type GameEvent, type PetState } from '../../packages/contracts/src/index';
import {
  ECONOMY_CONSTANTS,
  applyMemoryInteraction,
  createBehaviorRuntimeState,
  deriveMemoryInteraction,
  executeEconomyCommand,
  isInNegativeCooldown,
  projectPetViewModel,
  type BehaviorEvaluation,
  type BehaviorRuntimeState,
  type BehaviorStimulus,
  type EconomyCommand,
  type EconomyState,
} from '../../packages/game-core/src/index';
import { ECONOMY_TEST_CATALOG, makeEconomyState } from '../../packages/game-core/test/economy-helpers';
import { at, constantRng, makeBehaviorPet, pokeTimes, runBehavior } from '../../packages/game-core/test/behavior-helpers';
import { V1_CONFIG } from '../../packages/game-core/test/helpers';

const TZ = 480;
const EMPTY = createBehaviorRuntimeState();
const RNG = constantRng(0.99);
const NOON = at(1, 12);

function stimulus(type: 'PetCat' | 'PlayWithPet' | 'DrinkWater', t: number): BehaviorStimulus {
  return { type, timestamp: t };
}

describe('TC-05 優先級 100 > 90 > 80 > 60 > 40 > 10', () => {
  it('類別與優先級對照（contracts 白名單）', () => {
    expect(BEHAVIOR_PRIORITY_BY_CATEGORY).toEqual({
      CRITICAL_NEEDS: 100,
      NEGATIVE_REACTION: 90,
      SLEEP_MODE: 80,
      MODERATE_NEEDS: 60,
      PLAYER_INTERACTION: 40,
      IDLE_AND_PATROL: 10,
    });
  });

  it('10：無任何事件 ➔ IDLE_AND_PATROL', () => {
    const r = runBehavior(EMPTY, makeBehaviorPet(), NOON, RNG);
    expect(r.priority).toBe(10);
    expect(['walk', 'cat_loaf', 'side_sleep']).toContain(r.decision.animationId);
  });

  it('40 > 10：有效互動搶佔待機', () => {
    const idle = runBehavior(EMPTY, makeBehaviorPet(), NOON, RNG);
    const r = runBehavior(idle.state, makeBehaviorPet(), NOON + 100, RNG, [stimulus('PetCat', NOON + 100)]);
    expect(r.priority).toBe(40);
    expect(r.decision).toMatchObject({ animationId: 'pet', tailState: 'question_mark', iconIds: ['heart'], soundId: 'purr', durationMs: 1500 });
  });

  it('60 > 10：hunger < 40 ➔ sit 提醒 5,000 ms', () => {
    const idle = runBehavior(EMPTY, makeBehaviorPet(), NOON, RNG);
    const r = runBehavior(idle.state, makeBehaviorPet({ needs: { hunger: 39.9 } }), NOON + 100, RNG);
    expect(r.priority).toBe(60);
    expect(r.decision).toMatchObject({ animationId: 'sit', tailState: 'slow_sway', iconIds: ['fish'], soundId: 'meow_happy', durationMs: 5000 });
  });

  it('80 > 60：本地 23:00～07:00 需求偏低仍睡覺', () => {
    const r = runBehavior(EMPTY, makeBehaviorPet({ needs: { hunger: 30, mood: 30 } }), at(1, 23, 30), RNG);
    expect(r.priority).toBe(80);
    expect(r.decision).toMatchObject({ animationId: 'sleep', tailState: 'curled_sleep', iconIds: ['sleep_zzz'], soundId: null });
  });

  it('90 > 80：第 4 次 Poke 暫時喚醒睡眠 4,000 ms，結束後回歸睡眠', () => {
    const pet = makeBehaviorPet();
    const night = at(2, 2);
    const asleep = runBehavior(EMPTY, pet, night, RNG);
    expect(asleep.priority).toBe(80);
    const angry = pokeTimes(asleep.state, pet, night + 1000, 4, 1000, RNG);
    expect(angry.priority).toBe(90);
    expect(angry.decision).toMatchObject({ animationId: 'turn_back_angry', tailState: 'fast_whip', iconIds: ['angry'], soundId: 'hiss', durationMs: 4000 });
    const back = runBehavior(angry.state, pet, angry.endsAt!, RNG);
    expect(back.priority).toBe(80);
  });

  it('100 > 90：緊急求救可中斷進行中之 90', () => {
    const angry = pokeTimes(EMPTY, makeBehaviorPet(), NOON, 4, 100, RNG);
    expect(angry.priority).toBe(90);
    const r = runBehavior(angry.state, makeBehaviorPet({ health: 29.9 }), NOON + 1000, RNG);
    expect(r.priority).toBe(100);
  });

  it('100 > 40：緊急求救可中斷進行中之 eat', () => {
    const eating = runBehavior(EMPTY, makeBehaviorPet(), NOON, RNG, [stimulus('DrinkWater', NOON)]);
    expect(eating.decision.animationId).toBe('eat');
    const r = runBehavior(eating.state, makeBehaviorPet({ needs: { hydration: 14.9 } }), NOON + 1000, RNG);
    expect(r.priority).toBe(100);
    expect(r.decision.animationId).toBe('crouch_alert');
  });

  it('100 持續至 health >= 30 && hunger >= 15 && hydration >= 15', () => {
    const r1 = runBehavior(EMPTY, makeBehaviorPet({ needs: { hunger: 14 } }), NOON, RNG);
    const r2 = runBehavior(r1.state, makeBehaviorPet({ needs: { hunger: 14 } }), NOON + 60_000, RNG);
    expect(r2.priority).toBe(100);
    expect(r2.changed).toBe(false);
    const r3 = runBehavior(r2.state, makeBehaviorPet({ needs: { hunger: 15 } }), NOON + 61_000, RNG);
    expect(r3.priority).not.toBe(100);
  });
});

describe('TC-05 Priority 100 多項條件：iconIds 合併、主動畫依固定序', () => {
  it('health < 30、hydration < 15、hunger < 15 同時達標 ➔ [hospital, water, fish]、crouch_alert／tucked_drooped／alert_meow', () => {
    const r = runBehavior(EMPTY, makeBehaviorPet({ health: 20, needs: { hunger: 5, hydration: 5 } }), NOON, RNG);
    expect(r.decision).toMatchObject({
      animationId: 'crouch_alert',
      tailState: 'tucked_drooped',
      iconIds: ['hospital', 'water', 'fish'],
      soundId: 'alert_meow',
    });
  });

  it('只達標部分條件時依 health → hydration → hunger 序合併', () => {
    expect(runBehavior(EMPTY, makeBehaviorPet({ needs: { hunger: 5, hydration: 5 } }), NOON, RNG).decision.iconIds).toEqual(['water', 'fish']);
    expect(runBehavior(EMPTY, makeBehaviorPet({ health: 25, needs: { hunger: 5 } }), NOON, RNG).decision.iconIds).toEqual(['hospital', 'fish']);
  });

  it('達標組合改變時產出新決策', () => {
    const r1 = runBehavior(EMPTY, makeBehaviorPet({ needs: { hunger: 5 } }), NOON, RNG);
    const r2 = runBehavior(r1.state, makeBehaviorPet({ needs: { hunger: 5, hydration: 5 } }), NOON + 1000, RNG);
    expect(r2.changed).toBe(true);
    expect(r2.decision.iconIds).toEqual(['water', 'fish']);
  });
});

describe('TC-05 同級合併 iconIds（Priority 60）', () => {
  it('hydration < 40、hunger < 40、mood < 45 ➔ [water, fish, ball]，主動畫 sit', () => {
    const r = runBehavior(EMPTY, makeBehaviorPet({ needs: { hunger: 30, hydration: 30, mood: 30 } }), NOON, RNG);
    expect(r.decision.iconIds).toEqual(['water', 'fish', 'ball']);
    expect(r.decision.animationId).toBe('sit');
  });

  it('提醒 60,000 ms 共用冷卻自 startedAt 起算（冷卻中改為待機，冷卻結束再提醒）', () => {
    const pet = makeBehaviorPet({ needs: { mood: 40 } });
    const r1 = runBehavior(EMPTY, pet, NOON, RNG);
    expect(r1.priority).toBe(60);
    const r2 = runBehavior(r1.state, pet, NOON + 5000, RNG);
    expect(r2.priority).toBe(10);
    const r3 = runBehavior(r2.state, pet, NOON + 59_999, RNG);
    expect(r3.priority).not.toBe(60);
    const r4 = runBehavior(r3.state, pet, NOON + 60_000, RNG);
    expect(r4.priority).toBe(60);
  });
});

describe('TC-05 Q5-A：Priority 40 與 Priority 60 競態', () => {
  it('新到之有效 40 搶佔進行中之 60；進行中之 40 不被 60 中斷', () => {
    const pet = makeBehaviorPet({ needs: { hunger: 30 } });
    const reminding = runBehavior(EMPTY, pet, NOON, RNG);
    expect(reminding.priority).toBe(60);
    const feeding = runBehavior(reminding.state, pet, NOON + 1000, RNG, [{ type: 'FeedPet', timestamp: NOON + 1000, itemId: 'shop_chicken_can' }]);
    expect(feeding.priority).toBe(40);
    const still = runBehavior(feeding.state, pet, NOON + 2999, RNG);
    expect(still.priority).toBe(40);
  });

  it('被延後之提醒不消耗 60s 冷卻：40 結束後立即重新評估提醒', () => {
    const pet = makeBehaviorPet({ needs: { hunger: 35 } });
    const feeding = runBehavior(EMPTY, pet, NOON, RNG, [{ type: 'FeedPet', timestamp: NOON, itemId: 'free_basic_kibble' }]);
    expect(feeding.priority).toBe(40);
    expect(feeding.state.moderateReminderCooldownEndsAt).toBeNull();
    const after = runBehavior(feeding.state, pet, NOON + 3000, RNG);
    expect(after.priority).toBe(60);
  });
});

describe('TC-05 PokePet 10 秒滑動窗口第 4 次觸發 Priority 90', () => {
  const pet = makeBehaviorPet();

  it('10 秒內第 3 次不觸發、第 4 次觸發', () => {
    const three = pokeTimes(EMPTY, pet, NOON, 3, 3000, RNG);
    expect(three.priority).not.toBe(90);
    const fourth = runBehavior(three.state, pet, NOON + 9000, RNG, [{ type: 'PokePet', timestamp: NOON + 9000 }]);
    expect(fourth.priority).toBe(90);
    expect(fourth.negativeTriggered).toBe('POKE');
  });

  it('窗口 [now - 10000, now] 含左邊界；超出 10 秒之 Poke 滑出窗口', () => {
    const edge = pokeTimes(EMPTY, pet, NOON, 4, 10_000 / 3, RNG);
    expect(edge.priority).toBe(90);
    const spread = pokeTimes(EMPTY, pet, NOON, 4, 3334, RNG);
    expect(spread.priority).not.toBe(90);
  });

  it('同 Tick LANDING > POKE；dropHeightRatio <= 0.25 不觸發', () => {
    const both = runBehavior(EMPTY, pet, NOON, RNG, [
      { type: 'PokePet', timestamp: NOON },
      { type: 'TriggerLanding', timestamp: NOON, dropHeightRatio: 0.3 },
    ]);
    expect(both.negativeTriggered).toBe('LANDING');
    const soft = runBehavior(EMPTY, pet, NOON, RNG, [{ type: 'TriggerLanding', timestamp: NOON, dropHeightRatio: 0.25 }]);
    expect(soft.priority).toBe(10);
  });

  it('Q6-A：觸發時清空滑窗；4s 動畫＋15s 冷卻期間之 Poke 不記錄、不重觸發；冷卻結束後需重新累積 4 次', () => {
    const angry = pokeTimes(EMPTY, pet, NOON, 4, 100, RNG);
    expect(angry.state.pokeTimestampsMs).toEqual([]);
    const during = pokeTimes(angry.state, pet, NOON + 5000, 6, 1000, RNG);
    expect(during.state.pokeTimestampsMs).toEqual([]);
    expect(during.state.negativeCooldownEndsAt).toBe(angry.state.negativeCooldownEndsAt);
    const cooldownEnd = angry.state.negativeCooldownEndsAt!;
    const three = pokeTimes(during.state, pet, cooldownEnd, 3, 100, RNG);
    expect(three.priority).not.toBe(90);
    const fourth = runBehavior(three.state, pet, cooldownEnd + 300, RNG, [{ type: 'PokePet', timestamp: cooldownEnd + 300 }]);
    expect(fourth.priority).toBe(90);
  });

  it('Q6-A：冷卻中 TriggerLanding 仍播 4s 動畫但不延長／不重設冷卻', () => {
    const angry = pokeTimes(EMPTY, pet, NOON, 4, 100, RNG);
    const endsAt = angry.state.negativeCooldownEndsAt!;
    const t = NOON + 10_000;
    const landing = runBehavior(angry.state, pet, t, RNG, [{ type: 'TriggerLanding', timestamp: t, dropHeightRatio: 0.9 }]);
    expect(landing.priority).toBe(90);
    expect(landing.endsAt).toBe(t + 4000);
    expect(landing.state.negativeCooldownEndsAt).toBe(endsAt);
  });
});

describe('TC-05 eat 跨過 23:00 不被睡眠中斷，結束後回歸睡眠', () => {
  it('22:59:59 FeedPet ➔ 23:00:00 仍為 eat ➔ 23:00:01 eat 結束轉 sleep', () => {
    const pet = makeBehaviorPet({ basePersonality: { tsundere: 10 } });
    const t0 = at(1, 22, 59, 59);
    const eat = runBehavior(EMPTY, pet, t0, RNG, [{ type: 'FeedPet', timestamp: t0, itemId: 'free_basic_kibble' }]);
    expect(eat.decision).toMatchObject({ animationId: 'eat', tailState: 'question_mark_tremble', soundId: 'eat_crunch', durationMs: 2000 });
    const midnight = runBehavior(eat.state, pet, at(1, 23), RNG);
    expect(midnight.decision.animationId).toBe('eat');
    expect(midnight.changed).toBe(false);
    const done = runBehavior(midnight.state, pet, at(1, 23, 0, 1), RNG);
    expect(done.decision.animationId).toBe('sleep');
  });

  it('夜間有效互動暫時喚醒（40），結束後自動返回 80', () => {
    const pet = makeBehaviorPet();
    const t0 = at(2, 1);
    const asleep = runBehavior(EMPTY, pet, t0, RNG);
    const drinking = runBehavior(asleep.state, pet, t0 + 1000, RNG, [stimulus('DrinkWater', t0 + 1000)]);
    // PRD v2.1.34 §8.B.1-A：先播 waking 2,300 ms 再進入互動動畫（D-263-70(3)）
    expect(drinking.decision).toMatchObject({ animationId: 'waking', durationMs: 2300 });
    const eating = runBehavior(drinking.state, pet, t0 + 3300, RNG);
    expect(eating.decision).toMatchObject({ animationId: 'eat', soundId: 'drink_lap' });
    expect(eating.priority).toBe(40);
    expect(runBehavior(eating.state, pet, t0 + 5299, RNG).decision.animationId).toBe('eat');
    expect(runBehavior(eating.state, pet, t0 + 5300, RNG).decision.animationId).toBe('sleep');
  });

  it('同 Tick 多筆互動依佇列序 FeedPet > DrinkWater > PlayWithPet > PetCat', () => {
    const pet = makeBehaviorPet({ basePersonality: { tsundere: 10 } });
    const r = runBehavior(EMPTY, pet, NOON, RNG, [
      stimulus('PetCat', NOON),
      stimulus('PlayWithPet', NOON),
      stimulus('DrinkWater', NOON),
      { type: 'FeedPet', timestamp: NOON, itemId: 'free_basic_kibble' },
    ]);
    expect(r.decision.soundId).toBe('eat_crunch');
    const r2 = runBehavior(EMPTY, pet, NOON, RNG, [stimulus('PetCat', NOON), stimulus('PlayWithPet', NOON)]);
    expect(r2.decision).toMatchObject({ animationId: 'play', iconIds: ['ball'], soundId: 'play_chirp' });
  });
});

describe('TC-05 Priority 90 結束後 15 秒互動冷卻（冷卻期間再 Poke 不延長）', () => {
  /** 以 BehaviorEngine 判定冷卻並交由 EconomyEngine 結算；有效互動再送回 BehaviorEngine 仲裁動畫。 */
  function interact(
    behavior: BehaviorRuntimeState,
    economy: EconomyState,
    command: EconomyCommand & BehaviorStimulus,
  ): { behavior: BehaviorEvaluation; economy: EconomyState; events: readonly GameEvent[]; inCooldown: boolean } {
    const inCooldown = isInNegativeCooldown(behavior, command.timestamp);
    const result = executeEconomyCommand(
      { ...economy, pet: { ...economy.pet, lastSimulatedAt: command.timestamp } },
      ECONOMY_TEST_CATALOG,
      command,
      TZ,
      { inNegativeCooldown: inCooldown },
    );
    const rejected = result.events.some((e) => e.type === 'CommandRejected');
    const evaluation = runBehavior(behavior, result.state.pet, command.timestamp, RNG, rejected ? [] : [command]);
    return { behavior: evaluation, economy: result.state, events: result.events, inCooldown };
  }

  function setup(): { behavior: BehaviorRuntimeState; economy: EconomyState; triggeredAt: number; cooldownEnd: number } {
    const economy = makeEconomyState({ lastSimulatedAt: NOON, needs: { hunger: 50, hydration: 50, mood: 50 } });
    const angry = pokeTimes(EMPTY, economy.pet, NOON, 4, 500, RNG);
    expect(angry.priority).toBe(90);
    const triggeredAt = NOON + 1500;
    const cooldownEnd = triggeredAt + 4000 + 15_000;
    expect(angry.state.negativeCooldownEndsAt).toBe(cooldownEnd);
    return { behavior: angry.state, economy, triggeredAt, cooldownEnd };
  }

  const mood = (s: EconomyState): number => s.pet.needs.mood;
  const coins = (s: EconomyState): number => s.pet.coins;

  it('(1) 15 秒冷卻內 PetCat 播放 pet 動畫但不增加 Mood／積分', () => {
    const { behavior, economy, triggeredAt } = setup();
    const t = triggeredAt + 4000 + 1000;
    const r = interact(behavior, economy, { type: 'PetCat', timestamp: t });
    expect(r.inCooldown).toBe(true);
    expect(mood(r.economy)).toBe(mood(economy));
    expect(coins(r.economy)).toBe(coins(economy));
    expect(r.behavior.decision.animationId).toBe('pet');
  });

  it('(2) 15 秒冷卻內 PlayWithPet 播放 play 動畫但不增加 Mood／積分', () => {
    const { behavior, economy, triggeredAt } = setup();
    const t = triggeredAt + 4000 + 14_999;
    const r = interact(behavior, economy, { type: 'PlayWithPet', timestamp: t });
    expect(r.inCooldown).toBe(true);
    expect(mood(r.economy)).toBe(mood(economy));
    expect(coins(r.economy)).toBe(coins(economy));
    expect(r.behavior.decision.animationId).toBe('play');
  });

  it('冷卻期間再 Poke 不延長冷卻時間', () => {
    const { behavior, economy, triggeredAt, cooldownEnd } = setup();
    const again = pokeTimes(behavior, economy.pet, triggeredAt + 6000, 5, 500, RNG);
    expect(again.state.negativeCooldownEndsAt).toBe(cooldownEnd);
    expect(isInNegativeCooldown(again.state, cooldownEnd)).toBe(false);
  });

  it('(3) 冷卻結束後 PetCat 恢復正常獎勵（Mood +3、積分 +5）', () => {
    const { behavior, economy, cooldownEnd } = setup();
    const r = interact(behavior, economy, { type: 'PetCat', timestamp: cooldownEnd });
    expect(r.inCooldown).toBe(false);
    expect(mood(r.economy)).toBe(mood(economy) + ECONOMY_CONSTANTS.INTERACTION_MOOD_GAIN);
    expect(coins(r.economy)).toBe(coins(economy) + ECONOMY_CONSTANTS.INTERACTION_COINS);
    expect(r.behavior.decision.animationId).toBe('pet');
  });

  it('(4) 冷卻結束後 PlayWithPet 恢復正常獎勵（Mood +3、積分 +5）', () => {
    const { behavior, economy, cooldownEnd } = setup();
    const r = interact(behavior, economy, { type: 'PlayWithPet', timestamp: cooldownEnd + 1 });
    expect(r.inCooldown).toBe(false);
    expect(mood(r.economy)).toBe(mood(economy) + ECONOMY_CONSTANTS.INTERACTION_MOOD_GAIN);
    expect(coins(r.economy)).toBe(coins(economy) + ECONOMY_CONSTANTS.INTERACTION_COINS);
    expect(r.behavior.decision.animationId).toBe('play');
  });

  it('(5) 冷卻期間 FeedPet／DrinkWater 不受互動冷卻限制，照常生效並播放 eat', () => {
    const { behavior, economy, triggeredAt } = setup();
    const t = triggeredAt + 4000 + 2000;
    const fed = interact(behavior, economy, { type: 'FeedPet', timestamp: t, itemId: 'free_basic_kibble' });
    expect(fed.inCooldown).toBe(true);
    expect(fed.economy.pet.needs.hunger).toBe(75);
    expect(fed.behavior.decision.animationId).toBe(
      fed.economy.pet.basePersonality.tsundere >= 70 ? 'sniff_and_turn_away' : 'eat',
    );
    const t2 = t + 3000;
    const drank = interact(fed.behavior.state, fed.economy, { type: 'DrinkWater', timestamp: t2 });
    expect(isInNegativeCooldown(fed.behavior.state, t2)).toBe(true);
    expect(drank.economy.pet.needs.hydration).toBe(Math.min(100, 50 - 2 + 32));
    expect(drank.behavior.decision).toMatchObject({ animationId: 'eat', soundId: 'drink_lap' });
  });
});

describe('TC-05 Q10-A／Q13-A：冷卻末期 TriggerLanding 重播 4 秒跨越原冷卻終點（PR #71 B-01）', () => {
  /**
   * 以觸發時刻 T 為 0ms：4 次 Poke 於 T 觸發 Priority 90 ➔ negativeCooldownEndsAt = T + 19000；
   * T + 18000（原 15s 冷卻僅剩 1 秒）高空掉落 ➔ 重播 4s 生氣動畫至 T + 22000。
   */
  const T = NOON;
  const COOLDOWN_END = T + 19_000;
  const LANDING_AT = T + 18_000;
  const REPLAY_END = T + 22_000;
  const BREEDS = V1_CONFIG.breeds;

  interface World {
    readonly behavior: BehaviorRuntimeState;
    readonly economy: EconomyState;
  }

  /** 完整記帳路徑：冷卻旗標取自 BehaviorEngine ➔ Economy 結算 ➔ Q2-A 有效互動判定 ➔ 記憶寫入與人格重算 ➔ 行為仲裁。 */
  function interact(world: World, type: 'PetCat' | 'PlayWithPet', t: number) {
    const inCooldown = isInNegativeCooldown(world.behavior, t);
    const command = { type, timestamp: t } as const;
    const executed = executeEconomyCommand(
      { ...world.economy, pet: { ...world.economy.pet, lastSimulatedAt: t } },
      ECONOMY_TEST_CATALOG,
      command,
      TZ,
      { inNegativeCooldown: inCooldown },
    );
    const memory = deriveMemoryInteraction(command, executed.events, { inNegativeCooldown: inCooldown });
    const pet = memory === null ? executed.state.pet : applyMemoryInteraction(executed.state.pet, memory, BREEDS, t, TZ);
    const evaluation = runBehavior(world.behavior, pet, t, RNG, [command]);
    return {
      inCooldown,
      memory,
      evaluation,
      world: { behavior: evaluation.state, economy: { ...executed.state, pet: evaluation.pet } } as World,
    };
  }

  function setup(): World {
    const economy = makeEconomyState({ lastSimulatedAt: T, needs: { hunger: 80, hydration: 80, mood: 50 } });
    const angry = pokeTimes(EMPTY, economy.pet, T, 4, 0, RNG);
    expect(angry.negativeTriggered).toBe('POKE');
    expect(angry.state.negativeCooldownEndsAt).toBe(COOLDOWN_END);
    // 冷卻末期（原 15s 冷卻僅剩 1 秒）高空掉落
    const landing = runBehavior(angry.state, economy.pet, LANDING_AT, RNG, [
      { type: 'TriggerLanding', timestamp: LANDING_AT, dropHeightRatio: 0.5 },
    ]);
    expect(landing.negativeTriggered).toBe('LANDING');
    expect(landing.priority).toBe(90);
    expect(landing.decision.animationId).toBe('turn_back_angry');
    expect(landing.startedAt).toBe(LANDING_AT);
    expect(landing.endsAt).toBe(REPLAY_END);
    return { behavior: landing.state, economy };
  }

  const today = (w: World) => w.economy.pet.memories.dailyBuckets['2026-12-01'];

  it('negativeCooldownEndsAt 維持原值（T + 19000）不延長；重播之 activeEndsAt（T + 22000）晚於原冷卻終點', () => {
    const w = setup();
    expect(w.behavior.negativeCooldownEndsAt).toBe(COOLDOWN_END);
    expect(w.behavior.activePriority).toBe(90);
    expect(w.behavior.activeEndsAt).toBe(REPLAY_END);
    expect(w.behavior.activeEndsAt!).toBeGreaterThan(w.behavior.negativeCooldownEndsAt!);
  });

  it('isInNegativeCooldown 嚴格小於邊界：(T+19000, T+22000) 及 T+19000 皆為 true，T+21999 為 true，T+22000 轉為 false', () => {
    const w = setup();
    expect(isInNegativeCooldown(w.behavior, COOLDOWN_END - 1)).toBe(true);
    expect(isInNegativeCooldown(w.behavior, COOLDOWN_END)).toBe(true);
    expect(isInNegativeCooldown(w.behavior, COOLDOWN_END + 1)).toBe(true);
    expect(isInNegativeCooldown(w.behavior, REPLAY_END - 1)).toBe(true);
    expect(isInNegativeCooldown(w.behavior, REPLAY_END)).toBe(false);
  });

  it('原冷卻結束後、重播動畫結束前：PetCat／PlayWithPet 不給 Mood、積分，且不寫入 dailyBuckets／totalPets／totalPlays', () => {
    const w0 = setup();
    const before = w0.economy.pet;
    const petted = interact(w0, 'PetCat', COOLDOWN_END);
    expect(petted.inCooldown).toBe(true);
    expect(petted.memory).toBeNull();
    const played = interact(petted.world, 'PlayWithPet', COOLDOWN_END + 1500);
    expect(played.inCooldown).toBe(true);
    expect(played.memory).toBeNull();
    const last = interact(played.world, 'PetCat', REPLAY_END - 1);
    expect(last.inCooldown).toBe(true);
    expect(last.memory).toBeNull();

    const after = last.world.economy.pet;
    expect(after.needs.mood).toBe(before.needs.mood);
    expect(after.coins).toBe(before.coins);
    expect(last.world.economy.dailyLimits.interactionCoinsEarned).toBe(0);
    expect(after.memories.dailyBuckets).toEqual({});
    expect(after.memories.totalPets).toBe(before.memories.totalPets);
    expect(after.memories.totalPlays).toBe(before.memories.totalPlays);
    expect(after.basePersonality).toEqual(before.basePersonality);
    // Q11-A：重播之 90 動畫不被互動中斷（互動動畫丟棄）
    expect(last.evaluation.decision.animationId).toBe('turn_back_angry');
    // 時間戳本身全程不延長
    expect(last.world.behavior.negativeCooldownEndsAt).toBe(COOLDOWN_END);
  });

  it('重播動畫結束後（t >= T+22000）：PetCat／PlayWithPet 恢復 Mood +3、積分 +5 並寫入人格記憶', () => {
    const w0 = setup();
    const before = w0.economy.pet;
    const petted = interact(w0, 'PetCat', REPLAY_END);
    expect(petted.inCooldown).toBe(false);
    expect(petted.memory).toEqual({ type: 'PetCat' });
    expect(petted.evaluation.decision.animationId).toBe('pet');
    const p1 = petted.world.economy.pet;
    expect(p1.needs.mood).toBe(before.needs.mood + ECONOMY_CONSTANTS.INTERACTION_MOOD_GAIN);
    expect(p1.coins).toBe(before.coins + ECONOMY_CONSTANTS.INTERACTION_COINS);
    expect(p1.memories.totalPets).toBe(before.memories.totalPets + 1);
    expect(today(petted.world)).toEqual({ pets: 1, plays: 0, wetFoods: 0, premiumFoods: 0, totalInteractions: 1 });

    const playAt = REPLAY_END + 3000;
    const played = interact(petted.world, 'PlayWithPet', playAt);
    expect(played.inCooldown).toBe(false);
    expect(played.memory).toEqual({ type: 'PlayWithPet' });
    expect(played.evaluation.decision.animationId).toBe('play');
    const p2 = played.world.economy.pet;
    expect(p2.needs.mood).toBe(p1.needs.mood + ECONOMY_CONSTANTS.INTERACTION_MOOD_GAIN);
    expect(p2.coins).toBe(p1.coins + ECONOMY_CONSTANTS.INTERACTION_COINS);
    expect(p2.memories.totalPlays).toBe(before.memories.totalPlays + 1);
    expect(today(played.world)).toEqual({ pets: 1, plays: 1, wetFoods: 0, premiumFoods: 0, totalInteractions: 2 });
  });
});

describe('TC-05 PetViewModel 嚴格剔除 interruptible 與 cooldownMs', () => {
  it('各優先級決策投影皆不含內部仲裁欄位', () => {
    const cases: [PetState, number, BehaviorStimulus[]][] = [
      [makeBehaviorPet({ health: 20 }), NOON, []],
      [makeBehaviorPet(), NOON, [{ type: 'TriggerLanding', timestamp: NOON, dropHeightRatio: 1 }]],
      [makeBehaviorPet(), at(1, 23, 30), []],
      [makeBehaviorPet({ needs: { mood: 10 } }), NOON, []],
      [makeBehaviorPet(), NOON, [stimulus('PlayWithPet', NOON)]],
      [makeBehaviorPet(), NOON, []],
    ];
    for (const [pet, t, stimuli] of cases) {
      const r = runBehavior(EMPTY, pet, t, RNG, stimuli);
      const vm = projectPetViewModel(r.pet, r.decision, t);
      expect(Object.keys(vm.behavior).sort()).toEqual(['animationId', 'durationMs', 'iconIds', 'soundId', 'tailState']);
      expect(JSON.stringify(vm)).not.toMatch(/interruptible|cooldownMs/);
      expect(vm.display.isSleeping).toBe(r.decision.animationId === 'sleep');
    }
  });
});
