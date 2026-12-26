/**
 * 唯讀資產 URL（Vite 於建置期解析；不複製、不修改 `assets/`）。
 * - 合成母片：`assets/cats/exotic_flat_face/*.png` 、`shared_variants`、`poses`、`limb_masks` / `pattern_masks`（跨目錄同名圖層即拋錯）
 * - 真實 Rive 檔：`assets/rive/shinuan_cat_core.<hash>.riv`（帶版本號；由 `shinuan_cat_core.manifest.json` 指名，載入後核對 SHA-256）
 */
import { mergePartUrls } from './kitten-compositor';
import manifestUrl from '../../../../assets/rive/shinuan_cat_core.manifest.json?url';

const rivUrls = import.meta.glob('../../../../assets/rive/shinuan_cat_core.*.riv', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

/** 帶版本號 `.riv` 檔名（不含目錄）→ URL。 */
export const RIV_FILE_URLS: Readonly<Record<string, string>> = Object.freeze(
  Object.fromEntries(Object.entries(rivUrls).map(([path, url]) => [path.slice(path.lastIndexOf('/') + 1), url])),
);

/** `shinuan_cat_core.manifest.json` 之 URL。 */
export const RIV_MANIFEST_URL: string = manifestUrl;

const exoticUrls = import.meta.glob('../../../../assets/cats/exotic_flat_face/*.png', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const sharedUrls = import.meta.glob('../../../../assets/cats/shared_variants/*.png', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const limbUrls = import.meta.glob('../../../../assets/cats/limb_masks/*.png', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const patternUrls = import.meta.glob('../../../../assets/cats/pattern_masks/*.png', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const poseUrls = import.meta.glob('../../../../assets/cats/poses/*.png', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

/** 檔名（含 `.png`）→ URL。 */
export const PART_FILE_URLS: Readonly<Record<string, string>> = Object.freeze(mergePartUrls(exoticUrls, sharedUrls, poseUrls, limbUrls, patternUrls));

const sideUrls = import.meta.glob('../../../../assets/cats/side_rig/*.png', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

/** 側面圖檔名（含 `.png`）→ URL（#292）。只有網址，不併入 {@link PART_FILE_URLS}，啟用側面時才下載。 */
export const SIDE_FILE_URLS: Readonly<Record<string, string>> = Object.freeze(mergePartUrls(sideUrls));
