/**
 * SHINUAN-S4-01 30 日滾動人格記憶單元測試（Master PRD v2.1.31 §3.2、§8.A.1；SPEC-04 設計 §2.1；PO 決策 Q1-A～Q3-A）。
 *
 * 涵蓋：視窗切分（含邊界日）、超過 30 日清理、Q1-A 欄位口徑、Q2-A 有效互動判定、Q3-A 各維度回歸 breedBase、
 * 四維度公式逐項、Fail-Closed 輸入守衛與不可變性。
 */
import { describe, expect, it } from 'vitest';
import type { GameEvent } from '@shinuan/contracts';
import {
  PERSONALITY_MEMORY_CONSTANTS,
  PersonalityEngineError,
  applyMemoryInteraction,
  calculateInitialBasePersonality,
  calculateMemoryPersonality,
  deriveMemoryInteraction,
  pruneDailyBuckets,
  recalculatePetPersonality,
  recordMemoryInteraction,
  resolveBreedBase,
  summarizeMemoryWindow,
} from '../src/index';
import { TZ_TAIPEI as TZ, at, bucket, makeBehaviorPet } from './behavior-helpers';
import { V1_CONFIG } from './helpers';

const BREEDS = V1_CONFIG.breeds;
const BASE = Object.freeze({ affection: 60, laziness: 50, tsundere: 50, curiosity: 80 });
/** 2026-12-31 12:00（台北）為「今日」。 */
const NOW = at(31, 12);

describe('常數與 PRD §3.2 原文一致', () => {
  it('視窗、權重與目標次數', () => {
    expect(PERSONALITY_MEMORY_CONSTANTS).toMatchObject({
      WINDOW_DAYS: 30,
      RECENT_DAYS: 7,
      BREED_BASE_WEIGHT: 0.6,
      MEMORY_WEIGHT: 0.4,
      RECENT_WEIGHT: 0.7,
      PRIOR_WEIGHT: 0.3,
      AFFECTION_PETS_TARGET_7D: 21,
      AFFECTION_PETS_TARGET_23D: 69,
      AFFECTION_WET_FOOD_TARGET_7D: 7,
      AFFECTION_WET_FOOD_TARGET_23D: 23,
      CURIOSITY_PLAYS_TARGET_7D: 14,
      CURIOSITY_PLAYS_TARGET_23D: 46,
      LAZINESS_LOW_INTERACTIONS: 3,
      LAZINESS_HIGH_INTERACTIONS: 14,
      TSUNDERE_NEGLECT_SCORE: 90,
      TSUNDERE_BASE_SCORE: 60,
      TSUNDERE_TREAT_REDUCTION: 50,
    });
    expect(Object.isFrozen(PERSONALITY_MEMORY_CONSTANTS)).toBe(true);
  });
});

describe('視窗切分與清理（依注入時區本地日期）', () => {
  it('today-6 屬 recent7Days、today-7 與 today-29 屬 prior23Days、today-30 與未來日期不計入', () => {
    const buckets = {
      '2026-12-31': bucket({ pets: 1 }),
      '2026-12-25': bucket({ pets: 2 }),
      '2026-12-24': bucket({ pets: 4 }),
      '2026-12-02': bucket({ pets: 8 }),
      '2026-12-01': bucket({ pets: 16 }),
      '2027-01-01': bucket({ pets: 32 }),
    };
    const w = summarizeMemoryWindow(buckets, NOW, TZ);
    expect(w.today).toBe('2026-12-31');
    expect(w.recent7Days.pets).toBe(3);
    expect(w.prior23Days.pets).toBe(12);
    expect(w.last30Days.pets).toBe(15);
  });

  it('本地日期依注入時區換算（UTC 16:30 = 台北隔日 00:30）', () => {
    const t = Date.UTC(2026, 11, 30, 16, 30);
    expect(summarizeMemoryWindow({ '2026-12-31': bucket({ plays: 1 }) }, t, TZ).recent7Days.plays).toBe(1);
    expect(summarizeMemoryWindow({ '2026-12-31': bucket({ plays: 1 }) }, t, 0).recent7Days.plays).toBe(0);
  });

  it('pruneDailyBuckets 只清除超過 30 日之鍵；無需清理時回傳原參考', () => {
    const keep = { '2026-12-02': bucket({ pets: 1 }), '2026-12-31': bucket({ pets: 1 }) };
    expect(pruneDailyBuckets(keep, NOW, TZ)).toBe(keep);
    const pruned = pruneDailyBuckets({ ...keep, '2026-12-01': bucket({ pets: 1 }), '2026-11-15': bucket({ plays: 1 }) }, NOW, TZ);
    expect(Object.keys(pruned)).toEqual(['2026-12-02', '2026-12-31']);
    expect(Object.isFrozen(pruned)).toBe(true);
  });

  it('feeds = Σ(totalInteractions − pets − plays)（Q1-A）', () => {
    const w = summarizeMemoryWindow({ '2026-12-31': bucket({ pets: 2, plays: 1, feeds: 4, wetFoods: 1, premiumFoods: 2 }) }, NOW, TZ);
    expect(w.recent7Days).toEqual({ pets: 2, plays: 1, wetFoods: 1, premiumFoods: 2, feeds: 4, totalInteractions: 7 });
  });
});

