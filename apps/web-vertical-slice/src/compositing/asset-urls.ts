/**
 * 唯讀資產 URL（Vite 於建置期解析；不複製、不修改 `assets/`）。
 * - 合成母片：`assets/cats/exotic_flat_face/*.png`
 * - 真實 Rive 檔：`assets/rive/shinuan_cat_core.<hash>.riv`（帶版本號；由 `shinuan_cat_core.manifest.json` 指名，載入後核對 SHA-256）
 */
import manifestUrl from '../../../../assets/rive/shinuan_cat_core.manifest.json?url';

const rivUrls = import.meta.glob('../../../../assets/rive/shinuan_cat_core.*.riv', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

/** 帶版本號 `.riv` 檔名（不含目錄）→ URL。 */
export const RIV_FILE_URLS: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(Object.entries(rivUrls).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url])),
);

/** `shinuan_cat_core.manifest.json` 之 URL。 */
export const RIV_MANIFEST_URL: string = manifestUrl;

const partUrls = import.meta.glob('../../../../assets/cats/exotic_flat_face/*.png', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

/** 檔名（含 `.png`）→ URL。 */
export const PART_FILE_URLS: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(Object.entries(partUrls).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url])),
);

