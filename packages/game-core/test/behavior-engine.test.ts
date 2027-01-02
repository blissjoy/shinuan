/**
 * SHINUAN-S4-01 BehaviorEngine 單元測試（Master PRD v2.1.31 §8.B.1、§8.B.2；SPEC-04 設計 §2.3；PO 決策 Q4-A～Q8-A）。
 *
 * 補足 TC-05／TC-06 以外之邊界：Q7-A 待機抽樣與亂數順序、sun_bather 日間整合與揭露、Q8-A 對應表、
 * 執行期狀態不可變、時鐘倒退與 Fail-Closed 守衛，以及 PO 決策 S4-01 §5 Q9-A～Q13-A 之定案邊界。
 */
import { describe, expect, it } from 'vitest';
import {
  BEHAVIOR_CONSTANTS,
  BehaviorEngine,
  BehaviorEngineError,
  NEGATIVE_REACTION_DECISION,
  SLEEP_MODE_DECISION,
  createBehaviorRuntimeState,
  createSeededRandom,
  getModerateReminderCooldownRemainingMs,
  getNegativeCooldownRemainingMs,
  isInNegativeCooldown,
  isSleepPeriod,
  toBehaviorStimulus,
} from '../src/index';
import { sequenceRng } from './helpers';
import { at, constantRng, makeBehaviorPet, pokeTimes, runBehavior } from './behavior-helpers';

const EMPTY = createBehaviorRuntimeState();

describe('常數與 Q8-A 對應表', () => {
  it('PRD §8.B.1／§8.B.2 原文數值', () => {
    expect(BEHAVIOR_CONSTANTS).toMatchObject({
      POKE_WINDOW_MS: 10_000,
      POKE_TRIGGER_MIN_EXCLUSIVE: 3,
      LANDING_DROP_HEIGHT_RATIO_MIN_EXCLUSIVE: 0.25,
      NEGATIVE_REACTION_DURATION_MS: 4_000,
      NEGATIVE_COOLDOWN_MS: 15_000,
      MODERATE_REMINDER_DURATION_MS: 5_000,
      MODERATE_REMINDER_COOLDOWN_MS: 60_000,
      INTERACTION_DURATION_PET_MS: 1_500,
      INTERACTION_DURATION_EAT_MS: 2_000,
      INTERACTION_DURATION_WATER_MS: 2_000,
      INTERACTION_DURATION_PLAY_MS: 2_000,
      TSUNDERE_THRESHOLD: 70,
      TSUNDERE_SNIFF_PROBABILITY: 0.45,
      TSUNDERE_SNIFF_DURATION_MS: 2_000,
      IDLE_REST_BASE_PROBABILITY: 0.3,
      IDLE_REST_PROBABILITY_PER_LAZINESS: 0.005,
      IDLE_MIN_DURATION_MS: 4_000,
      IDLE_MAX_DURATION_MS: 8_000,
    });
  });

  it('interruptible／cooldownMs：100/90/40 = false、80/60/10 = true；90 = 15000、60 = 60000、其餘 0', () => {
    const pet = makeBehaviorPet();
    const day = at(1, 12);
    const idle = runBehavior(EMPTY, pet, day, constantRng(0.99));
    expect(idle.decision).toMatchObject({ interruptible: true, cooldownMs: 0 });
    const reminder = runBehavior(EMPTY, makeBehaviorPet({ needs: { hunger: 30 } }), day, constantRng(0.5));
    expect(reminder.decision).toMatchObject({ interruptible: true, cooldownMs: 60_000 });
    expect(SLEEP_MODE_DECISION).toMatchObject({ interruptible: true, cooldownMs: 0 });
    expect(NEGATIVE_REACTION_DECISION).toMatchObject({ interruptible: false, cooldownMs: 15_000, durationMs: 4_000 });
    const pet40 = runBehavior(EMPTY, pet, day, constantRng(0.5), [{ type: 'PetCat', timestamp: day }]);
    expect(pet40.decision).toMatchObject({ interruptible: false, cooldownMs: 0 });
    const critical = runBehavior(EMPTY, makeBehaviorPet({ health: 20 }), day, constantRng(0.5));
    expect(critical.decision).toMatchObject({ interruptible: false, cooldownMs: 0 });
  });
});

