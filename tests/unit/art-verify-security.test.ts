// SHINUAN-ART-DEV2（#271）｜art:verify 驗證擴充、跨清冊完整性、路徑安全圍堵（N-01～N-10）與 Gate A 缺口測試。
// 開發自測，不等於獨立 QA 驗收。

import { execFileSync } from 'node:child_process';
import fs, { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { createImage } from '../../scripts/art-pipeline/algorithms.mjs';
import { main as cliMain } from '../../scripts/art-pipeline/cli.mjs';
import { decodeImage, encodePng } from '../../scripts/art-pipeline/image-io.mjs';
import { SOURCE_CATALOG, main as intakeMain } from '../../scripts/art-pipeline/intake.mjs';
import {
  defaultFsOps,
  redactRawPath,
  resolveConfiguredRawDir,
  resolveRawPathForRead,
  safeWriteFileSync,
  validateApprovedRawPath,
  validateContainedPath,
  validateRelativeRepoPath,
} from '../../scripts/art-pipeline/path-safety.mjs';
import { MANIFEST_FILE, processAssets, verifyAssets } from '../../scripts/art-pipeline/pipeline.mjs';
import {
  buildReverseImpactIndex,
  detectDependencyCycles,
  detectDuplicateShas,
  formatVerifyReportJson,
  formatVerifyReportMarkdown,
  queryReverseImpact,
  validateRuntimeManifestSchema,
  verifyAllAssets,
  writeVerifyReports,
} from '../../scripts/art-pipeline/verify-all.mjs';

const REPO_ROOT = resolve(__dirname, '..', '..');
const APPROVED_PREFIX = 'D:\\Dropbox\\ai-bridge\\shinuan\\';
const HEAVY_TIMEOUT = 120_000;

const tempDirs: string[] = [];
function makeTemp(prefix = 'shinuan-dev2-'): string {
  const d = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(d);
  return d;
}

afterAll(() => {
  for (const d of tempDirs) {
    try {
      rmSync(d, { recursive: true, force: true });
    } catch {
      // ignore cleanup errors on temp dirs
    }
  }
});

/** 建立最小合法 RGBA PNG（供測試用）。 */
function makePng(w = 1024, h = 1024, rgba: [number, number, number, number] = [200, 200, 200, 255]): Buffer {
  const img = createImage(w, h);
  // 留四角透明、中央放色塊
  const x0 = Math.floor(w / 4);
  const y0 = Math.floor(h / 4);
  const x1 = Math.floor((w * 3) / 4);
  const y1 = Math.floor((h * 3) / 4);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * w + x) * 4;
      img.data[i] = rgba[0];
      img.data[i + 1] = rgba[1];
      img.data[i + 2] = rgba[2];
      img.data[i + 3] = rgba[3];
    }
  }
  return encodePng(img);
}

/** 檢查目前環境是否允許建立真實 OS symlink（檔案與目錄）。 */
function probeSymlinkCapability(): { supported: boolean; reason: string } {
  const probeDir = makeTemp('shinuan-symprobe-');
  const targetFile = join(probeDir, 'target.txt');
  const linkFile = join(probeDir, 'link.txt');
  writeFileSync(targetFile, 'ok');
  try {
    symlinkSync(targetFile, linkFile, 'file');
    return { supported: true, reason: '' };
  } catch (e: any) {
    return { supported: false, reason: `${e?.code ?? 'ERR'}: ${e?.message ?? '無法建立 symlink'}` };
  }
}

const SYMLINK_PROBE = probeSymlinkCapability();

// ---------------------------------------------------------------------------
// §3.4 負向測試（N-01 ～ N-10）
// ---------------------------------------------------------------------------

