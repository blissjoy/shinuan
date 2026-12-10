/**
 * 舞台分段計時儀表（#182）純函式／結構單元測試：假時鐘＋假計時器，不依賴 react-native。
 */
import { describe, expect, it } from 'vitest';
import {
  COMPACT_DEEPLINKS,
  COMPACT_RUNS,
  MAX_RUN_DEEPLINKS,
  STAGE_SEGMENTS,
  createEventLoopMonitor,
  createStageTimingRecorder,
  formatStageTimingLine,
} from '../src/perf/stage-timing';

function fakeClock(start = 0) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

/** 假計時器：手動 fire 一次回呼。 */
function fakeTimers() {
  let fn: (() => void) | null = null;
  let cleared = 0;
  return {
    setInterval: (f: () => void) => {
      fn = f;
      return 1;
    },
    clearInterval: () => {
      fn = null;
      cleared += 1;
    },
    fire: () => fn?.(),
    get cleared() {
      return cleared;
    },
    get armed() {
      return fn !== null;
    },
  };
}

describe('createEventLoopMonitor', () => {
  it('依延遲統計最大阻塞、總延遲與超門檻次數', () => {
    const c = fakeClock();
    const tm = fakeTimers();
    const m = createEventLoopMonitor({ now: c.now, setInterval: tm.setInterval, clearInterval: tm.clearInterval, intervalMs: 50, blockThresholdMs: 100 });
    m.start();
    c.advance(50); // 準時
    tm.fire();
    c.advance(350); // 延遲 300
    tm.fire();
    c.advance(120); // 延遲 70（未達門檻）
    tm.fire();
    const s = m.stop();
    expect(s.ticks).toBe(3);
    expect(s.maxLagMs).toBe(300);
    expect(s.totalLagMs).toBe(370);
    expect(s.blockedCount).toBe(1);
    expect(tm.cleared).toBe(1);
    expect(tm.armed).toBe(false);
  });

  it('stop 時補算尚未觸發之最後一段被佔住時間，且不計入 ticks', () => {
    const c = fakeClock();
    const tm = fakeTimers();
    const m = createEventLoopMonitor({ now: c.now, setInterval: tm.setInterval, clearInterval: tm.clearInterval });
    m.start();
    c.advance(1050); // 計時器一直沒機會觸發
    const s = m.stop();
    expect(s.ticks).toBe(0);
    expect(s.maxLagMs).toBe(1000);
    expect(s.blockedCount).toBe(1);
  });

  it('未 start 即 stop 回傳全零；重複 start 無副作用', () => {
    const c = fakeClock();
    const tm = fakeTimers();
    const m = createEventLoopMonitor({ now: c.now, setInterval: tm.setInterval, clearInterval: tm.clearInterval });
    expect(m.stop()).toMatchObject({ ticks: 0, maxLagMs: 0, totalLagMs: 0, blockedCount: 0 });
    m.start();
    m.start();
    m.stop();
    expect(tm.cleared).toBe(1);
  });
});

