/**
 * SHINUAN-SPIKE-RIVE-DATABINDING-01（#139）｜scripts/rive-databind-probe.mjs 純單元測試。
 *
 * 不呼叫真實 Rive CLI（沿用 #163 規範）：僅測純函式、暫存目錄中的 .riv 檔檢核、專案靜態結構檢查與參數解析。
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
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
import {
  MIN_BBOX_CENTER_DISTANCE_PX,
  MIN_ROI_CHANGED_RATIO,
  bboxCenterDistance,
  changedRatioInRoi,
  judgeViewReady,
  roiFromBBoxes,
  scanNativeRive,
} from '../../apps/android-rive-spike/scripts/databind-probe';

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
  it('B-1：第一個 rename 成功、第二個 rename 失敗 → 兩份舊正式檔還原為原始 bytes，無 .tmp／.bak 殘留', () => {
    const sub = join(dir, 'b1a');
    mkdirSync(sub);
    const built = join(sub, 'built.riv');
    const off = join(sub, 'off.riv');
    const and = join(sub, 'and.riv');
    writeFileSync(built, riv('new'));
    writeFileSync(off, riv('old-official'));
    writeFileSync(and, riv('old-android'));
    let calls = 0;
    const failSecond = ((from: string, to: string) => {
      calls++;
      if (calls === 2) throw new Error('模擬第二個 rename 失敗（檔案鎖定）');
      renameSync(from, to);
    }) as typeof renameSync;
    const r = installRivPair(built, off, and, { renameSync: failSecond });
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('模擬第二個 rename 失敗');
    expect(r.reason).toContain('已還原');
    expect(calls).toBeGreaterThanOrEqual(2);
    expect(readFileSync(off).equals(riv('old-official'))).toBe(true);
    expect(readFileSync(and).equals(riv('old-android'))).toBe(true);
    expect(readdirSync(sub).sort()).toEqual(['and.riv', 'built.riv', 'off.riv']);
  });
  it('B-1：最終 pair 驗證失敗 → 兩份舊正式檔還原為原始 bytes，無 .tmp／.bak 殘留', () => {
    const sub = join(dir, 'b1b');
    mkdirSync(sub);
    const built = join(sub, 'built.riv');
    const off = join(sub, 'off.riv');
    const and = join(sub, 'and.riv');
    writeFileSync(built, riv('new'));
    writeFileSync(off, riv('old-official'));
    writeFileSync(and, riv('old-android'));
    let calls = 0;
    const failFinal = ((a: string, b: string) => {
      calls++;
      return calls === 1 ? checkRivPair(a, b) : { ok: false, reason: '模擬最終 pair 驗證失敗', official: inspectRivFile(a), android: inspectRivFile(b) };
    }) as typeof checkRivPair;
    const r = installRivPair(built, off, and, { checkRivPair: failFinal });
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('模擬最終 pair 驗證失敗');
    expect(readFileSync(off).equals(riv('old-official'))).toBe(true);
    expect(readFileSync(and).equals(riv('old-android'))).toBe(true);
    expect(readdirSync(sub).sort()).toEqual(['and.riv', 'built.riv', 'off.riv']);
  });
  it('B-1：第二個目標原本不存在且 rename 失敗 → 還原後該目標仍不存在、第一個目標為原始 bytes', () => {
    const sub = join(dir, 'b1c');
    mkdirSync(sub);
    const built = join(sub, 'built.riv');
    const off = join(sub, 'off.riv');
    const and = join(sub, 'and.riv');
    writeFileSync(built, riv('new'));
    writeFileSync(off, riv('old-official'));
    let calls = 0;
    const failSecond = ((from: string, to: string) => {
      calls++;
      if (calls === 2) throw new Error('boom');
      renameSync(from, to);
    }) as typeof renameSync;
    expect(installRivPair(built, off, and, { renameSync: failSecond }).ok).toBe(false);
    expect(readFileSync(off).equals(riv('old-official'))).toBe(true);
    expect(existsSync(and)).toBe(false);
    expect(readdirSync(sub).sort()).toEqual(['built.riv', 'off.riv']);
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

describe('judgeViewReady（B-2，fail-closed；不呼叫 adb）', () => {
  it('ok === true → 通過', () => {
    expect(judgeViewReady({ event: 'VIEW_READY', data: { ok: true } }).ok).toBe(true);
  });
  it('ok === false → 失敗並帶出完整 payload', () => {
    const r = judgeViewReady({ event: 'VIEW_READY', data: { ok: false, extra: 7 } });
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('"ok":false');
    expect(r.reason).toContain('"extra":7');
  });
  it('缺 ok 欄位（或非布林 true，如字串 "true"）→ 失敗', () => {
    expect(judgeViewReady({ event: 'VIEW_READY', data: {} }).ok).toBe(false);
    expect(judgeViewReady({ event: 'VIEW_READY', data: { ok: 'true' } }).ok).toBe(false);
  });
  it('無事件或非 VIEW_READY（VIEW_READY_ERROR）→ 失敗', () => {
    expect(judgeViewReady(null).ok).toBe(false);
    const r = judgeViewReady({ event: 'VIEW_READY_ERROR', data: { ok: true } });
    expect(r.ok).toBe(false);
    expect(r.reason).toContain('VIEW_READY_ERROR');
  });
});

describe('scanNativeRive（NB-2）', () => {
  const l = (lv: string, tag: string, msg: string) => `12-07 17:00:00.123  1234  5678 ${lv} ${tag.padEnd(8)}: ${msg}`;
  it('tag Rive 的 E／F 計為錯誤，W 只計警告，其他 tag 與等級忽略', () => {
    const r = scanNativeRive([
      l('E', 'Rive', 'bad thing'),
      l('F', 'Rive', 'fatal thing'),
      l('W', 'Rive', 'rive: no interlock mode supports this frame'),
      l('I', 'Rive', 'info'),
      l('E', 'OtherTag', 'not rive'),
      'garbage line',
    ]);
    expect(r.errors).toHaveLength(2);
    expect(r.warnings).toHaveLength(1);
  });
});

describe('NB-1 ROI 與色塊判定純函式', () => {
  const mk = (w: number, h: number, fill: (x: number, y: number) => [number, number, number]) => {
    const data = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data.set([...fill(x, y), 255], (y * w + x) * 4);
    return { width: w, height: h, data };
  };
  it('roiFromBBoxes：聯集外擴並裁切於影像範圍；全 null → null', () => {
    expect(roiFromBBoxes([[10, 10, 20, 20], [30, 5, 40, 25], null], 5, 100, 100)).toEqual([5, 0, 45, 30]);
    expect(roiFromBBoxes([[2, 2, 99, 99]], 5, 100, 100)).toEqual([0, 0, 99, 99]);
    expect(roiFromBBoxes([null], 5, 100, 100)).toBeNull();
  });
  it('changedRatioInRoi：僅計 ROI 內；ROI 外的差異不影響', () => {
    const a = mk(10, 10, () => [0, 0, 0]);
    const b = mk(10, 10, (x, y) => (x >= 5 && y >= 5 ? [200, 0, 0] : [0, 0, 0]));
    expect(changedRatioInRoi(a, b, [0, 0, 4, 4])).toBe(0);
    expect(changedRatioInRoi(a, b, [5, 5, 9, 9])).toBe(1);
    expect(changedRatioInRoi(a, b, [0, 0, 9, 9])).toBe(0.25);
  });
  it('bboxCenterDistance 與門檻常數（門檻低於 android-r2 實測最低值 0.2626／131px）', () => {
    expect(bboxCenterDistance([0, 0, 10, 10], [30, 40, 40, 50])).toBe(50);
    expect(MIN_ROI_CHANGED_RATIO).toBeLessThan(0.2626);
    expect(MIN_BBOX_CENTER_DISTANCE_PX).toBeLessThan(131);
  });
});
