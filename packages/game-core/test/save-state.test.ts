/**
 * SHINUAN-S3-02 存檔純邏輯測試：`validateGameState`、`migrateGameState`（v1 -> v2）與序列化
 * （SPEC-03 設計 §3.1；PRD §8.E.1 第 4 點；PO 決策 S3-02 §4、§5 Q1-A／Q2-A／Q5-A）。
 */
import { describe, expect, it } from 'vitest';
import type { GameState } from '@shinuan/contracts';
import {
  GameStateValidationError,
  SaveMigrationError,
  SaveParseError,
  createInitialDailyLimits,
  deserializeAndMigrateGameState,
  isValidGameState,
  migrateGameState,
  parseSaveText,
  readSaveSchemaVersion,
  requestDailyLitter,
  serializeGameState,
  validateGameState,
} from '../src/index';
import { V1_CONFIG } from './helpers';
import { parent } from './individual-helpers';
import { SAVE_T0, SAVE_TZ, makeGameState, makeV1Save, mutable } from './save-helpers';

function expectInvalid(raw: unknown, path: string): void {
  let caught: unknown;
  try {
    validateGameState(raw);
  } catch (error) {
    caught = error;
  }
  expect(caught, path).toBeInstanceOf(GameStateValidationError);
  expect((caught as GameStateValidationError).path).toBe(path);
}

function withPet(patch: Record<string, unknown>): Record<string, any> {
  const s = mutable(makeGameState());
  Object.assign(s['pet'], patch);
  return s;
}

function generatedLitter() {
  const result = requestDailyLitter(
    V1_CONFIG,
    { dailyLimits: createInitialDailyLimits(SAVE_T0, SAVE_TZ), activePendingLitter: null },
    {
      father: parent('male', { orange: ['O'] }),
      mother: parent('female', { whiteSpotting: ['S', 's'] }),
      litterSeed: 'save-litter',
      nowTimestamp: SAVE_T0,
      timezoneOffsetMinutes: SAVE_TZ,
      abandonCurrentLitter: false,
    },
  );
  if (!result.ok) throw new Error('litter generation failed in fixture');
  return result;
}

describe('validateGameState：合法存檔與邊界值', () => {
  it('完整 v2 存檔通過並原樣回傳同一參考', () => {
    const state = makeGameState();
    expect(validateGameState(state)).toBe(state);
    expect(isValidGameState(state)).toBe(true);
  });

  it('邊界值合法：health 10／100、needs 0／100、boost 0／2.0、coins 0、lowMoodDuration 0', () => {
    for (const patch of [
      { health: 10 },
      { health: 100 },
      { needs: { hunger: 0, hydration: 100, mood: 0 } },
      { recoveryBoostAccumulatedHours: 0 },
      { recoveryBoostAccumulatedHours: 2.0 },
      { coins: 0 },
      { lowMoodDuration: { below40Hours: 0, below20Hours: 0 } },
    ]) {
      expect(isValidGameState(withPet(patch)), JSON.stringify(patch)).toBe(true);
    }
  });

  it('Q5-A：CRITICAL 搭配 recoveryBoostAccumulatedHours = 2.0 不做跨欄位拒絕', () => {
    expect(isValidGameState(withPet({ recoveryState: 'CRITICAL', recoveryBoostAccumulatedHours: 2.0, health: 10 }))).toBe(true);
  });

  it('契約選填欄位缺失視為合法（discoveredQuirks、littersGeneratedToday、lastLitterGeneratedAt、activePendingLitter）', () => {
    const s = mutable(makeGameState());
    delete s['pet']['discoveredQuirks'];
    delete s['dailyLimits']['littersGeneratedToday'];
    delete s['dailyLimits']['lastLitterGeneratedAt'];
    delete s['activePendingLitter'];
    expect(isValidGameState(s)).toBe(true);
  });

  it('activePendingLitter：null 與真實 game-core 產生之 AdoptionLitter 皆合法', () => {
    const litter = generatedLitter();
    const s = mutable(makeGameState());
    s['activePendingLitter'] = litter.state.activePendingLitter;
    s['dailyLimits'] = litter.state.dailyLimits;
    expect(isValidGameState(s)).toBe(true);
  });

  it('Q2-A：processedWidgetCommandIds 缺失合法；存在時須為無重複非空字串陣列並原樣保留', () => {
    const s = mutable(makeGameState());
    s['processedWidgetCommandIds'] = ['cmd-1', 'cmd-2'];
    expect(validateGameState(s)).toBe(s);
    expect((s as Record<string, unknown>)['processedWidgetCommandIds']).toEqual(['cmd-1', 'cmd-2']);
    for (const bad of [['dup', 'dup'], [''], [1], 'cmd-1']) {
      const b = mutable(makeGameState());
      b['processedWidgetCommandIds'] = bad;
      expect(isValidGameState(b), JSON.stringify(bad)).toBe(false);
    }
  });
});

