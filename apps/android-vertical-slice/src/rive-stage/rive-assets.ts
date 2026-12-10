/**
 * `.riv` 與 manifest 的載入（Metro asset）。
 *
 * - 以 Metro `require` 取得 assets/rive/shinuan_cat_core.de14d503cbc0.riv（需 metro.config.js 的 assetExts 含 'riv'）
 *   與 shinuan_cat_core.manifest.json；
 * - 以 fetch(Image.resolveAssetSource(...).uri) 讀位元組；
 * - 載入前以純 TS sha256 核對（manifest 與本地常數須互相一致，且位元組須符合），不符即拒絕（fail-closed，phase 'riv-sha'）。
 */

import { Image } from 'react-native';
import { rnFetchBytes } from '../compose/parts-assets';
import { STAGE_TIMING, perfNow } from '../perf/stage-timing-runtime';
import { RIV_SHA256, RIV_SIZE } from './contract';
import { StageError, verifyRivBytes } from './stage-controller';

// tsconfig 為 `types: []`，故自行宣告 Metro 的 require（只用字面字串，Metro 可靜態解析）。
declare const require: (id: string) => any;

interface RivManifest {
  readonly version: string;
  readonly sha256: string;
  readonly size: number;
}

let cached: Promise<Uint8Array> | null = null;

async function loadOnce(): Promise<Uint8Array> {
  const manifest = require('../../../../assets/rive/shinuan_cat_core.manifest.json') as RivManifest;
  if (manifest.sha256 !== RIV_SHA256 || manifest.size !== RIV_SIZE) {
    throw new StageError('riv-sha', `manifest 與本地契約常數不一致：manifest sha=${manifest.sha256} size=${manifest.size}`);
  }
  const moduleId = require('../../../../assets/rive/shinuan_cat_core.de14d503cbc0.riv') as number;
  const source = Image.resolveAssetSource(moduleId);
  if (!source || !source.uri) throw new StageError('riv-sha', '無法解析 .riv asset（確認 metro.config.js assetExts 含 riv）');
  let bytes: Uint8Array;
  const fetchT0 = perfNow();
  try {
    // D8：release 的 uri 為 res/raw 資源名，由 rnFetchBytes 走原生輔助；debug 仍為 Metro http（同一 fetch 路徑）。
    bytes = await rnFetchBytes(source.uri);
  } catch (e) {
    throw new StageError('riv-sha', `讀取 .riv 失敗：${e instanceof Error ? e.message : String(e)}`, e);
  }
  const verifyT0 = perfNow();
  STAGE_TIMING.record('rivFetch', verifyT0 - fetchT0);
  verifyRivBytes(bytes, { sha256: manifest.sha256, size: manifest.size });
  STAGE_TIMING.record('rivVerify', perfNow() - verifyT0);
  return bytes;
}

/** 載入並驗證 .riv 位元組；成功結果快取，失敗不快取（可重試）。 */
export function loadRivBytes(): Promise<Uint8Array> {
  if (!cached) {
    cached = loadOnce().catch((e) => {
      cached = null;
      throw e;
    });
  }
  return cached;
}
