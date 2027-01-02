// SHINUAN-ART-INTAKE-01（#179）PR-1｜A 組場景素材（房間背景、狀態圖示、互動小物）入庫清冊驗證。
// 只驗 Repo 內一致（manifest 為基準）；不讀取 Dropbox 路徑。

import { readFileSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { ICON_IDS } from '../../packages/contracts/src/index';
import { readPngHeader, sha256 } from '../../scripts/art-pipeline/image-io.mjs';

const REPO_ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SCENE_DIR = join(REPO_ROOT, 'assets', 'scene');
const MANIFEST_PATH = join(SCENE_DIR, 'manifest.json');

interface ManifestAsset {
  path: string;
  category: 'background' | 'status_icon' | 'prop' | 'adoption_icon' | 'furniture' | 'shop';
  sha256: string;
  bytes: number;
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  hasTrns: boolean;
  hasAlpha: boolean;
  source: { path: string; sha256: string };
}

const manifestText = readFileSync(MANIFEST_PATH, 'utf8');
const manifest = JSON.parse(manifestText) as { schemaVersion: number; assets: ManifestAsset[] };

const EXPECTED_FILES: Record<string, string[]> = {
  'adoption-icons': [
    'ico_01_back_arrow.png',
    'ico_02_room_chevron_left.png',
    'ico_03_breed_dropdown.png',
    'ico_04a_gender_male.png',
    'ico_04b_gender_female.png',
    'ico_05_selected_check.png',
    'ico_06_cat_paw.png',
    'ico_07_double_heart.png',
    'ico_08_sparkle_stars.png',
    'ico_09_mystery_question.png',
    'ico_10_easter_egg_crown.png',
    'ico_11_random_dice.png',
    'ico_12_guide_book.png',
    'vfx_02_sleep_zzz.png',
  ],
  backgrounds: [
    'room_bg__breeding_hub.png',
    'room_bg__cozy_night.png',
    'room_bg__cozy_night_empty.png',
    'room_bg__father_room.png',
    'room_bg__litter_room.png',
    'room_bg__mother_room.png',
    'room_bg__warm_day.png',
    'room_bg__warm_day_empty.png',
  ],
  // SHINUAN-ART-ROOM-01（#335）：房間家具零件（RGBA 去背）
  furniture: [
    // SHINUAN-HOME-DOOR-01（#370）：小貓門（關、開兩態）
    'furn_cat_door__closed.png',
    'furn_cat_door__open.png',
    'furn_curtain_linen.png',
    'furn_cushion_cream.png',
    // SHINUAN-ART-ROOM-02（#347）：房間生活道具（水碗／飼料碗三態、毛線球）
    'furn_food_bowl__empty.png',
    'furn_food_bowl__full.png',
    'furn_food_bowl__full_dull.png',
    'furn_food_bowl__full_spoiled.png',
    'furn_food_bowl__half.png',
    'furn_food_bowl__half_dull.png',
    'furn_food_bowl__half_spoiled.png',
    // SHINUAN-ART-LITTER-BOX（#411）：貓家貓砂盆 4 態（乾淨／便便／尿塊／便便＋尿塊）
    'furn_litter_box__both.png',
    'furn_litter_box__clean.png',
    'furn_litter_box__pee.png',
    'furn_litter_box__poop.png',
    'furn_plant_potted.png',
    'furn_rug_woven.png',
    'furn_shelf_wood.png',
    'furn_toy_ball_yarn.png',
    'furn_water_bowl__empty.png',
    'furn_water_bowl__full.png',
    'furn_water_bowl__full_dull.png',
    'furn_water_bowl__full_spoiled.png',
    'furn_water_bowl__half.png',
    'furn_water_bowl__half_dull.png',
    'furn_water_bowl__half_spoiled.png',
  ],
  'status-icons': [
    'icon_angry.png',
    'icon_ball.png',
    'icon_fish.png',
    'icon_heart.png',
    'icon_hospital.png',
    'icon_sleep_zzz.png',
    'icon_sweat.png',
    'icon_water.png',
  ],
  // prop_adopted_sticker.png：#404 領養完成畫面；prop_home_house.png：#370 桌面小房子；prop_*_pour.png：#395 倒掉飼料、倒掉水圖示；prop_litter_scoop.png：#419 貓砂鏟圖示
  props: ['prop_adopted_sticker.png', 'prop_feather_wand.png', 'prop_home_house.png', 'prop_kibble_bowl.png', 'prop_kibble_pour.png', 'prop_litter_scoop.png', 'prop_water_bowl.png', 'prop_water_pour.png', 'prop_wet_can.png'],
  // SHINUAN-SHOP-01（#437）：商店與背包美術（SHOP-01～SHOP-14，D-437-09）
  shop: [
    'shop_empty_backpack.png',
    'shop_empty_shelf.png',
    'shop_ico_cat_all.png',
    'shop_ico_cat_treat.png',
    'shop_ico_coin.png',
    'shop_ico_explore_book.png',
    'shop_ico_free_heart.png',
    'shop_item_free_kibble.png',
    'shop_item_free_water.png',
    'shop_store_coming_soon.png',
    'shop_store_shinuan_banner.png',
    'shop_store_shinuan_logo.png',
    'shop_toolbar_backpack.png',
    'shop_toolbar_shop.png',
  ],
};

const CATEGORY_DIR: Record<ManifestAsset['category'], string> = {
  adoption_icon: 'adoption-icons',
  background: 'backgrounds',
  furniture: 'furniture',
  status_icon: 'status-icons',
  prop: 'props',
  shop: 'shop',
};

/** 掃 PNG chunk 判斷是否含 tRNS。 */
function pngHasTrns(buf: Buffer): boolean {
  let off = 8;
  while (off + 8 <= buf.length) {
    const len = buf.readUInt32BE(off);
    if (buf.toString('ascii', off + 4, off + 8) === 'tRNS') return true;
    off += 12 + len;
  }
  return false;
}

describe('assets/scene 檔案清冊（AC-1）', () => {
  it('根目錄只有 manifest.json 與六個子目錄', () => {
    const entries = readdirSync(SCENE_DIR, { withFileTypes: true });
    const files = entries.filter((e) => e.isFile()).map((e) => e.name);
    const dirs = entries.filter((e) => e.isDirectory()).map((e) => e.name).sort();
    expect(files).toEqual(['manifest.json']);
    expect(dirs).toEqual(['adoption-icons', 'backgrounds', 'furniture', 'props', 'shop', 'status-icons']);
  });

  it.each(Object.entries(EXPECTED_FILES))('%s 只含預期的 PNG（無其他檔案、子目錄或隱藏檔）', (dir, expected) => {
    const entries = readdirSync(join(SCENE_DIR, dir), { withFileTypes: true });
    expect(entries.every((e) => e.isFile())).toBe(true);
    expect(entries.map((e) => e.name).sort()).toEqual([...expected].sort());
  });

  it('manifest 的 path 集合等於實際檔案集合（共 79 張）', () => {
    const actual: string[] = [];
    for (const [dir, names] of Object.entries(EXPECTED_FILES)) {
      for (const n of names) actual.push(`assets/scene/${dir}/${n}`);
    }
    expect(manifest.assets.map((a) => a.path).sort()).toEqual(actual.sort());
    expect(manifest.assets).toHaveLength(79);
  });
});

describe('manifest 結構與格式（AC-3）', () => {
  it('頂層 schemaVersion 為 1，assets 依 path 字典序排列', () => {
    expect(manifest.schemaVersion).toBe(1);
    expect(Object.keys(manifest).sort()).toEqual(['assets', 'schemaVersion']);
    const paths = manifest.assets.map((a) => a.path);
    const sorted = [...paths].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
    expect(paths).toEqual(sorted);
  });

  it('格式：2 空白縮排、LF、結尾換行、無本機絕對路徑', () => {
    expect(manifestText).not.toContain('\r');
    expect(manifestText.endsWith('\n')).toBe(true);
    expect(manifestText.endsWith('\n\n')).toBe(false);
    expect(manifestText).toBe(JSON.stringify(manifest, null, 2) + '\n');
    expect(manifestText).not.toMatch(/[A-Za-z]:\\/);
    expect(manifestText).not.toMatch(/\\\\/);
  });

  it('每筆欄位完整且型別正確', () => {
    const keys = ['bitDepth', 'bytes', 'category', 'colorType', 'hasAlpha', 'hasTrns', 'height', 'path', 'sha256', 'source', 'width'];
    for (const a of manifest.assets) {
      expect(Object.keys(a).sort()).toEqual(keys);
      expect(Object.keys(a.source).sort()).toEqual(['path', 'sha256']);
      expect(a.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(a.source.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(a.path).not.toContain('\\');
      expect(a.source.path).not.toContain('\\');
      expect(a.source.path).not.toMatch(/^[A-Za-z]:/);
      expect(posix.dirname(a.path)).toBe(`assets/scene/${CATEGORY_DIR[a.category]}`);
    }
  });

  it('位元組原樣入庫：source.sha256 等於 sha256', () => {
    for (const a of manifest.assets) expect(a.source.sha256).toBe(a.sha256);
  });
});

describe('逐檔驗證（AC-2、AC-5、AC-6）', () => {
  it.each(manifest.assets.map((a) => [a.path, a] as const))('%s', (_p, a) => {
    const buf = readFileSync(join(REPO_ROOT, a.path));
    expect(sha256(buf)).toBe(a.sha256);
    expect(buf.length).toBe(a.bytes);

    const header = readPngHeader(buf);
    expect(header).not.toBeNull();
    expect(header).toEqual({ width: a.width, height: a.height, bitDepth: a.bitDepth, colorType: a.colorType });

    const hasTrns = pngHasTrns(buf);
    expect(hasTrns).toBe(a.hasTrns);
    const hasAlpha = a.colorType === 4 || a.colorType === 6 || hasTrns;
    expect(hasAlpha).toBe(a.hasAlpha);

    if (a.category === 'status_icon' || a.category === 'prop' || a.category === 'adoption_icon' || a.category === 'furniture') {
      expect(a.hasAlpha).toBe(true);
    }
    if (a.category === 'furniture') {
      expect(a.bitDepth).toBe(8);
      expect(a.colorType).toBe(6);
    }
    if (a.category === 'adoption_icon') {
      expect(a.width).toBe(512);
      expect(a.height).toBe(512);
      expect(a.bitDepth).toBe(8);
      expect(a.colorType).toBe(6);
    }
    if (a.category === 'shop') {
      expect(a.bitDepth).toBe(8);
      expect(a.colorType).toBe(6);
      expect(a.hasAlpha).toBe(true);
      if (a.path === 'assets/scene/shop/shop_store_shinuan_banner.png') {
        expect(a.width).toBe(1200);
        expect(a.height).toBe(525);
      } else {
        expect(a.width).toBe(512);
        expect(a.height).toBe(512);
      }
    }
    if (a.category === 'background' && a.path.endsWith('_empty.png')) {
      // #335：空房間背景為 2× 尺寸 RGBA（與舊 768×1376 RGB 背景分開驗證）
      expect(a.width).toBe(1536);
      expect(a.height).toBe(2752);
      expect(a.bitDepth).toBe(8);
      expect(a.colorType).toBe(6);
      expect(a.hasAlpha).toBe(true);
    } else if (a.category === 'background') {
      expect(a.width).toBe(768);
      expect(a.height).toBe(1376);
      expect(a.bitDepth).toBe(8);
      expect(a.colorType).toBe(2);
    }
  });
});

describe('命名與契約（AC-4）', () => {
  it('圖示檔名去掉 icon_ 前綴後等於 contracts 的 ICON_IDS', () => {
    const ids = (EXPECTED_FILES['status-icons'] ?? []).map((n) => n.replace(/^icon_/, '').replace(/\.png$/, ''));
    expect([...ids].sort()).toEqual([...ICON_IDS].sort());
    const fromManifest = manifest.assets
      .filter((a) => a.category === 'status_icon')
      .map((a) => posix.basename(a.path).replace(/^icon_/, '').replace(/\.png$/, ''));
    expect(fromManifest.sort()).toEqual([...ICON_IDS].sort());
  });
});
