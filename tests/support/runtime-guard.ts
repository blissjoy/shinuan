/**
 * SHINUAN-TEST-RUNTIME-GUARD-01（Issue #147，Refs #144）：game-core 測試期執行期護欄。
 *
 * 威脅模型：#144 的 integrity 守門為詞法靜態規則，無法保證攔截以反射、字串拼接或動態索引取得
 * `Date` / `Math` 的寫法。本模組是第二層防護：在護欄「啟用（armed）」期間，只要下列禁用 API
 * 被實際呼叫，不論呼叫者以何種方式取得函式（別名、計算屬性、Reflect.apply、call/apply、
 * globalThis['Da'+'te'] 等），一律立即拋出錯誤，且錯誤訊息含 API 名稱。
 *
 * 攔截清單：
 * - Date.now()、Math.random()
 * - 無參數 new Date() 與以函式形式呼叫的 Date(...)（不論有無參數一律攔截，因函式形式會忽略參數並回傳主機當下時間字串）
 * - 依賴主機時區的 Date.prototype 方法：getHours、getMinutes、getSeconds、getMilliseconds、getDate、
 *   getDay、getMonth、getFullYear、getYear（若引擎提供）、getTimezoneOffset、toString、toDateString、
 *   toTimeString、toLocaleString、toLocaleDateString、toLocaleTimeString，
 *   以及本地時區 setter：setHours、setMinutes、setSeconds、setMilliseconds、setDate、setMonth、setFullYear、setYear（若引擎提供）。
 *
 * 不攔截（與主機無關）：有參數的 new Date(ms)（僅限 new 建構形式；函式形式 Date(x) 仍攔截）、Date.UTC、Date.parse、getTime、valueOf、
 * toISOString、toJSON 與 getUTC* / setUTC*。
 * 邊界（不宣稱攔截）：install 之前就以別名持有的原始 Date（例如 `const D = Date` 位於 install 前）
 * 仍指向原始建構子，其 `new D()`／`D()`／`D(x)` 不受攔截（僅 Date.now 與原型方法因就地包裝而共用攔截）。
 * 並行限制：armed 為模組內單一全域旗標，不支援 `it.concurrent`／`test.concurrent`
 * （並行測試可能使旗標提前解除而 fail-open）。
 * 未涵蓋（不宣稱攔截）：Intl.DateTimeFormat、performance.now、setTimeout 等其他時間或亂數來源。
 *
 * 運作方式：install() 一次性替換上述 API 為包裝函式（保留原函式，並以 Proxy 取代 globalThis.Date，
 * 並同時把 Date.prototype.constructor 換成同一個 Proxy，使 `new (x.constructor)()` 等經原型取得建構子的
 * 寫法亦受攔截）；包裝函式只在 armed 旗標為 true 時拋錯，
 * 否則轉呼叫原函式。armed 只應涵蓋測試主體，故 Vitest 執行器、逾時機制與報告
 * （在 beforeEach 之前／afterEach 之後運作）不受影響。uninstall() 完整還原原始 API。
 */

type AnyFn = (...args: unknown[]) => unknown;

const GUARDED_DATE_PROTOTYPE_METHODS = [
  'getHours',
  'getMinutes',
  'getSeconds',
  'getMilliseconds',
  'getDate',
  'getDay',
  'getMonth',
  'getFullYear',
  'getYear',
  'getTimezoneOffset',
  'toString',
  'toDateString',
  'toTimeString',
  'toLocaleString',
  'toLocaleDateString',
  'toLocaleTimeString',
  'setHours',
  'setMinutes',
  'setSeconds',
  'setMilliseconds',
  'setDate',
  'setMonth',
  'setFullYear',
  'setYear',
] as const;

interface SavedDescriptors {
  readonly OriginalDate: DateConstructor;
  readonly DateProxy: DateConstructor;
  readonly globalDateDescriptor: PropertyDescriptor;
  readonly dateNow: PropertyDescriptor;
  readonly dateCtor: PropertyDescriptor;
  readonly mathRandom: PropertyDescriptor;
  readonly prototypeMethods: ReadonlyMap<string, PropertyDescriptor>;
}

let armed = false;
let saved: SavedDescriptors | undefined;

export class RuntimeGuardError extends Error {
  public readonly apiName: string;

  public constructor(apiName: string) {
    super(`[runtime-guard] game-core 測試期禁止呼叫 ${apiName}（時間須由 Clock 注入、隨機數須由 RandomGenerator 注入）`);
    this.name = 'RuntimeGuardError';
    this.apiName = apiName;
  }
}

function wrapMethod(apiName: string, original: AnyFn): AnyFn {
  const wrapper = function (this: unknown, ...args: unknown[]): unknown {
    if (armed) {
      throw new RuntimeGuardError(apiName);
    }
    return Reflect.apply(original, this, args);
  };
  Object.defineProperty(wrapper, 'name', { value: original.name, configurable: true });
  Object.defineProperty(wrapper, 'length', { value: original.length, configurable: true });
  return wrapper;
}

