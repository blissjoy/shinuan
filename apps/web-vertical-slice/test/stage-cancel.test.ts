/**
 * 網頁舞台的取消行為（#394 網頁 QA NB-7）：合成或舞台載入尚未完成時換貓或離開畫面，晚到的舊結果不得生效。
 * 直接執行 `RiveStage.tsx` 的元件函式與載入 effect；React hook、合成服務與舞台控制器以測試替身取代（未安裝 jsdom）。
 * 開發自測不等於獨立 QA 驗收。
 */
import { FACE_LINE_SLOT_NAMES, SIDE_SLOT_NAMES } from '@shinuan/cat-compositor';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** 一個元件實例的 hook 狀態；`writes` 記錄每次 setState 之後的值。 */
interface Host {
  cells: unknown[];
  cursor: number;
  effects: { index: number; run: () => void | (() => void) }[];
  cleanups: Map<number, () => void>;
  writes: unknown[];
}

const react = vi.hoisted(() => ({ host: null as unknown }));

vi.mock('react', () => {
  const host = (): Host => react.host as Host;
  return {
    useRef: (initial: unknown) => {
      const h = host();
      const i = h.cursor++;
      if (!(i in h.cells)) h.cells[i] = { current: initial };
      return h.cells[i];
    },
    useState: (initial: unknown) => {
      const h = host();
      const i = h.cursor++;
      if (!(i in h.cells)) h.cells[i] = typeof initial === 'function' ? (initial as () => unknown)() : initial;
      const set = (next: unknown): void => {
        h.cells[i] = typeof next === 'function' ? (next as (v: unknown) => unknown)(h.cells[i]) : next;
        h.writes.push(h.cells[i]);
      };
      return [h.cells[i], set];
    },
    useEffect: (run: () => void | (() => void), deps: readonly unknown[]) => {
      const h = host();
      const i = h.cursor++;
      const before = h.cells[i] as readonly unknown[] | undefined;
      if (before && deps.every((d, n) => Object.is(d, before[n]))) return;
      h.cells[i] = deps;
      h.effects.push({ index: i, run });
    },
    useImperativeHandle: (ref: { current: unknown } | undefined, create: () => unknown) => {
      const h = host();
      const i = h.cursor++;
      if (!(i in h.cells)) h.cells[i] = create();
      if (ref) ref.current = h.cells[i];
    },
  };
});

interface Deferred {
  resolve(value: unknown): void;
  reject(error: unknown): void;
}

const io = vi.hoisted(() => ({
  composes: [] as (Deferred & { kittenId: string; side: boolean })[],
  mounts: [] as (Deferred & { canvas: unknown; slots: string[] })[],
  motions: [] as unknown[],
}));

vi.mock('../src/compositing/compose-service', () => ({
  peekCardImageUrl: () => null,
  getStageImages: (view: { kitten: { kittenId: string } }, side: { enabled: boolean }) =>
    new Promise((resolve, reject) => {
      io.composes.push({ kittenId: view.kitten.kittenId, side: side.enabled, resolve, reject });
    }),
}));

vi.mock('../src/rive-stage/stage-controller', () => ({
  StageError: class extends Error {},
  mountCatStage: (options: { canvas: unknown; slots: { slot: string }[] }) =>
    new Promise((resolve, reject) => {
      io.mounts.push({ canvas: options.canvas, slots: options.slots.map((s) => s.slot), resolve, reject });
    }),
}));

vi.mock('../src/rive-stage/life-motion-timer', () => ({
  startLifeMotion: (stage: unknown) => {
    io.motions.push(stage);
    return () => undefined;
  },
}));

// 路徑不寫成字面常數：元件用到瀏覽器型別，不納入 tests 的型別檢查範圍（由網頁套件自己檢查）。
const STAGE_PATH: string = '../src/rive-stage/RiveStage';
const DEBUG_PATH: string = '../src/debug/vs-debug';
const { RiveStage, SIDE_FALLBACK_LOG } = await import(STAGE_PATH);
const { VS_DEBUG } = await import(DEBUG_PATH);

const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

const cat = (kittenId: string) => ({ kitten: { kittenId, genetics: { appearance: { body: 'normal' } } }, placeholderWarnings: [] });