describe('§3.4 路徑安全負向測試（N-01 ～ N-10）', () => {
  it('N-01：manifest file 含 ../ 跳出 repo → FAIL，且不發生任何讀檔', () => {
    const dir = makeTemp();
    const manifest = {
      schemaVersion: 2,
      catalog: { rawSpecs: 40, outputs: 50 },
      anchors: {},
      complete: false,
      presentOutputs: 1,
      missingOutputs: [],
      assets: [{ id: 'head__flat_face__fur_base', file: '../../../etc/passwd', sha256: '0'.repeat(64) }],
      alignment: [],
    };
    writeFileSync(join(dir, MANIFEST_FILE), JSON.stringify(manifest), 'utf8');

    const base = defaultFsOps();
    const readSpy = vi.fn(base.readFileSync);
    const streamSpy = vi.fn(base.createReadStream!);
    const fsOps = { ...base, readFileSync: readSpy as any, createReadStream: streamSpy as any };

    const res = verifyAssets(dir, { allowPartial: true, fsOps });
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.includes('路徑遍歷'))).toBe(true);
    // 只讀了 manifest.json 一次，絕不讀 ../../../etc/passwd
    expect(readSpy).toHaveBeenCalledTimes(1);
    expect(String(readSpy.mock.calls[0]?.[0])).toContain(MANIFEST_FILE);
    expect(streamSpy).not.toHaveBeenCalled();
  });

  it('N-02：file 為 Windows 絕對路徑（C:\\Windows\\win.ini）或 POSIX 絕對路徑（/etc/passwd）→ FAIL，零讀檔', () => {
    for (const badPath of ['C:\\Windows\\win.ini', '/etc/passwd']) {
      const dir = makeTemp();
      const manifest = {
        schemaVersion: 2,
        catalog: { rawSpecs: 40, outputs: 50 },
        anchors: {},
        complete: false,
        presentOutputs: 1,
        missingOutputs: [],
        assets: [{ id: 'head__flat_face__fur_base', file: badPath, sha256: '0'.repeat(64) }],
        alignment: [],
      };
      writeFileSync(join(dir, MANIFEST_FILE), JSON.stringify(manifest), 'utf8');

      const base = defaultFsOps();
      const readSpy = vi.fn(base.readFileSync);
      const fsOps = { ...base, readFileSync: readSpy as any };

      const res = verifyAssets(dir, { allowPartial: true, fsOps });
      expect(res.ok).toBe(false);
      expect(res.errors.some((e) => e.includes('禁止絕對路徑'))).toBe(true);
      // 僅讀 manifest.json，不讀惡意絕對路徑
      expect(readSpy).toHaveBeenCalledTimes(1);
      // 報告不得回顯可疑路徑全文
      expect(res.errors.join('\n')).not.toContain('win.ini');
      expect(res.errors.join('\n')).not.toContain('/etc/passwd');
    }
  });

  it('N-03：source.rawPath 前綴假冒（-evil）、UNC、\\\\?\\ → FAIL；大小寫變體於 Windows 等同通過', () => {
    const spoof = validateApprovedRawPath('D:\\Dropbox\\ai-bridge\\shinuan-evil\\art-assets\\a.png', {
      approvedPrefix: APPROVED_PREFIX,
      assetId: 'exotic_flat_face:test',
      field: 'source.rawPath',
    });
    expect(spoof.ok).toBe(false);

    const unc = validateApprovedRawPath('\\\\server\\share\\art-assets\\a.png', {
      approvedPrefix: APPROVED_PREFIX,
      assetId: 'exotic_flat_face:test',
      field: 'source.rawPath',
    });
    expect(unc.ok).toBe(false);

    const device = validateApprovedRawPath('\\\\?\\D:\\Dropbox\\ai-bridge\\shinuan\\art-assets\\a.png', {
      approvedPrefix: APPROVED_PREFIX,
      assetId: 'exotic_flat_face:test',
      field: 'source.rawPath',
    });
    expect(device.ok).toBe(false);

    const caseVariant = validateApprovedRawPath('d:\\dropbox\\AI-BRIDGE\\SHINUAN\\art-assets\\a.png', {
      approvedPrefix: APPROVED_PREFIX,
      assetId: 'exotic_flat_face:test',
      field: 'source.rawPath',
    });
    expect(caseVariant.ok).toBe(true);
    if (caseVariant.ok) {
      expect(caseVariant.relativeTail).toBe('art-assets/a.png');
      expect(caseVariant.caseMismatch).toBe(true);
    }
    const exactMatch = validateApprovedRawPath(`${APPROVED_PREFIX}art-assets\\a.png`, {
      approvedPrefix: APPROVED_PREFIX,
      assetId: 'exotic_flat_face:test',
      field: 'source.rawPath',
    });
    expect(exactMatch.ok).toBe(true);
    if (exactMatch.ok) expect(exactMatch.caseMismatch).toBe(false);
  });

  it('R1-B1：processAssets 原圖目錄內含指向外部之 symlink → 拒絕且零 readFileSync', () => {
    const rawDir = makeTemp('shinuan-r1b1-raw-');
    const outDir = makeTemp('shinuan-r1b1-out-');
    const fakeRaw = join(rawDir, 'ANCHOR_01_master_grayscale_cat.png');
    writeFileSync(fakeRaw, 'dummy');

    const base = defaultFsOps();
    const readSpy = vi.fn(base.readFileSync);
    const fakeFs = {
      ...base,
      readFileSync: readSpy as any,
      lstatSync: ((p: any) => {
        const st = base.lstatSync(p);
        if (resolve(String(p)) === resolve(fakeRaw)) {
          return { ...st, isSymbolicLink: () => true, isDirectory: () => false };
        }
        return st;
      }) as any,
    };

    expect(() =>
      processAssets({
        rawDir,
        outDir,
        allowPartial: true,
        only: ['ANCHOR_01_master_grayscale_cat'],
        fsOps: fakeFs,
      }),
    ).toThrow(/symlink|junction/);
    expect(readSpy).not.toHaveBeenCalled();
  });

  it('R1-B2：source.rawPath 核准前綴大小寫不同時通過但產出 WARN（ART-ASSET-REGISTRY.md §7 L264）', () => {
    const base = defaultFsOps();
    const patchedFs = {
      ...base,
      readFileSync: ((p: any, enc?: any) => {
        const res = base.readFileSync(p, enc) as Buffer | string;
        if (String(p).endsWith('poses.registry.json') && typeof res === 'string') {
          return res.replace('D:\\\\Dropbox\\\\ai-bridge\\\\shinuan\\\\', 'd:\\\\dropbox\\\\AI-BRIDGE\\\\SHINUAN\\\\');
        }
        return res;
      }) as any,
    };
    const r = verifyAllAssets({
      repoRoot: REPO_ROOT,
      rawRoot: null,
      strictRaw: false,
      manifestPath: 'assets/cats/poses/manifest.json',
      fsOps: patchedFs,
    });
    expect(r.ok).toBe(true);
    expect(r.warnings.some((w) => w.includes('核准前綴大小寫與設定不符') && w.includes('WARN'))).toBe(true);
  }, HEAVY_TIMEOUT);

  it('R1-NB1：--manifest 實際用於鎖定驗證清冊；越界路徑直接拒絕且零讀檔', () => {
    const logs: string[] = [];
    const errs: string[] = [];
    const code = cliMain(['verify', '--manifest', 'assets/cats/poses/manifest.json'], {
      repoRoot: REPO_ROOT,
      log: (m) => logs.push(m),
      error: (m) => errs.push(m),
      env: {},
    });
    expect(code).toBe(0);
    expect(errs).toEqual([]);
    expect(logs.some((l) => l.includes('[poses] 98/98 張'))).toBe(true);
    expect(logs.some((l) => l.includes('[exotic_flat_face]'))).toBe(false);

    const base = defaultFsOps();
    const readSpy = vi.fn(base.readFileSync);
    const badErrs: string[] = [];
    const badCode = cliMain(['verify', '--manifest', '../outside.json'], {
      repoRoot: REPO_ROOT,
      log: () => {},
      error: (m) => badErrs.push(m),
      env: {},
      fsOps: { ...base, readFileSync: readSpy as any },
    });
    expect(badCode).toBe(1);
    expect(readSpy).not.toHaveBeenCalled();
  }, HEAVY_TIMEOUT);

  it('N-04：--out-dir 為 ../x、根目錄外絕對路徑、指向根目錄外 junction → FAIL，零寫檔', () => {
    const root = makeTemp('shinuan-n04-root-');
    const outside = makeTemp('shinuan-n04-out-');
    const juncPath = join(root, 'escape-junc');
    if (process.platform === 'win32') {
      execFileSync('cmd.exe', ['/c', 'mklink', '/J', juncPath, outside], { stdio: 'pipe' });
    }

    const base = defaultFsOps();
    const writeSpy = vi.fn(base.writeFileSync);
    const fsOps = { ...base, writeFileSync: writeSpy as any };

    const cases = ['../escape', outside, ...(process.platform === 'win32' ? [juncPath] : [])];
    for (const badOut of cases) {
      const errs: string[] = [];
      const code = cliMain(['verify', '--out-dir', badOut], {
        repoRoot: root,
        allowedWriteRoots: [root],
        error: (m) => errs.push(m),
        log: () => {},
        fsOps,
      });
      expect(code, badOut).toBe(1);
      expect(errs.length, badOut).toBeGreaterThan(0);
    }
    expect(writeSpy).not.toHaveBeenCalled();
  });

  it('N-05：根目錄內 junction（mklink /J）指向根目錄外 → FAIL，零讀寫', () => {
    if (process.platform !== 'win32') return;
    const root = makeTemp('shinuan-n05-root-');
    const outside = makeTemp('shinuan-n05-out-');
    writeFileSync(join(outside, 'secret.png'), 'secret');
    const juncPath = join(root, 'linked');
    execFileSync('cmd.exe', ['/c', 'mklink', '/J', juncPath, outside], { stdio: 'pipe' });

    const base = defaultFsOps();
    const readSpy = vi.fn(base.readFileSync);
    const writeSpy = vi.fn(base.writeFileSync);
    const fsOps = { ...base, readFileSync: readSpy as any, writeFileSync: writeSpy as any };

    const readCheck = validateContainedPath(join(juncPath, 'secret.png'), [root], {
      label: 'N-05 read',
      allowUserProfile: true,
      mustExist: true,
      fsOps,
    });
    expect(readCheck.ok).toBe(false);

    expect(() =>
      safeWriteFileSync(join(juncPath, 'out.json'), '{}', [root], {
        label: 'N-05 write',
        allowUserProfile: true,
        fsOps,
      }),
    ).toThrow(/symlink|junction/);

    expect(readSpy).not.toHaveBeenCalled();
    expect(writeSpy).not.toHaveBeenCalled();
  });

  it('N-06（邏輯層）：檔案／目錄 symlink 指向根目錄外 → FAIL，零讀寫（以 lstat spy 驗證）', () => {
    const root = makeTemp('shinuan-n06-root-');
    const sub = join(root, 'sub');
    mkdirSync(sub);
    const target = join(sub, 'a.png');
    writeFileSync(target, 'x');

    const base = defaultFsOps();
    const readSpy = vi.fn(base.readFileSync);
    const writeSpy = vi.fn(base.writeFileSync);
    const fakeFs = {
      ...base,
      readFileSync: readSpy as any,
      writeFileSync: writeSpy as any,
      lstatSync: ((p: any) => {
        const st = base.lstatSync(p);
        if (resolve(String(p)) === resolve(target)) {
          return { ...st, isSymbolicLink: () => true, isDirectory: () => false };
        }
        return st;
      }) as any,
    };

    const res = validateContainedPath(target, [root], {
      label: 'N-06 mock symlink',
      allowUserProfile: true,
      mustExist: true,
      fsOps: fakeFs,
    });
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.code).toBe('PATH_SYMLINK_OR_JUNCTION');
    expect(readSpy).not.toHaveBeenCalled();
    expect(writeSpy).not.toHaveBeenCalled();
  });

  it.skipIf(!SYMLINK_PROBE.supported)(
    `N-06（OS 真實 symlink；若無權限則 SKIPPED 移交 Gate C：${SYMLINK_PROBE.reason || '有權限'}）`,
    () => {
      const root = makeTemp('shinuan-n06-os-root-');
      const outside = makeTemp('shinuan-n06-os-out-');
      const outsideFile = join(outside, 'secret.png');
      writeFileSync(outsideFile, 'secret');
      const fileLink = join(root, 'file-link.png');
      const dirLink = join(root, 'dir-link');
      symlinkSync(outsideFile, fileLink, 'file');
      symlinkSync(outside, dirLink, 'dir');

      const r1 = validateContainedPath(fileLink, [root], { allowUserProfile: true, mustExist: true });
      const r2 = validateContainedPath(join(dirLink, 'secret.png'), [root], { allowUserProfile: true, mustExist: true });
      expect(r1.ok).toBe(false);
      expect(r2.ok).toBe(false);
    },
  );

  it('N-07：NTFS 資料流、保留裝置名、8.3 短檔名、結尾句點或空白、NUL 字元 → 全部 FAIL', () => {
    const badRelative = [
      'assets/a.png:stream',
      'assets/CON.png',
      'assets/NUL',
      'assets/COM1/a.png',
      'assets/LPT9.txt',
      'assets/PROGRA~1/a.png',
      'assets/file~1.png',
      'assets/dir./a.png',
      'assets/dir /a.png',
      'assets/a.png.',
      'assets/a.png ',
      'assets/a\0b.png',
      'C:relative.png',
    ];
    for (const p of badRelative) {
      const r = validateRelativeRepoPath(p, { field: 'file', assetId: 'test:1' });
      expect(r.ok, JSON.stringify(p)).toBe(false);
    }
  });

  // 每次驗證都要解碼全部正式 PNG，兩種模式各自計時。
  it('N-08：原圖根目錄未設定 → rawSha256 為 UNAVAILABLE 且有筆數；非嚴格模式通過', () => {
    const rNonStrict = verifyAllAssets({ repoRoot: REPO_ROOT, rawRoot: null, strictRaw: false });
    expect(rNonStrict.ok).toBe(true);
    expect(rNonStrict.rawVerification.status).toBe('UNAVAILABLE');
    expect(rNonStrict.rawVerification.unavailableCount).toBe(386);
  }, HEAVY_TIMEOUT);

  it('N-08：原圖根目錄未設定時，嚴格模式不通過', () => {
    const rStrict = verifyAllAssets({ repoRoot: REPO_ROOT, rawRoot: null, strictRaw: true });
    expect(rStrict.ok).toBe(false);
    expect(rStrict.rawVerification.status).toBe('UNAVAILABLE');
    expect(rStrict.rawVerification.unavailableCount).toBe(386);
    expect(rStrict.errors.some((e) => e.includes('--strict-raw') && e.includes('386'))).toBe(true);

    // 單筆解析測試
    const single = resolveRawPathForRead(`${APPROVED_PREFIX}art-assets\\a.png`, {
      approvedPrefix: APPROVED_PREFIX,
      localRawRoot: null,
      assetId: 'test:1',
    });
    expect(single.status).toBe('UNAVAILABLE');
  }, HEAVY_TIMEOUT);

  it('N-09：輸出檔已存在且未加 --force → 拒絕覆寫；加 --force 允許覆寫並記錄於報告', () => {
    const outRoot = makeTemp('shinuan-n09-');
    const jsonPath = join(outRoot, 'report.json');
    const mdPath = join(outRoot, 'report.md');
    writeFileSync(jsonPath, 'ORIGINAL_CONTENT', 'utf8');

    const dummyResult: any = {
      ok: true,
      strictRaw: false,
      formalPngTotal: 1,
      formalPngVerified: 1,
      registryAssetsTotal: 1,
      excludedPatterns: [],
      collections: [],
      rawVerification: {
        status: 'UNAVAILABLE',
        rawRootConfigured: false,
        checked: 0,
        matched: 0,
        mismatched: 0,
        unavailableCount: 1,
        notApplicableCount: 0,
        unavailableItems: [],
      },
      crossManifest: {
        uniqueIdChecked: 1,
        duplicateIds: [],
        duplicateVersionKeys: [],
        brokenReferences: [],
        cycles: [],
        duplicateShaGroups: [],
        reverseImpactCount: 0,
      },
      reverseImpact: {},
      forceOverwrites: [],
      warnings: [],
      errors: [],
    };

    // 未加 --force 拒絕覆寫
    expect(() =>
      safeWriteFileSync(jsonPath, '{}', [outRoot], {
        label: '--report-json',
        allowUserProfile: true,
        force: false,
      }),
    ).toThrow(/--force/);
    expect(readFileSync(jsonPath, 'utf8')).toBe('ORIGINAL_CONTENT');

    // 加 --force 覆寫並記錄於報告
    const w = writeVerifyReports(dummyResult, {
      reportJsonPath: jsonPath,
      reportMdPath: mdPath,
      allowedWriteRoots: [outRoot],
      force: true,
      fsOps: defaultFsOps(),
    });
    expect(w.forceOverwrites).toContain('--report-json');
    expect(readFileSync(jsonPath, 'utf8')).toContain('--report-json');
    expect(readFileSync(mdPath, 'utf8')).toContain('--force');
  });

  it('N-10：清冊路徑含使用者目錄 → FAIL，且錯誤訊息與報告不回顯可疑路徑全文', () => {
    const winUser = 'C:\\Users\\AliceSecret\\Desktop\\cat.png';
    const posixUser = '/home/bob_secret/cat.png';
    for (const p of [winUser, posixUser]) {
      const r1 = validateRelativeRepoPath(p, { field: 'file', assetId: 'poses:test_cat' });
      expect(r1.ok).toBe(false);
      if (!r1.ok) {
        expect(r1.message).toContain('poses:test_cat');
        expect(r1.message).toContain('file');
        expect(r1.message).not.toContain('AliceSecret');
        expect(r1.message).not.toContain('bob_secret');
        expect(r1.message).not.toContain('C:\\Users');
        expect(r1.message).not.toContain('/home/');
      }
      const r2 = validateApprovedRawPath(p, { approvedPrefix: APPROVED_PREFIX, field: 'source.rawPath', assetId: 'poses:test_cat' });
      expect(r2.ok).toBe(false);
      if (!r2.ok) {
        expect(r2.message).not.toContain('AliceSecret');
        expect(r2.message).not.toContain('bob_secret');
      }
      expect(redactRawPath(p, APPROVED_PREFIX)).toBe('<REDACTED>');
    }
  });
});

