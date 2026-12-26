/**
 * #212 PR-3 段 A：App 層 R1 純 TS 邏輯（時鐘樣本、live seed、指定 seed 檢查、剩餘胎數文字、重入判斷、
 * 存檔進行中不得再派發（AC-19）、live 資料來源組裝）。不涉及 DOM。
 */
import {
  ADOPTION_SESSION_STORAGE_KEY,
  createInitialFlowState,
  getSelectableParentPairs,
  type AdoptionSessionStore,
  type FlowState,
} from '@shinuan/adoption-flow';
import { describe, expect, it, vi } from 'vitest';
import fixtureJson from '../../../packages/adoption-flow/fixtures/fixture-core.v1.json';
import appearanceCompatibility from '../../../content/genetics/appearance-compatibility.v1.json';
import breeds from '../../../content/genetics/breeds.v1.json';
import presetParents from '../../../content/genetics/preset-parents.v1.json';
import traits from '../../../content/traits/traits.v1.json';
import foodCatalog from '../../../content/products/food-catalog.v1.json';
import { buildLiveSource, layerKeysFromFileNames } from '../src/boot/live-source';
import {
  ABANDON_CONFIRM_TEXT,
  FIXTURE_SEED_OPTIONS,
  MAX_SEED_LENGTH,
  SIBLING_NOTICE_TEXT,
  TEST_MODE_BANNER_TEXT,
  buildClockSample,
  checkSpecifiedSeed,
  createFlowDriver,
  createSeedProvider,
  remainingLittersText,
  timezoneOffsetMinutesFromJs,
  withClock,
} from '../src/view-model/r1';

const HEAVY_TIMEOUT = 120_000;
const CLOCK = buildClockSample(1_700_000_000_000, -480);

const seedProvider = createSeedProvider();
const built = buildLiveSource({ breeds, traits, appearanceCompatibility, foodCatalog, presetParents }, layerKeysFromFileNames([]), seedProvider);
if (!built.ok) throw new Error(built.message);
const source = built.source;
const PAIR = getSelectableParentPairs(source)[0]!;

class MemoryStore implements AdoptionSessionStore {
  text: string | null = null;
  failSave = false;
  saves = 0;
  releaseSave: (() => void) | null = null;
  holdSave = false;
  async load(): Promise<string | null> {
    return this.text;
  }
  async save(text: string): Promise<void> {
    if (this.holdSave) await new Promise<void>((resolve) => (this.releaseSave = resolve));
    if (this.failSave) throw new Error('disk full');
    this.saves += 1;
    this.text = text;
  }
  async clear(): Promise<void> {
    this.text = null;
  }
}

function freshFlow(): FlowState {
  return createInitialFlowState(source, { record: null, clock: CLOCK, testToolsAllowed: false });
}

function makeDriver(store: AdoptionSessionStore) {
  return createFlowDriver({ source, store, seedProvider: createSeedProvider(), sampleClock: () => CLOCK });
}

const SELECT = { type: 'SELECT_PARENTS', fatherParentId: PAIR.fatherParentId, motherParentId: PAIR.motherParentId } as const;

describe('時鐘樣本與時區', () => {
  it('JS getTimezoneOffset 換成「本地 − UTC」分鐘數', () => {
    expect(timezoneOffsetMinutesFromJs(-480)).toBe(480);
    expect(timezoneOffsetMinutesFromJs(300)).toBe(-300);
    expect(Object.is(timezoneOffsetMinutesFromJs(0), -0)).toBe(false);
  });
  it('Web 沒有單調時鐘：monotonic 恆為 null', () => {
    expect(buildClockSample(5, -480)).toEqual({ wallMs: 5, timezoneOffsetMinutes: 480, monotonic: null });
  });
});