describe('時段判定（注入時區）', () => {
  it('台北 23:00:00.000 起至 07:00:00.000 前為睡眠時段', () => {
    expect(isSleepPeriod(at(1, 22, 59, 59, 999), 480)).toBe(false);
    expect(isSleepPeriod(at(1, 23), 480)).toBe(true);
    expect(isSleepPeriod(at(2, 6, 59, 59, 999), 480)).toBe(true);
    expect(isSleepPeriod(at(2, 7), 480)).toBe(false);
  });
});

describe('Q7-A：Priority 10 待機抽樣', () => {
  const day = at(1, 12);

  it('臥息機率 30% + laziness*0.5%：laziness 50 ➔ 0.55（嚴格小於命中）', () => {
    const pet = makeBehaviorPet({ basePersonality: { laziness: 50 }, needs: { mood: 70 } });
    expect(runBehavior(EMPTY, pet, day, sequenceRng([0.549, 0])).decision.animationId).toBe('cat_loaf');
    expect(runBehavior(EMPTY, pet, day, sequenceRng([0.55, 0])).decision.animationId).toBe('walk');
  });

  it('mood >= 80 命中臥息：第二次擲骰 < 0.5 ➔ cat_loaf，>= 0.5 ➔ side_sleep；mood < 80 不擲第二次', () => {
    const pet = makeBehaviorPet({ basePersonality: { laziness: 50 }, needs: { mood: 80 } });
    expect(runBehavior(EMPTY, pet, day, sequenceRng([0.1, 0.49, 0])).variant).toBe('IDLE_CAT_LOAF');
    const side = runBehavior(EMPTY, pet, day, sequenceRng([0.1, 0.5, 0]));
    expect(side.decision).toMatchObject({ animationId: 'side_sleep', tailState: 'neutral', iconIds: [], soundId: null });
    const low = sequenceRng([0.1, 0]);
    expect(runBehavior(EMPTY, makeBehaviorPet({ needs: { mood: 79.9 } }), day, low).variant).toBe('IDLE_CAT_LOAF');
    expect(low.consumed).toBe(2);
  });

  it('walk 為 question_mark 尾；持續時間為 [4000, 8000] 均勻整數', () => {
    const pet = makeBehaviorPet({ basePersonality: { laziness: 0 } });
    const min = runBehavior(EMPTY, pet, day, sequenceRng([0.95, 0]));
    expect(min.decision).toMatchObject({ animationId: 'walk', tailState: 'question_mark', durationMs: 4000 });
    const max = runBehavior(EMPTY, pet, day, sequenceRng([0.95, 0.999999999]));
    expect(max.decision.durationMs).toBe(8000);
    expect(max.endsAt).toBe(day + 8000);
  });

  it('待機播放期間不重抽；到期後重新抽樣', () => {
    const pet = makeBehaviorPet();
    const rng = constantRng(0.99);
    const first = runBehavior(EMPTY, pet, day, rng);
    const callsAfterFirst = rng.calls;
    const mid = runBehavior(first.state, pet, day + 1000, rng);
    expect(mid.changed).toBe(false);
    expect(rng.calls).toBe(callsAfterFirst);
    const after = runBehavior(mid.state, pet, first.endsAt!, rng);
    expect(after.changed).toBe(true);
  });
});

