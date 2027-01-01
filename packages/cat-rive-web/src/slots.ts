/**
 * 槽位圖片注入（assetLoader）。
 *
 * 依槽位名稱將外部提供的 PNG 位元組解碼後注入 `.riv` 的 referenced Image Asset，
 * 並逐槽回報 `loaded`／`missing`／`fallback`／`error` 與原因；不得靜默略過。
 */

import {
  ALL_STAGE_SLOT_NAMES,
  FACE_LINE_SLOT_NAMES,
  GROOM_SLOT_NAMES,
  RIV_SLOT_NAMES,
  SIDE_SLOT_NAMES,
  SLOT_NAMES,
  missingFaceLineSlots,
  resolveSideReady,
  type RivSlotName,
  type SideSlotName,
  type StageSlotName,
} from '@shinuan/cat-compositor';
import { validatePngDetailed } from './png-validate';
import type { DecodedImageLike, RiveFileAssetLike, RiveRuntimeFacade } from './types';

export type SlotStatus = 'loaded' | 'missing' | 'fallback' | 'error';

/** 單一槽位的輸入：PNG 位元組與來源說明（例如檔名或「瀏覽器內合成」）。 */
export interface SlotSource {
  readonly pngBytes: Uint8Array;
  /** 使用的圖檔或合成來源（寫入報告用）。 */
  readonly origin: string;
}

export interface SlotReport {
  readonly slot: RivSlotName;
  readonly status: SlotStatus;
  /** 使用的圖檔或合成來源；`missing` 為 `null`。 */
  readonly origin: string | null;
  /** 圖片像素寬度（由 PNG IHDR 讀取；非 PNG 或未提供為 `null`）。 */
  readonly width: number | null;
  readonly height: number | null;
  /** 是否為暫代圖（`fallback` 時為 `true`）。 */
  readonly isPlaceholder: boolean;
  /** `.riv` 是否實際請求了此槽位。 */
  readonly requestedByRiv: boolean;
  /** 原因或錯誤訊息；正常 `loaded` 為 `null`。 */
  readonly reason: string | null;
}

export interface UnexpectedAssetReport {
  readonly assetName: string;
  readonly isImage: boolean;
  readonly reason: string;
}

export interface SlotInjectionResult {
  readonly slots: readonly SlotReport[];
  /** `.riv` 請求、但不在槽位清單內的資產。 */
  readonly unexpectedAssets: readonly UnexpectedAssetReport[];
}

export interface SlotImageSet {
  /** 依槽位名稱提供來源；缺項視為該槽位缺圖。9 張嘴線與閉眼線必備，缺一張即拋錯。 */
  readonly sources: Readonly<Partial<Record<RivSlotName, SlotSource>>>;
  /**
   * 缺圖時是否以 1×1 全透明 PNG 暫代（契約 §3.1 `slot_chest_ruff` 短毛作法）。
   * 預設 `false`：缺圖即回報 `missing`，不暗中補圖。不適用於嘴線與閉眼線。
   */
  readonly fallbackTransparentForMissing?: boolean;
}

/** 1×1 全透明 PNG（RGBA，67 位元組）。 */
export const TRANSPARENT_1X1_PNG: Uint8Array = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4AWMAAQAABQABNtCI3QAAAABJRU5ErkJggg=='),
  (c) => c.charCodeAt(0),
);

const BASE_SLOT_SET: ReadonlySet<string> = new Set(SLOT_NAMES);
const SLOT_SET: ReadonlySet<string> = new Set(ALL_STAGE_SLOT_NAMES);
/** 正面槽與 3 張理毛槽：可以不提供，缺圖時回報 `missing` 或以透明圖暫代。 */
const FRONT_SLOT_NAMES = [...ALL_STAGE_SLOT_NAMES, ...GROOM_SLOT_NAMES] as const;

const RIV_SLOT_SET: ReadonlySet<string> = new Set(RIV_SLOT_NAMES);

