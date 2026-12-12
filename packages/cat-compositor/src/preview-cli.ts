/**
 * SHINUAN-B1-02 PO 目視檢核圖產生器（Node 專用；輸出不入主 Repo）。
 *
 * 用法：`corepack pnpm compositor:preview -- <輸出目錄> [資產目錄...]`（可指定一個或多個資產目錄）
 * 預設資產目錄：`assets/cats/exotic_flat_face` 與 `assets/cats/shared_variants`（兩目錄合併為單一資產池）。
 *
 * 產出：7 大花色槽位總覽、藍金異色瞳、純白防發灰、4 色毛底耳窩／線稿羽化邊檢核圖與 README.md 索引。
 * 檢核圖為槽位個別陳列（非整貓組裝）：舞台組裝縮放由 B2-01 骨骼決定，不在本單範圍。
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { CoatPatternTrait, PetAppearance, PupilColorTrait } from '../../contracts/src/index';
import { createCatCompositor, type ComposedCatParts } from './compositor';
import { SLOT_NAMES, type SlotName } from './constants';
import type { ExtendedVisualOptions } from './options';
import { downsampleHalf, type RgbaImage } from './raster';
import { loadCatAssetPoolFromDirectories, writePngFile } from './node';

const BG_A = [255, 255, 255] as const;
const BG_B = [226, 226, 230] as const;
const CHECKER = 16;

/** 將非預乘 RGBA 以 SrcOver 疊於棋盤格背景，貼至畫布 (ox, oy)。 */
function pasteOnChecker(canvas: RgbaImage, img: RgbaImage, ox: number, oy: number): void {
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      const cx = ox + x;
      const cy = oy + y;
      if (cx < 0 || cy < 0 || cx >= canvas.width || cy >= canvas.height) continue;
      const s = (y * img.width + x) * 4;
      const d = (cy * canvas.width + cx) * 4;
      const bg = ((Math.floor(cx / CHECKER) + Math.floor(cy / CHECKER)) & 1) === 0 ? BG_A : BG_B;
      const a = img.data[s + 3]! / 255;
      canvas.data[d] = Math.round(img.data[s]! * a + bg[0] * (1 - a));
      canvas.data[d + 1] = Math.round(img.data[s + 1]! * a + bg[1] * (1 - a));
      canvas.data[d + 2] = Math.round(img.data[s + 2]! * a + bg[2] * (1 - a));
      canvas.data[d + 3] = 255;
    }
  }
}

function sheet(tiles: readonly RgbaImage[], cols: number, tile: number): RgbaImage {
  const rows = Math.ceil(tiles.length / cols);
  const canvas: RgbaImage = { width: cols * tile, height: rows * tile, data: new Uint8Array(cols * tile * rows * tile * 4) };
  for (let i = 0; i < canvas.data.length; i += 4) {
    canvas.data[i] = 250;
    canvas.data[i + 1] = 250;
    canvas.data[i + 2] = 250;
    canvas.data[i + 3] = 255;
  }
  tiles.forEach((img, i) => {
    const ox = (i % cols) * tile + Math.floor((tile - img.width) / 2);
    const oy = Math.floor(i / cols) * tile + Math.floor((tile - img.height) / 2);
    pasteOnChecker(canvas, img, ox, oy);
  });
  return canvas;
}

function appearance(
  coatPattern: CoatPatternTrait,
  primaryHex: string,
  secondaryHex: string | null,
  pupilColor: PupilColorTrait = 'amber',
): PetAppearance {
  return {
    head: 'flat_face',
    ears: 'small_round',
    eyes: 'big_round',
    pupilColor,
    coatPattern,
    tail: 'short_bobtail',
    body: 'chubby',
    colorParams: { primaryHex, secondaryHex, lightnessDelta: 0, saturationDelta: 0 },
  };
}

interface PreviewCase {
  readonly file: string;
  readonly title: string;
  readonly appearance: PetAppearance;
  readonly options?: ExtendedVisualOptions;
}