describe('Q4-A：sun_bather 日間整合與揭露', () => {
  const day = at(1, 12);

  it('日間臥息機率乘以 1.3（laziness 50 ➔ 0.715）並於命中臥息時揭露', () => {
    const pet = makeBehaviorPet({ basePersonality: { laziness: 50 }, needs: { mood: 70 }, quirks: ['sun_bather'] });
    const hit = runBehavior(EMPTY, pet, day, sequenceRng([0.7, 0]));
    expect(hit.variant).toBe('IDLE_CAT_LOAF');
    expect(hit.pet.discoveredQuirks).toEqual(['sun_bather']);
    const miss = runBehavior(EMPTY, pet, day, sequenceRng([0.72, 0]));
    expect(miss.variant).toBe('IDLE_WALK');
    expect(miss.pet).toBe(pet);
  });

  it('未持有 sun_bather 之寵物命中臥息不揭露任何 Quirk', () => {
    const pet = makeBehaviorPet({ basePersonality: { laziness: 50 }, quirks: ['cursor_hunter'] });
    const r = runBehavior(EMPTY, pet, day, sequenceRng([0.1, 0.1, 0]));
    expect(r.pet).toBe(pet);
    expect(r.pet.discoveredQuirks).toBeUndefined();
  });

  it('laziness 100 ＋ sun_bather：0.8 × 1.3 = 1.04 ➔ Clamp 0.95', () => {
    const pet = makeBehaviorPet({ basePersonality: { laziness: 100 }, needs: { mood: 70 }, quirks: ['sun_bather'] });
    expect(runBehavior(EMPTY, pet, day, sequenceRng([0.9499, 0])).variant).toBe('IDLE_CAT_LOAF');
    expect(runBehavior(EMPTY, pet, day, sequenceRng([0.95, 0])).variant).toBe('IDLE_WALK');
  });
});

describe('執行期狀態與輸出', () => {
  it('BehaviorDecidedEvent 只在開始新決策時產出；狀態與輸出凍結、不修改輸入', () => {
    const pet = makeBehaviorPet({ needs: { hunger: 30 } });
    const t = at(1, 12);
    const snapshot = JSON.stringify(pet);
    const r1 = runBehavior(EMPTY, pet, t, constantRng(0.5));
    expect(r1.events).toEqual([{ type: 'BehaviorDecided', timestamp: t, decision: r1.decision }]);
    const r2 = runBehavior(r1.state, pet, t + 1000, constantRng(0.5));
    expect(r2.changed).toBe(false);
    expect(r2.events).toEqual([]);
    expect(Object.isFrozen(r1.state)).toBe(true);
    expect(Object.isFrozen(r1.decision)).toBe(true);
    expect(JSON.stringify(pet)).toBe(snapshot);
    expect(JSON.stringify(EMPTY)).toBe(JSON.stringify(createBehaviorRuntimeState()));
  });

  it('Priority 60 冷卻剩餘時間查詢', () => {
    const t = at(1, 12);
    const r = runBehavior(EMPTY, makeBehaviorPet({ needs: { mood: 40 } }), t, constantRng(0.5));
    expect(r.decision.iconIds).toEqual(['ball']);
    expect(getModerateReminderCooldownRemainingMs(r.state, t + 10_000)).toBe(50_000);
    expect(getModerateReminderCooldownRemainingMs(r.state, t + 70_000)).toBe(0);
  });

  it('BehaviorEngine 薄包裝與 reset（決策 1：不進存檔、重啟安全初始態）', () => {
    const engine = new BehaviorEngine({ rng: createSeededRandom('behavior-wrapper') });
    const pet = makeBehaviorPet();
    const t = at(1, 12);
    for (let i = 0; i < 4; i += 1) engine.evaluate(pet, t + i, 480, [{ type: 'PokePet', timestamp: t + i }]);
    expect(engine.isInNegativeCooldown(t + 10_000)).toBe(true);
    engine.reset();
    expect(engine.state).toEqual(createBehaviorRuntimeState());
    expect(engine.isInNegativeCooldown(t + 10_000)).toBe(false);
  });

  it('toBehaviorStimulus：遭拒之互動不轉入；非行為指令回傳 null', () => {
    const t = at(1, 12);
    expect(toBehaviorStimulus({ type: 'PetCat', timestamp: t } as never, [])).toEqual({ type: 'PetCat', timestamp: t });
    expect(
      toBehaviorStimulus({ type: 'FeedPet', timestamp: t, itemId: 'x' } as never, [
        { type: 'CommandRejected', timestamp: t, commandType: 'FeedPet', reason: 'ITEM_NOT_FOUND' },
      ]),
    ).toBeNull();
    expect(toBehaviorStimulus({ type: 'OpenShop', timestamp: t } as never, [])).toBeNull();
    expect(toBehaviorStimulus({ type: 'PokePet', timestamp: t } as never)).toEqual({ type: 'PokePet', timestamp: t });
  });
});

