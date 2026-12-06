/**
 * SHINUAN-BUG-PETNAME-01（Issue #145）寵物名稱判定單元測試。
 *
 * 名稱規則只在 game-core `isValidPetName` 維護一份（PO D1），`adoptNewPet` 之 `assertPetName` 改用同一判定，
 * 不合法時仍拋 `GameEngineError('INVALID_ADOPTION')`。game-core 不 trim：首尾空白直接拒絕。
 */
import { describe, expect, it } from 'vitest';
import type { ValidatedGameConfig } from '@shinuan/contracts';
import {
  GameEngineError,
  PET_NAME_MAX_LENGTH,
  PET_NAME_MIN_LENGTH,
  adoptNewPet,
  createInitialDailyLimits,
  isValidPetName,
} from '../src/index';
import { BUILT_IN_DEFAULT_CONFIG } from '../../config-loader/src/defaults';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from '../../config-loader/src/defaults-preset-parents';

const TZ = 480;
const NOON = Date.UTC(2026, 11, 1, 4, 0, 0);
const CONFIG: ValidatedGameConfig = { ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS };

const VALID_NAMES: readonly string[] = [
  '咪',
  '咪咪',
  'Mimi',
  '小 花',
  '一二三四五六七八九十一二', // 12 碼點邊界
  '🐱',
  '🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱', // 12 個 emoji（12 碼點）
  '👨\u200D👩\u200D👧', // 中段 ZWJ 組合 emoji（5 碼點）
  'a\u200Bb', // 中段 ZWSP（屬 \p{Cf}，非純不可見）
];

const INVALID_NAMES: readonly [string, string][] = [
  ['空字串', ''],
  ['13 碼點', '一二三四五六七八九十一二三'],
  ['13 個 emoji', '🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱'],
  ['前空白', ' 咪咪'],
  ['後空白', '咪咪 '],
  ['前後空白', ' 咪咪 '],
  ['前全形空白', '　咪咪'],
  ['尾換行', '咪咪\n'],
  ['C0 NUL', '咪\u0000咪'],
  ['C0 TAB 中段', '咪\t咪'],
  ['C0 U+001F', '咪\u001F'],
  ['DEL', '咪\u007F咪'],
  ['C1 U+0080', '咪\u0080咪'],
  ['C1 U+009F', '咪\u009F咪'],
  ['LRE U+202A', '\u202A咪'],
  ['RLO U+202E 中段', '咪\u202E咪'],
  ['PDF U+202C 尾端', '咪\u202C'],
  ['LRI U+2066', '\u2066咪'],
  ['FSI U+2068 中段', '咪\u2068咪'],
  ['PDI U+2069 尾端', '咪\u2069'],
  ['純空白', '   '],
  ['純全形空白', '　　'],
  ['純 ZWJ', '\u200D'],
  ['純 ZWNJ', '\u200C\u200C'],
  ['純 ZWSP', '\u200B'],
  ['純 ZWJ／ZWNJ／ZWSP 混合', '\u200B\u200C\u200D'],
  ['純 WJ', '\u2060'],
];

const NON_STRINGS: readonly unknown[] = [undefined, null, 0, 1, true, {}, [], ['咪'], Symbol('咪'), () => '咪'];

function adoptWithName(name: unknown) {
  return adoptNewPet(
    CONFIG,
    { dailyLimits: createInitialDailyLimits(NOON, TZ) },
    { mode: 'purebred', fatherBreed: 'domestic', motherBreed: 'domestic', seed: 'pet-name-seed', name: name as string },
    NOON,
  );
}

function expectInvalidAdoption(name: unknown): void {
  let caught: unknown;
  try {
    adoptWithName(name);
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(GameEngineError);
  expect((caught as GameEngineError).code).toBe('INVALID_ADOPTION');
}

describe('isValidPetName（名稱規則唯一來源）', () => {
  it('長度常數維持 1～12', () => {
    expect(PET_NAME_MIN_LENGTH).toBe(1);
    expect(PET_NAME_MAX_LENGTH).toBe(12);
  });

  it.each(VALID_NAMES.map((n) => [JSON.stringify(n), n]))('合法：%s', (_label, name) => {
    expect(isValidPetName(name)).toBe(true);
  });

  it.each(INVALID_NAMES)('不合法：%s', (_label, name) => {
    expect(isValidPetName(name)).toBe(false);
  });

  it('非字串一律不合法', () => {
    for (const value of NON_STRINGS) expect(isValidPetName(value)).toBe(false);
  });

  it('只判定、不修改輸入（字串原樣、物件不被改動）', () => {
    const name = ' 咪咪 ';
    expect(isValidPetName(name)).toBe(false);
    expect(name).toBe(' 咪咪 ');
    const obj = Object.freeze({ toString: () => '咪咪' });
    expect(isValidPetName(obj)).toBe(false);
  });

  it('重複呼叫結果穩定（無正規表達式 lastIndex 狀態殘留）', () => {
    for (let i = 0; i < 3; i += 1) {
      expect(isValidPetName('咪咪')).toBe(true);
      expect(isValidPetName('\u200B')).toBe(false);
      expect(isValidPetName('a\u200Bb')).toBe(true);
    }
  });
});

describe('adoptNewPet 名稱檢核（assertPetName 改用 isValidPetName）', () => {
  it.each(VALID_NAMES.map((n) => [JSON.stringify(n), n]))('合法名稱可領養並原樣保存：%s', (_label, name) => {
    const result = adoptWithName(name);
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.state.pet.name).toBe(name);
  });

  it.each(INVALID_NAMES)('不合法名稱拋 INVALID_ADOPTION：%s', (_label, name) => {
    expectInvalidAdoption(name);
  });

  it('非字串名稱拋 INVALID_ADOPTION', () => {
    for (const value of NON_STRINGS) expectInvalidAdoption(value);
  });
});
