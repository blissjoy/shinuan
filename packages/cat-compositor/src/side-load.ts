/**
 * 側面圖載入規則（#292 B1；契約 §3.1.2），手機與網頁共用。
 *
 * 只決定要不要載入、載入哪些檔、結果能不能用；下載、解碼與合成由各端負責。純函式，零平台 I/O。
 */

import type { PetAppearance } from '../../contracts/src/index';
import { SUPPORTED_RESOLUTIONS, type CompositorResolution } from './asset-pool';
import { SIDE_SLOT_NAMES } from './constants';
import { SIDE_LOOK_TAG } from './mask-edges';
import type { ExtendedVisualOptions } from './options';
import { SIDE_LAYER_NAMES } from './side-assets';
import { listSideLayersToPreload } from './side-preload';
import type { AvailableLayerKeys } from './warning-predictor';

/** 側面圖的開關與輸出尺寸。 */
export interface SideLoadOptions {
  readonly enabled: boolean;
  /** 側面槽輸出邊長，與正面槽無關。 */
  readonly resolution: CompositorResolution;
}

/** 預設關閉、512（契約 §3.1.2）；1024 供實機量測比較，改預設須先有量測依據（M-292-17、29）。 */
export const DEFAULT_SIDE_LOAD_OPTIONS: SideLoadOptions = Object.freeze({ enabled: false, resolution: 512 });

/** 補上預設值；只有明確的 `true` 才啟用。尺寸不是 512／1024 時拋錯。 */
export function resolveSideLoadOptions(options: Partial<SideLoadOptions> = {}): SideLoadOptions {
  const resolution = options.resolution ?? DEFAULT_SIDE_LOAD_OPTIONS.resolution;
  if (!(SUPPORTED_RESOLUTIONS as readonly number[]).includes(resolution)) {
    throw new RangeError(`cat-compositor：不支援之側面槽解析度 ${String(resolution)}（僅 512／1024）`);
  }
  return Object.freeze({ enabled: options.enabled === true, resolution });
}

/**
 * 首頁、放養與網頁共用的側走選項（#292 B4）。各入口都要傳這一份，設定不同會互相清掉快取並取消對方。
 * 已開啟；素材全缺或載入失敗時改用正面圖。
 */
export const SIDE_WALK_LOAD_OPTIONS: SideLoadOptions = resolveSideLoadOptions({ enabled: true, resolution: 512 });

/** 快取識別：關閉時沿用原識別；啟用時加上尺寸與側面圖修整標籤，避免不同設定互相沿用。 */
export function sideCacheId(baseId: string, options: SideLoadOptions): string {
  return options.enabled ? `${baseId}|side-${options.resolution}|edge-${SIDE_LOOK_TAG}` : baseId;
}

export type SideSetStatus = 'absent' | 'incomplete' | 'complete';

export interface SideSetCheck {
  readonly status: SideSetStatus;
  readonly missing: readonly string[];
}

function checkSet(required: readonly string[], names: Iterable<string>): SideSetCheck {
  const available = new Set(names);
  const missing = Object.freeze(required.filter((n) => !available.has(n)));
  const status = missing.length === 0 ? 'complete' : missing.length === required.length ? 'absent' : 'incomplete';
  return { status, missing };
}

/** 檢查側面素材是全缺、缺一部分或齊全；名稱不含副檔名，清單外的名稱會被忽略。 */
export function checkSideAssets(availableNames: Iterable<string>): SideSetCheck {
  return checkSet(SIDE_LAYER_NAMES, availableNames);
}

/**
 * 側面是否可用：逐一核對 20 個側面槽名稱。齊全為 `true`，一個都沒有為 `false`，只有一部分則拋錯。
 * 正面槽等其他名稱會被忽略。
 */
export function resolveSideReady(slotNames: Iterable<string>): boolean {
  const { status, missing } = checkSet(SIDE_SLOT_NAMES, slotNames);
  if (status === 'incomplete') throw new Error(`cat-compositor：側面槽不完整，缺 ${missing.join('、')}`);
  return status === 'complete';
}

/** `layers` 為 `null` 代表維持正面，不得讀取任何側面檔。 */
export type SideLoadPlan =
  | { readonly layers: null; readonly reason: 'disabled' | 'assets-absent' }
  | { readonly layers: readonly string[]; readonly resolution: CompositorResolution };

export interface PlanSideLoadInput {
  readonly options: SideLoadOptions;
  /** 該端可取得的側面檔名（不含副檔名）；關閉時不會讀取。 */
  readonly availableNames: Iterable<string>;
  readonly appearance: PetAppearance;
  /** 正面資產池的圖層 key，見 {@link listSideLayersToPreload}。 */
  readonly mainLayerKeys: AvailableLayerKeys;
  /** 須與合成時相同。 */
  readonly visualOptions?: ExtendedVisualOptions;
}

/** 決定這隻貓要解碼哪些側面檔（不含副檔名）。素材只有一部分時拋錯並列出缺檔。 */
export function planSideLoad(input: PlanSideLoadInput): SideLoadPlan {
  if (!input.options.enabled) return { layers: null, reason: 'disabled' };
  const { status, missing } = checkSideAssets(input.availableNames);
  if (status === 'absent') return { layers: null, reason: 'assets-absent' };
  if (status === 'incomplete') {
    throw new Error(
      `cat-compositor：側面素材不完整，缺 ${missing.length}／${SIDE_LAYER_NAMES.length} 張：${missing.map((n) => `${n}.png`).join('、')}`,
    );
  }
  return {
    layers: listSideLayersToPreload(input.appearance, input.mainLayerKeys, input.visualOptions),
    resolution: input.options.resolution,
  };
}

export interface SideFallbackHooks {
  /** 換貓、離開畫面等取消，不算失敗；也可檢查呼叫端自己的狀態。 */
  readonly isCancelled: (error: unknown) => boolean;
  /** 側面圖失敗、改用正面圖時呼叫一次，供記錄警告。 */
  readonly onFallback: (error: unknown) => void;
}

/**
 * 側面圖失敗時改用正面圖重試一次；取圖與舞台載入都可用。
 *
 * `run` 收到的選項 `enabled` 為 `false` 時，只能使用正面圖。已取消、側面本來就關閉，或正面圖也失敗時，
 * 原樣拋出錯誤，由呼叫端照現有方式處理。素材全缺不是錯誤，`run` 應直接回傳正面圖。
 */
export async function runWithSideFallback<T>(
  options: Partial<SideLoadOptions>,
  run: (options: SideLoadOptions) => Promise<T>,
  hooks: SideFallbackHooks,
): Promise<T> {
  const first = resolveSideLoadOptions(options);
  try {
    return await run(first);
  } catch (error) {
    if (!first.enabled || hooks.isCancelled(error)) throw error;
    hooks.onFallback(error);
  }
  return run(resolveSideLoadOptions({ ...first, enabled: false }));
}