describe('createStageTimingRecorder', () => {
  function setup() {
    const c = fakeClock(1000);
    const tm = fakeTimers();
    const logs: Array<{ event: string; data: unknown }> = [];
    const rec = createStageTimingRecorder({
      now: c.now,
      createMonitor: () => createEventLoopMonitor({ now: c.now, setInterval: tm.setInterval, clearInterval: tm.clearInterval }),
      log: (event, data) => logs.push({ event, data }),
    });
    return { c, tm, logs, rec };
  }

  it('分段累加、總時間與未涵蓋空檔口徑一致，並輸出 STAGE_TIMING', () => {
    const { c, logs, rec } = setup();
    rec.recordPool({ fetchMs: 100, decodeMs: 60000, poolMs: 500 });
    rec.beginStage('kitten-1');
    rec.record('compose', 800);
    rec.record('encode', 1200);
    for (let i = 0; i < 17; i += 1) {
      rec.record('base64', 10);
      rec.record('slotWrite', 20);
    }
    rec.record('riveLoad', 3000);
    c.advance(70000);
    const run = rec.endStage('ready', 'kitten-1');
    expect(run).not.toBeNull();
    expect(run?.outcome).toBe('ready');
    expect(run?.stageReadyAfterAdoptMs).toBe(70000);
    expect(run?.segments.fetch).toEqual({ ms: 100, count: 1 });
    expect(run?.segments.pngDecode.ms).toBe(60000);
    expect(run?.segments.poolBuild.ms).toBe(500);
    expect(run?.segments.base64).toEqual({ ms: 170, count: 17 });
    expect(run?.segments.slotWrite).toEqual({ ms: 340, count: 17 });
    const sum = 100 + 60000 + 500 + 800 + 1200 + 170 + 340 + 3000;
    expect(run?.segmentSumMs).toBe(sum);
    expect(run?.unaccountedMs).toBe(70000 - sum);
    expect(Object.keys(run?.segments ?? {}).sort()).toEqual([...STAGE_SEGMENTS].sort());
    expect(logs).toHaveLength(1);
    expect(logs[0]?.event).toBe('STAGE_TIMING');
    expect(rec.isActive()).toBe(false);
    expect(rec.snapshot().last?.stageKey).toBe('kitten-1');
  });

  it('非載入期間 record 被忽略；資產池分段跨舞台保留（第二次載入沿用）', () => {
    const { c, rec } = setup();
    rec.record('compose', 999); // 無 active，忽略
    rec.recordPool({ fetchMs: 1, decodeMs: 2, poolMs: 3 });
    rec.beginStage('a');
    c.advance(10);
    rec.endStage('ready');
    rec.beginStage('b');
    rec.record('compose', 5);
    c.advance(20);
    const run = rec.endStage('ready');
    expect(run?.segments.compose.ms).toBe(5);
    expect(run?.segments.pngDecode.ms).toBe(2);
    expect(rec.snapshot().runs).toHaveLength(2);
  });

  it('recordPool 拒絕負值／NaN／Infinity，無效欄位不寫入、有效欄位照記', () => {
    const { c, rec } = setup();
    rec.recordPool({ fetchMs: -5, decodeMs: Number.NaN, poolMs: 40 });
    rec.beginStage('bad-pool');
    c.advance(100);
    const run = rec.endStage('ready');
    expect(run?.segments.fetch).toEqual({ ms: 0, count: 0 });
    expect(run?.segments.pngDecode).toEqual({ ms: 0, count: 0 });
    expect(run?.segments.poolBuild).toEqual({ ms: 40, count: 1 });
    expect(run?.segmentSumMs).toBe(40);
    expect(run?.unaccountedMs).toBe(60);

    rec.recordPool({ fetchMs: Number.POSITIVE_INFINITY, decodeMs: 7, poolMs: Number.NEGATIVE_INFINITY });
    rec.beginStage('bad-pool-2');
    c.advance(50);
    const run2 = rec.endStage('ready');
    expect(run2?.segments.fetch.count).toBe(0);
    expect(run2?.segments.pngDecode).toEqual({ ms: 7, count: 1 });
    expect(run2?.segments.poolBuild.count).toBe(0);
    expect(run2?.segmentSumMs).toBe(7);
  });

  it('recordPool 拒絕非 number 欄位（字串、null），無效欄位不寫入、有效欄位照記', () => {
    const { c, rec } = setup();
    rec.recordPool({
      fetchMs: '12' as unknown as number,
      decodeMs: null as unknown as number,
      poolMs: 30,
    });
    rec.beginStage('non-number-pool');
    c.advance(80);
    const run = rec.endStage('ready');
    expect(run?.segments.fetch).toEqual({ ms: 0, count: 0 });
    expect(run?.segments.pngDecode).toEqual({ ms: 0, count: 0 });
    expect(run?.segments.poolBuild).toEqual({ ms: 30, count: 1 });
    expect(run?.segmentSumMs).toBe(30);
  });

  it('time() 同步／非同步皆計時，例外照拋仍記錄耗時', async () => {
    const { c, rec } = setup();
    rec.beginStage('t');
    expect(rec.time('base64', () => { c.advance(7); return 'x'; })).toBe('x');
    const v = await rec.time('slotWrite', async () => { c.advance(11); return 42; });
    expect(v).toBe(42);
    expect(() => rec.time('encode', () => { c.advance(3); throw new Error('boom'); })).toThrow('boom');
    await expect(rec.time('riveLoad', async () => { c.advance(5); throw new Error('async-boom'); })).rejects.toThrow('async-boom');
    const run = rec.endStage('error');
    expect(run?.segments.base64.ms).toBe(7);
    expect(run?.segments.slotWrite.ms).toBe(11);
    expect(run?.segments.encode.ms).toBe(3);
    expect(run?.segments.riveLoad.ms).toBe(5);
    expect(run?.outcome).toBe('error');
  });

  it('record 只接受有限且非負 duration；負數／NaN／Infinity 忽略且不計 count', () => {
    const { rec } = setup();
    rec.beginStage('d');
    rec.record('compose', -1);
    rec.record('compose', Number.NaN);
    rec.record('compose', Number.POSITIVE_INFINITY);
    rec.record('compose', Number.NEGATIVE_INFINITY);
    rec.record('compose', 0);
    rec.record('compose', 4);
    const run = rec.endStage('ready');
    expect(run?.segments.compose).toEqual({ ms: 4, count: 2 });
  });

  it('time() 內部量測值非有限或為負（時鐘倒退）時忽略', () => {
    const { c, rec } = setup();
    rec.beginStage('neg');
    rec.time('encode', () => { c.advance(-5); return 1; });
    const run = rec.endStage('ready');
    expect(run?.segments.encode).toEqual({ ms: 0, count: 0 });
  });

  it('time() 舊 stage 之非同步回呼（resolve／reject）不污染新 stage；同 stage 與同 key 重啟亦隔離', async () => {
    const { c, rec } = setup();
    rec.beginStage('old');
    let release!: () => void;
    const slow = rec.time('slotWrite', () => new Promise<number>((r) => { release = () => r(1); }));
    let fail!: () => void;
    const slowFail = rec.time('riveLoad', () => new Promise<number>((_, j) => { fail = () => j(new Error('x')); }));
    c.advance(10);
    rec.beginStage('old'); // 同 key 重啟，仍為新 stage
    rec.record('compose', 2);
    c.advance(100);
    release();
    fail();
    await slow;
    await expect(slowFail).rejects.toThrow('x');
    // 同步路徑：stage 在 fn 內被換掉
    rec.time('encode', () => { rec.beginStage('newer'); c.advance(9); });
    const run = rec.endStage('ready', 'newer');
    expect(run?.segments.slotWrite).toEqual({ ms: 0, count: 0 });
    expect(run?.segments.riveLoad).toEqual({ ms: 0, count: 0 });
    expect(run?.segments.encode).toEqual({ ms: 0, count: 0 });
    const prev = rec.snapshot().runs.find((r) => r.stageKey === 'old' && r.outcome === 'ready');
    expect(prev).toBeUndefined();
  });

  it('time() 同 stage 內非同步正常記錄；stage 已結束後完成則忽略', async () => {
    const { c, rec } = setup();
    rec.beginStage('s');
    await rec.time('fetch', async () => { c.advance(8); });
    const ended = rec.endStage('ready');
    expect(ended?.segments.fetch).toEqual({ ms: 8, count: 1 });
    let release!: () => void;
    rec.beginStage('s2');
    const p = rec.time('fetch', () => new Promise<void>((r) => { release = r; }));
    const r2 = rec.endStage('ready');
    release();
    await p;
    expect(r2?.segments.fetch.count).toBe(0);
    expect(rec.snapshot().last?.segments.fetch.count).toBe(0);
  });

  it('endStage 帶不符之 stageKey 不結束進行中的舞台；beginStage 重入會以 superseded 結算舊的', () => {
    const { c, rec } = setup();
    rec.beginStage('old');
    c.advance(5);
    rec.beginStage('new');
    expect(rec.snapshot().runs[0]?.outcome).toBe('superseded');
    expect(rec.endStage('error', 'old')).toBeNull();
    expect(rec.isActive()).toBe(true);
    expect(rec.endStage('ready', 'new')?.stageKey).toBe('new');
  });

  it('載入期間之事件迴圈延遲與 deep link 回應併入該次紀錄', () => {
    const { c, tm, rec } = setup();
    rec.beginStage('k');
    c.advance(400);
    tm.fire(); // 延遲 350
    rec.recordDeepLink('read', true, 380.123);
    c.advance(50);
    const run = rec.endStage('ready');
    expect(run?.eventLoop?.maxLagMs).toBe(350);
    expect(run?.eventLoop?.blockedCount).toBe(1);
    expect(run?.deepLinks).toEqual([{ cmd: 'read', ok: true, respondMs: 380.12, duringStageLoad: true }]);
    rec.recordDeepLink('rect', false, 1);
    const snap = rec.snapshot();
    expect(snap.deepLinks).toHaveLength(2);
    expect(snap.deepLinks[1]?.duringStageLoad).toBe(false);
  });

  it('snapshot 回報進行中舞台；reset 清空並停止監看', () => {
    const { c, tm, rec } = setup();
    rec.beginStage('p');
    c.advance(30);
    expect(rec.snapshot().active).toEqual({ stageKey: 'p', elapsedMs: 30 });
    rec.reset();
    expect(rec.isActive()).toBe(false);
    expect(rec.snapshot()).toEqual({ active: null, runs: [], last: null, deepLinks: [] });
    expect(tm.armed).toBe(false);
  });

  it('保留紀錄筆數受 maxRuns 限制', () => {
    const c = fakeClock();
    const rec = createStageTimingRecorder({ now: c.now, maxRuns: 2 });
    for (const k of ['a', 'b', 'c']) {
      rec.beginStage(k);
      rec.endStage('ready');
    }
    expect(rec.snapshot().runs.map((r) => r.stageKey)).toEqual(['b', 'c']);
  });
});

