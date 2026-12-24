import { describe, expect, it } from 'vitest';
import { DEEPLINK_COMMANDS, parseDeepLink } from '../src/debug/deeplink';

describe('parseDeepLink', () => {
  it('解析指令與參數', () => {
    expect(parseDeepLink('shinuanvslice://c?cmd=seed&value=42')).toEqual({ cmd: 'seed', params: { value: '42' } });
  });

  it('20 個指令皆可解析（含 #190 兩個 codec-verify 指令、D21 litter、#212 四個 R1 指令與 #325 兩個橋接測試指令）', () => {
    expect(DEEPLINK_COMMANDS).toHaveLength(20);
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
