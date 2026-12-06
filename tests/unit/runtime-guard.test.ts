/**
 * 護欄自身測試（SHINUAN-TEST-RUNTIME-GUARD-01，Issue #147）。
 * 本檔位於 tests/unit/（setupFiles 不會對其安裝），故由本檔自行安裝並於每個測試啟用護欄，以模擬 setup 檔對 game-core 測試檔的行為。
 * 本檔刻意以多種間接方式取得禁用 API，驗證「實際呼叫」被攔截。
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  RuntimeGuardError,
  armRuntimeGuard,
  disarmRuntimeGuard,
  installRuntimeGuard,
  isGameCoreTestFile,
  isRuntimeGuardArmed,
  isRuntimeGuardInstalled,
  resolveCurrentTestPath,
  runWithGuardDisarmed,
  uninstallRuntimeGuard,
} from '../support/runtime-guard';

const PROTO_METHODS = [
  'getHours',
  'getMinutes',
  'getSeconds',
  'getMilliseconds',
  'getDate',
  'getDay',
  'getMonth',
  'getFullYear',
  'getTimezoneOffset',
  'toString',
  'toDateString',
  'toTimeString',
  'toLocaleString',
  'toLocaleDateString',
  'toLocaleTimeString',
] as const;
const PROTO_SETTERS = ['setHours', 'setMinutes', 'setSeconds', 'setMilliseconds', 'setDate', 'setMonth', 'setFullYear'] as const;

const FIXED_MS = Date.UTC(2026, 0, 2, 3, 4, 5, 6);
// 於模組載入（早於 install）時持有的原始 Date 別名，用來記錄護欄邊界。
const PreInstallDate = Date;

function expectGuardError(fn: () => unknown, apiName: string): void {
  let caught: unknown;
  try {
    fn();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(RuntimeGuardError);
  expect((caught as Error).message).toContain(apiName);
}

// 模擬 setup 檔對 game-core 測試檔的行為：安裝、每測試啟用、結束還原。
beforeAll(() => {
  installRuntimeGuard();
});
beforeEach(() => {
  armRuntimeGuard();
});
afterEach(() => {
  disarmRuntimeGuard();
});
afterAll(() => {
  uninstallRuntimeGuard();
});

describe('runtime-guard：範圍判定與啟用狀態', () => {
  it('isGameCoreTestFile 只對 packages/game-core/test/ 底下檔案為 true（含 Windows 分隔符）', () => {
    expect(isGameCoreTestFile('D:/Joy codes/shinuan/packages/game-core/test/time-engine.test.ts')).toBe(true);
    expect(isGameCoreTestFile('D:\\Joy codes\\shinuan\\packages\\game-core\\test\\x.test.ts')).toBe(true);
    expect(isGameCoreTestFile('/repo/packages/config-loader/test/a.test.ts')).toBe(false);
    expect(isGameCoreTestFile('/repo/packages/game-core/src/a.ts')).toBe(false);
    expect(isGameCoreTestFile('/repo/tests/unit/runtime-guard.test.ts')).toBe(false);
    expect(isGameCoreTestFile('')).toBe(false);
  });

  it('本檔已安裝並啟用護欄', () => {
    expect(isRuntimeGuardInstalled()).toBe(true);
    expect(isRuntimeGuardArmed()).toBe(true);
  });
});

describe('runtime-guard：測試檔路徑解析（fail-closed）', () => {
  it('採用第一個非空字串候選', () => {
    expect(resolveCurrentTestPath('/a/b.test.ts', '/c/d.test.ts')).toBe('/a/b.test.ts');
    expect(resolveCurrentTestPath(undefined, '', '/c/d.test.ts')).toBe('/c/d.test.ts');
  });

  it('全部不可用時拋錯且訊息說明原因，不得靜默回傳', () => {
    expect(() => resolveCurrentTestPath(undefined, undefined)).toThrow('無法取得目前測試檔路徑');
    expect(() => resolveCurrentTestPath('', 42, null)).toThrow('護欄靜默失效');
    expect(() => resolveCurrentTestPath()).toThrow('[runtime-guard]');
  });
});

describe('runtime-guard：Date.now / Math.random', () => {
  it('直接呼叫拋錯並指明 API 名稱', () => {
    expectGuardError(() => Date.now(), 'Date.now()');
    expectGuardError(() => Math.random(), 'Math.random()');
  });

  it('別名、計算屬性、Reflect.apply、call/apply、字串拼接取得後呼叫皆拋錯', () => {
    const nowAlias = Date.now;
    const randomAlias = Math.random;
    expectGuardError(() => nowAlias(), 'Date.now()');
    expectGuardError(() => randomAlias(), 'Math.random()');
    expectGuardError(() => (Reflect.get(Date, 'no' + 'w') as () => number)(), 'Date.now()');
    expectGuardError(() => (Reflect.get(Math, 'ran' + 'dom') as () => number)(), 'Math.random()');
    expectGuardError(() => Reflect.apply(Date.now, Date, []), 'Date.now()');
    expectGuardError(() => Reflect.apply(Math.random, Math, []), 'Math.random()');
    expectGuardError(() => Date.now.call(Date), 'Date.now()');
    expectGuardError(() => Math.random.apply(Math, []), 'Math.random()');
    expectGuardError(() => (Reflect.get(Reflect.get(globalThis, 'Da' + 'te') as object, 'now') as () => number)(), 'Date.now()');
  });
});

describe('runtime-guard：無參數 new Date() 與 Date()', () => {
  it('直接呼叫拋錯', () => {
    expectGuardError(() => new Date(), 'new Date()');
    expectGuardError(() => (Date as unknown as () => string)(), 'Date()');
  });

  it('別名、計算屬性、Reflect.construct/apply、globalThis 動態取得皆拋錯', () => {
    const D = Date;
    expectGuardError(() => new D(), 'new Date()');
    expectGuardError(() => (D as unknown as () => string)(), 'Date()');
    expectGuardError(() => Reflect.construct(Date, []), 'new Date()');
    expectGuardError(() => Reflect.apply(Date as unknown as () => string, undefined, []), 'Date()');
    expectGuardError(() => new (Reflect.get(globalThis, 'Da' + 'te') as new () => Date)(), 'new Date()');
  });

  it('函式形式 Date(x) 即使有參數也拋錯（函式形式忽略參數並讀取主機時鐘），含別名、Reflect.apply、call/apply', () => {
    const callable = Date as unknown as (...a: unknown[]) => string;
    const D = callable;
    expectGuardError(() => callable(123), 'Date()');
    expectGuardError(() => callable('anything'), 'Date()');
    expectGuardError(() => callable(2026, 0, 2), 'Date()');
    expectGuardError(() => D(FIXED_MS), 'Date()');
    expectGuardError(() => Reflect.apply(callable, undefined, [123]), 'Date()');
    expectGuardError(() => callable.call(undefined, 123), 'Date()');
    expectGuardError(() => callable.apply(undefined, ['anything']), 'Date()');
    expectGuardError(() => (Reflect.get(globalThis, 'Da' + 'te') as (...a: unknown[]) => string)(123), 'Date()');
    const instance = new Date(FIXED_MS);
    expectGuardError(() => (Object.getPrototypeOf(instance).constructor as (...a: unknown[]) => string)(123), 'Date()');
    // 有參數的 new Date(ms) 建構形式仍正常
    expect(new Date(FIXED_MS).getTime()).toBe(FIXED_MS);
    expect(Reflect.construct(Date, [FIXED_MS]).getTime()).toBe(FIXED_MS);
    const Ctor = Date;
    expect(new Ctor(FIXED_MS).getTime()).toBe(FIXED_MS);
  });

  it('經由 Date.prototype.constructor 取得建構子的無參數呼叫皆拋錯', () => {
    const instance = new Date(FIXED_MS);
    expectGuardError(() => new (instance.constructor as new () => Date)(), 'new Date()');
    expectGuardError(() => new (Date.prototype.constructor as new () => Date)(), 'new Date()');
    expectGuardError(() => (Object.getPrototypeOf(instance).constructor as () => string)(), 'Date()');
    // 有參數者仍正常
    expect(new (instance.constructor as new (ms: number) => Date)(FIXED_MS).getTime()).toBe(FIXED_MS);
  });

  it('已知邊界：install 前以別名持有的原始 Date，其 new／呼叫不受攔截（Date.now 與原型方法因就地包裝仍受攔截）', () => {
    expect(PreInstallDate).not.toBe(Date);
    expect(new PreInstallDate()).toBeInstanceOf(PreInstallDate);
    expect(typeof (PreInstallDate as unknown as () => string)()).toBe('string');
    expectGuardError(() => PreInstallDate.now(), 'Date.now()');
    expectGuardError(() => new PreInstallDate(FIXED_MS).getHours(), 'Date.prototype.getHours()');
  });
});

describe('runtime-guard：依賴主機時區的 Date.prototype 方法', () => {
  const d = new Date(FIXED_MS);

  it('清單中每個 getter／格式化方法直接呼叫都拋錯', () => {
    for (const name of PROTO_METHODS) {
      expectGuardError(() => (Reflect.get(d, name) as () => unknown).call(d), `Date.prototype.${name}()`);
    }
    if (typeof (d as unknown as { getYear?: unknown }).getYear === 'function') {
      expectGuardError(() => (d as unknown as { getYear(): number }).getYear(), 'Date.prototype.getYear()');
    }
  });

  it('已 deprecated 的 getYear（若引擎提供）直接與間接呼叫皆拋錯', () => {
    const fn = Reflect.get(Date.prototype, 'getYear') as ((...a: unknown[]) => unknown) | undefined;
    if (typeof fn !== 'function') {
      return; // 引擎未提供 getYear
    }
    expectGuardError(() => fn.call(d), 'Date.prototype.getYear()');
    expectGuardError(() => fn.apply(d, []), 'Date.prototype.getYear()');
    expectGuardError(() => Reflect.apply(fn, d, []), 'Date.prototype.getYear()');
    expectGuardError(() => (Reflect.get(d, 'get' + 'Year') as () => unknown).call(d), 'Date.prototype.getYear()');
  });

  it('清單中每個本地時區 setter 直接呼叫都拋錯', () => {
    for (const name of PROTO_SETTERS) {
      expectGuardError(() => (Reflect.get(d, name) as (n: number) => unknown).call(d, 1), `Date.prototype.${name}()`);
    }
  });

  it('已 deprecated 的本地時區 setter setYear（若引擎提供）直接與間接呼叫皆拋錯', () => {
    const fn = Reflect.get(Date.prototype, 'setYear') as ((...a: unknown[]) => unknown) | undefined;
    if (typeof fn !== 'function') {
      return; // 引擎未提供 setYear
    }
    expectGuardError(() => fn.call(d, 2030), 'Date.prototype.setYear()');
    expectGuardError(() => fn.apply(d, [2030]), 'Date.prototype.setYear()');
    expectGuardError(() => Reflect.apply(fn, d, [2030]), 'Date.prototype.setYear()');
    expectGuardError(() => (Reflect.get(d, 'set' + 'Year') as (n: number) => unknown).call(d, 2030), 'Date.prototype.setYear()');
  });

  it('別名、計算屬性、Reflect.apply、call/apply、原型直接取得皆拋錯', () => {
    for (const name of [...PROTO_METHODS, ...PROTO_SETTERS]) {
      const fn = Reflect.get(Date.prototype, name) as (...a: unknown[]) => unknown;
      expectGuardError(() => fn.call(d, 1), `Date.prototype.${name}()`);
      expectGuardError(() => fn.apply(d, [1]), `Date.prototype.${name}()`);
      expectGuardError(() => Reflect.apply(fn, d, [1]), `Date.prototype.${name}()`);
    }
    const alias = d.getHours;
    expectGuardError(() => alias.call(d), 'Date.prototype.getHours()');
    expectGuardError(() => `${d}`, 'Date.prototype.toString()');
  });
});

describe('runtime-guard：與主機無關的用法不得被攔截', () => {
  it('有參數的 new Date / Date.UTC / Date.parse / getTime / valueOf / toISOString / toJSON / UTC getter 與 setter 正常', () => {
    const d = new Date(FIXED_MS);
    expect(d.getTime()).toBe(FIXED_MS);
    expect(d.valueOf()).toBe(FIXED_MS);
    expect(d.toISOString()).toBe('2026-01-02T03:04:05.006Z');
    expect(d.toJSON()).toBe('2026-01-02T03:04:05.006Z');
    expect(Date.UTC(2026, 0, 2, 3, 4, 5, 6)).toBe(FIXED_MS);
    expect(Date.parse('2026-01-02T03:04:05.006Z')).toBe(FIXED_MS);
    expect(new Date(2026, 0, 2).getTime()).toBeTypeOf('number');
    expect(new Date('2026-01-02T00:00:00Z').getTime()).toBe(Date.UTC(2026, 0, 2));
    expect(d.getUTCFullYear()).toBe(2026);
    expect(d.getUTCMonth()).toBe(0);
    expect(d.getUTCDate()).toBe(2);
    expect(d.getUTCDay()).toBe(5);
    expect(d.getUTCHours()).toBe(3);
    expect(d.getUTCMinutes()).toBe(4);
    expect(d.getUTCSeconds()).toBe(5);
    expect(d.getUTCMilliseconds()).toBe(6);
    d.setUTCHours(10);
    d.setUTCMinutes(11);
    d.setUTCSeconds(12);
    d.setUTCMilliseconds(13);
    d.setUTCDate(15);
    d.setUTCMonth(5);
    d.setUTCFullYear(2030);
    expect(d.toISOString()).toBe('2030-06-15T10:11:12.013Z');
    expect(new Date(FIXED_MS) instanceof Date).toBe(true);
    expect(Object.prototype.toString.call(d)).toBe('[object Date]');
  });
});

describe('runtime-guard：啟用／還原生命週期', () => {
  it('disarm 後行為恢復，再 arm 後重新攔截', () => {
    try {
      disarmRuntimeGuard();
      expect(isRuntimeGuardArmed()).toBe(false);
      expect(Date.now()).toBeTypeOf('number');
      const r = Math.random();
      expect(r).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThan(1);
      expect(new Date()).toBeInstanceOf(Date);
      expect(typeof (Date as unknown as () => string)()).toBe('string');
      expect(new Date(FIXED_MS).getHours()).toBeTypeOf('number');
      expect(new Date(FIXED_MS).toString()).toBeTypeOf('string');
    } finally {
      armRuntimeGuard();
    }
    expectGuardError(() => Date.now(), 'Date.now()');
  });

  it('runWithGuardDisarmed 結束後還原；fn 拋錯也不殘留停用狀態', () => {
    expect(runWithGuardDisarmed(() => Date.now())).toBeTypeOf('number');
    expect(isRuntimeGuardArmed()).toBe(true);
    expect(() =>
      runWithGuardDisarmed(() => {
        throw new Error('boom');
      }),
    ).toThrow('boom');
    expect(isRuntimeGuardArmed()).toBe(true);
    expectGuardError(() => Math.random(), 'Math.random()');
  });

  it('護欄錯誤被攔截後 armed 狀態不變，後續呼叫仍會再次拋錯', () => {
    expect(() => Date.now()).toThrow(RuntimeGuardError);
    expect(isRuntimeGuardArmed()).toBe(true);
    expect(() => Date.now()).toThrow(RuntimeGuardError);
  });

  it('uninstall 完整還原原始 API；重新 install 後恢復包裝', () => {
    const wrappedDate = Date;
    const wrappedNow = Date.now;
    const wrappedRandom = Math.random;
    const wrappedGetHours = Date.prototype.getHours;
    const wrappedCtor = Date.prototype.constructor;
    try {
      uninstallRuntimeGuard();
      expect(isRuntimeGuardInstalled()).toBe(false);
      expect(isRuntimeGuardArmed()).toBe(false);
      expect(Date).not.toBe(wrappedDate);
      expect(Date.now).not.toBe(wrappedNow);
      expect(Math.random).not.toBe(wrappedRandom);
      expect(Date.prototype.getHours).not.toBe(wrappedGetHours);
      expect(Date.prototype.constructor).not.toBe(wrappedCtor);
      expect(Date.prototype.constructor).toBe(Date);
      expect(Date.now()).toBeTypeOf('number');
      expect(Math.random()).toBeTypeOf('number');
      expect(new Date()).toBeInstanceOf(Date);
      expect(new Date(FIXED_MS).getHours()).toBeTypeOf('number');
      expect(() => armRuntimeGuard()).toThrow('尚未安裝');
      uninstallRuntimeGuard(); // 重複呼叫為 no-op
    } finally {
      installRuntimeGuard();
      armRuntimeGuard();
    }
    expect(isRuntimeGuardInstalled()).toBe(true);
    expectGuardError(() => Date.now(), 'Date.now()');
    expectGuardError(() => new Date(), 'new Date()');
    expectGuardError(() => new Date(FIXED_MS).getHours(), 'Date.prototype.getHours()');
    expectGuardError(() => new (Date.prototype.constructor as new () => Date)(), 'new Date()');
  });

  it('installRuntimeGuard 重複呼叫為 no-op，不會疊加包裝', () => {
    const before = Date.now;
    installRuntimeGuard();
    expect(Date.now).toBe(before);
  });
});
