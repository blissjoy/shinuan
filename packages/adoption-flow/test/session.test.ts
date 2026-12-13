/**
 * R1 session 整合（#212 PR-2）：AC-7a～AC-7g、AC-8（T-1、T-7～T-11 session 整合）、AC-9b、AC-9d 的套件部分。
 * 以注入的假 store、固定時鐘樣本與固定 seed 驗證；不讀主機時鐘。
 */
import { beforeAll, describe, expect, it } from 'vitest';
import type { ValidatedGameConfig } from '../../contracts/src/index';
import {
  LEGAL_ACTIONS,
  commitFlowResult,
  createFixtureDataSource,
  createInitialFlowState,
  createLiveDataSource,
  dispatchFlowAction,
  getLegalActions,
  getR1LitterStatus,
  parseSessionRecord,
  serializeSessionRecord,
  type AdoptionDataSource,
  type AdoptionSessionRecordV1,
  type AdoptionSessionStore,
  type ClockSample,
  type FlowAction,
  type FlowResult,
  type FlowState,
} from '../src/index';
import { loadGeneticsConfig } from '../src/node/generate';
import { readFixtureJson } from './support';

const HEAVY_TIMEOUT = 120_000;
/** 2026-12-12T04:00:00Z（台北 12:00）。 */
const T0 = 1_797_048_000_000;
const E0 = 5_000_000;
const HOUR = 3_600_000;

/** 牆上時鐘與單調時鐘同步前進（drift 0）的樣本。 */
function clock(wallMs: number, elapsedMs = E0 + (wallMs - T0), bootId: string | null = 'boot-1', tz = 480): ClockSample {
  return { wallMs, timezoneOffsetMinutes: tz, monotonic: { bootId, elapsedMs } };
}

let config: ValidatedGameConfig;
let fatherA: string;
let motherA: string;
let motherB: string;

beforeAll(async () => {
  config = await loadGeneticsConfig();
  const parents = config.presetParents?.parents ?? [];
  const males = parents.filter((p) => p.gender === 'male');
  const females = parents.filter((p) => p.gender === 'female');
  fatherA = (males[0] as { parentId: string }).parentId;
  motherA = (females[0] as { parentId: string }).parentId;
  motherB = (females[1] as { parentId: string }).parentId;
}, HEAVY_TIMEOUT);

function makeSource() {
  const seeds = { calls: 0 };
  const source = createLiveDataSource({
    config,
    collectWarnings: () => [],
    seedProvider: {
      next(): string {
        seeds.calls += 1;
        return `r1-seed-${seeds.calls}`;
      },
    },
  });
  return { source, seeds };
}

function makeStore(initial: string | null = null) {
  const box = { text: initial, saves: 0, mode: 'ok' as 'ok' | 'throw' | 'reject' };
  const store: AdoptionSessionStore = {
    load: async () => box.text,
    save: (text: string) => {
      if (box.mode === 'throw') throw new Error('disk full');
      if (box.mode === 'reject') return Promise.reject(new Error('quota exceeded'));
      box.text = text;
      box.saves += 1;
      return Promise.resolve();
    },
    clear: async () => {
      box.text = null;
    },
  };
  return { store, box };
}

function start(
  source: AdoptionDataSource,
  record: AdoptionSessionRecordV1 | null = null,
  sample: ClockSample = clock(T0),
  testToolsAllowed = true,
): FlowState {
  return createInitialFlowState(source, { record, clock: sample, testToolsAllowed });
}

function ok(result: FlowResult): FlowState {
  if (!result.ok) throw new Error(`expected ok, got ${result.error.code}: ${result.error.message}`);
  return result.state;
}

function act(source: AdoptionDataSource, state: FlowState, action: Record<string, unknown>): FlowResult {
  return dispatchFlowAction(source, state, action as unknown as FlowAction);
}