describe('Q3-A：各維度 30 日有效互動為 0 ➔ memoryScore = breedBase', () => {
  it('完全無歷史：四維度精確回歸 breedBase', () => {
    const r = calculateMemoryPersonality(BASE, {}, NOW, TZ);
    expect(r.personality).toEqual(BASE);
    expect(r.fallbackToBreedBase).toEqual({ affection: true, curiosity: true, laziness: true, tsundere: true });
  });

  it('只有 plays：affection 回歸 breedBase，curiosity／laziness／tsundere 依公式', () => {
    const r = calculateMemoryPersonality(BASE, { '2026-12-31': bucket({ plays: 14 }) }, NOW, TZ);
    expect(r.fallbackToBreedBase).toEqual({ affection: true, curiosity: false, laziness: false, tsundere: false });
    expect(r.personality.affection).toBe(60);
    // curiosity：r7 = 1 ➔ 70 ➔ round(48 + 28) = 76
    expect(r.personality.curiosity).toBe(76);
    // laziness：interactions7d = 14 ➔ 20 ➔ round(30 + 8) = 38
    expect(r.personality.laziness).toBe(38);
    // tsundere：interactions7d >= 3、premium 0 ➔ 60 ➔ round(30 + 24) = 54
    expect(r.personality.tsundere).toBe(54);
  });

  it('只有 kibble 餵食：affection（pets + wetFoods = 0）與 curiosity 回歸 breedBase', () => {
    const r = calculateMemoryPersonality(BASE, { '2026-12-31': bucket({ feeds: 2 }) }, NOW, TZ);
    expect(r.fallbackToBreedBase).toEqual({ affection: true, curiosity: true, laziness: false, tsundere: false });
    // laziness：interactions7d = 2 <= 3 ➔ 100 ➔ round(30 + 40) = 70；tsundere：< 3 ➔ 90 ➔ round(30 + 36) = 66
    expect(r.personality).toEqual({ affection: 60, curiosity: 80, laziness: 70, tsundere: 66 });
  });

  it('30 日內有互動但近 7 日為 0：laziness = 100、tsundere = 90（不回歸）', () => {
    const r = calculateMemoryPersonality(BASE, { '2026-12-10': bucket({ pets: 5 }) }, NOW, TZ);
    expect(r.memoryScores.laziness).toBe(100);
    expect(r.memoryScores.tsundere).toBe(90);
  });
});

describe('四維度公式', () => {
  it('laziness 線性插值：interactions7d = 8 ➔ 100 - (5/11)*80', () => {
    const r = calculateMemoryPersonality(BASE, { '2026-12-31': bucket({ pets: 8 }) }, NOW, TZ);
    expect(r.memoryScores.laziness).toBeCloseTo(100 - (5 / 11) * 80, 12);
    expect(r.personality.laziness).toBe(Math.round(50 * 0.6 + (100 - (5 / 11) * 80) * 0.4));
  });

  it('affection：r7／r23 皆以 min(1, ...) 封頂', () => {
    const r = calculateMemoryPersonality(
      BASE,
      { '2026-12-31': bucket({ pets: 100, feeds: 50, wetFoods: 50 }), '2026-12-20': bucket({ pets: 500, feeds: 100, wetFoods: 100 }) },
      NOW,
      TZ,
    );
    expect(r.memoryScores.affection).toBeCloseTo(100, 12);
    expect(r.personality.affection).toBe(Math.round(60 * 0.6 + 100 * 0.4));
  });

  it('tsundere：premiumFood7d = 7 ➔ 10；premiumFood 只看 recent7Days', () => {
    const r = calculateMemoryPersonality(
      BASE,
      { '2026-12-31': bucket({ feeds: 7, wetFoods: 3, premiumFoods: 7 }), '2026-12-10': bucket({ feeds: 20, premiumFoods: 20 }) },
      NOW,
      TZ,
    );
    expect(r.memoryScores.tsundere).toBeCloseTo(10, 12);
    expect(r.personality.tsundere).toBe(34);
  });

  it('結果 Clamp [0, 100]', () => {
    const r = calculateMemoryPersonality({ affection: 100, laziness: 100, tsundere: 100, curiosity: 100 }, {}, NOW, TZ);
    expect(r.personality).toEqual({ affection: 100, laziness: 100, tsundere: 100, curiosity: 100 });
  });
});

