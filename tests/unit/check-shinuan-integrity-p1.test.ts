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

describe('R1 P1：經 self／成員存取取得 Date／Math 與其他全域入口', () => {
  it.each([
    ['const clock = self.Date;\nclock.now();', 'member-intrinsic-access'],
    ['const entropy = self.Math;\nentropy.random();', 'member-intrinsic-access'],
    ["self.Date['now']();", 'global-entry:self'],
    ["self.Math['random']();", 'global-entry:self'],
    ['const c = self?.Date;', 'member-intrinsic-access'],
    ["const c = self?.['Date'];", 'global-entry:self'],
    ['const c = (self).Date;', 'member-intrinsic-access'],
    ['const c = foo\n  .Date;', 'member-intrinsic-access'],
    ['const m = foo?.\n  Math;', 'member-intrinsic-access'],
    ["const c = foo['Date'];", 'member-intrinsic-access'],
    ['const c = foo[`Math`];', 'member-intrinsic-access'],
    ["const c = foo[ 'Math' ].random();", 'member-intrinsic-access'],
    ["const g = self['Da' + 'te'];", 'global-entry:self'],
    ["const g = (0, eval)('Date');", 'global-entry:eval'],
    ["const g = Function('return this')();", 'global-entry:Function'],
    ["const g = new Function('return Date')();", 'global-entry:Function'],
    ['const { Date: D } = self;', 'global-entry:self'],
    ['const D = this.Date;', 'member-intrinsic-access'],
  ])('攔截 %s', (source, rule) => {
    expect(rules(source)).toContain(rule);
  });

  it('不誤判一般成員存取與以 self 結尾之識別字', () => {
    expect(scanSourceForForbiddenApis('const a = obj.self; const b = myself + selfish; const c = x.DateRange; const d = y.Mathematics;')).toEqual([]);
  });
});

describe('R1 修正補強：原型鏈 constructor 與 Reflect 取回全域', () => {
  it.each([
    ["const g = (() => {}).constructor('return this')();", 'prototype-constructor-access'],
    ["const g = [].constructor.constructor('return this')();", 'prototype-constructor-access'],
    ["const g = x['constructor']['constructor']('return this')();", 'prototype-constructor-access'],
    ['const g = x["constructor"]("return this");', 'prototype-constructor-access'],
    ['const g = x[`constructor`];', 'prototype-constructor-access'],
    ["const g = f()['constructor'];", 'prototype-constructor-access'],
    ["const g = a[0]['constructor'];", 'prototype-constructor-access'],
    ["const g = x?.['constructor'];", 'prototype-constructor-access'],
    ['const g = x?.constructor;', 'prototype-constructor-access'],
    ['const g = x\n  .constructor;', 'prototype-constructor-access'],
    ['const g = x?.\n  constructor;', 'prototype-constructor-access'],
    ['const g = Reflect.get(Object, "x");', 'global-entry:Reflect'],
    ['const R = Reflect; R.get(a, "b");', 'global-entry:Reflect'],
    ['const g = Reflect\n  .get(a, "b");', 'global-entry:Reflect'],
  ])('攔截 %s', (source, rule) => {
    expect(rules(source)).toContain(rule);
  });

  it('不誤判 class constructor 宣告、陣列字面值字串元素、註解與一般成員名', () => {
    const ok = [
      'class A { constructor(x: number) { this.x = x; } }',
      "for (const id of ['constructor', '__proto__', 'toString']) { use(id); }",
      "const keys = ['constructor'];",
      "for (const id of ['constructor']) { use(id); }",
      "function f() { return ['constructor']; }",
      'const keys = ["constructor", "x"];',
      '// x.constructor Reflect.get\nexport const a = 1;',
      'const a = obj.Reflect; const b = MyReflect + Reflected;',
      "const s = 'constructor';",
    ].join('\n');
    expect(scanSourceForForbiddenApis(ok)).toEqual([]);
  });
});

const R2_POC = [
  'const ctor = Object.getOwnPropertyDescriptor(',
  '  Object.getPrototypeOf(() => {}),',
  "  'constructor',",
  ').value;',
  '',
  "const root = ctor('return this')();",
  "const clock = root['Da' + 'te'];",
  "const entropy = root['Ma' + 'th'];",
  '',
  'clock.now();',
  'entropy.random();',
  '',
].join('\n');

