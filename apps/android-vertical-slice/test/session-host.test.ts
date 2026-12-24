/**
 * #325 PR-2c 批 2a：SessionHost（session 持有者）單元測試。開發自測不等於獨立 QA 驗收。
 */
import { describe, expect, it, vi } from 'vitest';
import type { GameSession } from '../src/game-session/game-session';
import { createSessionHost, sessionHost } from '../src/game-session/session-host';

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