/** 7 大花色代表參數（PO 目視用，非規格數值）。 */
export const PATTERN_PREVIEW_CASES: readonly PreviewCase[] = [
  { file: '01_solid_cream.png', title: 'solid（奶油 #F7E2BC）', appearance: appearance('solid', '#F7E2BC', null) },
  {
    file: '02_colorpoint_seal.png',
    title: 'colorpoint（奶白 #F2E6D8 ＋ 海豹棕重點 #5C3D2E，預設海豹鼻）',
    appearance: appearance('colorpoint', '#F2E6D8', '#5C3D2E', 'sapphire'),
  },
  {
    file: '03_tabby_mackerel.png',
    title: 'tabby_mackerel（橘 #E89246 ＋ 深橘紋 #A8572A）',
    appearance: appearance('tabby_mackerel', '#E89246', '#A8572A', 'emerald'),
  },
  {
    file: '04_bicolor_tuxedo.png',
    title: 'bicolor_tuxedo（黑 #2E2E2E ＋ 白 #FAF6F0）',
    appearance: appearance('bicolor_tuxedo', '#2E2E2E', null, 'emerald'),
  },
  {
    file: '05_calico.png',
    title: 'calico（白底 ＋ 橘 #E89246 ＋ 黑 #2E2E2E，長毛 chest_ruff）',
    appearance: appearance('calico', '#E89246', '#2E2E2E', 'copper'),
    options: { coatLength: 'long' },
  },
  {
    file: '06_tortoiseshell.png',
    title: 'tortoiseshell（橘 #D9822B ＋ 深棕 #3B2A20）',
    appearance: appearance('tortoiseshell', '#D9822B', '#3B2A20', 'copper'),
  },
  {
    file: '07_starry_rare.png',
    title: 'starry_rare（藍灰 #9EABB8 ＋ 星塵 Screen #FFF7DC）',
    appearance: appearance('starry_rare', '#9EABB8', null, 'sapphire'),
  },
];

function slotSheet(parts: ComposedCatParts): RgbaImage {
  const tiles = SLOT_NAMES.map((slot) => {
    const img = parts.slots[slot];
    return img.width >= 512 ? downsampleHalf(img) : img;
  });
  return sheet(tiles, 6, 256);
}

function fullTiles(parts: ComposedCatParts, slots: readonly SlotName[]): RgbaImage[] {
  return slots.map((s) => parts.slots[s]);
}

