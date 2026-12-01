/**
 * TC-06（傲嬌干預與記憶計算）— Master PRD v2.1.31 §8.E.2 TC-06、§3.2、§8.B.2；SPEC-04 設計 §2.1、§2.2；
 * PO 決策 S4-01 §1 決策 2、§4 Q1-A～Q4-A。
 *
 * 驗證：`tsundere >= 70` 餵免費乾糧依 45% 機率先撇頭（2,000 ms + sweat）再自動接續 eat（3,000 ms）；
 * 最近 7 天互動佔 70% 與第 8～30 天 30% 之人格公式；無有效歷史回歸 breedBase；
 * MVP 4 款 QuirkModifiers 加法與乘法修正（先加後乘）及 `[0.05, 0.95]` Clamp；`discoveredQuirks` 揭露。
 */
import { describe, expect, it } from 'vitest';
import type { BasePersonality } from '../../packages/contracts/src/index';
import {
  MVP_QUIRK_DEFINITIONS,
  applyMemoryInteraction,
  applyQuirkModifiers,
  calculateMemoryPersonality,
  combineQuirkModifiers,
  createBehaviorRuntimeState,
  createSeededRandom,
  recalculatePetPersonality,
  resolveBreedBase,
} from '../../packages/game-core/src/index';
import { V1_CONFIG } from '../../packages/game-core/test/helpers';
import { sequenceRng } from '../../packages/game-core/test/helpers';
import { at, bucket, constantRng, makeBehaviorPet, runBehavior } from '../../packages/game-core/test/behavior-helpers';

const TZ = 480;
const EMPTY = createBehaviorRuntimeState();
const NOON = at(1, 12);
const KIBBLE = 'free_basic_kibble';
const feed = (t: number, itemId = KIBBLE) => ({ type: 'FeedPet' as const, timestamp: t, itemId });

