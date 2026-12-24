/** 套件純淨度：只能是不碰平台的純 TypeScript，且只依賴核心套件，手機與網頁才能共用（#338、#350）。 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ALLOWED = ['@shinuan/adoption-flow', '@shinuan/cat-rive-bridge', '@shinuan/game-core', '@shinuan/motion-physics'];
/** 只有 ESM 子路徑，沒有平台程式。 */
const ALLOWED_SUBPATHS = ['@shinuan/motion-physics/orchestration'];
const root = join(import.meta.dirname, '..');
const sources = readdirSync(join(root, 'src'), { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.tsx?$/.test(f))
  .map((f) => ({ file: f, code: readFileSync(join(root, 'src', f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '') }));

describe('@shinuan/pet-session 純淨度', () => {
  it('掃描到原始碼', () => {
    expect(sources.map((s) => s.file)).toContain('home-room.ts');
  });

  it('只引用套件內相對路徑與核心套件', () => {
    const imports = sources.flatMap((s) => [...s.code.matchAll(/(?:\bfrom|\bimport|\brequire)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]!));
    expect(imports.filter((i) => !i.startsWith('./') && ![...ALLOWED, ...ALLOWED_SUBPATHS].includes(i))).toEqual([]);
  });

  it('不使用平台 API、系統時間或隨機數', () => {
    const banned = /\b(?:window|document|navigator|globalThis|process|localStorage|fetch|performance)\b|(?<![.\w])set(?:Timeout|Interval)\s*\(|\bMath\s*\.\s*random\b|\bDate\b/;
    expect(sources.filter((s) => banned.test(s.code)).map((s) => s.file)).toEqual([]);
  });

  it('package.json 只依賴核心套件（workspace 連結），沒有第三方套件', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as Record<string, unknown>;
    expect(pkg.dependencies).toEqual(Object.fromEntries(ALLOWED.map((name) => [name, 'workspace:*'])));
    for (const key of ['devDependencies', 'peerDependencies', 'optionalDependencies']) expect(pkg[key]).toBeUndefined();
  });

  it('不以健康數值自行判斷危急', () => {
    expect(sources.filter((s) => /\bhealth\b[^;\n]{0,20}[<>]=?|HEALTH_CRITICAL_BELOW/.test(s.code)).map((s) => s.file)).toEqual([]);
  });

  it('核心套件不得反向引用本套件', () => {
    for (const name of ALLOWED) {
      const pkg = readFileSync(join(root, '..', name.replace('@shinuan/', ''), 'package.json'), 'utf8');
      expect(pkg).not.toContain('@shinuan/pet-session');
    }
  });
});