/**
 * #186 最壞組合：maxRuns（預設 20）次以上載入、每次載入數百次 recordDeepLink、
 * 超長 cmd／stageKey、極大數值；證明 STAGE_TIMING 單行與 read 之 stageTiming 區段長度皆有固定上限。
 * 上限：STAGE_TIMING run JSON ≤ 1300 字元；read 之 stageTiming（精簡版）JSON ≤ 2400 字元。
 * logcat 單行約 4068 位元組，扣除 logcat 前綴（約 60）與 `[ShinuanVS] STAGE_TIMING ` 前綴（約 25）、
 * JSON 跳脫（read 於 logEvent 內再序列化一次，雙引號以 `\"` 計，最壞 ×1.3）後，仍保留餘裕給 read 其他欄位。
 */
describe('#186 長度上限（最壞組合）', () => {
  // 實測最壞組合：run 1173、compact 2163；上限留約 10% 餘裕
  const RUN_LIMIT = 1300;
  const COMPACT_LIMIT = 2400;

  function worst() {
    const c = fakeClock(1e7);
    const logs: string[] = [];
    const rec = createStageTimingRecorder({
      now: c.now,
      log: (_e, d) => logs.push(JSON.stringify(d)),
    });
    const longKey = 'k'.repeat(300);
    const longCmd = 'c'.repeat(300);
    for (let i = 0; i < 45; i += 1) {
      rec.beginStage(`${longKey}-${i}`);
      for (const s of STAGE_SEGMENTS) {
        for (let n = 0; n < 3; n += 1) rec.record(s, 99999999.99);
      }
      for (let n = 0; n < 500; n += 1) {
        rec.recordDeepLink(longCmd, n % 2 === 0, 99999999.99);
        c.advance(1);
      }
      rec.endStage('ready');
    }
    rec.beginStage(longKey);
    for (let n = 0; n < 500; n += 1) rec.recordDeepLink(longCmd, true, 99999999.99);
    return { rec, logs };
  }

  it('每筆 STAGE_TIMING 事件行（run JSON）不超過上限，且 run 內 deepLinks 受筆數限制', () => {
    const { rec, logs } = worst();
    expect(logs).toHaveLength(45);
    const maxLen = Math.max(...logs.map((l) => l.length));
    const compactLen = JSON.stringify(rec.snapshotCompact()).length;
    console.info(`#186 worst-case lengths: STAGE_TIMING run max=${maxLen}, snapshotCompact=${compactLen}`);
    expect(maxLen).toBeLessThanOrEqual(RUN_LIMIT);
    const last = rec.snapshotCompact().last;
    expect(last?.deepLinks.length).toBe(MAX_RUN_DEEPLINKS);
    expect(last?.deepLinksDropped).toBe(500 - MAX_RUN_DEEPLINKS);
    expect(JSON.stringify(last).length).toBeLessThanOrEqual(RUN_LIMIT);
  });

  it('snapshotCompact（含進行中舞台）序列化長度不超過上限，且僅摘要不重複 last', () => {
    const { rec } = worst();
    const snap = rec.snapshotCompact();
    expect(JSON.stringify(snap).length).toBeLessThanOrEqual(COMPACT_LIMIT);
    expect(snap.runs.length).toBe(COMPACT_RUNS);
    expect(snap.runCount).toBe(20);
    expect(snap.deepLinks.length).toBe(COMPACT_DEEPLINKS);
    expect(snap.active).not.toBeNull();
    expect(Object.keys(snap.runs[0] ?? {}).sort()).toEqual(['outcome', 'stageKey', 'stageReadyAfterAdoptMs']);
  });

  // R2：logcat 限制是 UTF-8 bytes；cmd／stageKey 為使用者可控字串，以 CJK／emoji／跳脫／控制字元驗證完整行 bytes。
  it.each([
    ['ascii_escape', '"\\'.repeat(300)],
    ['cjk', '貓'.repeat(300)],
    ['emoji', '😀'.repeat(300)],
    ['emoji_odd', 'a' + '😀'.repeat(300)],
    ['control', '\u0001'.repeat(300)],
  ])('STAGE_TIMING 完整 logcat 行 UTF-8 bytes（%s）低於單行限制並留 ≥5%% 餘裕', (_name, unit) => {
    const c = fakeClock(1e7);
    const logs: string[] = [];
    const rec = createStageTimingRecorder({ now: c.now, log: (_e, d) => logs.push(JSON.stringify(d)) });
    for (let i = 0; i < 25; i += 1) {
      rec.beginStage(`${unit}${i}`);
      for (const s of STAGE_SEGMENTS) for (let n = 0; n < 3; n += 1) rec.record(s, 99999999.99);
      for (let n = 0; n < 500; n += 1) {
        rec.recordDeepLink(unit, n % 2 === 0, 99999999.99);
        c.advance(1);
      }
      rec.endStage('ready');
    }
    const enc = new TextEncoder();
    const prefix = 120 + enc.encode('[ShinuanVS] STAGE_TIMING ').length;
    const maxLine = Math.max(...logs.map((l) => prefix + enc.encode(l).length));
    expect(logs.some((l) => /\\ud[89a-f][0-9a-f]{2}/i.test(l))).toBe(false); // 無孤立 surrogate
    expect(maxLine).toBeLessThanOrEqual(Math.floor(4068 * 0.95));
  });

  it('精簡快照保留 last 之 #182 量測欄位與意義不變', () => {
    const c = fakeClock();
    const rec = createStageTimingRecorder({ now: c.now });
    rec.beginStage('a');
    rec.record('compose', 40);
    c.advance(100);
    rec.endStage('ready');
    const full = rec.snapshot().last;
    expect(rec.snapshotCompact().last).toEqual(full);
    expect(full?.stageReadyAfterAdoptMs).toBe(100);
    expect(full?.segmentSumMs).toBe(40);
    expect(full?.unaccountedMs).toBe(60);
  });
});

describe('formatStageTimingLine', () => {
  it('無紀錄回 —；有紀錄含 outcome、總時間與各分段', () => {
    expect(formatStageTimingLine(null)).toBe('—');
    const c = fakeClock();
    const rec = createStageTimingRecorder({ now: c.now });
    rec.beginStage('z');
    rec.record('compose', 12);
    c.advance(100);
    const line = formatStageTimingLine(rec.endStage('ready'));
    expect(line).toContain('ready 總 100ms');
    expect(line).toContain('compose 12');
  });
});
