/**
 * 原始碼守門（靜態掃描 `apps/web-vertical-slice/src/`）：
 * - U-9：元件不得寫死色碼／尺寸（唯一例外為 token 注入器 `src/view-model/ui-tokens.ts`）；引用之文字＋底色配對須已宣告於 ui-tokens.v1.json。
 * - Q3 規則①：只有 `src/rive-stage/` 可 import `@shinuan/cat-rive-web`、`@rive-app/webgl2`。
 * - Q3 規則②：不呼叫 `writeProperties()`（舊 `writeInputs()` 亦禁）。
 * - E5：不使用隨機數；E1：不 import `apps/*`；核心只消費公開入口（不 import `/node` 子路徑）。
 * - U-8：字型 @font-face 與 assets/fonts/jf-openhuninn-2.1/SOURCE.md 之 SHA-256 一致。
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { knownPairIds } from '../src/view-model/ui-tokens';

const APP = resolve(import.meta.dirname, '..');
const SRC = join(APP, 'src');
const REPO = resolve(APP, '..', '..');

function listFiles(dir: string, exts: readonly string[]): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile() && exts.some((e) => d.name.endsWith(e)))
    .map((d) => join(d.parentPath, d.name));
}

const SOURCES = listFiles(SRC, ['.ts', '.tsx', '.css']).map((f) => ({ rel: relative(SRC, f).split('\\').join('/'), text: readFileSync(f, 'utf8') }));

/** 去除區塊與行註解（避免註解中之說明文字誤判）。 */
function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
}

