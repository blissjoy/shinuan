/**
 * #212 PR-3 段 A：R1 育種紀錄接線（開發版 vite dev：測試工具可用）。
 * 涵蓋：剩餘胎數、重新載入後續玩／不扣次數、放棄確認、重抽、每日上限、測試模式、清除紀錄、損壞紀錄、兄弟姊妹提示、連點只扣一次。
 */
import { expect, test, type Page } from '@playwright/test';
import { ConsoleWatch, FATHER, SESSION_STORAGE_KEY, birthAndWaitCards, catRoomPickOther, fixtureEntry, litterBackToHub, litterPickCat, litterRedrawSameParents, openParents, pickPairAndConfirm, selectSeed, vs } from './helpers';

// 剩餘胎數改顯示於「拾起你我緣分」的 free-badge（「今日 X/3 胎」）；舊 r1-remaining 已移除
const REMAINING = '[data-testid="free-badge"]';

async function currentSeed(page: Page): Promise<string> {
  return (await vs(page, (api) => api.getFlowState())).litter!.litterSeed;
}

const ABANDON_TEXT = '此胎貓咪將由其他玩家領養，確定要尋找下一段緣分嗎？';

async function redraw(page: Page): Promise<void> {
  await litterRedrawSameParents(page);
}

test('新玩家：剩餘 3／3；誕生後 2／3；重新載入可繼續上次那一胎且不扣次數', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await page.goto('/');
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
  await expect(page.locator(REMAINING).first()).toContainText('今日 3/3 胎');
  await expect(page.getByTestId('test-mode-banner')).toHaveCount(0);
  await expect(page.getByTestId('btn-birth')).not.toContainText('繼續上次那一胎');

  await pickPairAndConfirm(page);
  await birthAndWaitCards(page);
  const seed = await currentSeed(page);
  expect(await vs(page, (api) => api.getPendingLitter()!.litterSeed)).toBe(seed);

  // 重新載入後回到「拾起你我緣分」，按鈕改為「繼續上次那一胎」，不扣次數
  await page.reload();
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
  await expect(page.locator(REMAINING).first()).toContainText('今日 2/3 胎');
  await expect(page.getByTestId('btn-birth')).toContainText('繼續上次那一胎');
  await page.getByTestId('btn-birth').click();
  await expect(page.getByTestId('screen-litter-room')).toBeVisible();
  expect(await currentSeed(page)).toBe(seed);
  // 離開確認框的「回暖暖育兒房」＝留在當胎
  await page.getByTestId('litter-back').click();
  await page.getByTestId('btn-leave-stay').click();
  await expect(page.getByTestId('screen-litter-room')).toBeVisible();
  expect(await currentSeed(page)).toBe(seed);
  watch.assertClean();
});

test('重抽：留在育兒房不變；放棄後換新 seed 並扣一胎；次數用完時按鈕改為「明天繼續下一段緣分」', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  await pickPairAndConfirm(page);
  await birthAndWaitCards(page);
  const first = await currentSeed(page);

  // 離開確認框：「回暖暖育兒房」不變
  await page.getByTestId('litter-back').click();
  await expect(page.getByTestId('leave-abandon-dialog')).toBeVisible();
  await expect(page.getByTestId('btn-leave-next')).toContainText('尋找下一段緣分');
  await page.getByTestId('btn-leave-stay').click();
  await expect(page.getByTestId('leave-abandon-dialog')).toHaveCount(0);
  expect(await currentSeed(page)).toBe(first);

  await redraw(page);
  await expect(page.locator('[data-image-state="loading"]')).toHaveCount(0, { timeout: 120_000 });
  const second = await currentSeed(page);
  expect(second).not.toBe(first);
  await redraw(page);
  await expect(page.locator('[data-image-state="loading"]')).toHaveCount(0, { timeout: 120_000 });
  const third = await currentSeed(page);
  expect(third).not.toBe(second);

  // 已達每日上限：離開確認框次要按鈕改為「明天繼續下一段緣分」，放棄後回中控台不能再迎接
  await page.getByTestId('litter-back').click();
  await expect(page.getByTestId('btn-leave-next')).toContainText('明天繼續下一段緣分');
  await page.getByTestId('btn-leave-next').click();
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
  await expect(page.locator(REMAINING).first()).toContainText('今日 0/3 胎');
  await page.getByTestId('btn-birth').click();
  await expect(page.getByTestId('screen-litter-room')).toHaveCount(0);
  watch.assertClean();
});

test('不同父母時放棄現有待領養胎需確認；取消後停在配對預覽', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  await pickPairAndConfirm(page);
  await birthAndWaitCards(page);
  // 離開育兒房一律放棄該胎；改以重新載入取得「回到中控台且仍有待領養胎」的狀態
  await page.reload();
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
  // 換貓：另選一隻爸爸（不同於 FATHER），母親不變
  await page.getByTestId('hub-father-card').click();
  await catRoomPickOther(page, FATHER);
  await expect(page.getByTestId('hub-father-card')).not.toHaveAttribute('data-parent-id', FATHER);
  await page.getByTestId('btn-birth').click();
  await expect(page.getByTestId('abandon-confirm-message')).toHaveText(ABANDON_TEXT);
  await page.getByTestId('abandon-confirm-cancel').click();
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
  expect(await vs(page, (api) => api.getPendingLitter() !== null)).toBe(true);
  watch.assertClean();
});

test('連點誕生只扣一胎（存檔進行中不再派發）', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  await pickPairAndConfirm(page);
  // 同一事件迴圈連續兩次 click（存檔完成前），不受畫面切換後版面差異影響
  await page.getByTestId('btn-birth').evaluate((el) => {
    (el as HTMLButtonElement).click();
    (el as HTMLButtonElement).click();
  });
  await expect(page.getByTestId('screen-litter-room')).toBeVisible();
  await expect(page.locator('[data-image-state="loading"]')).toHaveCount(0, { timeout: 120_000 });
  await expect(page.getByTestId('vfx-birth-transition')).toHaveCount(0, { timeout: 10_000 });
  await litterBackToHub(page);
  await expect(page.locator(REMAINING).first()).toContainText('今日 2/3 胎');
  watch.assertClean();
});

test('命名步驟：一胎多隻時顯示兄弟姊妹提示', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  const entry = fixtureEntry('vs-core-001');
  await openParents(page);
  await pickPairAndConfirm(page);
  await selectSeed(page, 'vs-core-001');
  await birthAndWaitCards(page);
  await litterPickCat(page, 0);
  await page.getByTestId('btn-adopt').click();
  await expect(page.getByTestId('naming-modal')).toBeVisible();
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
  await expect(page.locator(REMAINING).first()).toContainText('今日不限胎（測試）');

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
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
  await expect(page.locator(REMAINING).first()).toContainText('今日 3/3 胎');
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
  await expect(page.locator(REMAINING).first()).toContainText('今日 3/3 胎');
});
