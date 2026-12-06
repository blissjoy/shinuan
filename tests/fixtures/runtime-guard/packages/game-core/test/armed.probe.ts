/** 由 tests/unit/runtime-guard-wiring.test.ts 以子行程執行；路徑含 packages/game-core/test/，護欄應已啟用。 */
import { expect, it } from 'vitest';

it('game-core 測試檔：Date.now / Math.random / new Date() 被護欄攔截', () => {
  expect(() => Date.now()).toThrow('[runtime-guard]');
  expect(() => Math.random()).toThrow('[runtime-guard]');
  expect(() => new Date()).toThrow('[runtime-guard]');
  expect(new Date(0).getTime()).toBe(0);
});
