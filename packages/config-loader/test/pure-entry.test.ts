/**
 * `@shinuan/config-loader/pure` 純驗證入口測試（#212 設計草案 §10.1、Q15 C-1；派工包階段 2-1 AC-5、AC-15）。
 *
 * 1. 自 `src/pure.ts` 遞迴解析所有相對 import，整條 import 鏈不得出現 Node 內建模組或平台全域 API
 *    （守門腳本只掃 game-core，不能只檢查 pure.ts 本身）。
 * 2. pure 匯出符號清單固定；與 `"."` 入口共用之符號為同一實作；`"."` 入口匯出名稱不變。
 * 3. `validateGameConfigWithPresetParents` 與既有 `loadGameConfig({ includePresetParents: true })` 結果一致，並 Fail-Closed。
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as indexEntry from '../src/index';
import * as pureEntry from '../src/pure';
import { mutable, readContentJson, REPO_CONTENT_DIR } from './fixtures';

const PACKAGE_DIR = fileURLToPath(new URL('../', import.meta.url));
const SRC_DIR = join(PACKAGE_DIR, 'src');
const PURE_FILE = join(SRC_DIR, 'pure.ts');

/** 擷取 `import ... from '...'`、`export ... from '...'`、`import '...'` 之模組指定字串。 */
function moduleSpecifiers(source: string): string[] {
  const specs: string[] = [];
  const patterns = [
    /\b(?:import|export)\s+(?:type\s+)?[^'";]*?\bfrom\s*['"]([^'"]+)['"]/g,
    /\bimport\s*['"]([^'"]+)['"]/g,
  ];
  for (const re of patterns) for (const m of source.matchAll(re)) specs.push(m[1] as string);
  return specs;
}

/** 去除區塊註解與行註解（`//` 前須為行首或空白，避免誤刪字串中的 URL）。 */
function stripComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '$1');
}

function resolveRelative(fromFile: string, spec: string): string {
  const base = resolve(dirname(fromFile), spec);
  for (const candidate of [`${base}.ts`, join(base, 'index.ts'), base]) {
    if (existsSync(candidate) && candidate.endsWith('.ts')) return candidate;
  }
  throw new Error(`無法解析相對 import "${spec}"（自 ${relative(PACKAGE_DIR, fromFile)}）`);
}

interface ChainFile {
  readonly file: string;
  readonly source: string;
  readonly externalSpecifiers: readonly string[];
}

function collectImportChain(entry: string): ChainFile[] {
  const visited = new Map<string, ChainFile>();
  const stack = [entry];
  while (stack.length > 0) {
    const file = stack.pop() as string;
    if (visited.has(file)) continue;
    const source = readFileSync(file, 'utf8');
    const externalSpecifiers: string[] = [];
    for (const spec of moduleSpecifiers(source)) {
      if (spec.startsWith('.')) stack.push(resolveRelative(file, spec));
      else externalSpecifiers.push(spec);
    }
    visited.set(file, { file, source, externalSpecifiers });
  }
  return [...visited.values()];
}

