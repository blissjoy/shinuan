// 測試共用：讀取已提交之 FIXTURE-CORE（Node 測試環境專用；核心 src 不使用 node:*）。
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { normalizeLineEndings, type FixtureCore } from '../src/index';

export const FIXTURE_FILE = fileURLToPath(new URL('../fixtures/fixture-core.v1.json', import.meta.url));

/** 讀入已提交之夾具文字；CRLF 先正規化為 LF（autocrlf 環境），其餘內容逐字元不變。 */
export function readFixtureText(): string {
  return normalizeLineEndings(readFileSync(FIXTURE_FILE, 'utf8'));
}

export function readFixtureJson(): FixtureCore {
  return JSON.parse(readFixtureText()) as FixtureCore;
}

/** 深拷貝，供各測試建立可任意破壞之夾具副本。 */
export function cloneFixture(): Record<string, any> {
  return JSON.parse(readFixtureText()) as Record<string, any>;
}
