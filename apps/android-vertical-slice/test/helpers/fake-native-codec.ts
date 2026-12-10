/**
 * 測試用 fake 原生 PNG codec（模擬 ShinuanPngCodec 的行為，ADR-005）。
 * 僅供 test/ 使用；解碼／編碼借用 `src/codec/png`（TS 版，允許 test/ import）。
 *
 * - 解碼：2 塊環形緩衝區（seq % 2），尺寸相同即重用同一個 ArrayBuffer（可驗證「消費前被覆寫」問題）。
 * - 編碼：寫入記憶體檔案表 `files`（`slot/…`、`card/…`），回傳 `file:///cache/<dir>/<name>`。
 * - 事件紀錄 `log` 與在途請求計數，供測試驗證順序與深度。
 */
import { decodePng, encodePng } from '../../src/codec/png';
import type { NativeDecoded, NativePngCodecApi } from '../../src/native/png-codec-core';

export interface FakeNative extends NativePngCodecApi {
  /** 事件紀錄：`issue:<n>`、`done:<n>`、`release`、`clear:<target>`、`write:<target>/<name>`、`remove:<target>/<name>`。 */
  readonly log: string[];
  /** 記憶體檔案表：鍵為 `<target>/<fileName>`，值為 PNG 位元組。 */
  readonly files: Map<string, Uint8Array>;
  /** 資源名 → PNG 位元組（decodeResource 用）。 */
  readonly resources: Map<string, Uint8Array>;
  readonly fail: {
    /** 第 n 次（0 起算）decode 請求失敗，訊息 `E_XXX: ...`。 */
    decodeAt: number | null;
    decodeMessage: string;
    /** 第 n 次（0 起算）encode 請求失敗。 */
    encodeAt: number | null;
    encodeMessage: string;
    clearDir: boolean;
    release: boolean;
    /** 回傳長度錯誤的資料（E_PNG_SIZE 驗證）。 */
    shortDataAt: number | null;
  };
  stats: { maxDecodeInFlight: number; maxEncodeInFlight: number; decodeCalls: number; encodeCalls: number; releaseCalls: number; clearCalls: Record<string, number> };
}

export function createFakeNative(): FakeNative {
  const log: string[] = [];
  const files = new Map<string, Uint8Array>();
  const resources = new Map<string, Uint8Array>();
  const ring: Array<ArrayBuffer | undefined> = [undefined, undefined];
  let seq = 0;
  let decodeInFlight = 0;
  let encodeInFlight = 0;
  let encodeCount = 0;
  const stats: FakeNative['stats'] = { maxDecodeInFlight: 0, maxEncodeInFlight: 0, decodeCalls: 0, encodeCalls: 0, releaseCalls: 0, clearCalls: {} };
  const fail: FakeNative['fail'] = {
    decodeAt: null,
    decodeMessage: 'E_PNG_DECODE: boom',
    encodeAt: null,
    encodeMessage: 'E_PNG_ENCODE: boom',
    clearDir: false,
    release: false,
    shortDataAt: null,
  };

  async function decode(pngBytes: Uint8Array | undefined, resName: string | null): Promise<NativeDecoded> {
    const n = seq;
    seq += 1;
    stats.decodeCalls += 1;
    log.push(`issue:${n}`);
    decodeInFlight += 1;
    stats.maxDecodeInFlight = Math.max(stats.maxDecodeInFlight, decodeInFlight);
    try {
      await Promise.resolve(); // 非同步（FIFO）完成
      if (fail.decodeAt === n) throw new Error(fail.decodeMessage);
      if (!pngBytes) throw new Error(`E_RES_NOT_FOUND: ${resName ?? '?'}`);
      const img = decodePng(pngBytes);
      const len = img.width * img.height * 4;
      let buf = ring[n % 2];
      if (!buf || buf.byteLength !== len) buf = new ArrayBuffer(len);
      ring[n % 2] = buf;
      new Uint8Array(buf).set(img.data); // 覆寫同一塊記憶體
      log.push(`done:${n}`);
      return { width: img.width, height: img.height, data: fail.shortDataAt === n ? buf.slice(0, len - 4) : buf, seq: n };
    } finally {
      decodeInFlight -= 1;
    }
  }

  const native: FakeNative = {
    log,
    files,
    resources,
    fail,
    stats,
    decodeResource: (resName) => decode(resources.get(resName), resName),
    decodeBytes: (png) => decode(new Uint8Array(png), null),
    async releaseDecodeBuffers() {
      stats.releaseCalls += 1;
      log.push('release');
      if (fail.release) throw new Error('E_INTERNAL: release boom');
      ring[0] = undefined;
      ring[1] = undefined;
    },
    async encodePngToFile(rgba, width, height, target, fileName) {
      const n = encodeCount;
      encodeCount += 1;
      stats.encodeCalls += 1;
      encodeInFlight += 1;
      stats.maxEncodeInFlight = Math.max(stats.maxEncodeInFlight, encodeInFlight);
      try {
        await Promise.resolve();
        if (fail.encodeAt === n) throw new Error(fail.encodeMessage);
        if (!/^[A-Za-z0-9_-]+\.png$/.test(fileName)) throw new Error(`E_FILE_NAME: ${fileName}`);
        files.set(`${target}/${fileName}`, encodePng({ width, height, data: new Uint8Array(rgba) }));
        log.push(`write:${target}/${fileName}`);
        return `file:///cache/${target === 'slot' ? 'rive-slots' : 'card-snapshots'}/${fileName}`;
      } finally {
        encodeInFlight -= 1;
      }
    },
    async clearDir(target) {
      stats.clearCalls[target] = (stats.clearCalls[target] ?? 0) + 1;
      log.push(`clear:${target}`);
      if (fail.clearDir) throw new Error('E_FILE_WRITE: clear boom');
      for (const k of [...files.keys()]) if (k.startsWith(`${target}/`)) files.delete(k);
    },
    async removeFile(target, fileName) {
      log.push(`remove:${target}/${fileName}`);
      files.delete(`${target}/${fileName}`);
    },
  };
  return native;
}
