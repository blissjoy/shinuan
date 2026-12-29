/**
 * #212 PR-3 段 B：Android App 層 R1 純 TS 邏輯（時鐘樣本、live seed、重入、存檔進行中不得再派發、
 * 啟動決策 bootR1、測試工具旗標、deep link、read 區段、來源守門）。純 Node，不涉及 React Native。
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  ADOPTION_SESSION_STORAGE_KEY,
  createInitialFlowState,
  getSelectableParentPairs,
  parseSessionRecord,
  serializeSessionRecord,
  type AdoptionSessionStore,
  type FlowState,
} from '@shinuan/adoption-flow';
import { describe, expect, it } from 'vitest';
import appearanceCompatibility from '../../../content/genetics/appearance-compatibility.v1.json';
import breeds from '../../../content/genetics/breeds.v1.json';
import presetParents from '../../../content/genetics/preset-parents.v1.json';
import traits from '../../../content/traits/traits.v1.json';
import foodCatalog from '../../../content/products/food-catalog.v1.json';
import { bootR1, submitPlan } from '../src/app/flow-driver';
import { buildLiveSource, layerKeysFromFileNames } from '../src/boot/live-source';
import { TEST_TOOLS_DISABLED, handleDeepLink, type DeepLinkActions } from '../src/debug/deeplink-handler';
import { buildR1ReadSection } from '../src/perf/read-payload';
import { composeClockSample, createClockSampler } from '../src/platform/clock';
import { seedButtonsEnabled, selectDiagnosticSeed } from '../src/platform/diagnostic-seed';
import { installStructuredCloneFallback } from '../src/platform/globals';
import { createAsyncStorageSessionStore, instrumentSessionStore, type KeyValueStorage } from '../src/platform/session-store';
import { testToolsAllowed } from '../src/platform/test-tools';
import {
  ABANDON_CONFIRM_TEXT,
  FIXTURE_SEED_OPTIONS,
  MAX_SEED_LENGTH,
  TEST_MODE_BANNER_TEXT,
  buildClockSample,
  checkSpecifiedSeed,
  createFlowDriver,
  createSeedProvider,
  remainingLittersText,
  timezoneOffsetMinutesFromJs,
  withClock,
} from '../src/view-model/r1';
import { birthNeedsAbandonConfirm } from '../src/view-model/abandon-confirm';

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
  failLoad = false;
  saves = 0;
  releaseSave: (() => void) | null = null;
  holdSave = false;
  async load(): Promise<string | null> {
    if (this.failLoad) throw new Error('io');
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
  it('composeClockSample：有 bootId 帶單調時鐘，缺／空 bootId 為 null', () => {
    expect(composeClockSample({ wallMs: 5, elapsedMs: 9, bootId: 'b1' }, 480)).toEqual({
      wallMs: 5,
      timezoneOffsetMinutes: 480,
      monotonic: { bootId: 'b1', elapsedMs: 9 },
    });
    expect(composeClockSample({ wallMs: 5, elapsedMs: 9, bootId: null }, 0).monotonic).toBeNull();
    expect(composeClockSample({ wallMs: 5, elapsedMs: 9, bootId: '' }, 0).monotonic).toBeNull();
  });
  it('createClockSampler 以假原生模組取樣；原生失敗時拒絕', async () => {
    const ok = createClockSampler(
      () => ({ sample: async () => ({ wallMs: 7, elapsedMs: 3, bootId: 'x' }) }),
      () => -480,
    );
    expect(await ok()).toEqual({ wallMs: 7, timezoneOffsetMinutes: 480, monotonic: { bootId: 'x', elapsedMs: 3 } });
    const bad = createClockSampler(
      () => ({ sample: async () => Promise.reject(new Error('boom')) }),
      () => 0,
    );
    await expect(bad()).rejects.toThrow('boom');
  });
});

describe('測試工具旗標（AC-9a）', () => {
  it('旗標只取自原生常數 testToolsEnabled === true；缺值或例外一律 false', () => {
    expect(testToolsAllowed(() => ({ sample: async () => ({ wallMs: 0, elapsedMs: 0, bootId: null }), testToolsEnabled: true }))).toBe(true);
    expect(testToolsAllowed(() => ({ sample: async () => ({ wallMs: 0, elapsedMs: 0, bootId: null }), testToolsEnabled: false }))).toBe(false);
    expect(testToolsAllowed(() => ({ sample: async () => ({ wallMs: 0, elapsedMs: 0, bootId: null }) }))).toBe(false);
    expect(
      testToolsAllowed(() => {
        throw new Error('no module');
      }),
    ).toBe(false);
  });
  it('旗標 false 時 r1-test-mode／r1-clear 回 TEST_TOOLS_DISABLED 且不呼叫動作', async () => {
    const calls: string[] = [];
    const actions = {
      r1TestMode: async () => (calls.push('mode'), { ok: true as const }),
      r1Clear: async () => (calls.push('clear'), { ok: true as const }),
      r1Status: async () => (calls.push('status'), { ok: true as const }),
    } as unknown as DeepLinkActions;
    const r1 = await handleDeepLink({ cmd: 'r1-test-mode', params: { value: 'on' } }, actions, () => undefined, { testToolsEnabled: false });
    const r2 = await handleDeepLink({ cmd: 'r1-clear', params: {} }, actions, () => undefined);
    expect(r1).toEqual({ ok: false, error: TEST_TOOLS_DISABLED });
    expect(r2).toEqual({ ok: false, error: TEST_TOOLS_DISABLED });
    expect(calls).toEqual([]);
    // r1-status 為唯讀，不受旗標限制
    expect((await handleDeepLink({ cmd: 'r1-status', params: {} }, actions, () => undefined, { testToolsEnabled: false })).ok).toBe(true);
    // 旗標 true 才放行；缺 value 參數視為錯誤
    expect((await handleDeepLink({ cmd: 'r1-test-mode', params: { value: 'on' } }, actions, () => undefined, { testToolsEnabled: true })).ok).toBe(true);
    expect((await handleDeepLink({ cmd: 'r1-test-mode', params: {} }, actions, () => undefined, { testToolsEnabled: true })).ok).toBe(false);
    expect((await handleDeepLink({ cmd: 'r1-clear', params: {} }, actions, () => undefined, { testToolsEnabled: true })).ok).toBe(true);
  });
});

describe('live seed 與指定 seed', () => {
  it('格式 live-<wallMs 36 進位>-<序號>，序號遞增、長度 ≤ 64', () => {
    const p = createSeedProvider();
    p.setWallMs(1_700_000_000_000);
    const a = p.next();
    expect(a).toBe(`live-${(1_700_000_000_000).toString(36)}-1`);
    expect(p.next()).toBe(`live-${(1_700_000_000_000).toString(36)}-2`);
    expect(a.length).toBeLessThanOrEqual(MAX_SEED_LENGTH);
  });
  it('指定 seed：空字串與 65 字元拒絕，1 與 64 字元合格', () => {
    expect(checkSpecifiedSeed('')).not.toBeNull();
    expect(checkSpecifiedSeed('x'.repeat(65))).not.toBeNull();
    expect(checkSpecifiedSeed('x')).toBeNull();
    expect(checkSpecifiedSeed('x'.repeat(64))).toBeNull();
  });
  it('診斷面板固定 seed 清單共 20 組', () => {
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
  it('PO 核准原文（AC-7h／AC-7i）', () => {
    expect(ABANDON_CONFIRM_TEXT).toBe('此胎貓咪將由其他玩家領養，確定要尋找下一段緣份嗎？');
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

describe('AsyncStorage 儲存包裝', () => {
  it('以固定鍵讀、寫、清；計時包裝不改變成功與失敗語意', async () => {
    const mem = new Map<string, string>();
    const kv: KeyValueStorage = {
      getItem: async (k) => mem.get(k) ?? null,
      setItem: async (k, v) => void mem.set(k, v),
      removeItem: async (k) => void mem.delete(k),
    };
    const store = createAsyncStorageSessionStore(() => kv);
    const seen: Array<[string, boolean]> = [];
    const timed = instrumentSessionStore(store, () => 0, {
      onLoad: (_ms, ok) => seen.push(['load', ok]),
      onSave: (_ms, ok) => seen.push(['save', ok]),
    });
    expect(await timed.load()).toBeNull();
    await timed.save('abc');
    expect(mem.get(ADOPTION_SESSION_STORAGE_KEY)).toBe('abc');
    expect(await timed.load()).toBe('abc');
    await timed.clear();
    expect(mem.size).toBe(0);
    const failing = instrumentSessionStore(
      createAsyncStorageSessionStore(() => ({ ...kv, setItem: async () => Promise.reject(new Error('full')) })),
      () => 0,
      { onSave: (_ms, ok) => seen.push(['save', ok]) },
    );
    await expect(failing.save('x')).rejects.toThrow('full');
    expect(seen).toEqual([
      ['load', true],
      ['save', true],
      ['load', true],
      ['save', false],
    ]);
  });
});

describe('structuredClone 補丁', () => {
  it('缺少時補上 JSON 複製；已有原生實作時不覆蓋', () => {
    const target: { structuredClone?: unknown } = {};
    expect(installStructuredCloneFallback(target)).toBe(true);
    const clone = target.structuredClone as <T>(v: T) => T;
    const src = { a: [1, { b: 2 }] };
    const out = clone(src);
    expect(out).toEqual(src);
    expect(out).not.toBe(src);
    const native = () => 1;
    const t2 = { structuredClone: native };
    expect(installStructuredCloneFallback(t2)).toBe(false);
    expect(t2.structuredClone).toBe(native);
  });
});

describe('createFlowDriver（AC-19：存檔進行中不得再派發）', () => {
  it('動作成功即先存檔；回傳 done', async () => {
    const store = new MemoryStore();
    const driver = makeDriver(store);
    const out = await driver.submit(freshFlow(), [SELECT, { type: 'CONFIRM_PAIRING' }]);
    expect(out.kind).toBe('done');
    if (out.kind === 'done' && out.result.ok) expect(out.result.state.step).toBe('LITTER_RESULT');
    expect(store.saves).toBeGreaterThan(0);
    expect(driver.isBusy()).toBe(false);
  });

  it('存檔進行中再呼叫回 busy（不排隊），完成後釋放', async () => {
    const store = new MemoryStore();
    const driver = makeDriver(store);
    store.holdSave = true;
    const first = driver.submit(freshFlow(), [SELECT, { type: 'CONFIRM_PAIRING' }]);
    expect(driver.isBusy()).toBe(true);
    expect(await driver.submit(freshFlow(), [SELECT])).toEqual({ kind: 'busy' });
    expect(await submitPlan(driver, freshFlow(), [() => [SELECT]])).toEqual({ kind: 'busy' });
    store.holdSave = false;
    store.releaseSave?.();
    expect((await first).kind).toBe('done');
    expect(driver.isBusy()).toBe(false);
    expect((await driver.submit(freshFlow(), [SELECT])).kind).toBe('done');
  });

  it('存檔失敗（AC-7g）：回 SESSION_PERSIST_FAILED、state 為派發前、並釋放 busy', async () => {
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
    const driver = makeDriver(new MemoryStore());
    const out = await driver.submit(freshFlow(), [SELECT, { type: 'CONFIRM_PAIRING', litterSeed: 'x'.repeat(65) }]);
    expect(out.kind).toBe('seed-invalid');
    expect(driver.isBusy()).toBe(false);
  });

  it('submitPlan 多階段：第一階段失敗即停止，不執行後續階段', async () => {
    const store = new MemoryStore();
    const driver = makeDriver(store);
    store.failSave = true;
    let second = false;
    const out = await submitPlan(driver, freshFlow(), [
      () => [SELECT, { type: 'CONFIRM_PAIRING' }],
      () => {
        second = true;
        return [{ type: 'BACK' }];
      },
    ]);
    expect(out.kind).toBe('done');
    expect(second).toBe(false);
  });

  it('連續生胎（重負載）不會洩漏 busy', async () => {
    const driver = makeDriver(new MemoryStore());
    let flow = freshFlow();
    for (let i = 0; i < 3; i += 1) {
      const out = await driver.submit(flow, [SELECT, { type: 'CONFIRM_PAIRING', abandonCurrentLitter: true }]);
      expect(out.kind).toBe('done');
      if (out.kind === 'done' && out.result.ok) flow = out.result.state;
      expect(driver.isBusy()).toBe(false);
    }
  }, HEAVY_TIMEOUT);
});

describe('bootR1 啟動決策（AC-16）', () => {
  it('無紀錄：new-player 並寫入初始紀錄', async () => {
    const store = new MemoryStore();
    const r = await bootR1({ source, store, clock: CLOCK, testToolsAllowed: false });
    expect(r.kind).toBe('ready');
    if (r.kind !== 'ready') return;
    expect(r.sessionLoad).toBe('new-player');
    expect(r.corruptReason).toBeNull();
    expect(store.text).not.toBeNull();
  });
  it('已有紀錄：restored，內容相同則不重寫', async () => {
    const store = new MemoryStore();
    await bootR1({ source, store, clock: CLOCK, testToolsAllowed: false });
    const saves = store.saves;
    const r = await bootR1({ source, store, clock: CLOCK, testToolsAllowed: false });
    expect(r.kind === 'ready' && r.sessionLoad).toBe('restored');
    expect(store.saves).toBe(saves);
    const parsed = parseSessionRecord(store.text as string, { testToolsAllowed: false });
    expect(parsed.ok && serializeSessionRecord(parsed.record)).toBe(store.text);
  });
  it('損壞紀錄：測試工具允許時保留原文（holdWrite）；不允許時以新玩家覆寫', async () => {
    const a = new MemoryStore();
    a.text = '{not json';
    const ra = await bootR1({ source, store: a, clock: CLOCK, testToolsAllowed: true });
    expect(ra.kind === 'ready' && ra.sessionLoad).toBe('corrupt');
    expect(ra.kind === 'ready' && ra.holdWrite).toBe(true);
    expect(a.text).toBe('{not json');
    const b = new MemoryStore();
    b.text = '{not json';
    const rb = await bootR1({ source, store: b, clock: CLOCK, testToolsAllowed: false });
    expect(rb.kind === 'ready' && rb.holdWrite).toBe(false);
    expect(b.text).not.toBe('{not json');
  });
  it('讀取拋錯：load-failed（不當成新玩家、不寫入）', async () => {
    const store = new MemoryStore();
    store.failLoad = true;
    const r = await bootR1({ source, store, clock: CLOCK, testToolsAllowed: false });
    expect(r.kind).toBe('load-failed');
    expect(store.saves).toBe(0);
  });
  it('紀錄文字往返一致（AC-11）', async () => {
    const store = new MemoryStore();
    const driver = makeDriver(store);
    await driver.submit(freshFlow(), [SELECT, { type: 'CONFIRM_PAIRING' }]);
    const parsed = parseSessionRecord(store.text as string, { testToolsAllowed: false });
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(serializeSessionRecord(parsed.record)).toBe(store.text);
  });
});

describe('read 的 r1 區段（長度受限）', () => {
  it('數值取一位小數、null 保持 null、只含有界欄位', () => {
    const s = buildR1ReadSection({
      sessionLoad: 'restored',
      sessionSaveCount: 3,
      sessionSaveLastMs: null,
      clockSampleLastMs: 0.04,
      litterLastMs: 99.99,
    }) as { clockSample: { lastMs: number }; sessionSave: { lastMs: null } };
    expect(s.clockSample.lastMs).toBe(0);
    expect(buildR1ReadSection({ sessionLoad: null, sessionSaveCount: 1e9, sessionSaveLastMs: 1e9, clockSampleLastMs: null, litterLastMs: 12.345 })).toEqual({ sessionLoad: null, sessionSave: { count: 9999, lastMs: 99999.9 }, clockSample: { lastMs: null }, litterLastMs: 12.3 });
    expect(s.sessionSave.lastMs).toBeNull();
    expect(Object.keys(s)).toEqual(['sessionLoad', 'sessionSave', 'clockSample', 'litterLastMs']);
  });
});

describe('來源守門（AC-18／AC-22）', () => {
  const srcDir = join(import.meta.dirname, '..', 'src');
  const files: string[] = [];
  const walk = (d: string): void => {
    for (const n of readdirSync(d)) {
      const p = join(d, n);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(ts|tsx)$/.test(n)) files.push(p);
    }
  };
  walk(srcDir);
  const rel = (p: string): string => relative(srcDir, p).replaceAll('\\', '/');
  const text = (p: string): string => readFileSync(p, 'utf8');

  it('async-storage 只出現在 platform/session-store.ts', () => {
    const hits = files.filter((p) => text(p).includes('async-storage')).map(rel);
    expect(hits).toEqual(['platform/session-store.ts']);
  });
  it('src 不載入 FIXTURE-CORE，也不以相對路徑引用 packages/*/src', () => {
    for (const p of files) {
      const t = text(p);
      expect(t, rel(p)).not.toMatch(/fixture-core/);
      expect(t, rel(p)).not.toMatch(/\.\.\/packages\/[^'"]*\/src/);
    }
  });
  it('config-loader 只用 /pure 入口', () => {
    for (const p of files) {
      for (const m of text(p).matchAll(/from\s+'(@shinuan\/config-loader[^']*)'/g)) {
        expect(m[1], rel(p)).toBe('@shinuan/config-loader/pure');
      }
    }
  });
  it('boot/live-source.ts 與 view-model/r1.ts 不依賴 react-native（可在 Node 載入）', () => {
    expect(text(join(srcDir, 'boot', 'live-source.ts'))).not.toMatch(/react-native/);
    expect(text(join(srcDir, 'view-model', 'r1.ts'))).not.toMatch(/react-native/);
  });
  it('#408：診斷面板、資料來源標籤、開發頁尾只在測試工具旗標開啟時渲染', () => {
    const app = text(join(srcDir, 'App.tsx')).replace(/\r\n/g, '\n');
    expect(app.match(/<DiagnosticsPanel\b/g)).toHaveLength(1);
    expect(app).toMatch(/\{allowed \? \(\s+<DiagnosticsPanel\b/);
    expect(app).toContain('const dataSourceLabel = allowed ? flow.dataSource : null;');
    for (const bar of ['TopBar', 'PageFooter']) {
      expect(app.match(new RegExp(`<${bar} [^\\n]*`, 'g'))?.every((l) => l.includes('dataSource={dataSourceLabel}')), bar).toBe(true);
    }
    expect(app).toContain('{allowed ? <Text style={styles.footer}>');
    const ui = text(join(srcDir, 'screens', 'ui.tsx'));
    expect(ui).toContain('{props.dataSource === null ? null : <Chip label={props.dataSource}');
    expect(ui).toContain('if (props.dataSource === null) return null;');
  });

  it('App 不使用 __DEV__ 判斷測試工具', () => {
    const code = text(join(srcDir, 'App.tsx'))
      .split('\n')
      .filter((l) => !/^\s*(\/\/|\/?\*)/.test(l))
      .join('\n');
    expect(code).not.toMatch(/__DEV__/);
  });
});