describe('PO D3：原型／屬性描述子反射入口', () => {
  it('R2 PoC 原文：同時命中 getPrototypeOf 與 getOwnPropertyDescriptor', () => {
    const r = rules(R2_POC);
    expect(r).toContain('reflection:getPrototypeOf');
    expect(r).toContain('reflection:getOwnPropertyDescriptor');
  });

  it.each([
    ['const p = Object.getPrototypeOf(x);', 'reflection:getPrototypeOf'],
    ['const p = Object\n  .getPrototypeOf(x);', 'reflection:getPrototypeOf'],
    ['const f = getPrototypeOf; f(x);', 'reflection:getPrototypeOf'],
    ['Object.setPrototypeOf(a, b);', 'reflection:setPrototypeOf'],
    ["const d = Object.getOwnPropertyDescriptor(a, 'k');", 'reflection:getOwnPropertyDescriptor'],
    ['const d = Object.getOwnPropertyDescriptors(a);', 'reflection:getOwnPropertyDescriptors'],
    ['const p = a.__proto__;', 'reflection:__proto__'],
    ['a.__proto__ = b;', 'reflection:__proto__'],
    ["const p = a['__proto__'];", 'reflection-proto-access'],
    ["Object.defineProperty(a, 'k', { value: 1 });", 'reflection:defineProperty'],
  ])('攔截 %s', (source, rule) => {
    expect(rules(source)).toContain(rule);
  });

  it('不誤判相近名稱、註解與字串元素', () => {
    const ok = [
      'const a = obj.getPrototypeOfX; const b = mygetPrototypeOf + defineProperties;',
      'const c = definePropertyValue + getOwnPropertyDescriptorsList;',
      '// Object.getPrototypeOf Object.defineProperty a.__proto__\nexport const z = 1;',
      "for (const id of ['__proto__', 'toString']) { use(id); }",
      "const keys = ['__proto__'];",
      "const s = '__proto__';",
      "it('原型鏈鍵（constructor／__proto__）不視為庫存', () => {});",
    ].join('\n');
    expect(scanSourceForForbiddenApis(ok)).toEqual([]);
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

  it('不誤判夾具：class constructor 與陣列字面值字串元素 → 通過', () => {
    const results = runIntegrityCheck(
      makeFixture("export class A { constructor() {} }\nexport const ids = ['constructor', '__proto__', 'toString'];\nfor (const i of ['constructor']) { void i; }\n"),
    );
    expect(results.find((r) => r.check === 'game-core-purity')?.ok).toBe(true);
  });

  it.each([
    ['M1-01', "export const time = Date['now']();\nexport const sample = Math['random']();\n"],
    ['M1-02', 'export const h = new Date().getHours();\nexport const d = new Date().getDay();\nexport const s = new Date().toLocaleString();\n'],
    ['M1-03', 'const clock = Date;\nconst entropy = Math;\nexport const t = clock.now();\nexport const r = entropy.random();\n'],
    ['R1-P1-alias', "const clock = self.Date;\nexport const t = clock.now();\nconst entropy = self.Math;\nexport const r = entropy.random();\n"],
    ['R1-P1-computed', "export const t = self.Date['now']();\nexport const r = self.Math['random']();\n"],
    ['R1-P1-optional', "export const t = self?.Date?.now();\nexport const r = self?.['Math'];\n"],
    ['R1-P1-multiline-member', 'const g = foo\n  .Date;\nexport const t = g.now();\n'],
    ['R1-P1-bracket-string', "export const t = foo['Date'].now();\n"],
    ['R1b-fn-constructor', "export const g = (() => {}).constructor('return this')();\n"],
    ['R1b-array-constructor', "export const g = [].constructor.constructor('return this')();\n"],
    ['R1b-computed-constructor', "export const g = x['constructor']['constructor']('return this')();\n"],
    ['R1b-reflect', "export const g = Reflect.get(Object, 'x');\n"],
    ['R2-poc-reflection', R2_POC],
    ['D3-getPrototypeOf', 'export const p = Object.getPrototypeOf(x);\n'],
    ['D3-setPrototypeOf', 'Object.setPrototypeOf(a, b);\n'],
    ['D3-getOwnPropertyDescriptor', "export const d = Object.getOwnPropertyDescriptor(a, 'k');\n"],
    ['D3-getOwnPropertyDescriptors', 'export const d = Object.getOwnPropertyDescriptors(a);\n'],
    ['D3-__proto__', 'export const p = a.__proto__;\n'],
    ['D3-defineProperty', "Object.defineProperty(a, 'k', { value: 1 });\n"],
    ['R1-P1-eval-Function',"export const a = (0, eval)('Date');\nexport const b = Function('return this')();\n"],
  ])('%s 探針夾具：game-core-purity 失敗', (_id, source) => {
    const results = runIntegrityCheck(makeFixture(source));
    const purity = results.find((r) => r.check === 'game-core-purity');
    expect(purity?.ok).toBe(false);
    expect(purity?.details.length).toBeGreaterThan(0);
  });
});
