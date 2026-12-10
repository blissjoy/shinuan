/**
 * #190 第一段 spike（方案 T）：ArrayBuffer 傳遞量測的純 TS 邏輯（不 import react-native；Node 可測）。
 *
 * 量測定義：計時一律在 JS 端以 now()（performance.now）量
 * - n2j：呼叫開始 → 取得 ArrayBuffer（不含驗證）；原生端填資料的時間包含在內（資料必須由原生產生）。
 * - j2n：呼叫開始 → 原生回傳檢查碼（含原生端抽樣計算）；JS 端填資料與驗證都在計時外。
 * 第一次呼叫（冷）單獨記錄，不計入 median／max。每次呼叫的 seed 不同，資料就不同。
 */

export const XFER_BYTES = 1024 * 1024 * 4;
export const XFER_BLOCK = 4096;
/** 檢查碼抽樣間距（質數，避免與 4096 區塊對齊）。 */
export const CHECKSUM_STRIDE = 61;
/** 驗證 n2j 資料時的抽樣間距。 */
export const VERIFY_STRIDE = 4099;

export interface XferNative {
  nativeToJs(seed: number): ArrayBuffer;
  jsToNative(buffer: ArrayBuffer): number;
}

export interface XferDeps {
  native: XferNative;
  now(): number;
  emit(line: string): void;
}

/** 資料公式：原生（Kotlin）與 JS 共用同一式（Kotlin 端見 SpikeXferModule.kt 的 expectedByte）。 */
export function expectedByte(seed: number, i: number): number {
  return (seed * 131 + (i & (XFER_BLOCK - 1)) * 13 + Math.floor(i / XFER_BLOCK)) & 0xff;
}

export function fillBuffer(bytes: Uint8Array, seed: number): void {
  for (let i = 0; i < bytes.length; i++) bytes[i] = expectedByte(seed, i);
}

/** 檢查碼：每 CHECKSUM_STRIDE 個位元組取一個的總和，再加上總長度（與 Kotlin 端 checksum 相同）。 */
export function checksum(bytes: Uint8Array): number {
  let sum = 0;
  for (let i = 0; i < bytes.length; i += CHECKSUM_STRIDE) sum += bytes[i]!;
  return sum + bytes.length;
}

/** 抽樣驗證 n2j 回傳內容與 seed 相符。 */
export function verifySampled(buf: ArrayBuffer, seed: number): boolean {
  if (buf.byteLength !== XFER_BYTES) return false;
  const v = new Uint8Array(buf);
  for (let i = 0; i < v.length; i += VERIFY_STRIDE) if (v[i] !== expectedByte(seed, i)) return false;
  return v[v.length - 1] === expectedByte(seed, v.length - 1);
}

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return 0;
  return n % 2 === 1 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
}

export function formatXferLine(
  impl: string,
  dir: 'n2j' | 'j2n',
  cold: number,
  warm: number[],
  ok: boolean,
): string {
  const f = (x: number) => x.toFixed(2);
  const max = warm.length ? Math.max(...warm) : 0;
  return `SPIKE_XFER|impl=${impl}|dir=${dir}|cold=${f(cold)}|runs=${warm.length}|median=${f(median(warm))}|max=${f(max)}|ok=${ok}`;
}

export interface XferResult {
  dir: 'n2j' | 'j2n';
  cold: number;
  warm: number[];
  ok: boolean;
}

export function runXferN2j(deps: XferDeps, runs: number): XferResult {
  let ok = true;
  let seed = 1;
  const timeOne = (): number => {
    const s = seed++;
    const t0 = deps.now();
    const buf = deps.native.nativeToJs(s);
    const dt = deps.now() - t0;
    if (!verifySampled(buf, s)) ok = false;
    return dt;
  };
  const cold = timeOne();
  const warm: number[] = [];
  for (let k = 0; k < runs; k++) warm.push(timeOne());
  return { dir: 'n2j', cold, warm, ok };
}

export function runXferJ2n(deps: XferDeps, runs: number): XferResult {
  let ok = true;
  let seed = 1001;
  const buf = new ArrayBuffer(XFER_BYTES);
  const view = new Uint8Array(buf);
  const timeOne = (): number => {
    const s = seed++;
    fillBuffer(view, s); // 每次內容不同；填資料不計時
    const expected = checksum(view);
    const t0 = deps.now();
    const got = deps.native.jsToNative(buf);
    const dt = deps.now() - t0;
    if (got !== expected) ok = false;
    return dt;
  };
  const cold = timeOne();
  const warm: number[] = [];
  for (let k = 0; k < runs; k++) warm.push(timeOne());
  return { dir: 'j2n', cold, warm, ok };
}

/** 兩個方向各輸出一行（≤3000 字元）；回傳整體 ok。 */
export function runSpikeXfer(impl: string, runs: number, deps: XferDeps): { ok: boolean; lines: string[] } {
  const n = Math.min(Math.max(Math.floor(runs) || 10, 10), 100);
  const lines: string[] = [];
  let ok = true;
  for (const r of [runXferN2j(deps, n), runXferJ2n(deps, n)]) {
    const line = formatXferLine(impl, r.dir, r.cold, r.warm, r.ok);
    deps.emit(line);
    lines.push(line);
    ok = ok && r.ok;
  }
  return { ok, lines };
}
