/**
 * PNG 完整性驗證（純 TypeScript，無平台依賴；zlib 解壓使用標準 `DecompressionStream`，不可用時略過該步並於結果註記）。
 *
 * Runtime 的 `decodeImage()` 對無效位元組不一定會拒絕（2.52.0 實測），因此在送交 Runtime 前驗證：
 * 1. 簽章；
 * 2. 逐 chunk 走訪：長度不得超出資料、chunk 型別為 ASCII 字母、每個 chunk 的 CRC-32 必須吻合；
 * 3. 第一個 chunk 必為長度 13 的 IHDR，寬高非 0；bitDepth 與 colorType 須為合法組合；
 *    compression method、filter method 必為 0；**interlace method 必為 0**（Adam7 交錯圖一律拒絕，
 *    因 compositor 不會產生交錯圖；非 0／1 的值視為不合法）；
 * 4. 關鍵 chunk 規則：colorType=3 必須有 PLTE；PLTE 長度須為 3 的倍數且不超過 256 項（indexed 另不得超過 2^bitDepth 項）、
 *    只能有一個且必須在第一個 IDAT 之前；colorType 0／4 不得有 PLTE；未知的 critical chunk（型別首字母大寫）一律拒絕；
 * 5. 至少一個 IDAT，且 IDAT 連續；
 * 6. IEND 長度為 0 且為最後一個 chunk，其後不得有多餘位元組；
 * 7. 串接 IDAT 後以 zlib 完整解壓（含 Adler-32 校驗），解壓長度須等於 height × (掃描線位元組數 + 1)，
 *    且**每一列開頭的 filter byte 必須為 0～4**。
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

/** colorType → 每像素通道數。 */
const CHANNELS: Readonly<Record<number, number>> = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };
/** colorType → 合法 bitDepth（PNG 規格表 11.2）。 */
const VALID_BIT_DEPTHS: Readonly<Record<number, readonly number[]>> = {
  0: [1, 2, 4, 8, 16],
  2: [8, 16],
  3: [1, 2, 4, 8],
  4: [8, 16],
  6: [8, 16],
};
const KNOWN_CRITICAL = new Set(['IHDR', 'PLTE', 'IDAT', 'IEND']);

interface Structure {
  readonly width: number;
  readonly height: number;
  readonly rowBytes: number;
  readonly idat: Uint8Array;
}

function isAsciiLetter(b: number): boolean {
  return (b >= 0x41 && b <= 0x5a) || (b >= 0x61 && b <= 0x7a);
}

/** 結構與 CRC 驗證（同步）；通過時回傳 IDAT 串接資料供後續解壓。 */
function checkStructure(bytes: Uint8Array): { error: PngValidation } | Structure {
  if (bytes.length < 8 + 25 + 12) return { error: fail(`資料過短（${bytes.length} 位元組）`) };
  for (let i = 0; i < 8; i++) if (bytes[i] !== SIGNATURE[i]) return { error: fail('PNG 簽章不符') };
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let pos = 8;
  let index = 0;
  let width = 0;
  let height = 0;
  let rowBytes = 0;
  let colorType = -1;
  let bitDepth = 0;
  const idatParts: Uint8Array[] = [];
  let sawIdat = false;
  let idatEnded = false;
  let sawIend = false;
  let sawPlte = false;

  while (pos < bytes.length) {
    if (sawIend) return { error: fail('IEND 之後仍有多餘資料', width, height) };
    if (pos + 12 > bytes.length) return { error: fail(`chunk #${index} 被截斷（缺少長度／型別／CRC）`, width, height) };
    const len = dv.getUint32(pos);
    const typeStart = pos + 4;
    const dataStart = pos + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > bytes.length) return { error: fail(`chunk #${index} 的資料長度 ${len} 超出檔案（截斷）`, width, height) };
    for (let k = 0; k < 4; k++) {
      if (!isAsciiLetter(bytes[typeStart + k]!)) return { error: fail(`chunk #${index} 的型別含非字母位元組`, width, height) };
    }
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
      if (width > 0x7fffffff || height > 0x7fffffff) return { error: fail('IHDR 寬或高超出 PNG 規格上限', width, height) };
      bitDepth = bytes[dataStart + 8]!;
      colorType = bytes[dataStart + 9]!;
      const compression = bytes[dataStart + 10]!;
      const filterMethod = bytes[dataStart + 11]!;
      const interlace = bytes[dataStart + 12]!;
      const ch = CHANNELS[colorType];
      const depths = VALID_BIT_DEPTHS[colorType];
      if (ch === undefined || depths === undefined) return { error: fail(`未知的色彩型別 ${colorType}`, width, height) };
      if (!depths.includes(bitDepth)) return { error: fail(`bitDepth ${bitDepth} 與 colorType ${colorType} 的組合不合法`, width, height) };
      if (compression !== 0) return { error: fail(`compression method ${compression} 不合法（只允許 0）`, width, height) };
      if (filterMethod !== 0) return { error: fail(`filter method ${filterMethod} 不合法（只允許 0）`, width, height) };
      if (interlace === 1) return { error: fail('不支援交錯（Adam7）PNG：compositor 不會產生交錯圖，一律拒絕', width, height) };
      if (interlace !== 0) return { error: fail(`interlace method ${interlace} 不合法（只允許 0／1）`, width, height) };
      rowBytes = Math.ceil((width * ch * bitDepth) / 8);
    } else if (type === 'IHDR') {
      return { error: fail('出現重複的 IHDR', width, height) };
    } else if (type === 'PLTE') {
      if (sawPlte) return { error: fail('出現多個 PLTE', width, height) };
      if (sawIdat) return { error: fail('PLTE 必須位於第一個 IDAT 之前', width, height) };
      if (colorType === 0 || colorType === 4) return { error: fail(`colorType ${colorType} 不得有 PLTE`, width, height) };
      if (len === 0 || len % 3 !== 0 || len / 3 > 256) return { error: fail(`PLTE 長度 ${len} 不合法（須為 3 的倍數且 1～256 項）`, width, height) };
      if (colorType === 3 && len / 3 > 2 ** bitDepth) return { error: fail(`PLTE 項數 ${len / 3} 超過 bitDepth ${bitDepth} 可索引的 ${2 ** bitDepth} 項`, width, height) };
      sawPlte = true;
    } else if (type === 'IDAT') {
      if (idatEnded) return { error: fail('IDAT 不連續', width, height) };
      if (colorType === 3 && !sawPlte) return { error: fail('indexed-color（colorType 3）缺少 PLTE', width, height) };
      sawIdat = true;
      idatParts.push(bytes.subarray(dataStart, dataEnd));
    } else {
      if (sawIdat) idatEnded = true;
      if (type === 'IEND') {
        if (len !== 0) return { error: fail('IEND 長度應為 0', width, height) };
        sawIend = true;
      } else if (bytes[typeStart]! < 0x61 && !KNOWN_CRITICAL.has(type)) {
        // 型別首字母大寫＝critical；未知者不得略過
        return { error: fail(`未知的 critical chunk ${type}`, width, height) };
      }
    }
    pos = dataEnd + 4;
    index++;
  }
  if (!sawIdat) return { error: fail('缺少 IDAT', width, height) };
  if (!sawIend) return { error: fail('缺少 IEND（檔案被截斷）', width, height) };
  if (colorType === 3 && !sawPlte) return { error: fail('indexed-color（colorType 3）缺少 PLTE', width, height) };

  const total = idatParts.reduce((n, p) => n + p.length, 0);
  const idat = new Uint8Array(total);
  let o = 0;
  for (const p of idatParts) {
    idat.set(p, o);
    o += p.length;
  }
  return { width, height, rowBytes, idat };
}

