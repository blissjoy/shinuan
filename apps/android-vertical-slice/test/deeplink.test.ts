import { describe, expect, it } from 'vitest';
import { DEEPLINK_COMMANDS, parseDeepLink } from '../src/debug/deeplink';
import { handleDeepLink, TEST_TOOLS_DISABLED, type DeepLinkActions } from '../src/debug/deeplink-handler';
import { runSideBench, SIDE_BENCH_CATS, type SideBenchDeps, type SideBenchRow } from '../src/debug/side-benchmark';
import { toNativeAppearance } from '../src/compose/compose-service';
import { SIDE_LAYER_NAMES } from '@shinuan/cat-compositor';

describe('parseDeepLink', () => {
  it('解析指令與參數', () => {
    expect(parseDeepLink('shinuanvslice://c?cmd=seed&value=42')).toEqual({ cmd: 'seed', params: { value: '42' } });
  });

  it('21 個指令皆可解析（含 #190 兩個 codec-verify 指令、D21 litter、#212 四個 R1 指令、#325 兩個橋接測試指令與 #292 side-bench）', () => {
    expect(DEEPLINK_COMMANDS).toHaveLength(21);
    expect(DEEPLINK_COMMANDS).toContain('side-bench');
    expect(DEEPLINK_COMMANDS).toContain('litter');
    for (const c of ['r1-status', 'r1-test-mode', 'r1-clear', 'litter-digest']) expect(DEEPLINK_COMMANDS).toContain(c);
    for (const cmd of DEEPLINK_COMMANDS) {
      expect(parseDeepLink(`shinuanvslice://c?cmd=${cmd}`)).toEqual({ cmd, params: {} });
    }
  });

  it('cmd 位置不限，參數順序不影響', () => {
    expect(parseDeepLink('shinuanvslice://c?a=1&cmd=pair&b=2')).toEqual({ cmd: 'pair', params: { a: '1', b: '2' } });
  });

  it('百分比跳脫解碼（含空白、中文、保留字元）', () => {
    expect(parseDeepLink('shinuanvslice://c?cmd=adopt&name=%E5%B0%8F%E8%B2%93%20A&q=a%26b%3Dc')).toEqual({
      cmd: 'adopt',
      params: { name: '小貓 A', q: 'a&b=c' },
    });
  });

  it('不把 + 當空白；無值鍵為空字串；空片段略過；同鍵後者覆蓋', () => {
    expect(parseDeepLink('shinuanvslice://c?cmd=read&x=a+b&flag&&x2=1&x2=2')).toEqual({
      cmd: 'read',
      params: { x: 'a+b', flag: '', x2: '2' },
    });
  });

  it('忽略 # 片段', () => {
    expect(parseDeepLink('shinuanvslice://c?cmd=rect#frag')).toEqual({ cmd: 'rect', params: {} });
  });

  it('非法輸入回傳 null：未知指令、缺 cmd、空 cmd、其他 scheme／host、非法編碼、非字串', () => {
    expect(parseDeepLink('shinuanvslice://c?cmd=nope')).toBeNull();
    expect(parseDeepLink('shinuanvslice://c?x=1')).toBeNull();
    expect(parseDeepLink('shinuanvslice://c?cmd=')).toBeNull();
    expect(parseDeepLink('shinuanvslice://c')).toBeNull();
    expect(parseDeepLink('shinuanspike://c?cmd=seed')).toBeNull();
    expect(parseDeepLink('shinuanvslice://d?cmd=seed')).toBeNull();
    expect(parseDeepLink('shinuanvslice://c?cmd=seed&x=%E0%A4%A')).toBeNull();
    expect(parseDeepLink('')).toBeNull();
    expect(parseDeepLink(undefined as unknown as string)).toBeNull();
  });

  it('指令大小寫敏感；原型污染鍵被丟棄', () => {
    expect(parseDeepLink('shinuanvslice://c?cmd=SEED')).toBeNull();
    const r = parseDeepLink('shinuanvslice://c?cmd=seed&__proto__=x&constructor=y');
    expect(r).toEqual({ cmd: 'seed', params: {} });
    expect(Object.prototype.hasOwnProperty.call(r?.params, '__proto__')).toBe(false);
  });
});

