/**
 * React Native 端的原生 PNG 編解碼接線（ADR-005 §6）：以 Nitro HybridObject `ShinuanPngCodec` 建立實例並包成
 * {@link ComposeCodec}。模組缺失時丟 `E_MODULE_MISSING`（由 core 轉為 CompositingError），不退回 TS 編解碼。
 * 本檔 import react-native-nitro-modules，故不得被 Node 單元測試載入；核心邏輯在 `./png-codec-core.ts`。
 */
import { NitroModules } from 'react-native-nitro-modules';
import { perfNow, STAGE_TIMING } from '../perf/stage-timing-runtime';
import { createComposeCodec, type CodecTarget, type ComposeCodec, type NativePngCodecApi } from './png-codec-core';
import type { NativeComposeApi } from '../compose/compose-service';
import type { ShinuanPngCodec } from './ShinuanPngCodec.nitro';

function getNative(): NativePngCodecApi {
  try {
    return NitroModules.createHybridObject<ShinuanPngCodec>('ShinuanPngCodec') as unknown as NativePngCodecApi;
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    throw new Error(`E_MODULE_MISSING: ShinuanPngCodec 原生模組不可用（${m}）`);
  }
}

let composeNative: ShinuanPngCodec | null = null;
function getComposeNative(): ShinuanPngCodec {
  if (composeNative === null) composeNative = getNative() as unknown as ShinuanPngCodec;
  return composeNative;
}

/** 原生背景合成 API（PERF-01）；原生實體於第一次使用時才建立。 */
export function createRnComposeNative(): NativeComposeApi {
  return {
    configureComposeMasters: (layerFiles, sources) => getComposeNative().configureComposeMasters(layerFiles, sources),
    composeCard: (groupId, cacheKey, appearance) => getComposeNative().composeCard(groupId, cacheKey, appearance),
    composeStageSlots: (groupId, cacheKey, appearance, side) => getComposeNative().composeStageSlots(groupId, cacheKey, appearance, side),
    cancelGroup: (groupId) => getComposeNative().cancelGroup(groupId),
  };
}

/** 讀回與刪除 App 自己寫出的合成圖（跨啟動保存用）。 */
export const readOwnImage = (target: CodecTarget, fileName: string): Promise<ArrayBuffer> => getComposeNative().readOwnFile(target, fileName);
export const removeOwnImage = (target: CodecTarget, fileName: string): Promise<void> => getComposeNative().removeFile(target, fileName);
export const clearOwnImages = (target: CodecTarget): Promise<void> => getComposeNative().clearDir(target);

/** 建立 App 實際使用的 codec（原生實體於第一次使用時才建立）。 */
export function createRnComposeCodec(): ComposeCodec {
  return createComposeCodec(getNative, {
    now: perfNow,
    onSlotClear: (ms) => STAGE_TIMING.record('slotClear', ms),
    warn: (message, error) => console.warn(`[png-codec] ${message}`, error),
  });
}
