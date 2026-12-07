// SHINUAN-BUG-SPIKE-LOGCAT-CLI-01（Issue #155）｜spike-c-lib 純函式測試：D-07 Logcat 非物件 JSON、D-08 CLI 缺值。
// 只測純函式，不呼叫 adb、不啟動子行程。

import { describe, expect, it } from 'vitest';
import { LOG_PREFIX } from '../../apps/android-rive-spike/src/contract';
import { argValue, parseSpikeLogLine } from '../../apps/android-rive-spike/scripts/spike-c-lib';

const line = (payload?: string) => `12-07 10:00:00.000 1 1 I ReactNativeJS: ${LOG_PREFIX} evt${payload === undefined ? '' : ' ' + payload}`;

describe('parseSpikeLogLine（D-07）', () => {
  it.each(['null', '[]', '[1]', '"str"', '123', 'true'])('非物件 JSON %s 轉為 { unparsed }', (p) => {
    const e = parseSpikeLogLine(line(p))!;
    expect(e.event).toBe('evt');
    expect(e.data).toEqual({ unparsed: p });
    expect(() => (e.data as { runId?: unknown }).runId).not.toThrow();
    expect(e.data.runId).toBeUndefined();
    expect(e.line).toBe(line(p));
  });

  it('合法物件原樣保留', () => {
    expect(parseSpikeLogLine(line('{"runId":"r1"}'))!.data).toEqual({ runId: 'r1' });
  });

  it('無 payload 為 {}', () => {
    const e = parseSpikeLogLine(line())!;
    expect(e.event).toBe('evt');
    expect(e.data).toEqual({});
  });

  it('非法 JSON 為 { unparsed }', () => {
    expect(parseSpikeLogLine(line('{oops'))!.data).toEqual({ unparsed: '{oops' });
  });

  it('不含前綴的行回傳 null', () => {
    expect(parseSpikeLogLine('unrelated line')).toBeNull();
  });
});

describe('argValue（D-08）', () => {
  it('回傳旗標後的值', () => {
    expect(argValue('serial', ['node', 'x', '--serial', 'abc'])).toBe('abc');
  });

  it('下一個 token 為旗標時拋錯並指出旗標名稱', () => {
    expect(() => argValue('serial', ['node', 'x', '--serial', '--out', 'x'])).toThrow('--serial 缺少值');
  });

  it('旗標位於最後時拋錯', () => {
    expect(() => argValue('serial', ['node', 'x', '--serial'])).toThrow('--serial 缺少值');
  });

  it('未提供旗標回傳 undefined', () => {
    expect(argValue('serial', ['node', 'x', '--out', 'y'])).toBeUndefined();
  });
});
