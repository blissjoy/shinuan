/**
 * #212 PR-3 段 A：R1 育種紀錄接線（開發版 vite dev：測試工具可用）。
 * 涵蓋：剩餘胎數、重新載入後續玩／不扣次數、放棄確認、重抽、每日上限、測試模式、清除紀錄、損壞紀錄、兄弟姊妹提示、連點只扣一次。
 */
import { expect, test, type Page } from '@playwright/test';
import { ConsoleWatch, FATHER, MOTHER, SESSION_STORAGE_KEY, birthAndWaitCards, fixtureEntry, openParents, pickPairAndConfirm, selectSeed, vs, waitStageSettled } from './helpers';

const REMAINING = '[data-testid="r1-remaining"]';

async function currentSeed(page: Page): Promise<string> {
  return (await vs(page, (api) => api.getFlowState())).litter!.litterSeed;
}

async function redraw(page: Page): Promise<void> {
  await page.getByTestId('btn-redraw').click();
  await expect(page.getByTestId('abandon-confirm')).toBeVisible();
  await page.getByTestId('abandon-confirm-confirm').click();
}

test('新玩家：剩餘 3／3；誕生後 2／3；重新載入可繼續上次那一胎且不扣次數', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await page.goto('/');
  await expect(page.getByTestId('screen-entry')).toBeVisible();
  await expect(page.locator(REMAINING).first()).toHaveText('今日剩餘 3／3 胎');
  await expect(page.getByTestId('test-mode-banner')).toHaveCount(0);
  await expect(page.getByTestId('btn-resume-litter')).toHaveCount(0);

  await page.getByTestId('btn-start').click();
  await pickPairAndConfirm(page);
  await birthAndWaitCards(page);
  const seed = await currentSeed(page);
  expect(await vs(page, (api) => api.getPendingLitter()!.litterSeed)).toBe(seed);

  await page.reload();
  await expect(page.getByTestId('screen-entry')).toBeVisible();
  await expect(page.locator(REMAINING).first()).toHaveText('今日剩餘 2／3 胎');
  await page.getByTestId('btn-resume-litter').click();
  await expect(page.getByTestId('screen-litter')).toBeVisible();
  expect(await currentSeed(page)).toBe(seed);
  await page.getByTestId('btn-back-to-pairing').click();
  await page.getByTestId('btn-back').click();
  await expect(page.locator(REMAINING).first()).toHaveText('今日剩餘 2／3 胎');
  watch.assertClean();
});

test('重抽：取消不變；確認放棄後換新 seed 並扣一胎；超過每日上限顯示錯誤並留在當胎', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  await pickPairAndConfirm(page);
  await birthAndWaitCards(page);
  const first = await currentSeed(page);

  await page.getByTestId('btn-redraw').click();
  await expect(page.getByTestId('abandon-confirm-message')).toHaveText('此胎貓咪將由其他玩家領養，確定要放棄這一胎嗎？');
  await page.getByTestId('abandon-confirm-cancel').click();
  await expect(page.getByTestId('abandon-confirm')).toHaveCount(0);
  expect(await currentSeed(page)).toBe(first);

  await redraw(page);
  await expect(page.locator('[data-image-state="loading"]')).toHaveCount(0, { timeout: 120_000 });
  const second = await currentSeed(page);
  expect(second).not.toBe(first);
  await redraw(page);
  await expect(page.locator('[data-image-state="loading"]')).toHaveCount(0, { timeout: 120_000 });
  const third = await currentSeed(page);
  expect(third).not.toBe(second);

  // 第 4 次：已達每日上限
  await redraw(page);
  await expect(page.getByTestId('flow-error')).toContainText('DAILY_LITTER_LIMIT_REACHED');
  await expect(page.getByTestId('screen-litter')).toBeVisible();
  expect(await currentSeed(page)).toBe(third);
  watch.assertClean();
});

test('不同父母時放棄現有待領養胎需確認；取消後停在配對預覽', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  await pickPairAndConfirm(page);
  await birthAndWaitCards(page);
  await page.getByTestId('btn-back-to-pairing').click();
  await page.getByTestId('btn-back').click();
  await expect(page.getByTestId('screen-select-parents')).toBeVisible();
  // 另選一組父母（不同於 FATHER／MOTHER）
  const fathers = page.getByTestId('fathers').locator('[data-testid^="parent-card-"]:not([data-testid="parent-card-' + FATHER + '"])').first();
  await fathers.click();
  await page.getByTestId(`parent-card-${MOTHER}`).click();
  await page.getByTestId('btn-next').click();
  await expect(page.getByTestId('screen-confirm-pairing')).toBeVisible();
  await page.getByTestId('btn-birth').click();
  await expect(page.getByTestId('abandon-confirm-message')).toHaveText('此胎貓咪將由其他玩家領養，確定要放棄這一胎嗎？');
  await page.getByTestId('abandon-confirm-cancel').click();
  await expect(page.getByTestId('screen-confirm-pairing')).toBeVisible();
  expect(await vs(page, (api) => api.getPendingLitter() !== null)).toBe(true);
  watch.assertClean();
});

