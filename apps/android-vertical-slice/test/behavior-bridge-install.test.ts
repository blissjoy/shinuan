/**
 * #325 PR-2c 批 3：橋接安裝、session 取得方式與生命週期。開發自測不等於獨立 QA 驗收。
 */
import { describe, expect, it, vi } from 'vitest';
import type { GameSession } from '../src/game-session/game-session';
import { createSessionHost } from '../src/game-session/session-host';
import {
  createBehaviorBridgeInstaller,
  createBridgeTestControls,
  createSessionLifecycle,
  installRnBehaviorBridge,
  planSessionAttach,
} from '../src/overlay/behavior-bridge-install';
import { BEHAVIOR_REQUEST_EVENT } from '../src/overlay/overlay-bridge';
import type { AdoptedSaveLoad } from '../src/view-model/adoption-ux';

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const request = (seq: number) =>
  JSON.stringify({
    schemaVersion: 1,
    sessionId: 'overlay:1',
    seq,
    nowMs: 1_800_000_000_000,
    timezoneOffsetMinutes: 480,
    reason: 'tick',
    stimuli: [],
    motion: { phase: 'grounded', platformId: null },
    affordances: { canWalk: true, canJump: false, onPlatform: false },
  });

function setup() {
  const listeners: ((payload: unknown) => void)[] = [];
  const logs: string[] = [];
  const replies: string[] = [];
  const receivers: unknown[] = [];
  const native = {
    submitBehaviorDecision(this: unknown, json: string) {
      receivers.push(this);
      replies.push(json);
    },
  };
  const deps = {
    native,
    subscribe: (listener: (payload: unknown) => void) => {
      listeners.push(listener);
      return () => undefined;
    },
    host: createSessionHost(),
    log: (m: string) => logs.push(m),
  };
  return { deps, native, listeners, logs, replies, receivers };
}

describe('安裝', () => {
  it('事件名固定', () => {
    expect(BEHAVIOR_REQUEST_EVENT).toBe('ShinuanBehaviorRequest');
  });

  it('重複安裝只訂閱一次；沒有 session 也回安全決策，並以原生模組為接收者呼叫', async () => {
    const t = setup();
    const install = createBehaviorBridgeInstaller();
    expect(install(t.deps)).toBe(true);
    expect(install(t.deps)).toBe(true);
    expect(t.listeners).toHaveLength(1);
    t.listeners[0]?.(request(1));
    await flush();
    expect(t.replies).toHaveLength(1);
    expect(JSON.parse(t.replies[0] ?? '{}')).toMatchObject({ seq: 1, sessionId: 'overlay:1' });
    expect(t.receivers[0]).toBe(t.native);
  });

  it('請求不處理（handle 回 null）或 payload 非字串：不呼叫原生方法', async () => {
    const t = setup();
    createBehaviorBridgeInstaller()(t.deps);
    t.listeners[0]?.('{not json');
    t.listeners[0]?.({ seq: 1 });
    await flush();
    expect(t.replies).toHaveLength(0);
    expect(t.logs.some((m) => m.includes('不是字串'))).toBe(true);
  });

  it('原生模組不存在或缺方法：只記日誌，不訂閱', () => {
    for (const native of [null, {}]) {
      const t = setup();
      expect(createBehaviorBridgeInstaller()({ ...t.deps, native })).toBe(false);
      expect(t.listeners).toHaveLength(0);
      expect(t.logs).toHaveLength(1);
    }
  });

  it('訂閱或原生回覆拋錯：不向外拋', async () => {
    const t = setup();
    expect(
      createBehaviorBridgeInstaller()({
        ...t.deps,
        subscribe: () => {
          throw new Error('no emitter');
        },
      }),
    ).toBe(false);
    createBehaviorBridgeInstaller()({
      ...t.deps,
      native: {
        submitBehaviorDecision: () => {
          throw new Error('bridge dead');
        },
      },
    });
    t.listeners[0]?.(request(1));
    await flush();
    expect(t.logs.some((m) => m.includes('bridge dead'))).toBe(true);
  });

  it('RN 進入點在沒有 react-native 的環境也不拋錯', () => {
    const spy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    expect(() => installRnBehaviorBridge()).not.toThrow();
    spy.mockRestore();
  });
});

