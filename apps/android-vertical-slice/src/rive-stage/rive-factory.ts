/**
 * 真實 Rive 工廠（注入 stage-controller 的 mountStage）。
 * src/rive-stage/ 為唯一可 import @rive-app/react-native 的目錄。
 *
 * R7 問題 1 根因與修正：`@rive-app/react-native` 0.5.18 新 Runtime（experimental，預設 backend）
 * 的 Android AssetLoader 以 DataSourceResolver 解析 referencedAssets，只認 `sourceUrl`／`sourceAssetId`／
 * `sourceAsset`，`{ image: RiveImage }` 會被靜默略過（只有 legacy backend 處理 image 欄位），
 * 於是全部槽位 PNG 都沒有註冊，舞台只剩 .riv 內建的向量線條。
 * 做法：槽位 PNG 以 `{ sourceUrl: 'file://…', type: 'image' }` 交給 Runtime；loadCdn 固定 false。
 *
 * #190（ADR-005）：槽位 PNG 已由原生模組（ShinuanPngCodec）在編碼時直接寫成 App 私有快取檔，
 * 本工廠不再做任何位元組／base64 I/O，只負責以引用計數持有／釋放那組檔案（SlotFileSet）。
 */

import { RiveFileFactory, type RiveFile, type ViewModelInstance } from '@rive-app/react-native';
import type { StageFactory } from './stage-controller';

/** 單一槽位的暫存檔資產；dispose 時釋放對該組檔案的引用（歸零才刪檔）。 */
export interface SlotFileAsset {
  readonly sourceUrl: string;
  readonly fileName: string;
  dispose(): void;
}

export const riveFactory: StageFactory<SlotFileAsset, RiveFile, ViewModelInstance> = {
  async loadImage(slot) {
    slot.fileSet.retain();
    let released = false;
    return {
      sourceUrl: slot.fileUri,
      fileName: slot.fileName,
      dispose() {
        if (released) return;
        released = true;
        slot.fileSet.release();
      },
    };
  },
  // 不帶 referencedAssets：原生端直接解析，不註冊圖片；缺圖不算解析失敗（M-395-7）。
  preflight(bytes) {
    return RiveFileFactory.fromBytes(bytes, undefined, false);
  },
  fromBytes(bytes, referencedAssets) {
    const resolved: Record<string, { sourceUrl: string; type: 'image' }> = {};
    for (const [key, asset] of Object.entries(referencedAssets)) resolved[key] = { sourceUrl: asset.sourceUrl, type: 'image' };
    return RiveFileFactory.fromBytes(bytes, resolved, false);
  },
};
