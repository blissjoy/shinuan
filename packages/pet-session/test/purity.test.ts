/** 套件純淨度：只能是零依賴的純 TypeScript，手機與網頁才能共用。 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(import.meta.dirname, '..');
const sources = readdirSync(join(root, 'src'), { recursive: true, encoding: 'utf8' })
  .filter((f) => /\.tsx?$/.test(f))
  .map((f) => ({ file: f, code: readFileSync(join(root, 'src', f), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '') }));

describe('@shinuan/pet-session 純淨度', () => {
  it('掃描到原始碼', () => {
    expect(sources.map((s) => s.file)).toContain('home-room.ts');
  });

  it('只引用套件內相對路徑', () => {
    const imports = sources.flatMap((s) => [...s.code.matchAll(/(?:\bfrom|\bimport|\brequire)\s*\(?\s*['"]([^'"]+)['"]/g)].map((m) => m[1]!));
    expect(imports.filter((i) => !i.startsWith('./'))).toEqual([]);
  });

  it('不使用平台 API、系統時間或隨機數', () => {
    const banned = /\b(?:window|document|navigator|globalThis|process|localStorage|fetch|setTimeout|setInterval|performance)\b|\bMath\s*\.\s*random\b|\bDate\b/;
    expect(sources.filter((s) => banned.test(s.code)).map((s) => s.file)).toEqual([]);
  });

  it('package.json 沒有任何依賴', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as Record<string, unknown>;
    for (const key of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) expect(pkg[key]).toBeUndefined();
  });
});
