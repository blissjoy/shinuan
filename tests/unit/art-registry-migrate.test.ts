// SHINUAN-ART-DEV3（#272）S1｜遷移工具測試：T1 重跑一致、T2 中斷續跑、T3 --as-of 無關、T5 圍堵、check、參數；S4b 回填與 L1～L7 判定見檔尾。
// T4（證據副本竄改不得覆寫）見 S4「證據日期與不可覆寫」。S2a（Dropbox 雜湊索引、exotic rawPath、cutout 鏈）見檔尾。
// 開發自測，不等於獨立 QA 驗收。
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { main } from '../../scripts/art-registry/migrate.mjs';
import { assertRootSafe, createRealIo, createSafeFs, sha256Hex } from '../../scripts/art-registry/fs-safe.mjs';
import { decodeCandidates, scanBuffer } from '../../scripts/art-registry/secret-scan.mjs';
import { applyQa, buildEvidence, buildLegacy, renderBlockedReport } from '../../scripts/art-registry/evidence.mjs';
import { applyS4b, computeTrace, findPromptAnchor, sweepPending } from '../../scripts/art-registry/s4b.mjs';

const HEAVY_TIMEOUT = 120_000;
const MINI = resolve(__dirname, '..', 'fixtures', 'art-registry-migrate', 'mini-repo');
const AS_OF = '2026-12-17';
const REGISTRY_FILES = [
  'exotic_flat_face',
  'shared_variants',
  'poses',
  'limb_masks',
  'pattern_masks',
  'scene',
  'art_references',
  'rive',
  'fonts',
].map((n) => `assets/registry/${n}.registry.json`);
const ALL_FILES = [...REGISTRY_FILES, 'assets/registry/index.json'];

let work: string;
const cleanBytes: Record<string, string> = {};

// S1／S2a 測試用的策展表：真實策展表去掉 S2b 區塊（S2b 名單綁定真實資產，不適用於 mini 範例）
const curatedNoS2b = (() => {
  const c = JSON.parse(readFileSync(resolve(__dirname, '..', '..', 'scripts', 'art-registry', 'curated-sources.json'), 'utf8'));
  delete c.s2b;
  delete c.s4;
  delete c.s4b;
  // 人工覆寫與人工維護集合同樣綁定真實資產（SHINUAN-ART-REGISTRY-398）
  delete c.overridesFile;
  c.index.collections = c.index.collections.filter((x: { collection: string }) => !x.collection.startsWith('side_') && x.collection !== 'audio');
  return c;
})();

async function run(args: string[], io = createRealIo(), extra: Record<string, unknown> = {}) {
  const out: string[] = [];
  const err: string[] = [];
  const code: number = await main(args, { io, curated: curatedNoS2b, ...extra, out: (s: string) => out.push(s), err: (s: string) => err.push(s) });
  return { code, out: out.join('\n'), err: err.join('\n') };
}

function freshRepo(name: string): string {
  const dir = join(work, name);
  cpSync(MINI, dir, { recursive: true });
  return dir;
}

function snapshot(repo: string): Record<string, string> {
  const o: Record<string, string> = {};
  for (const f of ALL_FILES) o[f] = readFileSync(join(repo, f)).toString('base64');
  return o;
}

function spyIo() {
  const real = createRealIo();
  const calls = { readFile: 0, writeFile: 0, rename: 0, mkdir: 0, unlink: 0 };
  const io = {
    ...real,
    readFile: (p: string) => (calls.readFile++, real.readFile(p)),
    writeFile: (p: string, d: Buffer, o: unknown) => (calls.writeFile++, real.writeFile(p, d, o)),
    rename: (a: string, b: string) => (calls.rename++, real.rename(a, b)),
    mkdir: (p: string, o: unknown) => (calls.mkdir++, real.mkdir(p, o)),
    unlink: (p: string) => (calls.unlink++, real.unlink(p)),
  };
  return { io, calls };
}

beforeAll(async () => {
  const cacheDir = resolve(__dirname, '..', '..', 'node_modules', '.cache');
  mkdirSync(cacheDir, { recursive: true });
  work = mkdtempSync(join(cacheDir, 'art-registry-migrate-'));
  const repo = freshRepo('clean');
  const r = await run(['build', '--as-of', AS_OF, '--repo-root', repo]);
  expect(r.code, r.err).toBe(0);
  Object.assign(cleanBytes, snapshot(repo));
}, HEAVY_TIMEOUT);

afterAll(() => {
  rmSync(work, { recursive: true, force: true });
});

describe('art-registry-migrate 參數', () => {
  it('缺 --as-of、未知參數、未知子命令皆回 2', async () => {
    expect((await run(['build', '--repo-root', MINI])).code).toBe(2);
    expect((await run(['build', '--as-of', AS_OF, '--nope'])).code).toBe(2);
    expect((await run(['frobnicate'])).code).toBe(2);
    expect((await run(['build', '--as-of', '2026-02-30'])).code).toBe(2);
  }, HEAVY_TIMEOUT);

  it('--fault-after-renames 必須搭配 --i-know-this-is-a-test', async () => {
    const r = await run(['build', '--as-of', AS_OF, '--fault-after-renames', '1', '--repo-root', MINI]);
    expect(r.code).toBe(2);
    expect(r.err).toContain('--i-know-this-is-a-test');
  }, HEAVY_TIMEOUT);
});

describe('T1 兩次執行位元組完全相同', () => {
  it('同輸入連跑兩次，第二次不改寫任何檔案，且 check 通過', async () => {
    const repo = freshRepo('t1');
    expect((await run(['build', '--as-of', AS_OF, '--repo-root', repo])).code).toBe(0);
    const first = snapshot(repo);
    const second = await run(['build', '--as-of', AS_OF, '--repo-root', repo]);
    expect(second.code).toBe(0);
    expect(second.out).toContain('寫入 0 份');
    expect(snapshot(repo)).toEqual(first);
    expect(first).toEqual(cleanBytes);
    expect((await run(['check', '--repo-root', repo])).code).toBe(0);
  }, HEAVY_TIMEOUT);

  it('輸出為 LF、無 BOM、結尾單一換行', () => {
    for (const f of ALL_FILES) {
      const s = Buffer.from(cleanBytes[f] ?? '', 'base64').toString('utf8');
      expect(s.charCodeAt(0)).not.toBe(0xfeff);
      expect(s).not.toContain('\r');
      expect(s.endsWith('}\n')).toBe(true);
    }
  }, HEAVY_TIMEOUT);
});

describe('check', () => {
  it('磁碟內容被改動時回 1，且不寫檔', async () => {
    const repo = freshRepo('check-diff');
    expect((await run(['build', '--as-of', AS_OF, '--repo-root', repo])).code).toBe(0);
    const target = join(repo, 'assets/registry/poses.registry.json');
    writeFileSync(target, `${readFileSync(target, 'utf8')} `);
    const tampered = readFileSync(target);
    const r = await run(['check', '--repo-root', repo]);
    expect(r.code).toBe(1);
    expect(r.err).toContain('poses.registry.json');
    expect(Buffer.compare(readFileSync(target), tampered)).toBe(0);
  }, HEAVY_TIMEOUT);

  it('runtime 清冊雜湊與實際檔案不一致時回 1', async () => {
    const repo = freshRepo('hash-mismatch');
    writeFileSync(join(repo, 'assets/cats/poses/body_torso__pose_mini__fur_base.png'), 'changed bytes\n');
    const r = await run(['build', '--as-of', AS_OF, '--repo-root', repo]);
    expect(r.code).toBe(1);
    expect(existsSync(join(repo, 'assets/registry/index.json'))).toBe(false);
  }, HEAVY_TIMEOUT);

  it('coverageGlobs 內有清冊沒有的檔案時回 1', async () => {
    const repo = freshRepo('extra-file');
    writeFileSync(join(repo, 'assets/cats/shared_variants/extra.png'), 'x\n');
    const r = await run(['build', '--as-of', AS_OF, '--repo-root', repo]);
    expect(r.code).toBe(1);
    expect(r.err).toContain('extra.png');
  }, HEAVY_TIMEOUT);
});

