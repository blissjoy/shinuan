import { describe, expect, it } from 'vitest';
import { parseDeepLink } from '../src/debug/deeplink';
import { handleDeepLink, type ActionOutcome, type DeepLinkActions } from '../src/debug/deeplink-handler';

function make() {
  const calls: unknown[][] = [];
  const logs: Array<[string, unknown]> = [];
  const ok: ActionOutcome = { ok: true, data: 1 };
  const actions: DeepLinkActions = {
    seed: (s) => (calls.push(['seed', s]), ok),
    pair: (f, m) => (calls.push(['pair', f, m]), ok),
    reset: () => (calls.push(['reset']), ok),
    adopt: (n) => (calls.push(['adopt', n]), ok),
    home: (a) => (calls.push(['home', a]), ok),
    read: () => (calls.push(['read']), ok),
    rect: () => (calls.push(['rect']), ok),
    litter: () => (calls.push(['litter']), ok),
  };
  const run = (url: string) => {
    const p = parseDeepLink(url);
    if (!p) throw new Error('parse failed');
    return handleDeepLink(p, actions, (e, d) => logs.push([e, d]));
  };
  return { run, calls, logs, actions };
}

describe('handleDeepLink', () => {
  it('各指令對映到對應動作', async () => {
    const { run, calls } = make();
    await run('shinuanvslice://c?cmd=seed&value=vs-core-003');
    await run('shinuanvslice://c?cmd=pair&father=a&mother=b');
    await run('shinuanvslice://c?cmd=reset');
    await run('shinuanvslice://c?cmd=adopt&name=%E5%B0%8F%E6%9A%96');
    for (const a of ['pet', 'eat', 'sleep', 'wake', 'water']) await run(`shinuanvslice://c?cmd=home-${a}`);
    await run('shinuanvslice://c?cmd=read');
    await run('shinuanvslice://c?cmd=rect');
    await run('shinuanvslice://c?cmd=litter');
    expect(calls).toEqual([
      ['seed', 'vs-core-003'],
      ['pair', 'a', 'b'],
      ['reset'],
      ['adopt', '小暖'],
      ['home', 'pet'],
      ['home', 'eat'],
      ['home', 'sleep'],
      ['home', 'wake'],
      ['home', 'water'],
      ['read'],
      ['rect'],
      ['litter'],
    ]);
  });

  it('D21：litter 回傳資料原樣輸出；未提供 litter 動作時 ok:false', async () => {
    const { actions, logs } = make();
    actions.litter = () => ({ ok: true, data: { step: 'LITTER_RESULT', kittens: 3 } });
    const r = await handleDeepLink({ cmd: 'litter', params: {} }, actions, (e, d) => logs.push([e, d]));
    expect(r).toEqual({ ok: true, data: { step: 'LITTER_RESULT', kittens: 3 } });
    expect(logs[0]?.[1]).toEqual({ cmd: 'litter', ok: true, data: { step: 'LITTER_RESULT', kittens: 3 } });
    delete actions.litter;
    const r2 = await handleDeepLink({ cmd: 'litter', params: {} }, actions, () => undefined);
    expect(r2).toEqual({ ok: false, error: '未提供 litter' });
  });

  it('成功與失敗都輸出 DEEPLINK_RESULT', async () => {
    const { run, logs } = make();
    await run('shinuanvslice://c?cmd=read');
    expect(logs[0]).toEqual(['DEEPLINK_RESULT', { cmd: 'read', ok: true, data: 1 }]);
    const r = await run('shinuanvslice://c?cmd=seed');
    expect(r.ok).toBe(false);
    expect(logs[1]?.[1]).toMatchObject({ cmd: 'seed', ok: false });
  });

  it('動作拋例外轉成 ok:false', async () => {
    const { actions, logs } = make();
    actions.reset = () => {
      throw new Error('boom');
    };
    const r = await handleDeepLink({ cmd: 'reset', params: {} }, actions, (e, d) => logs.push([e, d]));
    expect(r).toEqual({ ok: false, error: 'boom' });
    expect(logs[0]?.[1]).toEqual({ cmd: 'reset', ok: false, error: 'boom' });
  });
});
