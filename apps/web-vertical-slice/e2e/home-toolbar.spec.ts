/** #395：圖示工具列、玩具選單、貓碗選單；橫式、小螢幕與放大字體都看得到、按得到。 */
import { expect, test, type Page } from '@playwright/test';
import { ADOPTED_STORAGE_KEY, ConsoleWatch, adoptToHome, callToPlay, evidencePath, petByKeyboard, readVm, setPlayful, startAtHour, totalPlays, waitStageSettled } from './helpers';

const MIN_TOUCH = 48;
const core = async (page: Page) => (await readVm(page))['coreAnimIndex'];

/** 碗裡放還很新鮮的背包食物後重新整理。 */
async function reloadWithCan(page: Page): Promise<void> {
  await page.evaluate((key) => {
    const save = JSON.parse(localStorage.getItem(key)!);
    const pet = save.gameState.pet;
    pet.needs.hunger = 100;
    pet.foodBowl = { itemId: 'shop_chicken_can', servings: 1, placedAt: pet.lastSimulatedAt };
    localStorage.setItem(key, JSON.stringify(save));
  }, ADOPTED_STORAGE_KEY);
  await page.reload();
  await expect(page.getByTestId('screen-home')).toBeVisible();
  expect(await waitStageSettled(page)).toBe('ready');
}

