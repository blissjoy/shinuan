/**
 * 純 TS PNG codec（Hermes 環境可用：不使用 node:* 與 DOM API，只用 typed array）。
 *
 * - `decodePng`：支援 color type 6（RGBA8）與 2（RGB8）、bit depth 8、非交錯；自寫 inflate（stored／固定／動態 Huffman）
 *   與濾波還原（0～4）。輸出為非預乘 RGBA（RGB 來源 alpha 補 255）。
 * - `encodePng`：stored（未壓縮）deflate block ＋ CRC32 ＋ Adler32、filter 0、color type 6。
 */
import type { RgbaImage } from '@shinuan/cat-compositor';

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

// ---------------------------------------------------------------- CRC32 / Adler32

let crcTable: Uint32Array | null = null;

function getCrcTable(): Uint32Array {
  if (crcTable !== null) return crcTable;
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  crcTable = t;
  return t;
}

function crc32(bytes: Uint8Array, start: number, end: number): number {
  const t = getCrcTable();
  let c = 0xffffffff;
  for (let i = start; i < end; i++) c = t[(c ^ bytes[i]!) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function adler32(bytes: Uint8Array): number {
  let a = 1;
  let b = 0;
  const MOD = 65521;
  let i = 0;
  const n = bytes.length;
  while (i < n) {
    const stop = Math.min(i + 3800, n);
    for (; i < stop; i++) {
      a += bytes[i]!;
      b += a;
    }
    a %= MOD;
    b %= MOD;
  }
  return ((b << 16) | a) >>> 0;
}

// ---------------------------------------------------------------- inflate

interface Huffman {
  readonly count: Uint16Array; // 各碼長之符號數（index 0..15）
  readonly symbol: Uint16Array; // 依碼長、符號順序排列
}

function buildHuffman(lengths: ArrayLike<number>, n: number): Huffman {
  const count = new Uint16Array(16);
  for (let i = 0; i < n; i++) count[lengths[i]!]!++;
  const offs = new Uint16Array(16);
  for (let len = 1; len < 15; len++) offs[len + 1] = offs[len]! + count[len]!;
  const symbol = new Uint16Array(n);
  for (let i = 0; i < n; i++) {
    const l = lengths[i]!;
    if (l !== 0) symbol[offs[l]!++] = i;
  }
  return { count, symbol };
}

const LEN_BASE = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
const LEN_EXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DIST_BASE = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
const DIST_EXTRA = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
const CL_ORDER = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];

let fixedTables: { lit: Huffman; dist: Huffman } | null = null;

function getFixedTables(): { lit: Huffman; dist: Huffman } {
  if (fixedTables !== null) return fixedTables;
  const l = new Uint8Array(288);
  for (let i = 0; i < 144; i++) l[i] = 8;
  for (let i = 144; i < 256; i++) l[i] = 9;
  for (let i = 256; i < 280; i++) l[i] = 7;
  for (let i = 280; i < 288; i++) l[i] = 8;
  const d = new Uint8Array(30).fill(5);
  fixedTables = { lit: buildHuffman(l, 288), dist: buildHuffman(d, 30) };
  return fixedTables;
}

class OutBuffer {
  buf: Uint8Array;
  len = 0;
  constructor(initial: number) {
    this.buf = new Uint8Array(Math.max(initial, 1024));
  }
  ensure(extra: number): void {
    const need = this.len + extra;
    if (need <= this.buf.length) return;
    let cap = this.buf.length * 2;
    while (cap < need) cap *= 2;
    const nb = new Uint8Array(cap);
    nb.set(this.buf.subarray(0, this.len));
    this.buf = nb;
  }
}

/** 解壓 raw deflate 串流（不含 zlib 標頭）。 */
function inflateRaw(src: Uint8Array, start: number, sizeHint: number): Uint8Array {
  let pos = start;
  let bitBuf = 0;
  let bitCnt = 0;
  const out = new OutBuffer(sizeHint);

  const bits = (need: number): number => {
    while (bitCnt < need) {
      if (pos >= src.length) throw new Error('PNG inflate：資料提早結束');
      bitBuf |= src[pos++]! << bitCnt;
      bitCnt += 8;
    }
    const v = bitBuf & ((1 << need) - 1);
    bitBuf >>>= need;
    bitCnt -= need;
    return v;
  };

  const decode = (h: Huffman): number => {
    let code = 0;
    let first = 0;
    let index = 0;
    for (let len = 1; len <= 15; len++) {
      code |= bits(1);
      const count = h.count[len]!;
      if (code - count < first) return h.symbol[index + (code - first)]!;
      index += count;
      first += count;
      first <<= 1;
      code <<= 1;
    }
    throw new Error('PNG inflate：無效的 Huffman 碼');
  };

  const codes = (lit: Huffman, dist: Huffman): void => {
    for (;;) {
      const sym = decode(lit);
      if (sym < 256) {
        out.ensure(1);
        out.buf[out.len++] = sym;
      } else if (sym === 256) {
        return;
      } else {
        const li = sym - 257;
        if (li >= 29) throw new Error('PNG inflate：無效的長度符號');
        const length = LEN_BASE[li]! + bits(LEN_EXTRA[li]!);
        const ds = decode(dist);
        if (ds >= 30) throw new Error('PNG inflate：無效的距離符號');
        const distance = DIST_BASE[ds]! + bits(DIST_EXTRA[ds]!);
        if (distance > out.len) throw new Error('PNG inflate：距離超出已輸出範圍');
        out.ensure(length);
        const b = out.buf;
        let from = out.len - distance;
        let to = out.len;
        for (let i = 0; i < length; i++) b[to++] = b[from++]!;
        out.len = to;
      }
    }
  };

  let last = 0;
  do {
    last = bits(1);
    const type = bits(2);
    if (type === 0) {
      bitBuf = 0;
      bitCnt = 0;
      if (pos + 4 > src.length) throw new Error('PNG inflate：stored block 標頭不完整');
      const len = src[pos]! | (src[pos + 1]! << 8);
      const nlen = src[pos + 2]! | (src[pos + 3]! << 8);
      if ((len ^ 0xffff) !== nlen) throw new Error('PNG inflate：stored block 長度檢核失敗');
      pos += 4;
      if (pos + len > src.length) throw new Error('PNG inflate：stored block 資料不完整');
      out.ensure(len);
      out.buf.set(src.subarray(pos, pos + len), out.len);
      out.len += len;
      pos += len;
    } else if (type === 1) {
      const t = getFixedTables();
      codes(t.lit, t.dist);
    } else if (type === 2) {
      const nlen = bits(5) + 257;
      const ndist = bits(5) + 1;
      const ncode = bits(4) + 4;
      if (nlen > 286 || ndist > 30) throw new Error('PNG inflate：動態表長度無效');
      const lengths = new Uint8Array(320);
      for (let i = 0; i < ncode; i++) lengths[CL_ORDER[i]!] = bits(3);
      const clh = buildHuffman(lengths, 19);
      let idx = 0;
      const all = new Uint8Array(320);
      while (idx < nlen + ndist) {
        const sym = decode(clh);
        if (sym < 16) {
          all[idx++] = sym;
        } else {
          let prev = 0;
          let rep = 0;
          if (sym === 16) {
            if (idx === 0) throw new Error('PNG inflate：重複碼長缺少前值');
            prev = all[idx - 1]!;
            rep = 3 + bits(2);
          } else if (sym === 17) {
            rep = 3 + bits(3);
          } else {
            rep = 11 + bits(7);
          }
          if (idx + rep > nlen + ndist) throw new Error('PNG inflate：碼長重複超出範圍');
          while (rep-- > 0) all[idx++] = prev;
        }
      }
      const lit = buildHuffman(all, nlen);
      const dist = buildHuffman(all.subarray(nlen), ndist);
      codes(lit, dist);
    } else {
      throw new Error('PNG inflate：不支援的 block 類型');
    }
  } while (last === 0);

  return out.buf.subarray(0, out.len);
}

// ---------------------------------------------------------------- decode

function readU32(b: Uint8Array, o: number): number {
  return ((b[o]! << 24) | (b[o + 1]! << 16) | (b[o + 2]! << 8) | b[o + 3]!) >>> 0;
}

function paeth(a: number, b: number, c: number): number {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

/** 解碼 PNG 為非預乘 RGBA 8-bit。 */
export function decodePng(bytes: Uint8Array): RgbaImage {
  if (bytes.length < 8) throw new Error('PNG：資料過短');
  for (let i = 0; i < 8; i++) if (bytes[i] !== PNG_SIGNATURE[i]) throw new Error('PNG：簽章不符');

  let width = 0;
  let height = 0;
  let colorType = -1;
  let sawIhdr = false;
  const idat: Uint8Array[] = [];
  let idatTotal = 0;
  let pos = 8;
  let sawIend = false;
  while (pos + 8 <= bytes.length && !sawIend) {
    const len = readU32(bytes, pos);
    const type = String.fromCharCode(bytes[pos + 4]!, bytes[pos + 5]!, bytes[pos + 6]!, bytes[pos + 7]!);
    const dataStart = pos + 8;
    const dataEnd = dataStart + len;
    if (dataEnd + 4 > bytes.length) throw new Error('PNG：chunk 資料不完整');
    if (type === 'IHDR') {
      if (len !== 13) throw new Error('PNG：IHDR 長度無效');
      width = readU32(bytes, dataStart);
      height = readU32(bytes, dataStart + 4);
      const depth = bytes[dataStart + 8]!;
      colorType = bytes[dataStart + 9]!;
      const compression = bytes[dataStart + 10]!;
      const filterMethod = bytes[dataStart + 11]!;
      const interlace = bytes[dataStart + 12]!;
      if (depth !== 8) throw new Error(`PNG：不支援 bit depth ${depth}（僅支援 8）`);
      if (colorType !== 6 && colorType !== 2) throw new Error(`PNG：不支援 color type ${colorType}（僅支援 6、2）`);
      if (compression !== 0 || filterMethod !== 0) throw new Error('PNG：不支援的壓縮／濾波方法');
      if (interlace !== 0) throw new Error('PNG：不支援交錯（interlace）');
      if (width === 0 || height === 0) throw new Error('PNG：尺寸為 0');
      sawIhdr = true;
    } else if (type === 'IDAT') {
      idat.push(bytes.subarray(dataStart, dataEnd));
      idatTotal += len;
    } else if (type === 'IEND') {
      sawIend = true;
    }
    pos = dataEnd + 4;
  }
  if (!sawIhdr) throw new Error('PNG：缺少 IHDR');
  if (idatTotal === 0) throw new Error('PNG：缺少 IDAT');

  const z = new Uint8Array(idatTotal);
  let zo = 0;
  for (const c of idat) {
    z.set(c, zo);
    zo += c.length;
  }
  if (z.length < 2 || (z[0]! & 0x0f) !== 8 || ((z[0]! << 8) | z[1]!) % 31 !== 0) throw new Error('PNG：zlib 標頭無效');
  if (z[1]! & 0x20) throw new Error('PNG：不支援 zlib 預設字典');

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const expected = (stride + 1) * height;
  const raw = inflateRaw(z, 2, expected);
  if (raw.length < expected) throw new Error('PNG：解壓後資料長度不足');

  // 濾波還原（原地於 recon 緩衝）
  const recon = new Uint8Array(stride * height);
  for (let y = 0; y < height; y++) {
    const ft = raw[y * (stride + 1)]!;
    const src = y * (stride + 1) + 1;
    const dst = y * stride;
    const up = dst - stride;
    for (let x = 0; x < stride; x++) {
      const cur = raw[src + x]!;
      const a = x >= bpp ? recon[dst + x - bpp]! : 0;
      const b = y > 0 ? recon[up + x]! : 0;
      const c = x >= bpp && y > 0 ? recon[up + x - bpp]! : 0;
      let v: number;
      switch (ft) {
        case 0:
          v = cur;
          break;
        case 1:
          v = cur + a;
          break;
        case 2:
          v = cur + b;
          break;
        case 3:
          v = cur + ((a + b) >> 1);
          break;
        case 4:
          v = cur + paeth(a, b, c);
          break;
        default:
          throw new Error(`PNG：未知濾波類型 ${ft}`);
      }
      recon[dst + x] = v & 0xff;
    }
  }

  if (colorType === 6) return { width, height, data: recon };
  const data = new Uint8Array(width * height * 4);
  for (let i = 0, j = 0, k = 0; i < width * height; i++) {
    data[k++] = recon[j++]!;
    data[k++] = recon[j++]!;
    data[k++] = recon[j++]!;
    data[k++] = 255;
  }
  return { width, height, data };
}

// ---------------------------------------------------------------- encode

function writeU32(b: Uint8Array, o: number, v: number): void {
  b[o] = (v >>> 24) & 0xff;
  b[o + 1] = (v >>> 16) & 0xff;
  b[o + 2] = (v >>> 8) & 0xff;
  b[o + 3] = v & 0xff;
}

function writeChunk(out: Uint8Array, o: number, type: string, data: Uint8Array): number {
  writeU32(out, o, data.length);
  for (let i = 0; i < 4; i++) out[o + 4 + i] = type.charCodeAt(i);
  out.set(data, o + 8);
  writeU32(out, o + 8 + data.length, crc32(out, o + 4, o + 8 + data.length));
  return o + 12 + data.length;
}

/** 編碼非預乘 RGBA 8-bit 為 PNG（stored deflate、filter 0、color type 6）。 */
export function encodePng(img: RgbaImage): Uint8Array {
  const { width, height, data } = img;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) throw new Error('PNG：影像尺寸無效');
  if (data.length !== width * height * 4) throw new Error('PNG：影像資料長度與尺寸不符');

  const stride = width * 4;
  const raw = new Uint8Array((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    raw.set(data.subarray(y * stride, (y + 1) * stride), y * (stride + 1) + 1);
  }

  const MAX = 65535;
  const blocks = Math.max(1, Math.ceil(raw.length / MAX));
  const z = new Uint8Array(2 + raw.length + blocks * 5 + 4);
  z[0] = 0x78;
  z[1] = 0x01;
  let zo = 2;
  let ro = 0;
  for (let b = 0; b < blocks; b++) {
    const n = Math.min(MAX, raw.length - ro);
    z[zo++] = b === blocks - 1 ? 1 : 0;
    z[zo++] = n & 0xff;
    z[zo++] = (n >>> 8) & 0xff;
    z[zo++] = ~n & 0xff;
    z[zo++] = (~n >>> 8) & 0xff;
    z.set(raw.subarray(ro, ro + n), zo);
    zo += n;
    ro += n;
  }
  writeU32(z, zo, adler32(raw));

  const ihdr = new Uint8Array(13);
  writeU32(ihdr, 0, width);
  writeU32(ihdr, 4, height);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const out = new Uint8Array(8 + (12 + 13) + (12 + z.length) + 12);
  for (let i = 0; i < 8; i++) out[i] = PNG_SIGNATURE[i]!;
  let o = 8;
  o = writeChunk(out, o, 'IHDR', ihdr);
  o = writeChunk(out, o, 'IDAT', z);
  writeChunk(out, o, 'IEND', new Uint8Array(0));
  return out;
}
