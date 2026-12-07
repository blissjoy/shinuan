/**
 * @shinuan/cat-rive-web — Rive Web Runtime 轉接套件（SHINUAN-SPIKE-RIVE-WEB，PO D3 方案 B）。
 *
 * 只接收外部傳入的 `<canvas>` 與 `.riv` 位元組；不假設頁面 DOM 結構、不 import `apps/*`；
 * 只使用 `@shinuan/cat-compositor`、`@shinuan/cat-rive-bridge` 的公開匯出。
 */

import { RIVE_ARTBOARD_NAME, RIVE_STATE_MACHINE_NAME, type CatMainSMInputs } from '@shinuan/cat-rive-bridge';
import {
  checkInputContract,
  runtimeInputTypeName,
  writeCatMainSMInputs,
  type InputContractReport,
  type InputWriteResult,
  type RuntimeInputTypeName,
  type WriteInputsOptions,
} from './inputs';
import { loadWebgl2Runtime, type LoadWebgl2RuntimeOptions } from './runtime-webgl2';
import { prepareSlotInjection, type SlotImageSet, type SlotInjectionResult } from './slots';
import type { RiveInstanceLike, RiveRuntimeFacade, StateMachineInputLike } from './types';

export * from './inputs';
export * from './slots';
export {
  MAX_INFLATED_BYTES,
  MAX_PIXEL_BYTES,
  MAX_PNG_CHUNKS,
  MAX_PNG_INPUT_BYTES,
  MAX_SLOT_PNG_DIMENSION,
  parsePngInfo,
  safeAdd,
  safeMul,
  validatePng,
  type PngValidation,
  type ValidatePngOptions,
} from './png-validate';
export * from './types';
export { loadWebgl2Runtime, type LoadWebgl2RuntimeOptions } from './runtime-webgl2';

export interface RuntimeInputInfo {
  readonly name: string;
  readonly type: RuntimeInputTypeName;
  readonly typeNumber: number;
}

/** 診斷資訊：Runtime 版本、Artboard 與 State Machine 名稱、實際讀到的 Input 清單、契約比對、槽位報告。 */
export interface CatRiveDiagnostics {
  readonly runtime: { readonly packageName: string; readonly version: string };
  readonly expectedArtboard: string;
  readonly expectedStateMachine: string;
  /** Runtime 實際讀到的 Artboard 名稱（讀不到為 `null`）。 */
  readonly artboard: string | null;
  readonly artboardMatches: boolean;
  /** Runtime 實際讀到的 State Machine 名稱清單。 */
  readonly stateMachineNames: readonly string[];
  readonly stateMachineFound: boolean;
  readonly inputs: readonly RuntimeInputInfo[];
  readonly contract: InputContractReport;
  readonly slotInjection: SlotInjectionResult;
}

export class CatRiveLoadError extends Error {
  readonly detail: unknown;
  constructor(message: string, detail?: unknown) {
    super(message);
    this.name = 'CatRiveLoadError';
    this.detail = detail;
  }
}

/** `dispose()` 之後仍呼叫 `writeInputs()` 時拋出（不論 `strict` 設定）。 */
export class CatRiveDisposedError extends Error {
  constructor() {
    super('Rive 實例已釋放（dispose 已呼叫），不得再寫入 Input');
    this.name = 'CatRiveDisposedError';
  }
}

export interface CreateCatRiveWebOptions {
  /** 外部傳入的畫布（轉接層不建立、不查詢 DOM）。 */
  readonly canvas: unknown;
  /** `.riv` 位元組。 */
  readonly rivBytes: ArrayBuffer | Uint8Array;
  readonly slotImages: SlotImageSet;
  /** 注入 Runtime；未提供時動態載入真實 `@rive-app/webgl2`（可由 `runtimeOptions` 指定 wasm URL 與版本）。 */
  readonly runtime?: RiveRuntimeFacade;
  readonly runtimeOptions?: LoadWebgl2RuntimeOptions;
  /** 預設 `ShinuanCatRoot`。 */
  readonly artboardName?: string;
  /** 預設 `CatMainSM`。 */
  readonly stateMachineName?: string;
  /** 載入逾時毫秒數（預設 30000）。 */
  readonly loadTimeoutMs?: number;
  /** 每次 State Machine 前進一格時呼叫（量測首幀與 FPS 用）。 */
  readonly onAdvance?: () => void;
}

export interface CatRiveWebHandle {
  readonly diagnostics: CatRiveDiagnostics;
  readonly instance: RiveInstanceLike;
  /** 目前 Runtime 的 Input 物件（供測試讀值）。 */
  readonly runtimeInputs: readonly StateMachineInputLike[];
  /** 依名稱寫入全部 12 個 Input；名稱或型別不符預設拋 `CatInputContractError`；`dispose()` 之後一律拋 `CatRiveDisposedError`。 */
  writeInputs(values: CatMainSMInputs, options?: WriteInputsOptions): InputWriteResult;
  dispose(): void;
}

