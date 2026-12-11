/**
 * #190：codec-verify 的 React Native 接線（import react-native-nitro-modules 與 parts-assets，不可在 Node 單元測試載入）。
 * 純邏輯在 `./codec-verify.ts`。
 */
import { SLOT_NAMES, sha256Hex, type RgbaImage } from '@shinuan/cat-compositor';
import { NitroModules } from 'react-native-nitro-modules';
import { decodePng } from '../codec/png';
import { CARD_SNAPSHOT_SIZE, getPool } from '../compose/compose-service';
import { composeCardSnapshot, composeKitten, createKittenCompositor, type Appearance } from '../compose/kitten-compositor';
import { resolvePartUris, rnFetchBytes } from '../compose/parts-assets';
import type { ShinuanPngCodec } from '../native/ShinuanPngCodec.nitro';
import { STAGE_TIMING } from '../perf/stage-timing-runtime';
import type { VerifyDeps, VerifyNative } from './codec-verify';

/** D17.1：驗證用固定外觀（非基準：calico 長毛、藍寶石瞳），確定性、與一般流程相同走 createKittenCompositor。 */
const VERIFY_APPEARANCE = {
  head: 'flat_face',
  ears: 'small_round',
  eyes: 'big_round',
  pupilColor: 'sapphire',
  coatPattern: 'calico',
  tail: 'fluffy_plume',
  body: 'chubby',
  colorParams: { primaryHex: '#D7C2A8', secondaryHex: '#2B2B2B', lightnessDelta: 0, saturationDelta: 0 },
} as unknown as Appearance;

export function createRnVerifyDeps(): VerifyDeps {
  let files: Record<string, string> | null = null;
  let actual: { slots: readonly (readonly [string, RgbaImage])[]; card: RgbaImage } | null = null;
  return {
    composeActual: async (fresh) => {
      if (fresh || actual === null) {
        const { pool } = await getPool();
        const compositor = await createKittenCompositor(pool);
        const composed = composeKitten(compositor, VERIFY_APPEARANCE, () => Date.now());
        actual = {
          slots: SLOT_NAMES.map((s) => [s, composed.slots[s]] as const),
          card: composeCardSnapshot(composed, CARD_SNAPSHOT_SIZE),
        };
      }
      return actual;
    },
    dropActual: () => {
      actual = null;
    },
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
