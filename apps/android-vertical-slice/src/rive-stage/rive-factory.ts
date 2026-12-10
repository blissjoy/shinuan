/**
 * 真實 Rive 工廠（注入 stage-controller 的 mountStage）。
 * src/rive-stage/ 為唯一可 import @rive-app/react-native 的目錄。
 *
 * R7 問題 1 根因與修正：`@rive-app/react-native` 0.5.18 新 Runtime（experimental，預設 backend）
 * 的 Android AssetLoader 以 DataSourceResolver 解析 referencedAssets，只認 `sourceUrl`／`sourceAssetId`／
 * `sourceAsset`，`{ image: RiveImage }` 會被靜默略過（只有 legacy backend 處理 image 欄位），
 * 於是 17 個槽位 PNG 都沒有註冊，舞台只剩 .riv 內建的向量線條。
 * 改為與 PR #180 spike 已驗證相同的做法：槽位 PNG 先寫成 App 私有快取檔（原生模組 ShinuanSlotFiles），
 * 再以 `{ sourceUrl: 'file://…', type: 'image' }` 交給 Runtime；loadCdn 固定 false。
 */

import { NativeModules } from 'react-native';
import { RiveFileFactory, type RiveFile, type ViewModelInstance } from '@rive-app/react-native';
import { bytesToBase64 } from '../compose/base64';
import { STAGE_TIMING } from '../perf/stage-timing-runtime';
import type { StageFactory } from './stage-controller';

interface SlotFilesNative {
  clear(): Promise<null>;
  writeBase64(fileName: string, base64: string): Promise<string>;
  remove(fileName: string): Promise<null>;
}

/** 單一槽位的暫存檔資產；dispose 時刪除暫存檔。 */
export interface SlotFileAsset {
  readonly sourceUrl: string;
  readonly fileName: string;
  dispose(): void;
}

function slotFiles(): SlotFilesNative {
  const m = (NativeModules as Record<string, unknown>).ShinuanSlotFiles as SlotFilesNative | undefined;
  if (!m) throw new Error('原生模組 ShinuanSlotFiles 不存在（APK 需重新建置）');
  return m;
}

let cleared: Promise<unknown> | null = null;
let seq = 0;

/** 同一 App 行程第一次寫入前清空暫存目錄（清掉前次行程殘留檔）。 */
function ensureCleared(m: SlotFilesNative): Promise<unknown> {
  if (!cleared) cleared = STAGE_TIMING.time('slotClear', () => m.clear()).catch((e: unknown) => {
      // 清除失敗只記錄、不阻擋掛載（暫存檔僅為渲染用途）
      console.warn('[rive-factory] 槽位暫存清除失敗', e);
      return null;
    });
  return cleared;
}

export const riveFactory: StageFactory<SlotFileAsset, RiveFile, ViewModelInstance> = {
  async loadImage(bytes, uniqueName) {
    const m = slotFiles();
    await ensureCleared(m);
    // 每次寫檔以遞增序號當檔名前綴：舊實例延後刪檔不會刪到新實例的檔案
    seq += 1;
    const fileName = `s${seq}-${uniqueName.replace(/[^A-Za-z0-9_-]/g, '_')}.png`;
    // #182：base64 轉換與原生寫檔分開計時（17 槽累加）
    const b64 = STAGE_TIMING.time('base64', () => bytesToBase64(new Uint8Array(bytes)));
    const sourceUrl = await STAGE_TIMING.time('slotWrite', () => m.writeBase64(fileName, b64));
    return {
      sourceUrl,
      fileName,
      dispose() {
        void m.remove(fileName).catch((e: unknown) => {
          console.warn('[rive-factory] 槽位暫存刪除失敗', fileName, e);
        });
      },
    };
  },
  fromBytes(bytes, referencedAssets) {
    const resolved: Record<string, { sourceUrl: string; type: 'image' }> = {};
    for (const [key, asset] of Object.entries(referencedAssets)) resolved[key] = { sourceUrl: asset.sourceUrl, type: 'image' };
    return RiveFileFactory.fromBytes(bytes, resolved, false);
  },
};