// ---------------------------------------------------------------------------
// 跨清冊檢查：循環（D10）、反向影響、SHA 重複、Runtime Manifest Schema、設定讀取
// ---------------------------------------------------------------------------

describe('跨清冊完整性、循環檢查（D10）、反向影響與雙格式報告', () => {
  it('循環依賴偵測：自環與多節點環皆回傳 FAIL 環路；DAG 回傳空陣列', () => {
    expect(
      detectDependencyCycles({
        'a:1': ['b:1'],
        'b:1': ['c:1'],
        'c:1': [],
      }),
    ).toEqual([]);

    const selfLoop = detectDependencyCycles({ 'a:1': ['a:1'] });
    expect(selfLoop).toEqual([['a:1', 'a:1']]);

    const multi = detectDependencyCycles({
      'a:1': ['b:1'],
      'b:1': ['c:1'],
      'c:1': ['a:1'],
    });
    expect(multi.length).toBeGreaterThanOrEqual(1);
    expect(multi[0]).toEqual(['a:1', 'b:1', 'c:1', 'a:1']);
  });

  it('反向影響查詢：正確回傳直接依賴者與遞移依賴者', () => {
    const rev = buildReverseImpactIndex({
      'limb_masks:m1': ['exotic_flat_face:base'],
      'pattern_masks:p1': ['exotic_flat_face:base'],
      'composite:c1': ['limb_masks:m1'],
    });
    const q = queryReverseImpact(rev, 'exotic_flat_face:base');
    expect(q.directDependents).toEqual(['limb_masks:m1', 'pattern_masks:p1']);
    expect(q.transitiveDependents).toEqual(['composite:c1', 'limb_masks:m1', 'pattern_masks:p1']);
  });

  it('SHA-256 重複偵測：正確標示含正式 PNG 與非正式 PNG 的重複組', () => {
    const dups = detectDuplicateShas([
      { assetId: 'poses:a', sha256: '1'.repeat(64), isFormalPng: true },
      { assetId: 'poses:b', sha256: '1'.repeat(64), isFormalPng: true },
      { assetId: 'rive:a', sha256: '2'.repeat(64), isFormalPng: false },
      { assetId: 'rive:b', sha256: '2'.repeat(64), isFormalPng: false },
      { assetId: 'scene:c', sha256: '3'.repeat(64), isFormalPng: true },
    ]);
    expect(dups).toHaveLength(2);
    expect(dups[0]).toEqual({ sha256: '1'.repeat(64), assetIds: ['poses:a', 'poses:b'], hasFormalPng: true });
    expect(dups[1]).toEqual({ sha256: '2'.repeat(64), assetIds: ['rive:a', 'rive:b'], hasFormalPng: false });
  });

  it('Runtime Manifest Schema 驗證（poses／limb_masks／scene 缺欄即報錯）', () => {
    expect(validateRuntimeManifestSchema('poses', { schemaVersion: 2, files: [{ file: 'a.png' }] }).length).toBeGreaterThan(0);
    expect(validateRuntimeManifestSchema('limb_masks', { schemaVersion: 2, files: [{ file: 'a.png', partId: 'arm_L', variantId: 'standard', layer: 'mask_calico_patch_a', sha256: 'a'.repeat(64), width: 1024, height: 1024 }] }).some((e) => e.includes('referenceFurBase'))).toBe(true);
    expect(validateRuntimeManifestSchema('scene', { schemaVersion: 1, assets: [{ path: 'a.png' }] }).length).toBeGreaterThan(0);
  });

  it('設定檔讀取原圖目錄：未設環境變數時明確報錯，設定 SHINUAN_ART_RAW_ROOT 後自動組合子路徑（無寫死路徑）', () => {
    expect(() => resolveConfiguredRawDir(REPO_ROOT, {})).toThrow(/未設定原圖目錄/);
    const dir = makeTemp('shinuan-rawroot-');
    const resolved = resolveConfiguredRawDir(REPO_ROOT, { SHINUAN_ART_RAW_ROOT: dir });
    expect(resolved.allowedRawRoot).toBe(resolve(dir));
    expect(resolved.rawDir).toBe(join(resolve(dir), 'art-assets', 'phase-b-exotic-flat-face', 'raw'));
  });

  it('原圖遭替換時（rawSha256 失配）verifyAllAssets 必判 FAIL（#258 WP-D m13）', () => {
    const fakeRawRoot = makeTemp('shinuan-tampered-raw-');
    // 建立其中一張真實登錄冊所指的原圖相對路徑並寫入錯誤位元組
    const targetRaw = join(fakeRawRoot, 'art-assets', 'phase-b-exotic-flat-face', 'raw', 'ANCHOR_01_master_grayscale_cat.jpg');
    mkdirSync(join(fakeRawRoot, 'art-assets', 'phase-b-exotic-flat-face', 'raw'), { recursive: true });
    writeFileSync(targetRaw, Buffer.from('TAMPERED_RAW_BYTES'));

    const res = verifyAllAssets({ repoRoot: REPO_ROOT, rawRoot: fakeRawRoot, strictRaw: false });
    expect(res.ok).toBe(false);
    expect(res.rawVerification.status).toBe('FAIL');
    expect(res.rawVerification.mismatched).toBeGreaterThanOrEqual(1);
    expect(res.errors.some((e) => e.includes('ANCHOR_01_master_grayscale_cat') && e.includes('rawSha256 不符'))).toBe(true);
  }, HEAVY_TIMEOUT);
});

