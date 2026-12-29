import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { FACE_LINE_SLOT_NAMES } from '../../packages/cat-compositor/src/index';
import {
  FACE_LINE_FILES,
  PRD_RELATIVE_PATH,
  SIDE_ASSET_REGISTRIES,
  checkGameCoreRuntimeDependencies,
  checkPrdBytes,
  checkRivContractCopies,
  checkRivManifest,
  checkFaceLineFiles,
  checkSideAssetFiles,
  gitignoreHasProtectedRule,
  isInsideProtectedDir,
  runIntegrityCheck,
  scanSourceForForbiddenApis,
} from '../../scripts/check-shinuan-integrity.mjs';

const encoder = new TextEncoder();
const GOOD_TITLE = '# 拾暖伴伴 (shinuan) AI 虛擬桌寵專案規格與需求書 (Master PRD v2.1.40)\n\nbody\n';

describe('integrity (a): .gitignore rule', () => {
  it('accepts a .gitignore containing the protected rule', () => {
    expect(gitignoreHasProtectedRule('node_modules/\r\n/docs/PO-step-by-step/\r\n')).toBe(true);
  });

  it('rejects a .gitignore without the exact rule', () => {
    expect(gitignoreHasProtectedRule('node_modules/\n# /docs/PO-step-by-step/\ndocs/\n')).toBe(false);
  });
});

describe('integrity (b): game-core forbidden API scan', () => {
  const cases: [string, string][] = [
    ['window', 'const w = window.innerWidth;'],
    ['document', 'document.title = "x";'],
    ['process', 'const e = process.env;'],
    ['Date.now', 'const t = Date.now();'],
    ['Math.random', 'const r = Math.random();'],
    ['getTimezoneOffset', 'const o = new Date(0).getTimezoneOffset();'],
    ['module:fs', "import { readFileSync } from 'fs';"],
    ['module:node:fs', "import fs from 'node:fs';"],
    ['module:path', "import { join } from 'path';"],
    ['module:node:path', "const p = require('node:path');"],
    ['module:react', "import React from 'react';"],
    ['module:react-native', "const m = await import('react-native');"],
  ];

  it.each(cases)('flags %s', (rule, source) => {
    expect(scanSourceForForbiddenApis(source).map((f) => f.rule)).toContain(rule);
  });

  it('getTimezoneOffset 詞邊界（S4-02 B-1-A）：主機 Date#getTimezoneOffset() 仍攔截，注入介面 Clock.getTimezoneOffsetMinutes() 不誤判', () => {
    expect(scanSourceForForbiddenApis('const o = new Date(0).getTimezoneOffset();').map((f) => f.rule)).toContain('getTimezoneOffset');
    expect(scanSourceForForbiddenApis('const tz = clock.getTimezoneOffsetMinutes();')).toEqual([]);
  });

  it('ignores forbidden words inside comments', () => {
    const source = '// uses window and process\n/* Math.random() Date.now() */\nexport const ok = 1;\n';
    expect(scanSourceForForbiddenApis(source)).toEqual([]);
  });

  it('does not flag similar identifiers', () => {
    const source = 'const windowSize = 1; const myProcess = 2; const pathLength = 3;\n';
    expect(scanSourceForForbiddenApis(source)).toEqual([]);
  });

  // SHINUAN-S1-02C N-01：逃逸寫法負向測試
  const evasionCases: [string, string][] = [
    ['window', 'export const w = `${window.innerWidth}px`;'],
    ['process', 'export const e = `${process.env.HOME}`;'],
    ['globalThis/global', "export const w = globalThis['win' + 'dow'];"],
    ['globalThis/global', 'export const p = globalThis["pro" + "cess"];'],
    ['globalThis/global', "export const f = globalThis['fetch'];"],
    ['globalThis/global', 'export const g = globalThis?.[key];'],
    ['globalThis/global', "export const g = global ['process'];"],
    ['globalThis/global', 'export const t = globalThis[`win${"dow"}`];'],
    ['fetch', "export const r = fetch('https://example.com');"],
    ['dynamic-import', "export const m = import('node:' + 'fs');"],
    ['dynamic-import', 'export const m = await import(moduleName);'],
    ['dynamic-import', 'export const m = import ( `./${name}` );'],
  ];

  it.each(evasionCases)('flags evasion pattern %s: %s', (rule, source) => {
    expect(scanSourceForForbiddenApis(source).map((f) => f.rule)).toContain(rule);
  });

  // S1-02C R2 NB-01：別名繞過（const g = globalThis; g[key]）
  it.each([
    ['globalThis alias', "const g = globalThis;\nconst key = 'win' + 'dow';\nexport const w = g[key];\n", 1],
    ['global alias', 'const root = global;\nexport const p = root[name];\n', 1],
    ['destructured alias', 'const { setTimeout: t } = globalThis;\n', 1],
    ['passed as argument', 'export const r = Reflect.get(globalThis, k);\n', 1],
    ['optional chaining', 'export const v = globalThis?.foo;\n', 1],
  ] as const)('flags %s via the standalone globalThis/global rule', (_name, source, line) => {
    const findings = scanSourceForForbiddenApis(source).filter((f) => f.rule === 'globalThis/global');
    expect(findings.map((f) => f.line)).toEqual([line]);
  });

  it('does not flag static imports or similar identifiers for the new rules', () => {
    const source =
      "import { x } from './x';\nexport { y } from './y';\nconst prefetchCount = 1; const globalThisLike = 2; const myImport = (a: number) => a;\n" +
      'const isGlobal = 1; const globalSeed = 2; const v = settings.global;\n';
    expect(scanSourceForForbiddenApis(source)).toEqual([]);
  });

  it('reports correct line numbers', () => {
    const source = '/*\n multi-line\n*/\nconst t = Date.now();\n';
    expect(scanSourceForForbiddenApis(source)).toEqual([
      { line: 4, rule: 'Date.now', text: 'const t = Date.now();' },
    ]);
  });
});

