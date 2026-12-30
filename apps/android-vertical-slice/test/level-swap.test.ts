/** 貓家的體型等級換圖（SHINUAN-HOME-LIFE-01 F4a）。開發自測不等於獨立 QA 驗收。 */
import { createRequire } from 'node:module';
import { act, createElement, useLayoutEffect } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { KittenView } from '@shinuan/adoption-flow';
import type { BodyLevel } from '../src/compose/compose-service';
import { createLevelSwap, type LevelSwapState } from '../src/rive-stage/level-swap';

const service = vi.hoisted(() => ({ load: null as unknown as (level: number) => Promise<unknown[]> }));
vi.mock('../src/compose/compose-service', () => ({
  cancelComposeGroup() {},
  getStageImages: async (_view: unknown, _group: string, _side: unknown, level: number) => ({ slots: await service.load(level), sideSlots: [] }),
  isComposeCancelled: () => false,
  newComposeGroupId: () => 'g',
}));
const { useStageSlots } = await import('../src/screens/hooks');

const CANCELLED = new Error('cancelled');
const flush = async (): Promise<void> => {
  for (let i = 0; i < 8; i += 1) await Promise.resolve();
};

interface Slot { readonly name: string; readonly fileSet: { retain(): void; release(): void } }

function setup(level: BodyLevel = 0, fallback?: BodyLevel) {
  const jobs: { level: BodyLevel; done(): Promise<void>; fail(e?: Error): Promise<void>; cancel: ReturnType<typeof vi.fn<() => void>> }[] = [];
  const refs = new Map<string, number>();
  const states: LevelSwapState<Slot>[] = [];
  const warn = vi.fn();
  const swap = createLevelSwap<Slot>(level, {
    load(next) {
      let resolve: (s: Slot[]) => void = () => undefined;
      let reject: (e: Error) => void = () => undefined;
      const slots = new Promise<Slot[]>((res, rej) => { resolve = res; reject = rej; });
      const name = `L${next}#${jobs.length}`;
      const add = (n: number) => () => void refs.set(name, (refs.get(name) ?? 0) + n);
      const cancel = vi.fn<() => void>();
      jobs.push({
        level: next,
        cancel,
        done: () => { resolve([{ name, fileSet: { retain: add(1), release: add(-1) } }]); return flush(); },
        fail: (e = new Error('壞圖')) => { reject(e); return flush(); },
      });
      return { slots, cancel };
    },
    isCancelled: (e) => e === CANCELLED,
    onChange: (s) => states.push(s),
    warn,
  }, fallback);
  const now = () => {
    const s = states.at(-1);
    return { slots: s?.slots?.[0]?.name ?? null, level: s?.level, next: s?.nextLevel };
  };
  return { swap, jobs, refs, states, warn, now };
}

