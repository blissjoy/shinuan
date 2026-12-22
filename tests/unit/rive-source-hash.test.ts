/**
 * D-262-14｜rml 原始碼雜湊（manifest.sourceSha256）純函式與 check-contract fail-closed 測試。
 */
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REPO_ROOT, compareSourceSha256, computeSourceSha256, sourceSha256Of } from '../../scripts/rive-build.mjs';

describe('D-262-14｜sourceSha256Of／compareSourceSha256', () => {
  it('CRLF 與 LF 內容得同一雜湊；內容不同則不同', () => {
    expect(sourceSha256Of('a\r\nb\r\n')).toBe(sourceSha256Of('a\nb\n'));
    expect(sourceSha256Of('a\nb\n')).not.toBe(sourceSha256Of('a\nc\n'));
    expect(sourceSha256Of(Buffer.from('a\r\nb', 'utf8'))).toBe(sourceSha256Of('a\nb'));
  });
  it('提交的 manifest.sourceSha256 與目前 rml 三檔一致', () => {
    const manifest = JSON.parse(readFileSync(resolve(REPO_ROOT, 'assets/rive/shinuan_cat_core.manifest.json'), 'utf8'));
    expect(compareSourceSha256(manifest, computeSourceSha256())).toEqual([]);
  });
  it('缺欄位或不一致時回報問題並指出檔名', () => {
    const actual = computeSourceSha256();
    expect(compareSourceSha256({}, actual)).toEqual(['manifest.sourceSha256 缺漏']);
    const bad = { sourceSha256: { ...actual, scene: '0'.repeat(64) } };
    const problems = compareSourceSha256(bad, actual);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('scene.rml');
    expect(compareSourceSha256({ sourceSha256: { scene: actual.scene, assets: actual.assets } }, actual)[0]).toContain('rive.yaml');
  });
});

describe('D-262-14｜check-contract', () => {
  it('目前 repo 狀態退出碼 0', () => {
    const r = spawnSync('corepack', ['pnpm', 'exec', 'tsx', 'apps/android-rive-spike/scripts/prepare-assets.ts', 'check-contract'], { cwd: REPO_ROOT, encoding: 'utf8', shell: true });
    expect(r.status).toBe(0);
  }, 120_000);
});