describe('診斷面板 seed 按鈕（D27：只記住 seed，放棄確認留到按「誕生」）', () => {
  it('有待領養胎回到配對預覽後切換 seed：不重建、不放棄、不扣額度、不寫檔；按誕生才需確認', async () => {
    const store = new MemoryStore();
    const driver = makeDriver(store);
    const born = await driver.submit(freshFlow(), [SELECT, { type: 'CONFIRM_PAIRING' }]);
    expect(born.kind === 'done' && born.result.ok).toBe(true);
    if (born.kind !== 'done' || !born.result.ok) return;
    const back = await driver.submit(born.result.state, [{ type: 'BACK' }]);
    expect(back.kind === 'done' && back.result.ok).toBe(true);
    if (back.kind !== 'done' || !back.result.ok) return;
    const flow = back.result.state;
    expect(flow.step).toBe('CONFIRM_PAIRING');
    const pendingSeed = flow.litter?.litterSeed;
    const savedText = store.text;
    const savesBefore = store.saves;
    const remainingBefore = flow.session?.record.dailyLimits;

    const sel = selectDiagnosticSeed('vs-core-007', true, flow.step);
    expect(sel).toEqual({ ok: true, seed: 'vs-core-007' });
    // 切換 seed 只是記住：流程狀態、存檔文字、存檔次數、額度均不變。
    expect(store.text).toBe(savedText);
    expect(store.saves).toBe(savesBefore);
    expect(flow.session?.record.dailyLimits).toEqual(remainingBefore);
    expect(flow.litter?.litterSeed).toBe(pendingSeed);
    // 按「誕生」不再有放棄確認；birthNeedsAbandonConfirm 仍由 rebuild（deep link 重走）使用。
    expect(birthNeedsAbandonConfirm(flow, 'vs-core-007')).toBe(true);
    expect(birthNeedsAbandonConfirm(flow, '')).toBe(false);
  }, HEAVY_TIMEOUT);

  it('測試工具旗標 false（正式版）：seed 按鈕一律停用，且不接受選取', () => {
    expect(seedButtonsEnabled(false, 'SELECT_PARENTS')).toBe(false);
    expect(seedButtonsEnabled(false, 'CONFIRM_PAIRING')).toBe(false);
    expect(selectDiagnosticSeed('vs-core-001', false, 'CONFIRM_PAIRING').ok).toBe(false);
    expect(selectDiagnosticSeed('', false, 'SELECT_PARENTS').ok).toBe(false);
  });

  it('旗標開啟：只有選父母／配對確認步驟可按，其餘步驟停用', () => {
    expect(seedButtonsEnabled(true, 'SELECT_PARENTS')).toBe(true);
    expect(seedButtonsEnabled(true, 'CONFIRM_PAIRING')).toBe(true);
    for (const step of ['LITTER_RESULT', 'VIEW_KITTEN', 'NAMING', 'ADOPTED']) expect(seedButtonsEnabled(true, step)).toBe(false);
  });

  it('「自動（live）」可從固定 seed 回到 live；不合格 seed 被拒絕', () => {
    expect(selectDiagnosticSeed('vs-core-003', true, 'CONFIRM_PAIRING')).toEqual({ ok: true, seed: 'vs-core-003' });
    expect(selectDiagnosticSeed('', true, 'CONFIRM_PAIRING')).toEqual({ ok: true, seed: '' });
    expect(selectDiagnosticSeed('x'.repeat(65), true, 'CONFIRM_PAIRING').ok).toBe(false);
  });
});