describe('TC-06 傲嬌先拒後吃（tsundere >= 70 餵 free_basic_kibble，45% 機率）', () => {
  const tsundere = makeBehaviorPet({ basePersonality: { tsundere: 70 } });

  it('擲骰 < 0.45 ➔ sniff_and_turn_away（2,000 ms、neutral、sweat）➔ 2 秒後自動接續 eat（3,000 ms）', () => {
    const sniff = runBehavior(EMPTY, tsundere, NOON, sequenceRng([0.4499]), [feed(NOON)]);
    expect(sniff.variant).toBe('TSUNDERE_SNIFF');
    expect(sniff.decision).toMatchObject({
      animationId: 'sniff_and_turn_away',
      tailState: 'neutral',
      iconIds: ['sweat'],
      soundId: null,
      durationMs: 2000,
    });
    const still = runBehavior(sniff.state, tsundere, NOON + 1999, constantRng(0.99));
    expect(still.decision.animationId).toBe('sniff_and_turn_away');
    const eat = runBehavior(still.state, tsundere, NOON + 2000, constantRng(0.99));
    expect(eat.decision).toMatchObject({ animationId: 'eat', soundId: 'eat_crunch', durationMs: 3000 });
    expect(eat.startedAt).toBe(NOON + 2000);
    expect(eat.endsAt).toBe(NOON + 5000);
    expect(eat.events).toEqual([{ type: 'BehaviorDecided', timestamp: NOON + 2000, decision: eat.decision }]);
  });

  it('擲骰 >= 0.45 ➔ 直接 eat', () => {
    const r = runBehavior(EMPTY, tsundere, NOON, sequenceRng([0.45]), [feed(NOON)]);
    expect(r.variant).toBe('FEED');
    expect(r.decision.animationId).toBe('eat');
  });

  it('tsundere 69、主食罐、零食、DrinkWater 一律直接進食且不消耗亂數', () => {
    const rng = sequenceRng([]);
    const low = makeBehaviorPet({ basePersonality: { tsundere: 69 } });
    expect(runBehavior(EMPTY, low, NOON, rng, [feed(NOON)]).decision.animationId).toBe('eat');
    expect(runBehavior(EMPTY, tsundere, NOON, rng, [feed(NOON, 'shop_chicken_can')]).decision.animationId).toBe('eat');
    expect(runBehavior(EMPTY, tsundere, NOON, rng, [feed(NOON, 'shop_freeze_dried')]).decision.animationId).toBe('eat');
    expect(runBehavior(EMPTY, tsundere, NOON, rng, [{ type: 'DrinkWater', timestamp: NOON }]).decision.soundId).toBe('drink_lap');
    expect(rng.consumed).toBe(0);
  });

  it('固定種子 20,000 次：撇頭比例落於 45% ± 1.5%', () => {
    const rng = createSeededRandom('tc-06-tsundere');
    let sniffs = 0;
    const trials = 20_000;
    for (let i = 0; i < trials; i += 1) {
      if (runBehavior(EMPTY, tsundere, NOON, rng, [feed(NOON)]).variant === 'TSUNDERE_SNIFF') sniffs += 1;
    }
    expect(Math.abs(sniffs / trials - 0.45)).toBeLessThan(0.015);
  });

  it('決策 2：撇頭被 Priority 100 中斷時不接續 eat，且行為引擎絕不回滾已生效之數值', () => {
    const sniff = runBehavior(EMPTY, tsundere, NOON, sequenceRng([0]), [feed(NOON)]);
    const weak = makeBehaviorPet({ basePersonality: { tsundere: 70 }, health: 20 });
    const critical = runBehavior(sniff.state, weak, NOON + 1000, constantRng(0.99));
    expect(critical.decision.animationId).toBe('crouch_alert');
    expect(critical.state.pendingFollowUp).toBeNull();
    expect(critical.pet).toBe(weak);
    const later = runBehavior(critical.state, makeBehaviorPet({ basePersonality: { tsundere: 70 } }), NOON + 2500, constantRng(0.99));
    expect(later.decision.animationId).not.toBe('eat');
  });
});