describe('integrity (c): Master PRD bytes', () => {
  it('accepts a UTF-8 (no BOM) file titled Master PRD v2.1.40', () => {
    expect(checkPrdBytes(encoder.encode(GOOD_TITLE))).toEqual([]);
  });

  it('rejects a BOM', () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...encoder.encode(GOOD_TITLE)]);
    expect(checkPrdBytes(bytes).join('\n')).toContain('BOM');
  });

  it('rejects an older version title', () => {
    const bytes = encoder.encode('# **Master PRD v2.1.33**\n');
    expect(checkPrdBytes(bytes).join('\n')).toContain('v2.1.40');
  });

  it('rejects a lookalike version such as v2.1.400', () => {
    expect(checkPrdBytes(encoder.encode('# Master PRD v2.1.400\n'))).not.toEqual([]);
  });

  it('rejects invalid UTF-8', () => {
    expect(checkPrdBytes(new Uint8Array([0x23, 0x20, 0xff, 0xfe]))).not.toEqual([]);
  });
});

describe('integrity (b2): game-core runtime dependencies', () => {
  const pkg = (extra: Record<string, unknown> = {}) => JSON.stringify({ name: '@shinuan/game-core', private: true, ...extra });

  it('accepts no runtime dependencies', () => {
    expect(checkGameCoreRuntimeDependencies(pkg())).toEqual([]);
  });

  it('accepts the internal @shinuan/contracts workspace link', () => {
    expect(checkGameCoreRuntimeDependencies(pkg({ dependencies: { '@shinuan/contracts': 'workspace:*' } }))).toEqual([]);
  });

  it.each([
    ['dependencies', { react: '^19.0.0' }],
    ['dependencies', { '@shinuan/contracts': 'workspace:*', 'node-fetch': '^3.0.0' }],
    ['peerDependencies', { 'react-native': '*' }],
    ['optionalDependencies', { fsevents: '*' }],
    ['dependencies', { '@shinuan/config-loader': 'workspace:*' }],
  ])('rejects external runtime dependency in %s: %j', (field, deps) => {
    expect(checkGameCoreRuntimeDependencies(pkg({ [field]: deps }))).not.toEqual([]);
  });

  it('rejects @shinuan/contracts from a non-workspace source', () => {
    expect(checkGameCoreRuntimeDependencies(pkg({ dependencies: { '@shinuan/contracts': '^1.0.0' } }))).not.toEqual([]);
  });

  it('rejects malformed package.json or dependency fields', () => {
    expect(checkGameCoreRuntimeDependencies('{ not json')).not.toEqual([]);
    expect(checkGameCoreRuntimeDependencies('[]')).not.toEqual([]);
    expect(checkGameCoreRuntimeDependencies(pkg({ dependencies: ['react'] }))).not.toEqual([]);
  });
});

describe('integrity: protected directory guard', () => {
  it('detects paths inside docs/PO-step-by-step', () => {
    const repo = join(tmpdir(), 'shinuan-fake-repo');
    expect(isInsideProtectedDir(repo, join(repo, 'docs', 'PO-step-by-step'))).toBe(true);
    expect(isInsideProtectedDir(repo, join(repo, 'docs', 'PO-step-by-step', 'x'))).toBe(true);
    expect(isInsideProtectedDir(repo, join(repo, 'docs', 'PRD'))).toBe(false);
    expect(isInsideProtectedDir(repo, join(repo, 'packages', 'game-core'))).toBe(false);
  });
});