function rec(state: FlowState): AdoptionSessionRecordV1 {
  if (state.session === undefined) throw new Error('no session');
  return state.session.record;
}

function bytes(state: FlowState): string {
  return serializeSessionRecord(rec(state));
}

/** 選父母並確認配對（第一胎或重入）。 */
function pairAndConfirm(
  source: AdoptionDataSource,
  state: FlowState,
  father: string,
  mother: string,
  sample: ClockSample,
  extra: Record<string, unknown> = {},
): FlowResult {
  const selected = ok(act(source, state, { type: 'SELECT_PARENTS', fatherParentId: father, motherParentId: mother }));
  return act(source, selected, { type: 'CONFIRM_PAIRING', clock: sample, ...extra });
}

function expectError(result: FlowResult, code: string, before: FlowState): void {
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.error.code).toBe(code);
  expect(result.state).toBe(before);
}

describe('R1 啟用方式（選用模式）', () => {
  it('未啟用 R1：初始狀態沒有 session 鍵，合法動作表與 master 相同，新動作一律 ILLEGAL_TRANSITION', () => {
    const { source } = makeSource();
    const state = createInitialFlowState(source);
    expect('session' in state).toBe(false);
    expect(getLegalActions(state)).toEqual(LEGAL_ACTIONS.SELECT_PARENTS);
    for (const type of ['REDRAW', 'SET_TEST_MODE', 'CLEAR_BREEDING_RECORD']) {
      expectError(act(source, state, { type, clock: clock(T0), enabled: true }), 'ILLEGAL_TRANSITION', state);
    }
    expect(getR1LitterStatus(state, clock(T0))).toBeNull();
  }, HEAVY_TIMEOUT);

  it('夾具來源或缺 r1 能力的來源啟用 R1 → 丟出 Error；時鐘樣本格式錯誤 → 丟出 Error', () => {
    const fixtureSource = createFixtureDataSource(readFixtureJson());
    expect(() => start(fixtureSource)).toThrow(/R1 requires/);
    const { source } = makeSource();
    const noR1 = { ...source, r1: undefined } as unknown as AdoptionDataSource;
    expect(() => start(noR1)).toThrow(/R1 requires/);
    expect(() => start(source, null, { wallMs: Number.NaN, timezoneOffsetMinutes: 480, monotonic: null })).toThrow(/clock/);
  }, HEAVY_TIMEOUT);

  it('啟用 R1：LITTER_RESULT 可 REDRAW；測試工具只在 testToolsAllowed 時出現於合法動作表', () => {
    const { source } = makeSource();
    const allowed = ok(pairAndConfirm(source, start(source), fatherA, motherA, clock(T0)));
    expect(getLegalActions(allowed)).toEqual(['VIEW_KITTEN', 'REDRAW', 'BACK', 'SET_TEST_MODE', 'CLEAR_BREEDING_RECORD']);
    const plain = ok(pairAndConfirm(source, start(source, null, clock(T0), false), fatherA, motherA, clock(T0)));
    expect(getLegalActions(plain)).toEqual(['VIEW_KITTEN', 'REDRAW', 'BACK']);
  }, HEAVY_TIMEOUT);

  it('啟用 R1 而缺 clock、clock 格式錯誤或 getter 拋錯 → INVALID_ACTION（不外拋）', () => {
    const { source } = makeSource();
    const selected = ok(act(source, start(source), { type: 'SELECT_PARENTS', fatherParentId: fatherA, motherParentId: motherA }));
    const throwingClock = {
      wallMs: T0,
      timezoneOffsetMinutes: 480,
      get monotonic(): never {
        throw new Error('trap');
      },
    };
    const proxyClock = new Proxy(
      {},
      {
        get() {
          throw new Error('proxy trap');
        },
      },
    );
    for (const bad of [undefined, null, 'now', { wallMs: T0 }, { ...clock(T0), timezoneOffsetMinutes: 2000 }, throwingClock, proxyClock]) {
      const action = bad === undefined ? { type: 'CONFIRM_PAIRING' } : { type: 'CONFIRM_PAIRING', clock: bad };
      expectError(act(source, selected, action), 'INVALID_ACTION', selected);
    }
    expectError(act(source, selected, { type: 'CONFIRM_PAIRING', clock: clock(T0), litterSeed: '' }), 'INVALID_ACTION', selected);
    expectError(act(source, selected, { type: 'CONFIRM_PAIRING', clock: clock(T0), abandonCurrentLitter: 'yes' }), 'INVALID_ACTION', selected);
  }, HEAVY_TIMEOUT);
});