describe('Fail-Closed 守衛', () => {
  const pet = makeBehaviorPet();
  const t = at(1, 12);

  it('時鐘倒退、刺激時間戳不同 Tick、非法刺激、非法亂數、非法時區', () => {
    const r = runBehavior(EMPTY, pet, t, constantRng(0.5));
    expect(() => runBehavior(r.state, pet, t - 1, constantRng(0.5))).toThrow(BehaviorEngineError);
    expect(() => runBehavior(EMPTY, pet, t, constantRng(0.5), [{ type: 'PetCat', timestamp: t - 1 }])).toThrow(BehaviorEngineError);
    expect(() => runBehavior(EMPTY, pet, t, constantRng(0.5), [{ type: 'OpenShop', timestamp: t } as never])).toThrow(
      BehaviorEngineError,
    );
    expect(() =>
      runBehavior(EMPTY, pet, t, constantRng(0.5), [{ type: 'TriggerLanding', timestamp: t, dropHeightRatio: Number.NaN }]),
    ).toThrow(BehaviorEngineError);
    expect(() => runBehavior(EMPTY, pet, t, constantRng(1))).toThrow(BehaviorEngineError);
    expect(() => new BehaviorEngine({ rng: {} as never })).toThrow(BehaviorEngineError);
    expect(() => isSleepPeriod(t, 1441)).toThrow(BehaviorEngineError);
    expect(() => runBehavior(EMPTY, { ...pet, health: 5 }, t, constantRng(0.5))).toThrow(BehaviorEngineError);
  });
});

