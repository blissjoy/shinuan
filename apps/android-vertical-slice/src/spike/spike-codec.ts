/**
 * #190 spike：原生解碼／編碼 vs TS decodePng 一致性與耗時（純 TS＋依賴注入，不 import react-native）。
 * 輸出行以固定前綴 SPIKE_DECODE|／SPIKE_ENCODE| 經 emit 輸出，每行 ≤ MAX_LINE 字元。
 * 本檔不含合成邏輯。
 */

import { decodePng } from '../codec/png';
import { sha256Hex } from './sha256';

export const MAX_LINE = 3000;

export interface NativeDecodeResult {
  name: string;
  width: number;
  height: number;
  readNs: number;
  decodeNs: number;
  convertNs: number;
  copyNs: number;
  sha256: string;
  sha256Copy: string;
  premultiplied: boolean;
  pngBytes: number;
}

export interface NativeDiff {
  mismatchCount?: number;
  first10?: string[];
  error?: string;
}

export interface NativeEncodeSlot {
  index: number;
  file: string;
  encodeNs: number;
  writeNs: number;
  fileBytes: number;
  inputSha256: string;
}

export interface NativeSpike {
  decodeAsset(resName: string): Promise<NativeDecodeResult>;
  diffDecoded(resName: string, jsRgbaBase64: string): Promise<NativeDiff>;
  encodeSlots(method: string, count: number, level: number): Promise<{ method: string; totalNs: number; slots: NativeEncodeSlot[] }>;
  readSpikeFileBase64(fileName: string): Promise<string>;
  diffEncodeInput(index: number, jsRgbaBase64: string): Promise<NativeDiff>;
  clearSpikeFiles(): Promise<number>;
}

export interface SpikeDeps {
  native: NativeSpike;
  /** 取得打包 PNG 原始位元組（沿用 readDrawableBase64 路徑）。 */
  readBytes(resName: string): Promise<Uint8Array>;
  bytesToBase64(b: Uint8Array): string;
  base64ToBytes(s: string): Uint8Array;
  now(): number;
  emit(line: string): void;
}

const ms = (ns: number): string => (ns / 1e6).toFixed(1);

function emitLine(deps: SpikeDeps, line: string): void {
  deps.emit(line.length > MAX_LINE ? line.slice(0, MAX_LINE) : line);
}

export interface SpikeAsset {
  /** 零件檔名（PART_ASSETS key）。 */
  file: string;
  /** release 的 drawable 資源名（Image.resolveAssetSource(id).uri，與 readDrawableBase64 同一來源）。 */
  res: string;
}