describe('planSessionAttach', () => {
  const ok = {
    kind: 'ok',
    adopted: { kitten: { kitten: { kittenId: 'k1' } } },
  } as unknown as AdoptedSaveLoad;

  it('重新掛載且持有者已有同一隻貓：沿用，不以存檔覆蓋', () => {
    expect(planSessionAttach({ bootSave: ok, heldPetId: 'k1', adoptedId: 'k1' })).toBe('reuse');
  });

  it('冷啟動用存檔；不是同一隻貓則建立', () => {
    expect(planSessionAttach({ bootSave: ok, heldPetId: null, adoptedId: 'k1' })).toBe('boot');
    expect(planSessionAttach({ bootSave: ok, heldPetId: 'k1', adoptedId: 'k2' })).toBe('create');
    expect(planSessionAttach({ bootSave: null, heldPetId: null, adoptedId: 'k1' })).toBe('create');
  });

  it('存檔版本較新一律鎖住', () => {
    expect(planSessionAttach({ bootSave: { kind: 'future' } as AdoptedSaveLoad, heldPetId: 'k1', adoptedId: 'k1' })).toBe('future');
  });
});

describe('createSessionLifecycle', () => {
  const session = () => ({ close: vi.fn(() => Promise.resolve()) }) as unknown as GameSession;

  it('release 停用 session、作廢舊 token，並等畫面端進行中的寫入', async () => {
    const host = createSessionHost();
    const lifecycle = createSessionLifecycle(host);
    host.ensure('k1', session);
    const alive = lifecycle.token();
    let finish: () => void = () => undefined;
    void lifecycle.write(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    let released = false;
    void lifecycle.release().then(() => {
      released = true;
    });
    expect(alive()).toBe(false);
    expect(host.getSession()).toBeNull();
    await flush();
    expect(released).toBe(false);
    finish();
    await flush();
    expect(released).toBe(true);
    expect(lifecycle.token()()).toBe(true);
  });

  it('寫入失敗回給呼叫端，但不讓之後的 release 失敗', async () => {
    const lifecycle = createSessionLifecycle(createSessionHost());
    await expect(lifecycle.write(() => Promise.reject(new Error('disk full')))).rejects.toThrow('disk full');
    await expect(lifecycle.release()).resolves.toBeUndefined();
  });
});

describe('測試指令注入點', () => {
  it('預設無作用；stop 不送回覆，off 恢復', async () => {
    const t = setup();
    const testControls = createBridgeTestControls();
    createBehaviorBridgeInstaller()({ ...t.deps, testControls });
    const send = async (seq: number) => {
      t.listeners[0]?.(request(seq));
      await flush();
    };
    await send(1);
    testControls.setFault({ kind: 'stop' });
    await send(2);
    expect(t.replies).toHaveLength(1);
    testControls.setFault({ kind: 'off' });
    await send(3);
    expect(t.replies).toHaveLength(2);
  });

  it('delay：同步忙等到時間到才回傳', () => {
    let time = 0;
    const testControls = createBridgeTestControls(() => (time += 100));
    testControls.setFault({ kind: 'delay', ms: 500 });
    expect(testControls.beforeReply()).toBe(true);
    expect(time).toBeGreaterThanOrEqual(600);
  });

  it('health-test：只改顯示值，關閉後還原', () => {
    const testControls = createBridgeTestControls();
    const needs = { health: 90, coins: 1 };
    expect(testControls.displayNeeds(needs)).toBe(needs);
    expect(testControls.displayCritical(false)).toBe(false);
    testControls.setHealthTest(true);
    expect(testControls.displayNeeds(needs)).toEqual({ health: 39, coins: 1 });
    expect(needs.health).toBe(90);
    expect(testControls.displayCritical(false)).toBe(true);
    testControls.setHealthTest(false);
    expect(testControls.displayCritical(false)).toBe(false);
  });
});
