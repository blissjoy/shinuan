import type { HybridObject } from 'react-native-nitro-modules';

/** 寫檔目標：slot → cacheDir/rive-slots/；card → cacheDir/card-snapshots/（ADR-005 §3.1） */
export type CodecFileTarget = 'slot' | 'card';

/** 解碼結果。data 為「借用」的原生環形緩衝區，生命週期見 ADR-005 §4。 */
export interface DecodedRgba {
  width: number;
  height: number;
  /** byteLength === width*height*4；RGBA、不預乘 alpha */
  data: ArrayBuffer;
  /** 原生端遞增序號（第幾次解碼呼叫，從 0 起算）；ring 位置 = seq % R */
  seq: number;
}

/** 全部方法皆非同步（D2）；正式介面不得新增同步的 ArrayBuffer 方法。 */
export interface ShinuanPngCodec extends HybridObject<{ android: 'kotlin' }> {
  /** 以 APK 資源名讀原始 PNG 並解碼。 */
  decodeResource(resName: string): Promise<DecodedRgba>;
  /** 解碼 JS 提供的 PNG 位元組（debug 版 Metro http 資產）。 */
  decodeBytes(png: ArrayBuffer): Promise<DecodedRgba>;
  /** 放掉環形緩衝區的強參照。 */
  releaseDecodeBuffers(): Promise<void>;
  /** RGBA（不預乘）→ Bitmap.compress(PNG) → 寫入 target 目錄，回傳 `file://` 絕對路徑。 */
  encodePngToFile(
    rgba: ArrayBuffer,
    width: number,
    height: number,
    target: CodecFileTarget,
    fileName: string,
  ): Promise<string>;
  /** 清空 target 目錄。 */
  clearDir(target: CodecFileTarget): Promise<void>;
  /** 刪除 target 目錄內單一檔案；不存在視為成功。 */
  removeFile(target: CodecFileTarget, fileName: string): Promise<void>;
  /** 實機比對工具專用：讀回 App 自己寫出的 PNG 原始位元組。 */
  readOwnFile(target: CodecFileTarget, fileName: string): Promise<ArrayBuffer>;
}
