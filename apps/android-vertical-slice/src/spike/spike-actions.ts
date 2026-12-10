/**
 * #190 spike：React Native 綁定（import react-native；不可在 Node 單元測試載入）。
 * 供 App.tsx 注入 DeepLinkActions.spike；不改 src/compose、src/rive-stage 行為。
 */
import { NativeModules } from 'react-native';
import { bytesToBase64 } from '../compose/base64';
import { PART_ASSETS, resolvePartUris, rnFetchBytes } from '../compose/parts-assets';
import type { ActionOutcome } from '../debug/deeplink-handler';
import { runSpikeDecode, runSpikeEncode, type NativeSpike, type SpikeDeps } from './spike-codec';

declare const atob: (data: string) => string;
declare const performance: { now(): number };

function base64ToBytes(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function deps(): SpikeDeps {
  const native = (NativeModules as Record<string, unknown>).ShinuanSpikeCodec as NativeSpike | undefined;
  if (!native) throw new Error('原生模組 ShinuanSpikeCodec 不存在（需重新建置 spike APK）');
  return {
    native,
    readBytes: rnFetchBytes,
    bytesToBase64,
    base64ToBytes,
    now: () => performance.now(),
    emit: (line) => console.log(line),
  };
}

export const spikeActions = {
  async decode(): Promise<ActionOutcome> {
    const uris = resolvePartUris();
    const assets = Object.keys(PART_ASSETS).map((file) => ({ file, res: uris[file]! }));
    const r = await runSpikeDecode(assets, deps());
    return { ok: true, data: { cmd: 'spike-decode', files: r.total, match: r.match } };
  },
  async encode(method: string | undefined, count: number, level: number): Promise<ActionOutcome> {
    const d = deps();
    await d.native.clearSpikeFiles();
    const methods: Array<'bitmap' | 'manual'> = method === 'bitmap' || method === 'manual' ? [method] : ['bitmap', 'manual'];
    const out: Record<string, { slots: number; match: number }> = {};
    for (const m of methods) {
      const r = await runSpikeEncode(m, count, level, d);
      out[m] = { slots: r.total, match: r.match };
    }
    return { ok: true, data: { cmd: 'spike-encode', ...out } };
  },
};
