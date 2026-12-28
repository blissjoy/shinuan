/**
 * @shinuan/cat-rive-web — Rive Web Runtime 轉接套件（SHINUAN-SPIKE-RIVE-WEB，PO D3 方案 B）。
 *
 * 只接收外部傳入的 `<canvas>` 與 `.riv` 位元組；不假設頁面 DOM 結構、不 import `apps/*`；
 * 只使用 `@shinuan/cat-compositor`、`@shinuan/cat-rive-bridge` 的公開匯出。
 */

import { FACE_LINE_SLOT_NAMES } from '@shinuan/cat-compositor';
import { RIVE_ARTBOARD_NAME, RIVE_STATE_MACHINE_NAME, type CatMainVMProperties } from '@shinuan/cat-rive-bridge';
import {
  checkViewModelContract,
  readCatMainVMProperties,
  runtimeVmTypeName,
  writeCatMainVMProperties,
  type RuntimeVmTypeName,
  type VmContractReport,
  type VmWriteResult,
  type WriteVmOptions,
} from './inputs';
import { loadWebgl2Runtime, type LoadWebgl2RuntimeOptions } from './runtime-webgl2';
import { prepareSlotInjection, type SlotImageSet, type SlotInjectionResult } from './slots';
import type { RiveInstanceLike, RiveRuntimeFacade, ViewModelInstanceLike } from './types';

export * from './inputs';
export * from './slots';
export * from './manifest';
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

export interface RuntimeVmPropertyInfo {
  readonly name: string;
  readonly type: RuntimeVmTypeName;
  /** Runtime 原始 `DataType` 字串。 */
  readonly typeName: string;
}

/** 診斷資訊：Runtime 版本、Artboard 與 State Machine 名稱、實際讀到的 ViewModel 屬性清單、契約比對、槽位報告。 */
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
  /** autoBind 是否取得 `viewModelInstance`。 */
  readonly viewModelBound: boolean;
  readonly viewModelName: string | null;
  readonly properties: readonly RuntimeVmPropertyInfo[];
  readonly contract: VmContractReport;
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

/** `dispose()` 之後仍呼叫 `writeProperties()` 時拋出（不論 `strict` 設定）。 */
export class CatRiveDisposedError extends Error {
  constructor() {
    super('Rive 實例已釋放（dispose 已呼叫），不得再寫入 ViewModel 屬性');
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
  /**
   * 體型骨架初始值：於 Runtime 載入完成、畫第一格之前寫入 `bodyShapeIndex`，避免先以預設骨架顯示再跳動。
   * 未提供時不寫入（新實例之預設值為 0）。屬性不存在時不寫入，由 `diagnostics.contract` 回報。
   */
  readonly initialBodyShapeIndex?: number;
}

export interface CatRiveWebHandle {
  readonly diagnostics: CatRiveDiagnostics;
  readonly instance: RiveInstanceLike;
  /** autoBind 綁定之 `viewModelInstance`（未綁定為 `null`；供測試讀值）。 */
  readonly viewModelInstance: ViewModelInstanceLike | null;
  /** 讀回 Number／Boolean 屬性目前值（Trigger 為 `null`）。 */
  readProperties(): Record<string, number | boolean | null>;
  /** 依名稱寫入全部 14 個 VM 屬性；名稱或型別不符預設拋 `CatVmContractError`；`dispose()` 之後一律拋 `CatRiveDisposedError`。 */
  writeProperties(values: CatMainVMProperties, options?: WriteVmOptions): VmWriteResult;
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

  // Runtime 於 onLoad 返回後立即同步畫第一格，故須在 onLoad 內寫入；失敗先記錄，載入後統一清理並拋出。
  let initialWriteError: unknown = null;
  const writeInitialBodyShape = (): void => {
    if (options.initialBodyShapeIndex === undefined) return;
    try {
      const prop = created?.viewModelInstance?.number('bodyShapeIndex');
      if (prop) prop.value = options.initialBodyShapeIndex;
    } catch (e) {
      initialWriteError = e ?? new Error('未知錯誤');
    }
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
          autoBind: true,
          assetLoader: slots.assetLoader,
          onLoad: () => {
            if (settled || loadedEarly) return;
            if (!returned) {
              loadedEarly = true;
              return;
            }
            if (!cleaned) writeInitialBodyShape();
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
          writeInitialBodyShape();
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

  let vmInstance: ViewModelInstanceLike | null;
  let diagnostics: CatRiveDiagnostics;
  try {
    if (initialWriteError !== null) throw initialWriteError;
    vmInstance = instance.viewModelInstance ?? null;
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
      viewModelBound: vmInstance !== null,
      viewModelName: vmInstance?.viewModelName ?? null,
      properties: (vmInstance?.properties ?? []).map((p) => ({ name: p.name, type: runtimeVmTypeName(p.type), typeName: p.type })),
      contract: checkViewModelContract(vmInstance),
      slotInjection: slots.finalize(),
    };
    // 嘴線與閉眼線必備：解碼或套用失敗時不得顯示缺嘴、缺眼的貓。
    const badLine = diagnostics.slotInjection.slots.find((s) => s.status === 'error' && (FACE_LINE_SLOT_NAMES as readonly string[]).includes(s.slot));
    if (badLine) throw new CatRiveLoadError(`${badLine.slot} 無法使用：${badLine.reason ?? '未知'}`);
  } catch (e) {
    cleanupAll();
    if (e instanceof CatRiveLoadError) throw e;
    throw new CatRiveLoadError(`載入後初始化失敗：${e instanceof Error ? e.message : String(e)}`, e);
  }

  let handleDisposed = false;
  return {
    diagnostics,
    instance,
    viewModelInstance: vmInstance,
    readProperties: () => readCatMainVMProperties(vmInstance),
    writeProperties: (values, opts) => {
      if (handleDisposed) throw new CatRiveDisposedError();
      return writeCatMainVMProperties(vmInstance, values, opts);
    },
    dispose: () => {
      handleDisposed = true;
      cleanupAll();
    },
  };
}