describe('舞台重新掛載時才換體型等級', () => {
  it('在家時等級改變：背景做好備用但不換圖；出門後換上並釋放舊圖，回家用新等級', async () => {
    const t = setup();
    await t.jobs[0]!.done();
    const before = t.states.at(-1)!.slots;
    t.swap.setLevel(1);
    expect(t.jobs.map((j) => j.level)).toEqual([0, 1]);
    await t.jobs[1]!.done();
    expect(t.now()).toEqual({ slots: 'L0#0', level: 0, next: 1 });
    expect(t.states.at(-1)!.slots).toBe(before);
    expect(Object.fromEntries(t.refs)).toEqual({ 'L0#0': 1, 'L1#1': 1 });
    t.swap.setAway(true);
    expect(t.now()).toEqual({ slots: 'L1#1', level: 1, next: 1 });
    expect(Object.fromEntries(t.refs)).toEqual({ 'L0#0': 0, 'L1#1': 1 });
    const count = t.states.length;
    t.swap.setAway(false);
    expect(t.states).toHaveLength(count);
  });

  it('貓在桌面時等級改變：做好就換上', async () => {
    const t = setup();
    await t.jobs[0]!.done();
    t.swap.setAway(true);
    t.swap.setLevel(2);
    await t.jobs[1]!.done();
    expect(t.now()).toEqual({ slots: 'L2#1', level: 2, next: 2 });
  });

  it('回家時新圖還沒做好：先用舊圖，做好後留到下次', async () => {
    const t = setup();
    await t.jobs[0]!.done();
    t.swap.setAway(true);
    t.swap.setLevel(1);
    t.swap.setAway(false);
    await t.jobs[1]!.done();
    expect(t.now()).toEqual({ slots: 'L0#0', level: 0, next: 1 });
    t.swap.setAway(true);
    expect(t.now().slots).toBe('L1#1');
    expect(t.jobs).toHaveLength(2);
  });

  it('連續改變：取消或釋放先前的，只採用最後一次；變回原等級就不換', async () => {
    const t = setup();
    await t.jobs[0]!.done();
    t.swap.setLevel(1);
    t.swap.setLevel(2);
    expect(t.jobs[1]!.cancel).toHaveBeenCalled();
    await t.jobs[1]!.done();
    await t.jobs[2]!.done();
    expect(t.now()).toEqual({ slots: 'L0#0', level: 0, next: 2 });
    t.swap.setLevel(1);
    expect(t.refs.get('L2#2')).toBe(0);
    await t.jobs[3]!.done();
    t.swap.setLevel(0);
    expect(t.now()).toEqual({ slots: 'L0#0', level: 0, next: 0 });
    t.swap.setAway(true);
    expect(t.now().slots).toBe('L0#0');
    expect(Object.fromEntries(t.refs)).toEqual({ 'L0#0': 1, 'L2#2': 0, 'L1#3': 0 });
    expect(t.warn).not.toHaveBeenCalled();
  });

  it('做圖失敗：沿用舊圖，在家不重試；下次出門再試', async () => {
    const t = setup();
    await t.jobs[0]!.done();
    t.swap.setLevel(1);
    await t.jobs[1]!.fail();
    expect(t.now()).toEqual({ slots: 'L0#0', level: 0, next: 0 });
    expect(t.states.at(-1)!.error).toBeNull();
    expect(t.warn).toHaveBeenCalledTimes(1);
    expect(t.jobs).toHaveLength(2);
    t.swap.setAway(true);
    expect(t.jobs.map((j) => j.level)).toEqual([0, 1, 1]);
    await t.jobs[2]!.done();
    expect(t.now().slots).toBe('L1#2');
  });

  it('第一次做圖失敗：有上次的等級就改用它，否則回報錯誤；等級再變會再試', async () => {
    const t = setup(1, 0);
    await t.jobs[0]!.fail();
    await t.jobs[1]!.done();
    expect(t.now()).toEqual({ slots: 'L0#1', level: 0, next: 0 });
    expect(t.states.at(-1)!.error).toBeNull();

    const u = setup();
    await u.jobs[0]!.fail();
    expect(u.states.at(-1)!.error).toBe('合成失敗：壞圖');
    u.swap.setLevel(1);
    expect(u.states.at(-1)!.error).toBeNull();
    await u.jobs[1]!.done();
    expect(u.now().slots).toBe('L1#1');
  });

  it('取消不算失敗；離開畫面時取消並釋放全部圖，之後不再回報', async () => {
    const t = setup();
    await t.jobs[0]!.done();
    t.swap.setLevel(1);
    await t.jobs[1]!.fail(CANCELLED);
    expect(t.warn).not.toHaveBeenCalled();
    t.swap.setLevel(2);
    await t.jobs[2]!.done();
    const count = t.states.length;
    t.swap.dispose();
    expect(Object.fromEntries(t.refs)).toEqual({ 'L0#0': 0, 'L2#2': 0 });
    expect(t.states).toHaveLength(count);

    const u = setup();
    u.swap.dispose();
    expect(u.jobs[0]!.cancel).toHaveBeenCalled();
    await u.jobs[0]!.done();
    expect(u.states).toEqual([]);
  });
});

describe('useStageSlots', () => {
  const { createRoot } = createRequire(new URL('../../web-vertical-slice/package.json', import.meta.url))('react-dom/client');
  const view = { kitten: { kittenId: 'k-1' } } as KittenView;
  let seen: ReturnType<typeof useStageSlots>;
  function Home({ level }: { level: BodyLevel }): null {
    const stage = useStageSlots(view, level);
    seen = stage;
    useLayoutEffect(() => stage.swap?.setLevel(level), [stage.swap, level]);
    return null;
  }
  const open = async (level: BodyLevel) => {
    const root = createRoot({ nodeType: 1, tagName: 'DIV', addEventListener() {}, ownerDocument: { addEventListener() {} } });
    const show = (next: BodyLevel): Promise<void> => act(async () => root.render(createElement(Home, { level: next })));
    await show(level);
    return { show, leave: (): Promise<void> => act(async () => root.unmount()) };
  };
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('在家改變時槽位不變；離開再回來用新等級；重新開啟時做圖失敗就沿用上次的等級', async () => {
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
    vi.stubGlobal('window', { HTMLIFrameElement: class {}, document: {} });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    service.load = async (level) => [{ slot: `L${level}` }];
    let home = await open(0);
    const { slots } = seen;
    expect(slots).toEqual([{ slot: 'L0' }]);
    await home.show(1);
    expect(seen.nextLevel).toBe(1);
    expect(seen.slots).toBe(slots);
    await home.leave();
    home = await open(1);
    expect(seen).toMatchObject({ slots: [{ slot: 'L1' }], level: 1 });
    await home.leave();
    service.load = async (level) => {
      if (level === 2) throw new Error('壞圖');
      return [{ slot: `L${level}` }];
    };
    home = await open(2);
    expect(seen).toMatchObject({ slots: [{ slot: 'L1' }], level: 1, error: null });
    expect(warn).toHaveBeenCalled();
    await home.leave();
  });
});
