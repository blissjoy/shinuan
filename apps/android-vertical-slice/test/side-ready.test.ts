/**
 * 手機舞台回報「可用側走」（#292 B4-D4b）：實際掛載 CatStage 元件，只把原生舞台換成替身。
 * 開發自測不等於獨立 QA 驗收。
 */
import { createRequire } from 'node:module';
import { ALL_STAGE_SLOT_NAMES, FACE_LINE_SLOT_NAMES, SIDE_SLOT_NAMES } from '@shinuan/cat-compositor';
import type { SideWalkView } from '@shinuan/cat-rive-bridge';
import { act, createElement, createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatStageController, CatStageProps } from '../src/rive-stage/CatStage';

type Slots = NonNullable<CatStageProps['slots']>;
type Stage = ReturnType<typeof fakeStage>;

const io = vi.hoisted(() => ({ mount: (async () => undefined) as (names: string[]) => Promise<unknown> }));

vi.mock('react-native', () => ({
  View: () => null,
  StyleSheet: { create: (s: unknown) => s },
  AccessibilityInfo: { isReduceMotionEnabled: async () => false, addEventListener: () => ({ remove() {} }) },
  AppState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
}));
vi.mock('@rive-app/react-native', () => ({ Fit: {}, RiveView: () => null }));
vi.mock('../src/rive-stage/rive-assets', () => ({ loadRivBytes: async () => [] }));
vi.mock('../src/rive-stage/rive-factory', () => ({ riveFactory: {} }));
vi.mock('../src/rive-stage/stage-controller', () => ({
  StageError: class extends Error {},
  mountStage: ({ slots }: { slots: { slot: string }[] }) => io.mount(slots.map((s) => s.slot)),
}));
vi.mock('../src/perf/stage-timing-runtime', () => ({ perfNow: () => 0, STAGE_TIMING: { endStage() {} } }));

const { CatStage, openSideReadyGate, sideWalkAllowed } = await import('../src/rive-stage/CatStage');
const { createRoot } = createRequire(new URL('../../web-vertical-slice/package.json', import.meta.url))('react-dom/client');

const slotsOf = (names: readonly string[]): Slots => names.map((slot) => ({ slot })) as never as Slots;
const FRONT = [...ALL_STAGE_SLOT_NAMES, ...FACE_LINE_SLOT_NAMES] as string[];
const ALL = [...FRONT, ...SIDE_SLOT_NAMES] as string[];
const VIEW: SideWalkView = { localMotionIndex: 8, turnDir: 1, sideWalkSpeed: 1, lift: 0 };

