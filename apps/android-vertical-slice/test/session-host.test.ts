/**
 * #325 PR-2c 批 2a：SessionHost（session 持有者）單元測試。開發自測不等於獨立 QA 驗收。
 */
import type { KittenView } from '@shinuan/adoption-flow';
import { createInitialDailyLimits, createSeededRandom, requestDailyLitter } from '@shinuan/game-core';
import { describe, expect, it, vi } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '../../../packages/config-loader/src/defaults';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from '../../../packages/config-loader/src/defaults-preset-parents';
import { createGameSession, type GameSession } from '../src/game-session/game-session';
import { createSessionHost, sessionHost } from '../src/game-session/session-host';
import { createBehaviorBridgeHandler } from '../src/overlay/behavior-bridge-handler';
import { createSessionLifecycle } from '../src/overlay/behavior-bridge-install';
import { ADOPTED_STORAGE_KEY, buildAdoptedGameState, type AsyncKeyValueStorage } from '../src/view-model/adoption-ux';

/** 持有者只用到 `close`；`finish` 模擬進行中的寫入結束。 */
function fakeSession() {
  let finish: () => void = () => undefined;
  const done = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const close = vi.fn(() => done);
  return { session: { close } as unknown as GameSession, close, finish };
}

/** 回傳查詢「是否已完成」的函式。 */
function track(p: Promise<void>): () => boolean {
  let settled = false;
  void p.then(() => {
    settled = true;
  });
  return () => settled;
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('ensure／getSession', () => {
  it('重開畫面：同一隻貓沿用同一 session，不再呼叫 create、不停用', () => {
    const host = createSessionHost();
    const a = fakeSession();
    const create = vi.fn(() => a.session);
    expect(host.getSession()).toBeNull();
    expect(host.ensure('cat-a', create)).toBe(a.session);
    const unsubscribe = host.subscribe(() => undefined);
    unsubscribe();
    expect(host.ensure('cat-a', create)).toBe(a.session);
    expect(host.getSession()).toBe(a.session);
    expect(create).toHaveBeenCalledTimes(1);
    expect(a.close).not.toHaveBeenCalled();
  });

  it('換貓：停用舊 session、改持有新的', () => {
    const host = createSessionHost();
    const a = fakeSession();
    const b = fakeSession();
    host.ensure('cat-a', () => a.session);
    expect(host.ensure('cat-b', () => b.session)).toBe(b.session);
    expect(a.close).toHaveBeenCalledTimes(1);
    expect(host.getSession()).toBe(b.session);
  });

  it('單例可用', () => {
    expect(sessionHost.getSession()).toBeNull();
    expect(sessionHost.isFutureLocked()).toBe(false);
  });
});

describe('clear', () => {
  it('等進行中的寫入結束才完成；之後可建立新 session', async () => {
    const host = createSessionHost();
    const a = fakeSession();
    host.ensure('cat-a', () => a.session);
    const cleared = track(host.clear());
    expect(host.getSession()).toBeNull();
    await flush();
    expect(cleared()).toBe(false);
    a.finish();
    await flush();
    expect(cleared()).toBe(true);
    const b = fakeSession();
    expect(host.ensure('cat-a', () => b.session)).toBe(b.session);
  });

  it('沒有 session 時直接完成', async () => {
    await expect(createSessionHost().clear()).resolves.toBeUndefined();
  });

  it('換貓後立刻 clear：也要等舊貓進行中的寫入', async () => {
    const host = createSessionHost();
    const a = fakeSession();
    const b = fakeSession();
    host.ensure('cat-a', () => a.session);
    host.ensure('cat-b', () => b.session);
    const cleared = track(host.clear());
    b.finish();
    await flush();
    expect(cleared()).toBe(false);
    a.finish();
    await flush();
    expect(cleared()).toBe(true);
  });
});

describe('lockForFutureSave', () => {
  it('鎖住：停用 session、getSession 為 null、ensure 不建立；clear 解除', async () => {
    const host = createSessionHost();
    const a = fakeSession();
    host.ensure('cat-a', () => a.session);
    host.lockForFutureSave();
    expect(host.isFutureLocked()).toBe(true);
    expect(a.close).toHaveBeenCalledTimes(1);
    expect(host.getSession()).toBeNull();
    const create = vi.fn(() => a.session);
    expect(host.ensure('cat-a', create)).toBeNull();
    expect(create).not.toHaveBeenCalled();

    const cleared = track(host.clear());
    expect(host.isFutureLocked()).toBe(false);
    await flush();
    expect(cleared()).toBe(false); // 鎖定時停用的 session 仍有進行中的寫入
    a.finish();
    await flush();
    expect(cleared()).toBe(true);
    const b = fakeSession();
    expect(host.ensure('cat-a', () => b.session)).toBe(b.session);
  });
});

describe('訂閱', () => {
  it('訂閱者例外只記錄，不影響其他訂閱者；取消訂閱後不再通知', () => {
    const logs: string[] = [];
    const host = createSessionHost((m) => logs.push(m));
    const a = fakeSession();
    host.ensure('cat-a', () => a.session);
    host.subscribe(() => {
      throw new Error('boom');
    });
    const other = vi.fn();
    const unsubscribe = host.subscribe(other);
    expect(() => host.notifySettled(a.session)).not.toThrow();
    expect(other).toHaveBeenCalledWith(a.session);
    expect(logs.some((m) => m.includes('boom'))).toBe(true);
    unsubscribe();
    host.notifySettled(a.session);
    expect(other).toHaveBeenCalledTimes(1);
  });

  it('已停用的舊 session 結算不通知', () => {
    const host = createSessionHost();
    const a = fakeSession();
    const b = fakeSession();
    host.ensure('cat-a', () => a.session);
    const listener = vi.fn();
    host.subscribe(listener);
    host.ensure('cat-b', () => b.session);
    host.notifySettled(a.session);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('App 與橋接共用同一 session（真實 GameSession）', () => {
  const TZ = 480;
  const T0 = Date.UTC(2026, 11, 1, 4, 0, 0);
  const config = { ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS };

  function setupShared() {
    const parent = (id: string) => {
      const p = BUILT_IN_DEFAULT_PRESET_PARENTS.parents.find((x) => x.parentId === id);
      if (p === undefined) throw new Error(id);
      return p;
    };
    const litter = requestDailyLitter(
      config,
      { dailyLimits: createInitialDailyLimits(T0, TZ), activePendingLitter: null },
      {
        father: parent('sys-domestic-m-ginger-tabby'),
        mother: parent('sys-domestic-f-calico'),
        litterSeed: 'session-shared',
        nowTimestamp: T0,
        timezoneOffsetMinutes: TZ,
      },
    );
    if (!litter.ok) throw new Error(litter.reason);
    const kitten = { kitten: litter.litter.kittens[0] } as unknown as KittenView;
    const built = buildAdoptedGameState(config, { name: '小白', kitten }, { wallMs: T0, timezoneOffsetMinutes: TZ });
    if (!built.ok) throw new Error(built.reason);
    const store = new Map<string, string>();
    /** 寫入記錄：同一佇列下不得重疊。 */
    const io = { sets: 0, active: 0, maxActive: 0 };
    const kv: AsyncKeyValueStorage = {
      getItem: async (k) => store.get(k) ?? null,
      setItem: async (k, v) => {
        io.active += 1;
        io.maxActive = Math.max(io.maxActive, io.active);
        await flush();
        store.set(k, v);
        io.sets += 1;
        io.active -= 1;
      },
      removeItem: async (k) => {
        store.delete(k);
      },
    };
    const host = createSessionHost();
    const create = vi.fn(() =>
      createGameSession({
        config,
        initialState: built.state,
        kitten,
        kv,
        rng: createSeededRandom('shared'),
        initialSample: { wallMs: T0, timezoneOffsetMinutes: TZ },
      }),
    );
    const session = host.ensure(built.state.pet.id, create);
    if (session === null) throw new Error('no session');
    const handler = createBehaviorBridgeHandler({ host, log: () => undefined });
    const touch = (seq: number, nowMs: number) =>
      handler.handle(
        JSON.stringify({
          schemaVersion: 1,
          sessionId: 'overlay:1',
          seq,
          nowMs,
          timezoneOffsetMinutes: TZ,
          reason: 'touch',
          stimuli: [{ kind: 'touch', region: 'head' }],
          motion: { phase: 'grounded', platformId: null },
          affordances: { canWalk: true, canJump: false, onPlatform: false },
        }),
      );
    return { host, session, create, store, kv, io, touch, petId: built.state.pet.id, initial: built.state };
  }

  it('畫面互動與橋接摸頭排在同一寫入佇列，訂閱者取得更新後數值；重開畫面沿用', async () => {
    const t = setupShared();
    const seen: number[] = [];
    t.host.subscribe((s) => seen.push(s.getNeedsAndCoins().coins));
    const [app, reply] = await Promise.all([
      t.session.applyInteraction('water', { wallMs: T0 + 1000, timezoneOffsetMinutes: TZ }),
      t.touch(1, T0 + 2000),
    ]);
    expect(app.ok).toBe(true);
    expect(reply).not.toBeNull();
    expect(t.io.sets).toBe(2);
    expect(t.io.maxActive).toBe(1);
    expect(seen).toEqual([t.session.getNeedsAndCoins().coins]);
    expect(t.session.getNeedsAndCoins().coins).toBeGreaterThan(Math.floor(t.initial.pet.coins));
    const again = t.host.ensure(t.petId, t.create);
    expect(again).toBe(t.session);
    expect(t.create).toHaveBeenCalledTimes(1);
  });

  it('重置：release 完成後才清除存檔，舊貓不會被寫回', async () => {
    const t = setupShared();
    const lifecycle = createSessionLifecycle(t.host);
    const pending = t.touch(1, T0 + 1000);
    await flush();
    await lifecycle.release();
    await t.kv.removeItem(ADOPTED_STORAGE_KEY);
    await pending;
    await t.session.applyInteraction('water', { wallMs: T0 + 2000, timezoneOffsetMinutes: TZ });
    await t.touch(2, T0 + 3000);
    expect(t.store.has(ADOPTED_STORAGE_KEY)).toBe(false);
  });
});
