/**
 * #324 批 4：packages/motion-physics 守門規則（設計稿 §7 (b3)～(b6) 與 game-core 反向規則）。
 * 開發自測，不等於獨立 QA 驗收。
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  checkGameCoreNoMotionPhysics,
  checkKotlinMotionPurity,
  KOTLIN_MOTION_DIR,
  checkMotionPhysicsImports,
  checkRuntimeDependencies,
  collectModuleSpecifiers,
  runMotionPhysicsChecks,
} from '../../scripts/check-shinuan-integrity.mjs';

const dirs: string[] = [];
afterEach(() => {
  while (dirs.length > 0) rmSync(dirs.pop() as string, { recursive: true, force: true });
});

const GOOD_PKG = JSON.stringify({
  dependencies: { '@shinuan/contracts': 'workspace:*' },
  exports: { '.': './src/index.ts', './orchestration': './src/orchestration/index.ts' },
});

interface FixtureOptions {
  readonly pkg?: string | null;
  readonly files?: Readonly<Record<string, string>>;
  readonly gameCoreFiles?: Readonly<Record<string, string>>;
  readonly gameCorePkg?: string;
  readonly noMotionPhysics?: boolean;
}

function makeFixture(opts: FixtureOptions = {}): string {
  const root = mkdtempSync(join(tmpdir(), 'mp-guard-'));
  dirs.push(root);
  const put = (rel: string, text: string): void => {
    const full = join(root, rel);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, text);
  };
  put('packages/game-core/package.json', opts.gameCorePkg ?? JSON.stringify({ dependencies: { '@shinuan/contracts': 'workspace:*' } }));
  for (const [rel, text] of Object.entries(opts.gameCoreFiles ?? { 'src/a.ts': 'export const a = 1;\n' })) {
    put(`packages/game-core/${rel}`, text);
  }
  if (!opts.noMotionPhysics) {
    if (opts.pkg !== null) put('packages/motion-physics/package.json', opts.pkg ?? GOOD_PKG);
    const files = opts.files ?? {
      'src/index.ts': "import { x } from './state';\nimport type { C } from '@shinuan/contracts';\nexport { x };\n",
      'src/state.ts': 'export const x = 1;\n',
      'src/orchestration/index.ts': "import { x } from '../state';\nimport type { C } from '@shinuan/contracts';\nexport { x };\n",
    };
    for (const [rel, text] of Object.entries(files)) put(`packages/motion-physics/${rel}`, text);
  }
  return root;
}

const byName = (root: string, name: string) => runMotionPhysicsChecks(root).find((r) => r.check === name);

describe('collectModuleSpecifiers', () => {
  it('取出 from／import／動態 import／require，並忽略註解內容', () => {
    const src = "import a from './a';\nexport * from '../b';\nconst c = import('x');\nconst d = require('y');\n// import z from 'zz';\n";
    expect(collectModuleSpecifiers(src).map((s) => s.specifier)).toEqual(['./a', '../b', 'x', 'y']);
  });
});

describe('collectModuleSpecifiers：跨行寫法（N-9）', () => {
  it('from 與字串分行、import( 換行皆能擷取且行號正確', () => {
    const src = "import {\n  a,\n} from\n  './a';\nconst c = import(\n  'x'\n);\nimport\n  'side';\n";
    expect(collectModuleSpecifiers(src)).toEqual([
      { line: 3, specifier: './a' },
      { line: 5, specifier: 'x' },
      { line: 8, specifier: 'side' },
    ]);
  });

  it('跨行違規 import 仍被 import 白名單檢查抓到', () => {
    const root = makeFixture({
      files: {
        'src/index.ts': "export { x } from './state';\n",
        'src/state.ts': "import { y } from\n  'lodash';\nexport const x = y;\n",
      },
    });
    const r = byName(root, 'motion-physics-imports');
    expect(r?.ok).toBe(false);
    expect(r?.details.join('\n')).toContain('lodash');
  });
});

describe('runMotionPhysicsChecks：乾淨夾具', () => {
  it('五項全數通過', () => {
    const results = runMotionPhysicsChecks(makeFixture());
    expect(results.map((r) => [r.check, r.ok])).toEqual([
      ['motion-physics-purity', true],
      ['motion-physics-imports', true],
      ['motion-physics-runtime-deps', true],
      ['game-core-no-motion-physics', true],
    ]);
  });
});

describe('(b6) fail-closed', () => {
  it('套件目錄缺失 → 全部相關檢核失敗', () => {
    const results = runMotionPhysicsChecks(makeFixture({ noMotionPhysics: true }));
    expect(results.filter((r) => r.check.startsWith('motion-physics')).every((r) => !r.ok)).toBe(true);
  });
  it('package.json 缺失 → runtime-deps 失敗', () => {
    expect(byName(makeFixture({ pkg: null }), 'motion-physics-runtime-deps')?.ok).toBe(false);
  });
});

describe('(b3) 純度', () => {
  it.each([
    'export const t = Date.now();\n',
    'export const r = Math.random();\n',
    'export const p = process.env;\n',
    'export const w = window;\n',
    "export const m = await import('x');\n",
    "import fs from 'fs';\n",
  ])('攔截 %s', (code) => {
    expect(byName(makeFixture({ files: { 'src/index.ts': code } }), 'motion-physics-purity')?.ok).toBe(false);
  });
  it('orchestration 子目錄同樣被掃描', () => {
    expect(byName(makeFixture({ files: { 'src/orchestration/a.ts': 'export const t = Date.now();\n' } }), 'motion-physics-purity')?.ok).toBe(false);
  });
});

describe('(b4) import 白名單', () => {
  it.each([
    ['game-core', "import { x } from '@shinuan/game-core';\n"],
    ['cat-rive-bridge', "import { x } from '@shinuan/cat-rive-bridge';\n"],
    ['mobile-overlay-core（反向）', "import { x } from '@shinuan/mobile-overlay-core';\n"],
    ['外部套件', "import { x } from 'lodash';\n"],
    ['node 內建', "import { x } from 'node:fs';\n"],
    ['跳出 src 的相對路徑', "import { x } from '../../game-core/src/a';\n"],
    ['動態 import', "const m = import('@shinuan/game-core');\n"],
    ['require', "const m = require('@shinuan/game-core');\n"],
    ['re-export', "export * from '@shinuan/game-core';\n"],
  ])('主入口攔截：%s', (_n, code) => {
    expect(byName(makeFixture({ files: { 'src/index.ts': code } }), 'motion-physics-imports')?.ok).toBe(false);
  });
  it.each([
    ['game-core', "import { x } from '@shinuan/game-core';\n"],
    ['跳出 src 的相對路徑', "import { x } from '../../../game-core/src/a';\n"],
    ['外部套件', "import { x } from 'zod';\n"],
  ])('orchestration 攔截：%s', (_n, code) => {
    expect(byName(makeFixture({ files: { 'src/orchestration/a.ts': code } }), 'motion-physics-imports')?.ok).toBe(false);
  });
  it('主入口不得相對引用 orchestration；orchestration 可引用 src 內其他檔', () => {
    expect(byName(makeFixture({ files: { 'src/index.ts': "export * from './orchestration/index';\n" } }), 'motion-physics-imports')?.ok).toBe(false);
    expect(byName(makeFixture({ files: { 'src/orchestration/a.ts': "import { x } from '../state';\nexport { x };\n" } }), 'motion-physics-imports')?.ok).toBe(true);
  });
  it('單檔 API：允許 @shinuan/contracts 子路徑', () => {
    const src = resolve('/r/packages/motion-physics/src');
    expect(checkMotionPhysicsImports("import a from '@shinuan/contracts/x';\n", join(src, 'a.ts'), src)).toEqual([]);
  });
});

describe('(b5) runtime 依賴與 exports', () => {
  it.each([
    ['外部依賴', JSON.stringify({ dependencies: { react: '^19.0.0' }, exports: { '.': 'a', './orchestration': 'b' } })],
    ['game-core 依賴', JSON.stringify({ dependencies: { '@shinuan/game-core': 'workspace:*' }, exports: { '.': 'a', './orchestration': 'b' } })],
    ['contracts 非 workspace', JSON.stringify({ dependencies: { '@shinuan/contracts': '^1.0.0' }, exports: { '.': 'a', './orchestration': 'b' } })],
    ['peerDependencies 外部', JSON.stringify({ peerDependencies: { react: '*' }, exports: { '.': 'a', './orchestration': 'b' } })],
    ['多一個 exports', JSON.stringify({ exports: { '.': 'a', './orchestration': 'b', './internal': 'c' } })],
    ['少一個 exports', JSON.stringify({ exports: { '.': 'a' } })],
    ['無 exports', JSON.stringify({ dependencies: {} })],
    ['非 JSON', '{ nope'],
  ])('攔截：%s', (_n, pkg) => {
    expect(byName(makeFixture({ pkg }), 'motion-physics-runtime-deps')?.ok).toBe(false);
  });
  it('checkRuntimeDependencies 泛化：自訂 allowed 與標籤', () => {
    expect(checkRuntimeDependencies('{"dependencies":{"a":"workspace:*"}}', 'x', ['a'])).toEqual([]);
    expect(checkRuntimeDependencies('{', 'x/package.json', ['a'])[0]).toContain('x/package.json');
  });
});

describe('game-core 反向規則', () => {
  it.each([
    ['套件指定字串', "import { x } from '@shinuan/motion-physics';\n"],
    ['子路徑', "import { x } from '@shinuan/motion-physics/orchestration';\n"],
    ['相對路徑', "import { x } from '../../../motion-physics/src/index';\n"],
    ['動態 import', "const m = import('@shinuan/motion-physics');\n"],
  ])('攔截：%s', (_n, code) => {
    expect(byName(makeFixture({ gameCoreFiles: { 'src/a.ts': code } }), 'game-core-no-motion-physics')?.ok).toBe(false);
  });
  it('game-core package.json 引用 motion-physics 亦攔截', () => {
    const pkg = JSON.stringify({ dependencies: { '@shinuan/motion-physics': 'workspace:*' } });
    expect(byName(makeFixture({ gameCorePkg: pkg }), 'game-core-no-motion-physics')?.ok).toBe(false);
  });
  it('單檔 API：game-core 內部相對引用不誤判', () => {
    const mp = resolve('/r/packages/motion-physics');
    expect(checkGameCoreNoMotionPhysics("import a from './b';\n", resolve('/r/packages/game-core/src/a.ts'), mp)).toEqual([]);
  });
});

describe('方向：mobile-overlay-core 依賴 motion-physics 不被阻擋', () => {
  it('守門規則不掃描 mobile-overlay-core（批 5 可新增 workspace 依賴）', () => {
    const root = makeFixture();
    mkdirSync(join(root, 'packages', 'mobile-overlay-core', 'src'), { recursive: true });
    writeFileSync(join(root, 'packages', 'mobile-overlay-core', 'src', 'a.ts'), "import { q } from '@shinuan/motion-physics';\nexport { q };\n");
    expect(runMotionPhysicsChecks(root).every((r) => r.ok)).toBe(true);
  });
});

describe('motion-kotlin-purity（#324 PR-2 批 4，D-263-52 P-7）', () => {
  const kotlinFixture = (files: Record<string, string> | null): string => {
    const root = mkdtempSync(join(tmpdir(), 'kt-guard-'));
    dirs.push(root);
    if (files !== null) {
      for (const [rel, text] of Object.entries(files)) {
        const full = join(root, KOTLIN_MOTION_DIR, rel);
        mkdirSync(dirname(full), { recursive: true });
        writeFileSync(full, text);
      }
    }
    return root;
  };

  it('乾淨檔案通過', () => {
    const src = 'package x\n// 一般註解\n/* 區塊註解 */\nclass A { fun f(): Int = 1; val s = "a//b" }\n';
    expect(checkKotlinMotionPurity(kotlinFixture({ 'A.kt': src })).ok).toBe(true);
  });

  it.each([
    ['kotlin.random', 'import kotlin.random.Random\n'],
    ['android.', 'import android.os.Handler\n'],
    ['System.currentTimeMillis', 'val t = System.currentTimeMillis()\n'],
    ['System.nanoTime', 'val t = System.nanoTime()\n'],
    ['SystemClock', 'val t = SystemClock.uptimeMillis()\n'],
    ['Math.random', 'val r = Math.random()\n'],
    ['java.util.Random', 'val r = java.util.Random(1L)\n'],
    ['ThreadLocalRandom', 'val r = ThreadLocalRandom.current().nextInt()\n'],
    ['java.time.', 'val t = java.time.Instant.now()\n'],
  ])('攔截 %s', (rule, line) => {
    const r = checkKotlinMotionPurity(kotlinFixture({ 'sub/Bad.kt': `package x\n${line}` }));
    expect(r.ok).toBe(false);
    expect(r.details.join('\n')).toContain(`[${rule}]`);
    expect(r.details.join('\n')).toContain('sub/Bad.kt:2');
  });

  it.each([
    ['字串含 // 之後的呼叫', 'val u = "https://" + System.currentTimeMillis()\n', 'System.currentTimeMillis'],
    ['字串含 /* 之後的呼叫', 'val u = "a/*b" + System.nanoTime()\n', 'System.nanoTime'],
    ['原始字串含 // 之後的呼叫', 'val u = """x//y""" + Math.random()\n', 'Math.random'],
    ['字元字面值為引號', "val q = '\"'; val t = System.currentTimeMillis() // \"\n", 'System.currentTimeMillis'],
    ['跳脫引號後的 //', 'val u = "a\\"//" + java.time.Instant.now()\n', 'java.time.'],
    ['字串模板內的呼叫', 'val u = "t=${System.currentTimeMillis()}"\n', 'System.currentTimeMillis'],
    ['巢狀區塊註解結束後的呼叫', '/* a /* b */ c */ val t = System.nanoTime()\n', 'System.nanoTime'],
    // #334 Codex R2（D-263-53）：字串模板 ${…} 內的巢狀字串
    ['模板內巢狀字串含 //', 'val s = "${foo("x//y")}" + System.nanoTime()\n', 'System.nanoTime'],
    ['模板內 lambda 大括號與巢狀字串', 'val s = "${xs.map { "a//b" }}" + System.currentTimeMillis()\n', 'System.currentTimeMillis'],
    ['多層模板', 'val s = "${"${"x//"}"}" + Math.random()\n', 'Math.random'],
    ['原始字串模板內巢狀字串含 //', 'val s = """${foo("x//y")}""" + System.nanoTime()\n', 'System.nanoTime'],
    ['模板內字串含 } 後接 //', 'val s = "${foo("}")}//x" + java.time.Instant.now()\n', 'java.time.'],
    ['模板內字元字面值為引號', 'val s = "${c == \'"\'}//" + System.nanoTime()\n', 'System.nanoTime'],
  ])('整檔直接掃描（#334 Codex R1～R3，D-263-54）：%s 仍被攔截', (_label, line, rule) => {
    const r = checkKotlinMotionPurity(kotlinFixture({ 'S.kt': `package x\n${line}` }));
    expect(r.ok).toBe(false);
    expect(r.details.join('\n')).toContain(`[${rule}]`);
    expect(r.details.join('\n')).toContain('S.kt:2');
  });

  it('未閉合字串（反斜線緊接換行）不遮蔽下一行（#334 Codex R3）', () => {
    const src = 'package x\nval s = "abc\\\nval u = "//" + System.nanoTime()\n';
    const r = checkKotlinMotionPurity(kotlinFixture({ 'U.kt': src }));
    expect(r.details).toEqual([expect.stringContaining('U.kt:3 [System.nanoTime]')]);
  });

  it('註解內的禁用字也攔截，行號正確（D-263-54 刻意取捨）', () => {
    const src = 'package x\n// import kotlin.random.Random\n/* a\nSystem.nanoTime() */\nclass A\n';
    const r = checkKotlinMotionPurity(kotlinFixture({ 'C.kt': src }));
    expect(r.ok).toBe(false);
    expect(r.details).toEqual([
      expect.stringContaining('C.kt:2 [kotlin.random]'),
      expect.stringContaining('C.kt:4 [System.nanoTime]'),
    ]);
  });

  it('目錄缺失 fail-closed', () => {
    expect(checkKotlinMotionPurity(kotlinFixture(null)).ok).toBe(false);
  });

  it('實際 repo 目前乾淨', () => {
    expect(checkKotlinMotionPurity(resolve(__dirname, '..', '..')).ok).toBe(true);
  });
});