/** 安裝包裝（尚未啟用，armed 為 false 時行為與原始 API 相同）。重複呼叫為 no-op。 */
export function installRuntimeGuard(): void {
  if (saved !== undefined) {
    return;
  }
  const OriginalDate = globalThis.Date;
  const globalDateDescriptor = Object.getOwnPropertyDescriptor(globalThis, 'Date');
  const dateNow = Object.getOwnPropertyDescriptor(OriginalDate, 'now');
  const dateCtor = Object.getOwnPropertyDescriptor(OriginalDate.prototype, 'constructor');
  const mathRandom = Object.getOwnPropertyDescriptor(Math, 'random');
  if (
    globalDateDescriptor === undefined ||
    dateNow === undefined ||
    dateCtor === undefined ||
    mathRandom === undefined
  ) {
    throw new Error('[runtime-guard] 無法取得 Date / Date.now / Date.prototype.constructor / Math.random 屬性描述，護欄安裝失敗');
  }

  const prototypeMethods = new Map<string, PropertyDescriptor>();
  for (const name of GUARDED_DATE_PROTOTYPE_METHODS) {
    const descriptor = Object.getOwnPropertyDescriptor(OriginalDate.prototype, name);
    if (descriptor === undefined || typeof descriptor.value !== 'function') {
      continue; // 例如引擎未提供 getYear
    }
    prototypeMethods.set(name, descriptor);
  }

  const DateProxy = new Proxy(OriginalDate, {
    apply(target, thisArg, args: unknown[]): unknown {
      // 函式形式 Date(...) 一律忽略參數並讀取主機時鐘，故不論參數數量皆攔截。
      if (armed) {
        throw new RuntimeGuardError('Date()');
      }
      return Reflect.apply(target, thisArg, args);
    },
    construct(target, args: unknown[], newTarget): object {
      if (armed && args.length === 0) {
        throw new RuntimeGuardError('new Date()');
      }
      // newTarget 為 Proxy 本身時改用原始建構子，避免產生以 Proxy 為原型鏈來源的不一致物件。
      return Reflect.construct(target, args, newTarget === DateProxy ? target : newTarget);
    },
  });

  saved = { OriginalDate, DateProxy, globalDateDescriptor, dateNow, dateCtor, mathRandom, prototypeMethods };

  Object.defineProperty(OriginalDate, 'now', {
    ...dateNow,
    value: wrapMethod('Date.now()', dateNow.value as AnyFn),
  });
  Object.defineProperty(Math, 'random', {
    ...mathRandom,
    value: wrapMethod('Math.random()', mathRandom.value as AnyFn),
  });
  for (const [name, descriptor] of prototypeMethods) {
    Object.defineProperty(OriginalDate.prototype, name, {
      ...descriptor,
      value: wrapMethod(`Date.prototype.${name}()`, descriptor.value as AnyFn),
    });
  }
  Object.defineProperty(OriginalDate.prototype, 'constructor', { ...dateCtor, value: DateProxy });
  Object.defineProperty(globalThis, 'Date', { ...globalDateDescriptor, value: DateProxy });
}

/** 完整還原原始 API 並關閉護欄。未安裝時為 no-op。 */
export function uninstallRuntimeGuard(): void {
  if (saved === undefined) {
    return;
  }
  const state = saved;
  saved = undefined;
  armed = false;
  Object.defineProperty(state.OriginalDate, 'now', state.dateNow);
  Object.defineProperty(state.OriginalDate.prototype, 'constructor', state.dateCtor);
  Object.defineProperty(Math, 'random', state.mathRandom);
  for (const [name, descriptor] of state.prototypeMethods) {
    Object.defineProperty(state.OriginalDate.prototype, name, descriptor);
  }
  // 若期間被其他機制（如 fake timers）換掉 globalThis.Date，則不覆蓋其結果。
  if (globalThis.Date === state.DateProxy) {
    Object.defineProperty(globalThis, 'Date', state.globalDateDescriptor);
  }
}

export function isRuntimeGuardInstalled(): boolean {
  return saved !== undefined;
}

export function isRuntimeGuardArmed(): boolean {
  return armed;
}

/** 啟用攔截。未安裝時拋錯，避免靜默失效。 */
export function armRuntimeGuard(): void {
  if (saved === undefined) {
    throw new Error('[runtime-guard] 尚未安裝，無法啟用');
  }
  armed = true;
}

export function disarmRuntimeGuard(): void {
  armed = false;
}

/** 於 fn 執行期間暫時停用護欄，結束（含拋錯）後還原先前的 armed 狀態。 */
export function runWithGuardDisarmed<T>(fn: () => T): T {
  const previous = armed;
  armed = false;
  try {
    return fn();
  } finally {
    armed = previous;
  }
}

/** 判定測試檔絕對路徑是否位於 `packages/game-core/test/` 底下（接受 Windows 或 POSIX 分隔符）。 */
export function isGameCoreTestFile(filepath: string): boolean {
  return /\/packages\/game-core\/test\//.test(filepath.split('\\').join('/'));
}

/**
 * 解析目前測試檔路徑（fail-closed）：依序採用第一個非空字串候選；
 * 全部不可用時拋錯，使測試執行失敗，而不是靜默不安裝護欄。
 */
export function resolveCurrentTestPath(...candidates: readonly unknown[]): string {
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.length > 0) {
      return candidate;
    }
  }
  throw new Error(
    '[runtime-guard] 無法取得目前測試檔路徑（expect.getState().testPath 與 __vitest_worker__.filepath 皆不可用），' +
      '可能是 Vitest 版本變動；為避免護欄靜默失效，測試執行中止。',
  );
}
