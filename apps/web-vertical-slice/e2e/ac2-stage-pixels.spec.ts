/**
 * AC-2：真實 Rive（`shinuan_cat_core.riv`）＋瀏覽器內 1024×1024 合成之客觀驗證。
 * - 17 槽全部 `loaded`、Input 契約通過（診斷）；
 * - 畫布「非透明像素比例」：以瀏覽器截圖擷取舞台畫布（透明畫布疊在 `color.bg.paper` 底色上），
 *   計算與底色差異大於容差之像素比例（≈ 非透明像素比例）。Runtime 2.52.0 載入後先播約 2 秒不透明之 RIVE 標誌動畫，
 *   故先等待標誌結束（黑色像素比例 < 50%）再量測。門檻 {@link MIN_NON_TRANSPARENT_RATIO} 為開發實測後之建議值，待 PO 確認。
 * 不做逐像素比對（PO D2 第 5 點）。
 */
import { expect, test, type Page } from '@playwright/test';
import pngjs from 'pngjs';
import { ConsoleWatch, birthAndWaitCards, evidencePath, fixtureEntry, openParents, pickPairAndConfirm, selectSeed, vs, waitStageSettled, writeEvidence } from './helpers';

/** 建議門檻（開發實測值約 0.38～0.39，留安全餘裕；待 PO 確認）。 */
const MIN_NON_TRANSPARENT_RATIO = 0.25;
const PAPER = [0xfd, 0xf6, 0xe6] as const;
const TOLERANCE = 24;

interface PixelStats {
  readonly width: number;
  readonly height: number;
  readonly nonBackgroundRatio: number;
  readonly blackRatio: number;
}

async function canvasStats(page: Page, file?: string): Promise<PixelStats> {
  const buf = await page.locator('canvas.stage-canvas').screenshot(file ? { path: file } : {});
  const png = pngjs.PNG.sync.read(buf);
  let differ = 0;
  let black = 0;
  for (let i = 0; i < png.data.length; i += 4) {
    const r = png.data[i]!;
    const g = png.data[i + 1]!;
    const b = png.data[i + 2]!;
    if (Math.abs(r - PAPER[0]) + Math.abs(g - PAPER[1]) + Math.abs(b - PAPER[2]) > TOLERANCE) differ++;
    if (r + g + b < 30) black++;
  }
  const n = png.width * png.height;
  return { width: png.width, height: png.height, nonBackgroundRatio: differ / n, blackRatio: black / n };
}

/** 等待 RIVE 標誌動畫結束（黑色像素比例 < 50%），回傳等待毫秒數。 */
async function waitContentFrame(page: Page): Promise<number> {
  const t0 = Date.now();
  for (;;) {
    const s = await canvasStats(page);
    if (s.blackRatio < 0.5) return Date.now() - t0;
    if (Date.now() - t0 > 30_000) throw new Error('30 秒內未出現貓咪內容幀');
    await page.waitForTimeout(250);
  }
}

test('AC-2：17 槽 loaded、ViewModel 契約通過、舞台非透明像素比例高於門檻', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  const entry = fixtureEntry('vs-core-001');
  const results: Record<string, unknown>[] = [];

  await openParents(page);
  await pickPairAndConfirm(page);
  await selectSeed(page, 'vs-core-001');
  await birthAndWaitCards(page);

  const measure = async (label: string): Promise<void> => {
    expect(await waitStageSettled(page)).toBe('ready');
    const stage = await vs(page, (api) => api.getStage());
    expect(stage!.slotStatuses.filter((s) => s.status === 'loaded').length).toBe(17);
    expect(stage!.contractOk).toBe(true);
    const contentWaitMs = await waitContentFrame(page);
    await page.waitForTimeout(800);
    const stats = await canvasStats(page, evidencePath('ac2', `${label}.png`));
    results.push({ label, kittenId: stage!.kittenId, prepareMs: stage!.prepareMs, mountMs: stage!.mountMs, contentWaitMs, ...stats });
    expect(stats.nonBackgroundRatio, `${label} 非透明像素比例`).toBeGreaterThan(MIN_NON_TRANSPARENT_RATIO);
    expect(stats.nonBackgroundRatio).toBeLessThan(0.9);
  };

  // 取寫死 index 4 與 1 兩隻小貓（黑貓 kitten-4、玳瑁 kitten-1）；#209 起不再宣稱其有暫代警告，警告與否以夾具為準
  for (const idx of [4, 1]) {
    if (await page.getByTestId('screen-view-kitten').isVisible()) await page.getByTestId('btn-back').click();
    await expect(page.getByTestId('screen-litter')).toBeVisible();
    await page.getByTestId(`kitten-card-${idx}`).click();
    await expect(page.getByTestId('screen-view-kitten')).toBeVisible();
    await measure(`view-${entry.litter.kittens[idx]!.kittenId.replace('#', '_')}`);
  }

  // Home（只播 idle）
  await page.getByTestId('btn-adopt').click();
  await page.getByTestId('name-input').fill('玳瑁寶');
  await page.getByTestId('btn-confirm-name').click();
  await expect(page.getByTestId('screen-home')).toBeVisible();
  await measure('home');
  await page.screenshot({ path: evidencePath('ac2', 'home-fullpage.png'), fullPage: true });

  const renderer = await page.evaluate(() => {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    return ext && gl ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown';
  });
  writeEvidence('ac2/ac2-pixels.json', { minNonTransparentRatio: MIN_NON_TRANSPARENT_RATIO, tolerance: TOLERANCE, renderer, results, console: watch.records });
  watch.assertClean();
});
