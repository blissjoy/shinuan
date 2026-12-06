/**
 * SHINUAN-BUG-QA-P1-01（Issue #144）：M1-01～M1-03 完整性守門繞過回歸測試
 * （原探針 p1-m1-01／02／03 轉正；不放寬 check-shinuan-integrity.test.ts 既有斷言）。
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PRD_RELATIVE_PATH, runIntegrityCheck, scanSourceForForbiddenApis } from '../../scripts/check-shinuan-integrity.mjs';

const rules = (source: string): string[] => scanSourceForForbiddenApis(source).map((f) => f.rule);

describe('M1-01：計算式存取禁用內建', () => {
  it.each([
    "export const t = Date['now']();",
    'export const t = Date["now"]();',
    'export const t = Date[`now`]();',
    "export const r = Math['random']();",
    "export const r = Math?.['random']();",
    "const k = 'no' + 'w'; export const t = Date[k]();",
    "export const t = Date\n  ['now']();",
  ])('攔截 %s', (source) => {
    expect(rules(source)).toContain('computed-intrinsic-access');
  });
});

describe('M1-02：主機時區 API', () => {
  it.each([
    ['new Date().getHours()', 'new-Date-without-args'],
    ['new Date().getDay()', 'host-timezone-api'],
    ['new Date().toLocaleString()', 'host-timezone-api'],
    ['new Date(0).getHours()', 'host-timezone-api'],
    ['d.getMonth()', 'host-timezone-api'],
    ['d.getFullYear()', 'host-timezone-api'],
    ['d.toLocaleDateString()', 'host-timezone-api'],
    ['d.toTimeString()', 'host-timezone-api'],
    ['d.setHours(1)', 'host-timezone-api'],
    ['const d = new Date;', 'new-Date-without-args'],
    ['const d = new Date(\n);', 'new-Date-without-args'],
  ])('攔截 %s', (source, rule) => {
    expect(rules(source)).toContain(rule);
  });

  it('不誤判 UTC 系列、有參數 new Date、注入式 Clock', () => {
    const source = [
      'const d = new Date(ms);',
      'const a = d.getUTCHours() + d.getUTCDay() + d.getUTCDate() + d.getUTCFullYear();',
      'd.setUTCFullYear(2026);',
      'const t = Date.UTC(2026, 0, 1);',
      'const z = clock.getTimezoneOffsetMinutes();',
      'const f = Math.floor(1.5) + Math.max(1, 2);',
    ].join('\n');
    expect(scanSourceForForbiddenApis(source)).toEqual([]);
  });
});

describe('M1-03：別名／解構呼叫禁用內建', () => {
  it.each([
    ['const clock = Date; export const t = clock.now();', 'Date-alias-or-unsafe-use'],
    ['const entropy = Math; export const r = entropy.random();', 'Math-alias-or-unsafe-use'],
    ['const { now } = Date; now();', 'Date-alias-or-unsafe-use'],
    ['const { random } = Math; random();', 'Math-alias-or-unsafe-use'],
    ['const f = Math.random; f();', 'Math.random'],
    ['const f = Date.now; f();', 'Date.now'],
    ['use(Date);', 'Date-alias-or-unsafe-use'],
    ['Reflect.get(Math, "random");', 'Math-alias-or-unsafe-use'],
    ['const t = Date();', 'Date-alias-or-unsafe-use'],
    ['Math\n  .random();', 'Math-alias-or-unsafe-use'],
  ])('攔截 %s', (source, rule) => {
    expect(rules(source)).toContain(rule);
  });

  it('註解內之 Date／Math 不誤判', () => {
    expect(scanSourceForForbiddenApis('// const c = Date; Math["random"]()\n/* new Date().getHours() */\nexport const ok = 1;')).toEqual([]);
  });
});

describe('runIntegrityCheck：整合探針夾具（game-core 含繞過寫法 → 守門失敗）', () => {
  const dirs: string[] = [];
  afterEach(() => {
    while (dirs.length > 0) rmSync(dirs.pop() as string, { recursive: true, force: true });
  });

  function makeFixture(probeSource: string): string {
    const root = mkdtempSync(join(tmpdir(), 'p1-m1-'));
    dirs.push(root);
    mkdirSync(join(root, 'packages', 'game-core'), { recursive: true });
    mkdirSync(join(root, 'docs', 'PRD'), { recursive: true });
    writeFileSync(join(root, '.gitignore'), '/docs/PO-step-by-step/\n');
    writeFileSync(
      join(root, 'packages', 'game-core', 'package.json'),
      JSON.stringify({ dependencies: { '@shinuan/contracts': 'workspace:*' } }),
    );
    writeFileSync(join(root, 'packages', 'game-core', 'probe.ts'), probeSource);
    writeFileSync(join(root, PRD_RELATIVE_PATH), '# SHINUAN Master PRD v2.1.31\n');
    return root;
  }

  it('乾淨夾具：4 項守門全數通過', () => {
    const results = runIntegrityCheck(makeFixture('export const x = Math.floor(1.5) + Date.UTC(2026, 0, 1);\n'));
    expect(results.map((r) => r.check)).toEqual(['gitignore', 'game-core-purity', 'game-core-runtime-deps', 'master-prd']);
    expect(results.every((r) => r.ok)).toBe(true);
  });

  it.each([
    ['M1-01', "export const time = Date['now']();\nexport const sample = Math['random']();\n"],
    ['M1-02', 'export const h = new Date().getHours();\nexport const d = new Date().getDay();\nexport const s = new Date().toLocaleString();\n'],
    ['M1-03', 'const clock = Date;\nconst entropy = Math;\nexport const t = clock.now();\nexport const r = entropy.random();\n'],
  ])('%s 探針夾具：game-core-purity 失敗', (_id, source) => {
    const results = runIntegrityCheck(makeFixture(source));
    const purity = results.find((r) => r.check === 'game-core-purity');
    expect(purity?.ok).toBe(false);
    expect(purity?.details.length).toBeGreaterThan(0);
  });
});
