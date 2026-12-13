// SHINUAN-VS-CORE-01｜FIXTURE-CORE 內容、逐位元重現、過期偵測與核心純淨度測試（E4、E5；AC-1、AC-2、AC-4、AC-5、AC-6）。
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PresetParentCat, ValidatedGameConfig } from '../../contracts/src/index';
import { PRNG_ALGORITHM_VERSION } from '../../game-core/src/index';
import { FIXTURE_UPDATE_COMMAND, checkFixtureStaleness, parseFixtureCore } from '../src/index';
import {
  FIXTURE_FATHER_PARENT_ID,
  FIXTURE_MOTHER_PARENT_ID,
  FIXTURE_SEED_COUNT,
  FIXTURE_TOOL_VERSION,
  FIXTURE_ID,
  fixtureSeeds,
  renderFixtureCoreText,
  type BuildFixtureCoreInput,
} from '../src/node/fixture-builder';
import {
  createCompositorWarningCollector,
  hashGeneticsContent,
  loadGeneticsConfig,
  regenerateFixtureCoreText,
} from '../src/node/generate';
import { readFixtureJson, readFixtureText } from './support';

const HEAVY_TIMEOUT = 120_000;

describe('FIXTURE-CORE 內容（E4）', () => {
  const fixture = readFixtureJson();

  it('固定 20 組 seed：vs-core-001 ~ vs-core-020，只含 F-2 一對加菲，PRNG 版本與工具版本已記錄', () => {
    expect(fixture.entries).toHaveLength(FIXTURE_SEED_COUNT);
    expect(fixture.entries.map((e) => e.seed)).toEqual(fixtureSeeds());
    expect(fixture.entries[0]?.seed).toBe('vs-core-001');
    expect(fixture.entries[19]?.seed).toBe('vs-core-020');
    for (const e of fixture.entries) {
      expect(e.fatherParentId).toBe(FIXTURE_FATHER_PARENT_ID);
      expect(e.motherParentId).toBe(FIXTURE_MOTHER_PARENT_ID);
      expect(e.litter.litterSeed).toBe(e.seed);
      expect(e.litter.litterSize).toBeGreaterThanOrEqual(3);
      expect(e.litter.litterSize).toBeLessThanOrEqual(5);
      expect(e.litter.kittens).toHaveLength(e.litter.litterSize);
    }
    expect(fixture.dataSource).toBe('FIXTURE-CORE');
    expect(fixture.metadata.fixtureId).toBe(FIXTURE_ID);
    expect(fixture.metadata.prngAlgorithmVersion).toBe(PRNG_ALGORITHM_VERSION);
    expect(fixture.metadata.prngAlgorithmVersion).toBe('mulberry32-v1');
    expect(fixture.metadata.toolVersion).toBe(FIXTURE_TOOL_VERSION);
    expect(fixture.metadata.seedCount).toBe(20);
  });

  it('通過載入 Schema 驗證', () => {
    expect(parseFixtureCore(JSON.parse(readFixtureText())).ok).toBe(true);
  });

  it('中繼資料之設定檔雜湊等於目前 content/genetics/*.json 的 SHA-256', () => {
    expect(fixture.metadata.configSha256).toEqual(hashGeneticsContent());
    expect(Object.keys(fixture.metadata.configSha256).sort()).toEqual([
      'appearance-compatibility.v1.json',
      'breeds.v1.json',
      'preset-parents.v1.json',
    ]);
  });
});

