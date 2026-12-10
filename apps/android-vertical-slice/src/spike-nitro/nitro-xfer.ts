/**
 * #190 spike（方法 N，Nitro）：ArrayBuffer 傳遞量測的純 TS 邏輯（不 import react-native；Node 可測）。
 *
 * 每「輪」= 一次處理一整批：n2j 49 件、j2n 17 槽，每件 4 MiB。每個（模式 × 方向）先跑 1 輪冷啟，再跑 runs（≥10）輪暖機。
 * 計時只含原生呼叫（與 await）；n2j 的驗證與 j2n 的填資料／期望檢查碼都在計時外。
 * maxLag：該（模式 × 方向）全部輪次期間，JS 計時器相對預期間隔的最大延遲（ms），量 JS 執行緒被阻塞的程度。
 */

export const NITRO_BYTES = 1024 * 1024 * 4;
export const N2J_ITEMS = 49;
export const J2N_SLOTS = 17;
const CHECK_STRIDE = 4096;
const VERIFY_STRIDE = 4099;

export interface NitroLike {
  getBuffer(index: number): ArrayBuffer;
  getBufferAsync(index: number): Promise<ArrayBuffer>;
  sendBuffer(slot: number, buf: ArrayBuffer): number;
  sendBufferAsync(slot: number, buf: ArrayBuffer): Promise<number>;
}

export interface LagMonitor {
  start(): void;
  /** 停止並回傳期間最大延遲（ms）。 */
  stop(): number;
}

export interface NitroDeps {
  native: NitroLike;
  now(): number;
  emit(line: string): void;
  lag?: LagMonitor;
  /** 計時區外呼叫：促使 Hermes 回收已丟棄的原生 ArrayBuffer（Hermes 不感知 JSI MutableBuffer 的原生記憶體）。 */
  relief?(): void;
}

/** 與 Kotlin HybridShinuanNitroSpike.make 相同的公式。 */
export function n2jByte(index: number, i: number): number {
  return (i * 31 + index * 7 + (i >>> 8)) & 0xff;
}

export function verifyN2j(buf: ArrayBuffer, index: number): boolean {
  if (buf.byteLength !== NITRO_BYTES) return false;
  const v = new Uint8Array(buf);
  for (let i = 0; i < v.length; i += VERIFY_STRIDE) if (v[i] !== n2jByte(index, i)) return false;
  return v[v.length - 1] === n2jByte(index, v.length - 1);
}

/** j2n 槽資料公式（JS 端填，原生端只算檢查碼）。 */
export function j2nByte(slot: number, i: number): number {
  return (slot * 17 + i * 13 + (i >>> 12)) & 0xff;
}

export function fillSlot(view: Uint8Array, slot: number): void {
  for (let i = 0; i < view.length; i++) view[i] = j2nByte(slot, i);
}

/** 與 Kotlin sum 相同：每 4096 取 1 位元組加總 + 最後 1 位元組 + slot。 */
export function slotChecksum(view: Uint8Array, slot: number): number {
  let s = 0;
  for (let i = 0; i < view.length; i += CHECK_STRIDE) s += view[i]!;
  if (view.length > 0) s += view[view.length - 1]!;
  return s + slot;
}

export function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const n = s.length;
  if (n === 0) return 0;
  return n % 2 === 1 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
}

export type NitroMode = 'sync' | 'async';
export type NitroDir = 'n2j' | 'j2n';

export interface NitroResult {
  mode: NitroMode;
  dir: NitroDir;
  items: number;
  cold: number;
  warm: number[];
  maxLag: number;
  ok: boolean;
}

export function formatNitroLine(r: NitroResult): string {
  const f = (x: number) => x.toFixed(2);
  const max = r.warm.length ? Math.max(...r.warm) : 0;
  return (
    `SPIKE_XFER|impl=N-${r.mode}|dir=${r.dir}|items=${r.items}|cold=${f(r.cold)}|runs=${r.warm.length}` +
    `|median=${f(median(r.warm))}|max=${f(max)}|maxLag=${f(r.maxLag)}|ok=${r.ok}`
  );
}

export async function runNitroRound(mode: NitroMode, dir: NitroDir, runs: number, deps: NitroDeps): Promise<NitroResult> {
  const { native, now } = deps;
  let ok = true;
  const items = dir === 'n2j' ? N2J_ITEMS : J2N_SLOTS;

  // j2n：預先建立並填好各槽資料（不計時），期望檢查碼也預先算好
  const slots: ArrayBuffer[] = [];
  const expected: number[] = [];
  if (dir === 'j2n') {
    for (let s = 0; s < J2N_SLOTS; s++) {
      const b = new ArrayBuffer(NITRO_BYTES);
      const v = new Uint8Array(b);
      fillSlot(v, s);
      slots.push(b);
      expected.push(slotChecksum(v, s));
    }
  }

  const oneRound = async (): Promise<number> => {
    let total = 0;
    if (dir === 'n2j') {
      for (let i = 0; i < N2J_ITEMS; i++) {
        const t0 = now();
        const buf = mode === 'sync' ? native.getBuffer(i) : await native.getBufferAsync(i);
        total += now() - t0;
        if (!verifyN2j(buf, i)) ok = false;
        deps.relief?.();
      }
    } else {
      for (let s = 0; s < J2N_SLOTS; s++) {
        const t0 = now();
        const got = mode === 'sync' ? native.sendBuffer(s, slots[s]!) : await native.sendBufferAsync(s, slots[s]!);
        total += now() - t0;
        if (got !== expected[s]) ok = false;
      }
    }
    return total;
  };

  deps.lag?.start();
  const cold = await oneRound();
  const warm: number[] = [];
  for (let k = 0; k < runs; k++) warm.push(await oneRound());
  const maxLag = deps.lag ? deps.lag.stop() : 0;
  return { mode, dir, items, cold, warm, maxLag, ok };
}

/** 依序（同步 n2j → 非同步 n2j → 同步 j2n → 非同步 j2n）各輸出一行；回傳整體 ok。 */
export async function runSpikeNitro(runs: number, deps: NitroDeps): Promise<{ ok: boolean; lines: string[] }> {
  const n = Math.min(Math.max(Math.floor(runs) || 10, 10), 100);
  const lines: string[] = [];
  let ok = true;
  for (const [mode, dir] of [
    ['sync', 'n2j'],
    ['async', 'n2j'],
    ['sync', 'j2n'],
    ['async', 'j2n'],
  ] as Array<[NitroMode, NitroDir]>) {
    const r = await runNitroRound(mode, dir, n, deps);
    const line = formatNitroLine(r);
    deps.emit(line);
    lines.push(line);
    ok = ok && r.ok;
  }
  return { ok, lines };
}
