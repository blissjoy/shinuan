/**
 * TC-BOWL-05 存檔相容與食性（Master PRD v2.1.35 §3.2、§8.A.1、§8.C.3 第 5 點、§8.C.4、§8.E.2）。
 * 另含貓碗指令外形非法時明確報錯之防護測試（Issue #350）。
 */
import { describe, expect, it } from 'vitest';
import type { GameCommand, GameState, ValidatedGameConfig } from '../../packages/contracts/src/index';
import {
  GameEngineError,
  SaveMigrationError,
  adoptKnownKitten,
  adoptNewPet,
  createGameEngine,
  createInitialDailyLimits,
  createSeededRandom,
  deriveFeedingTraits,
  deserializeAndMigrateGameState,
  feedingTraitFromRoll,
  isValidGameState,
  migrateGameState,
  revealFeedingTraits,
  serializeGameState,
} from '../../packages/game-core/src/index';
import { BUILT_IN_DEFAULT_CONFIG } from '../../packages/config-loader/src/defaults';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from '../../packages/config-loader/src/defaults-preset-parents';
import { SAVE_T0, SAVE_TZ, makeGameState, makeV1Save, mutable } from '../../packages/game-core/test/save-helpers';

const INITIAL_CARE_STREAK = { days: 0, completedDate: null, bridgedDate: null, lastRewardAt: null, today: null };

/** 移除 v2.1.35 新增欄位，還原為既有 v2 存檔外形。 */
function legacyV2Save(): Record<string, any> {
  const s = mutable(makeGameState());
  for (const key of ['foodBowl', 'waterBowl', 'selfFeedingStats']) delete s['pet'][key];
  delete s['dailyLimits']['careStreak'];
  return s;
}

