/**
 * 網頁舞台回報「可用側走」（#292 B4-D4b）：實際掛載 RiveStage 元件，只把取圖與 Rive 舞台換成替身。
 * 開發自測不等於獨立 QA 驗收。
 */
import { createRequire } from 'node:module';
import type { KittenView } from '@shinuan/adoption-flow';
import { ALL_STAGE_SLOT_NAMES, SIDE_SLOT_NAMES } from '@shinuan/cat-compositor';
import type { SideWalkView } from '@shinuan/cat-rive-bridge';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Stage = ReturnType<typeof fakeStage>;

const io = vi.hoisted(() => ({
  names: [] as string[],
  still: null as string | null,
  mount: (async () => undefined) as (names: string[]) => Promise<unknown>,
  /** 等級 1、2 的取圖結果；null＝沿用預設。 */
  fat: null as null | ((level: number) => Promise<unknown>),
  motionError: (() => undefined) as (message: string) => void,
}));

vi.mock('../src/compositing/compose-service', () => ({
  peekCardImageUrl: () => io.still,
  getStageImages: async (_kitten: unknown, _side: unknown, level = 0) =>
    level > 0 && io.fat ? io.fat(level) : { slots: io.names.map((slot) => ({ slot })), faceSlots: [], sideSlots: [], sideReady: false },
}));
vi.mock('../src/rive-stage/stage-controller', () => ({
  StageError: class extends Error {},
  mountCatStage: ({ slots }: { slots: { slot: string }[] }) => io.mount(slots.map((s) => s.slot)),
}));
vi.mock('../src/rive-stage/life-motion-timer', () => ({
  startLifeMotion: (_stage: unknown, onError: (message: string) => void) => {
    io.motionError = onError;
    return () => undefined;
  },
}));

// 路徑不寫成字面常數：RiveStage 用到瀏覽器型別，不納入 tests 的型別檢查範圍（由網頁套件自己檢查）。
const STAGE_PATH: string = '../src/rive-stage/RiveStage';
const { RiveStage, openSideReadyGate, sideWalkAllowed } = await import(STAGE_PATH);
const webRequire = createRequire(new URL('../package.json', import.meta.url));
const { act, createElement, createRef } = await import('react');
const { createRoot } = webRequire('react-dom/client');

const FRONT = [...ALL_STAGE_SLOT_NAMES] as string[];
const ALL = [...FRONT, ...SIDE_SLOT_NAMES] as string[];
const VIEW: SideWalkView = { localMotionIndex: 8, turnDir: 1, sideWalkSpeed: 1 };
const cat = (kittenId: string): KittenView => ({ kitten: { kittenId, genetics: { appearance: { body: 'standard' } } } }) as never as KittenView;
const slotsOf = (names: readonly string[]) => names.map((slot) => ({ slot }));