describe('live seed 與指定 seed', () => {
  it('格式 live-<wallMs 36 進位>-<序號>，序號遞增、長度 ≤ 64', () => {
    const p = createSeedProvider();
    p.setWallMs(1_700_000_000_000);
    const a = p.next();
    const b = p.next();
    expect(a).toBe(`live-${(1_700_000_000_000).toString(36)}-1`);
    expect(b).toBe(`live-${(1_700_000_000_000).toString(36)}-2`);
    expect(a.length).toBeLessThanOrEqual(MAX_SEED_LENGTH);
  });
  it('指定 seed：空字串與 65 字元拒絕，1 與 64 字元合格', () => {
    expect(checkSpecifiedSeed('')).not.toBeNull();
    expect(checkSpecifiedSeed('x'.repeat(65))).not.toBeNull();
    expect(checkSpecifiedSeed('x')).toBeNull();
    expect(checkSpecifiedSeed('x'.repeat(64))).toBeNull();
  });
  it('診斷面板固定 seed 清單與夾具一致（夾具只在 test/ 讀取）', () => {
    const fixtureSeeds = (fixtureJson as unknown as { entries: Array<{ seed: string; fatherParentId: string; motherParentId: string }> }).entries
      .filter((e) => e.fatherParentId === 'sys-exotic-m-cream-tabby' && e.motherParentId === 'sys-exotic-f-tortoiseshell')
      .map((e) => e.seed);
    expect([...FIXTURE_SEED_OPTIONS]).toEqual(fixtureSeeds);
    expect(FIXTURE_SEED_OPTIONS).toHaveLength(20);
    expect(FIXTURE_SEED_OPTIONS[0]).toBe('vs-core-001');
    expect(FIXTURE_SEED_OPTIONS[19]).toBe('vs-core-020');
  });
});

describe('文字與判斷', () => {
  it('剩餘胎數文字', () => {
    expect(remainingLittersText(null)).toBeNull();
    expect(remainingLittersText({ testMode: true, remainingLitters: 0, limit: 3 } as never)).toBe('今日胎數：不限（測試模式）');
    expect(remainingLittersText({ testMode: false, remainingLitters: 2, limit: 3 } as never)).toBe('今日剩餘 2／3 胎');
  });
  it('PO 核准原文', () => {
    expect(ABANDON_CONFIRM_TEXT).toBe('此胎貓咪將由其他玩家領養，確定要尋找下一段緣份嗎？');
    expect(SIBLING_NOTICE_TEXT).toBe('若此次放棄多領養，其餘兄弟姊妹將被其他玩家領養');
    expect(TEST_MODE_BANNER_TEXT).toBe('測試模式：不限胎數');
  });
  it('withClock 只對需要時鐘的動作補樣本', () => {
    expect(withClock({ type: 'CONFIRM_PAIRING' }, CLOCK)).toEqual({ type: 'CONFIRM_PAIRING', clock: CLOCK });
    expect(withClock({ type: 'BACK' }, CLOCK)).toEqual({ type: 'BACK' });
  });
  it('儲存鍵固定', () => {
    expect(ADOPTION_SESSION_STORAGE_KEY).toBe('shinuan.vslice.adoptionSession.v1');
  });
});

describe('createFlowDriver（AC-19：存檔進行中不得再派發）', () => {
  it('動作成功即先存檔；回傳 done', async () => {
    const store = new MemoryStore();
    const driver = makeDriver(store);
    const out = await driver.submit(freshFlow(), [SELECT, { type: 'CONFIRM_PAIRING' }]);
    expect(out.kind).toBe('done');
    if (out.kind === 'done') {
      expect(out.result.ok).toBe(true);
      if (out.result.ok) expect(out.result.state.step).toBe('LITTER_RESULT');
    }
    expect(store.saves).toBeGreaterThan(0);
    expect(driver.isBusy()).toBe(false);
  });

  it('存檔進行中再呼叫回 busy，完成後釋放', async () => {
    const store = new MemoryStore();
    const driver = makeDriver(store);
    store.holdSave = true;
    const first = driver.submit(freshFlow(), [SELECT, { type: 'CONFIRM_PAIRING' }]);
    expect(driver.isBusy()).toBe(true);
    expect(await driver.submit(freshFlow(), [SELECT])).toEqual({ kind: 'busy' });
    store.holdSave = false;
    store.releaseSave?.();
    // 之後的存檔不再被擋
    const out = await first;
    expect(out.kind).toBe('done');
    expect(driver.isBusy()).toBe(false);
    expect((await driver.submit(freshFlow(), [SELECT])).kind).toBe('done');
  });

  it('存檔失敗：回 SESSION_PERSIST_FAILED、state 為派發前、並釋放 busy', async () => {
    const store = new MemoryStore();
    const driver = makeDriver(store);
    store.failSave = true;
    const out = await driver.submit(freshFlow(), [SELECT, { type: 'CONFIRM_PAIRING' }]);
    expect(out.kind).toBe('done');
    if (out.kind !== 'done') throw new Error('unreachable');
    expect(out.result.ok).toBe(false);
    if (!out.result.ok) {
      expect(out.result.error.code).toBe('SESSION_PERSIST_FAILED');
      expect(out.result.state.step).toBe('CONFIRM_PAIRING');
    }
    expect(driver.isBusy()).toBe(false);
  });

  it('指定 seed 不合格：不派發、回 seed-invalid', async () => {
    const store = new MemoryStore();
    const driver = makeDriver(store);
    const out = await driver.submit(freshFlow(), [SELECT, { type: 'CONFIRM_PAIRING', litterSeed: 'x'.repeat(65) }]);
    expect(out.kind).toBe('seed-invalid');
    expect(driver.isBusy()).toBe(false);
  });

  it('連續生胎（重負載）不會洩漏 busy', async () => {
    const store = new MemoryStore();
    const driver = makeDriver(store);
    let flow = freshFlow();
    for (let i = 0; i < 3; i += 1) {
      const out = await driver.submit(flow, [SELECT, { type: 'CONFIRM_PAIRING', abandonCurrentLitter: true }]);
      expect(out.kind).toBe('done');
      if (out.kind === 'done' && out.result.ok) flow = out.result.state;
      expect(driver.isBusy()).toBe(false);
    }
  }, HEAVY_TIMEOUT);
});