describe('人工維護集合的 coverageGlobs', () => {
  it('以實際音訊清冊重建並攔截未登錄的 OGG 與 WAV', async () => {
    const repo = freshRepo('manual-audio');
    const root = resolve(__dirname, '../..');
    const config = resolve(root, 'scripts/art-registry');
    const source = JSON.parse(readFileSync(join(config, 'curated-sources.json'), 'utf8'));
    const audio = source.index.collections.find((c: { collection: string }) => c.collection === 'audio');
    const overrides = JSON.parse(readFileSync(resolve(config, source.overridesFile), 'utf8'));
    expect(overrides.manualCollections).toContain('audio');
    const overridesPath = join(work, 'manual-audio.json');
    writeFileSync(overridesPath, JSON.stringify({ manualCollections: ['audio'], entries: {} }));
    cpSync(join(root, 'assets/audio'), join(repo, 'assets/audio'), { recursive: true });
    mkdirSync(join(repo, 'assets/registry'), { recursive: true });
    cpSync(join(root, audio.registryFile), join(repo, audio.registryFile));
    const curated = {
      ...curatedNoS2b,
      overridesFile: relative(config, overridesPath),
      index: { ...curatedNoS2b.index, collections: [...curatedNoS2b.index.collections, audio] },
    };
    const invoke = (args: string[]) => run([...args, '--repo-root', repo], createRealIo(), { curated });
    const built = await invoke(['build', '--as-of', AS_OF]);
    expect(built.code, built.err).toBe(0);
    expect(readFileSync(join(repo, audio.registryFile))).toEqual(readFileSync(join(root, audio.registryFile)));
    const clean = await invoke(['check']);
    expect(clean.code, clean.err).toBe(0);
    for (const ext of ['ogg', 'wav']) writeFileSync(join(repo, 'assets/audio/unlisted.' + ext), 'extra');
    const dirty = await invoke(['check']);
    expect(dirty.code).toBe(1);
    for (const ext of ['ogg', 'wav']) expect(dirty.err).toContain('assets/audio/unlisted.' + ext);
  }, HEAVY_TIMEOUT);

  it.each(['side_walk', 'side_rig'])(
    '%s 目錄有未登錄圖時 check 回 1 並列出檔名',
    async (name) => {
      const repo = freshRepo(`manual-${name}`);
      const dir = `assets/cats/${name}`;
      const bytes = Buffer.from(`${name} bytes\n`);
      mkdirSync(join(repo, dir), { recursive: true });
      writeFileSync(join(repo, dir, 'listed.png'), bytes);
      writeFileSync(join(repo, dir, 'manifest.json'), JSON.stringify({ files: [{ file: 'listed.png' }] }));
      const overridesPath = join(work, `manual-${name}.json`);
      writeFileSync(overridesPath, JSON.stringify({ manualCollections: [name], entries: {} }));
      const registryFile = `assets/registry/${name}.registry.json`;
      const curated = {
        ...curatedNoS2b,
        overridesFile: relative(resolve(__dirname, '..', '..', 'scripts', 'art-registry'), overridesPath),
        index: {
          ...curatedNoS2b.index,
          collections: [
            ...curatedNoS2b.index.collections,
            { collection: name, registryFile, runtimeManifest: `${dir}/manifest.json`, coverageGlobs: [`${dir}/*.png`] },
          ],
        },
      };
      // 以乾淨建置的 shared_variants 條目當樣板，寫出人工維護的登錄檔
      const sample = JSON.parse(Buffer.from(cleanBytes['assets/registry/shared_variants.registry.json'] ?? '', 'base64').toString('utf8')).assets[0];
      const asset = { ...sample, assetId: `${name}:listed`, output: { file: `${dir}/listed.png`, sha256: sha256Hex(bytes) } };
      mkdirSync(join(repo, 'assets/registry'), { recursive: true });
      writeFileSync(join(repo, registryFile), JSON.stringify({ kind: 'collection', registrySchemaVersion: 1, collection: name, runtimeManifest: `${dir}/manifest.json`, assets: [asset] }));
      const invoke = (args: string[]) => run([...args, '--repo-root', repo], createRealIo(), { curated });
      const built = await invoke(['build', '--as-of', AS_OF]);
      expect(built.code, built.err).toBe(0);
      const clean = await invoke(['check']);
      expect(clean.code, clean.err).toBe(0);
      writeFileSync(join(repo, dir, 'unlisted.png'), 'x\n');
      const r = await invoke(['check']);
      expect(r.code).toBe(1);
      expect(r.err).toContain(`${dir}/unlisted.png`);
    },
    HEAVY_TIMEOUT,
  );
});

describe('T2 中斷於每個 rename 後重跑，結果等同乾淨執行', () => {
  const n = ALL_FILES.length;
  it.each(Array.from({ length: n + 1 }, (_, k) => k))(
    'k = %i 可續跑且無殘留暫存檔',
    async (k) => {
      const repo = freshRepo(`t2-${k}`);
      const faulted = await run(['build', '--as-of', AS_OF, '--repo-root', repo, '--fault-after-renames', String(k), '--i-know-this-is-a-test']);
      expect(faulted.code).toBe(k < n ? 3 : 0);
      const rerun = await run(['build', '--as-of', AS_OF, '--repo-root', repo]);
      expect(rerun.code).toBe(0);
      expect(snapshot(repo)).toEqual(cleanBytes);
      const leftovers = readdirSync(join(repo, 'assets/registry')).filter((f) => f.endsWith('.dev3tmp'));
      expect(leftovers).toEqual([]);
    },
    HEAVY_TIMEOUT,
  );

  it('中斷後殘留的暫存檔會在下次啟動時清除', async () => {
    const repo = freshRepo('t2-stale');
    mkdirSync(join(repo, 'assets/registry'), { recursive: true });
    writeFileSync(join(repo, 'assets/registry/.poses.registry.json.dev3tmp'), 'stale');
    expect((await run(['build', '--as-of', AS_OF, '--repo-root', repo])).code).toBe(0);
    expect(existsSync(join(repo, 'assets/registry/.poses.registry.json.dev3tmp'))).toBe(false);
  }, HEAVY_TIMEOUT);
});

describe('T3 --as-of 不影響輸出', () => {
  it('不同 --as-of 產生相同位元組', async () => {
    const repo = freshRepo('t3');
    expect((await run(['build', '--as-of', '2030-01-01', '--repo-root', repo])).code).toBe(0);
    expect(snapshot(repo)).toEqual(cleanBytes);
  }, HEAVY_TIMEOUT);
});

describe('T5 路徑圍堵', () => {
  it('junction／symlink、.. 、使用者目錄一律回 2 且不做任何讀寫', async () => {
    const repo = freshRepo('t5');
    const realDir = join(work, 't5-real');
    mkdirSync(realDir, { recursive: true });
    const link = join(work, 't5-link');
    symlinkSync(realDir, link, 'junction');
    const cases: string[][] = [
      ['--dropbox-root', link],
      ['--dropbox-root', `${realDir}\\..\\t5-real`],
      ['--dropbox-root', 'C:\\Users\\someone\\Dropbox'],
      ['--dropbox-root', '\\\\server\\share'],
      ['--report-dir', link],
      ['--antigravity-extract', join(link, 'sub')],
    ];
    for (const extra of cases) {
      const { io, calls } = spyIo();
      const r = await run(['build', '--as-of', AS_OF, '--repo-root', repo, ...extra], io);
      expect(r.code, extra.join(' ')).toBe(2);
      expect(calls).toEqual({ readFile: 0, writeFile: 0, rename: 0, mkdir: 0, unlink: 0 });
    }
    expect(existsSync(join(repo, 'assets/registry'))).toBe(false);
  }, HEAVY_TIMEOUT);

  it('一般波浪號路徑合法；realpath 解析成 8.3 alias 時仍拒絕', async () => {
    const root = join(work, 'tilde~2026-root');
    const sub = join(root, 'foo~2bar');
    mkdirSync(sub, { recursive: true });
    const file = join(sub, 'art~2026.json');
    writeFileSync(file, '{"ok":true}');
    const fs = createSafeFs({ io: createRealIo(), readRoots: [work], writeRules: [{ root: work, allow: () => true }] });
    expect((await fs.readFile(file)).toString('utf8')).toBe('{"ok":true}');

    const aliasRoot = join(work, 'RUNNER~1');
    const fakeIo = {
      ...createRealIo(),
      lstat: async () => ({ isSymbolicLink: () => false }),
      realpath: async () => join(work, 'RUNNER-LONG'),
    };
    await expect(assertRootSafe(fakeIo as any, aliasRoot, 'repo 根目錄', { allowUserProfile: true, mustExist: true }))
      .rejects.toThrow(/realpath.*8\.3/);
  }, HEAVY_TIMEOUT);

  it('巢狀 8.3 alias 即使不是 symlink，也不得跨出安全根目錄', async () => {
    const root = join(work, 'alias-root');
    const alias = join(root, 'assets', 'RUNNER~1');
    mkdirSync(alias, { recursive: true });
    writeFileSync(join(alias, 'secret.json'), 'secret');
    const outside = join(work, 'outside-alias-target');
    mkdirSync(outside, { recursive: true });
    const real = createRealIo();
    const io = {
      ...real,
      realpath: async (p: string) => resolve(p) === resolve(alias) ? outside : real.realpath(p),
    };
    const fs = createSafeFs({ io, readRoots: [root], writeRules: [{ root, allow: () => true }] });
    await expect(fs.readFile(join(alias, 'secret.json'))).rejects.toThrow(/realpath.*8\.3/);
  }, HEAVY_TIMEOUT);

  it('允許根目錄內的巢狀 junction／symlink 一律拒絕讀寫', async () => {
    const root = join(work, 'nested-root');
    const outside = join(work, 'nested-outside');
    mkdirSync(join(root, 'assets', 'registry'), { recursive: true });
    mkdirSync(outside, { recursive: true });
    const link = join(root, 'assets', 'registry', 'evidence');
    symlinkSync(outside, link, 'junction');
    const { io, calls } = spyIo();
    const fs = createSafeFs({ io, readRoots: [root], writeRules: [{ root, allow: () => true }] });
    const target = join(link, 'secret.json');
    await expect(fs.readFile(target)).rejects.toThrow(/junction|symbolic link/i);
    await expect(fs.writeFile(target, Buffer.from('x'), { flag: 'wx' })).rejects.toThrow(/junction|symbolic link/i);
    expect(calls.readFile).toBe(0);
    expect(calls.writeFile).toBe(0);
  }, HEAVY_TIMEOUT);

  it('白名單外寫入被擋下', async () => {
    const root = join(work, 'wl');
    mkdirSync(root, { recursive: true });
    const fs = createSafeFs({ io: createRealIo(), readRoots: [root], writeRules: [{ root, allow: (rel: string) => rel === 'ok.json' }] });
    expect(() => fs.writeFile(join(root, 'bad.json'), Buffer.from('x'), { flag: 'wx' })).toThrow();
    expect(() => fs.writeFile(join(work, 'outside.json'), Buffer.from('x'), { flag: 'wx' })).toThrow();
    expect(() => fs.mkdir(join(root, 'arbitrary'), { recursive: true })).toThrow(/白名單/);
    await fs.writeFile(join(root, 'ok.json'), Buffer.from('x'), { flag: 'wx' });
    expect(readFileSync(join(root, 'ok.json'), 'utf8')).toBe('x');
  }, HEAVY_TIMEOUT);
});

// ---- S2a：Dropbox 原圖雜湊索引、exotic rawPath、cutout 鏈（設計 §4.2、§4.4、§4.5、§5） ----
const MINI_DROPBOX = resolve(__dirname, '..', 'fixtures', 'art-registry-migrate', 'mini-dropbox');
const PREFIX = 'D:\\Dropbox\\ai-bridge\\shinuan\\';
// 使用者設定檔目錄下的 Dropbox 根會被圍堵規則拒絕（設計 §2.2），此時略過本節
const userProfileTmp = () => /^[A-Za-z]:[\\/]Users[\\/]/i.test(tmpdir());

function s2aArgs(repo: string, dropbox: string, report: string, asOf = AS_OF) {
  return ['build', '--as-of', asOf, '--repo-root', repo, '--dropbox-root', dropbox, '--report-dir', report];
}

function readAssets(repo: string, collection: string) {
  return JSON.parse(readFileSync(join(repo, `assets/registry/${collection}.registry.json`), 'utf8')).assets as any[];
}