export function generatePreviews(outDir: string, assetDirs: string | readonly string[]): string[] {
  mkdirSync(outDir, { recursive: true });
  const pool = loadCatAssetPoolFromDirectories(typeof assetDirs === 'string' ? [assetDirs] : assetDirs, { resolution: 512 });
  const compositor = createCatCompositor(pool, { onWarning: () => undefined });
  const written: string[] = [];
  const readme: string[] = [
    '# SHINUAN-B1-02 預合成檢核圖（PO 目視驗收用，不入主 Repo）',
    '',
    '- 產生方式：`corepack pnpm compositor:preview -- <本目錄>`（執行期解析度 512×512）。',
    '- 槽位總覽為 §3.1 動態槽位個別陳列（每格 256×256，依序：' + SLOT_NAMES.join('、') + '），背景棋盤格僅為顯示透明度。',
    '- 整貓舞台組裝縮放由 B2-01 Rive 骨骼依 manifest.json 決定，不在本單範圍。',
    '',
    '| 檔案 | 內容 |',
    '| --- | --- |',
  ];

  for (const c of PATTERN_PREVIEW_CASES) {
    const parts = compositor.composeCatParts(c.appearance, c.options);
    writePngFile(join(outDir, c.file), slotSheet(parts));
    written.push(c.file);
    readme.push(`| \`${c.file}\` | ${c.title}；cacheKey \`${parts.cacheKey.slice(0, 16)}…\` |`);
  }

  const hetero = compositor.composeCatParts(appearance('solid', '#FAF6F0', null, 'heterochromia_blue_gold'));
  const heteroFile = '08_heterochromia_blue_gold.png';
  writePngFile(join(outDir, heteroFile), sheet(fullTiles(hetero, ['slot_eye_iris_L', 'slot_eye_iris_R', 'slot_head']), 3, 512));
  written.push(heteroFile);
  readme.push(`| \`${heteroFile}\` | 藍金異色瞳：左 slot_eye_iris_L #5C95C9、右 slot_eye_iris_R #D89438、高光純白；右為純白頭部 |`);

  const white = compositor.composeCatParts(appearance('solid', '#FAF6F0', null, 'sapphire'));
  const whiteFile = '09_pure_white_FAF6F0.png';
  writePngFile(join(outDir, whiteFile), sheet(fullTiles(white, ['slot_head', 'slot_body_torso', 'slot_tail']), 3, 512));
  written.push(whiteFile);
  readme.push(`| \`${whiteFile}\` | 純白 #FAF6F0 solid 防發灰：head、body_torso、tail |`);

  const earCases: Array<[string, PetAppearance]> = [
    ['奶油 #F7E2BC', appearance('solid', '#F7E2BC', null)],
    ['海豹重點 #F2E6D8＋#5C3D2E', appearance('colorpoint', '#F2E6D8', '#5C3D2E', 'sapphire')],
    ['藍灰 #9EABB8', appearance('solid', '#9EABB8', null)],
    ['純白 #FAF6F0', appearance('solid', '#FAF6F0', null)],
  ];
  const earTiles: RgbaImage[] = [];
  for (const [, app] of earCases) earTiles.push(...fullTiles(compositor.composeCatParts(app), ['slot_ear_L', 'slot_ear_R', 'slot_head']));
  const earFile = '10_ear_pink_linework_4colors.png';
  writePngFile(join(outDir, earFile), sheet(earTiles, 3, 512));
  written.push(earFile);
  readme.push(
    `| \`${earFile}\` | 4 色毛底（由上而下：${earCases.map(([t]) => t).join('／')}）之 ear_L、ear_R、head：粉紅耳窩 #E8A6A0 與 Color-to-Alpha 線稿羽化邊顯色 |`,
  );

  const mottle = compositor.composeCatParts(appearance('tortoiseshell', '#D9822B', '#3B2A20'), {
    noseColor: { id: 'mottled_pink_black', hex: '#D98E88', secondaryHex: '#3B2A20' },
  });
  const mottleFile = '11_mottled_paw_pad_nose.png';
  writePngFile(join(outDir, mottleFile), sheet(fullTiles(mottle, ['slot_nose', 'slot_paw_pad_L', 'slot_paw_pad_R']), 3, 512));
  written.push(mottleFile);
  readme.push(`| \`${mottleFile}\` | 花肉球（pawPadColor 沿用 noseColor：#D98E88 ＋ 花斑 #3B2A20）；鼻頭無專屬花斑遮罩資產，secondaryHex 安全略過 |`);

  writeFileSync(join(outDir, 'README.md'), readme.join('\n') + '\n', 'utf8');
  written.push('README.md');
  return written;
}

const invokedDirectly = (() => {
  const entry = process.argv[1];
  return typeof entry === 'string' && /preview-cli\.ts$/.test(entry.replace(/\\/g, '/'));
})();

if (invokedDirectly) {
  const args = process.argv.slice(2).filter((a) => a !== '--');
  const outDir = args[0];
  if (!outDir) {
    console.error('用法：corepack pnpm compositor:preview -- <輸出目錄> [資產目錄...]（預設讀 exotic_flat_face 與 shared_variants）');
    process.exit(1);
  }
  const assetDirs = (args.length > 1 ? args.slice(1) : ['assets/cats/exotic_flat_face', 'assets/cats/shared_variants']).map((d) => resolve(d));
  const files = generatePreviews(resolve(outDir), assetDirs);
  console.log(`已輸出 ${files.length} 個檢核檔至 ${resolve(outDir)}：${files.join(', ')}`);
}
