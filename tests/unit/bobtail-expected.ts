import type { CatAssetPool } from '../../packages/cat-compositor/src/asset-pool';
import type { RgbaImage } from '../../packages/cat-compositor/src/raster';

/** #391：短尾輸出會縮短，所以先把短尾素材搬到新位置，再與合成結果逐像素比對。 */
export function bobtailExpectedPool(pool: CatAssetPool): CatAssetPool {
  const layers = new Map(pool.layers);
  for (const [key, image] of pool.layers) if (key.startsWith('tail__short_bobtail__')) layers.set(key, moved(image));
  return { resolution: pool.resolution, layers };
}

/** 以 1024 座標表示：切口 (148, 625) 移到 (330, 625)，長度 0.45、粗細 0.75，藏在身體後的根部另外拉長。 */
function moved({ width, height, data }: RgbaImage): RgbaImage {
  const unit = width / 1024;
  const out = new Uint8Array(data.length);
  for (let y = 0; y < height; y++) {
    const fromY = Math.floor((474.33 + ((y + 0.5) / unit - 512) / 0.75) * unit);
    for (let x = 0; x < width; x++) {
      let source = -327.56 + ((x + 0.5) / unit - 116) / 0.45;
      if (source < 260) source = Math.min(232.6 + 0.1054 * source, 2601 + 8 * source);
      const fromX = Math.floor(source * unit);
      if (fromX < 0 || fromX >= width || fromY < 0 || fromY >= height) continue;
      const from = (fromY * width + fromX) * 4;
      out.set(data.subarray(from, from + 4), (y * width + x) * 4);
    }
  }
  return { width, height, data: out };
}