if (userProfileTmp()) {
  console.warn('略過 S2a 與 S3b 遷移測試，請將 TEMP 和 TMP 設為使用者目錄外的安全路徑（例如 D:/Temp）後重跑。');
}

describe.skipIf(userProfileTmp())('S2a Dropbox 回填 rawPath／rawSha256／rawStage', () => {
  it('六個 PNG 集合回填：exotic 以雜湊選目錄（排除同名誘餌）、cutout 鏈依輸出雜湊', async () => {
    const repo = freshRepo('s2a-fill');
    const dropbox = join(work, 's2a-fill-dropbox');
    cpSync(MINI_DROPBOX, dropbox, { recursive: true });
    const report = join(work, 's2a-fill-report');
    const r = await run(s2aArgs(repo, dropbox, report));
    expect(r.code, r.err).toBe(0);

    const exotic = readAssets(repo, 'exotic_flat_face')[0];
    expect(exotic.source.rawPath).toBe(`${PREFIX}tasks\\SHINUAN-B1-01c\\raw\\head__mini__fur_base.jpg`);
    expect(exotic.source.rawSha256).toMatch(/^[0-9a-f]{64}$/);
    expect(exotic.source.rawStage).toBe('generated-raw');

    const pose = readAssets(repo, 'poses')[0];
    expect(pose.source.rawPath).toBe(`${PREFIX}art-assets\\batches\\batch-08\\cutouts\\pose_mini_body__fur_base.png`);
    expect(pose.source.rawSha256).toBe(pose.output.sha256);
    expect(pose.source.rawStage).toBe('cutout');

    const limb = readAssets(repo, 'limb_masks')[0];
    expect(limb.source.rawPath).toBe(`${PREFIX}art-assets\\batches\\batch-10\\cutouts\\arm_L__mini__mask_a.png`);
    expect(limb.source.rawStage).toBe('cutout');

    const shared = readAssets(repo, 'shared_variants')[0];
    expect(shared.source.rawPath).toBe(`${PREFIX}art-assets\\batches\\batch-05\\cutouts\\arm_L__mini__fur_base.png`);
    expect(shared.source.rawStage).toBe('cutout');

    const scene = readAssets(repo, 'scene')[0];
    expect(scene.source.rawPath).toBe(`${PREFIX}art-assets\\batches\\batch-02\\cutouts\\prop_mini.png`);
    expect(scene.source.rawStage).toBe('cutout');

    // 未處理的欄位維持 unknown 標記，不捏造
    expect(exotic.source.origin.state).toBe('unknown');
    expect(exotic.license.status).toBe('unknown');
    // rive／fonts／art_references 不在 S2a 範圍
    expect(readAssets(repo, 'fonts')[0].source.rawPath.state).toBe('unknown');

    const md = readFileSync(join(report, 'migrate-report.md'), 'utf8');
    expect(md).toContain('| exotic_flat_face | 1 | 1 | 1 | 0 |');
    expect(md).toContain('## FINDING（0 筆）');
    expect(md).toContain('unused__mini.jpg');
    expect(md).not.toContain('\r');
  }, HEAVY_TIMEOUT);

  it('連跑兩次、換 --as-of 重跑：登錄與報告位元組相同；check 通過', async () => {
    const repo = freshRepo('s2a-idem');
    const dropbox = join(work, 's2a-idem-dropbox');
    cpSync(MINI_DROPBOX, dropbox, { recursive: true });
    const report = join(work, 's2a-idem-report');
    expect((await run(s2aArgs(repo, dropbox, report))).code).toBe(0);
    const first = snapshot(repo);
    const rep1 = readFileSync(join(report, 'migrate-report.md'));
    const second = await run(s2aArgs(repo, dropbox, report, '2026-12-30'));
    expect(second.code).toBe(0);
    expect(second.out).toContain('寫入 0 份');
    expect(snapshot(repo)).toEqual(first);
    expect(readFileSync(join(report, 'migrate-report.md')).equals(rep1)).toBe(true);
    expect((await run(['check', '--repo-root', repo, '--dropbox-root', dropbox])).code).toBe(0);
    // 沒有 Dropbox 根的 check 會得到 S1 標記而不一致
    expect((await run(['check', '--repo-root', repo])).code).toBe(1);
  }, HEAVY_TIMEOUT);

  it('S2a 回填結果通過 schema，且 S1 無 Dropbox 時輸出仍與先前相同', async () => {
    const repo = freshRepo('s2a-noDropbox');
    expect((await run(['build', '--as-of', AS_OF, '--repo-root', repo])).code).toBe(0);
    expect(snapshot(repo)).toEqual(cleanBytes);
  }, HEAVY_TIMEOUT);

  it('雜湊不符：回報 FINDING、結束碼 1、不寫登錄，但仍寫出報告', async () => {
    const repo = freshRepo('s2a-bad');
    const dropbox = join(work, 's2a-bad-dropbox');
    cpSync(MINI_DROPBOX, dropbox, { recursive: true });
    writeFileSync(join(dropbox, 'tasks', 'SHINUAN-B1-01c', 'raw', 'head__mini__fur_base.jpg'), Buffer.from([1, 2, 3]));
    const report = join(work, 's2a-bad-report');
    const r = await run(s2aArgs(repo, dropbox, report));
    expect(r.code).toBe(1);
    expect(r.err).toContain('Dropbox 候選目錄無 SHA256 相符檔');
    expect(existsSync(join(repo, 'assets/registry/index.json'))).toBe(false);
    const md = readFileSync(join(report, 'migrate-report.md'), 'utf8');
    expect(md).toContain('| exotic_flat_face | 1 | 1 | 0 | 1 |');
    expect(md).toContain('## FINDING（1 筆）');
  }, HEAVY_TIMEOUT);

  it('cutout 缺檔與 source.path 檔案缺漏皆列 FINDING', async () => {
    const repo = freshRepo('s2a-missing');
    const dropbox = join(work, 's2a-missing-dropbox');
    cpSync(MINI_DROPBOX, dropbox, { recursive: true });
    rmSync(join(dropbox, 'art-assets', 'batches', 'batch-08', 'cutouts', 'pose_mini_body__fur_base.png'));
    rmSync(join(dropbox, 'art-assets', 'batches', 'batch-05', 'cutouts', 'arm_L__mini__fur_base.png'));
    const r = await run(s2aArgs(repo, dropbox, join(work, 's2a-missing-report')));
    expect(r.code).toBe(1);
    expect(r.err).toContain('Dropbox cutout 目錄無位元組相同檔');
    expect(r.err).toContain('Dropbox 找不到');
  }, HEAVY_TIMEOUT);

  it('必要候選目錄不存在：結束碼 2，不寫任何檔', async () => {
    const repo = freshRepo('s2a-nodir');
    const dropbox = join(work, 's2a-nodir-dropbox');
    cpSync(MINI_DROPBOX, dropbox, { recursive: true });
    rmSync(join(dropbox, 'art-assets', 'batches', 'batch-10'), { recursive: true });
    const r = await run(s2aArgs(repo, dropbox, join(work, 's2a-nodir-report')));
    expect(r.code).toBe(2);
    expect(existsSync(join(repo, 'assets/registry/index.json'))).toBe(false);
  }, HEAVY_TIMEOUT);
});

// #395：batch-08 等批次已移出 Dropbox，封存位置由 curated 的 archivedDirs 對應
describe.skipIf(userProfileTmp())('Dropbox 已封存批次的讀取（--archive-root）', () => {
  function movedDropbox(name: string) {
    const dropbox = join(work, `${name}-dropbox`);
    const archive = join(work, `${name}-archive`);
    cpSync(MINI_DROPBOX, dropbox, { recursive: true });
    for (const [batch, dir] of [['batch-08', 'batches-superseded'], ['batch-10', 'batches']] as const) {
      cpSync(join(dropbox, 'art-assets', 'batches', batch), join(archive, 'art-assets', dir, batch), { recursive: true });
      rmSync(join(dropbox, 'art-assets', 'batches', batch), { recursive: true });
    }
    return { dropbox, archive };
  }

  it('改讀封存區，rawPath 與雜湊和未封存時相同', async () => {
    const repo = freshRepo('s2a-archive');
    const { dropbox, archive } = movedDropbox('s2a-archive');
    const args = s2aArgs(repo, dropbox, join(work, 's2a-archive-report'));
    const missing = await run(args);
    expect(missing.code).toBe(2);
    expect(missing.err).toContain('--archive-root');
    const r = await run([...args, '--archive-root', archive]);
    expect(r.code, r.err).toBe(0);
    const pose = readAssets(repo, 'poses')[0];
    expect(pose.source.rawPath).toBe(`${PREFIX}art-assets\\batches\\batch-08\\cutouts\\pose_mini_body__fur_base.png`);
    expect(pose.source.rawSha256).toBe(pose.output.sha256);
    expect(readAssets(repo, 'limb_masks')[0].source.rawPath).toBe(`${PREFIX}art-assets\\batches\\batch-10\\cutouts\\arm_L__mini__mask_a.png`);
  }, HEAVY_TIMEOUT);

  it('封存檔內容與登錄不符仍列為問題', async () => {
    const repo = freshRepo('s2a-archive-bad');
    const { dropbox, archive } = movedDropbox('s2a-archive-bad');
    writeFileSync(join(archive, 'art-assets', 'batches-superseded', 'batch-08', 'cutouts', 'pose_mini_body__fur_base.png'), 'changed');
    const r = await run([...s2aArgs(repo, dropbox, join(work, 's2a-archive-bad-report')), '--archive-root', archive]);
    expect(r.code).toBe(1);
    expect(r.err).toContain('Dropbox cutout 目錄無位元組相同檔');
  }, HEAVY_TIMEOUT);

  it('沒有搭配 Dropbox 根時結束碼 2', async () => {
    const r = await run(['build', '--as-of', AS_OF, '--repo-root', freshRepo('s2a-archive-alone'), '--archive-root', work]);
    expect(r.code).toBe(2);
    expect(r.err).toContain('--archive-root 必須搭配');
  }, HEAVY_TIMEOUT);
});

