import type { HybridObject } from 'react-native-nitro-modules';

/**
 * SHINUAN-VS-ANDROID-PERF-02（Issue #190）方法 N（Nitro）spike 的 HybridObject 規格。
 * 僅 spike 分支使用，不合併。由 `nitrogen` 產生 Kotlin／C++ 橋接碼（nitrogen/generated/）。
 *
 * 量測用 buffer 一律為 1024x1024x4 = 4 MiB（4194304 bytes），index 0..48（共 49 件）。
 */
export interface ShinuanNitroSpike
  extends HybridObject<{ android: 'kotlin' }> {
  /**
   * 原生 -> JS，同步。原生端以 DirectByteBuffer 生成 4 MiB buffer，內容為 index 的確定性函式：
   * bytes[i] = (i * 31 + index * 7 + (i >>> 8)) & 0xFF。
   */
  getBuffer(index: number): ArrayBuffer;

  /** 原生 -> JS，非同步（Promise<ArrayBuffer>）；內容與 getBuffer(index) 相同。 */
  getBufferAsync(index: number): Promise<ArrayBuffer>;

  /**
   * JS -> 原生，同步。回傳原生端算出的 checksum。
   * 演算法（抽樣，避免 4 MiB 逐位元組計算影響量測）：
   *   sum = Σ bytes[k * 4096]，k = 0 .. (size / 4096 - 1)（每 4096 bytes 取 1 byte，共 1024 個樣本），
   *   再加上 bytes[size - 1]；回傳 (sum + slot) 的數值（number，遠小於 2^53）。
   * `slot` 僅用來讓每次呼叫結果可區分。
   */
  sendBuffer(slot: number, buf: ArrayBuffer): number;

  /** JS -> 原生，非同步；checksum 演算法同 sendBuffer。 */
  sendBufferAsync(slot: number, buf: ArrayBuffer): Promise<number>;

  /** 回傳模組版本字串，供連線檢查（例如 "shinuan-nitro-spike/1"）。 */
  describe(): string;
}
