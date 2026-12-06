/**
 * SHINUAN-BUG-QA-P1-01（Issue #144）：M7-01／M7-02／M7-03 回歸測試（原探針 p1-m7-01／02／03 轉正）。
 */
import { describe, expect, it } from 'vitest';
import {
  createFixtureDataSource,
  createInitialFlowState,
  dispatchFlowAction,
  normalizePetName,
  validatePetName,
  type FlowAction,
  type FlowState,
} from '../src/index';
import { parseFixtureCore } from '../src/schema';
import { readFixtureJson } from './support';

const source = createFixtureDataSource(readFixtureJson());
const FATHER = 'sys-exotic-m-cream-tabby';
const MOTHER = 'sys-exotic-f-tortoiseshell';

function ok(state: FlowState, action: FlowAction): FlowState {
  const r = dispatchFlowAction(source, state, action);
  if (!r.ok) throw new Error(`${r.error.code}: ${r.error.message}`);
  return r.state;
}

function reachNaming(): FlowState {
  let s = createInitialFlowState(source);
  s = ok(s, { type: 'SELECT_PARENTS', fatherParentId: FATHER, motherParentId: MOTHER });
  s = ok(s, { type: 'CONFIRM_PAIRING' });
  s = ok(s, { type: 'VIEW_KITTEN', kittenId: s.litter!.kittens[0]!.kitten.kittenId });
  return ok(s, { type: 'CHOOSE_KITTEN' });
}

describe('M7-01：dispatchFlowAction Hostile action accessor 不外拋', () => {
  it('Proxy：讀取 type 拋錯 → INVALID_ACTION，state 不變', () => {
    const state = createInitialFlowState(source);
    const malformed = new Proxy({}, {
      get(_t, key) {
        if (key === 'type') throw new Error('hostile action accessor');
        return undefined;
      },
    });
    const r = dispatchFlowAction(source, state, malformed as never);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.code).toBe('INVALID_ACTION');
    expect(r.state).toBe(state);
  });

  it('type 合法但其他欄位 getter 拋錯 → 拒絕、state 不變', () => {
    const state = createInitialFlowState(source);
    const action = { type: 'SELECT_PARENTS', motherParentId: MOTHER };
    Object.defineProperty(action, 'fatherParentId', {
      get() {
        throw new Error('hostile field');
      },
      enumerable: true,
    });
    const r = dispatchFlowAction(source, state, action as never);
    expect(r.ok).toBe(false);
    expect(r.state).toBe(state);
  });

  it('CONFIRM_NAME 之 name getter 拋錯 → 拒絕，仍停留在 NAMING', () => {
    const state = reachNaming();
    const action = { type: 'CONFIRM_NAME' };
    Object.defineProperty(action, 'name', {
      get() {
        throw new Error('hostile name');
      },
      enumerable: true,
    });
    const r = dispatchFlowAction(source, state, action as never);
    expect(r.ok).toBe(false);
    expect(r.state.step).toBe('NAMING');
  });

  it.each([null, undefined, 42, 'RESET'])('非物件 action %s 仍回 INVALID_ACTION', (bad) => {
    const state = createInitialFlowState(source);
    const r = dispatchFlowAction(source, state, bad as never);
    expect(r.ok).toBe(false);
    expect(r.state).toBe(state);
  });
});

describe('M7-02：parseFixtureCore Hostile fixture accessor 不外拋', () => {
  it('Proxy：讀取 schemaVersion 拋錯 → ok:false', () => {
    const hostile = new Proxy({ schemaVersion: 1 }, {
      get(target, key, receiver) {
        if (key === 'schemaVersion') throw new Error('hostile fixture accessor');
        return Reflect.get(target, key, receiver);
      },
    });
    let result: ReturnType<typeof parseFixtureCore> | undefined;
    expect(() => {
      result = parseFixtureCore(hostile);
    }).not.toThrow();
    expect(result?.ok).toBe(false);
    if (result && !result.ok) expect(result.issues.length).toBeGreaterThan(0);
  });

  it('巢狀 entries 元素之 getter 拋錯 → ok:false', () => {
    const fixture = JSON.parse(JSON.stringify(readFixtureJson())) as { entries: Record<string, unknown>[] };
    Object.defineProperty(fixture.entries[0], 'seed', {
      get() {
        throw new Error('hostile nested');
      },
      enumerable: true,
    });
    expect(parseFixtureCore(fixture).ok).toBe(false);
  });

  it('合法夾具仍通過', () => {
    expect(parseFixtureCore(readFixtureJson()).ok).toBe(true);
  });
});