// ---- S2b：status／待用 D8／D13 雜湊綁定／授權 D9／dependsOn／批次核准 Q13 B（設計 §4、§5、§15） ----
describe('S2b 回填', () => {
  const D13_COMMIT = 'dde21fbe787f6174794488c6e813a74bf1ec73ad';

  // 先以無 S2b 建一次，取得 mini 範例的實際 assetId／檔案，再動態組出 S2b 策展區塊（不手抄範例名單）
  async function buildS2b(name: string, mutate: (s2b: any, ids: any) => void = () => {}, gitShow?: (c: string, p: string) => Promise<Buffer | null>) {
    const repo = freshRepo(name);
    expect((await run(['build', '--as-of', AS_OF, '--repo-root', repo])).code).toBe(0);
    const poses = readAssets(repo, 'poses');
    const exotic = readAssets(repo, 'exotic_flat_face');
    const scene = readAssets(repo, 'scene');
    const ids = { poses, exotic, scene };
    const s2b: any = {
      provenance: '測試用',
      poApprovals: [
        {
          id: 'g1',
          date: '2026-12-02',
          files: [exotic[0].output.file],
          records: [{ decision: 'approved', basis: [{ type: 'pr', number: 88 }], note: '測試用' }],
        },
      ],
      reserved: {
        provenance: '測試用',
        reason: '沒有程式引用，待對應功能 Issue 接線',
        basis: [{ type: 'po-decision', task: 'SHINUAN-ART-01', decision: 'D8' }],
        rules: [{ collection: 'scene', keys: [scene[0].assetId.split(':')[1]] }],
        expectedCount: 1,
      },
      d13: { provenance: '測試用', collection: 'poses', commit: D13_COMMIT, prNumber: 253, recordDate: '2026-12-16', task: 'SHINUAN-ART-01', decision: 'D13', expectedCount: poses.length, note: '依 ART-01 D13 追認' },
      dependsOn: { provenance: '測試用', limbReferenceFurBase: { collection: 'none', manifestField: 'referenceFurBase' }, byteIdenticalCopies: [] },
      license: {
        provenance: '測試用',
        aiCollections: ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks', 'scene'],
        d9: { kind: 'po-statement', summary: 'PO 事後聲明（測試）', recordedAt: '2026-12-17', task: 'SHINUAN-ART-01', decision: 'D9' },
        font: { collection: 'fonts', evidence: { kind: 'license-text', summary: 'OFL 授權全文（測試）', path: 'assets/fonts/mini-font/LICENSE', recordedAt: '2026-12-08', capturedFrom: 'archived-copy' } },
        riveUnknownReason: 'Rive 授權未知（測試）',
        referenceUnknownReason: '參考圖授權未知（測試）',
      },
    };
    mutate(s2b, ids);
    const git = gitShow ?? (async (_c: string, p: string) => readFileSync(join(repo, p)));
    const res = await run(['build', '--as-of', AS_OF, '--repo-root', repo], createRealIo(), { curated: { ...curatedNoS2b, s2b }, gitShow: git });
    return { repo, res, curated: { ...curatedNoS2b, s2b } };
  }

  it('換版保留 D13 原版核准，重建與 check 冪等', async () => {
    const { repo, res, curated } = await buildS2b('s2b-history');
    expect(res.code, res.err).toBe(0);
    const path = join(repo, 'assets/registry/poses.registry.json');
    const prior = JSON.parse(readFileSync(path, 'utf8'));
    const pose = prior.assets[0];
    const oldBytes = Buffer.from('D13 original');
    const oldSha = sha256Hex(oldBytes);
    pose.output.sha256 = oldSha;
    pose.approvals.po.at(-1).boundSha256 = oldSha;
    writeFileSync(path, JSON.stringify(prior));
    const gitShow = async (_c: string, file: string) => file === pose.output.file ? oldBytes : readFileSync(join(repo, file));
    const invoke = (args: string[]) => run([...args, '--repo-root', repo], createRealIo(), { curated, gitShow });
    const build = ['build', '--as-of', AS_OF];
    const result = await invoke(build);
    expect(result.code, result.err).toBe(0);
    const updated = readAssets(repo, 'poses')[0];
    expect(updated).toMatchObject({ version: 2, status: 'processed', history: [{ version: 1, sha256: oldSha, retiredAt: AS_OF }] });
    expect(updated.approvals.po).toEqual(pose.approvals.po);
    const first = snapshot(repo);
    expect((await invoke(['build', '--as-of', '2026-12-18'])).code).toBe(0);
    expect(snapshot(repo)).toEqual(first);
    expect((await invoke(['check'])).code).toBe(0);
  }, HEAVY_TIMEOUT);

  it('D13 位元組相符：poses 為 approved 並綁定雜湊；待用、批次核准、授權依策展區塊回填', async () => {
    const { repo, res } = await buildS2b('s2b-ok');
    expect(res.code, res.err).toBe(0);
    const poses = readAssets(repo, 'poses');
    for (const p of poses) {
      expect(p.status).toBe('approved');
      const rec = p.approvals.po.at(-1);
      expect(rec.boundSha256).toBe(p.output.sha256);
      expect(rec.basis).toEqual([{ type: 'pr', number: 253, mergeCommit: D13_COMMIT }, { type: 'po-decision', task: 'SHINUAN-ART-01', decision: 'D13' }]);
    }
    const scene = readAssets(repo, 'scene');
    expect(scene.filter((a) => a.status === 'reserved')).toHaveLength(1);
    expect(scene.find((a) => a.status === 'reserved').reserved.wiring.state).toBe('unknown');
    const exotic = readAssets(repo, 'exotic_flat_face');
    expect(exotic[0].approvals.po[0]).toMatchObject({ decision: 'approved', approver: 'PO', date: '2026-12-02' });
    expect(readAssets(repo, 'shared_variants')[0].approvals.po.state).toBe('unknown');
    expect(exotic[0].license.status).toBe('provisional');
    expect(exotic[0].license.evidence[0]).toMatchObject({ capturedFrom: 'after-the-fact-statement', statedBy: 'PO' });
    const fonts = readAssets(repo, 'fonts');
    expect(fonts[0].license.status).toBe('verified');
    expect(fonts[0].source.origin).toBe('third-party');
    expect(readAssets(repo, 'rive')[0].license.status).toBe('unknown');
  }, HEAVY_TIMEOUT);

  const REPLACED_COMMIT = '547ab60d0470670785fb812ee0827908bab8c407';
  const OLD = Buffer.from('不同的位元組');

  /** 讓第一張姿勢在 D13 commit 內為舊圖；listed 決定是否列入換圖清單，replacedBytes 決定換圖 commit 內容。 */
  function buildMismatch(name: string, listed: boolean, replacedBytes?: Buffer) {
    let first = '';
    const git = async (c: string, p: string) => {
      if (c === REPLACED_COMMIT) return replacedBytes ?? readFileSync(join(MINI, p));
      return p === first ? OLD : readFileSync(join(MINI, p));
    };
    const built = buildS2b(
      name,
      (s2b, ids) => {
        first = ids.poses[0].output.file;
        if (listed) s2b.d13.replaced = { commit: REPLACED_COMMIT, files: [first] };
      },
      git,
    );
    return built.then((b) => ({ ...b, first }));
  }

  it('D13 位元組不符且未列換圖清單：結束碼 1', async () => {
    const { res, first } = await buildMismatch('s2b-mismatch', false);
    expect(res.code).toBe(1);
    expect(res.err).toContain(first);
    expect(res.err).toContain('未列於換圖清單');
  }, HEAVY_TIMEOUT);

  it('D13 已列換圖清單：該檔維持 processed，且不造新核准', async () => {
    const { repo, res, first } = await buildMismatch('s2b-replaced', true);
    expect(res.code, res.err).toBe(0);
    const poses = readAssets(repo, 'poses');
    const bad = poses.find((p) => p.output.file === first);
    expect(bad.status).toBe('processed');
    expect(sha256Hex(OLD)).not.toBe(bad.output.sha256);
    expect(Array.isArray(bad.approvals.po)).toBe(false);
    expect(poses.filter((p) => p.status === 'approved')).toHaveLength(poses.length - 1);
  }, HEAVY_TIMEOUT);

  it('D13 已列換圖清單但目前檔案不等於換圖 commit 內容：結束碼 1', async () => {
    const { res, first } = await buildMismatch('s2b-replaced-bad', true, Buffer.from('另一份位元組'));
    expect(res.code).toBe(1);
    expect(res.err).toContain(first);
    expect(res.err).toContain('換圖 commit');
  }, HEAVY_TIMEOUT);

  it('D13 檔案在 commit 不存在：結束碼 1；待用數與預期不符：結束碼 1', async () => {
    const a = await buildS2b('s2b-missing', undefined, async () => null);
    expect(a.res.code).toBe(1);
    expect(a.res.err).toContain('不存在');
    const b = await buildS2b('s2b-count', (s2b) => {
      s2b.reserved.expectedCount = 2;
    });
    expect(b.res.code).toBe(1);
    expect(b.res.err).toContain('待用預期 2 筆');
  }, HEAVY_TIMEOUT);
});

// S3b｜PO DEV3 D5／D6：模型以第一筆 nano-banana-3 失敗紀錄的呼叫列送出時間為分界（同秒記 after）。
import { findBoundary, modelFor } from '../../scripts/art-registry/antigravity.mjs';

describe('S3b 模型分界（DEV3 D5／D6）', () => {
  const rule = {
    boundaryModel: 'gemini-nano-banana-3',
    beforeModel: 'gemini-3.1-flash-image',
    afterModel: 'gemini-nano-banana-3',
  };
  const calls = [
    { calledAt: '2026-12-11T10:40:00Z', status: 'error', error: 'No capacity available for model gemini-nano-banana-3' },
    { calledAt: '2026-12-11T10:00:00Z', status: 'ok', error: null },
    { calledAt: '2026-12-11T09:00:00Z', status: 'error', error: 'other failure' },
    { calledAt: '2026-12-11T10:29:59Z', status: 'error', error: 'No capacity available for model gemini-nano-banana-3' },
  ];

  it('取最早一筆含分界模型的失敗呼叫', () => {
    expect(findBoundary(calls, rule)?.calledAt).toBe('2026-12-11T10:29:59Z');
    expect(findBoundary(calls.filter((c) => c.status === 'ok'), rule)).toBeFalsy();
  }, HEAVY_TIMEOUT);

  it('早於分界記 before；同秒與之後記 after', () => {
    const at = '2026-12-11T10:29:59Z';
    expect(modelFor('2026-12-11T10:29:58Z', at, rule)).toBe('gemini-3.1-flash-image');
    expect(modelFor(at, at, rule)).toBe('gemini-nano-banana-3');
    expect(modelFor('2026-12-12T00:00:00Z', at, rule)).toBe('gemini-nano-banana-3');
  }, HEAVY_TIMEOUT);
});