describe('U-9：不寫死色碼／尺寸', () => {
  const TOKEN_INJECTOR = 'view-model/ui-tokens.ts';
  const RULES: Array<readonly [string, RegExp]> = [
    ['十六進位色碼', /#[0-9A-Fa-f]{3,8}\b/],
    ['rgb()/rgba()', /\brgba?\s*\(/],
    ['hsl()/hsla()', /\bhsla?\s*\(/],
    ['長度單位常數', /(?<![\w-])\d+(\.\d+)?(px|rem|em|pt|vh|vw)\b/],
  ];

  it('掃描到原始碼', () => {
    expect(SOURCES.length).toBeGreaterThan(10);
    expect(SOURCES.some((s) => s.rel === 'styles/app.css')).toBe(true);
  });

  it('除 token 注入器外，src 內無寫死之色碼與長度', () => {
    const findings: string[] = [];
    for (const s of SOURCES) {
      if (s.rel === TOKEN_INJECTOR) continue;
      stripComments(s.text)
        .split('\n')
        .forEach((line, i) => {
          for (const [name, re] of RULES) if (re.test(line)) findings.push(`${s.rel}:${i + 1} [${name}] ${line.trim()}`);
        });
    }
    expect(findings, findings.join('\n')).toEqual([]);
  });

  it('引用之文字＋底色配對 id 皆已宣告於 ui-tokens.v1.json', () => {
    const known = knownPairIds();
    const used = new Set<string>();
    const re = /['"]((?:page|card|sheet|button|chip|locked)\.[A-Za-z]+)['"]/g;
    for (const s of SOURCES) for (const m of s.text.matchAll(re)) used.add(m[1]!);
    expect(used.size).toBeGreaterThan(5);
    expect([...used].filter((u) => !known.has(u))).toEqual([]);
  });
});

describe('Q3：Rive 呼叫集中與不寫入 ViewModel 屬性', () => {
  const RIVE_IMPORT = /from\s+['"](@shinuan\/cat-rive-web|@rive-app\/webgl2)(\/[^'"]*)?['"]|import\(\s*['"](@shinuan\/cat-rive-web|@rive-app\/webgl2)/;

  it('只有 src/rive-stage/ import @shinuan/cat-rive-web 或 @rive-app/webgl2', () => {
    const offenders = SOURCES.filter((s) => !s.rel.startsWith('rive-stage/') && RIVE_IMPORT.test(s.text)).map((s) => s.rel);
    expect(offenders).toEqual([]);
    expect(SOURCES.filter((s) => s.rel.startsWith('rive-stage/') && RIVE_IMPORT.test(s.text)).length).toBeGreaterThan(0);
  });

  it('只有 src/rive-stage/ 可呼叫 writeProperties()（PO D12 解鎖 Web 貓窩互動；仍禁止舊 writeInputs）', () => {
    const outsideWrite = SOURCES.filter((s) => !s.rel.startsWith('rive-stage/') && /\.writeProperties\s*\(|\bwriteCatMainVMProperties\s*\(/.test(stripComments(s.text))).map((s) => s.rel);
    const legacyWrite = SOURCES.filter((s) => /\.writeInputs\s*\(|\bwriteCatMainSMInputs\s*\(/.test(stripComments(s.text))).map((s) => s.rel);
    expect(outsideWrite).toEqual([]);
    expect(legacyWrite).toEqual([]);
  });
});

describe('其他邊界', () => {
  it('不使用隨機數（E5）', () => {
    const offenders = SOURCES.filter((s) => /Math\s*\.\s*random|getRandomValues|randomUUID/.test(stripComments(s.text))).map((s) => s.rel);
    expect(offenders).toEqual([]);
  });

  it('不 import 其他 apps，也不 import /node 子路徑', () => {
    const offenders = SOURCES.filter((s) => /from\s+['"][^'"]*(rive-web-spike|android-rive-spike|local-sandbox|local-cli)[^'"]*['"]|['"]@shinuan\/[\w-]+\/node['"]/.test(s.text)).map((s) => s.rel);
    expect(offenders).toEqual([]);
  });

  it('U-8：@font-face 指向入庫字型且 font-display: swap', () => {
    const css = SOURCES.find((s) => s.rel === 'styles/fonts.css')!.text;
    expect(css).toContain('font-family: "jf-openhuninn";');
    expect(css).toContain('font-display: swap;');
    expect(css).toContain('assets/fonts/jf-openhuninn-2.1/jf-openhuninn-2.1.ttf');
  });

  it('U-8：字型目錄只含 3 檔，SOURCE.md 記錄之 SHA-256 與實際檔案一致', () => {
    const dir = join(REPO, 'assets', 'fonts', 'jf-openhuninn-2.1');
    expect(readdirSync(dir).sort()).toEqual(['LICENSE', 'SOURCE.md', 'jf-openhuninn-2.1.ttf']);
    const source = readFileSync(join(dir, 'SOURCE.md'), 'utf8');
    for (const f of ['jf-openhuninn-2.1.ttf', 'LICENSE']) {
      const sha = createHash('sha256').update(readFileSync(join(dir, f))).digest('hex');
      expect(source, `${f} ${sha}`).toContain(sha);
    }
    expect(readFileSync(join(dir, 'LICENSE'), 'utf8')).toContain('SIL OPEN FONT LICENSE Version 1.1');
    expect(source).toContain('https://github.com/justfont/open-huninn-font/releases/download/v2.1/jf-openhuninn-2.1.ttf');
  });

  it('Home 背景只用 color.bg.paper（不含紙紋圖或房間圖）', () => {
    const css = SOURCES.find((s) => s.rel === 'styles/app.css')!.text;
    expect(css).not.toMatch(/url\(/);
    expect(css).not.toMatch(/background-image/);
    expect(existsSync(join(APP, 'public'))).toBe(false);
  });
});

describe('#212 PR-3：資料來源與儲存邊界（AC-18、AC-22）', () => {
  it('localStorage 只出現在 src/platform/session-store.ts', () => {
    const offenders = SOURCES.filter((s) => /\blocalStorage\b/.test(stripComments(s.text)) && s.rel !== 'platform/session-store.ts').map((s) => s.rel);
    expect(offenders).toEqual([]);
    expect(SOURCES.find((s) => s.rel === 'platform/session-store.ts')).toBeDefined();
  });

  it('src 不 import FIXTURE-CORE 夾具（App 執行期不載入夾具）', () => {
    const offenders = SOURCES.filter((s) => /fixture-core\.v1\.json/.test(stripComments(s.text))).map((s) => s.rel);
    expect(offenders).toEqual([]);
  });

  it('不以相對路徑引用 packages/config-loader／adoption-flow 原始碼，也不使用裸 @shinuan/config-loader（只准 /pure；naming.ts 既有的 game-core 相對引用不在此範圍）', () => {
    const rel = SOURCES.filter((s) => /from\s+['"][^'"]*packages\/(config-loader|adoption-flow)\/src[^'"]*['"]/.test(s.text)).map((s) => s.rel);
    expect(rel).toEqual([]);
    const bare = SOURCES.filter((s) => /from\s+['"]@shinuan\/config-loader['"]/.test(s.text)).map((s) => s.rel);
    expect(bare).toEqual([]);
  });

  it('src 內不使用 console.warn／console.error（正式版損壞紀錄不得新增 console 訊息）', () => {
    const offenders = SOURCES.filter((s) => /console\s*\.\s*(warn|error)/.test(stripComments(s.text))).map((s) => s.rel);
    expect(offenders).toEqual([]);
  });
});

describe('#338：已領養存檔只由共用養成流程寫入', () => {
  it('src 不得自行序列化或寫入已領養存檔', () => {
    const offenders = SOURCES.filter((s) => /\bserializeAdopted(?:V2)?\b|\bsaveAdopted\b|setItem\s*\(\s*ADOPTED_STORAGE_KEY/.test(stripComments(s.text))).map((s) => s.rel);
    expect(offenders).toEqual([]);
  });

  it('src 不得自行推算哈氣、睡眠、健康危急或互動時長', () => {
    const offenders = SOURCES.filter((s) => /BEHAVIOR_CONSTANTS|HEALTH_CRITICAL_BELOW|\bhealth\s*[<>]/.test(stripComments(s.text))).map((s) => s.rel);
    expect(offenders).toEqual([]);
  });
});