describe('TC-BOWL-05：既有存檔相容', () => {
  for (const [label, make] of [
    ['v2', legacyV2Save],
    ['v1', () => makeV1Save(legacyV2Save() as unknown as GameState)],
  ] as const) {
    it(`缺少新欄位的 ${label} 存檔載入後兩碗為 null，外觀、個性、需求、積分不變`, () => {
      const raw = make();
      const { state } = deserializeAndMigrateGameState(JSON.stringify(raw));
      expect(state.schemaVersion).toBe(2);
      expect(state.pet.foodBowl).toBeNull();
      expect(state.pet.waterBowl).toBeNull();
      expect(state.pet.selfFeedingStats).toEqual({ meals: 0, drinks: 0 });
      expect(state.dailyLimits.careStreak).toEqual(INITIAL_CARE_STREAK);
      expect(state.pet.genetics.appearance).toEqual(raw['pet']['genetics']['appearance']);
      expect(state.pet.genetics.seed).toBe(raw['pet']['genetics']['seed']);
      expect(state.pet.basePersonality).toEqual(raw['pet']['basePersonality']);
      expect(state.pet.needs).toEqual(raw['pet']['needs']);
      expect(state.pet.coins).toBe(raw['pet']['coins']);
    });
  }

  it('缺少新欄位仍為合法存檔；已有內容的碗與照顧紀錄存讀檔後完全一致，不被預設值覆寫', () => {
    expect(isValidGameState(legacyV2Save())).toBe(true);
    const s = legacyV2Save();
    s['pet']['foodBowl'] = { itemId: 'free_basic_kibble', servings: 3, placedAt: SAVE_T0 };
    s['pet']['waterBowl'] = { itemId: 'free_fresh_water', servings: 4, placedAt: SAVE_T0 - 1 };
    s['pet']['selfFeedingStats'] = { meals: 5, drinks: 2, lastMealAt: SAVE_T0 - 7, lastDrinkAt: SAVE_T0 - 9.5 };
    s['dailyLimits']['careStreak'] = {
      days: 2,
      completedDate: '2026-11-29',
      bridgedDate: '2026-11-29',
      lastRewardAt: SAVE_T0 - 5,
      today: { localDate: '2026-11-30', fed: true, watered: false, interacted: true },
    };
    expect(deserializeAndMigrateGameState(serializeGameState(s as unknown as GameState)).state).toEqual(s);
  });

  it('新領養的貓帶有新欄位初始值，存讀檔後逐欄一致；既有連續照顧紀錄沿用', () => {
    const [father, mother] = ['male', 'female'].map((gender) => BUILT_IN_DEFAULT_PRESET_PARENTS.parents.find((p) => p.gender === gender)!);
    const known = { kittenId: 'tc-bowl-05', fatherParentId: father!.parentId, motherParentId: mother!.parentId, name: '拾暖' };
    const breed = { mode: 'purebred', fatherBreed: 'domestic', motherBreed: 'domestic', seed: 'tc-bowl-05', name: '拾暖' } as const;
    const fresh = createInitialDailyLimits(SAVE_T0, SAVE_TZ);
    const careStreak = { ...INITIAL_CARE_STREAK, days: 2, completedDate: '2026-11-29' };
    for (const dailyLimits of [fresh, { ...fresh, careStreak }]) {
      for (const adopted of [
        adoptNewPet(BUILT_IN_DEFAULT_CONFIG, { dailyLimits }, breed, SAVE_T0),
        adoptKnownKitten({ ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS }, { dailyLimits }, known, SAVE_T0),
      ]) {
        if (!adopted.ok) throw new Error(adopted.reason);
        expect(adopted.state.dailyLimits.careStreak).toEqual(dailyLimits === fresh ? INITIAL_CARE_STREAK : careStreak);
        expect(adopted.state.pet).toMatchObject({ foodBowl: null, waterBowl: null, selfFeedingStats: { meals: 0, drinks: 0 } });
        expect(deserializeAndMigrateGameState(serializeGameState(adopted.state)).state).toEqual(adopted.state);
      }
    }
  });

  const bowl = { itemId: 'free_basic_kibble', servings: 1, placedAt: SAVE_T0 };
  const today = { localDate: '2026-11-30', fed: true, watered: true, interacted: true };
  const invalid: readonly (readonly [string, 'pet' | 'dailyLimits', string, unknown])[] = [
    ['食物碗超過 3 份', 'pet', 'foodBowl', { ...bowl, servings: 4 }],
    ['水碗超過 4 份', 'pet', 'waterBowl', { ...bowl, servings: 5 }],
    ['份數為 0', 'pet', 'foodBowl', { ...bowl, servings: 0 }],
    ['份數為小數', 'pet', 'foodBowl', { ...bowl, servings: 1.5 }],
    ['份數為負數', 'pet', 'waterBowl', { ...bowl, servings: -1 }],
    ['商品代碼為空字串', 'pet', 'foodBowl', { ...bowl, itemId: '' }],
    ['放入時間非數值', 'pet', 'foodBowl', { ...bowl, placedAt: '1' }],
    ['放入時間缺失', 'pet', 'foodBowl', { itemId: 'free_basic_kibble', servings: 1 }],
    ['碗含未知欄位', 'pet', 'waterBowl', { ...bowl, extra: 1 }],
    ['碗為陣列', 'pet', 'foodBowl', []],
    ['吃喝統計為負', 'pet', 'selfFeedingStats', { meals: -1, drinks: 0 }],
    ['吃喝統計缺欄', 'pet', 'selfFeedingStats', { meals: 1 }],
    ['最後計次時間非數字', 'pet', 'selfFeedingStats', { meals: 1, drinks: 0, lastMealAt: '1' }],
    ['最後計次時間為 null', 'pet', 'selfFeedingStats', { meals: 1, drinks: 0, lastDrinkAt: null }],
    ['吃喝統計為 null', 'pet', 'selfFeedingStats', null],
    ['連續天數為 3', 'dailyLimits', 'careStreak', { ...INITIAL_CARE_STREAK, days: 3 }],
    ['完成日期格式錯誤', 'dailyLimits', 'careStreak', { ...INITIAL_CARE_STREAK, completedDate: '2026/11/30' }],
    ['銜接日期缺失', 'dailyLimits', 'careStreak', { days: 0, completedDate: null, lastRewardAt: null, today: null }],
    ['發放時間非數值', 'dailyLimits', 'careStreak', { ...INITIAL_CARE_STREAK, lastRewardAt: '0' }],
    ['當日進度非布林', 'dailyLimits', 'careStreak', { ...INITIAL_CARE_STREAK, today: { ...today, fed: 1 } }],
    ['當日進度含未知欄位', 'dailyLimits', 'careStreak', { ...INITIAL_CARE_STREAK, today: { ...today, extra: true } }],
    ['照顧紀錄為 null', 'dailyLimits', 'careStreak', null],
  ];
  it.each(invalid)('非法欄位 Fail-Closed：%s', (_label, section, key, value) => {
    const s = legacyV2Save();
    s[section][key] = value;
    expect(isValidGameState(s)).toBe(false);
    expect(() => migrateGameState(s)).toThrow(SaveMigrationError);
  });
});

