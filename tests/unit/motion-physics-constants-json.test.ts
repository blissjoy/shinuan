// #324 PR-2 批 2（D-263-52 P-4）：常數 JSON 與 @shinuan/motion-physics 匯出值完全相等。
// Kotlin 端 MotionConstantsTest 以同一份 JSON 比對 MotionConstants；兩端各自鎖定，執行期不讀檔。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import * as constants from '../../packages/motion-physics/src/constants';

const JSON_PATH = join(__dirname, '..', 'fixtures', 'behavior-layer', 'constants', 'motion-constants.json');
const parsed = JSON.parse(readFileSync(JSON_PATH, 'utf8')) as { schemaVersion: number; constants: Record<string, number> };

describe('motion-constants.json 與 constants.ts', () => {
  it('schemaVersion 為 1', () => {
    expect(parsed.schemaVersion).toBe(1);
  });

  it('匯出鍵集合與 JSON 完全一致（20 個）', () => {
    expect(Object.keys(constants).sort()).toEqual(Object.keys(parsed.constants).sort());
    expect(Object.keys(parsed.constants)).toHaveLength(20);
  });

  it('每個常數值完全相等（不用容差）', () => {
    const exported = constants as unknown as Record<string, number>;
    for (const [name, value] of Object.entries(parsed.constants)) {
      expect(exported[name], name).toBe(value);
    }
  });
});