// ---------------------------------------------------------------------------
// Gate A 既有缺口補齊測試
// ---------------------------------------------------------------------------

describe('Gate A 既有缺口補齊', () => {
  it('損壞 PNG（合法簽章但截斷／毀損資料）→ decodeImage 拋出友善中文錯誤訊息', () => {
    const corruptPng = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52, 0xff, 0xff]);
    expect(() => decodeImage(corruptPng)).toThrow(/損壞或無效的 PNG 檔案/);
  });

  it('intake 輸出目錄含同名子目錄時不發生 EISDIR 崩潰，友善回報錯誤並回傳退出碼 1', () => {
    const srcRoot = makeTemp('shinuan-intake-eisdir-src-');
    const outDir = makeTemp('shinuan-intake-eisdir-out-');
    const exoticDir = makeTemp('shinuan-intake-eisdir-exotic-');

    // 建立全部 73 張來源 PNG（合法 1024x1024 RGBA，成對件中線淨空）
    const singlePng = makePng(1024, 1024);
    const pairImg = createImage(1024, 1024);
    for (let y = 200; y < 300; y++) {
      for (let x = 100; x < 200; x++) {
        const i = (y * 1024 + x) * 4;
        pairImg.data.set([200, 200, 200, 255], i);
      }
      for (let x = 800; x < 900; x++) {
        const i = (y * 1024 + x) * 4;
        pairImg.data.set([200, 200, 200, 255], i);
      }
    }
    const pairPng = encodePng(pairImg);

    for (const entry of SOURCE_CATALOG) {
      const full = join(srcRoot, ...entry.path.split('/'));
      mkdirSync(join(full, '..'), { recursive: true });
      // mask_calico_patch_a 與 b 互斥
      if (entry.name.endsWith('__mask_calico_patch_b')) {
        const imgB = createImage(1024, 1024);
        for (let y = 260; y < 300; y++) {
          for (let x = 260; x < 300; x++) {
            imgB.data.set([255, 255, 255, 255], (y * 1024 + x) * 4);
          }
        }
        writeFileSync(full, encodePng(imgB));
      } else if (entry.name.endsWith('__mask_calico_patch_a')) {
        const imgA = createImage(1024, 1024);
        for (let y = 310; y < 350; y++) {
          for (let x = 310; x < 350; x++) {
            imgA.data.set([255, 255, 255, 255], (y * 1024 + x) * 4);
          }
        }
        writeFileSync(full, encodePng(imgA));
      } else {
        writeFileSync(full, entry.split === 'pair' ? pairPng : singlePng);
      }
    }

    // 在 outDir 建一個與預期輸出 PNG 同名的子目錄
    const collidingDir = join(outDir, 'ear_L__folded_tip__fur_base.png');
    mkdirSync(collidingDir);

    const errs: string[] = [];
    const code = intakeMain(['build', '--source', srcRoot, '--out', outDir], {
      exoticDir,
      error: (m) => errs.push(m),
      log: () => {},
    });
    expect(code).toBe(1);
    expect(errs.some((e) => e.includes('同名子目錄'))).toBe(true);
  }, HEAVY_TIMEOUT);

  it('intake 寫入中途失敗清理分支：自動刪除已寫出檔案並回傳退出碼 1', () => {
    const srcRoot = makeTemp('shinuan-intake-clean-src-');
    const outDir = join(makeTemp('shinuan-intake-clean-out-'), 'nested');
    const exoticDir = makeTemp('shinuan-intake-clean-exotic-');

    const singlePng = makePng(1024, 1024);
    const pairImg = createImage(1024, 1024);
    for (let y = 200; y < 300; y++) {
      for (let x = 100; x < 200; x++) pairImg.data.set([200, 200, 200, 255], (y * 1024 + x) * 4);
      for (let x = 800; x < 900; x++) pairImg.data.set([200, 200, 200, 255], (y * 1024 + x) * 4);
    }
    const pairPng = encodePng(pairImg);

    for (const entry of SOURCE_CATALOG) {
      const full = join(srcRoot, ...entry.path.split('/'));
      mkdirSync(join(full, '..'), { recursive: true });
      if (entry.name.endsWith('__mask_calico_patch_b')) {
        const imgB = createImage(1024, 1024);
        for (let y = 260; y < 300; y++) for (let x = 260; x < 300; x++) imgB.data.set([255, 255, 255, 255], (y * 1024 + x) * 4);
        writeFileSync(full, encodePng(imgB));
      } else if (entry.name.endsWith('__mask_calico_patch_a')) {
        const imgA = createImage(1024, 1024);
        for (let y = 310; y < 350; y++) for (let x = 310; x < 350; x++) imgA.data.set([255, 255, 255, 255], (y * 1024 + x) * 4);
        writeFileSync(full, encodePng(imgA));
      } else {
        writeFileSync(full, entry.split === 'pair' ? pairPng : singlePng);
      }
    }

    let calls = 0;
    const writtenPaths: string[] = [];
    const errs: string[] = [];
    const code = intakeMain(['build', '--source', srcRoot, '--out', outDir], {
      exoticDir,
      error: (m) => errs.push(m),
      log: () => {},
      writeFileSync: ((p: any, d: any) => {
        calls++;
        if (calls === 3) throw new Error('simulated ENOSPC');
        writtenPaths.push(String(p));
        fs.writeFileSync(p, d);
      }) as any,
    });

    expect(code).toBe(1);
    expect(errs.some((e) => e.includes('已刪除本次已寫出的檔案') && e.includes('simulated ENOSPC'))).toBe(true);
    expect(writtenPaths).toHaveLength(2);
    for (const p of writtenPaths) {
      expect(existsSync(p)).toBe(false);
    }
  }, HEAVY_TIMEOUT);
});