describe('TC-06 30 日人格：最近 7 天 70% ＋ 第 8～30 天 30%', () => {
  const BASE: BasePersonality = { affection: 60, laziness: 50, tsundere: 50, curiosity: 80 };
  const NOW = at(31, 12);

  it('affection：僅最近 7 天達標 ➔ memory 70；僅第 8～30 天達標 ➔ memory 30', () => {
    const recent = calculateMemoryPersonality(BASE, { '2026-12-31': bucket({ pets: 21, feeds: 7, wetFoods: 7 }) }, NOW, TZ);
    expect(recent.memoryScores.affection).toBeCloseTo(70, 10);
    expect(recent.personality.affection).toBe(Math.round(60 * 0.6 + 70 * 0.4));
    const prior = calculateMemoryPersonality(BASE, { '2026-12-24': bucket({ pets: 69, feeds: 23, wetFoods: 23 }) }, NOW, TZ);
    expect(prior.memoryScores.affection).toBeCloseTo(30, 10);
    expect(prior.personality.affection).toBe(Math.round(60 * 0.6 + 30 * 0.4));
  });

  it('curiosity：plays7d = 7（r7 0.5）＋ plays23d = 23（r23 0.5）➔ memory 50', () => {
    const r = calculateMemoryPersonality(
      BASE,
      { '2026-12-28': bucket({ plays: 7 }), '2026-12-10': bucket({ plays: 23 }) },
      NOW,
      TZ,
    );
    expect(r.memoryScores.curiosity).toBeCloseTo(50, 10);
    expect(r.personality.curiosity).toBe(Math.round(80 * 0.6 + 50 * 0.4));
  });

  it('laziness：interactions7d <= 3 ➔ 100；>= 14 ➔ 20；中間線性插值', () => {
    const score = (n: number) =>
      calculateMemoryPersonality(BASE, { '2026-12-31': bucket({ pets: n }), '2026-12-02': bucket({ pets: 1 }) }, NOW, TZ).memoryScores
        .laziness;
    expect(score(0)).toBe(100);
    expect(score(3)).toBe(100);
    expect(score(14)).toBe(20);
    expect(score(20)).toBe(20);
    expect(score(9)).toBeCloseTo(100 - (6 / 11) * 80, 10);
  });

  it('tsundere：interactions7d < 3 ➔ 90；否則 60 - min(1, premiumFood7d / 7) * 50', () => {
    const score = (fields: Parameters<typeof bucket>[0]) =>
      calculateMemoryPersonality(BASE, { '2026-12-31': bucket(fields) }, NOW, TZ).memoryScores.tsundere;
    expect(score({ pets: 2 })).toBe(90);
    expect(score({ pets: 3 })).toBe(60);
    expect(score({ feeds: 3, premiumFoods: 3, wetFoods: 1 })).toBeCloseTo(60 - (3 / 7) * 50, 10);
    expect(score({ feeds: 10, premiumFoods: 10 })).toBeCloseTo(10, 10);
  });

  it('無有效歷史 ➔ 四維度精確回歸 breedBase（round(b*0.6 + b*0.4) = b）', () => {
    const pet = makeBehaviorPet({ basePersonality: { affection: 0, laziness: 0, tsundere: 0, curiosity: 0 } });
    const next = recalculatePetPersonality(pet, V1_CONFIG.breeds, NOW, TZ);
    expect(next.basePersonality).toEqual(resolveBreedBase(pet, V1_CONFIG.breeds));
    for (const b of [0, 1, 37, 50, 63, 99, 100]) {
      const r = calculateMemoryPersonality({ affection: b, laziness: b, tsundere: b, curiosity: b }, {}, NOW, TZ);
      expect(r.personality).toEqual({ affection: b, laziness: b, tsundere: b, curiosity: b });
    }
  });

  it('滾動：同一筆互動於第 7 天屬 70% 權重、第 8 天起改屬 30% 權重、第 31 天起清理並回歸', () => {
    let pet = makeBehaviorPet();
    for (let i = 0; i < 14; i += 1) pet = applyMemoryInteraction(pet, { type: 'PlayWithPet' }, V1_CONFIG.breeds, at(1, 12), TZ);
    const breed = resolveBreedBase(pet, V1_CONFIG.breeds);
    const day7 = recalculatePetPersonality(pet, V1_CONFIG.breeds, at(7, 12), TZ);
    expect(day7.basePersonality.curiosity).toBe(Math.round(breed.curiosity * 0.6 + 70 * 0.4));
    const day8 = recalculatePetPersonality(pet, V1_CONFIG.breeds, at(8, 12), TZ);
    expect(day8.basePersonality.curiosity).toBe(Math.round(breed.curiosity * 0.6 + (14 / 46) * 0.3 * 100 * 0.4));
    const day31 = recalculatePetPersonality(pet, V1_CONFIG.breeds, at(31, 12), TZ);
    expect(day31.memories.dailyBuckets).toEqual({});
    expect(day31.basePersonality.curiosity).toBe(breed.curiosity);
  });
});