// ---------------------------------------------------------------------------------------------
// S3b 整合測試（§7.6 第 12 點）：以合成的 mini 封存（無真實 transcript 內容）端對端驗證
// verbatim／gemini-web 判定、linkage 報告、連跑兩次 0 寫入，以及四種錯誤情境的結束碼。
// ---------------------------------------------------------------------------------------------
describe.skipIf(userProfileTmp())('S3b 端對端（合成 mini 封存）', () => {
  const CONV = 'aaaaaaaa-0000-4000-8000-000000000001';
  const BOUNDARY_AT = '2026-12-11T10:29:59Z';
  const SAVED_AT = '2026-12-10T08:00:00Z';
  const BRAIN_PREFIX = 'C:\\Users\\someone\\.gemini\\antigravity\\brain\\';
  const POSE_PNG = join(MINI_DROPBOX, 'art-assets', 'batches', 'batch-08', 'cutouts', 'pose_mini_body__fur_base.png');

  const csvTime = (iso: string) => {
    const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})Z$/.exec(iso)!;
    const h = Number(m[4]);
    const ap = h >= 12 ? '下午' : '上午';
    return `${m[1]}/${Number(m[2])}/${Number(m[3])} ${ap} ${h % 12 === 0 ? 12 : h % 12}:${m[5]}:${m[6]}`;
  };
  const jl = (o: unknown) => JSON.stringify(o);

  function makeTranscript(boundaryError: string): string {
    return [
      jl({ step_index: 1, created_at: SAVED_AT, model: 'planner-x', tool_calls: [{ name: 'generate_image', args: { ImageName: 'pose_mini_body__fur_base', AspectRatio: '1:1', ImagePaths: [], Prompt: '合成提示詞（測試）' } }] }),
      jl({ step_index: 2, created_at: '2026-12-10T08:00:09Z', type: 'GENERIC', content: `Generated image is saved at ${BRAIN_PREFIX}${CONV}\\gen1.png` }),
      jl({ step_index: 3, created_at: BOUNDARY_AT, model: 'planner-x', tool_calls: [{ name: 'generate_image', args: { ImageName: 'failed_one', AspectRatio: '1:1', ImagePaths: [], Prompt: '合成失敗呼叫' } }] }),
      jl({ step_index: 4, created_at: '2026-12-11T10:30:05Z', type: 'GENERIC', error: boundaryError }),
    ].join('\n') + '\n';
  }

  // 組出一份 mini 封存＋mini Dropbox＋策展覆寫；mutate 可竄改以製造錯誤情境
  async function setup(name: string, opts: { boundaryError?: string; csvSha?: string; zipShaOverride?: string } = {}) {
    const repo = freshRepo(name);
    expect((await run(['build', '--as-of', AS_OF, '--repo-root', repo])).code).toBe(0);
    const dropbox = join(work, `${name}-dropbox`);
    cpSync(MINI_DROPBOX, dropbox, { recursive: true });
    const poseBytes = readFileSync(POSE_PNG);
    const ag = join(work, `${name}-ag`);
    const brain = join(ag, 'brain');
    mkdirSync(join(brain, CONV, '.system_generated', 'logs'), { recursive: true });
    const transcript = Buffer.from(makeTranscript(opts.boundaryError ?? 'image failed to generate: model gemini-nano-banana-3 unavailable'), 'utf8');
    writeFileSync(join(brain, CONV, '.system_generated', 'logs', 'transcript_full.jsonl'), transcript);
    writeFileSync(join(brain, CONV, 'gen1.png'), poseBytes);
    const zipPath = join(ag, 'mini-archive.zip');
    writeFileSync(zipPath, Buffer.from('合成 zip 占位（測試）', 'utf8'));
    const shaPath = join(ag, 'mini-archive.sha256.txt');
    writeFileSync(
      shaPath,
      `${sha256Hex(transcript)}  ${CONV}/.system_generated/logs/transcript_full.jsonl\n${sha256Hex(poseBytes)}  ${CONV}/gen1.png\n`,
    );
    const csvDir = join(dropbox, 'tasks', 'SHINUAN-ART-DEV1', 'evidence');
    mkdirSync(csvDir, { recursive: true });
    const csv = [
      'conv,called_at,image_name,status,out_sha256',
      `${CONV},${csvTime(SAVED_AT)},pose_mini_body__fur_base,saved,${opts.csvSha ?? sha256Hex(poseBytes)}`,
      `${CONV},${csvTime(BOUNDARY_AT)},failed_one,error,`,
    ].join('\n') + '\n';
    writeFileSync(join(csvDir, 'gemini-genimg.csv'), csv, 'utf8');

    const real = JSON.parse(readFileSync(resolve(__dirname, '..', '..', 'scripts', 'art-registry', 'curated-sources.json'), 'utf8'));
    const s3b = { ...real.s3b, archiveZipSha256: sha256Hex(readFileSync(zipPath)) };
    s3b.modelRule = { ...real.s3b.modelRule, expectedBoundaryCalledAt: BOUNDARY_AT };
    const s2b = {
      provenance: '測試用',
      poApprovals: [],
      reserved: { provenance: '測試用', reason: '測試用待用原因', basis: [{ type: 'po-decision', task: 'SHINUAN-ART-01', decision: 'D8' }], rules: [], expectedCount: 0 },
      d13: { provenance: '測試用', collection: 'none', commit: 'dde21fbe787f6174794488c6e813a74bf1ec73ad', prNumber: 253, recordDate: '2026-12-16', task: 'SHINUAN-ART-01', decision: 'D13', expectedCount: 0, note: '測試用' },
      dependsOn: { provenance: '測試用', limbReferenceFurBase: { collection: 'none', manifestField: 'referenceFurBase' }, byteIdenticalCopies: [] },
      license: {
        provenance: '測試用',
        aiCollections: ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks', 'scene'],
        d9: { kind: 'po-statement', summary: 'PO 事後聲明（測試）', recordedAt: '2026-12-17', task: 'SHINUAN-ART-01', decision: 'D9' },
        font: { collection: 'fonts', evidence: { kind: 'license-text', summary: 'OFL 授權全文（測試）', path: 'assets/fonts/mini-font/LICENSE', recordedAt: '2026-12-08', capturedFrom: 'archived-copy' } },
        riveUnknownReason: 'Rive 授權未知（測試）',
        referenceUnknownReason: '參考圖授權未知（測試）',
      },
    };
    const curated = { ...curatedNoS2b, s2b, s3b };
    const report = join(work, `${name}-report`);
    const args = [...s2aArgs(repo, dropbox, report), '--antigravity-extract', brain, '--antigravity-zip', zipPath, '--antigravity-sha256-list', shaPath];
    const go = (a = args) => run(a, createRealIo(), { curated, gitShow: async () => null });
    return { repo, report, args, go, zipPath };
  }

  it('verbatim／gemini-web 判定、linkage 報告寫出、再跑一次 0 寫入', async () => {
    const t = await setup('s3b-e2e-ok');
    const r1 = await t.go();
    expect(r1.code, r1.err).toBe(0);
    const pose = readAssets(t.repo, 'poses')[0];
    expect(pose.source.generator.service).toBe('antigravity-generate-image');
    expect(pose.source.generator.model).toBe('gemini-3.1-flash-image');
    expect(pose.source.prompt.fidelity).toBe('verbatim');
    expect(pose.source.generator.basis.some((b: any) => b.type === 'evidence' && b.id === `antigravity.${CONV}.transcript`)).toBe(true);
    const exotic = readAssets(t.repo, 'exotic_flat_face')[0];
    expect(exotic.source.generator.service).toBe('gemini-web');
    expect(exotic.source.generator.model.state).toBe('unknown');
    expect(exotic.source.origin).toBe('ai-generated');
    const linkage = readFileSync(join(t.report, 'antigravity-linkage-report.md'), 'utf8');
    expect(linkage).toContain(pose.assetId);
    expect(linkage).toContain('byte-identical');
  }, HEAVY_TIMEOUT);

  it('第二次連跑：registry 與報告 0 個檔案被寫入', async () => {
    const t = await setup('s3b-e2e-idem');
    expect((await t.go()).code).toBe(0);
    const files = [...ALL_FILES.map((f) => join(t.repo, f)), join(t.report, 'migrate-report.md'), join(t.report, 'antigravity-linkage-report.md')];
    const stat = () => files.map((f) => readFileSync(f).toString('base64'));
    const before = stat();
    const r2 = await t.go();
    expect(r2.code, r2.err).toBe(0);
    expect(r2.out).toContain('寫入 0 份');
    expect(stat()).toEqual(before);
  }, HEAVY_TIMEOUT);

  it('CSV 對帳不符 → 結束碼 1', async () => {
    const t = await setup('s3b-e2e-csv', { csvSha: 'f'.repeat(64) });
    const r = await t.go();
    expect(r.code).toBe(1);
    expect(r.err).toContain('CSV 對帳不一致');
  }, HEAVY_TIMEOUT);

  it('分界不符（失敗呼叫不含分界模型）→ 結束碼 1', async () => {
    const t = await setup('s3b-e2e-boundary', { boundaryError: 'image failed to generate: quota exceeded' });
    const r = await t.go();
    expect(r.code).toBe(1);
    expect(r.err).toContain('分界');
  }, HEAVY_TIMEOUT);

  it('zip SHA-256 與策展表不符 → 結束碼 2', async () => {
    const t = await setup('s3b-e2e-zip');
    writeFileSync(t.zipPath, Buffer.from('被竄改的 zip', 'utf8'));
    const r = await t.go();
    expect(r.code).toBe(2);
    expect(r.err).toContain('zip SHA-256');
  }, HEAVY_TIMEOUT);

  it('只給部分 --antigravity-* 參數 → 結束碼 2', async () => {
    const t = await setup('s3b-e2e-partial');
    const partial = t.args.filter((_, i, a) => !(a[i] === '--antigravity-zip' || a[i - 1] === '--antigravity-zip'));
    const r = await t.go(partial);
    expect(r.code).toBe(2);
    expect(r.err).toContain('必須同時指定');
  }, HEAVY_TIMEOUT);
});