const FRONT = 'slot_front';
const IMAGES = { slots: [{ slot: FRONT }], faceSlots: FACE_LINE_SLOT_NAMES.map((slot) => ({ slot })), sideSlots: SIDE_SLOT_NAMES.map((slot) => ({ slot })) };
const FRONT_ALL = [FRONT, ...FACE_LINE_SLOT_NAMES] as string[];
const ALL = [...FRONT_ALL, ...SIDE_SLOT_NAMES] as string[];

const fakeStage = () => ({
  dispose: vi.fn(),
  resizeToCanvas: vi.fn(),
  idleCheck: () => ({ coreAnimIndex: 0, isIdle: true }),
  diagnostics: { slotInjection: { slots: [] }, artboard: 'cat', stateMachineFound: true, runtime: { version: 'test' } },
  contractOk: true,
  readInputs: () => ({}),
  setHealthCritical: vi.fn(),
});

/** 掛載一個舞台；回傳的物件可換 props 重繪或離開畫面。 */
function mountStage(kittenId: string) {
  const host: Host = { cells: [], cursor: 0, effects: [], cleanups: new Map(), writes: [] };
  const handle = { current: null as { setHealthCritical(v: boolean): Promise<true | null> } | null };
  const onReady = vi.fn();
  const onSideReady = vi.fn();
  const canvas = { name: kittenId };
  let key = '';
  const render = (kitten: ReturnType<typeof cat>): void => {
    const element = RiveStage({ kitten, stageRef: handle, onReady, onSideReady });
    key = element.key as string;
    react.host = host;
    host.cursor = 0;
    const tree = element.type(element.props);
    const node = [tree.props.children].flat().find((c: { type?: unknown }) => c?.type === 'canvas');
    node.props.ref.current = canvas;
    for (const { index, run } of host.effects.splice(0)) {
      host.cleanups.get(index)?.();
      const cleanup = run();
      if (cleanup) host.cleanups.set(index, cleanup);
    }
  };
  render(cat(kittenId));
  return {
    host,
    handle,
    onReady,
    onSideReady,
    canvas,
    render,
    key: () => key,
    leave: () => {
      for (const cleanup of host.cleanups.values()) cleanup();
      host.cleanups.clear();
    },
  };
}

/** 讓最新一次合成與舞台載入完成。 */
async function finishLatest(): Promise<ReturnType<typeof fakeStage>> {
  io.composes.at(-1)!.resolve(IMAGES);
  await flush();
  const stage = fakeStage();
  io.mounts.at(-1)!.resolve(stage);
  await flush();
  return stage;
}

const phaseOf = (view: ReturnType<typeof mountStage>): unknown => (view.host.writes.at(-1) as { phase: string }).phase;

beforeEach(() => {
  io.composes.length = 0;
  io.mounts.length = 0;
  io.motions.length = 0;
  SIDE_FALLBACK_LOG.length = 0;
  VS_DEBUG.stage = null;
});

describe('對照：沒有取消', () => {
  it('合成完成後帶側面圖載入舞台並進入 ready', async () => {
    const view = mountStage('a');
    const stage = await finishLatest();
    expect(io.mounts.map((m) => m.slots)).toEqual([ALL]);
    expect(phaseOf(view)).toBe('ready');
    expect(view.onReady).toHaveBeenCalledTimes(1);
    expect(view.onSideReady).toHaveBeenLastCalledWith(true);
    expect(io.motions).toEqual([stage]);
  });

  it('側面合成失敗會改取正面一次', async () => {
    mountStage('a');
    io.composes[0]!.reject(new Error('side'));
    await flush();
    expect(io.composes.map((c) => c.side)).toEqual([true, false]);
    expect(SIDE_FALLBACK_LOG).toHaveLength(1);
  });
});

/** 兩種取消方式：離開畫面，或換貓（元件以 `key` 重建，新貓先完成）。 */
const CANCELS = [
  ['離開畫面', false],
  ['換貓', true],
] as const;