// ---------------------------------------------------------------------------
// 真實 Repo 全正式資產驗證（含全部 789 張正式 PNG＝原 204＋pattern_masks 68＋#262 新姿勢 28＋側面走路 stage1 31＋stage2 花色遮罩 31＋#335 房間零件 7＋#331 側面走路變體 32＋#347 房間生活道具 7＋#371 無耳標準圓頭 2＋#292 側面零件 side_rig 325＋#370 小貓門與小房子 3＋#395 倒掉圖示 2＋#404 領養完成圖 1＋#411 貓砂盆 4＋#419 貓砂鏟 1＋#421 碗變色 8＋#431 理毛姿勢 21＋#437 商店與背包 14，排除 20 張啟動圖示）
// ---------------------------------------------------------------------------

describe('Repo 全正式 PNG 與雙格式報告整合驗證', () => {
  it('全部正式 PNG（789/789，涵蓋原 204/204）通過驗證，啟動圖示 20 張排除，並產出 JSON＋Markdown 報告', () => {
    const res = verifyAllAssets({ repoRoot: REPO_ROOT, rawRoot: null, strictRaw: false });
    expect(res.errors).toEqual([]);
    expect(res.ok).toBe(true);
    expect(res.formalPngTotal).toBe(789);
    expect(res.formalPngVerified).toBe(789);
    expect(res.collections.map((c) => [c.collection, c.verifiedCount])).toEqual([
      ['exotic_flat_face', 50],
      ['shared_variants', 85],
      ['poses', 98],
      ['limb_masks', 16],
      ['pattern_masks', 68],
      ['side_walk', 68],
      ['side_rig', 325],
      ['scene', 79],
    ]);
    expect(res.excludedPatterns).toContain('apps/*/android/app/src/main/res/mipmap-*/*.png');
    expect(res.crossManifest.cycles).toEqual([]);
    expect(res.crossManifest.brokenReferences).toEqual([]);
    expect(res.crossManifest.duplicateIds).toEqual([]);
    expect(res.crossManifest.reverseImpactCount).toBeGreaterThan(0);

    const jsonText = formatVerifyReportJson(res);
    const mdText = formatVerifyReportMarkdown(res);
    expect(JSON.parse(jsonText).ok).toBe(true);
    expect(mdText).toContain('# 拾暖伴伴 `art:verify` 資產驗證報告');
    expect(mdText).toContain('789/789');
    expect(mdText).toContain('UNAVAILABLE');
  }, HEAVY_TIMEOUT);
});