describe('validateGameState：值域與結構拒絕（Fail-Closed）', () => {
  it('拒絕 NaN／Infinity 與超出範圍之數值', () => {
    expectInvalid(withPet({ needs: { hunger: Number.NaN, hydration: 50, mood: 50 } }), 'pet.needs.hunger');
    expectInvalid(withPet({ needs: { hunger: 50, hydration: Number.POSITIVE_INFINITY, mood: 50 } }), 'pet.needs.hydration');
    expectInvalid(withPet({ needs: { hunger: 50, hydration: 50, mood: 100.0001 } }), 'pet.needs.mood');
    expectInvalid(withPet({ needs: { hunger: -0.0001, hydration: 50, mood: 50 } }), 'pet.needs.hunger');
    expectInvalid(withPet({ health: 9.9999 }), 'pet.health');
    expectInvalid(withPet({ health: 100.0001 }), 'pet.health');
    expectInvalid(withPet({ health: Number.NaN }), 'pet.health');
    expectInvalid(withPet({ coins: -1 }), 'pet.coins');
    expectInvalid(withPet({ coins: Number.POSITIVE_INFINITY }), 'pet.coins');
    expectInvalid(withPet({ recoveryBoostAccumulatedHours: 2.0001 }), 'pet.recoveryBoostAccumulatedHours');
    expectInvalid(withPet({ recoveryBoostAccumulatedHours: -0.1 }), 'pet.recoveryBoostAccumulatedHours');
    expectInvalid(withPet({ lowMoodDuration: { below40Hours: -1, below20Hours: 0 } }), 'pet.lowMoodDuration.below40Hours');
    expectInvalid(withPet({ lowMoodDuration: { below40Hours: 0, below20Hours: Number.NaN } }), 'pet.lowMoodDuration.below20Hours');
    expectInvalid(withPet({ lastSimulatedAt: Number.NaN }), 'pet.lastSimulatedAt');
    expectInvalid(withPet({ inventory: { shop_chicken_can: -1 } }), 'pet.inventory.shop_chicken_can');
    expectInvalid(withPet({ inventory: { shop_chicken_can: 1.5 } }), 'pet.inventory.shop_chicken_can');
  });

  it('dailyLimits：littersGeneratedToday 非負整數、lastLitterGeneratedAt 為 null 或有限時間戳、日期格式 YYYY-MM-DD', () => {
    const cases: [Record<string, unknown>, string][] = [
      [{ littersGeneratedToday: -1 }, 'dailyLimits.littersGeneratedToday'],
      [{ littersGeneratedToday: 1.5 }, 'dailyLimits.littersGeneratedToday'],
      [{ lastLitterGeneratedAt: Number.POSITIVE_INFINITY }, 'dailyLimits.lastLitterGeneratedAt'],
      [{ lastLitterGeneratedAt: '2026-11-30' }, 'dailyLimits.lastLitterGeneratedAt'],
      [{ localDate: '2026/11/30' }, 'dailyLimits.localDate'],
      [{ lastClaimedLocalDate: '20261130' }, 'dailyLimits.lastClaimedLocalDate'],
      [{ explorationCoinsEarned: -5 }, 'dailyLimits.explorationCoinsEarned'],
      [{ shopOpenedToday: 'yes' }, 'dailyLimits.shopOpenedToday'],
    ];
    for (const [patch, path] of cases) {
      const s = mutable(makeGameState());
      Object.assign(s['dailyLimits'], patch);
      expectInvalid(s, path);
    }
    const ok = mutable(makeGameState());
    ok['dailyLimits']['lastLitterGeneratedAt'] = SAVE_T0;
    ok['dailyLimits']['littersGeneratedToday'] = 3;
    expect(isValidGameState(ok)).toBe(true);
  });

  it('accountMeta 必填、活躍 pet.id 必須列於 ownedPetIds、名額欄位為整數', () => {
    const missing = mutable(makeGameState());
    delete missing['accountMeta'];
    expectInvalid(missing, 'accountMeta');
    const notOwned = mutable(makeGameState());
    notOwned['accountMeta']['ownedPetIds'] = ['other-pet'];
    expectInvalid(notOwned, 'accountMeta.ownedPetIds');
    const dup = mutable(makeGameState());
    dup['accountMeta']['ownedPetIds'] = [dup['pet']['id'], dup['pet']['id']];
    expectInvalid(dup, 'accountMeta.ownedPetIds');
    const zero = mutable(makeGameState());
    zero['accountMeta']['maxFreeOwnedPets'] = 0;
    expectInvalid(zero, 'accountMeta.maxFreeOwnedPets');
    const frac = mutable(makeGameState());
    frac['accountMeta']['purchasedExtraPetSlots'] = 0.5;
    expectInvalid(frac, 'accountMeta.purchasedExtraPetSlots');
    const emptyId = mutable(makeGameState());
    emptyId['accountMeta']['accountId'] = '';
    expectInvalid(emptyId, 'accountMeta.accountId');
  });

  it('discoveredQuirks／quirks 須為 MVP 白名單 QuirkId；quirks 最多 2 個', () => {
    expectInvalid(withPet({ discoveredQuirks: ['not_a_quirk'] }), 'pet.discoveredQuirks[0]');
    expectInvalid(withPet({ discoveredQuirks: 'sun_bather' }), 'pet.discoveredQuirks');
    expectInvalid(withPet({ quirks: ['sun_bather', 'treat_lover', 'shy_observer'] }), 'pet.quirks');
    expect(isValidGameState(withPet({ discoveredQuirks: ['sun_bather'] }))).toBe(true);
  });

  it('activePendingLitter 白名單：隻數不符、預覽含 quirks 陣列或非法結構一律拒絕', () => {
    const litter = mutable(generatedLitter().state.activePendingLitter);
    const sizeMismatch = mutable(makeGameState());
    sizeMismatch['activePendingLitter'] = { ...litter, kittens: litter['kittens'].slice(1) };
    expectInvalid(sizeMismatch, 'activePendingLitter.kittens');
    const leaksQuirks = mutable(makeGameState());
    const kittens = mutable(litter['kittens']);
    kittens[0]['quirks'] = ['sun_bather'];
    leaksQuirks['activePendingLitter'] = { ...litter, kittens };
    expectInvalid(leaksQuirks, 'activePendingLitter.kittens[0].quirks');
    const badSize = mutable(makeGameState());
    badSize['activePendingLitter'] = { ...litter, litterSize: 6 };
    expectInvalid(badSize, 'activePendingLitter.litterSize');
    const notObject = mutable(makeGameState());
    notObject['activePendingLitter'] = 'litter';
    expectInvalid(notObject, 'activePendingLitter');
  });

  it('genetics 七大圖層與版本號完整；schemaVersion 必須為 2；未知欄位拒絕', () => {
    const badLayer = mutable(makeGameState());
    badLayer['pet']['genetics']['appearance']['ears'] = 'bunny_ears';
    expectInvalid(badLayer, 'pet.genetics.appearance.ears');
    const missingLayer = mutable(makeGameState());
    delete missingLayer['pet']['genetics']['appearance']['tail'];
    expectInvalid(missingLayer, 'pet.genetics.appearance.tail');
    const missingVersion = mutable(makeGameState());
    delete missingVersion['pet']['genetics']['geneticsVersion'];
    expectInvalid(missingVersion, 'pet.genetics.geneticsVersion');
    const missingFather = mutable(makeGameState());
    delete missingFather['pet']['genetics']['fatherPetId'];
    expectInvalid(missingFather, 'pet.genetics.fatherPetId');
    const v1 = mutable(makeGameState());
    v1['schemaVersion'] = 1;
    expectInvalid(v1, 'root.schemaVersion');
    const extraTop = mutable(makeGameState());
    extraTop['cheat'] = true;
    expectInvalid(extraTop, 'root.cheat');
    const extraPet = mutable(makeGameState());
    extraPet['pet']['secret'] = 1;
    expectInvalid(extraPet, 'pet.secret');
    expectInvalid(null, 'root');
    expectInvalid([], 'root');
  });
});

