/**
 * E5：診斷面板 seed 下拉（經 CONFIRM_PAIRING 之 litterSeed，預設不變、不用隨機數）；
 * Shop／Settings 佔位頁導覽；返回鍵走 adoption-flow `BACK`。
 */
import { expect, test } from '@playwright/test';
import { ConsoleWatch, birthAndWaitCards, fixtureEntry, openParents, pickPairAndConfirm, vs, waitStageSettled } from './helpers';

test('E5：指定 seed vs-core-020 與 vs-core-008 之一胎與夾具一致；預設為 vs-core-001', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  await page.getByTestId('diag-toggle').click();
  const select = page.getByTestId('diag-seed-select');
  await expect(select.locator('option')).toHaveCount(21);
  await expect(select).toHaveValue('');
  await pickPairAndConfirm(page);

  for (const seed of ['vs-core-020', 'vs-core-008']) {
    await select.selectOption(seed);
    await birthAndWaitCards(page);
    const entry = fixtureEntry(seed);
    expect((await vs(page, (api) => api.getFlowState())).litter!.litterSeed).toBe(seed);
    await expect(page.locator('[data-testid^="kitten-card-"]')).toHaveCount(entry.litter.litterSize);
    for (let i = 0; i < entry.litter.litterSize; i++) {
      await expect(page.getByTestId(`kitten-card-${i}`)).toHaveAttribute('data-kitten-id', entry.litter.kittens[i]!.kittenId);
      await expect(page.getByTestId(`kitten-card-${i}`).getByTestId('placeholder-label')).toHaveCount(entry.kittenWarnings[i]!.warnings.length > 0 ? 1 : 0);
    }
    const log = await vs(page, (api) => api.getComposeLog().filter((e) => e.purpose === 'card'));
    for (const e of log) expect(e.comparison.equal, e.kittenId).toBe(true);
    // 一胎頁 seed 下拉鎖定（不可於出生後改 seed）
    await expect(select).toBeDisabled();
    await page.getByTestId('btn-back-to-pairing').click();
    await expect(page.getByTestId('screen-confirm-pairing')).toBeVisible();
    await expect(select).toBeEnabled();
  }

  await select.selectOption('');
  await birthAndWaitCards(page);
  expect((await vs(page, (api) => api.getFlowState())).litter!.litterSeed).toBe('vs-core-001');
  watch.assertClean();
});

test('Shop／Settings 佔位頁與返回；Home 進出佔位頁後舞台重建且只存活 1 個', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await page.goto('/');
  await page.getByTestId('nav-shop').click();
  await expect(page.getByTestId('screen-shop')).toContainText('商店（佔位頁）');
  await page.getByTestId('btn-back').click();
  await expect(page.getByTestId('screen-entry')).toBeVisible();
  await page.getByTestId('nav-settings').click();
  await expect(page.getByTestId('screen-settings')).toContainText('設定（佔位頁）');
  await page.getByTestId('btn-back').click();

  // 返回鍵：選父母 → 入口；配對 → 選父母
  await page.getByTestId('btn-start').click();
  await page.getByTestId('btn-back').click();
  await expect(page.getByTestId('screen-entry')).toBeVisible();
  await openParents(page);
  await pickPairAndConfirm(page);
  await page.getByTestId('btn-back').click();
  await expect(page.getByTestId('screen-select-parents')).toBeVisible();
  await pickPairAndConfirm(page);
  await birthAndWaitCards(page);
  await page.getByTestId('kitten-card-0').click();
  expect(await waitStageSettled(page)).toBe('ready');
  await page.getByTestId('btn-adopt').click();
  await page.getByTestId('btn-back').click();
  await expect(page.getByTestId('screen-view-kitten')).toBeVisible();
  expect(await waitStageSettled(page)).toBe('ready');
  await page.getByTestId('btn-adopt').click();
  await page.getByTestId('name-input').fill('奶茶');
  await page.getByTestId('btn-confirm-name').click();
  await expect(page.getByTestId('screen-home')).toBeVisible();
  expect(await waitStageSettled(page)).toBe('ready');
  await expect(page.getByTestId('btn-back')).toHaveCount(0);

  await page.getByTestId('nav-shop').click();
  await expect(page.getByTestId('screen-shop')).toBeVisible();
  expect((await vs(page, (api) => api.getStageStats())).live).toBe(0);
  await page.getByTestId('btn-back').click();
  await expect(page.getByTestId('screen-home')).toBeVisible();
  expect(await waitStageSettled(page)).toBe('ready');
  const stats = await vs(page, (api) => api.getStageStats());
  expect(stats.live).toBe(1);
  expect(stats.created - stats.disposed).toBe(1);
  watch.assertClean();
});