describe('AC-7 每日 3 胎（套件部分）', () => {
  it('AC-7a：同日第 1～3 胎成功（REDRAW 與 CONFIRM_PAIRING 放棄），第 4 胎 DAILY_LITTER_LIMIT_REACHED，第 3 胎仍可領養', () => {
    const { source } = makeSource();
    const first = ok(pairAndConfirm(source, start(source), fatherA, motherA, clock(T0 + 1000)));
    const second = ok(act(source, first, { type: 'REDRAW', clock: clock(T0 + 2000), confirmAbandon: true }));
    const back = ok(act(source, second, { type: 'BACK' }));
    const third = ok(act(source, back, { type: 'CONFIRM_PAIRING', clock: clock(T0 + 3000), abandonCurrentLitter: true }));
    expect(rec(third).dailyLimits.littersGeneratedToday).toBe(3);
    expect(getR1LitterStatus(third, clock(T0 + 3000))?.remainingLitters).toBe(0);
    const thirdSeed = rec(third).activePendingLitter?.litterSeed;
    expect(new Set([rec(first), rec(second), rec(third)].map((r) => r.activePendingLitter?.litterSeed)).size).toBe(3);

    expectError(act(source, third, { type: 'REDRAW', clock: clock(T0 + 4000), confirmAbandon: true }), 'DAILY_LITTER_LIMIT_REACHED', third);
    const back2 = ok(act(source, third, { type: 'BACK' }));
    expectError(
      act(source, back2, { type: 'CONFIRM_PAIRING', clock: clock(T0 + 4000), abandonCurrentLitter: true }),
      'DAILY_LITTER_LIMIT_REACHED',
      back2,
    );
    expect(rec(back2).activePendingLitter?.litterSeed).toBe(thirdSeed);

    const kittenId = third.litter?.kittens[0]?.kitten.kittenId as string;
    const viewed = ok(act(source, third, { type: 'VIEW_KITTEN', kittenId }));
    const naming = ok(act(source, viewed, { type: 'CHOOSE_KITTEN' }));
    const adopted = ok(act(source, naming, { type: 'CONFIRM_NAME', name: '小暖' }));
    expect(adopted.step).toBe('ADOPTED');
  }, HEAVY_TIMEOUT);

  it('AC-7b：生 2 胎後序列化 → 以新的 flow 狀態載入，剩餘 1，待領養胎逐欄相同；重入同一胎不扣次數', () => {
    const { source } = makeSource();
    const first = ok(pairAndConfirm(source, start(source), fatherA, motherA, clock(T0 + 1000)));
    const second = ok(act(source, first, { type: 'REDRAW', clock: clock(T0 + 2000), confirmAbandon: true }));
    const parsed = parseSessionRecord(bytes(second), { testToolsAllowed: true });
    if (!parsed.ok) throw new Error('parse failed');
    const { source: source2, seeds } = makeSource();
    const reloaded = start(source2, parsed.record, clock(T0 + 60_000));
    expect(getR1LitterStatus(reloaded, clock(T0 + 60_000))?.remainingLitters).toBe(1);
    expect(rec(reloaded).activePendingLitter).toEqual(rec(second).activePendingLitter);
    const reentered = ok(pairAndConfirm(source2, reloaded, fatherA, motherA, clock(T0 + 61_000)));
    expect(seeds.calls).toBe(0);
    expect(rec(reentered).dailyLimits).toEqual(rec(reloaded).dailyLimits);
    expect(reentered.litter?.kittens.map((k) => k.kitten.kittenId)).toEqual(second.litter?.kittens.map((k) => k.kitten.kittenId));
  }, HEAVY_TIMEOUT);

  it('AC-7c：跨本地日（台北 +480，2026-12-12T15:59:59Z → 16:00:00Z）次數歸零、lastLitterGeneratedAt 保留', () => {
    const before = 1_797_091_199_000; // 2026-12-12T15:59:59Z
    const after = 1_797_091_200_000; // 2026-12-12T16:00:00Z（台北 2026-12-13 00:00）
    const { source } = makeSource();
    const first = ok(pairAndConfirm(source, start(source, null, clock(before - 1000)), fatherA, motherA, clock(before)));
    expect(rec(first).dailyLimits.littersGeneratedToday).toBe(1);
    const status = getR1LitterStatus(first, clock(after));
    expect(status?.localDate).toBe('2026-12-13');
    expect(status?.littersGeneratedToday).toBe(0);
    expect(status?.remainingLitters).toBe(3);
    const back = ok(act(source, first, { type: 'BACK' }));
    const reused = ok(act(source, back, { type: 'CONFIRM_PAIRING', clock: clock(after) }));
    expect(rec(reused).dailyLimits.localDate).toBe('2026-12-13');
    expect(rec(reused).dailyLimits.littersGeneratedToday ?? 0).toBe(0);
    expect(rec(reused).dailyLimits.lastLitterGeneratedAt).toBe(before);
  }, HEAVY_TIMEOUT);

  it('AC-7d：生胎後時鐘樣本早於 lastLitterGeneratedAt → CLOCK_OR_DATE_ROLLBACK，紀錄位元組不變', () => {
    const { source } = makeSource();
    const first = ok(pairAndConfirm(source, start(source), fatherA, motherA, clock(T0 + HOUR)));
    const text = bytes(first);
    const rolledBack = clock(T0 + HOUR - 60_000, E0 + HOUR + 60_000);
    const result = act(source, first, { type: 'REDRAW', clock: rolledBack, confirmAbandon: true });
    expectError(result, 'CLOCK_OR_DATE_ROLLBACK', first);
    expect(bytes(result.state)).toBe(text);
  }, HEAVY_TIMEOUT);

  it('AC-7e：同一對父母重複確認不扣次數（reused）；父母不同未確認放棄 → PENDING_LITTER_EXISTS', () => {
    const { source, seeds } = makeSource();
    const first = ok(pairAndConfirm(source, start(source), fatherA, motherA, clock(T0 + 1000)));
    const back = ok(act(source, first, { type: 'BACK' }));
    const again = ok(act(source, back, { type: 'CONFIRM_PAIRING', clock: clock(T0 + 2000) }));
    expect(seeds.calls).toBe(1);
    expect(rec(again).dailyLimits.littersGeneratedToday).toBe(1);
    expect(bytes(again)).toBe(bytes(first));
    const toSelect = ok(act(source, ok(act(source, again, { type: 'BACK' })), { type: 'BACK' }));
    const other = ok(act(source, toSelect, { type: 'SELECT_PARENTS', fatherParentId: fatherA, motherParentId: motherB }));
    expectError(act(source, other, { type: 'CONFIRM_PAIRING', clock: clock(T0 + 3000) }), 'PENDING_LITTER_EXISTS', other);
  }, HEAVY_TIMEOUT);

  it('AC-7f：BACK（LITTER_RESULT）保留待領養胎；CONFIRM_NAME 清除待領養胎；RESET 不歸零且保留 session', () => {
    const { source } = makeSource();
    const first = ok(pairAndConfirm(source, start(source), fatherA, motherA, clock(T0 + 1000)));
    const back = ok(act(source, first, { type: 'BACK' }));
    expect(back.litter).toBeNull();
    expect(rec(back).activePendingLitter).toEqual(rec(first).activePendingLitter);
    const kittenId = first.litter?.kittens[0]?.kitten.kittenId as string;
    const naming = ok(act(source, ok(act(source, first, { type: 'VIEW_KITTEN', kittenId })), { type: 'CHOOSE_KITTEN' }));
    const adopted = ok(act(source, naming, { type: 'CONFIRM_NAME', name: '小暖' }));
    expect(rec(adopted).activePendingLitter).toBeNull();
    const reset = ok(act(source, adopted, { type: 'RESET' }));
    expect(reset.step).toBe('SELECT_PARENTS');
    expect(reset.session).toBe(adopted.session);
    expect(getR1LitterStatus(reset, clock(T0 + 2000))?.remainingLitters).toBe(2);
  }, HEAVY_TIMEOUT);

  it('AC-7g：store.save 拋錯或拒絕 → SESSION_PERSIST_FAILED，狀態與 store 內容維持原樣；成功才寫入；紀錄不變不寫入', async () => {
    const { source } = makeSource();
    const initial = start(source);
    const { store, box } = makeStore();
    const boot = await commitFlowResult({ ok: true, state: initial }, store, null);
    expect(boot.ok).toBe(true);
    expect(box.text).toBe(bytes(initial));
    const saved = box.text;

    const selected = ok(act(source, initial, { type: 'SELECT_PARENTS', fatherParentId: fatherA, motherParentId: motherA }));
    const unchanged = await commitFlowResult({ ok: true, state: selected }, store, initial);
    expect(unchanged.ok).toBe(true);
    expect(box.saves).toBe(1);

    const littered = act(source, selected, { type: 'CONFIRM_PAIRING', clock: clock(T0 + 1000) });
    for (const mode of ['throw', 'reject'] as const) {
      box.mode = mode;
      const failed = await commitFlowResult(littered, store, selected);
      expect(failed.ok).toBe(false);
      if (!failed.ok) expect(failed.error.code).toBe('SESSION_PERSIST_FAILED');
      expect(failed.state).toBe(selected);
      expect(box.text).toBe(saved);
    }
    box.mode = 'ok';
    const committed = await commitFlowResult(littered, store, selected);
    expect(committed.ok).toBe(true);
    expect(box.text).toBe(bytes(committed.state));

    const rejected: FlowResult = { ok: false, error: { code: 'PENDING_LITTER_EXISTS', message: 'x' }, state: selected };
    expect(await commitFlowResult(rejected, store, selected)).toBe(rejected);
  }, HEAVY_TIMEOUT);
});

