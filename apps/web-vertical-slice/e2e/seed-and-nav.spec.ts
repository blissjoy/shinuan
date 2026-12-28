/**
 * E5：診斷面板 seed 下拉（經 CONFIRM_PAIRING 之 litterSeed，預設不變、不用隨機數）；
 * Shop／Settings 佔位頁導覽；返回鍵走 adoption-flow `BACK`。
 */
import { expect, test } from '@playwright/test';
import { ConsoleWatch, LIVE_SEED_PATTERN, birthAndWaitCards, fixtureEntry, litterBackToHub, litterPickCat, openParents, pickPairAndConfirm, vs, waitStageSettled, passAdoptedCard } from './helpers';

test('E5：指定 seed vs-core-020 與 vs-core-008 之一胎與夾具一致；預設為 live seed', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  await page.getByTestId('diag-toggle').click();
  const select = page.getByTestId('diag-seed-select');
  await expect(select.locator('option')).toHaveCount(21);
  await expect(select).toHaveValue('');
  await pickPairAndConfirm(page);

  for (const seed of ['vs-core-020', 'vs-core-008']) {
    await select.selectOption(seed);
    // 離開育兒房（litterBackToHub）已放棄上一胎，第二輪換 seed 不再需要放棄確認
    await birthAndWaitCards(page);
    const entry = fixtureEntry(seed);
    expect((await vs(page, (api) => api.getFlowState())).litter!.litterSeed).toBe(seed);
    await expect(page.getByTestId('screen-litter-room')).toHaveAttribute('data-kitten-count', String(entry.litter.litterSize));
    await expect(page.locator('[data-testid^="litter-cat-"]')).toHaveCount(entry.litter.litterSize);
    for (let i = 0; i < entry.litter.litterSize; i++) {
      await expect(page.getByTestId(`litter-cat-${i}`)).toHaveAttribute('data-kitten-id', entry.litter.kittens[i]!.kittenId);
    }
    const log = await vs(page, (api) => api.getComposeLog().filter((e) => e.purpose === 'card'));
    for (const e of log) expect(e.comparison.equal, e.kittenId).toBe(true);
    // 一胎頁 seed 下拉鎖定（不可於出生後改 seed）
    await expect(select).toBeDisabled();
    await litterBackToHub(page);
    await expect(select).toBeEnabled();
  }

  watch.assertClean();
});

test('E5：預設（不指定 seed）使用 live seed，格式 live-<時間>-<序號> 且 ≤ 64 字元', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  await pickPairAndConfirm(page);
  await birthAndWaitCards(page);
  const seed = (await vs(page, (api) => api.getFlowState())).litter!.litterSeed;
  expect(seed).toMatch(LIVE_SEED_PATTERN);
  expect(seed.length).toBeLessThanOrEqual(64);
  watch.assertClean();
});

test('Shop／Settings 佔位頁與返回；Home 進出佔位頁後舞台重建且只存活 1 個', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  // 啟動直達中控台（已無入口頁與商店／設定入口）；中控台頂端無返回鍵
  await page.goto('/');
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
  await expect(page.getByTestId('btn-back')).toHaveCount(0);
  await pickPairAndConfirm(page);
  await birthAndWaitCards(page);
  await litterPickCat(page, 0);
  await page.getByTestId('btn-adopt').click();
  await expect(page.getByTestId('naming-modal')).toBeVisible();
  await page.getByTestId('btn-naming-back').click();
  await expect(page.getByTestId('naming-modal')).toHaveCount(0);
  await expect(page.getByTestId('screen-litter-room')).toBeVisible();
  await page.getByTestId('btn-adopt').click();
  await page.getByTestId('name-input').fill('奶茶');
  await page.getByTestId('btn-confirm-name').click();
  await passAdoptedCard(page);
  await expect(page.getByTestId('screen-home')).toBeVisible();
  expect(await waitStageSettled(page)).toBe('ready');
  await expect(page.getByTestId('btn-back')).toHaveCount(0);

  await page.getByTestId('nav-shop').click();
  await expect(page.getByTestId('screen-shop')).toContainText('商店（佔位頁）');
  expect((await vs(page, (api) => api.getStageStats())).live).toBe(0);
  await page.getByTestId('btn-back').click();
  await expect(page.getByTestId('screen-home')).toBeVisible();
  await page.getByTestId('nav-settings').click();
  await expect(page.getByTestId('screen-settings')).toContainText('設定（佔位頁）');
  await page.getByTestId('btn-back').click();
  await expect(page.getByTestId('screen-home')).toBeVisible();
  expect(await waitStageSettled(page)).toBe('ready');
  const stats = await vs(page, (api) => api.getStageStats());
  expect(stats.live).toBe(1);
  expect(stats.created - stats.disposed).toBe(1);
  watch.assertClean();
});