/** 正面槽（17 基本＋7 姿勢）；理毛槽、側面槽、嘴線與閉眼線不在此列。 */
export function isSlotName(name: string): name is StageSlotName {
  return SLOT_SET.has(name);
}

interface Prepared {
  readonly image: DecodedImageLike | null;
  readonly width: number | null;
  readonly height: number | null;
  readonly status: SlotStatus;
  readonly origin: string | null;
  readonly isPlaceholder: boolean;
  readonly reason: string | null;
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

async function decodeOne(
  runtime: Pick<RiveRuntimeFacade, 'decodeImage'>,
  bytes: Uint8Array,
  origin: string,
  isPlaceholder: boolean,
  reason: string | null,
): Promise<Prepared> {
  const v = await validatePngDetailed(bytes);
  if (!v.ok) {
    // 環境缺少 DecompressionStream 但結構與 CRC 皆通過：維持既有的 Fail-Closed 原因文字，不送交 decodeImage
    if (v.missingDecompressionStream) {
      return {
        image: null,
        width: v.width,
        height: v.height,
        status: 'error',
        origin,
        isPlaceholder,
        reason: '執行環境缺少 DecompressionStream，無法完整驗證 PNG，未送交 decodeImage',
      };
    }
    return {
      image: null,
      width: v.width,
      height: v.height,
      status: 'error',
      origin,
      isPlaceholder,
      reason: `無效的 PNG 檔頭或內容損毀（${v.reason ?? '未知'}；${bytes.length} 位元組），未送交 decodeImage`,
    };
  }
  if (!v.inflateChecked) {
    // 防禦：`ok` 必然伴隨實際完成 zlib 驗證；否則不信任輸入（Fail-Closed）
    return {
      image: null,
      width: v.width,
      height: v.height,
      status: 'error',
      origin,
      isPlaceholder,
      reason: '執行環境缺少 DecompressionStream，無法完整驗證 PNG，未送交 decodeImage',
    };
  }
  const info = { width: v.width as number, height: v.height as number };
  try {
    const image = await runtime.decodeImage(bytes);
    return { image, width: info.width, height: info.height, status: isPlaceholder ? 'fallback' : 'loaded', origin, isPlaceholder, reason };
  } catch (e) {
    return { image: null, width: info.width, height: info.height, status: 'error', origin, isPlaceholder, reason: `decodeImage 失敗：${errMsg(e)}` };
  }
}

/**
 * 預先解碼全部槽位圖片（非同步），並建立同步的 `assetLoader` 回呼。
 * Rive 的 `assetLoader` 必須同步回傳，因此解碼須在建立 Rive 實例前完成。
 */
export async function prepareSlotInjection(runtime: Pick<RiveRuntimeFacade, 'decodeImage'>, set: SlotImageSet) {
  // 只有 undefined 的欄位也算缺；放在解碼前檢查，缺圖時不留下待釋放的影像。
  const missingLines = missingFaceLineSlots(FACE_LINE_SLOT_NAMES.filter((slot) => set.sources[slot] !== undefined));
  if (missingLines.length > 0) throw new Error(`cat-rive-web：嘴線或閉眼線不完整，缺 ${missingLines.join('、')}`);
  const prepared = new Map<RivSlotName, Prepared>();
  // 側面槽為選配：沒提供就不解碼、不回報；只提供一部分則拋錯。
  const sideSlots: readonly SideSlotName[] = resolveSideReady(Object.keys(set.sources)) ? SIDE_SLOT_NAMES : [];

  try {
    for (const slot of FRONT_SLOT_NAMES) {
      const src = set.sources[slot];
      if (src !== undefined) {
        prepared.set(slot, await decodeOne(runtime, src.pngBytes, src.origin, false, null));
      } else if (set.fallbackTransparentForMissing === true) {
        prepared.set(
          slot,
          await decodeOne(runtime, TRANSPARENT_1X1_PNG, '1x1 透明 PNG（暫代）', true, '未提供來源，已改用 1×1 全透明暫代圖'),
        );
      } else {
        prepared.set(slot, { image: null, width: null, height: null, status: 'missing', origin: null, isPlaceholder: false, reason: '未提供此槽位的圖片來源' });
      }
    }
    for (const slot of sideSlots) {
      const src = set.sources[slot]!;
      prepared.set(slot, await decodeOne(runtime, src.pngBytes, src.origin, false, null));
    }
    for (const slot of FACE_LINE_SLOT_NAMES) {
      const src = set.sources[slot]!;
      prepared.set(slot, await decodeOne(runtime, src.pngBytes, src.origin, false, null));
    }
  } catch (e) {
    // 中途拋錯：釋放已解碼完成的影像，再原樣拋出原始例外（unref 失敗不得遮蔽）
    for (const p of prepared.values()) {
      try {
        p.image?.unref?.();
      } catch {
        // 忽略 unref 失敗
      }
    }
    throw e;
  }

  const requested = new Set<RivSlotName>();
  const injectErrors = new Map<RivSlotName, string>();
  const unexpected: UnexpectedAssetReport[] = [];

  /** 傳給 Rive 的同步 assetLoader；回傳 `true` 表示已處理該資產。 */
  const assetLoader = (asset: RiveFileAssetLike): boolean => {
    if (!asset.isImage) {
      unexpected.push({ assetName: asset.name, isImage: false, reason: '非圖片資產，轉接層不處理（交由 Runtime 預設行為）' });
      return false;
    }
    if (!RIV_SLOT_SET.has(asset.name)) {
      unexpected.push({ assetName: asset.name, isImage: true, reason: '不在槽位清單內，轉接層不處理' });
      return false;
    }
    const slot = asset.name as RivSlotName;
    requested.add(slot);
    const p = prepared.get(slot);
    if (!p || p.image === null) return false; // missing／decode error：保持 Runtime 預設，於報告中呈現
    if (typeof asset.setRenderImage !== 'function') {
      injectErrors.set(slot, '資產不支援 setRenderImage');
      return false;
    }
    try {
      asset.setRenderImage(p.image);
      return true;
    } catch (e) {
      injectErrors.set(slot, `setRenderImage 拋錯：${errMsg(e)}`);
      return false;
    }
  };

  /** Rive 載入完成後呼叫，產出逐槽報告（17 基本槽永遠納入；7 個姿勢槽與 3 個理毛槽於提供來源或 .riv 請求時納入；側面槽只在提供來源時納入；9 張嘴線與閉眼線永遠納入）。 */
  const finalize = (): SlotInjectionResult => {
    const activeSlots = FRONT_SLOT_NAMES.filter(
      (slot) => BASE_SLOT_SET.has(slot) || set.sources[slot] !== undefined || requested.has(slot),
    );
    const slots: SlotReport[] = [...activeSlots, ...sideSlots, ...FACE_LINE_SLOT_NAMES].map((slot) => {
      const p = prepared.get(slot)!;
      const requestedByRiv = requested.has(slot);
      const base = { slot, origin: p.origin, width: p.width, height: p.height, isPlaceholder: p.isPlaceholder, requestedByRiv };
      const injErr = injectErrors.get(slot);
      if (injErr !== undefined) return { ...base, status: 'error', reason: injErr };
      if (p.status === 'error') return { ...base, status: 'error', reason: p.reason };
      if (!requestedByRiv) {
        const extra = '.riv 未請求此槽位（資產名稱可能不一致）';
        return { ...base, status: 'missing', reason: p.reason === null ? extra : `${p.reason}；${extra}` };
      }
      return { ...base, status: p.status, reason: p.reason };
    });
    return { slots, unexpectedAssets: unexpected.slice() };
  };

  let disposed = false;
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    for (const p of prepared.values()) {
      // 逐張獨立 try/catch：單張 unref 拋錯不得中斷其餘釋放，也不得往外拋出而遮蔽原始錯誤
      try {
        p.image?.unref?.();
      } catch {
        /* 吞掉單張釋放失敗，繼續釋放其餘影像 */
      }
    }
  };

  return { assetLoader, finalize, dispose };
}
