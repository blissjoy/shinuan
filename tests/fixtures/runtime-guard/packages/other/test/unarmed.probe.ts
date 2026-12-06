/** 由 tests/unit/runtime-guard-wiring.test.ts 以子行程執行；路徑不在 game-core 測試目錄，護欄不得安裝。 */
import { expect, it } from 'vitest';

it('非 game-core 測試檔：Date.now / Math.random / new Date() 不被攔截', () => {
  expect(Date.now()).toBeTypeOf('number');
  expect(Math.random()).toBeTypeOf('number');
  expect(new Date()).toBeInstanceOf(Date);
});
