/** 放養視窗量測（#264）的來源與部位分類，供 `measure-cat-window.mjs` 與 `overlay-cat-window.test.ts` 共用。 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..', '..', '..');
export const RIV_PATH = join(ROOT, 'assets/rive/shinuan_cat_core.riv');
/** 合成器讀取的貓圖目錄；前五個為 1024 解析度的正面與姿勢圖，最後一個為側面圖。 */
export const CAT_IMAGE_DIRS = ['exotic_flat_face', 'shared_variants', 'poses', 'pattern_masks', 'limb_masks'];
export const CAT_SIDE_DIR = 'side_rig';
const SOURCE_DIRS = [...[...CAT_IMAGE_DIRS, CAT_SIDE_DIR].map((d) => `assets/cats/${d}`), 'packages/cat-compositor/src'];

/**
 * 槽位屬於哪個部位。以底線分詞比對，`near` 才不會被當成 `ear`。
 * @param {string} slot
 * @returns {'body' | 'head' | 'tail'}
 */
export function kindOf(slot) {
  const words = slot.split('_');
  if (words.includes('tail')) return 'tail';
  return words.some((w) => ['head', 'ear', 'eye', 'nose'].includes(w)) ? 'head' : 'body';
}

export const rivSha = () => createHash('sha256').update(readFileSync(RIV_PATH)).digest('hex');

/** 貓圖素材與合成器程式的合併雜湊；文字檔的換行先統一，結果不受簽出設定影響。 */
export function sourcesSha() {
  const hash = createHash('sha256');
  for (const dir of SOURCE_DIRS) {
    const files = readdirSync(join(ROOT, dir), { recursive: true, withFileTypes: true })
      .filter((f) => f.isFile())
      .map((f) => join(f.parentPath, f.name).slice(ROOT.length).replaceAll('\\', '/').replace(/^\//, ''));
    for (const file of files.sort()) {
      const raw = readFileSync(join(ROOT, file));
      const data = /\.(png|webp)$/.test(file) ? raw : Buffer.from(raw.toString('utf8').replaceAll('\r\n', '\n'));
      hash.update(`${file}\0${data.length}\0`).update(data);
    }
  }
  return hash.digest('hex');
}
