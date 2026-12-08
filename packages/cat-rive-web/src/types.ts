/**
 * 轉接層對 Rive Web Runtime 的最小結構型別（SHINUAN-SPIKE-RIVE-WEB → ADR-004 Data Binding 遷移）。
 *
 * 只描述本套件實際用到的成員，讓單元測試可用假物件取代真實 Runtime；
 * 真實 `@rive-app/webgl2` 2.52.0 物件結構相容於這些介面。
 */

/** 圖片資產（`ImageAsset`）的最小結構。 */
export interface RiveFileAssetLike {
  readonly name: string;
  readonly isImage: boolean;
  readonly fileExtension?: string;
  readonly uniqueFilename?: string;
  /** 僅圖片資產具備。 */
  setRenderImage?(image: DecodedImageLike): void;
}

/** `decodeImage()` 回傳之影像（需呼叫 `unref()` 釋放）。 */
export interface DecodedImageLike {
  unref?(): void;
}

/** ViewModel Number 屬性（`viewModelInstance.number(name)`）。 */
export interface VmNumberLike {
  value: number;
}

/** ViewModel Boolean 屬性（`viewModelInstance.boolean(name)`）。 */
export interface VmBooleanLike {
  value: boolean;
}

/** ViewModel Trigger 屬性（`viewModelInstance.trigger(name)`）。 */
export interface VmTriggerLike {
  trigger(): void;
}

/** ViewModel 屬性描述（`type` 為 Runtime `DataType` 字串：`number`／`boolean`／`trigger`…）。 */
export interface ViewModelPropertyInfo {
  readonly name: string;
  readonly type: string;
}

/** `ViewModelInstance` 的最小結構。 */
export interface ViewModelInstanceLike {
  readonly viewModelName?: string;
  readonly properties: readonly ViewModelPropertyInfo[];
  number(path: string): VmNumberLike | null;
  boolean(path: string): VmBooleanLike | null;
  trigger(path: string): VmTriggerLike | null;
}

/** Rive 實例的最小結構。 */
export interface RiveInstanceLike {
  readonly activeArtboard?: string;
  readonly stateMachineNames: string[];
  /** autoBind 綁定之預設 ViewModel 實例；未綁定為 `null`。 */
  readonly viewModelInstance: ViewModelInstanceLike | null;
  cleanup?(): void;
  resizeDrawingSurfaceToCanvas?(devicePixelRatio?: number): void;
}

/** 建立 Rive 實例時使用的參數（為 `RiveParameters` 的子集）。 */
export interface RiveCreateParams {
  readonly buffer: ArrayBuffer;
  readonly canvas: unknown;
  readonly artboard: string;
  readonly stateMachine: string;
  readonly autoplay: boolean;
  /** 自動綁定預設 ViewModel 實例（Data Binding 必須為 `true`）。 */
  readonly autoBind: boolean;
  readonly assetLoader: (asset: RiveFileAssetLike, bytes: Uint8Array) => boolean;
  readonly onLoad: () => void;
  readonly onLoadError: (event: unknown) => void;
  /** 每次 State Machine 前進一格時呼叫（診斷與量測用，可省略）。 */
  readonly onAdvance?: () => void;
}

/**
 * 注入式 Runtime 門面。預設由 `loadWebgl2Runtime()` 以動態 import 取得真實的
 * `@rive-app/webgl2`；單元測試可傳入假物件。
 */
export interface RiveRuntimeFacade {
  /** Runtime 套件版本字串（診斷用，例如 `2.52.0`）。 */
  readonly version: string;
  /** Runtime 名稱（例如 `@rive-app/webgl2`）。 */
  readonly packageName: string;
  decodeImage(bytes: Uint8Array): Promise<DecodedImageLike>;
  createRive(params: RiveCreateParams): RiveInstanceLike;
}