/** 整個元素都在畫面內、每顆按鈕夠大且中心沒有被別的東西蓋住。 */
async function expectUsable(page: Page, testId: string): Promise<void> {
  const box = page.getByTestId(testId);
  await expect(box).toBeInViewport({ ratio: 0.99 });
  for (const button of await box.locator('button').all()) {
    await button.scrollIntoViewIfNeeded();
    const size = (await button.boundingBox())!;
    expect(Math.min(size.width, size.height)).toBeGreaterThanOrEqual(testId === 'home-toolbar' || testId === 'home-settings-panel' || (await button.locator('img').count()) > 0 ? MIN_TOUCH : 44);
    expect(await button.evaluate((el) => {
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    })).toBe(true);
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
}

test('工具列只有水、食物、玩具三個圖示；選逗貓棒就用它玩並換圖示', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await startAtHour(page, 12);
  await adoptToHome(page);
  await setPlayful(page);
  const id = page.getByTestId.bind(page);
  const saved = () => page.evaluate((key) => localStorage.getItem(key)!, ADOPTED_STORAGE_KEY);
  const buttons = id('home-toolbar').locator('button');
  expect(await buttons.evaluateAll((els) => els.map((el) => [el.getAttribute('aria-label'), el.textContent]))).toEqual([['換水', ''], ['放食物', ''], ['玩具', '']]);
  for (const old of ['摸頭', '玩耍', '餵食', '喝水', '睡覺']) await expect(page.getByRole('button', { name: old, exact: true })).toHaveCount(0);
  await expectUsable(page, 'home-toolbar');
  await page.screenshot({ path: evidencePath('toolbar', 'web-1-normal.png') });

  await id('btn-home-toy').click();
  await expect(id('btn-toy-yarn')).toHaveAttribute('aria-pressed', 'true');
  await expect(id('btn-toy-wand')).toHaveAccessibleName('逗貓棒');
  await expectUsable(page, 'toy-menu');
  await page.screenshot({ path: evidencePath('toolbar', 'web-3-toy-menu.png') });
  // 點旁邊或按 Esc 關閉，焦點回到玩具；都不會開始玩。
  await id('menu-backdrop').click({ position: { x: 5, y: 5 } });
  await expect(id('toy-menu')).toHaveCount(0);
  await expect(id('btn-home-toy')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(id('toy-menu')).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(id('toy-menu')).toHaveCount(0);
  expect(await totalPlays(page)).toBe(0);

  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const playWand = async () => {
    await id('btn-home-toy').click();
    await id('btn-toy-wand').click();
    await expect(id('toy-menu')).toHaveCount(0);
  };
  await callToPlay(page, playWand);
  await expect(id('home-wand')).toBeVisible();
  const swing = () => id('home-wand').locator('img').evaluate((el) => getComputedStyle(el).transform);
  const first = await swing();
  await expect.poll(swing, { intervals: [50] }).not.toBe(first);
  await page.screenshot({ path: evidencePath('toolbar', 'web-4-wand.png') });
  await expect(id('btn-home-toy').locator('img')).toHaveAttribute('src', /prop_feather_wand/);
  await expect(id('home-wand')).toHaveCount(0, { timeout: 15_000 });
  expect(await saved()).not.toMatch(/wand|yarn/);

  // 減少動態：看得到逗貓棒但不搖；進出商店後仍記得選到的玩具；點房間的球改回毛線球。
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await playWand();
  await expect(id('home-wand')).toBeVisible();
  expect(await id('home-wand').locator('img').evaluate((el) => el.getAnimations().length)).toBe(0);
  await expect(id('home-wand')).toHaveCount(0, { timeout: 15_000 });
  await id('nav-shop').click();
  await id('btn-back').click();
  expect(await waitStageSettled(page)).toBe('ready');
  await expect(id('btn-home-toy').locator('img')).toHaveAttribute('src', /prop_feather_wand/);
  await callToPlay(page, () => id('btn-toy_ball_yarn').click());
  await expect(id('btn-home-toy').locator('img')).toHaveAttribute('src', /furn_toy_ball_yarn/);
  await expect(id('home-wand')).toHaveCount(0);
  watch.assertClean();
});

test('貓碗選單：補滿、倒掉換新，不寫字；背包食物先確認', async ({ page }) => {
  await startAtHour(page, 12);
  await adoptToHome(page);
  const id = page.getByTestId.bind(page);
  await expect(id('alert-cue-water_bowl')).toBeVisible();
  await id('btn-water_bowl').click();
  await expect(id('bowl-panel')).toHaveText('');
  await expect(id('alert-cue-water_bowl')).toHaveCount(0); // 選單開著時收起
  await expect(id('btn-bowl-empty')).toHaveCount(0);
  await id('btn-bowl-fill').click();
  await expect(id('home-prop-water_bowl')).toHaveAttribute('data-image', 'water_bowl__full');
  await expect(id('bowl-panel')).toHaveCount(0);
  await expect(id('alert-cue-water_bowl')).toHaveCount(0);

  await reloadWithCan(page);
  await id('btn-food_bowl').click();
  await expect(id('bowl-panel')).toHaveText('');
  await expect(id('bowl-panel')).toHaveAccessibleName('背包食物・還很新鮮');
  await expect(id('btn-bowl-fill')).toHaveAccessibleName('補滿');
  await expect(id('btn-bowl-empty')).toHaveAccessibleName('倒掉換新');
  await expectUsable(page, 'bowl-panel');
  await page.screenshot({ path: evidencePath('toolbar', 'web-2-bowl-menu.png') });
  const placed = () => page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).gameState.pet.foodBowl?.itemId as string | undefined, ADOPTED_STORAGE_KEY);
  // 工具列與選單的換新、倒掉都要先確認；「先不要」不會動到碗。
  for (const open of [
    async () => { await id('btn-bowl-fill').click(); },
    async () => { await id('btn-home-food').click(); await id('btn-bowl-fill').click(); },
    async () => { await id('btn-home-food').click(); await id('btn-bowl-empty').click(); },
    async () => { await id('btn-food_bowl').click(); await id('btn-bowl-empty').click(); },
  ]) {
    await open();
    await expect(id('btn-bowl-confirm')).toBeVisible();
    await expectUsable(page, 'bowl-panel');
    await id('btn-bowl-close').click();
    await expect(id('bowl-panel')).toHaveCount(0);
    expect(await placed()).toBe('shop_chicken_can');
  }
  await id('btn-food_bowl').click();
  await id('btn-bowl-empty').click();
  await page.screenshot({ path: evidencePath('toolbar', 'web-5-confirm.png') });
  await id('btn-bowl-confirm').click();
  await expect(id('home-prop-food_bowl')).toHaveAttribute('data-image', 'food_bowl__full');
  expect(await placed()).toBe('free_basic_kibble');
});

