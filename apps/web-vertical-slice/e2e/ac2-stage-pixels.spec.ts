/**
 * AC-2：真實 Rive（`shinuan_cat_core.riv`）＋瀏覽器內 1024×1024 合成之客觀驗證。
 * - 56 槽（含側面 20 槽、臉部線稿 9 槽、理毛 3 槽）全部 `loaded`、Input 契約通過（診斷）；
 * - 畫布「非透明像素比例」：以瀏覽器截圖擷取舞台畫布（透明畫布疊在 `color.bg.paper` 底色上），
 *   計算與底色差異大於容差之像素比例（≈ 非透明像素比例）。Runtime 2.52.0 載入後先播約 2 秒不透明之 RIVE 標誌動畫，
 *   故先等待標誌結束（黑色像素比例 < 50%）再量測。門檻 {@link MIN_NON_TRANSPARENT_RATIO} 為開發實測後之建議值，待 PO 確認。
 * 首頁貓的姿勢由 Game Core 依時刻與亂數決定，趴臥或睡覺時剪影約只有 0.11（#378），故固定頁面時間，並確認為清醒站立待機才量測。
 * 不做逐像素比對（PO D2 第 5 點）。
 */
import { expect, test, type Page } from '@playwright/test';
import pngjs from 'pngjs';
import { ConsoleWatch, birthAndWaitCards, evidencePath, fixtureEntry, litterPickCat, openParents, pickPairAndConfirm, readVm, selectSeed, vs, waitStageSettled, writeEvidence, passAdoptedCard } from './helpers';

/** 建議門檻（開發實測值約 0.38～0.39，留安全餘裕；待 PO 確認）。 */
const MIN_NON_TRANSPARENT_RATIO = 0.25;
const PAPER = [0xfd, 0xf6, 0xe6] as const;
const TOLERANCE = 24;
/** 固定白天時刻：行為亂數種子取自進場時刻，固定後每次都是同一個姿勢；不是站著就每次往後撥 10 秒。 */
const FIXED_NOW = new Date('2026-12-01T12:00:02+08:00');
const HIDE_ROOM = '.home-layer, .home-cue { visibility: hidden !important; }';

interface PixelStats {
  readonly width: number;
  readonly height: number;
  readonly nonBackgroundRatio: number;
  readonly blackRatio: number;
}

async function canvasStats(page: Page, file?: string): Promise<PixelStats> {
  // 只在截圖當下隱藏畫布後方的房間圖層，底色回到紙色，量到的才是貓的像素而不是房間背景（#350）。
  const buf = await page.locator('canvas.stage-canvas').screenshot({ style: HIDE_ROOM, ...(file ? { path: file } : {}) });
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

test('AC-2：56 槽 loaded、ViewModel 契約通過、舞台非透明像素比例高於門檻', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  const entry = fixtureEntry('vs-core-001');
  const results: Record<string, unknown>[] = [];

  await page.clock.setFixedTime(FIXED_NOW);
  await openParents(page);
  await pickPairAndConfirm(page);
  await selectSeed(page, 'vs-core-001');
  await birthAndWaitCards(page);

  const measure = async (label: string): Promise<void> => {
    expect(await waitStageSettled(page)).toBe('ready');
    const stage = await vs(page, (api) => api.getStage());
    expect(stage!.slotStatuses.filter((s) => s.status === 'loaded').length).toBe(56);
    expect(stage!.contractOk).toBe(true);
    const contentWaitMs = await waitContentFrame(page);
    let at = FIXED_NOW.getTime();
    await expect.poll(async () => {
      const vm = await readVm(page);
      if (vm['coreAnimIndex'] !== 0 || vm['localMotionIndex'] !== 0) await page.clock.setFixedTime((at += 10_000));
      return vm;
    }, { message: `${label} 清醒站立待機`, timeout: 120_000, intervals: [1_200] }).toMatchObject({ coreAnimIndex: 0, localMotionIndex: 0, isSleeping: false });
    await page.waitForTimeout(800);
    const stats = await canvasStats(page, evidencePath('ac2', `${label}.png`));
    results.push({ label, kittenId: stage!.kittenId, prepareMs: stage!.prepareMs, mountMs: stage!.mountMs, contentWaitMs, ...stats });
    expect(stats.nonBackgroundRatio, `${label} 非透明像素比例`).toBeGreaterThan(MIN_NON_TRANSPARENT_RATIO);
    expect(stats.nonBackgroundRatio).toBeLessThan(0.9);
  };

  // 暖暖育兒房（SCR-ADOPT-03）無 Rive 舞台（SPEC-ADOPT-01 §3.3）；舞台像素只在領養後的 Home 量測。
  // 取寫死 index 1（玳瑁）領養；警告與否以夾具為準。
  const idx = 1;
  await expect(page.getByTestId(`litter-cat-${idx}`)).toHaveAttribute('data-kitten-id', entry.litter.kittens[idx]!.kittenId);
  await litterPickCat(page, idx);

  // Home（只播 idle）
  await page.getByTestId('name-input').fill('玳瑁寶');
  await page.getByTestId('btn-confirm-name').click();
  await passAdoptedCard(page);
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