describe('AC-8 時間調快（session 整合，設計草案 §5.10）', () => {
  it('T-7／T-8：同一次開機牆上時鐘 +2 小時 → CLOCK_FORWARD_JUMP，紀錄位元組與錨點不變；調回後可生胎', () => {
    const { source } = makeSource();
    const first = ok(pairAndConfirm(source, start(source), fatherA, motherA, clock(T0)));
    const text = bytes(first);
    const jumped = act(source, first, { type: 'REDRAW', clock: clock(T0 + 2 * HOUR, E0 + 60_000), confirmAbandon: true });
    expectError(jumped, 'CLOCK_FORWARD_JUMP', first);
    expect(bytes(jumped.state)).toBe(text);
    expect(rec(jumped.state).clockAnchor).toEqual(rec(first).clockAnchor);
    const restored = ok(act(source, first, { type: 'REDRAW', clock: clock(T0 + 60_000), confirmAbandon: true }));
    expect(rec(restored).clockAnchor).toEqual({ bootId: 'boot-1', elapsedMs: E0 + 60_000, wallMs: T0 + 60_000 });
  }, HEAVY_TIMEOUT);

  it('T-9：牆上時鐘 −3 小時（負 drift）可生胎但錨點不移動；調回後 drift ≈ 0 不誤判', () => {
    const { source } = makeSource();
    const initial = start(source);
    const slowed = ok(pairAndConfirm(source, initial, fatherA, motherA, clock(T0 - 3 * HOUR, E0 + 1000)));
    expect(rec(slowed).clockAnchor).toEqual(rec(initial).clockAnchor);
    const restored = ok(act(source, slowed, { type: 'REDRAW', clock: clock(T0 + 2000), confirmAbandon: true }));
    expect(rec(restored).clockAnchor).toEqual({ bootId: 'boot-1', elapsedMs: E0 + 2000, wallMs: T0 + 2000 });
  }, HEAVY_TIMEOUT);

  it('T-10：重開機後調快 1 天並生胎（無法偵測，L-1），調回真實時間 → CLOCK_OR_DATE_ROLLBACK', () => {
    const { source } = makeSource();
    const first = ok(pairAndConfirm(source, start(source), fatherA, motherA, clock(T0)));
    const futureAfterReboot = clock(T0 + 24 * HOUR, 1000, 'boot-2');
    const cheated = ok(act(source, first, { type: 'REDRAW', clock: futureAfterReboot, confirmAbandon: true }));
    expect(rec(cheated).clockAnchor).toEqual({ bootId: 'boot-2', elapsedMs: 1000, wallMs: T0 + 24 * HOUR });
    const realTime = clock(T0 + 60_000, 61_000, 'boot-2');
    expectError(act(source, cheated, { type: 'REDRAW', clock: realTime, confirmAbandon: true }), 'CLOCK_OR_DATE_ROLLBACK', cheated);
  }, HEAVY_TIMEOUT);

  it('T-11：測試模式開啟時 T-7 樣本可生胎、dailyLimits 不變；關閉測試模式時以本次樣本重新錨定', () => {
    const { source } = makeSource();
    const first = ok(pairAndConfirm(source, start(source), fatherA, motherA, clock(T0)));
    const testOn = ok(act(source, first, { type: 'SET_TEST_MODE', enabled: true }));
    expect(rec(testOn).clockAnchor).toEqual(rec(first).clockAnchor);
    const jumpSample = clock(T0 + 2 * HOUR, E0 + 60_000);
    const drawn = ok(act(source, testOn, { type: 'REDRAW', clock: jumpSample, confirmAbandon: true }));
    expect(serializeSessionRecord({ ...rec(drawn), activePendingLitter: null })).toBe(
      serializeSessionRecord({ ...rec(testOn), activePendingLitter: null }),
    );
    expect(rec(drawn).activePendingLitter?.litterSeed).not.toBe(rec(testOn).activePendingLitter?.litterSeed);
    const testOff = ok(act(source, drawn, { type: 'SET_TEST_MODE', enabled: false, clock: jumpSample }));
    expect(rec(testOff).testMode).toBe(false);
    expect(rec(testOff).clockAnchor).toEqual({ bootId: 'boot-1', elapsedMs: E0 + 60_000, wallMs: T0 + 2 * HOUR });
    expectError(act(source, drawn, { type: 'SET_TEST_MODE', enabled: false }), 'INVALID_ACTION', drawn);
  }, HEAVY_TIMEOUT);

  it('T-1：平台取不到單調時鐘（monotonic: null）→ 不偵測調快、只套用既有規則，錨點維持 null', () => {
    const { source } = makeSource();
    const web = (wallMs: number): ClockSample => ({ wallMs, timezoneOffsetMinutes: 480, monotonic: null });
    const initial = start(source, null, web(T0));
    expect(rec(initial).clockAnchor).toBeNull();
    const first = ok(pairAndConfirm(source, initial, fatherA, motherA, web(T0 + 5 * HOUR)));
    expect(rec(first).clockAnchor).toBeNull();
    expectError(act(source, first, { type: 'REDRAW', clock: web(T0), confirmAbandon: true }), 'CLOCK_OR_DATE_ROLLBACK', first);
  }, HEAVY_TIMEOUT);
});