describe('integrity: runIntegrityCheck on a temporary fixture repo', () => {
  let root = '';

  afterEach(() => {
    if (root) rmSync(root, { recursive: true, force: true });
    root = '';
  });

  function makeFixture(
    gameCoreSource: string,
    prd: string,
    gitignore = '/docs/PO-step-by-step/\n',
    packageJson: string | null = '{ "name": "@shinuan/game-core", "dependencies": { "@shinuan/contracts": "workspace:*" } }\n',
  ): string {
    root = mkdtempSync(join(tmpdir(), 'shinuan-integrity-'));
    writeFileSync(join(root, '.gitignore'), gitignore);
    mkdirSync(join(root, 'packages', 'game-core', 'src'), { recursive: true });
    if (packageJson !== null) writeFileSync(join(root, 'packages', 'game-core', 'package.json'), packageJson);
    writeFileSync(join(root, 'packages', 'game-core', 'src', 'index.ts'), gameCoreSource);
    const depDir = join(root, 'packages', 'game-core', 'node_modules', 'dep');
    mkdirSync(depDir, { recursive: true });
    writeFileSync(join(depDir, 'index.js'), 'window.x = 1;\n');
    const prdPath = join(root, PRD_RELATIVE_PATH);
    mkdirSync(dirname(prdPath), { recursive: true });
    writeFileSync(prdPath, prd);
    return root;
  }

  it('passes all checks on a clean fixture (node_modules is skipped)', () => {
    const results = runIntegrityCheck(makeFixture('export const x = 1;\n', GOOD_TITLE));
    expect(results.map((r) => [r.check, r.ok])).toEqual([
      ['gitignore', true],
      ['game-core-purity', true],
      ['game-core-runtime-deps', true],
      ['master-prd', true],
    ]);
  });

  it('fails each check on a violating fixture', () => {
    const results = runIntegrityCheck(
      makeFixture(
        'export const t = Math.random();\n',
        '# Master PRD v2.1.28\n',
        'node_modules/\n',
        '{ "dependencies": { "react": "^19.0.0" } }\n',
      ),
    );
    expect(results.map((r) => [r.check, r.ok])).toEqual([
      ['gitignore', false],
      ['game-core-purity', false],
      ['game-core-runtime-deps', false],
      ['master-prd', false],
    ]);
  });

  it('fails game-core-purity on template-literal / globalThis / dynamic import evasions', () => {
    const source = 'export const a = `${window.innerWidth}`;\nexport const b = globalThis["x"];\nexport const c = import(name);\n';
    const purity = runIntegrityCheck(makeFixture(source, GOOD_TITLE)).find((r) => r.check === 'game-core-purity');
    expect(purity?.ok).toBe(false);
    expect(purity?.details.length).toBe(3);
  });

  it('fails game-core-runtime-deps when package.json is missing (fail-closed)', () => {
    const deps = runIntegrityCheck(makeFixture('export const x = 1;\n', GOOD_TITLE, undefined, null)).find(
      (r) => r.check === 'game-core-runtime-deps',
    );
    expect(deps?.ok).toBe(false);
  });
});

describe('integrity (d): .riv manifest 槽數固定 53（#292、#395）', () => {
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  /** 除槽數外全部合規的 manifest 與實體檔，讓失敗原因只可能來自槽數。 */
  const slotName = (i: number): string => FACE_LINE_FILES[i - 44]?.name ?? `slot${i}`;
  const build = (slotCount: number, nameAt: (i: number) => string = slotName): string => {
    const root = mkdtempSync(join(tmpdir(), 'riv-manifest-'));
    dirs.push(root);
    const dir = join(root, 'assets', 'rive');
    mkdirSync(dir, { recursive: true });
    const bytes = encoder.encode('fake riv');
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    const version = sha256.slice(0, 12);
    const versionedFile = `shinuan_cat_core.${version}.riv`;
    for (const f of ['shinuan_cat_core.riv', versionedFile]) writeFileSync(join(dir, f), bytes);
    writeFileSync(
      join(dir, 'shinuan_cat_core.manifest.json'),
      JSON.stringify({
        file: 'shinuan_cat_core.riv',
        versionedFile,
        version,
        sha256,
        size: bytes.length,
        slots: Array.from({ length: slotCount }, (_, i) => ({ name: nameAt(i), assetId: i + 1, uniqueName: `${nameAt(i)}-${i + 1}` })),
        vmProperties: Array.from({ length: 14 }, () => ({})),
      }),
    );
    return root;
  };

  it('53 槽 → ok', () => {
    expect(checkRivManifest(build(53))).toMatchObject({ ok: true, details: [] });
  });
  it.each([44, 52, 54])('%i 槽 → 只因槽數 FAIL', (n) => {
    const r = checkRivManifest(build(n));
    expect(r.ok).toBe(false);
    expect(r.details).toHaveLength(1);
    expect(r.details[0]).toContain('exactly 53 entries');
  });
  it('嘴線或閉眼線錯名、錯序 → FAIL 並指出位置', () => {
    const wrong = checkRivManifest(build(53, (i) => (i === 52 ? 'eyelid_expr__sleepy__linework' : slotName(i))));
    expect(wrong.details).toEqual(['slots[52] must be eyelid_expr__sleepy_half__linework.']);
    const swapped = checkRivManifest(build(53, (i) => slotName(i === 44 ? 45 : i === 45 ? 44 : i)));
    expect(swapped.ok).toBe(false);
    expect(swapped.details).toHaveLength(2);
  });
});

