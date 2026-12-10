/**
 * #190：codec-verify 的 React Native 接線（import react-native-nitro-modules 與 parts-assets，不可在 Node 單元測試載入）。
 * 純邏輯在 `./codec-verify.ts`。
 */
import { sha256Hex } from '@shinuan/cat-compositor';
import { NitroModules } from 'react-native-nitro-modules';
import { decodePng } from '../codec/png';
import { resolvePartUris, rnFetchBytes } from '../compose/parts-assets';
import type { ShinuanPngCodec } from '../native/ShinuanPngCodec.nitro';
import { STAGE_TIMING } from '../perf/stage-timing-runtime';
import type { VerifyDeps, VerifyNative } from './codec-verify';

export function createRnVerifyDeps(): VerifyDeps {
  let files: Record<string, string> | null = null;
  return {
    native: () => NitroModules.createHybridObject<ShinuanPngCodec>('ShinuanPngCodec') as unknown as VerifyNative,
    decodePng,
    sha256Hex,
    fetchBytes: rnFetchBytes,
    get files() {
      files ??= resolvePartUris();
      return files;
    },
    isStageBusy: () => STAGE_TIMING.isActive(),
  };
}