/** 不得出現於 import 鏈的模組（Node 內建或平台模組）。 */
const FORBIDDEN_MODULE = /^(?:node:|fs$|fs\/|path$|path\/|process$|os$|url$|child_process$|react$|react-native$)/;
/** 不得出現於 import 鏈程式碼（去除註解後）的全域 API。 */
const FORBIDDEN_CODE: readonly { readonly name: string; readonly re: RegExp }[] = [
  { name: 'process', re: /\bprocess\b/ },
  { name: 'window', re: /\bwindow\b/ },
  { name: 'document', re: /\bdocument\b/ },
  { name: 'Date.now', re: /\bDate\.now\b/ },
  { name: 'Math.random', re: /\bMath\.random\b/ },
  { name: 'require(', re: /\brequire\s*\(/ },
  { name: 'dynamic import(', re: /\bimport\s*\(/ },
  { name: 'fetch(', re: /\bfetch\s*\(/ },
  { name: 'Buffer', re: /\bBuffer\b/ },
];

describe('config-loader pure 入口：import 鏈純淨度（AC-5）', () => {
  const chain = collectImportChain(PURE_FILE);
  const chainNames = chain.map((c) => relative(SRC_DIR, c.file).split('\\').join('/')).sort();

  it('import 鏈只含預期的純模組，不含 loader.ts、catalog-importer.ts、index.ts', () => {
    expect(chainNames).toContain('pure.ts');
    expect(chainNames).toContain('assemble.ts');
    for (const name of chainNames) {
      expect(['loader.ts', 'catalog-importer.ts', 'index.ts']).not.toContain(name);
      expect(
        /^(?:pure|assemble|json-text|types|defaults|defaults-preset-parents)\.ts$|^validators\/[a-z-]+\.ts$/.test(name),
        `非預期模組：${name}`,
      ).toBe(true);
    }
  });

  it('整條 import 鏈的外部模組只有 @shinuan/contracts，且不含 node:／fs／path／process 等模組', () => {
    for (const c of chain) {
      for (const spec of c.externalSpecifiers) {
        expect(FORBIDDEN_MODULE.test(spec), `${relative(SRC_DIR, c.file)} import "${spec}"`).toBe(false);
        expect(spec, `${relative(SRC_DIR, c.file)} import "${spec}"`).toBe('@shinuan/contracts');
      }
    }
  });

  it('整條 import 鏈程式碼（去除註解）不使用 process、window、document、Date.now、Math.random 等平台 API', () => {
    for (const c of chain) {
      const code = stripComments(c.source);
      for (const { name, re } of FORBIDDEN_CODE) {
        expect(re.test(code), `${relative(SRC_DIR, c.file)} 使用 ${name}`).toBe(false);
      }
    }
  });

  it('pure.ts 原文（含註解）不含 window、document、fs、path、process、Date.now、Math.random、node:', () => {
    const text = readFileSync(PURE_FILE, 'utf8');
    for (const re of [/\bwindow\b/, /\bdocument\b/, /\bfs\b/, /\bpath\b/, /\bprocess\b/, /Date\.now/, /Math\.random/, /node:/]) {
      expect(re.test(text), `pure.ts 含 ${re.source}`).toBe(false);
    }
  });

  it('自我檢查：解析器能偵測 loader.ts 的 node: import（避免守門失效）', () => {
    const loaderChain = collectImportChain(join(SRC_DIR, 'loader.ts'));
    const specs = loaderChain.flatMap((c) => c.externalSpecifiers);
    expect(specs.some((s) => FORBIDDEN_MODULE.test(s))).toBe(true);
  });
});

/** pure 入口執行期匯出符號（型別匯出 ConfigValidationError、LoadGameConfigOptions、LoadGameConfigResult、ValidationResult 不在執行期出現）。 */
const EXPECTED_PURE_EXPORTS = [
  'BREEDS_FILE',
  'BUILT_IN_DEFAULT_CONFIG',
  'BUILT_IN_DEFAULT_PRESET_PARENTS',
  'COMPATIBILITY_FILE',
  'CONTENT_FILES',
  'FOOD_CATALOG_FILE',
  'PRESET_PARENTS_ERROR_CODES',
  'PRESET_PARENTS_FILE',
  'REQUIRED_FREE_ITEMS',
  'TRAITS_FILE',
  'TRAIT_WEIGHT_SUM_TOLERANCE',
  'checkRequiredFreeItems',
  'decodeUtf8Text',
  'findPriceTiers',
  'isValidIsoDate',
  'isValidIsoTimestamp',
  'parseJsonBytes',
  'validateAppearanceCompatibilityConfig',
  'validateBreedsConfig',
  'validateFoodCatalogConfig',
  'validateGameConfig',
  'validateGameConfigWithPresetParents',
  'validatePresetParentsConfig',
  'validateTraitsConfig',
].sort();

/** `"."` 入口於基準 37b9b2f 之執行期匯出名稱（只搬移、不改行為：名稱不得增減）。 */
const EXPECTED_INDEX_EXPORTS = [
  'BREEDS_FILE',
  'BUILT_IN_DEFAULT_CONFIG',
  'BUILT_IN_DEFAULT_PRESET_PARENTS',
  'CATALOG_CSV_COLUMNS',
  'CATALOG_IMPORT_MODES',
  'COMPATIBILITY_FILE',
  'CONFIG_LOADER_PACKAGE_NAME',
  'CONTENT_FILES',
  'FOOD_CATALOG_FILE',
  'PRESET_PARENTS_ERROR_CODES',
  'PRESET_PARENTS_FILE',
  'REQUIRED_FREE_ITEMS',
  'TRAITS_FILE',
  'TRAIT_WEIGHT_SUM_TOLERANCE',
  'checkRequiredFreeItems',
  'decodeUtf8Text',
  'emptyCatalog',
  'findPriceTiers',
  'isValidIsoDate',
  'isValidIsoTimestamp',
  'loadGameConfig',
  'loadPresetParentsConfig',
  'mergeCatalogFeed',
  'parseCatalogCsv',
  'parseCatalogJson',
  'parseJsonBytes',
  'validateAppearanceCompatibilityConfig',
  'validateBreedsConfig',
  'validateFoodCatalogConfig',
  'validateGameConfig',
  'validatePresetParentsConfig',
  'validateTraitsConfig',
].sort();

describe('config-loader pure 入口：匯出', () => {
  it('pure 執行期匯出符號清單固定，不含讀檔函式與 catalog importer', () => {
    expect(Object.keys(pureEntry).sort()).toEqual(EXPECTED_PURE_EXPORTS);
    for (const name of ['loadGameConfig', 'loadPresetParentsConfig', 'parseCatalogCsv', 'hostileError', 'readOption']) {
      expect(Object.keys(pureEntry)).not.toContain(name);
    }
  });

  it('"." 入口匯出名稱與基準相同（未新增 validateGameConfigWithPresetParents 或內部輔助函式）', () => {
    expect(Object.keys(indexEntry).sort()).toEqual(EXPECTED_INDEX_EXPORTS);
  });

  it('pure 與 "." 共用之符號為同一實作（只搬移、不複製）', () => {
    const index = indexEntry as Record<string, unknown>;
    const pure = pureEntry as Record<string, unknown>;
    for (const name of EXPECTED_PURE_EXPORTS) {
      if (name === 'validateGameConfigWithPresetParents') continue;
      expect(pure[name], name).toBe(index[name]);
    }
  });

  it('package.json exports 新增 "./pure" 指向 src/pure.ts，"." 不變', () => {
    const pkg = JSON.parse(readFileSync(join(PACKAGE_DIR, 'package.json'), 'utf8')) as { exports: Record<string, string> };
    expect(pkg.exports).toEqual({ '.': './src/index.ts', './pure': './src/pure.ts' });
  });
});

function readRepoContent(): {
  breeds: unknown;
  traits: unknown;
  appearanceCompatibility: unknown;
  foodCatalog: unknown;
  presetParents: unknown;
} {
  const files = pureEntry.CONTENT_FILES;
  return {
    breeds: readContentJson(files.breeds),
    traits: readContentJson(files.traits),
    appearanceCompatibility: readContentJson(files.appearanceCompatibility),
    foodCatalog: readContentJson(files.foodCatalog),
    presetParents: readContentJson(pureEntry.PRESET_PARENTS_FILE),
  };
}

describe('validateGameConfigWithPresetParents', () => {
  it('以 content/ 真實 JSON 驗證之結果，與 loadGameConfig({ includePresetParents: true }) 深度相等', async () => {
    const pure = pureEntry.validateGameConfigWithPresetParents(readRepoContent());
    const loaded = await indexEntry.loadGameConfig({ contentDir: REPO_CONTENT_DIR, includePresetParents: true });
    expect(pure.ok).toBe(true);
    expect(loaded.ok).toBe(true);
    if (!pure.ok || !loaded.ok) return;
    expect(loaded.source).toBe('content');
    expect(pure.data).toEqual(loaded.config);
    expect(Object.isFrozen(pure.data)).toBe(true);
    expect(pure.data.presetParents).toBeDefined();
  });

  it('內建預設（BUILT_IN_DEFAULT_CONFIG＋BUILT_IN_DEFAULT_PRESET_PARENTS）可通過驗證', () => {
    const result = pureEntry.validateGameConfigWithPresetParents({
      ...pureEntry.BUILT_IN_DEFAULT_CONFIG,
      presetParents: pureEntry.BUILT_IN_DEFAULT_PRESET_PARENTS,
    });
    expect(result.ok).toBe(true);
  });

  it('基本設定與預設父母皆無效時 Fail-Closed，錯誤順序為基本設定在前、預設父母在後', () => {
    const input = mutable(readRepoContent());
    input.breeds = 'broken';
    input.presetParents = 42;
    const result = pureEntry.validateGameConfigWithPresetParents(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const base = pureEntry.validateGameConfig(input);
    const presets = pureEntry.validatePresetParentsConfig(42);
    expect(base.ok).toBe(false);
    expect(presets.ok).toBe(false);
    if (base.ok || presets.ok) return;
    expect(result.errors).toEqual([...base.errors, ...presets.errors]);
    expect('data' in result).toBe(false);
  });

  it('只有預設父母無效時回傳預設父母錯誤，不回傳部分設定', () => {
    const input = mutable(readRepoContent());
    input.presetParents = { schemaVersion: 'bad' };
    const result = pureEntry.validateGameConfigWithPresetParents(input);
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.length).toBeGreaterThan(0);
    for (const e of result.errors) expect(e.file).toBe(pureEntry.PRESET_PARENTS_FILE);
  });

  it('缺少 presetParents 時 Fail-Closed', () => {
    const { presetParents: _omit, ...rest } = readRepoContent();
    const result = pureEntry.validateGameConfigWithPresetParents(
      rest as Parameters<typeof pureEntry.validateGameConfigWithPresetParents>[0],
    );
    expect(result.ok).toBe(false);
  });

  it('頂層非一般物件（null、陣列、字串）回傳 <config> INVALID_TYPE，不拋例外', () => {
    for (const bad of [null, [], 'x']) {
      const result = pureEntry.validateGameConfigWithPresetParents(
        bad as unknown as Parameters<typeof pureEntry.validateGameConfigWithPresetParents>[0],
      );
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.errors).toEqual([expect.objectContaining({ file: '<config>', path: '$', code: 'INVALID_TYPE' })]);
    }
  });

  it('presetParents 為 accessor 時拒絕（ACCESSOR_PROPERTY_NOT_ALLOWED），繼承值不採用', () => {
    const content = readRepoContent();
    const withAccessor = { ...content };
    Object.defineProperty(withAccessor, 'presetParents', { get: () => content.presetParents, enumerable: true });
    const accessorResult = pureEntry.validateGameConfigWithPresetParents(withAccessor);
    expect(accessorResult.ok).toBe(false);
    if (!accessorResult.ok) {
      expect(accessorResult.errors).toEqual([
        expect.objectContaining({ path: '$.presetParents', code: 'ACCESSOR_PROPERTY_NOT_ALLOWED' }),
      ]);
    }
    const { presetParents, ...base } = content;
    const inherited = Object.assign(Object.create({ presetParents }) as object, base);
    // 原型非 Object.prototype：視為非一般物件
    const inheritedResult = pureEntry.validateGameConfigWithPresetParents(
      inherited as Parameters<typeof pureEntry.validateGameConfigWithPresetParents>[0],
    );
    expect(inheritedResult.ok).toBe(false);
  });

  it('hostile Proxy（getOwnPropertyDescriptor trap 拋錯）回傳 HOSTILE_OBJECT，不外拋', () => {
    const hostile = new Proxy(
      { ...readRepoContent() },
      {
        getOwnPropertyDescriptor() {
          throw new Error('trap');
        },
      },
    );
    let result: ReturnType<typeof pureEntry.validateGameConfigWithPresetParents> | undefined;
    expect(() => {
      result = pureEntry.validateGameConfigWithPresetParents(hostile);
    }).not.toThrow();
    expect(result?.ok).toBe(false);
    if (result !== undefined && !result.ok) {
      expect(result.errors.map((e) => e.code)).toEqual(['HOSTILE_OBJECT']);
    }
  });
});