// ---------------------------------------------------------------------------------------------
// S4 單元測試：機密／內嵌圖片掃描、證據副本與擋下、qa 回填、legacy 清冊
// ---------------------------------------------------------------------------------------------
describe('S4 證據掃描與回填', () => {
  const memFs = (files: Record<string, Buffer | string>) => ({
    async readFile(p: string) {
      const k = Object.keys(files).find((x) => resolve(x) === resolve(p));
      if (!k) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      return Buffer.from(files[k] as string | Buffer);
    },
  });
  const ROOT = resolve('X:/mem-dropbox');
  const at = (rel: string) => join(ROOT, ...rel.split('\\'));
  const REPO = resolve('X:/mem-repo');
  const inRepo = (rel: string) => join(REPO, ...rel.split('/'));
  const AS_OF_R1 = '2026-12-18';

  it('scanBuffer：命中只回報樣式名稱與次數，不回傳內容', () => {
    const secret = 'ghp_' + 'a'.repeat(36);
    const r = scanBuffer(Buffer.from(`token=${secret}\nfoo`, 'utf8'));
    expect(r.secrets).toHaveLength(1);
    expect(JSON.stringify(r)).not.toContain(secret);
    expect(r.embedded).toEqual([]);
    const e = scanBuffer(Buffer.from('<img src="data:image/png;base64,AAAA">', 'utf8'));
    expect(e.embedded.length).toBeGreaterThan(0);
    expect(scanBuffer(Buffer.from('一般文字報告，沒有任何機密。', 'utf8'))).toEqual({ secrets: [], embedded: [] });
  }, HEAVY_TIMEOUT);

  it('scanBuffer：UTF-16 LE／BE（有無 BOM、奇數位移）的機密與內嵌圖片樣式都會命中（Codex R1 B1）', () => {
    const secret = 'ghp_' + 'b'.repeat(36);
    const text = `報告 token=${secret}\n<img src="data:image/png;base64,AAAA">`;
    const le = Buffer.from(text, 'utf16le');
    const be = Buffer.from(le).swap16();
    const variants = [
      le,
      be,
      Buffer.concat([Buffer.from([0xff, 0xfe]), le]),
      Buffer.concat([Buffer.from([0xfe, 0xff]), be]),
      Buffer.concat([Buffer.from([0x41]), le]),
      Buffer.concat([Buffer.from([0x41]), be]),
    ];
    for (const v of variants) {
      const r = scanBuffer(v);
      expect(r.secrets.map((h) => h.pattern)).toEqual(['github-token（ghp_／gho_／ghs_／github_pat_）']);
      expect(r.secrets[0]?.count).toBe(1);
      expect(r.embedded.map((h) => h.pattern)).toContain('data:image/ URI');
      expect(JSON.stringify(r)).not.toContain(secret);
    }
    // 不含 NUL 的 UTF-8 文字只解碼一次；同一命中不因多種解碼而重複計數
    expect(decodeCandidates(Buffer.from('abc', 'utf8'))).toHaveLength(1);
    expect(scanBuffer(Buffer.from(`${secret}\0`, 'utf8')).secrets[0]?.count).toBe(1);
  }, HEAVY_TIMEOUT);

  it('buildEvidence：無命中產出索引；有命中放進 blocked 且報告不含命中內容', async () => {
    const s4 = { files: [
      { id: 'qa-report.a', role: 'qa-report', source: 'tasks\\A\\qa.md', dest: 'tasks/A/qa.md' },
      { id: 'qa-report.b', role: 'qa-report', source: 'tasks\\B\\qa.md', dest: 'tasks/B/qa.md' },
    ] };
    const secret = 'AKIA' + 'B'.repeat(16);
    const fs = memFs({ [at('tasks\\A\\qa.md')]: 'clean A', [at('tasks\\B\\qa.md')]: `leak ${secret}` });
    const findings: string[] = [];
    const ev = await buildEvidence({ s4, byCollection: {}, archive: null, dropboxRoot: ROOT, repoRoot: REPO, asOf: AS_OF_R1, fs, findings });
    expect(findings).toEqual([]);
    expect(ev.stats.count).toBe(2);
    expect(ev.blocked).toHaveLength(1);
    expect(ev.blocked[0]!.source).toBe('tasks\\B\\qa.md');
    expect(renderBlockedReport(ev.blocked)).not.toContain(secret);
    expect(ev.indexDoc!.files.map((f: any) => f.file)).toEqual(['assets/registry/evidence/tasks/A/qa.md', 'assets/registry/evidence/tasks/B/qa.md']);
    expect(ev.indexDoc!.files[0].sha256).toBe(sha256Hex(Buffer.from('clean A')));
  }, HEAVY_TIMEOUT);

  it('buildEvidence：D7 例外只對指定檔＋指定內嵌圖片樣式生效，其他檔同樣式與機密樣式仍命中', async () => {
    const text = '文字敘述 data:image/ 不含圖片資料';
    const s4 = {
      scanExceptions: [{ source: 'tasks\\A\\qa.md', sha256: sha256Hex(Buffer.from(text)), patterns: ['data:image/ URI'], reason: '誤判', decision: 'SHINUAN-ART-DEV3 D7' }],
      files: [
        { id: 'qa-report.a', role: 'qa-report', source: 'tasks\\A\\qa.md', dest: 'tasks/A/qa.md' },
        { id: 'qa-report.b', role: 'qa-report', source: 'tasks\\B\\qa.md', dest: 'tasks/B/qa.md' },
      ],
    };
    const ghp = 'ghp_' + 'c'.repeat(36);
    const run1 = async (a: string, b: string) =>
      buildEvidence({ s4, byCollection: {}, archive: null, dropboxRoot: ROOT, repoRoot: REPO, asOf: AS_OF_R1, fs: memFs({ [at('tasks\\A\\qa.md')]: a, [at('tasks\\B\\qa.md')]: b }), findings: [] });
    const r1 = await run1(text, 'clean');
    expect(r1.blocked).toEqual([]);
    expect(r1.exceptions).toHaveLength(1);
    expect(r1.exceptions[0]).toMatchObject({ source: 'tasks\\A\\qa.md', decision: 'SHINUAN-ART-DEV3 D7' });
    // 例外條目 notes 註明例外（預審 R1 B2）
    expect(r1.indexDoc!.files.find((f: any) => f.id === 'qa-report.a').notes).toContain('SHINUAN-ART-DEV3 D7 例外放行');
    // 來源檔內容變了（sha256 不符釘住值）→ 例外失效、照樣擋下（預審 R1 N3）
    const r5 = await run1(`${text} 增修`, 'clean');
    expect(r5.exceptions).toEqual([]);
    expect(r5.blocked.some((b) => b.source === 'tasks\\A\\qa.md' && b.kind === 'embedded')).toBe(true);
    const r2 = await run1(text, text);
    expect(r2.blocked.map((b) => b.source)).toEqual(['tasks\\B\\qa.md']);
    const r3 = await run1(`${text} ${ghp}`, 'clean');
    expect(r3.blocked.some((b) => b.source === 'tasks\\A\\qa.md' && b.kind === 'secret')).toBe(true);
    const r4 = await run1(`${text} "inlineData"`, 'clean');
    expect(r4.blocked.some((b) => b.source === 'tasks\\A\\qa.md' && b.kind === 'embedded')).toBe(true);
  }, HEAVY_TIMEOUT);

  it('buildEvidence：來源不存在與條目引用無副本的證據都是 FINDING', async () => {
    const s4 = { files: [{ id: 'x', role: 'qa-report', source: 'tasks\\Z\\none.md', dest: 'tasks/Z/none.md' }] };
    const byCollection = { c: [{ assetId: 'c:1', source: { prompt: { ref: { type: 'evidence', id: 'ghost.id' } } } }] };
    const findings: string[] = [];
    await buildEvidence({ s4, byCollection, archive: null, dropboxRoot: ROOT, repoRoot: REPO, asOf: AS_OF_R1, fs: memFs({}), findings });
    expect(findings.some((f) => f.includes('證據來源不存在'))).toBe(true);
    expect(findings.some((f) => f.includes('ghost.id'))).toBe(true);
  }, HEAVY_TIMEOUT);

  // 預審 R1 B1／B2：日期取 --as-of、同 sha256 沿用舊值、來源增修另存新快照、副本不可覆寫
  describe('證據日期與不可覆寫', () => {
    const s4 = {
      files: [{ id: 'po-decisions.a.{date}', role: 'po-decisions', task: 'A', source: 'tasks\\A\\po-decisions.md', dest: 'tasks/A/po-decisions.{date}.md' }],
      qaApprovals: [],
    };
    const byCollection = { c: [{ assetId: 'c:1', approvals: { po: { ref: { type: 'po-decision', task: 'A' } } } }] };
    const go = async (files: Record<string, Buffer | string>, asOf: string | null = AS_OF_R1) => {
      const findings: string[] = [];
      const ev = await buildEvidence({ s4, byCollection, archive: null, dropboxRoot: ROOT, repoRoot: REPO, asOf, fs: memFs(files), findings });
      return { ev, findings };
    };
    /** 模擬上一次 build 的結果寫進記憶體 repo */
    const persist = (ev: any) => ({
      [inRepo('assets/registry/evidence/index.json')]: JSON.stringify(ev.indexDoc),
      ...Object.fromEntries(ev.copies.map((c: any) => [inRepo(c.rel), c.bytes])),
    });

    it('新增副本：{date} 代入 --as-of，copiedAt 與 secretScan.date 取 --as-of', async () => {
      const { ev, findings } = await go({ [at('tasks\\A\\po-decisions.md')]: 'v1' });
      expect(findings).toEqual([]);
      const e = ev.indexDoc!.files[0];
      expect(e).toMatchObject({ id: 'po-decisions.a.20261218', file: 'assets/registry/evidence/tasks/A/po-decisions.20261218.md', copiedAt: '2026-12-18', secretScan: { date: '2026-12-18' } });
      expect(ev.idMap.get('po-decisions.a.{date}')).toBe('po-decisions.a.20261218');
    }, HEAVY_TIMEOUT);

    it('同來源同 sha256：換一天重跑仍沿用舊 id、檔名、copiedAt 與 secretScan.date', async () => {
      const first = await go({ [at('tasks\\A\\po-decisions.md')]: 'v1' });
      const again = await go({ ...persist(first.ev), [at('tasks\\A\\po-decisions.md')]: 'v1' }, '2026-12-25');
      expect(again.findings).toEqual([]);
      expect(again.ev.indexDoc).toEqual(first.ev.indexDoc);
      expect(again.ev.stats.carried).toBe(0);
    }, HEAVY_TIMEOUT);

    it('來源增修：以新的 --as-of 另存新快照，舊快照條目原樣保留', async () => {
      const first = await go({ [at('tasks\\A\\po-decisions.md')]: 'v1' });
      const next = await go({ ...persist(first.ev), [at('tasks\\A\\po-decisions.md')]: 'v2' }, '2026-12-20');
      expect(next.findings).toEqual([]);
      expect(next.ev.indexDoc!.files.map((f: any) => [f.id, f.copiedAt])).toEqual([
        ['po-decisions.a.20261218', '2026-12-18'],
        ['po-decisions.a.20261220', '2026-12-20'],
      ]);
      expect(next.ev.stats.carried).toBe(1);
      expect(next.ev.copies.map((c: any) => c.rel)).toEqual(['assets/registry/evidence/tasks/A/po-decisions.20261220.md']);
    }, HEAVY_TIMEOUT);

    it('來源增修但沿用同一天：同 id／同檔名已存在 → FINDING，不覆寫', async () => {
      const first = await go({ [at('tasks\\A\\po-decisions.md')]: 'v1' });
      const same = await go({ ...persist(first.ev), [at('tasks\\A\\po-decisions.md')]: 'v2' });
      expect(same.findings.some((f) => f.includes('不得覆寫'))).toBe(true);
      expect(same.ev.copies).toEqual([]);
    }, HEAVY_TIMEOUT);

    it('T4（B1）：既有副本被竄改 → FINDING、不放進 copies（不覆寫）', async () => {
      const first = await go({ [at('tasks\\A\\po-decisions.md')]: 'v1' });
      const tampered = { ...persist(first.ev), [inRepo(first.ev.copies[0]!.rel)]: 'tampered', [at('tasks\\A\\po-decisions.md')]: 'v1' };
      const r = await go(tampered);
      expect(r.findings.some((f) => f.includes('不得覆寫'))).toBe(true);
      expect(r.ev.copies).toEqual([]);
      // 沒有 evidence-index、但目標檔已存在且內容不同，同樣不得覆寫
      const orphan = await go({ [inRepo('assets/registry/evidence/tasks/A/po-decisions.20261218.md')]: 'other', [at('tasks\\A\\po-decisions.md')]: 'v1' });
      expect(orphan.findings.some((f) => f.includes('不得覆寫'))).toBe(true);
      expect(orphan.ev.copies).toEqual([]);
    }, HEAVY_TIMEOUT);

    it('沒有 --as-of（check）時需要新增副本 → FINDING', async () => {
      const r = await go({ [at('tasks\\A\\po-decisions.md')]: 'v1' }, null);
      expect(r.findings.some((f) => f.includes('未提供 --as-of'))).toBe(true);
    }, HEAVY_TIMEOUT);

    it('頂層 notes 寫入封存 zip 檔名與 SHA256（預審 R1 B3）', async () => {
      const findings: string[] = [];
      const ev = await buildEvidence({
        s4, byCollection, archive: null, archiveInfo: { zipName: 'brain.zip', zipSha256: 'f'.repeat(64) },
        dropboxRoot: ROOT, repoRoot: REPO, asOf: AS_OF_R1, fs: memFs({ [at('tasks\\A\\po-decisions.md')]: 'v1' }), findings,
      });
      expect(ev.indexDoc!.notes).toContain(`brain.zip（SHA256 ${'f'.repeat(64)}）`);
    }, HEAVY_TIMEOUT);
  });

  it('applyQa：回填有紀錄者、沒有紀錄者維持 unknown、重複歸屬為 FINDING', () => {
    const mk = (file: string) => ({ assetId: `c:${file}`, version: 1, output: { file }, approvals: {} as any });
    const a = mk('a.png');
    const b = mk('b.png');
    const s4 = {
      qaNoHashReason: '報告未綁定雜湊', qaActorUnknownReason: '未署名', qaDateUnknownReason: '未記日期', qaNotFoundReason: '查無 QA 報告',
      qaApprovals: [{ id: 'g1', files: ['a.png'], records: [{ result: 'PASS', method: 'independent-qa', actor: null, date: '2026-12-02', basis: [], evidenceIds: ['qa.x'], note: '測試 QA' }] }],
    };
    const findings: string[] = [];
    const r = applyQa({ byCollection: { c: [a, b] }, s4, poGroups: [], haveIds: new Set(['qa.x']), findings });
    expect(findings).toEqual([]);
    expect(r.perGroup).toEqual({ g1: 1 });
    expect(r.stillUnknown).toEqual(['c:b.png']);
    expect(a.approvals.qa[0]).toMatchObject({ result: 'PASS', date: '2026-12-02', boundSha256: { state: 'unknown', reason: '報告未綁定雜湊' }, actor: { state: 'unknown' } });
    expect(a.approvals.qa[0].note).toContain('qa.x');
    expect(b.approvals.qa).toMatchObject({ state: 'unknown', reason: '查無 QA 報告' });
    // 證據 id 沒有副本、同一檔屬多組
    const f2: string[] = [];
    applyQa({ byCollection: { c: [mk('a.png')] }, s4: { ...s4, qaApprovals: [s4.qaApprovals[0], { ...s4.qaApprovals[0], id: 'g2' }] }, poGroups: [], haveIds: new Set(), findings: f2 });
    expect(f2.some((x) => x.includes('沒有副本'))).toBe(true);
    expect(f2.some((x) => x.includes('重複'))).toBe(true);
    // 樣板 id（{date}）經 idMap 解析成實際 id 後才比對副本與寫入 note（預審 R1 B2）
    const c = mk('a.png');
    const g0 = s4.qaApprovals[0]!;
    const s4d = { ...s4, qaApprovals: [{ ...g0, records: [{ ...g0.records[0]!, evidenceIds: ['po.{date}'] }] }] };
    const f3: string[] = [];
    applyQa({ byCollection: { c: [c] }, s4: s4d, poGroups: [], haveIds: new Set(['po.20261218']), idMap: new Map([['po.{date}', 'po.20261218']]), findings: f3 });
    expect(f3).toEqual([]);
    expect(c.approvals.qa[0].note).toContain('po.20261218');
    expect(c.approvals.qa[0].note).not.toContain('{date}');
  }, HEAVY_TIMEOUT);

  it('buildLegacy：依種類排序、LF、雜湊不符為 FINDING', async () => {
    const body = Buffer.from('old art');
    const csvRows = [
      { inventory_id: 'D1', path: 'art-assets/batches/b1/x.png', class: '歷史', subclass: 'batch', sha256_bytes: sha256Hex(body) },
      { inventory_id: 'D2', path: 'tasks/SHINUAN-ART-PILOT/p.png', class: '歷史', subclass: 'pilot', sha256_bytes: sha256Hex(body) },
      { inventory_id: 'D3', path: 'art-assets/batches/b1/3d-poc/y.png', class: '歷史', subclass: 'poc', sha256_bytes: 'x' },
      { inventory_id: 'D4', path: 'art-assets/old/z.png', class: '現行', subclass: 'cur', sha256_bytes: sha256Hex(body) },
    ];
    const legacy = { csvClass: '歷史', pilotPrefix: 'tasks/SHINUAN-ART-PILOT/', excludePathContains: ['3d-poc'], explicit: [{ inventoryId: 'D4', kind: 'superseded-raw', replacedBy: ['c:new'], basis: '測試依據' }] };
    const fs = memFs({ [at('art-assets\\batches\\b1\\x.png')]: body, [at('tasks\\SHINUAN-ART-PILOT\\p.png')]: body, [at('art-assets\\old\\z.png')]: body });
    const findings: string[] = [];
    const r = await buildLegacy({ legacy, csvRows, dropboxRoot: ROOT, fs, findings });
    expect(findings).toEqual([]);
    expect(r.count).toBe(3);
    const text = r.bytes.toString('utf8');
    expect(text).not.toContain('\r');
    expect(text.indexOf('superseded-raw')).toBeLessThan(text.indexOf('historical-batch'));
    expect(text.indexOf('historical-batch')).toBeLessThan(text.indexOf('| pilot |'));
    expect(text).toContain('LEG-0003');
    const bad = await buildLegacy({ legacy, csvRows: [{ ...csvRows[0], sha256_bytes: '0'.repeat(64) }], dropboxRoot: ROOT, fs, findings: (findings.length = 0, findings) });
    expect(findings.some((f) => f.includes('不符'))).toBe(true);
    void bad;
  }, HEAVY_TIMEOUT);
});

