/**
 * SHINUAN-SPIKE-RIVE-DATABINDING-01（#139）｜scripts/rive-databind-probe.mjs 純單元測試。
 *
 * 不呼叫真實 Rive CLI（沿用 #163 規範）：僅測純函式、暫存目錄中的 .riv 檔檢核、專案靜態結構檢查與參數解析。
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  PROBE_ANDROID_RIV,
  PROBE_OFFICIAL_RIV,
  PROBE_PROJECT_DIR,
  checkRivPair,
  inspectRivFile,
  installRivPair,
  judgeInspect,
  judgeSha256Match,
  parseArgs,
  sha256Hex,
} from '../../scripts/rive-databind-probe.mjs';

const HEX_A = 'a'.repeat(64);
const HEX_B = 'b'.repeat(64);

describe('judgeSha256Match（fail-closed）', () => {
  it('兩份 64 位十六進位且相同 → ok', () => {
    expect(judgeSha256Match(HEX_A, HEX_A).ok).toBe(true);
  });
  it('不一致 → 未通過並列出兩個值', () => {
    const r = judgeSha256Match(HEX_A, HEX_B);
    expect(r.ok).toBe(false);
    expect(r.reason).toContain(HEX_A);
    expect(r.reason).toContain(HEX_B);
  });
  it.each([[null, HEX_A], [HEX_A, undefined], ['', ''], ['xyz', 'xyz'], [HEX_A.toUpperCase(), HEX_A.toUpperCase()], ['a'.repeat(63), 'a'.repeat(63)]])('缺漏或格式無效（%s, %s）→ 未通過', (a, b) => {
    expect(judgeSha256Match(a as string | null | undefined, b as string | null | undefined).ok).toBe(false);
  });
});

describe('sha256Hex', () => {
  it('已知向量：空輸入與 "abc"', () => {
    expect(sha256Hex(Buffer.alloc(0))).toBe('e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855');
    expect(sha256Hex(Buffer.from('abc'))).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});

describe('judgeInspect（fail-closed）', () => {
  it('退出碼 0、problems 為空陣列 → ok', () => {
    expect(judgeInspect(0, { problems: [] })).toEqual({ ok: true, reason: 'problems: []' });
  });
  it('退出碼非 0 → 未通過（即使 problems 為空）', () => {
    expect(judgeInspect(1, { problems: [] }).ok).toBe(false);
    expect(judgeInspect(null, { problems: [] }).ok).toBe(false);
  });
  it('JSON 無法解析（null／非物件）→ 未通過', () => {
    expect(judgeInspect(0, null).ok).toBe(false);
    expect(judgeInspect(0, 'x').ok).toBe(false);
  });
  it('缺少 problems 或非陣列 → 未通過', () => {
    expect(judgeInspect(0, {}).ok).toBe(false);
    expect(judgeInspect(0, { problems: {} }).ok).toBe(false);
  });
  it('problems 非空（含僅 warning）→ 未通過並帶出內容', () => {
    const r = judgeInspect(0, { problems: [{ severity: 'warning', kind: 'x', line: 1, message: 'm' }] });
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('"kind":"x"');
  });
});

describe('inspectRivFile／checkRivPair（暫存目錄，不碰 Rive CLI）', () => {
  let dir = '';
  const riv = (tail: string) => Buffer.concat([Buffer.from('RIVE', 'latin1'), Buffer.from(tail)]);
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'rive-probe-unit-'));
    mkdirSync(join(dir, 'raw'));
    writeFileSync(join(dir, 'a.riv'), riv('payload-1'));
    writeFileSync(join(dir, 'raw', 'a.riv'), riv('payload-1'));
    writeFileSync(join(dir, 'raw', 'diff.riv'), riv('payload-2'));
    writeFileSync(join(dir, 'bad.riv'), Buffer.from('NOPE-payload'));
    writeFileSync(join(dir, 'empty.riv'), Buffer.alloc(0));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('inspectRivFile：有效檔回傳 ok、大小與 SHA-256', () => {
    const r = inspectRivFile(join(dir, 'a.riv'));
    expect(r).toMatchObject({ ok: true, exists: true, magic: 'RIVE' });
    expect(r.sha256).toBe(sha256Hex(riv('payload-1')));
  });
  it('inspectRivFile：不存在、檔頭錯誤、空檔 → 未通過', () => {
    expect(inspectRivFile(join(dir, 'missing.riv'))).toMatchObject({ ok: false, exists: false, sha256: null });
    expect(inspectRivFile(join(dir, 'bad.riv')).ok).toBe(false);
    expect(inspectRivFile(join(dir, 'empty.riv')).ok).toBe(false);
  });
  it('checkRivPair：內容相同 → ok；內容不同 → SHA-256 不一致；任一缺漏／無效 → 未通過', () => {
    expect(checkRivPair(join(dir, 'a.riv'), join(dir, 'raw', 'a.riv')).ok).toBe(true);
    const diff = checkRivPair(join(dir, 'a.riv'), join(dir, 'raw', 'diff.riv'));
    expect(diff.ok).toBe(false);
    expect(diff.reason).toContain('不一致');
    expect(checkRivPair(join(dir, 'missing.riv'), join(dir, 'raw', 'a.riv')).ok).toBe(false);
    expect(checkRivPair(join(dir, 'a.riv'), join(dir, 'raw', 'missing.riv')).ok).toBe(false);
    expect(checkRivPair(join(dir, 'bad.riv'), join(dir, 'raw', 'a.riv')).ok).toBe(false);
  });
});

describe('installRivPair（M-1：先寫暫存檔、檢核通過才 rename；不碰 Rive CLI）', () => {
  let dir = '';
  const riv = (tail: string) => Buffer.concat([Buffer.from('RIVE', 'latin1'), Buffer.from(tail)]);
  beforeAll(() => {
    dir = mkdtempSync(join(tmpdir(), 'rive-probe-install-'));
  });
  afterAll(() => rmSync(dir, { recursive: true, force: true }));

  it('建置產物有效 → 兩份正式檔被覆寫且 SHA-256 一致，無殘留暫存檔', () => {
    const built = join(dir, 'ok-built.riv');
    const off = join(dir, 'ok-off.riv');
    const and = join(dir, 'ok-raw', 'and.riv');
    writeFileSync(built, riv('new'));
    writeFileSync(off, riv('old'));
    const r = installRivPair(built, off, and);
    expect(r.ok).toBe(true);
    expect(readFileSync(off).equals(riv('new'))).toBe(true);
    expect(readFileSync(and).equals(riv('new'))).toBe(true);
    expect(existsSync(`${off}.tmp`)).toBe(false);
    expect(existsSync(`${and}.tmp`)).toBe(false);
  });
  it('建置產物不存在（publish 未寫出新檔）→ 失敗且既有正式檔維持原狀', () => {
    const off = join(dir, 'miss-off.riv');
    const and = join(dir, 'miss-and.riv');
    writeFileSync(off, riv('keep'));
    writeFileSync(and, riv('keep'));
    const r = installRivPair(join(dir, 'no-such-built.riv'), off, and);
    expect(r.ok).toBe(false);
    expect(readFileSync(off).equals(riv('keep'))).toBe(true);
    expect(readFileSync(and).equals(riv('keep'))).toBe(true);
  });
  it('建置產物檔頭無效 → 失敗且既有正式檔維持原狀', () => {
    const built = join(dir, 'bad-built.riv');
    const off = join(dir, 'bad-off.riv');
    const and = join(dir, 'bad-and.riv');
    writeFileSync(built, Buffer.from('NOPE'));
    writeFileSync(off, riv('keep'));
    writeFileSync(and, riv('keep'));
    expect(installRivPair(built, off, and).ok).toBe(false);
    expect(readFileSync(off).equals(riv('keep'))).toBe(true);
    expect(readFileSync(and).equals(riv('keep'))).toBe(true);
  });
  it('複製階段失敗（目標目錄位置被檔案佔用）→ 失敗、既有正式檔不變、無暫存殘留', () => {
    const built = join(dir, 'fail-built.riv');
    const off = join(dir, 'fail-off.riv');
    writeFileSync(built, riv('new'));
    writeFileSync(off, riv('keep'));
    writeFileSync(join(dir, 'blocker'), 'x');
    const r = installRivPair(built, off, join(dir, 'blocker', 'and.riv'));
    expect(r.ok).toBe(false);
    expect(readFileSync(off).equals(riv('keep'))).toBe(true);
    expect(existsSync(`${off}.tmp`)).toBe(false);
  });
});

describe('parseArgs', () => {
  it('取得子命令；忽略分隔 `--`；多餘參數拋錯', () => {
    expect(parseArgs(['verify']).command).toBe('verify');
    expect(parseArgs(['--', 'build']).command).toBe('build');
    expect(parseArgs([]).command).toBeUndefined();
    expect(() => parseArgs(['verify', '--x'])).toThrow('未知參數');
  });
});

describe('專案靜態結構（純讀檔）', () => {
  const scene = readFileSync(join(PROBE_PROJECT_DIR, 'scene.rml'), 'utf8');
  it('Artboard／State Machine／ViewModel 命名鎖定', () => {
    expect(scene).toMatch(/<Artboard [^>]*name="DatabindProbeRoot"/);
    expect(scene).toMatch(/<StateMachine name="ProbeSM"/);
    expect(scene).toMatch(/<ViewModel [^>]*name="ProbeVM"/);
    expect(scene).toMatch(/<ViewModelPropertyNumber name="coreAnimIndex"/);
  });
  it('以 TransitionViewModelCondition 驅動 6 個狀態（0..5），且不使用已棄用之 StateMachineNumber／Input 條件', () => {
    expect(scene.match(/<TransitionViewModelCondition /g)).toHaveLength(6);
    for (let i = 0; i < 6; i++) expect(scene).toContain(`<TransitionValueNumberComparator value="${i}"/>`);
    expect(scene).not.toContain('StateMachineNumber');
    expect(scene).not.toContain('TransitionNumberCondition');
  });
  it('rive.yaml：產物與日誌導向既有忽略目錄 test-results/_tmp/rive-databind-probe', () => {
    const yaml = readFileSync(join(PROBE_PROJECT_DIR, 'rive.yaml'), 'utf8');
    expect(yaml).toMatch(/^name: databind_probe$/m);
    expect(yaml).toMatch(/^ {2}dir: \.\.\/\.\.\/\.\.\/test-results\/_tmp\/rive-databind-probe$/m);
  });
  it('路徑常數指向白名單位置', () => {
    expect(PROBE_OFFICIAL_RIV.replaceAll('\\', '/')).toMatch(/\/assets\/rive\/databind_probe\.riv$/);
    expect(PROBE_ANDROID_RIV.replaceAll('\\', '/')).toMatch(/\/apps\/android-rive-spike\/android\/app\/src\/main\/res\/raw\/databind_probe\.riv$/);
  });
});
