/**
 * 真實 Rive 工廠（注入 stage-controller 的 mountStage）。
 * src/rive-stage/ 為唯一可 import @rive-app/react-native 的目錄。
 * `RiveFileFactory.fromBytes` 的 referencedAssets 使用 ResolvedReferencedAsset 的 `{ image: RiveImage }` 形式
 * （與 useRiveFile 對 RiveImage 的解析一致）；loadCdn 固定 false。
 */

import { RiveFileFactory, RiveImages, type RiveFile, type RiveImage, type ViewModelInstance } from '@rive-app/react-native';
import type { StageFactory } from './stage-controller';

export const riveFactory: StageFactory<RiveImage, RiveFile, ViewModelInstance> = {
  loadImage: (bytes) => RiveImages.loadFromBytesAsync(bytes),
  fromBytes: (bytes, referencedAssets) => RiveFileFactory.fromBytes(bytes, referencedAssets, false),
};