test('小螢幕、橫式與放大字體：工具列捲得到，選單不超出畫面', async ({ page }) => {
  await startAtHour(page, 12);
  await adoptToHome(page);
  await reloadWithCan(page);
  const id = page.getByTestId.bind(page);
  for (const [width, height, scale] of [[320, 568, 1], [320, 568, 1.6], [844, 390, 1], [667, 375, 1.6], [390, 844, 1.6]] as const) {
    await page.setViewportSize({ width, height });
    await page.addStyleTag({ content: `:root { --font-body-size: ${16 * scale}px !important; --font-label-size: ${14 * scale}px !important; }` });
    const shot = (name: string) => page.screenshot({ path: evidencePath('toolbar', `web-${width}x${height}-font${scale}-${name}.png`) });
    await id('home-toolbar').scrollIntoViewIfNeeded();
    await expectUsable(page, 'home-toolbar');
    await id('btn-home-toy').click();
    await expectUsable(page, 'toy-menu');
    await shot('toy');
    await page.keyboard.press('Escape');
    await id('btn-food_bowl').press('Enter'); // 用鍵盤開啟：貓擋在碗前面時，滑鼠會點到貓。
    await expectUsable(page, 'bowl-panel');
    await shot('bowl');
    await page.keyboard.press('Escape');
    // 從工具列打開同一個選單，指向工具列按鈕；換掉背包食物要先確認。
    await id('btn-home-food').click();
    await expect(id('btn-home-food')).toHaveAttribute('aria-expanded', 'true');
    await expect(id('btn-food_bowl')).toHaveAttribute('aria-expanded', 'false');
    await expectUsable(page, 'bowl-panel');
    await id('btn-bowl-fill').click();
    await expect(id('btn-bowl-confirm')).toBeVisible();
    await expectUsable(page, 'bowl-panel');
    await shot('confirm');
    await id('btn-bowl-close').click();
    // 齒輪與狀態列同一行、不重疊、不小於 48；展開面板有積分；重置在齒輪選單裡（D-UP-08、D-UP-10）。
    await id('home-status').scrollIntoViewIfNeeded();
    const bar = (await id('home-status').boundingBox())!;
    const gear = (await id('btn-home-settings').boundingBox())!;
    expect(Math.min(gear.width, gear.height, bar.height)).toBeGreaterThanOrEqual(MIN_TOUCH);
    expect(gear.x).toBeGreaterThanOrEqual(bar.x + bar.width);
    expect(gear.x + gear.width).toBeLessThanOrEqual(width);
    expect(gear.y).toBeGreaterThanOrEqual(bar.y - 1);
    expect(gear.y + gear.height).toBeLessThanOrEqual(bar.y + bar.height + 1);
    await id('home-status').click();
    await expect(id('home-coins')).toHaveText(/^積分\d+$/);
    await id('home-status').click();
    await id('btn-home-settings').click();
    await expectUsable(page, 'home-settings-panel');
    await shot('settings');
    await page.keyboard.press('Escape');
    await expect(id('home-settings-panel')).toHaveCount(0);
    await expect(id('btn-home-settings')).toBeFocused();
  }
});

test('鍵盤與螢幕報讀：可以摸貓', async ({ page }) => {
  await startAtHour(page, 12);
  await adoptToHome(page);
  await expect(page.getByRole('button', { name: '摸貓' })).toBeEnabled();
  await petByKeyboard(page);
  await expect.poll(() => core(page), { intervals: [50] }).toBe(5);
});