test('連點誕生只扣一胎（存檔進行中不再派發）', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  await pickPairAndConfirm(page);
  await page.getByTestId('btn-birth').dblclick();
  await expect(page.getByTestId('screen-litter')).toBeVisible();
  await expect(page.locator('[data-image-state="loading"]')).toHaveCount(0, { timeout: 120_000 });
  await page.getByTestId('btn-back-to-pairing').click();
  await page.getByTestId('btn-back').click();
  await expect(page.locator(REMAINING).first()).toHaveText('今日剩餘 2／3 胎');
  watch.assertClean();
});

test('命名步驟：一胎多隻時顯示兄弟姊妹提示', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  const entry = fixtureEntry('vs-core-001');
  await openParents(page);
  await pickPairAndConfirm(page);
  await selectSeed(page, 'vs-core-001');
  await birthAndWaitCards(page);
  await page.getByTestId('kitten-card-0').click();
  expect(await waitStageSettled(page)).toBe('ready');
  await page.getByTestId('btn-adopt').click();
  await expect(page.getByTestId('screen-naming')).toBeVisible();
  if (entry.litter.litterSize > 1) {
    await expect(page.getByTestId('sibling-notice')).toHaveText('若此次放棄多領養，其餘兄弟姊妹將被其他玩家領養');
  } else {
    await expect(page.getByTestId('sibling-notice')).toHaveCount(0);
  }
  watch.assertClean();
});

test('測試模式（開發版）：橫幅、不限胎數、可超過 3 胎；清除紀錄回到新玩家', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await page.goto('/');
  await page.getByTestId('diag-toggle').click();
  await expect(page.getByTestId('test-tools')).toBeVisible();
  await expect(page.getByTestId('test-mode-banner')).toHaveCount(0);
  await page.getByTestId('btn-test-mode-toggle').click();
  await expect(page.getByTestId('test-mode-banner')).toHaveText('測試模式：不限胎數');
  await expect(page.locator(REMAINING).first()).toHaveText('今日胎數：不限（測試模式）');

  await page.getByTestId('btn-start').click();
  await pickPairAndConfirm(page);
  await birthAndWaitCards(page);
  for (let i = 0; i < 4; i += 1) {
    await redraw(page);
    await expect(page.locator('[data-image-state="loading"]')).toHaveCount(0, { timeout: 120_000 });
  }
  await expect(page.getByTestId('flow-error')).toHaveCount(0);
  expect(await vs(page, (api) => api.getR1Record()!.testMode)).toBe(true);

  // 重新載入後橫幅仍在（紀錄已存檔）
  await page.reload();
  await expect(page.getByTestId('test-mode-banner')).toBeVisible();

  await page.getByTestId('diag-toggle').click();
  await page.getByTestId('btn-clear-record').click();
  await expect(page.getByTestId('clear-confirm')).toBeVisible();
  await page.getByTestId('clear-confirm-confirm').click();
  // 清除育種紀錄保留測試模式旗標（PR-2 flow 行為）；待領養胎已清除，關閉測試模式後恢復 3／3
  expect(await vs(page, (api) => api.getR1Record()!.activePendingLitter)).toBeNull();
  await expect(page.getByTestId('test-mode-banner')).toBeVisible();
  await page.getByTestId('btn-test-mode-toggle').click();
  await expect(page.getByTestId('test-mode-banner')).toHaveCount(0);
  await expect(page.locator(REMAINING).first()).toHaveText('今日剩餘 3／3 胎');
  watch.assertClean();
});

test('開發版：損壞紀錄顯示錯誤並可清除；不覆寫原文', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(`localStorage.setItem(${JSON.stringify(SESSION_STORAGE_KEY)}, '{bad json')`);
  await page.reload();
  await expect(page.getByTestId('record-corrupt')).toBeVisible();
  expect(await vs(page, (api) => api.getBootInfo()!.sessionLoad)).toBe('corrupt');
  expect(await vs(page, (api) => api.getBootInfo()!.corruptReason)).toBe('MALFORMED_JSON');
  expect(await page.evaluate(`localStorage.getItem(${JSON.stringify(SESSION_STORAGE_KEY)})`)).toBe('{bad json');
  await page.getByTestId('btn-clear-corrupt').click();
  await expect(page.getByTestId('record-corrupt')).toHaveCount(0);
  await expect(page.locator(REMAINING).first()).toHaveText('今日剩餘 3／3 胎');
});