describe('integrity (e): .riv 契約副本一致性（D-262-05）', () => {
  const SHA = 'a'.repeat(64);
  const VER = SHA.slice(0, 12);
  const generated = (header: string, sha = SHA, size = 100): string =>
    `${header}\n\nexport const RIV_MANIFEST_SHA256 = "${sha}";\nexport const RIV_MANIFEST_SIZE = ${size};\nexport const X = 1;\n`;
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  const build = (o: { size?: number; sliceBodyExtra?: string; assetsVersion?: string; regSha?: string; skip?: string } = {}): string => {
    const root = mkdtempSync(join(tmpdir(), 'riv-contract-'));
    dirs.push(root);
    const put = (rel: string, text: string): void => {
      if (o.skip === rel) return;
      mkdirSync(dirname(join(root, rel)), { recursive: true });
      writeFileSync(join(root, rel), text);
    };
    put('assets/rive/shinuan_cat_core.manifest.json', JSON.stringify({ version: VER, sha256: SHA, size: 100 }));
    put('apps/android-rive-spike/src/rivManifest.generated.ts', generated('// spike', SHA, o.size ?? 100));
    put('apps/android-vertical-slice/src/rive-stage/rivManifest.generated.ts', generated('// slice') + (o.sliceBodyExtra ?? ''));
    put(
      'apps/android-vertical-slice/src/rive-stage/rive-assets.ts',
      `const id = require('../../../../assets/rive/shinuan_cat_core.${o.assetsVersion ?? VER}.riv') as number;\n`,
    );
    put(
      'assets/registry/rive.registry.json',
      JSON.stringify({ assets: [{ output: { file: `assets/rive/shinuan_cat_core.${VER}.riv`, sha256: o.regSha ?? SHA } }] }),
    );
    return root;
  };

  it('全部一致 → ok', () => {
    expect(checkRivContractCopies(build())).toMatchObject({ ok: true, details: [] });
  });
  it('size 不符 → FAIL', () => {
    const r = checkRivContractCopies(build({ size: 99 }));
    expect(r.ok).toBe(false);
    expect(r.details.join('\n')).toContain('RIV_MANIFEST_SIZE');
  });
  it('兩份 generated 本體不同 → FAIL', () => {
    const r = checkRivContractCopies(build({ sliceBodyExtra: 'export const Y = 2;\n' }));
    expect(r.ok).toBe(false);
    expect(r.details.join('\n')).toContain('differ');
  });
  it('rive-assets.ts 版本號不符 → FAIL', () => {
    const r = checkRivContractCopies(build({ assetsVersion: 'bbbbbbbbbbbb' }));
    expect(r.ok).toBe(false);
    expect(r.details.join('\n')).toContain('rive-assets.ts');
  });
  it('registry sha256 不符 → FAIL', () => {
    const r = checkRivContractCopies(build({ regSha: 'c'.repeat(64) }));
    expect(r.ok).toBe(false);
    expect(r.details.join('\n')).toContain('rive.registry.json');
  });
  it.each([
    'assets/rive/shinuan_cat_core.manifest.json',
    'apps/android-rive-spike/src/rivManifest.generated.ts',
    'apps/android-vertical-slice/src/rive-stage/rive-assets.ts',
    'assets/registry/rive.registry.json',
  ])('檔案缺少 %s → FAIL 不丟例外', (skip) => {
    const r = checkRivContractCopies(build({ skip }));
    expect(r.ok).toBe(false);
    expect(r.details.join('\n')).toContain('not found');
  });
});