describe('side-bench（#292 D5：側面合成 512／1024 量測）', () => {
  const sideFiles = Object.fromEntries(SIDE_LAYER_NAMES.map((n) => [`${n}.png`, `uri:${n}`]));
  const partFiles = { 'head__flat_face__linework.png': 'uri:head', 'ignored.txt': 'x' };
  const row = (resolution: number, v: number): SideBenchRow => ({
    resolution,
    frontMs: v,
    sideMs: v * 2,
    sideWriteMs: v * 3,
    sideFileBytes: v * 4,
    beforeJavaHeapBytes: v * 5,
    beforeNativeHeapBytes: v * 6,
    peakJavaHeapBytes: v * 7,
    peakNativeHeapBytes: v * 8,
  });

  function fakeDeps(values: number[] = [30, 10, 20]) {
    const calls: unknown[][] = [];
    const deps: SideBenchDeps = {
      native: {
        run: async (...args) => {
          calls.push(args);
          const v = values[calls.length - 1] ?? 1;
          return [row(512, v), row(1024, v * 100)];
        },
      },
      partFiles: () => partFiles,
      sideFiles: () => sideFiles,
    };
    return { calls, deps: () => deps };
  }

  it('預設跑 3 次，回傳每次結果與各尺寸中位數', async () => {
    const { calls, deps } = fakeDeps();
    const r = await runSideBench({ coat: 'short' }, deps);
    expect(calls).toHaveLength(3);
    expect(r).toMatchObject({ ok: true, data: { coat: 'short', runs: 3 } });
    const data = (r as { data: { median: SideBenchRow[]; samples: SideBenchRow[][] } }).data;
    expect(data.median).toEqual([row(512, 20), row(1024, 2000)]);
    expect(data.samples).toHaveLength(3);
  });

  it('偶數次取中間兩個的平均', async () => {
    const { deps } = fakeDeps([10, 40]);
    const r = await runSideBench({ coat: 'long', runs: '2' }, deps);
    expect((r as { data: { median: SideBenchRow[] } }).data.median[0]).toEqual(row(512, 25));
  });

  it('傳給原生端：正面母片、這隻貓的側面檔子集與轉換後的外觀', async () => {
    const { calls, deps } = fakeDeps();
    for (const coat of ['short', 'long'] as const) {
      calls.length = 0;
      await runSideBench({ coat, runs: '1' }, deps);
      const [layerFiles, sources, appearance, side] = calls[0] as [string[], string[], unknown, { layerFiles: string[]; sources: string[] }];
      expect(layerFiles).toEqual(['head__flat_face__linework.png']);
      expect(sources).toEqual(['uri:head']);
      const cat = SIDE_BENCH_CATS[coat];
      expect(appearance).toEqual({ ...toNativeAppearance(cat.appearance), coatLength: coat });
      expect(side.layerFiles.length).toBeGreaterThan(0);
      expect(side.layerFiles.length).toBeLessThan(SIDE_LAYER_NAMES.length);
      expect(side.sources).toEqual(side.layerFiles.map((f) => sideFiles[f]));
    }
  });

  it('coat 與 runs 不合法、沒有原生模組、原生失敗時回傳錯誤', async () => {
    const { calls, deps } = fakeDeps();
    for (const params of [{}, { coat: 'mid' }, { coat: 'short', runs: '0' }, { coat: 'short', runs: '11' }, { coat: 'short', runs: '1.5' }]) {
      expect((await runSideBench(params as Record<string, string>, deps)).ok).toBe(false);
    }
    expect(calls).toHaveLength(0);
    expect(await runSideBench({ coat: 'short' }, () => ({ ...deps(), native: null }))).toMatchObject({ ok: false });
    const boom = () => ({ ...deps(), native: { run: async () => Promise.reject(new Error('ERR_X: 壞了')) } });
    await expect(runSideBench({ coat: 'short' }, boom)).rejects.toThrow('ERR_X');
  });

  it('只有測試工具旗標為真時才執行', async () => {
    const seen: unknown[] = [];
    const actions = {
      sideBench: (p: Readonly<Record<string, string>>) => {
        seen.push(p);
        return { ok: true as const };
      },
    } as unknown as DeepLinkActions;
    const cmd = { cmd: 'side-bench' as const, params: { coat: 'short' } };
    expect(await handleDeepLink(cmd, actions, () => undefined)).toEqual({ ok: false, error: TEST_TOOLS_DISABLED });
    expect(seen).toHaveLength(0);
    expect((await handleDeepLink(cmd, actions, () => undefined, { testToolsEnabled: true })).ok).toBe(true);
    expect(seen).toEqual([{ coat: 'short' }]);
  });
});