describe('記錄器（Q1-A 欄位口徑）', () => {
  const empty = makeBehaviorPet().memories;

  it('PetCat ➔ pets+1、total+1；PlayWithPet ➔ plays+1、total+1', () => {
    let m = recordMemoryInteraction(empty, { type: 'PetCat' }, NOW, TZ);
    m = recordMemoryInteraction(m, { type: 'PlayWithPet' }, NOW, TZ);
    expect(m.dailyBuckets['2026-12-31']).toEqual({ pets: 1, plays: 1, wetFoods: 0, premiumFoods: 0, totalInteractions: 2 });
  });

  it('FeedPet：kibble 只計 total；wet_food 計 wetFoods＋premiumFoods；treat 只計 premiumFoods', () => {
    let m = recordMemoryInteraction(empty, { type: 'FeedPet', category: 'kibble' }, NOW, TZ);
    m = recordMemoryInteraction(m, { type: 'FeedPet', category: 'wet_food' }, NOW, TZ);
    m = recordMemoryInteraction(m, { type: 'FeedPet', category: 'treat' }, NOW, TZ);
    expect(m.dailyBuckets['2026-12-31']).toEqual({ pets: 0, plays: 0, wetFoods: 1, premiumFoods: 2, totalInteractions: 3 });
  });

  it('寫入時清理超過 30 日之舊鍵；不修改輸入', () => {
    const before = { ...empty, totalPets: 7, dailyBuckets: { '2026-11-01': bucket({ pets: 1 }) } };
    const snapshot = JSON.stringify(before);
    const m = recordMemoryInteraction(before, { type: 'PetCat' }, NOW, TZ);
    expect(m.totalPets).toBe(8);
    expect(Object.keys(m.dailyBuckets)).toEqual(['2026-12-31']);
    expect(JSON.stringify(before)).toBe(snapshot);
    expect(Object.isFrozen(m)).toBe(true);
  });

  it('非法互動 Fail-Closed（FeedPet water、DrinkWater 非 water、未知 type、非法終身統計）', () => {
    expect(() => recordMemoryInteraction(empty, { type: 'FeedPet', category: 'water' }, NOW, TZ)).toThrow(PersonalityEngineError);
    expect(() => recordMemoryInteraction(empty, { type: 'DrinkWater' } as never, NOW, TZ)).toThrow(PersonalityEngineError);
    expect(() => recordMemoryInteraction(empty, { type: 'DrinkWater', category: 'kibble' } as never, NOW, TZ)).toThrow(
      PersonalityEngineError,
    );
    expect(() => recordMemoryInteraction(empty, { type: 'OpenShop' } as never, NOW, TZ)).toThrow(PersonalityEngineError);
    expect(() => recordMemoryInteraction({ ...empty, totalPets: -1 }, { type: 'PetCat' }, NOW, TZ)).toThrow(PersonalityEngineError);
    expect(() =>
      recordMemoryInteraction({ ...empty, foodCategoryCounts: { fish: 1 } as never }, { type: 'PetCat' }, NOW, TZ),
    ).toThrow(PersonalityEngineError);
  });
});