describe('integrity (b8)：9 張嘴線與閉眼線圖檔都存在（#395）', () => {
  const REPO = join(import.meta.dirname, '..', '..');
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  const build = (skip?: string): string => {
    const root = mkdtempSync(join(tmpdir(), 'face-lines-'));
    dirs.push(root);
    for (const { file } of FACE_LINE_FILES) {
      if (file === skip) continue;
      mkdirSync(dirname(join(root, file)), { recursive: true });
      writeFileSync(join(root, file), 'png');
    }
    return root;
  };
  it('名稱與順序和 cat-compositor 相同', () => {
    expect(FACE_LINE_FILES.map((f) => f.name)).toEqual([...FACE_LINE_SLOT_NAMES]);
  });
  it('齊全 → ok', () => {
    expect(checkFaceLineFiles(build())).toMatchObject({ ok: true, details: [] });
  });
  it.each(FACE_LINE_FILES.map((f) => f.file))('缺 %s → 失敗並只列出該檔', (file) => {
    expect(checkFaceLineFiles(build(file))).toMatchObject({ ok: false, details: [`missing ${file}.`] });
  });
  it('正式 Repo 齊全，且執行腳本時會跑這項檢查', () => {
    expect(checkFaceLineFiles(REPO)).toMatchObject({ ok: true, details: [] });
    const script = readFileSync(join(REPO, 'scripts', 'check-shinuan-integrity.mjs'), 'utf8');
    expect(script).toMatch(/const results = \[.*checkFaceLineFiles\(repoRoot\)/);
  });
});

describe('integrity (b7)：登錄的側面圖檔都存在（#292）', () => {
  const REPO = join(import.meta.dirname, '..', '..');
  const dirs: string[] = [];
  afterEach(() => {
    for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true });
  });
  const RIG = ['assets/cats/side_rig/a.png', 'assets/cats/side_rig/b.png'];
  const WALK = ['assets/cats/side_walk/c.png'];
  const POSE = ['assets/cats/poses/body_torso__pose_side_crouch__fur_base.png'];
  /** 登錄與圖檔齊全的暫存庫；`skip` 的檔案不寫入。 */
  const build = (skip: readonly string[] = [], rig: readonly string[] = RIG): string => {
    const root = mkdtempSync(join(tmpdir(), 'side-assets-'));
    dirs.push(root);
    const write = (rel: string, text: string): void => {
      if (skip.includes(rel)) return;
      mkdirSync(dirname(join(root, rel)), { recursive: true });
      writeFileSync(join(root, rel), text);
    };
    const registry = (rel: string, files: readonly string[]): void => write(rel, JSON.stringify({ assets: files.map((file) => ({ output: { file } })) }));
    registry('assets/registry/side_rig.registry.json', rig);
    registry('assets/registry/side_walk.registry.json', WALK);
    // 非側面的姿勢圖不在本項檢查範圍，故意不寫入檔案。
    registry('assets/registry/poses.registry.json', [...POSE, 'assets/cats/poses/body_torso__pose_loaf__fur_base.png']);
    for (const f of [...RIG, ...WALK, ...POSE]) write(f, 'png');
    return root;
  };

  it('齊全 → ok', () => {
    expect(checkSideAssetFiles(build())).toMatchObject({ ok: true, details: [] });
  });
  it.each([...RIG, ...WALK, ...POSE])('缺 %s → 失敗並只列出該檔名', (file) => {
    const r = checkSideAssetFiles(build([file]));
    expect(r.ok).toBe(false);
    expect(r.details).toHaveLength(1);
    expect(r.details[0]).toContain(file);
  });
  it.each(SIDE_ASSET_REGISTRIES.map((r) => r.registry))('缺登錄 %s → 失敗，不丟例外', (registry) => {
    const r = checkSideAssetFiles(build([registry]));
    expect(r.ok).toBe(false);
    expect(r.details.join('\n')).toContain(registry);
  });
  it('登錄是空的 → 失敗', () => {
    expect(checkSideAssetFiles(build([], []))).toMatchObject({ ok: false });
  });
  it('正式 Repo 齊全，且執行腳本時會跑這項檢查', () => {
    expect(checkSideAssetFiles(REPO)).toMatchObject({ ok: true, details: [] });
    const script = readFileSync(join(REPO, 'scripts', 'check-shinuan-integrity.mjs'), 'utf8');
    expect(script).toMatch(/const results = \[.*checkSideAssetFiles\(repoRoot\)/);
  });
});