export async function runSpikeDecode(files: readonly SpikeAsset[], deps: SpikeDeps): Promise<{ total: number; match: number }> {
  let match = 0;
  let sumDecode = 0;
  let sumConvert = 0;
  let sumCopy = 0;
  let sumJsDecode = 0;
  let sumCompare = 0;
  const t0 = deps.now();
  for (const { file, res } of files) {
    try {
      // 1) 原生解碼（只計原生回報的 decode／convert 耗時）
      const nat = await deps.native.decodeAsset(res);
      // 2) JS 解同一原始位元組（耗時另列，不計入原生）
      const raw = await deps.readBytes(res);
      const colorType = raw.length > 25 ? raw[25]! : -1;
      const j0 = deps.now();
      const img = decodePng(raw);
      const jsDecodeMs = deps.now() - j0;
      // 3) 比對（獨立計時，不計入解碼）
      const c0 = deps.now();
      const jsSha = sha256Hex(img.data);
      const sameDims = img.width === nat.width && img.height === nat.height;
      const same = sameDims && jsSha === nat.sha256;
      const compareMs = deps.now() - c0;
      let detail = '';
      if (!same) {
        if (!sameDims) detail = `|dimMismatch js=${img.width}x${img.height} native=${nat.width}x${nat.height}`;
        else {
          const d = await deps.native.diffDecoded(res, deps.bytesToBase64(img.data));
          detail = `|mismatch=${d.mismatchCount ?? 'n/a'}|first10=${(d.first10 ?? []).join(';')}${d.error ? `|err=${d.error}` : ''}`;
        }
      } else match++;
      sumDecode += nat.decodeNs;
      sumConvert += nat.convertNs;
      sumCopy += nat.copyNs;
      sumJsDecode += jsDecodeMs;
      sumCompare += compareMs;
      emitLine(
        deps,
        `SPIKE_DECODE|${file}|colorType=${colorType}|${nat.width}x${nat.height}|nativeDecodeMs=${ms(nat.decodeNs)}|convertMs=${ms(nat.convertNs)}|copyMs=${ms(nat.copyNs)}|readMs=${ms(nat.readNs)}|jsDecodeMs=${jsDecodeMs.toFixed(1)}|compareMs=${compareMs.toFixed(1)}|premul=${nat.premultiplied}|copyHashSame=${nat.sha256Copy === nat.sha256}|same=${same}${detail}`,
      );
    } catch (e) {
      emitLine(deps, `SPIKE_DECODE|${file}|ERROR|${e instanceof Error ? e.message : String(e)}`);
    }
  }
  emitLine(
    deps,
    `SPIKE_DECODE|SUMMARY|files=${files.length}|match=${match}|nativeDecodeMsTotal=${ms(sumDecode)}|convertMsTotal=${ms(sumConvert)}|copyMsTotal=${ms(sumCopy)}|jsDecodeMsTotal=${sumJsDecode.toFixed(1)}|compareMsTotal=${sumCompare.toFixed(1)}|wallMs=${(deps.now() - t0).toFixed(1)}`,
  );
  return { total: files.length, match };
}

export async function runSpikeEncode(
  method: 'bitmap' | 'manual',
  count: number,
  level: number,
  deps: SpikeDeps,
): Promise<{ total: number; match: number }> {
  const r = await deps.native.encodeSlots(method, count, level);
  let match = 0;
  let sumEnc = 0;
  let sumWrite = 0;
  let sumBytes = 0;
  let sumCompare = 0;
  for (const s of r.slots) {
    try {
      const raw = deps.base64ToBytes(await deps.native.readSpikeFileBase64(s.file));
      const img = decodePng(raw);
      const c0 = deps.now();
      const jsSha = sha256Hex(img.data);
      const same = img.width === 1024 && img.height === 1024 && jsSha === s.inputSha256;
      const compareMs = deps.now() - c0;
      let detail = '';
      if (!same) {
        const d = await deps.native.diffEncodeInput(s.index, deps.bytesToBase64(img.data));
        detail = `|mismatch=${d.mismatchCount ?? 'n/a'}|first10=${(d.first10 ?? []).join(';')}${d.error ? `|err=${d.error}` : ''}`;
      } else match++;
      sumEnc += s.encodeNs;
      sumWrite += s.writeNs;
      sumBytes += s.fileBytes;
      sumCompare += compareMs;
      emitLine(
        deps,
        `SPIKE_ENCODE|${method}|slot=${s.index}|${s.file}|encodeMs=${ms(s.encodeNs)}|writeMs=${ms(s.writeNs)}|fileBytes=${s.fileBytes}|readbackDims=${img.width}x${img.height}|compareMs=${compareMs.toFixed(1)}|same=${same}${detail}`,
      );
    } catch (e) {
      emitLine(deps, `SPIKE_ENCODE|${method}|slot=${s.index}|ERROR|${e instanceof Error ? e.message : String(e)}`);
    }
  }
  emitLine(
    deps,
    `SPIKE_ENCODE|${method}|SUMMARY|slots=${r.slots.length}|match=${match}|nativeTotalMs=${ms(r.totalNs)}|encodeMsSum=${ms(sumEnc)}|writeMsSum=${ms(sumWrite)}|fileBytesSum=${sumBytes}|compareMsSum=${sumCompare.toFixed(1)}|level=${level}`,
  );
  return { total: r.slots.length, match };
}