describe.each(CANCELS)('%s後舊結果晚到', (_name, switching) => {
  async function cancel(old: ReturnType<typeof mountStage>) {
    old.leave();
    if (!switching) return { check: () => expect(VS_DEBUG.stage).toBeNull() };
    const next = mountStage('b');
    expect(next.key()).not.toBe(old.key());
    const stage = await finishLatest();
    const shown = VS_DEBUG.stage;
    const writes = next.host.writes.length;
    return {
      check: () => {
        expect(VS_DEBUG.stage).toBe(shown);
        expect(VS_DEBUG.stage).toMatchObject({ kittenId: 'b', phase: 'ready' });
        expect(next.host.writes).toHaveLength(writes);
        expect(stage.dispose).not.toHaveBeenCalled();
      },
    };
  }

  /** 舊實例的畫面狀態與回呼在取消後完全不動。 */
  function frozen(old: ReturnType<typeof mountStage>) {
    const writes = old.host.writes.length;
    const reports = old.onSideReady.mock.calls.length;
    return () => {
      expect(old.host.writes).toHaveLength(writes);
      expect(old.onSideReady.mock.calls).toHaveLength(reports);
      expect(old.onSideReady.mock.calls.flat()).not.toContain(true);
      expect(old.onReady).not.toHaveBeenCalled();
    };
  }

  it('合成成功晚到：不載入舞台與側面圖、不更新狀態', async () => {
    const old = mountStage('a');
    const oldCompose = io.composes[0]!;
    const other = await cancel(old);
    const unchanged = frozen(old);
    const mounts = io.mounts.length;
    oldCompose.resolve(IMAGES);
    await flush();
    expect(io.mounts).toHaveLength(mounts);
    unchanged();
    other.check();
  });

  it('合成失敗晚到：不改取正面重試、不記警告、不顯示錯誤', async () => {
    const old = mountStage('a');
    const oldCompose = io.composes[0]!;
    const other = await cancel(old);
    const unchanged = frozen(old);
    const composes = io.composes.length;
    oldCompose.reject(new Error('side'));
    await flush();
    expect(io.composes).toHaveLength(composes);
    expect(SIDE_FALLBACK_LOG).toHaveLength(0);
    unchanged();
    other.check();
  });

  it('舞台載入成功晚到：立即釋放，不接手畫面', async () => {
    const old = mountStage('a');
    io.composes[0]!.resolve(IMAGES);
    await flush();
    const oldMount = io.mounts[0]!;
    const handle = old.handle.current!;
    const other = await cancel(old);
    const unchanged = frozen(old);
    const motions = io.motions.length;
    const stage = fakeStage();
    oldMount.resolve(stage);
    await flush();
    expect(stage.dispose).toHaveBeenCalledTimes(1);
    expect(stage.resizeToCanvas).not.toHaveBeenCalled();
    expect(old.canvas).not.toHaveProperty('readVm');
    expect(await handle.setHealthCritical(true)).toBeNull();
    expect(stage.setHealthCritical).not.toHaveBeenCalled();
    expect(io.motions).toHaveLength(motions);
    unchanged();
    other.check();
  });

  it('舞台載入失敗晚到：不拿掉側面圖重新載入', async () => {
    const old = mountStage('a');
    io.composes[0]!.resolve(IMAGES);
    await flush();
    const oldMount = io.mounts[0]!;
    const other = await cancel(old);
    const unchanged = frozen(old);
    const mounts = io.mounts.length;
    oldMount.reject(new Error('rive-load'));
    await flush();
    expect(io.mounts).toHaveLength(mounts);
    expect(SIDE_FALLBACK_LOG).toHaveLength(0);
    unchanged();
    other.check();
  });
});

describe('同一元件實例換了小貓資料（effect 重跑）', () => {
  it('舊合成晚到：不蓋掉新結果，也不再載入舞台', async () => {
    const view = mountStage('a');
    const oldCompose = io.composes[0]!;
    view.render(cat('a'));
    const current = await finishLatest();
    const writes = view.host.writes.length;
    oldCompose.resolve(IMAGES);
    await flush();
    expect(io.mounts).toHaveLength(1);
    expect(view.host.writes).toHaveLength(writes);
    expect(current.dispose).not.toHaveBeenCalled();
  });

  it('舊舞台晚到：釋放舊的，操作仍寫到新的', async () => {
    const view = mountStage('a');
    io.composes[0]!.resolve(IMAGES);
    await flush();
    const oldMount = io.mounts[0]!;
    view.render(cat('a'));
    const current = await finishLatest();
    const writes = view.host.writes.length;
    const stale = fakeStage();
    oldMount.resolve(stale);
    await flush();
    expect(stale.dispose).toHaveBeenCalledTimes(1);
    expect(await view.handle.current!.setHealthCritical(true)).toBe(true);
    expect(current.setHealthCritical).toHaveBeenCalledWith(true);
    expect(stale.setHealthCritical).not.toHaveBeenCalled();
    expect(view.host.writes).toHaveLength(writes);
    expect(view.onReady).toHaveBeenCalledTimes(1);
  });
});