describe('Q14-A 終身統計欄位（totalPets／totalPlays／foodCategoryCounts）', () => {
  const empty = makeBehaviorPet().memories;

  it('PetCat ➔ totalPets + 1；PlayWithPet ➔ totalPlays + 1；不影響 foodCategoryCounts', () => {
    let m = recordMemoryInteraction(empty, { type: 'PetCat' }, NOW, TZ);
    m = recordMemoryInteraction(m, { type: 'PetCat' }, NOW, TZ);
    m = recordMemoryInteraction(m, { type: 'PlayWithPet' }, NOW, TZ);
    expect(m.totalPets).toBe(2);
    expect(m.totalPlays).toBe(1);
    expect(m.foodCategoryCounts).toEqual({});
  });

  it('FeedPet 依商品類別累加 foodCategoryCounts；不影響 totalPets／totalPlays', () => {
    let m = recordMemoryInteraction(empty, { type: 'FeedPet', category: 'kibble' }, NOW, TZ);
    m = recordMemoryInteraction(m, { type: 'FeedPet', category: 'kibble' }, NOW, TZ);
    m = recordMemoryInteraction(m, { type: 'FeedPet', category: 'wet_food' }, NOW, TZ);
    m = recordMemoryInteraction(m, { type: 'FeedPet', category: 'treat' }, NOW, TZ);
    expect(m.foodCategoryCounts).toEqual({ kibble: 2, wet_food: 1, treat: 1 });
    expect(m.totalPets).toBe(0);
    expect(m.totalPlays).toBe(0);
    expect(Object.isFrozen(m.foodCategoryCounts)).toBe(true);
  });

  it('DrinkWater ➔ foodCategoryCounts.water + 1（含 water），且依 Q1-A 不寫入任何 dailyBuckets 欄位', () => {
    let m = recordMemoryInteraction(empty, { type: 'DrinkWater', category: 'water' }, NOW, TZ);
    m = recordMemoryInteraction(m, { type: 'DrinkWater', category: 'water' }, NOW, TZ);
    expect(m.foodCategoryCounts).toEqual({ water: 2 });
    expect(m.dailyBuckets).toEqual({});
    const withBucket = recordMemoryInteraction(
      { ...empty, dailyBuckets: { '2026-12-31': bucket({ pets: 1 }), '2026-11-01': bucket({ pets: 1 }) } },
      { type: 'DrinkWater', category: 'water' },
      NOW,
      TZ,
    );
    expect(withBucket.dailyBuckets).toEqual({ '2026-12-31': bucket({ pets: 1 }) });
  });

  it('Q2-A 無效互動（冷卻中摸頭／玩耍、遭拒指令）經 deriveMemoryInteraction 判定為 null，終身統計不累加', () => {
    const executed = (commandType: string): GameEvent => ({ type: 'CommandExecuted', timestamp: NOW, commandType }) as GameEvent;
    expect(deriveMemoryInteraction({ type: 'PetCat' }, [executed('PetCat')], { inNegativeCooldown: true })).toBeNull();
    expect(deriveMemoryInteraction({ type: 'PlayWithPet' }, [executed('PlayWithPet')], { inNegativeCooldown: true })).toBeNull();
    expect(
      deriveMemoryInteraction({ type: 'DrinkWater' }, [
        { type: 'CommandRejected', timestamp: NOW, commandType: 'DrinkWater', reason: 'ITEM_NOT_FOUND' },
      ]),
    ).toBeNull();
  });

  it('applyMemoryInteraction 同步更新終身統計與 30 日記憶', () => {
    const pet = makeBehaviorPet();
    const next = applyMemoryInteraction(pet, { type: 'FeedPet', category: 'wet_food' }, BREEDS, NOW, TZ);
    expect(next.memories.foodCategoryCounts).toEqual({ wet_food: 1 });
    expect(next.memories.dailyBuckets['2026-12-31']).toEqual({ pets: 0, plays: 0, wetFoods: 1, premiumFoods: 1, totalInteractions: 1 });
  });
});