function toArrayBuffer(bytes: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (bytes instanceof Uint8Array) {
    const copy = new ArrayBuffer(bytes.byteLength);
    new Uint8Array(copy).set(bytes);
    return copy;
  }
  return bytes;
}

/** 載入 `.riv`、注入槽位圖片，並產生診斷。載入失敗拋 `CatRiveLoadError`。 */
export async function createCatRiveWeb(options: CreateCatRiveWebOptions): Promise<CatRiveWebHandle> {
  const runtime = options.runtime ?? (await loadWebgl2Runtime(options.runtimeOptions));
  const artboardName = options.artboardName ?? RIVE_ARTBOARD_NAME;
  const stateMachineName = options.stateMachineName ?? RIVE_STATE_MACHINE_NAME;
  const timeoutMs = options.loadTimeoutMs ?? 30_000;

  const slots = await prepareSlotInjection(runtime, options.slotImages);

  // 共用錯誤清理：先 cleanup 已建立的 Rive 實例，再釋放槽位影像；冪等（只執行一次）
  let created: RiveInstanceLike | null = null;
  let cleaned = false;
  const cleanupAll = (): void => {
    if (cleaned) return;
    cleaned = true;
    try {
      created?.cleanup?.();
    } catch {
      // 清理失敗不得遮蔽原始錯誤
    }
    slots.dispose();
  };

  let instance: RiveInstanceLike;
  try {
    instance = await new Promise<RiveInstanceLike>((resolve, reject) => {
      let settled = false;
      // onLoad 在 createRive 回傳前同步觸發時，先記錄，待取得實例後再解析（先到先贏：其後的 onLoadError 忽略）
      let loadedEarly = false;
      let returned = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        cleanupAll();
        reject(new CatRiveLoadError(`載入逾時（${timeoutMs} ms）`));
      }, timeoutMs);
      const finish = (fn: () => void, failed: boolean): void => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (failed) cleanupAll();
        fn();
      };
      try {
        created = runtime.createRive({
          buffer: toArrayBuffer(options.rivBytes),
          canvas: options.canvas,
          artboard: artboardName,
          stateMachine: stateMachineName,
          autoplay: true,
          assetLoader: slots.assetLoader,
          onLoad: () => {
            if (settled || loadedEarly) return;
            if (!returned) {
              loadedEarly = true;
              return;
            }
            finish(() => resolve(created as RiveInstanceLike), false);
          },
          onLoadError: (e) => {
            if (loadedEarly) return;
            finish(() => reject(new CatRiveLoadError('Runtime 回報載入失敗', e)), true);
          },
          ...(options.onAdvance ? { onAdvance: options.onAdvance } : {}),
        });
        returned = true;
        // onLoadError 若在 createRive 回傳前同步觸發，此時 created 才有值，補做清理
        if (cleaned) created?.cleanup?.();
        else if (typeof created !== 'object' || created === null) {
          // createRive 回傳 null／undefined／非物件：無實例可用，以載入錯誤拒絕並執行既有清理
          const bad: unknown = created;
          created = null;
          finish(() => reject(new CatRiveLoadError('createRive 未回傳有效的 Rive 實例', bad)), true);
        } else if (loadedEarly) {
          finish(() => resolve(created as RiveInstanceLike), false);
        }
      } catch (e) {
        finish(() => reject(new CatRiveLoadError(`建立 Rive 實例失敗：${e instanceof Error ? e.message : String(e)}`, e)), true);
      }
    });
  } catch (e) {
    cleanupAll();
    throw e;
  }

  let runtimeInputs: StateMachineInputLike[];
  let diagnostics: CatRiveDiagnostics;
  try {
    runtimeInputs = instance.stateMachineInputs(stateMachineName) ?? [];
    const names = instance.stateMachineNames;
    if (!Array.isArray(names)) throw new TypeError('stateMachineNames 不是陣列');
    diagnostics = {
      runtime: { packageName: runtime.packageName, version: runtime.version },
      expectedArtboard: artboardName,
      expectedStateMachine: stateMachineName,
      artboard: instance.activeArtboard ?? null,
      artboardMatches: instance.activeArtboard === artboardName,
      stateMachineNames: names.slice(),
      stateMachineFound: names.includes(stateMachineName),
      inputs: runtimeInputs.map((i) => ({ name: i.name, type: runtimeInputTypeName(i.type), typeNumber: i.type })),
      contract: checkInputContract(runtimeInputs),
      slotInjection: slots.finalize(),
    };
  } catch (e) {
    cleanupAll();
    if (e instanceof CatRiveLoadError) throw e;
    throw new CatRiveLoadError(`載入後初始化失敗：${e instanceof Error ? e.message : String(e)}`, e);
  }

  let handleDisposed = false;
  return {
    diagnostics,
    instance,
    runtimeInputs,
    writeInputs: (values, opts) => {
      if (handleDisposed) throw new CatRiveDisposedError();
      return writeCatMainSMInputs(runtimeInputs, values, opts);
    },
    dispose: () => {
      handleDisposed = true;
      cleanupAll();
    },
  };
}