describe('S4b 回填與追溯分級', () => {
  const curatedS4b = JSON.parse(readFileSync(resolve(__dirname, '..', '..', 'scripts', 'art-registry', 'curated-sources.json'), 'utf8')).s4b;
  const P = () => ({ state: 'unknown', reason: curatedS4b.pendingReason });
  const ROOT4 = resolve('X:/mem-s4b');
  const APPROVED = 'X:\\approved\\';
  const memFs4 = (files: Record<string, Buffer | string>) => ({
    async readFile(p: string) {
      const k = Object.keys(files).find((x) => resolve(x) === resolve(p));
      if (!k) throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
      return Buffer.from(files[k] as string | Buffer);
    },
  });
  const entry = (assetId: string, file: string, sha: string, src: Record<string, unknown> = {}) => ({
    assetId,
    classification: 'formal',
    version: 1,
    output: { file, sha256: sha },
    source: { origin: P(), rawPath: P(), rawSha256: P(), rawStage: P(), prompt: P(), generator: P(), references: P(), ...src },
    processing: P(),
    dependsOn: P(),
    license: { status: 'provisional', evidence: [] },
    approvals: { po: [] },
  });

  it('六份 PNG 集合重建後無占位，pattern_masks 只計入有證據的追溯層級', async () => {
    const byCollection: Record<string, any[]> = {};
    const runtimeItems = new Map();
    const realSha = new Map();
    for (const c of ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks', 'pattern_masks', 'scene']) {
      const id = c + ':sample';
      const sha = sha256Hex(Buffer.from(id));
      const src = c === 'pattern_masks' ? {} : { origin: 'ai-generated', generator: { state: 'unknown', reason: '測試' }, rawPath: { state: 'unknown', reason: '測試' } };
      byCollection[c] = [entry(id, c + '.png', sha, { ...src, rawSha256: sha, rawStage: 'cutout' })];
      runtimeItems.set(id, { top: { pipelineVersion: 'tool/1' }, it: { source: {} } });
      realSha.set(id, sha);
    }
    const mask = byCollection.pattern_masks![0];
    mask.dependsOn = [{ assetId: 'shared_variants:sample', relation: 'reference-fur-base' }];
    const findings: string[] = [];
    const s4Files = [curatedS4b.wpA, curatedS4b.wpD].map((id) => ({ id, source: 'x' }));
    const { upstreamCount } = await applyS4b({ byCollection, s4b: curatedS4b, s4Files, runtimeItems, riveManifest: {}, linkage: {}, archive: { list: [] }, dropboxRoot: ROOT4, approvedPrefix: APPROVED, repoRoot: ROOT4, fs: memFs4({}), findings });
    expect(findings).toEqual([]);
    expect(sweepPending(byCollection, curatedS4b.pendingReason)).toEqual([]);
    expect(mask.dependsOn[0].relation).toBe('reference-fur-base');
    expect(mask.license.status).toBe('unknown');
    const rows = computeTrace({ byCollection, realSha, runtimeSha: realSha, upstreamCount });
    expect(rows.filter((row) => row.png)).toHaveLength(6);
    expect(rows.find((row) => row.collection === 'pattern_masks')).toMatchObject({ L1: true, L2: true, L3: false, L4: false, L5: false, L6: false, L7: false });
  }, HEAVY_TIMEOUT);

  it('findPromptAnchor：標題行、勾選項目與帶粗體的存檔行皆可定位；未記載的檔名回 null', () => {
    const doc = ['# 批次', '', '### 8-1-A 睡姿', '- **存檔：** `D:\\x\\batch-08\\pose_sleep__fur_base.png`', '- [x] **ico_02.png** 已完成', '## head__a.png'].join('\n');
    expect(findPromptAnchor(doc, 'pose_sleep__fur_base.png')).toBe('第 3 行：8-1-A 睡姿');
    expect(findPromptAnchor(doc, 'ico_02.png')).toMatch(/^第 5 行：/);
    expect(findPromptAnchor(doc, 'head__a.png')).toMatch(/^第 6 行：/);
    expect(findPromptAnchor(doc, 'ico_01.png')).toBeNull();
    // 檔名須完整比對，不吃前後綴
    expect(findPromptAnchor(doc, 'sleep__fur_base.png')).toBeNull();
  }, HEAVY_TIMEOUT);

  it('applyS4b：Prompt 文件有紀錄回填 name-matched-record、沒有紀錄標具體理由 unknown；副本補 byte-identical-copy；無殘留占位', async () => {
    const sha = (s: string) => sha256Hex(Buffer.from(s));
    const dir = 'art-assets\\batches\\batch-08\\cutouts\\';
    const docSrc = 'tasks\\T\\PROMPTS-batch-08.md';
    const fs = memFs4({ [join(ROOT4, ...docSrc.split('\\'))]: ['# b8', '### 8-1-A', '- **存檔：** `D:\\a\\pose_a.png`'].join('\n') });
    // origin／generator 由 S1～S3b 回填，不屬 S4b
    const gen = { origin: 'ai-generated', generator: { state: 'unknown', reason: '測試' } };
    const byCollection: Record<string, any[]> = {
      scene: [
        entry('scene:pose_a', 'assets/scene/pose_a.png', sha('a'), { rawPath: `${APPROVED}${dir}pose_a.png`, rawSha256: sha('a'), rawStage: 'cutout', ...gen }),
        entry('scene:ico_99', 'assets/scene/ico_99.png', sha('b'), { rawPath: `${APPROVED}${dir}ico_99.png`, rawSha256: sha('b'), rawStage: 'cutout', ...gen }),
      ],
      fonts: [entry('fonts:a', 'assets/fonts/a.ttf', sha('f'), { origin: 'third-party' }), entry('fonts:a_android', 'apps/mobile/a.ttf', sha('f'), { origin: 'third-party' })],
    };
    const findings: string[] = [];
    const s4Files = [{ id: curatedS4b.wpA, source: 'x\\wpa.md' }, { id: 'prompts.batch-08', source: docSrc }];
    const r = await applyS4b({ byCollection, s4b: curatedS4b, s4Files, runtimeItems: new Map(), riveManifest: { riveCliVersion: '0' }, linkage: {}, archive: { list: [] }, dropboxRoot: ROOT4, approvedPrefix: APPROVED, repoRoot: ROOT4, fs, findings });
    expect(findings).toEqual([]);
    const [a, b] = byCollection.scene!;
    expect(a.source.prompt).toEqual({ fidelity: 'name-matched-record', ref: { type: 'evidence', id: 'prompts.batch-08', anchor: '第 2 行：8-1-A' } });
    expect(b.source.prompt.state).toBe('unknown');
    expect(b.source.prompt.reason).toBe(`${curatedS4b.reasons.promptDocNoEntry}（prompts.batch-08）`);
    expect(r.stats.promptDocMiss).toHaveLength(1);
    // cutout：去背（工具未留存）→ 原樣複製（位元組相同）
    expect(a.processing.map((s: any) => s.stage)).toEqual(['raw-to-cutout', 'import-copy']);
    expect(a.processing[1].linkage.method).toBe('byte-identical');
    expect(a.source.references.reason).toBe(curatedS4b.reasons.referencesNonAntigravity);
    expect(a.dependsOn.reason).toBe(curatedS4b.reasons.dependsOnNone);
    // 字型副本 → 正本
    const [, copy] = byCollection.fonts!;
    expect(copy.dependsOn).toEqual([{ assetId: 'fonts:a', relation: 'byte-identical-copy', boundSha256: sha('f') }]);
    expect(r.stats.dependsOnAdded['byte-identical-copy']).toBe(1);
    expect(byCollection.fonts![0].processing.state).toBe('na');
    expect(sweepPending(byCollection, curatedS4b.pendingReason)).toEqual([]);
  }, HEAVY_TIMEOUT);

  it('applyS4b：原圖與輸出位元組不同時 import-copy 記 FINDING；策展表缺理由鍵記 FINDING', async () => {
    const sha = (s: string) => sha256Hex(Buffer.from(s));
    const byCollection: Record<string, any[]> = { poses: [entry('poses:x', 'assets/poses/x.png', sha('o'), { rawPath: `${APPROVED}other\\x.png`, rawSha256: sha('r'), rawStage: 'generated-raw' })] };
    const findings: string[] = [];
    const reasons = { ...curatedS4b.reasons };
    delete reasons.promptQ8;
    await applyS4b({ byCollection, s4b: { ...curatedS4b, reasons }, s4Files: [{ id: curatedS4b.wpA, source: 'x' }], runtimeItems: new Map(), riveManifest: {}, linkage: {}, archive: { list: [] }, dropboxRoot: ROOT4, approvedPrefix: APPROVED, repoRoot: ROOT4, fs: memFs4({}), findings });
    expect(findings.some((f) => f.includes('rawSha256 與 output.sha256 不同'))).toBe(true);
    expect(findings.some((f) => f.includes('缺少 promptQ8'))).toBe(true);
  }, HEAVY_TIMEOUT);

  it('sweepPending：列出殘留占位路徑', () => {
    const e = entry('c:x', 'assets/x.png', '0'.repeat(64));
    const hits = sweepPending({ c: [e] }, curatedS4b.pendingReason);
    expect(hits).toContain('c:x.processing');
    expect(hits).toContain('c:x.source.prompt');
  }, HEAVY_TIMEOUT);

  it('computeTrace：L1～L7 判定與上游步驟排除', () => {
    const s = 'a'.repeat(64);
    const good = { stage: 'raw-to-output', tool: { name: 't', version: '1' }, parameters: { values: {} }, linkage: { method: 'reproducible-rerun', basis: [] } };
    const upstream = { stage: 'import-copy', tool: P(), parameters: P(), linkage: { method: 'name-only', basis: [] } };
    const e1 = {
      assetId: 'exotic_flat_face:a', version: 2, output: { sha256: s },
      source: { rawSha256: s, rawStage: 'generated-raw', prompt: { fidelity: 'verbatim' }, generator: { model: 'm', parameters: { values: {} } } },
      processing: [upstream, good],
      license: { status: 'verified', evidence: [{ capturedFrom: 'after-the-fact-statement' }] },
      approvals: { po: [{ decision: 'approved', boundSha256: s, assetVersion: 2 }] },
    };
    const e2 = { ...e1, assetId: 'exotic_flat_face:b', approvals: { po: [{ decision: 'approved', boundSha256: s, assetVersion: 1 }] }, license: { status: 'provisional', evidence: [] } };
    const rows = computeTrace({
      byCollection: { exotic_flat_face: [e1, e2] },
      realSha: new Map([['exotic_flat_face:a', s], ['exotic_flat_face:b', 'b'.repeat(64)]]),
      runtimeSha: new Map([['exotic_flat_face:a', s], ['exotic_flat_face:b', null]]),
      upstreamCount: new Map([['exotic_flat_face:a', 1], ['exotic_flat_face:b', 0]]),
    });
    expect(rows[0]).toMatchObject({ png: true, L1: true, L2: true, L3: true, L4: true, L5: true, L6: true, L7: true, licenseBasis: 'includes-after-the-fact-statement' });
    // b：重算雜湊不符（L1 否）、上游 name-only 未排除（L3 否）、assetVersion 不符（L7 否）
    expect(rows[1]).toMatchObject({ L1: false, L3: false, L6: false, L7: false, licenseBasis: null });
  }, HEAVY_TIMEOUT);
});