describe('M7-03：寵物命名硬化（trim → 控制字元 → 純不可見 → 1～12 碼點）', () => {
  const accepted: Array<[string, string]> = [
    ['1 碼點中文', '貓'],
    ['12 碼點', '一二三四五六七八九十十一'],
    ['組合記號 e + U+0301（2 碼點）', 'e\u0301'],
    ['含 ZWJ 之家庭 emoji（7 碼點）', '👨\u200D👩\u200D👧\u200D👦'],
    ['前後空白會被 trim', ' 貓 '],
    ['trim 後恰 12 碼點', ` ${'字'.repeat(12)} `],
    ['中段空白保留', '小 橘'],
  ];
  it.each(accepted)('接受：%s', (_label, name) => {
    expect(validatePetName(name)).toBeNull();
    expect(normalizePetName(name)).toBe(name.trim());
  });

  const rejected: Array<[string, unknown]> = [
    ['空字串', ''],
    ['純空白', '   '],
    ['僅 tab', '\t'],
    ['僅換行', '\n'],
    ['NUL U+0000', '\u0000'],
    ['夾雜 NUL', '小\u0000橘'],
    ['C0 U+001F', '貓\u001F'],
    ['DEL U+007F', '貓\u007F'],
    ['C1 U+0080', '\u0080貓'],
    ['C1 U+009F', '貓\u009F'],
    ['中段換行', '小\n橘'],
    ['純 ZWJ U+200D', '\u200D'],
    ['純 ZWNJ U+200C', '\u200C'],
    ['純 ZWSP U+200B', '\u200B'],
    ['純 WJ U+2060', '\u2060'],
    ['多個零寬字元混合', '\u200B\u200C\u200D'],
    ['空白加零寬字元', ' \u200D '],
    ['trim 後 13 碼點', ` ${'字'.repeat(13)} `],
    ['非字串 null', null],
    ['非字串 數字', 12],
  ];
  it.each(rejected)('拒絕：%s', (_label, name) => {
    expect(validatePetName(name)?.code).toBe('INVALID_NAME');
    expect(normalizePetName(name)).toBeNull();
  });

  const bidiCodePoints = [
    0x202a, 0x202b, 0x202c, 0x202d, 0x202e, 0x2066, 0x2067, 0x2068, 0x2069,
  ];
  const bidiCases = bidiCodePoints.flatMap((cp) => {
    const ch = String.fromCodePoint(cp);
    const hex = `U+${cp.toString(16).toUpperCase()}`;
    return [
      [`${hex} 頭`, `${ch}小橘`],
      [`${hex} 中`, `小${ch}橘`],
      [`${hex} 尾`, `小橘${ch}`],
    ] as Array<[string, string]>;
  });
  it.each(bidiCases)('拒絕雙向覆寫／隔離字元：%s', (_label, name) => {
    expect(validatePetName(name)?.code).toBe('INVALID_NAME');
    expect(normalizePetName(name)).toBeNull();
  });

  it('CONFIRM_NAME：以 trim 後名稱領養；非法名稱停留 NAMING 且 state 不變', () => {
    const naming = reachNaming();
    const good = dispatchFlowAction(source, naming, { type: 'CONFIRM_NAME', name: '  小橘  ' });
    expect(good.ok).toBe(true);
    if (good.ok) expect(good.state.adopted?.name).toBe('小橘');
    for (const name of ['\u200D', '\u0000', '\t', '   ']) {
      const bad = dispatchFlowAction(source, naming, { type: 'CONFIRM_NAME', name });
      expect(bad.ok).toBe(false);
      if (!bad.ok) expect(bad.error.code).toBe('INVALID_NAME');
      expect(bad.state).toBe(naming);
    }
  });
});