describe('AC-9 測試工具（套件部分）', () => {
  it('AC-9b：測試模式連續生 5 胎全部成功，dailyLimits 位元組不變；回撥或調快樣本都不被擋；放棄仍須確認', () => {
    const { source } = makeSource();
    const testOn = ok(act(source, start(source), { type: 'SET_TEST_MODE', enabled: true }));
    const limitsText = JSON.stringify(rec(testOn).dailyLimits);
    let state = ok(pairAndConfirm(source, testOn, fatherA, motherA, clock(T0)));
    const samples = [clock(T0 - 48 * HOUR, E0 + 1000), clock(T0 + 30 * HOUR, E0 + 2000), clock(T0 + 1000), clock(T0 + 2000)];
    for (const sample of samples) {
      expectError(act(source, state, { type: 'REDRAW', clock: sample }), 'PENDING_LITTER_EXISTS', state);
      state = ok(act(source, state, { type: 'REDRAW', clock: sample, confirmAbandon: true }));
    }
    expect(JSON.stringify(rec(state).dailyLimits)).toBe(limitsText);
    expect(rec(state).clockAnchor).toEqual(rec(testOn).clockAnchor);
    const off = clock(T0 + 3 * HOUR, E0 + 9000);
    const testOff = ok(act(source, state, { type: 'SET_TEST_MODE', enabled: false, clock: off }));
    expect(rec(testOff).clockAnchor).toEqual({ bootId: 'boot-1', elapsedMs: E0 + 9000, wallMs: T0 + 3 * HOUR });
  }, HEAVY_TIMEOUT);

  it('AC-9d：清除育種紀錄 → 剩餘 3／3、無待領養胎、錨點為本次樣本、testMode 不變，流程回到選父母', () => {
    for (const testMode of [false, true]) {
      const { source } = makeSource();
      let state = ok(pairAndConfirm(source, start(source), fatherA, motherA, clock(T0)));
      if (testMode) state = ok(act(source, state, { type: 'SET_TEST_MODE', enabled: true }));
      const sample = clock(T0 + HOUR, 42, 'boot-9');
      const cleared = ok(act(source, state, { type: 'CLEAR_BREEDING_RECORD', clock: sample }));
      expect(cleared.step).toBe('SELECT_PARENTS');
      expect(cleared.litter).toBeNull();
      expect(rec(cleared).activePendingLitter).toBeNull();
      expect(rec(cleared).testMode).toBe(testMode);
      expect(rec(cleared).clockAnchor).toEqual({ bootId: 'boot-9', elapsedMs: 42, wallMs: T0 + HOUR });
      expect(getR1LitterStatus(cleared, sample)?.remainingLitters).toBe(3);
      expectError(act(source, state, { type: 'CLEAR_BREEDING_RECORD' }), 'INVALID_ACTION', state);
    }
  }, HEAVY_TIMEOUT);

  it('AC-9d：testToolsAllowed=false → SET_TEST_MODE／CLEAR_BREEDING_RECORD 回 ILLEGAL_TRANSITION，載入的 testMode=true 視為 false', () => {
    const { source } = makeSource();
    const withTestMode = { ...rec(start(source)), testMode: true };
    const state = start(source, withTestMode, clock(T0), false);
    expect(rec(state).testMode).toBe(false);
    expectError(act(source, state, { type: 'SET_TEST_MODE', enabled: true }), 'ILLEGAL_TRANSITION', state);
    expectError(act(source, state, { type: 'CLEAR_BREEDING_RECORD', clock: clock(T0) }), 'ILLEGAL_TRANSITION', state);
  }, HEAVY_TIMEOUT);
});