describe('逐位元重現與過期偵測（E5；AC-2、AC-4）', () => {
  let config: ValidatedGameConfig;
  let input: BuildFixtureCoreInput;

  beforeAll(async () => {
    config = await loadGeneticsConfig();
    input = { config, configSha256: hashGeneticsContent(), collectWarnings: createCompositorWarningCollector() };
  }, HEAVY_TIMEOUT);

  it(
    '即時重新產生與已提交檔案逐位元一致；不一致時提示更新指令',
    async () => {
      const committed = readFixtureText();
      const regenerated = await regenerateFixtureCoreText();
      const result = checkFixtureStaleness(committed, regenerated);
      if (!result.upToDate) {
        throw new Error(result.message);
      }
      expect(regenerated).toBe(committed);
    },
    HEAVY_TIMEOUT,
  );

  it('CRLF 檢出（autocrlf）：已提交文字改成 CRLF 仍判定未過期；內容真的不同時仍判定過期', () => {
    const lf = readFixtureText();
    const crlf = lf.split('\n').join('\r\n');
    expect(crlf).not.toBe(lf);
    expect(checkFixtureStaleness(crlf, lf).upToDate).toBe(true);
    // 內容不同（CRLF 且多一字元）仍過期
    const changed = `${lf.slice(0, 100)}X${lf.slice(100)}`.split('\n').join('\r\n');
    expect(checkFixtureStaleness(changed, lf).upToDate).toBe(false);
    // 單獨的 CR（非 CRLF）不被當成換行吞掉
    expect(checkFixtureStaleness(lf.replace('\n', '\r'), lf).upToDate).toBe(false);
  });

  it('連續兩次重新產生結果相同（確定性）', () => {
    expect(renderFixtureCoreText(input)).toBe(renderFixtureCoreText(input));
  });

  it(
    '負向：注入修改後的遺傳設定（母貓基因型改變）→ 與已提交檔案不同，過期偵測失敗並顯示 pnpm fixture:core',
    () => {
      const parents = config.presetParents!;
      const modifiedParents = parents.parents.map((p: PresetParentCat): PresetParentCat =>
        p.parentId === FIXTURE_MOTHER_PARENT_ID ? { ...p, coatGenotype: { ...p.coatGenotype, orange: ['o', 'o'] } } : p,
      );
      const modified: ValidatedGameConfig = { ...config, presetParents: { ...parents, parents: modifiedParents } };
      const text = renderFixtureCoreText({ ...input, config: modified });
      const result = checkFixtureStaleness(readFixtureText(), text);
      expect(result.upToDate).toBe(false);
      if (!result.upToDate) {
        expect(result.message).toContain('測試資料已過期');
        expect(result.message).toContain('pnpm fixture:core');
        expect(result.message).toContain(FIXTURE_UPDATE_COMMAND);
      }
    },
    HEAVY_TIMEOUT,
  );

  it('負向：設定檔雜湊改變（content/ 被修改）→ 過期偵測失敗', () => {
    const tampered = { ...input.configSha256, 'breeds.v1.json': '0'.repeat(64) };
    const result = checkFixtureStaleness(readFixtureText(), renderFixtureCoreText({ ...input, configSha256: tampered }));
    expect(result.upToDate).toBe(false);
  });

  it('負向：暫代警告來源改變（注入合成警告）→ 過期偵測失敗', () => {
    const synthetic = () =>
      [{ code: 'pattern_mask_missing', field: 'coatPattern', requested: 'calico', fallback: 'solid', message: 'synthetic' }] as const;
    const result = checkFixtureStaleness(readFixtureText(), renderFixtureCoreText({ ...input, collectWarnings: synthetic }));
    expect(result.upToDate).toBe(false);
  });

  it('負向：game-core 結果被竄改（已提交檔內一隻小貓外觀被手改）→ 過期偵測失敗', () => {
    const committed = readFixtureText();
    const tampered = committed.replace('"head": "flat_face"', '"head": "standard_round"');
    expect(tampered).not.toBe(committed);
    expect(checkFixtureStaleness(tampered, renderFixtureCoreText(input)).upToDate).toBe(false);
  });

  it('暫代警告完整轉述 cat-compositor 輸出：不過濾、不重抽，20 胎全數保留', () => {
    const fixture = readFixtureJson();
    expect(fixture.entries).toHaveLength(20);
    const collect = createCompositorWarningCollector();
    for (const e of fixture.entries) {
      e.litter.kittens.forEach((k, i) => {
        const live = collect(k.genetics.appearance).map((w) => ({
          code: w.code,
          field: w.field,
          requested: w.requested,
          fallback: w.fallback,
          message: w.message,
        }));
        expect(e.kittenWarnings[i]?.warnings).toEqual(live);
      });
    }
  }, HEAVY_TIMEOUT);
});

describe('核心純淨度（AC-1、AC-5、AC-6）', () => {
  const srcDir = fileURLToPath(new URL('../src/', import.meta.url));
  const coreFiles = readdirSync(srcDir).filter((f) => f.endsWith('.ts'));

  const stripComments = (text: string): string => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

  const forbidden: Array<[string, RegExp]> = [
    ['window', /(?<![\w$])window(?![\w$])/],
    ['document', /(?<![\w$])document(?![\w$])/],
    ['process', /(?<![\w$])process(?![\w$])/],
    ['Date.now', /(?<![\w$])Date\s*\.\s*now(?![\w$])/],
    ['new Date', /new\s+Date\s*\(/],
    ['Math.random', /(?<![\w$])Math\s*\.\s*random(?![\w$])/],
    ['getTimezoneOffset', /getTimezoneOffset/],
    ['fetch', /(?<![\w$])fetch(?![\w$])/],
    ['globalThis', /(?<![\w$.])(?:globalThis|global)(?![\w$])/],
    ['dynamic import', /(?<![\w$.])import\s*\(/],
    ['node: module', /from\s*['"]node:/],
    ['fs/path module', /from\s*['"](?:fs|path)['"]/],
    ['react', /from\s*['"]react/],
  ];

  it('核心 src（不含 ./node）不含任何禁用 API', () => {
    expect(coreFiles.length).toBeGreaterThan(0);
    for (const file of coreFiles) {
      const text = stripComments(readFileSync(join(srcDir, file), 'utf8'));
      for (const [name, pattern] of forbidden) {
        expect(pattern.test(text), `${file} contains forbidden ${name}`).toBe(false);
      }
    }
  });

  it('核心 src 不 import ./node 子路徑，且只依賴 contracts／game-core（不重寫遺傳規則）', () => {
    for (const file of coreFiles) {
      const text = readFileSync(join(srcDir, file), 'utf8');
      expect(/from\s*['"]\.\/node/.test(text), `${file} imports ./node`).toBe(false);
      const imports = [...text.matchAll(/from\s*['"]([^'"]+)['"]/g)].map((m) => m[1] as string);
      for (const spec of imports) {
        expect(
          spec.startsWith('./') || spec === '../../contracts/src/index' || spec === '../../game-core/src/index',
          `${file} imports ${spec}`,
        ).toBe(true);
      }
    }
  });

  it('核心 src 不含寫入存檔／SQLite／帳號額度之符號（記憶體內流程）', () => {
    for (const file of coreFiles) {
      const text = stripComments(readFileSync(join(srcDir, file), 'utf8'));
      for (const token of ['sqlite', 'writeFile', 'JsonGameRepository', 'accountMeta', 'ownedPetIds', 'confirmLitterAdoption', 'async-storage', 'localStorage']) {
        expect(text.toLowerCase().includes(token.toLowerCase()), `${file} contains ${token}`).toBe(false);
      }
    }
  });
});
