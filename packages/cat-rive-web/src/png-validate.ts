/**
 * PNG 完整性驗證（純 TypeScript，無平台依賴；zlib 解壓使用標準 `DecompressionStream`，不可用時略過該步並於結果註記）。
 *
 * Runtime 的 `decodeImage()` 對無效位元組不一定會拒絕（2.52.0 實測），因此在送交 Runtime 前驗證：
 * 1. 簽章；
 * 2. 逐 chunk 走訪：長度不得超出資料、每個 chunk 的 CRC-32 必須吻合；
 * 3. 第一個 chunk 必為長度 13 的 IHDR，寬高非 0；
 * 4. 至少一個 IDAT，且 IDAT 連續；
 * 5. IEND 長度為 0 且為最後一個 chunk，其後不得有多餘位元組；
 * 6. 串接 IDAT 後以 zlib 完整解壓（含 Adler-32 校驗），解壓長度須吻合 IHDR 推算之原始掃描線長度（非交錯圖）。
 */

export interface PngValidation {
  readonly ok: boolean;
  readonly width: number | null;
  readonly height: number | null;
  /** 失敗原因（`ok` 時為 `null`）。 */
  readonly reason: string | null;
  /** 是否實際執行了 zlib 解壓驗證。 */
  readonly inflateChecked: boolean;
}

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

let crcTable: Uint32Array | null = null;
function crc32(bytes: Uint8Array, start: number, end: number): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = crcTable[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function fail(reason: string, width: number | null = null, height: number | null = null): PngValidation {
  return { ok: false, width, height, reason, inflateChecked: false };
}

const CHANNELS: Readonly<Record<number, number>> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

/** 結構與 CRC 驗證（同步）；回傳 IDAT 串接資料供後續解壓。 */
function checkStructure(bytes: Uint8Array): { error: PngValidation } | { width: number; height: number; expectedRawLength: number | null; idat: Uint8Array } {
  if (bytes.length < 8 + 25 + 12) return { error: fail(`資料過短（${bytes.length} 位元組）`) };
  for (let i = 0; i < 8; i++) if (bytes[i] !== SIGNATURE[i]) return { error: fail('PNG 簽章不符') };
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 8;
  let index = 0;
  let width = 0;
  let height = 0;
  let expectedRawLength: number | null = null;
  const idatParts: Uint8Array[] = [];
  let sawIdat = false;
  let idatEnded = false;
  let sawIend = false;

  while (pos < bytes.length) {
    if (sawIend) return { error: fail('IEND 之後仍有多餘資料', width, height) };
    if (pos + 12 > bytes.length) return { error: fail(`chunk #${index} 被截斷（缺少長度／型別／CRC）`, width, height) };
    const len = dv.getUint32(pos);
    const typeStart = pos + 4;
    const dataStart = pos + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > bytes.length) return { error: fail(`chunk #${index} 的資料長度 ${len} 超出檔案（截斷）`, width, height) };
    const type = String.fromCharCode(bytes[typeStart]!, bytes[typeStart + 1]!, bytes[typeStart + 2]!, bytes[typeStart + 3]!);
    const expectedCrc = dv.getUint32(dataEnd);
    const actualCrc = crc32(bytes, typeStart, dataEnd);
    if (expectedCrc !== actualCrc) return { error: fail(`chunk ${type}（#${index}）CRC 不符`, width, height) };

    if (index === 0) {
      if (type !== 'IHDR') return { error: fail('第一個 chunk 不是 IHDR') };
      if (len !== 13) return { error: fail(`IHDR 長度應為 13，實際 ${len}`) };
      width = dv.getUint32(dataStart);
      height = dv.getUint32(dataStart + 4);
      if (width === 0 || height === 0) return { error: fail('IHDR 寬或高為 0', width, height) };
      const bitDepth = bytes[dataStart + 8]!;
      const colorType = bytes[dataStart + 9]!;
      const interlace = bytes[dataStart + 12]!;
      const ch = CHANNELS[colorType];
      if (ch === undefined) return { error: fail(`未知的色彩型別 ${colorType}`, width, height) };
      if (interlace === 0) {
        const rowBytes = Math.ceil((width * ch * bitDepth) / 8);
        expectedRawLength = height * (rowBytes + 1);
      }
    } else if (type === 'IHDR') {
      return { error: fail('出現重複的 IHDR', width, height) };
    } else if (type === 'IDAT') {
      if (idatEnded) return { error: fail('IDAT 不連續', width, height) };
      sawIdat = true;
      idatParts.push(bytes.subarray(dataStart, dataEnd));
    } else {
      if (sawIdat) idatEnded = true;
      if (type === 'IEND') {
        if (len !== 0) return { error: fail('IEND 長度應為 0', width, height) };
        sawIend = true;
      }
    }
    pos = dataEnd + 4;
    index++;
  }
  if (!sawIdat) return { error: fail('缺少 IDAT', width, height) };
  if (!sawIend) return { error: fail('缺少 IEND（檔案被截斷）', width, height) };

  const total = idatParts.reduce((n, p) => n + p.length, 0);
  const idat = new Uint8Array(total);
  let o = 0;
  for (const p of idatParts) {
    idat.set(p, o);
    o += p.length;
  }
  return { width, height, expectedRawLength, idat };
}

/** 同步：只做結構與 CRC 驗證，並回傳寬高（`null`＝不合法）。 */
export function parsePngInfo(bytes: Uint8Array): { width: number; height: number } | null {
  const r = checkStructure(bytes);
  return 'error' in r ? null : { width: r.width, height: r.height };
}

/** 完整驗證（結構、CRC、zlib 解壓與長度）。 */
export async function validatePng(bytes: Uint8Array): Promise<PngValidation> {
  const r = checkStructure(bytes);
  if ('error' in r) return r.error;
  const DS = (globalThis as { DecompressionStream?: new (format: string) => { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array> } }).DecompressionStream;
  if (!DS) return { ok: true, width: r.width, height: r.height, reason: null, inflateChecked: false };
  try {
    const ds = new DS('deflate');
    const writer = ds.writable.getWriter();
    const readerP = (async () => {
      const reader = ds.readable.getReader();
      let n = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return n;
        n += value.length;
      }
    })();
    writer.write(r.idat.slice()).catch(() => undefined);
    writer.close().catch(() => undefined);
    const rawLen = await readerP;
    if (r.expectedRawLength !== null && rawLen !== r.expectedRawLength) {
      return fail(`IDAT 解壓長度 ${rawLen} 與 IHDR 推算的 ${r.expectedRawLength} 不符`, r.width, r.height);
    }
    return { ok: true, width: r.width, height: r.height, reason: null, inflateChecked: true };
  } catch (e) {
    return fail(`IDAT zlib 解壓失敗：${e instanceof Error ? e.message : String(e)}`, r.width, r.height);
  }
}