function fakeStage() {
  return {
    setMotionMode: vi.fn(),
    tickMotion: vi.fn(),
    dispose: vi.fn(async () => undefined),
    readState: vi.fn(async () => ({ coreAnimIndex: 0, isSleeping: false })),
    setSideWalk: vi.fn(async (_view: SideWalkView | null) => true),
  };
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('openSideReadyGate', () => {
  const open = () => {
    const seen: boolean[] = [];
    return { seen, gate: openSideReadyGate((value: boolean) => seen.push(value)) };
  };

  it.each([
    ['正面與側面齊全', ALL, true],
    ['只有正面', FRONT, false],
    ['側面缺一張', ALL.slice(0, -1), false],
    ['沒有圖', [], false],
  ])('%s', (_n, names, expected) => {
    const { seen, gate } = open();
    gate.use(slotsOf(names));
    expect(seen).toEqual([false]);
    gate.confirm();
    expect(seen).toEqual([false, expected]);
    expect(gate.ready).toBe(expected);
  });

  it('重試時以最後一次交給舞台的圖為準', () => {
    const { seen, gate } = open();
    gate.use(slotsOf(ALL));
    gate.use(slotsOf(FRONT));
    gate.confirm();
    expect(seen).toEqual([false, false]);
  });

  it('結束後回到 false，之後的呼叫都不再回報', () => {
    const { seen, gate } = open();
    gate.use(slotsOf(ALL));
    gate.confirm();
    gate.end();
    expect(gate.ready).toBe(false);
    gate.confirm();
    gate.end();
    expect(seen).toEqual([false, true, false]);
    expect(gate.ready).toBe(false);
  });

  it('側走只在可用時寫入；離開側面一律可以', () => {
    const { gate } = open();
    gate.use(slotsOf(ALL));
    expect([sideWalkAllowed(null, VIEW), sideWalkAllowed(gate, VIEW)]).toEqual([false, false]);
    gate.confirm();
    expect(sideWalkAllowed(gate, VIEW)).toBe(true);
    gate.end();
    expect(sideWalkAllowed(gate, VIEW)).toBe(false);
    expect([sideWalkAllowed(null, null), sideWalkAllowed(gate, null)]).toEqual([true, true]);
  });
});

describe('CatStage 回報', () => {
  let root: { render(node: unknown): void; unmount(): void };
  let ready: boolean;
  let reports: boolean[];
  let ref: React.RefObject<CatStageController | null>;
  const onSideReady = (value: boolean): void => {
    ready = value;
    reports.push(value);
  };
  const render = (slots: Slots | null, kittenKey = 'a', extra: Partial<CatStageProps> = {}): Promise<void> =>
    act(async () => root.render(createElement(CatStage, { ref, slots, kittenKey, bodyShapeIndex: 0, onSideReady, ...extra })));

  beforeEach(() => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('window', { HTMLIFrameElement: class {}, document: {} });
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    root = createRoot({ nodeType: 1, tagName: 'DIV', addEventListener() {}, ownerDocument: { addEventListener() {} } });
    ready = false;
    reports = [];
    ref = createRef<CatStageController>();
    io.mount = async () => fakeStage();
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('有完整側面圖：先回報 true，才通知舞台就緒', async () => {
    const seen: boolean[] = [];
    await render(slotsOf(ALL), 'a', { onState: (s) => { if (s.justMounted) seen.push(ready); } });
    expect(seen).toEqual([true]);
    expect(reports).toEqual([false, true]);
  });

  it('只有正面圖：回報 false，側走不寫入，null 照常寫入', async () => {
    const stage = fakeStage();
    io.mount = async () => stage;
    await render(slotsOf(FRONT));
    expect(ready).toBe(false);
    expect(await ref.current!.setSideWalk(VIEW)).toBe(false);
    expect(stage.setSideWalk).not.toHaveBeenCalled();
    expect(await ref.current!.setSideWalk(null)).toBe(true);
    expect(stage.setSideWalk.mock.calls).toEqual([[null]]);
  });

  it('含側面圖載入失敗、退回正面：回報 false，側走不寫入', async () => {
    const stage = fakeStage();
    const calls: number[] = [];
    io.mount = async (names) => {
      calls.push(names.length);
      if (names.length > FRONT.length) throw new Error('rive-load');
      return stage;
    };
    await render(slotsOf(ALL));
    expect(calls).toEqual([ALL.length, FRONT.length]);
    expect(reports).not.toContain(true);
    await ref.current!.setSideWalk(VIEW);
    expect(stage.setSideWalk).not.toHaveBeenCalled();
  });

  it('有側面圖時照常寫入側走', async () => {
    const stage = fakeStage();
    io.mount = async () => stage;
    await render(slotsOf(ALL));
    expect(await ref.current!.setSideWalk(VIEW)).toBe(true);
    expect(stage.setSideWalk.mock.calls).toEqual([[VIEW]]);
  });

  it('換貓：立即回到 false，新舞台掛好才再回報', async () => {
    await render(slotsOf(ALL));
    expect(ready).toBe(true);
    const next = deferred<Stage>();
    io.mount = () => next.promise;
    await render(slotsOf(ALL), 'b');
    expect(ready).toBe(false);
    await act(async () => next.resolve(fakeStage()));
    expect(ready).toBe(true);
  });

  it('槽位清空與卸載：立即回到 false', async () => {
    await render(slotsOf(ALL));
    await render(null);
    expect(ready).toBe(false);
    await render(slotsOf(ALL));
    expect(ready).toBe(true);
    await act(async () => root.render(null));
    expect(ready).toBe(false);
  });

  it.each(['完成', '失敗'])('舊掛載晚到才%s：不改寫新狀態', async (how) => {
    const old = deferred<Stage>();
    io.mount = () => old.promise;
    await render(slotsOf(ALL), 'a');
    io.mount = async () => fakeStage();
    await render(slotsOf(how === '完成' ? FRONT : ALL), 'b');
    const before = [...reports];
    expect(ready).toBe(how === '失敗');
    await act(async () => (how === '完成' ? old.resolve(fakeStage()) : old.reject(new Error('late'))));
    expect(reports).toEqual(before);
  });

  it('重新掛載失敗：維持 false', async () => {
    await render(slotsOf(ALL));
    expect(ready).toBe(true);
    io.mount = async () => {
      throw new Error('rive-load');
    };
    await render(slotsOf(ALL));
    expect(ready).toBe(false);
  });

  it('通知就緒的途中出錯：回到 false', async () => {
    await render(slotsOf(ALL), 'a', { onState: (s) => { if (s.justMounted) throw new Error('ready handler'); } });
    expect(reports).toEqual([false, true, false]);
  });

  it('掛好後動畫出錯：回到 false', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
    const stage = fakeStage();
    io.mount = async () => stage;
    await render(slotsOf(ALL));
    expect(ready).toBe(true);
    stage.tickMotion.mockImplementationOnce(() => {
      throw new Error('blinkTrigger failed');
    });
    vi.advanceTimersByTime(50);
    expect(ready).toBe(false);
  });
});
