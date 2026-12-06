/**
 * SHINUAN-BUG-PETNAME-01（Issue #145）：adoption-flow 命名與 game-core `isValidPetName` 同步之一致性測試。
 *
 * adoption-flow 只先 `trim()`，再交由 game-core 判定；故對任一字串輸入，
 * `normalizePetName(x) !== null` 必與 `isValidPetName(x.trim())` 相同，且通過時回傳值即 `x.trim()`。
 */
import { describe, expect, it } from 'vitest';
import { isValidPetName } from '../../game-core/src/index';
import { normalizePetName, validatePetName } from '../src/index';

const SAMPLES: readonly string[] = [
  '咪咪',
  '  咪咪  ',
  '　小花\n',
  '一二三四五六七八九十一二',
  ' 一二三四五六七八九十一二 ',
  '一二三四五六七八九十一二三',
  '🐱',
  '👨\u200D👩\u200D👧',
  'a\u200Bb',
  '',
  '   ',
  '\u200B',
  '\u200C\u200D',
  ' \u200B ',
  '咪\u0000咪',
  '咪\u007F',
  '咪\u0085咪',
  '\u202E咪',
  '咪\u2066',
  ' \u2069咪 ',
];

describe('adoption-flow 與 game-core 名稱判定一致（SHINUAN-BUG-PETNAME-01）', () => {
  it.each(SAMPLES.map((s) => [JSON.stringify(s), s]))('%s', (_label, name) => {
    const expected = isValidPetName(name.trim());
    const normalized = normalizePetName(name);
    expect(normalized !== null).toBe(expected);
    if (expected) expect(normalized).toBe(name.trim());
    expect(validatePetName(name) === null).toBe(expected);
  });

  it('非字串一律拒絕', () => {
    for (const value of [undefined, null, 1, {}, ['咪']]) {
      expect(normalizePetName(value)).toBeNull();
      expect(validatePetName(value)?.code).toBe('INVALID_NAME');
    }
  });
});
