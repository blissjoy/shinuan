/** SHINUAN-HOME-LIFE-01 F3b：體型等級只改變畫面；重新整理後與遊戲進行中都要顯示正確的胖瘦。 */
import { expect, test, type Page } from '@playwright/test';
import pngjs from 'pngjs';
import { ADOPTED_STORAGE_KEY, ConsoleWatch, adoptToHome, startAtHour, vs, waitStageSettled } from './helpers';

/** 改寫存檔的累積熱量與等級後重新整理。 */
async function reloadWith(page: Page, patch: { readonly fatKcal: number; readonly level: 0 | 1 | 2; readonly hunger: number }): Promise<void> {
  await page.evaluate(
    ([key, p]) => {
      const save = JSON.parse(localStorage.getItem(key)!);
      const pet = save.gameState.pet;
      pet.body = { fatKcal: p.fatKcal, level: p.level, playDate: null, playCount: 0 };
      pet.needs.hunger = p.hunger;
      pet.needs.hydration = 100;
      localStorage.setItem(key, JSON.stringify(save));
    },
    [ADOPTED_STORAGE_KEY, patch] as const,
  );
  await page.reload();
  await expect(page.getByTestId('screen-home')).toBeVisible();
  expect(await waitStageSettled(page)).toBe('ready');
}

/** 舞台截圖中的黑色比例；Rive 開場標誌是全黑底。 */
async function blackRatio(page: Page): Promise<number> {
  const { data } = pngjs.PNG.sync.read(await page.getByTestId('rive-stage').screenshot());
  let black = 0;
  for (let i = 0; i < data.length; i += 4) if (data[i]! + data[i + 1]! + data[i + 2]! < 24) black++;
  return black / (data.length / 4);
}

const waitLogoGone = (page: Page): Promise<void> => expect.poll(() => blackRatio(page), { timeout: 20_000 }).toBeLessThan(0.3);

/** 點貓直到牠以正面站姿被摸：各姿勢都會變胖，但輪廓不同，固定比同一個姿勢才看得出等級差異。 */
async function stand(page: Page): Promise<void> {
  const canvas = page.locator('canvas.stage-canvas');
  const box = (await canvas.boundingBox())!;
  for (let k = 0; k < 40; k++) {
    await page.mouse.click(box.x + box.width * (0.35 + 0.05 * (k % 7)), box.y + box.height * 0.7);
    await page.waitForTimeout(350);
    const vm = await canvas.evaluate((c) => (c as unknown as { readVm(): Record<string, number> }).readVm());
    if (vm['localMotionIndex'] === 0 && [0, 5].includes(vm['coreAnimIndex']!)) return;
  }
  throw new Error('貓沒有回到正面站姿');
}

/** 正面站姿時身體左緣到畫布中線的距離（畫布寬的比例）；右側有尾巴，不量。 */
async function bodyHalfWidth(page: Page, path: string): Promise<number> {
  await stand(page);
  const { data, width, height } = pngjs.PNG.sync.read(
    await page.locator('canvas.stage-canvas').screenshot({ path, style: '.home-layer, .home-cue { visibility: hidden !important; }' }),
  );
  const isCat = (x: number, y: number): boolean =>
    [0, 1, 2].some((c) => Math.abs(data[(y * width + x) * 4 + c]! - data[(y * width + 2) * 4 + c]!) > 40);
  let left = width / 2;
  for (let y = Math.round(height * 0.62); y < height * 0.8; y++) for (let x = 3; x < left; x++) if (isCat(x, y)) left = x;
  return 0.5 - left / width;
}

const bodyLevel = (page: Page): Promise<number | null | undefined> => vs(page, (api) => api.getStage()?.bodyLevel);

test('存檔等級 0 改成等級 2，重新整理後顯示胖貓；外觀資料不變', async ({ page }, info) => {
  const watch = new ConsoleWatch(page);
  await startAtHour(page, 12);
  await adoptToHome(page);
  const appearance = (): Promise<string> =>
    page.evaluate((key) => JSON.stringify(JSON.parse(localStorage.getItem(key)!).gameState.pet.genetics), ADOPTED_STORAGE_KEY);
  await reloadWith(page, { fatKcal: 0, level: 0, hunger: 100 });
  expect(await bodyLevel(page)).toBe(0);
  const before = await appearance();
  const stage = page.getByTestId('rive-stage');
  await waitLogoGone(page);
  const thin = await stage.screenshot({ path: info.outputPath('level-0.png') });
  await reloadWith(page, { fatKcal: 14_000, level: 2, hunger: 100 });
  expect(await bodyLevel(page)).toBe(2);
  await waitLogoGone(page);
  const fat = await stage.screenshot({ path: info.outputPath('level-2.png') });
  expect(fat.equals(thin)).toBe(false);
  expect(await appearance()).toBe(before);
  watch.assertClean();
});

test('遊戲進行中變胖：舞台不消失也不重新載入，做好後直接換成胖貓', async ({ page }, info) => {
  const watch = new ConsoleWatch(page);
  await startAtHour(page, 12);
  await adoptToHome(page);
  // 再吃一餐就到等級 1。
  await reloadWith(page, { fatKcal: 5_990, level: 0, hunger: 45 });
  await waitLogoGone(page);
  const thin = await bodyHalfWidth(page, info.outputPath('before.png'));
  const created = await vs(page, (api) => api.getStageStats().created);
  // 每一格都記錄舞台狀態與畫布是否顯示，直到換圖後再多看 60 格。
  await page.evaluate(() => {
    const w = window as unknown as { __watch: { frames: number; bad: string[]; after: number } };
    w.__watch = { frames: 0, bad: [], after: 0 };
    const tick = (): void => {
      const stage = document.querySelector<HTMLElement>('[data-testid="rive-stage"]');
      const canvas = stage?.querySelector('canvas') ?? null;
      const ok = stage?.dataset['phase'] === 'ready' && canvas !== null && getComputedStyle(canvas).opacity === '1' && stage.querySelector('img') === null;
      w.__watch.frames++;
      if (!ok) w.__watch.bad.push(String(stage?.dataset['phase']));
      const level = (window as unknown as { __vs: { getStage(): { bodyLevel: number | null } | null } }).__vs.getStage()?.bodyLevel;
      if (level === 1) w.__watch.after++;
      if (w.__watch.after < 60) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await page.getByTestId('btn-home-food').click();
  await page.getByTestId('btn-bowl-fill').click();
  // 全黑的開場標誌不得再出現。
  const blacks: number[] = [];
  await expect
    .poll(async () => {
      blacks.push(await blackRatio(page));
      return page.evaluate(() => (window as unknown as { __watch: { after: number } }).__watch.after);
    }, { timeout: 60_000, intervals: [250] })
    .toBeGreaterThanOrEqual(60);
  blacks.push(await blackRatio(page));
  const seen = await page.evaluate(() => (window as unknown as { __watch: { frames: number; bad: string[] } }).__watch);
  expect(seen.bad).toEqual([]);
  expect(seen.frames).toBeGreaterThan(60);
  expect(Math.max(...blacks)).toBeLessThan(0.3);
  expect(await bodyLevel(page)).toBe(1);
  expect(await vs(page, (api) => api.getStageStats().created)).toBe(created);
  const fat = await bodyHalfWidth(page, info.outputPath('after.png'));
  info.annotations.push({ type: 'body-half-width', description: `${thin.toFixed(3)} -> ${fat.toFixed(3)}` });
  expect(fat).toBeGreaterThan(thin * 1.04);
  watch.assertClean();
});