describe('PO 決策 S4-01 §5 Q9-A～Q13-A 定案邊界', () => {
  const day = at(1, 12);

  it('Q9-A：Priority 100／80 durationMs = 0（條件持續型）', () => {
    expect(BEHAVIOR_CONSTANTS.CONDITION_HELD_DURATION_MS).toBe(0);
    expect(runBehavior(EMPTY, makeBehaviorPet({ health: 20 }), day, constantRng(0.5)).decision.durationMs).toBe(0);
    const night = runBehavior(EMPTY, makeBehaviorPet(), at(1, 23, 30), constantRng(0.5));
    expect(night.decision.durationMs).toBe(0);
    expect(night.endsAt).toBeNull();
  });

  it('Q10-A：90 動畫 4 秒期間亦屬互動無效期', () => {
    const r = pokeTimes(EMPTY, makeBehaviorPet(), day, 4, 0, constantRng(0.5));
    expect(isInNegativeCooldown(r.state, day + 1000)).toBe(true);
    expect(getNegativeCooldownRemainingMs(r.state, day + 1000)).toBe(18_000);
    expect(isInNegativeCooldown(r.state, day + 18_999)).toBe(true);
    expect(isInNegativeCooldown(r.state, day + 19_000)).toBe(false);
  });

  it('Q10-A／Q13-A 邊界：冷卻末期 Landing 重播 4s 超出 negativeCooldownEndsAt 時，時間戳不延長但動畫結束前仍封鎖互動獎勵', () => {
    const pet = makeBehaviorPet();
    const angry = pokeTimes(EMPTY, pet, day, 4, 0, constantRng(0.5));
    const cooldownEnd = day + 19_000;
    expect(angry.state.negativeCooldownEndsAt).toBe(cooldownEnd);
    // 冷卻剩 1 秒時高空掉落：重播 4s 動畫至 cooldownEnd + 3000
    const t = cooldownEnd - 1000;
    const landing = runBehavior(angry.state, pet, t, constantRng(0.99), [{ type: 'TriggerLanding', timestamp: t, dropHeightRatio: 0.5 }]);
    expect(landing.variant).toBe('LANDING');
    expect(landing.state.activePriority).toBe(90);
    expect(landing.state.activeEndsAt).toBe(cooldownEnd + 3000);
    // negativeCooldownEndsAt 時間戳本身不延長／不重設
    expect(landing.state.negativeCooldownEndsAt).toBe(cooldownEnd);
    expect(getNegativeCooldownRemainingMs(landing.state, cooldownEnd)).toBe(0);
    // 原冷卻結束後、重播動畫結束前：仍封鎖 PetCat／PlayWithPet 獎勵
    const afterCooldown = runBehavior(landing.state, pet, cooldownEnd + 1000, constantRng(0.99));
    expect(afterCooldown.decision.animationId).toBe('turn_back_angry');
    expect(isInNegativeCooldown(afterCooldown.state, cooldownEnd)).toBe(true);
    expect(isInNegativeCooldown(afterCooldown.state, cooldownEnd + 2999)).toBe(true);
    // 實際無獎勵上界 = max(activeEndsAt, negativeCooldownEndsAt)
    expect(isInNegativeCooldown(afterCooldown.state, cooldownEnd + 3000)).toBe(false);
    // 動畫結束後重新仲裁：不再處於互動無效期，且不產生新冷卻
    const done = runBehavior(afterCooldown.state, pet, cooldownEnd + 3000, constantRng(0.99));
    expect(done.category).not.toBe('NEGATIVE_REACTION');
    expect(isInNegativeCooldown(done.state, cooldownEnd + 3000)).toBe(false);
    expect(done.state.negativeCooldownEndsAt).toBe(cooldownEnd);
    // 冷卻末期之 Poke 於動畫期間不記錄
    const poked = runBehavior(landing.state, pet, cooldownEnd + 500, constantRng(0.99), [{ type: 'PokePet', timestamp: cooldownEnd + 500 }]);
    expect(poked.state.pokeTimestampsMs).toEqual([]);
  });

  it('Q11-A：90 進行中之 40 互動動畫丟棄（不排隊）；進行中之 40 不被新 40 重新開始', () => {
    const pet = makeBehaviorPet();
    const angry = pokeTimes(EMPTY, pet, day, 4, 0, constantRng(0.5));
    const blocked = runBehavior(angry.state, pet, day + 1000, constantRng(0.5), [{ type: 'PetCat', timestamp: day + 1000 }]);
    expect(blocked.decision.animationId).toBe('turn_back_angry');
    const after = runBehavior(blocked.state, pet, day + 4000, constantRng(0.99));
    expect(after.category).not.toBe('PLAYER_INTERACTION');

    const petting = runBehavior(EMPTY, pet, day, constantRng(0.5), [{ type: 'PetCat', timestamp: day }]);
    const again = runBehavior(petting.state, pet, day + 1000, constantRng(0.5), [{ type: 'PlayWithPet', timestamp: day + 1000 }]);
    expect(again.decision.animationId).toBe('pet');
    expect(again.endsAt).toBe(day + 1500);
  });

  it('Q12-A：100 期間第 4 次 Poke 仍觸發記帳（冷卻起算），動畫由 100 顯示；90 被 100 中斷冷卻不重算', () => {
    const weak = makeBehaviorPet({ needs: { hunger: 10 } });
    const r = pokeTimes(EMPTY, weak, day, 4, 0, constantRng(0.5));
    expect(r.negativeTriggered).toBe('POKE');
    expect(r.decision.animationId).toBe('crouch_alert');
    expect(r.state.negativeCooldownEndsAt).toBe(day + 19_000);

    const angry = pokeTimes(EMPTY, makeBehaviorPet(), day, 4, 0, constantRng(0.5));
    const interrupted = runBehavior(angry.state, weak, day + 2000, constantRng(0.5));
    expect(interrupted.decision.animationId).toBe('crouch_alert');
    expect(interrupted.state.negativeCooldownEndsAt).toBe(day + 19_000);
  });

  it('Q13-A：90 動畫中之 Landing 重新播放 4 秒但不延長冷卻', () => {
    const pet = makeBehaviorPet();
    const angry = pokeTimes(EMPTY, pet, day, 4, 0, constantRng(0.5));
    const landing = runBehavior(angry.state, pet, day + 2000, constantRng(0.5), [
      { type: 'TriggerLanding', timestamp: day + 2000, dropHeightRatio: 0.5 },
    ]);
    expect(landing.variant).toBe('LANDING');
    expect(landing.endsAt).toBe(day + 6000);
    expect(landing.state.negativeCooldownEndsAt).toBe(day + 19_000);
  });
});
