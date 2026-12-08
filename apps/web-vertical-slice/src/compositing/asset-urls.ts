/**
 * 唯讀資產 URL（Vite 於建置期解析；不複製、不修改 `assets/`）。
 * - 合成母片：`assets/cats/exotic_flat_face/*.png`
 * - 真實 Rive 檔：`assets/rive/shinuan_cat_core.riv`
 */
import rivUrl from '../../../../assets/rive/shinuan_cat_core.riv?url';

const partUrls = import.meta.glob('../../../../assets/cats/exotic_flat_face/*.png', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

/** 檔名（含 `.png`）→ URL。 */
export const PART_FILE_URLS: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(Object.entries(partUrls).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url])),
);

export const RIV_URL: string = rivUrl;