describe('ConfirmDialog 的 Tab 只在視窗內循環（#361）', () => {
  /** 不依賴 DOM：攔下 effect，以假按鈕與假 window 驅動鍵盤事件。 */
  async function open(safeCancel: boolean, visible = true) {
    const effects: Array<() => (() => void) | undefined> = [];
    const focused: string[] = [];
    const listeners = new Set<(e: unknown) => void>();
    const buttons = ['confirm', 'cancel'].map((name) => ({ focus: () => void focused.push(name), checkVisibility: () => visible }));
    const selectors: string[] = [];
    vi.resetModules();
    vi.doMock('react', async (load) => ({
      ...(await load<typeof import('react')>()),
      useEffect: (fn: () => (() => void) | undefined) => void effects.push(fn),
      useRef: () => ({ current: { querySelectorAll: (q: string) => (selectors.push(q), buttons) } }),
    }));
    vi.stubGlobal('window', {
      addEventListener: (_t: string, fn: (e: unknown) => void) => void listeners.add(fn),
      removeEventListener: (_t: string, fn: (e: unknown) => void) => void listeners.delete(fn),
    });
    const { ConfirmDialog } = await import('../src/components/r1-ui');
    const onCancel = vi.fn();
    ConfirmDialog({ testId: 't', message: 'm', confirmLabel: 'y', cancelLabel: 'n', onConfirm: () => undefined, onCancel, safeCancel });
    const cleanups = effects.map((fn) => fn());
    const press = (key: string, target: unknown, shiftKey = false) => {
      const preventDefault = vi.fn();
      for (const fn of listeners) fn({ key, shiftKey, target, preventDefault });
      return preventDefault.mock.calls.length > 0;
    };
    const close = () => {
      for (const c of cleanups) c?.();
      vi.doUnmock('react');
      vi.unstubAllGlobals();
    };
    return { press, close, focused, listeners, buttons, selectors, onCancel };
  }

  it.each([false, true])('safeCancel=%s：Tab 與 Shift+Tab 在按鈕間循環，背景焦點拉回視窗；關閉後不留監聽', async (safeCancel) => {
    const d = await open(safeCancel);
    const [confirm, cancel] = d.buttons;
    expect([d.press('Tab', confirm), d.press('Tab', cancel), d.press('Tab', confirm, true), d.press('Tab', cancel, true), d.press('Tab', {}), d.press('Tab', {}, true)]).toEqual(Array(6).fill(true));
    expect(d.focused).toEqual(['cancel', 'confirm', 'cancel', 'confirm', 'confirm', 'cancel']);
    expect(d.selectors).toContain('button:enabled');
    expect(d.press('Enter', confirm)).toBe(false);
    d.press('Escape', confirm);
    expect(d.onCancel).toHaveBeenCalledTimes(safeCancel ? 1 : 0);
    d.close();
    expect(d.listeners.size).toBe(0);
  });

  it('視窗被收合看不見時不攔截 Tab', async () => {
    const d = await open(false, false);
    expect(d.press('Tab', {})).toBe(false);
    d.close();
  });
});
