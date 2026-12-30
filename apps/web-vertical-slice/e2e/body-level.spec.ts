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