describe('migrateGameState：v1 -> v2（PRD §8.E.1 第 4 點）', () => {
  it('補齊全部 v2 缺失欄位預設值，且外觀／種子／個性／怪癖／積分／背包／時間戳 100% 零更動', () => {
    const original = makeGameState();
    const v1 = makeV1Save(original);
    const before = JSON.stringify(v1);
    const migrated = migrateGameState(v1);

    expect(JSON.stringify(v1)).toBe(before); // 輸入不被修改
    expect(migrated.schemaVersion).toBe(2);
    expect(migrated.pet.microchipId).toBeNull();
    expect(migrated.pet.genetics.fatherPetId).toBeNull();
    expect(migrated.pet.genetics.motherPetId).toBeNull();
    expect(migrated.pet.recoveryBoostAccumulatedHours).toBe(0);
    expect(migrated.pet.lowMoodDuration).toEqual({ below40Hours: 0, below20Hours: 0 });
    expect(migrated.pet.isCarePaused).toBe(false);
    expect(migrated.pet.discoveredQuirks).toEqual([]);
    expect(migrated.dailyLimits.littersGeneratedToday).toBe(0);
    expect(migrated.dailyLimits.lastLitterGeneratedAt).toBeNull();
    expect(migrated.activePendingLitter).toBeNull();
    expect(migrated.accountMeta).toEqual({
      accountId: 'local-default-account',
      maxFreeOwnedPets: 1,
      purchasedExtraPetSlots: 0,
      ownedPetIds: [original.pet.id],
    });
    expect(Object.hasOwn(migrated, 'processedWidgetCommandIds')).toBe(false); // Q2-A 不寫入

    expect(migrated.pet.genetics.seed).toBe(original.pet.genetics.seed);
    expect(migrated.pet.genetics.appearance).toEqual(original.pet.genetics.appearance);
    expect(migrated.pet.genetics.appearance).toBe(v1['pet']['genetics']['appearance']);
    expect(migrated.pet.basePersonality).toEqual(original.pet.basePersonality);
    expect(migrated.pet.basePersonality).toBe(v1['pet']['basePersonality']);
    expect(migrated.pet.quirks).toEqual(original.pet.quirks);
    expect(migrated.pet.coins).toBe(235);
    expect(migrated.pet.inventory).toEqual({ shop_chicken_can: 2 });
    expect(migrated.pet.lastSimulatedAt).toBe(original.pet.lastSimulatedAt);
    expect(isValidGameState(migrated)).toBe(true);
  });

  it('v1 已存在之欄位值一律沿用（??= 語義），不覆寫為預設值', () => {
    const v1 = makeV1Save();
    v1['pet']['lowMoodDuration'] = { below40Hours: 12.25, below20Hours: 3.5 };
    v1['pet']['isCarePaused'] = true;
    v1['pet']['microchipId'] = 'chip-001';
    v1['pet']['genetics']['fatherPetId'] = 'father-1';
    const migrated = migrateGameState(v1);
    expect(migrated.pet.lowMoodDuration).toEqual({ below40Hours: 12.25, below20Hours: 3.5 });
    expect(migrated.pet.isCarePaused).toBe(true);
    expect(migrated.pet.microchipId).toBe('chip-001');
    expect(migrated.pet.genetics.fatherPetId).toBe('father-1');
    expect(migrated.pet.genetics.motherPetId).toBeNull();
  });

  it('既有 accountMeta 未含 pet.id 時去重回填；遷移冪等', () => {
    const v1 = makeV1Save();
    v1['accountMeta'] = { accountId: 'acc-9', maxFreeOwnedPets: 1, purchasedExtraPetSlots: 2, ownedPetIds: ['older-pet'] };
    const migrated = migrateGameState(v1);
    expect(migrated.accountMeta).toEqual({
      accountId: 'acc-9',
      maxFreeOwnedPets: 1,
      purchasedExtraPetSlots: 2,
      ownedPetIds: ['older-pet', v1['pet']['id']],
    });
    expect(migrateGameState(mutable(migrated))).toEqual(migrated);
  });

  it('遷移失敗拋 SaveMigrationError(MIGRATION_FAILED, fromVersion=1)，cause 保留驗證錯誤', () => {
    const v1 = makeV1Save();
    v1['pet']['health'] = 5;
    let caught: unknown;
    try {
      migrateGameState(v1);
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(SaveMigrationError);
    expect((caught as SaveMigrationError).code).toBe('MIGRATION_FAILED');
    expect((caught as SaveMigrationError).fromVersion).toBe(1);
    expect((caught as SaveMigrationError).cause).toBeInstanceOf(GameStateValidationError);

    const badMeta = makeV1Save();
    badMeta['accountMeta'] = { accountId: '', maxFreeOwnedPets: 1, purchasedExtraPetSlots: 0, ownedPetIds: [] };
    expect(() => migrateGameState(badMeta)).toThrow(SaveMigrationError);
  });
});

describe('migrateGameState：舊版 v2 補齊與版本 Fail-Closed', () => {
  it('舊版 v2 補齊 discoveredQuirks／R1 欄位／accountMeta／activePendingLitter，原有數值零更動', () => {
    const s = mutable(makeGameState());
    delete s['pet']['discoveredQuirks'];
    delete s['dailyLimits']['littersGeneratedToday'];
    delete s['dailyLimits']['lastLitterGeneratedAt'];
    delete s['accountMeta'];
    delete s['activePendingLitter'];
    s['pet']['lowMoodDuration'] = { below40Hours: 55.5, below20Hours: 23.5 };
    const migrated = migrateGameState(s);
    expect(migrated.pet.discoveredQuirks).toEqual([]);
    expect(migrated.dailyLimits.littersGeneratedToday).toBe(0);
    expect(migrated.dailyLimits.lastLitterGeneratedAt).toBeNull();
    expect(migrated.accountMeta?.ownedPetIds).toEqual([s['pet']['id']]);
    expect(migrated.activePendingLitter).toBeNull();
    expect(migrated.pet.lowMoodDuration).toEqual({ below40Hours: 55.5, below20Hours: 23.5 });
    expect(Object.hasOwn(migrated, 'processedWidgetCommandIds')).toBe(false);
  });

  it('Q2-A：既有 processedWidgetCommandIds 原樣保留', () => {
    const s = mutable(makeGameState());
    s['processedWidgetCommandIds'] = ['w-1'];
    expect((migrateGameState(s) as unknown as Record<string, unknown>)['processedWidgetCommandIds']).toEqual(['w-1']);
  });

  it('schemaVersion > 2 或未知版本拋 UNSUPPORTED_SCHEMA_VERSION；缺少版本拋 MIGRATION_FAILED', () => {
    for (const version of [3, 99, 0, 1.5]) {
      const s = mutable(makeGameState());
      s['schemaVersion'] = version;
      expect(() => migrateGameState(s)).toThrow(expect.objectContaining({ code: 'UNSUPPORTED_SCHEMA_VERSION', fromVersion: version }));
    }
    const noVersion = mutable(makeGameState());
    delete noVersion['schemaVersion'];
    expect(() => migrateGameState(noVersion)).toThrow(expect.objectContaining({ code: 'MIGRATION_FAILED', fromVersion: null }));
    expect(() => migrateGameState('{}')).toThrow(SaveMigrationError);
    expect(readSaveSchemaVersion({ schemaVersion: 1 })).toBe(1);
    expect(readSaveSchemaVersion({ schemaVersion: '2' })).toBeNull();
  });
});

describe('serializeGameState／deserializeAndMigrateGameState', () => {
  it('浮點數 lowMoodDuration 往返完全一致；輸出格式化 JSON、無 BOM、結尾換行', () => {
    const s = mutable(makeGameState());
    s['pet']['lowMoodDuration'] = { below40Hours: 55.5, below20Hours: 23.5 };
    s['pet']['needs'] = { hunger: 80.12345678901234, hydration: 0.1 + 0.2, mood: 10 };
    const text = serializeGameState(s as GameState);
    expect(text.charCodeAt(0)).not.toBe(0xfeff);
    expect(text.endsWith('\n')).toBe(true);
    expect(text).toContain('\n  "schemaVersion": 2');
    const back = deserializeAndMigrateGameState(text);
    expect(back.fromVersion).toBe(2);
    expect(back.state).toEqual(s);
    expect(back.state.pet.needs.hydration).toBe(0.1 + 0.2);
  });

  it('v1 文字反序列化自動遷移並回報 fromVersion = 1；容忍 UTF-8 BOM', () => {
    const text = `\uFEFF${JSON.stringify(makeV1Save())}`;
    const back = deserializeAndMigrateGameState(text);
    expect(back.fromVersion).toBe(1);
    expect(back.state.schemaVersion).toBe(2);
  });

  it('JSON 壞檔拋 SaveParseError；非法狀態不得序列化', () => {
    expect(() => parseSaveText('{"schemaVersion": 2, "pet": {')).toThrow(SaveParseError);
    expect(() => deserializeAndMigrateGameState('')).toThrow(SaveParseError);
    const bad = withPet({ health: 0 });
    expect(() => serializeGameState(bad as GameState)).toThrow(GameStateValidationError);
  });
});

describe('validateGameState：pet.name 名稱規則（SHINUAN-BUG-PETNAME-01 D2／D3）', () => {
  const VALID_SAVE_NAMES: readonly [string, string][] = [
    ['中文', '咪咪'],
    ['12 碼點邊界', '一二三四五六七八九十一二'],
    ['emoji', '\u{1F431}'],
    ['首尾零寬字元（非空白，N1）', '\u200B咪\u200B'],
    ['首零寬字元（N1）', '\u200D咪'],
    ['尾零寬字元（N1）', '咪\u2060'],
  ];
  const INVALID_SAVE_NAMES: readonly [string, string][] = [
    ['空字串', ''],
    ['13 碼點', '一二三四五六七八九十一二三'],
    ['前空白', ' 咪咪'],
    ['後空白', '咪咪 '],
    ['C0 NUL', '咪\u0000咪'],
    ['C0 TAB', '咪\t咪'],
    ['DEL', '咪\u007F'],
    ['C1 U+0080', '咪\u0080咪'],
    ['C1 U+009F', '咪\u009F'],
    ['bidi RLO', '咪\u202E咪'],
    ['bidi LRI', '\u2066咪'],
    ['純空白', '   '],
    ['純 ZWJ', '\u200D'],
    ['純 ZWSP／ZWNJ', '\u200B\u200C'],
  ];

  it.each(VALID_SAVE_NAMES)('合法名稱可載入並原樣保留：%s', (_label, name) => {
    const state = withPet({ name });
    expect(validateGameState(state)).toBe(state);
    expect(validateGameState(state).pet.name).toBe(name);
  });

  it.each(INVALID_SAVE_NAMES)('不合規名稱被拒絕且路徑為 pet.name：%s', (_label, name) => {
    expectInvalid(withPet({ name }), 'pet.name');
  });

  it('非字串名稱仍被拒絕且路徑為 pet.name', () => {
    expectInvalid(withPet({ name: 123 }), 'pet.name');
  });
});