/** 同步：只做結構與 CRC 驗證，並回傳寬高（`null`＝不合法）。不含 zlib 解壓與 filter byte 檢查。 */
export function parsePngInfo(bytes: Uint8Array): { width: number; height: number } | null {
  const r = checkStructure(bytes);
  return 'error' in r ? null : { width: r.width, height: r.height };
}

type DecompressionStreamCtor = new (format: string) => { readable: ReadableStream<Uint8Array>; writable: WritableStream<Uint8Array> };

/** 完整驗證（結構、CRC、zlib 解壓、長度、逐列 filter byte）。 */
export async function validatePng(bytes: Uint8Array): Promise<PngValidation> {
  const r = checkStructure(bytes);
  if ('error' in r) return r.error;
  const DS = (globalThis as { DecompressionStream?: DecompressionStreamCtor }).DecompressionStream;
  if (!DS) return { ok: true, width: r.width, height: r.height, reason: null, inflateChecked: false };

  const stride = r.rowBytes + 1;
  const expected = r.height * stride;
  try {
    const ds = new DS('deflate');
    const writer = ds.writable.getWriter();
    const readerP = (async () => {
      const reader = ds.readable.getReader();
      let n = 0;
      let badFilter: { row: number; value: number } | null = null;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return { n, badFilter, overflow: false };
        // 逐列檢查 filter byte：位置 stride 的整數倍
        const first = Math.ceil(n / stride) * stride;
        for (let p = first; p < n + value.length && badFilter === null; p += stride) {
          const b = value[p - n]!;
          if (b > 4) badFilter = { row: p / stride, value: b };
        }
        n += value.length;
        // 已超過預期長度：立即中止讀取（避免惡意壓縮炸彈耗用記憶體）
        if (n > expected) {
          await reader.cancel().catch(() => undefined);
          return { n, badFilter, overflow: true };
        }
      }
    })();
    writer.write(r.idat.slice()).catch(() => undefined);
    writer.close().catch(() => undefined);
    const { n, badFilter, overflow } = await readerP;
    if (overflow) return fail(`IDAT 解壓資料超過預期長度 ${expected}（已讀 ${n}），已中止讀取`, r.width, r.height);
    if (n !== expected) return fail(`IDAT 解壓長度 ${n} 與 IHDR 推算的 ${expected} 不符`, r.width, r.height);
    if (badFilter) return fail(`第 ${badFilter.row} 列 filter byte ${badFilter.value} 不合法（須為 0～4）`, r.width, r.height);
    return { ok: true, width: r.width, height: r.height, reason: null, inflateChecked: true };
  } catch (e) {
    return fail(`IDAT zlib 解壓失敗：${e instanceof Error ? e.message : String(e)}`, r.width, r.height);
  }
}