describe('Q2-A 有效互動判定 deriveMemoryInteraction', () => {
  const executed = (commandType: string): GameEvent => ({ type: 'CommandExecuted', timestamp: NOW, commandType }) as GameEvent;

  it('PetCat／PlayWithPet：冷卻中不計入；遭拒不計入；正常計入', () => {
    expect(deriveMemoryInteraction({ type: 'PetCat' }, [executed('PetCat')])).toEqual({ type: 'PetCat' });
    expect(deriveMemoryInteraction({ type: 'PlayWithPet' }, [executed('PlayWithPet')], { inNegativeCooldown: true })).toBeNull();
    expect(
      deriveMemoryInteraction({ type: 'PetCat' }, [
        { type: 'CommandRejected', timestamp: NOW, commandType: 'PetCat', reason: 'CLOCK_OR_DATE_ROLLBACK' },
      ]),
    ).toBeNull();
  });

  it('FeedPet：依 ItemConsumed 類別計入；遭拒不計入；DrinkWater 依 water 計入（Q14-A）', () => {
    const consumed: GameEvent = { type: 'ItemConsumed', timestamp: NOW, itemId: 'shop_chicken_can', category: 'wet_food' };
    expect(deriveMemoryInteraction({ type: 'FeedPet' }, [consumed, executed('FeedPet')])).toEqual({ type: 'FeedPet', category: 'wet_food' });
    expect(
      deriveMemoryInteraction({ type: 'FeedPet' }, [
        { type: 'CommandRejected', timestamp: NOW, commandType: 'FeedPet', reason: 'INSUFFICIENT_INVENTORY' },
      ]),
    ).toBeNull();
    const water: GameEvent = { type: 'ItemConsumed', timestamp: NOW, itemId: 'free_fresh_water', category: 'water' };
    expect(deriveMemoryInteraction({ type: 'DrinkWater' }, [water, executed('DrinkWater')])).toEqual({ type: 'DrinkWater', category: 'water' });
    expect(deriveMemoryInteraction({ type: 'DrinkWater' }, [executed('DrinkWater')])).toBeNull();
    // 冷卻不影響 DrinkWater（PRD §8.B.1：餵食／補水照常生效）
    expect(deriveMemoryInteraction({ type: 'DrinkWater' }, [water], { inNegativeCooldown: true })).toEqual({
      type: 'DrinkWater',
      category: 'water',
    });
  });
});

describe('breedBase 與寵物重算', () => {
  it('resolveBreedBase 以既有 calculateInitialBasePersonality 確定性重算', () => {
    const pet = makeBehaviorPet();
    expect(resolveBreedBase(pet, BREEDS)).toEqual(
      calculateInitialBasePersonality(pet.genetics.fatherBreed, pet.genetics.motherBreed, BREEDS),
    );
  });

  it('recalculatePetPersonality：清理舊鍵並寫回 basePersonality；無歷史時回歸 breedBase', () => {
    const pet = makeBehaviorPet({
      basePersonality: { affection: 1, laziness: 1, tsundere: 1, curiosity: 1 },
      dailyBuckets: { '2026-11-01': bucket({ pets: 3 }) },
    });
    const next = recalculatePetPersonality(pet, BREEDS, NOW, TZ);
    expect(next.memories.dailyBuckets).toEqual({});
    expect(next.basePersonality).toEqual(resolveBreedBase(pet, BREEDS));
    expect(pet.basePersonality.affection).toBe(1);
  });

  it('applyMemoryInteraction：寫入後立即重算', () => {
    const pet = makeBehaviorPet();
    const next = applyMemoryInteraction(pet, { type: 'PlayWithPet' }, BREEDS, NOW, TZ);
    expect(next.memories.dailyBuckets['2026-12-31']?.plays).toBe(1);
    const breed = resolveBreedBase(pet, BREEDS);
    // curiosity：r7 = 1/14 ➔ memory = (1/14)*0.7*100 = 5
    expect(next.basePersonality.curiosity).toBe(Math.round(breed.curiosity * 0.6 + 5 * 0.4));
  });
});

describe('Fail-Closed 輸入守衛', () => {
  it('非法時區、時間戳、記憶桶', () => {
    expect(() => summarizeMemoryWindow({}, NOW, 2000)).toThrow(PersonalityEngineError);
    expect(() => summarizeMemoryWindow({}, Number.NaN, TZ)).toThrow(PersonalityEngineError);
    expect(() => summarizeMemoryWindow({ 'bad-key': bucket({}) }, NOW, TZ)).toThrow(PersonalityEngineError);
    expect(() => summarizeMemoryWindow({ '2026-02-30': bucket({}) }, NOW, TZ)).toThrow(PersonalityEngineError);
    expect(() =>
      summarizeMemoryWindow({ '2026-12-31': { pets: 2, plays: 0, wetFoods: 0, premiumFoods: 0, totalInteractions: 1 } }, NOW, TZ),
    ).toThrow(PersonalityEngineError);
    expect(() =>
      summarizeMemoryWindow({ '2026-12-31': { pets: -1, plays: 0, wetFoods: 0, premiumFoods: 0, totalInteractions: 0 } }, NOW, TZ),
    ).toThrow(PersonalityEngineError);
  });
});
