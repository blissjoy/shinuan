// SHINUAN-ART-DEV3（#272）S1｜遷移工具測試：T1 重跑一致、T2 中斷續跑、T3 --as-of 無關、T5 圍堵、check、參數。
// T4（證據副本竄改）屬 S4，不在本檔。S2a（Dropbox 雜湊索引、exotic rawPath、cutout 鏈）見檔尾。
// 開發自測，不等於獨立 QA 驗收。
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { main } from '../../scripts/art-registry/migrate.mjs';
import { createRealIo, createSafeFs, sha256Hex } from '../../scripts/art-registry/fs-safe.mjs';

const HEAVY_TIMEOUT = 120_000;
const MINI = resolve(__dirname, '..', 'fixtures', 'art-registry-migrate', 'mini-repo');
const AS_OF = '2026-12-17';
const REGISTRY_FILES = [
  'exotic_flat_face',
  'shared_variants',
  'poses',
  'limb_masks',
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
  work = mkdtempSync(join(tmpdir(), 'art-registry-migrate-'));
  const repo = freshRepo('clean');
  const r = await run(['build', '--as-of', AS_OF, '--repo-root', repo]);
  expect(r.code).toBe(0);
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
  });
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

describe('T2 中斷於每個 rename 後重跑，結果等同乾淨執行', () => {
  it('k = 0..N 皆可續跑且無殘留暫存檔', async () => {
    const n = ALL_FILES.length;
    for (let k = 0; k <= n; k++) {
      const repo = freshRepo(`t2-${k}`);
      const faulted = await run(['build', '--as-of', AS_OF, '--repo-root', repo, '--fault-after-renames', String(k), '--i-know-this-is-a-test']);
      expect(faulted.code).toBe(k < n ? 3 : 0);
      const rerun = await run(['build', '--as-of', AS_OF, '--repo-root', repo]);
      expect(rerun.code).toBe(0);
      expect(snapshot(repo)).toEqual(cleanBytes);
      const leftovers = readdirSync(join(repo, 'assets/registry')).filter((f) => f.endsWith('.dev3tmp'));
      expect(leftovers).toEqual([]);
    }
  }, HEAVY_TIMEOUT);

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

  it('白名單外寫入被擋下', async () => {
    const root = join(work, 'wl');
    mkdirSync(root, { recursive: true });
    const fs = createSafeFs({ io: createRealIo(), readRoots: [root], writeRules: [{ root, allow: (rel: string) => rel === 'ok.json' }] });
    expect(() => fs.writeFile(join(root, 'bad.json'), Buffer.from('x'), { flag: 'wx' })).toThrow();
    expect(() => fs.writeFile(join(work, 'outside.json'), Buffer.from('x'), { flag: 'wx' })).toThrow();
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

describe.skipIf(userProfileTmp())('S2a Dropbox 回填 rawPath／rawSha256／rawStage', () => {
  it('五個 PNG 集合回填：exotic 以雜湊選目錄（排除同名誘餌）、cutout 鏈依輸出雜湊', async () => {
    const repo = freshRepo('s2a-fill');
    const dropbox = join(work, 's2a-fill-dropbox');
    cpSync(MINI_DROPBOX, dropbox, { recursive: true });
    const report = join(work, 's2a-fill-report');
    const r = await run(s2aArgs(repo, dropbox, report));
    expect(r.code).toBe(0);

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
    return { repo, res };
  }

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

  it('D13 位元組不符：該檔維持 processed，且不造新核准', async () => {
    let first: string | null = null;
    const { repo, res } = await buildS2b('s2b-mismatch', undefined, async (_c, p) => {
      first ??= p;
      return p === first ? Buffer.from('不同的位元組') : readFileSync(join(MINI, p));
    });
    expect(res.code, res.err).toBe(0);
    const poses = readAssets(repo, 'poses');
    const bad = poses.find((p) => p.output.file === first);
    expect(bad.status).toBe('processed');
    expect(sha256Hex(Buffer.from('不同的位元組'))).not.toBe(bad.output.sha256);
    expect(Array.isArray(bad.approvals.po)).toBe(false);
    expect(poses.filter((p) => p.status === 'approved')).toHaveLength(poses.length - 1);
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