function fakeStage() {
  return {
    contractOk: true,
    diagnostics: { slotInjection: { slots: [] }, artboard: null, stateMachineFound: true, runtime: { version: 'test' } },
    readInputs: () => ({}),
    resizeToCanvas: () => undefined,
    idleCheck: () => ({ coreAnimIndex: 0, isIdle: true }),
    dispose: vi.fn(),
    setSideWalk: vi.fn((_view: SideWalkView | null) => undefined),
    replaceSlots: vi.fn(async (_slots: readonly { slot: string; level: number }[], _isCurrent: () => boolean) => true),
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

/** 只有 React 掛載所需功能的最小 DOM 節點。 */
class FakeNode {
  nodeType = 1;
  namespaceURI = 'http://www.w3.org/1999/xhtml';
  style = {};
  parentNode: FakeNode | null = null;
  childNodes: FakeNode[] = [];
  textContent = '';
  nodeName: string;
  tagName: string;
  ownerDocument: unknown;
  constructor(tag: string, doc: unknown) {
    this.nodeName = this.tagName = tag.toUpperCase();
    this.ownerDocument = doc;
  }
  get firstChild(): FakeNode | null { return this.childNodes[0] ?? null; }
  get lastChild(): FakeNode | null { return this.childNodes.at(-1) ?? null; }
  addEventListener(): void {}
  removeEventListener(): void {}
  setAttribute(): void {}
  removeAttribute(): void {}
  appendChild(node: FakeNode): FakeNode { return this.insertBefore(node, null); }
  insertBefore(node: FakeNode, before: FakeNode | null): FakeNode {
    node.parentNode?.removeChild(node);
    this.childNodes.splice(before === null ? this.childNodes.length : this.childNodes.indexOf(before), 0, node);
    node.parentNode = this;
    return node;
  }
  removeChild(node: FakeNode): FakeNode {
    this.childNodes = this.childNodes.filter((n) => n !== node);
    node.parentNode = null;
    return node;
  }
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

describe('RiveStage 回報', () => {
  let root: { render(node: unknown): void; unmount(): void };
  let ready: boolean;
  let reports: boolean[];
  let fakeDoc: unknown;
  let ref: { current: { setSideWalk(view: SideWalkView | null): Promise<true | null> } | null };
  const onSideReady = (value: boolean): void => {
    ready = value;
    reports.push(value);
  };
  const render = (names: string[], kitten: KittenView = cat('a'), extra: object = {}): Promise<void> => {
    io.names = names;
    return act(async () => root.render(createElement(RiveStage, { kitten, stageRef: ref, onSideReady, ...extra })));
  };

  beforeEach(() => {
    const doc: Record<string, unknown> = { nodeType: 9, activeElement: null, addEventListener() {}, removeEventListener() {} };
    doc.createElement = (tag: string) => new FakeNode(tag, doc);
    doc.createTextNode = (text: string) => Object.assign(new FakeNode('#text', doc), { nodeType: 3, nodeValue: text });
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    fakeDoc = doc;
    vi.stubGlobal('document', doc);
    vi.stubGlobal('window', { HTMLIFrameElement: class {}, document: doc, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} });
    root = createRoot(new FakeNode('div', doc));
    ready = false;
    reports = [];
    ref = createRef() as typeof ref;
    io.mount = async () => fakeStage();
    io.still = null;
    io.fat = null;
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    vi.unstubAllGlobals();
  });

  it.each([['有', 'blob:still'], ['沒有', null]])('%s靜態圖：就緒前藏住畫布、不顯示文字，就緒時一起換', async (_n, still) => {
    const pending = deferred<ReturnType<typeof fakeStage>>();
    io.mount = () => pending.promise;
    io.still = still;
    io.names = ALL;
    const host = new FakeNode('div', fakeDoc);
    const own = createRoot(host);
    await act(async () => own.render(createElement(RiveStage, { kitten: cat('a') })));
    const nodes = (): FakeNode[] => host.childNodes[0]!.childNodes;
    const tags = (): string[] => nodes().map((n) => n.tagName);
    const opacity = (): unknown => (nodes()[0]!.style as { opacity?: unknown }).opacity;
    expect(tags()).toEqual(still === null ? ['CANVAS'] : ['CANVAS', 'IMG']);
    expect(String(opacity())).toBe('0');
    await act(async () => pending.resolve(fakeStage()));
    expect(tags()).toEqual(['CANVAS']);
    expect(opacity()).toBe('');
    await act(async () => own.unmount());
  });

  it('有完整側面圖：先回報 true，才通知舞台就緒', async () => {
    const seen: boolean[] = [];
    await render(ALL, cat('a'), { onReady: () => seen.push(ready) });
    expect(seen).toEqual([true]);
    expect(reports).toEqual([false, true]);
  });

  it('只有正面圖：回報 false，側走不寫入，null 照常寫入', async () => {
    const stage = fakeStage();
    io.mount = async () => stage;
    await render(FRONT);
    expect(ready).toBe(false);
    expect(await ref.current!.setSideWalk(VIEW)).toBeNull();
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
    await render(ALL);
    expect(calls).toEqual([ALL.length, FRONT.length]);
    expect(reports).not.toContain(true);
    await ref.current!.setSideWalk(VIEW);
    expect(stage.setSideWalk).not.toHaveBeenCalled();
  });

  it('有側面圖時照常寫入側走', async () => {
    const stage = fakeStage();
    io.mount = async () => stage;
    await render(ALL);
    expect(await ref.current!.setSideWalk(VIEW)).toBe(true);
    expect(stage.setSideWalk.mock.calls).toEqual([[VIEW]]);
  });

  it.each([['換貓', 'b'], ['同一隻貓重新掛載', 'a']])('%s：立即回到 false，新舞台掛好才再回報', async (_n, id) => {
    await render(ALL);
    expect(ready).toBe(true);
    const next = deferred<Stage>();
    io.mount = () => next.promise;
    await render(ALL, cat(id));
    expect(ready).toBe(false);
    await act(async () => next.resolve(fakeStage()));
    expect(ready).toBe(true);
  });

  it('卸載：立即回到 false', async () => {
    await render(ALL);
    await act(async () => root.render(null));
    expect(ready).toBe(false);
  });

  it.each(['完成', '失敗'])('舊掛載晚到才%s：不改寫新狀態', async (how) => {
    const old = deferred<Stage>();
    io.mount = () => old.promise;
    await render(ALL, cat('a'));
    io.mount = async () => fakeStage();
    await render(how === '完成' ? FRONT : ALL, cat('b'));
    const before = [...reports];
    expect(ready).toBe(how === '失敗');
    await act(async () => (how === '完成' ? old.resolve(fakeStage()) : old.reject(new Error('late'))));
    expect(reports).toEqual(before);
  });

  it('重新掛載失敗：維持 false', async () => {
    await render(ALL);
    expect(ready).toBe(true);
    io.mount = async () => {
      throw new Error('rive-load');
    };
    await render(ALL, cat('b'));
    expect(ready).toBe(false);
  });

  it('通知就緒的途中出錯：回到 false', async () => {
    await render(ALL, cat('a'), { onReady: () => { throw new Error('ready handler'); } });
    expect(reports).toEqual([false, true, false]);
  });

  describe('執行中體型等級改變', () => {
    const A = cat('a');
    const images = (level: number, sideReady = true) => ({
      slots: ['slot_body_torso', 'slot_head'].map((slot) => ({ slot, level })),
      faceSlots: [],
      sideSlots: [{ slot: 'slot_side_torso', level }],
      sideReady,
    });
    const open = async () => {
      const stage = fakeStage();
      const mounts = vi.fn(async () => stage);
      io.mount = mounts;
      await render(ALL, A, { bodyLevel: 0 });
      return { stage, mounts };
    };
    const levels = (stage: Stage) => stage.replaceSlots.mock.calls.map(([slots]) => slots.map((s) => `${s.slot}:${s.level}`));

    it('只換會隨等級改變的圖，舞台不重建', async () => {
      const { stage, mounts } = await open();
      io.fat = async (level) => images(level);
      await render(ALL, A, { bodyLevel: 1 });
      expect(levels(stage)).toEqual([['slot_body_torso:1', 'slot_side_torso:1']]);
      await render(ALL, A, { bodyLevel: 1 });
      expect(stage.replaceSlots).toHaveBeenCalledTimes(1);
      expect([mounts.mock.calls.length, stage.dispose.mock.calls.length]).toEqual([1, 0]);
    });

    it('做圖途中等級又變：只採用最後一次', async () => {
      const { stage } = await open();
      const jobs = { 1: deferred<unknown>(), 2: deferred<unknown>() } as Record<number, ReturnType<typeof deferred<unknown>>>;
      io.fat = (level) => jobs[level]!.promise;
      await render(ALL, A, { bodyLevel: 1 });
      await render(ALL, A, { bodyLevel: 2 });
      await act(async () => jobs[2]!.resolve(images(2)));
      await act(async () => jobs[1]!.resolve(images(1)));
      expect(levels(stage)).toEqual([['slot_body_torso:2', 'slot_side_torso:2']]);
    });

    it.each([
      ['取圖失敗', async () => Promise.reject(new Error('compose'))],
      ['缺側面圖', async (level: number) => images(level, false)],
    ])('%s：續用舊圖、不報錯，等級再變時再試', async (_n, fail) => {
      const { stage, mounts } = await open();
      io.fat = fail;
      await render(ALL, A, { bodyLevel: 1 });
      await render(ALL, A, { bodyLevel: 1 });
      expect(stage.replaceSlots).not.toHaveBeenCalled();
      expect(ready).toBe(true);
      io.fat = async (level) => images(level);
      await render(ALL, A, { bodyLevel: 2 });
      expect(levels(stage)).toEqual([['slot_body_torso:2', 'slot_side_torso:2']]);
      expect(mounts).toHaveBeenCalledTimes(1);
    });
  });

  it('掛好後動畫出錯：回到 false', async () => {
    await render(ALL);
    expect(ready).toBe(true);
    await act(async () => io.motionError('LifeMotion VM: blinkTrigger failed'));
    expect(ready).toBe(false);
  });
});
