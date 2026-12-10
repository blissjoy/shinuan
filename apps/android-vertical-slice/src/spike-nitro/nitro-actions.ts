/**
 * #190 spike（方法 N）：React Native 綁定（import react-native-nitro-modules；不可在 Node 單元測試載入）。
 */
import type { ActionOutcome } from '../debug/deeplink-handler';
import { runSpikeNitro, type LagMonitor, type NitroLike } from './nitro-xfer';

declare const performance: { now(): number };
declare const require: (id: string) => unknown;
declare function setInterval(fn: () => void, ms: number): number;
declare function clearInterval(id: number): void;

const TICK_MS = 5;

function makeLagMonitor(): LagMonitor {
  let id = 0;
  let last = 0;
  let max = 0;
  return {
    start() {
      max = 0;
      last = performance.now();
      id = setInterval(() => {
        const t = performance.now();
        max = Math.max(max, t - last - TICK_MS);
        last = t;
      }, TICK_MS);
    },
    stop() {
      clearInterval(id);
      // 同步呼叫期間計時器無法觸發；停止時補算最後一次未被處理的延遲
      max = Math.max(max, performance.now() - last - TICK_MS);
      return max;
    },
  };
}

/** 以 JS 建立的 ArrayBuffer（Hermes 會計入外部記憶體）施壓，促使 GC 回收已丟棄的原生 buffer。 */
function reliefGc(): void {
  for (let k = 0; k < 8; k++) new ArrayBuffer(8 * 1024 * 1024);
}

export const nitroActions = {
  async xfer(runs: number): Promise<ActionOutcome> {
    // 延遲載入：HybridObject 建立（含載入 libShinuanNitro.so）耗時另列一行，不混入冷啟第一次呼叫。
    const t0 = performance.now();
    const mod = require('react-native-nitro-modules') as {
      NitroModules: { createHybridObject<T>(name: string): T };
    };
    const native = mod.NitroModules.createHybridObject<NitroLike>('ShinuanNitroSpike');
    const create = performance.now() - t0;
    console.log(`SPIKE_XFER|impl=N|dir=create|ms=${create.toFixed(2)}`);
    const r = await runSpikeNitro(runs, {
      native,
      now: () => performance.now(),
      emit: (line) => console.log(line),
      lag: makeLagMonitor(),
      relief: reliefGc,
    });
    return { ok: true, data: { cmd: 'spike-xfer', impl: 'N', ok: r.ok } };
  },
};