describe('TC-06 MVP 4 款 QuirkModifiers 加法／乘法修正與 [0.05, 0.95] Clamp', () => {
  it('cursor_hunter：點擊靠近基礎 20% + 30 個百分點 = 50%', () => {
    const r = applyQuirkModifiers(0.2, ['cursor_hunter'], 'cursor_approach');
    expect(r.probability).toBeCloseTo(0.5, 12);
    expect(r.appliedQuirks).toEqual(['cursor_hunter']);
  });

  it('shy_observer：漫步靠近中央機率 −15 個百分點', () => {
    expect(applyQuirkModifiers(0.5, ['shy_observer'], 'idle_center_approach').probability).toBeCloseTo(0.35, 12);
  });

  it('sun_bather：日間臥息權重 × 1.3（laziness 50 ➔ 0.55 × 1.3 = 0.715）', () => {
    expect(applyQuirkModifiers(0.3 + 50 * 0.005, ['sun_bather'], 'idle_rest_pose').probability).toBeCloseTo(0.715, 12);
  });

  it('treat_lover：親近互動動作權重 × 1.25', () => {
    expect(applyQuirkModifiers(0.6, ['treat_lover'], 'idle_affectionate_action').probability).toBeCloseTo(0.75, 12);
  });

  it('先套用全部加法、再套用全部乘法（與輸入順序無關）', () => {
    const { sun_bather, cursor_hunter, treat_lover, shy_observer } = MVP_QUIRK_DEFINITIONS;
    expect(combineQuirkModifiers(0.3, [sun_bather, cursor_hunter])).toBeCloseTo((0.3 + 0.3) * 1.3, 12);
    expect(combineQuirkModifiers(0.3, [cursor_hunter, sun_bather])).toBeCloseTo((0.3 + 0.3) * 1.3, 12);
    expect(combineQuirkModifiers(0.3, [treat_lover, shy_observer])).toBeCloseTo((0.3 - 0.15) * 1.25, 12);
    expect(combineQuirkModifiers(0.3, [sun_bather, treat_lover, cursor_hunter, shy_observer])).toBeCloseTo(
      (0.3 + 0.3 - 0.15) * 1.3 * 1.25,
      12,
    );
  });

  it('Clamp 上限 0.95 與下限 0.05', () => {
    expect(applyQuirkModifiers(0.9, ['cursor_hunter'], 'cursor_approach').probability).toBe(0.95);
    expect(applyQuirkModifiers(0.1, ['shy_observer'], 'idle_center_approach').probability).toBe(0.05);
    expect(applyQuirkModifiers(0.8, ['sun_bather'], 'idle_rest_pose').probability).toBe(0.95);
    expect(applyQuirkModifiers(0.03, ['treat_lover'], 'idle_affectionate_action').probability).toBe(0.05);
  });

  it('Quirk 絕不修改 BasePersonality、需求、健康或積分', () => {
    const pet = makeBehaviorPet({ basePersonality: { laziness: 50 }, needs: { mood: 70 }, quirks: ['sun_bather'] });
    const r = runBehavior(EMPTY, pet, NOON, sequenceRng([0.7, 0]));
    expect(r.pet.basePersonality).toEqual(pet.basePersonality);
    expect(r.pet.needs).toEqual(pet.needs);
    expect(r.pet.health).toBe(pet.health);
    expect(r.pet.coins).toBe(pet.coins);
  });
});

describe('TC-06 discoveredQuirks 揭露（Q4-A：參與擲骰且命中受影響行為）', () => {
  it('sun_bather 參與日間臥息擲骰並命中 ➔ 揭露；未命中不揭露；已揭露不重複', () => {
    const pet = makeBehaviorPet({ basePersonality: { laziness: 50 }, needs: { mood: 70 }, quirks: ['sun_bather', 'cursor_hunter'] });
    // 0.6：無 Quirk 時（0.55）為 walk，有 sun_bather（0.715）命中臥息
    const hit = runBehavior(EMPTY, pet, NOON, sequenceRng([0.6, 0]));
    expect(hit.decision.animationId).toBe('cat_loaf');
    expect(hit.pet.discoveredQuirks).toEqual(['sun_bather']);
    const again = runBehavior(EMPTY, hit.pet, NOON, sequenceRng([0.6, 0]));
    expect(again.pet).toBe(hit.pet);
    const miss = runBehavior(EMPTY, pet, NOON, sequenceRng([0.8, 0]));
    expect(miss.pet.discoveredQuirks).toBeUndefined();
  });
});