describe('TC-BOWL-05：食性', () => {
  it('區間邊界精確：0.25 起為 normal、0.75 起為 high；非法亂數拋錯', () => {
    expect([0, 0.2499999, 0.25, 0.5, 0.7499999, 0.75, 0.9999999].map(feedingTraitFromRoll)).toEqual([
      'low', 'low', 'normal', 'normal', 'normal', 'high', 'high',
    ]);
    for (const bad of [-0.1, 1, Number.NaN]) expect(() => feedingTraitFromRoll(bad)).toThrow();
  });

  it('同一 seed 恆定，且食慾與口渴各自取自獨立亂數序列的第 1 抽', () => {
    for (let i = 0; i < 50; i += 1) {
      const seed = `特徵-${i}`;
      const traits = deriveFeedingTraits(seed);
      expect(deriveFeedingTraits(seed)).toEqual(traits);
      expect(traits).toEqual({
        appetite: feedingTraitFromRoll(createSeededRandom(`${seed}:appetite:v1`).next()),
        thirst: feedingTraitFromRoll(createSeededRandom(`${seed}:thirst:v1`).next()),
      });
    }
    expect(() => deriveFeedingTraits('')).toThrow(expect.objectContaining({ code: 'INVALID_SEED' }));
  });

  it('1,000 組種子的比例為 25%／50%／25%（±5%）', () => {
    const counts = { appetite: { low: 0, normal: 0, high: 0 }, thirst: { low: 0, normal: 0, high: 0 } };
    for (let i = 0; i < 1000; i += 1) {
      const traits = deriveFeedingTraits(`tc-bowl-05-${i}`);
      counts.appetite[traits.appetite] += 1;
      counts.thirst[traits.thirst] += 1;
    }
    for (const c of [counts.appetite, counts.thirst]) {
      for (const [level, expected] of [['low', 0.25], ['normal', 0.5], ['high', 0.25]] as const) {
        expect(Math.abs(c[level] / 1000 - expected), `${level}=${c[level]}`).toBeLessThanOrEqual(0.05);
      }
    }
  });

  it('3 個不同日期吃才揭露食慾、3 個不同日期喝才揭露口渴；缺少 traitDays 時皆不揭露', () => {
    const traits = deriveFeedingTraits('s');
    const two = ['2026-12-01', '2026-12-02'];
    const three = [...two, '2026-12-04'];
    expect(revealFeedingTraits('s', undefined)).toEqual({ appetite: null, thirst: null });
    expect(revealFeedingTraits('s', { appetite: two, thirst: two })).toEqual({ appetite: null, thirst: null });
    expect(revealFeedingTraits('s', { appetite: three })).toEqual({ appetite: traits.appetite, thirst: null });
    expect(revealFeedingTraits('s', { thirst: three })).toEqual({ appetite: null, thirst: traits.thirst });
  });
});

describe('Issue #350：貓碗指令外形檢核', () => {
  const config: ValidatedGameConfig = { ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS };
  const engine = () =>
    createGameEngine({
      initialState: makeGameState(),
      clock: { now: () => SAVE_T0, getTimezoneOffsetMinutes: () => SAVE_TZ },
      rng: createSeededRandom('tc-bowl-05'),
      config,
    });
  const codeOf = (run: () => unknown): string => {
    try {
      run();
    } catch (error) {
      if (error instanceof GameEngineError) return error.code;
      throw error;
    }
    return 'NO_ERROR';
  };
  const fill: GameCommand = { type: 'FillBowl', timestamp: SAVE_T0, bowl: 'food', itemId: 'free_basic_kibble' };
  const empty: GameCommand = { type: 'EmptyBowl', timestamp: SAVE_T0, bowl: 'water' };

  it('外形非法時拋 INVALID_COMMAND', () => {
    const { itemId: _omitted, ...withoutItem } = fill as Extract<GameCommand, { type: 'FillBowl' }>;
    for (const bad of [{ ...fill, bowl: 'milk' }, { ...empty, bowl: undefined }, withoutItem]) {
      expect(codeOf(() => engine().dispatch(bad as unknown as GameCommand))).toBe('INVALID_COMMAND');
    }
  });
});
