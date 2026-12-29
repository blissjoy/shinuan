/**
 * #212 PR-3 段 A：正式建置（vite build + vite preview，專案名稱 production）不得渲染測試工具與橫幅；
 * 預寫入 testMode:true 的紀錄不顯示橫幅（AC-9）；損壞紀錄視為新玩家，reason 只能由 debug API 讀取，無 console warning／error。
 */
import { createSessionRecord, serializeSessionRecord } from '@shinuan/adoption-flow';
import { expect, test } from '@playwright/test';
import { ConsoleWatch, SESSION_STORAGE_KEY, vs } from './helpers';

const RECORD_TEST_MODE = serializeSessionRecord(
  createSessionRecord({ wallMs: Date.now(), timezoneOffsetMinutes: 0 - new Date().getTimezoneOffset(), monotonic: null }, true),
);

test.describe('正式建置', () => {
  test('不渲染測試工具與測試模式橫幅', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await page.goto('/');
    await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
    await expect(page.getByTestId('test-tools')).toHaveCount(0);
    await expect(page.getByTestId('test-mode-banner')).toHaveCount(0);
    // D-UP-10：領養途中沒有重置，只在貓家的齒輪選單。
    await expect(page.getByTestId('btn-reset')).toHaveCount(0);
    // #408：診斷面板與資料來源標籤也不渲染
    await expect(page.getByTestId('diag-panel')).toHaveCount(0);
    await expect(page.getByTestId('data-source-badge')).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(/診斷面板|資料來源|CORE-SIM/);
    expect((await vs(page, (api) => api.getBootInfo()!.testToolsAllowed))).toBe(false);
    watch.assertClean();
  });

  test('預寫入 testMode:true 的紀錄：不顯示橫幅、仍受每日上限（剩餘文字不是不限）', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(`localStorage.setItem(${JSON.stringify(SESSION_STORAGE_KEY)}, ${JSON.stringify(RECORD_TEST_MODE)})`);
    await page.evaluate(() => document.fonts.ready);
    await page.reload();
    await page.evaluate(() => document.fonts.ready);
    // #267：預載中的圖片請求會在頁面載入收尾時被中止（net::ERR_ABORTED），屬載入競態；先等網路閒置再斷言，斷言本身不放寬。
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
    await expect(page.getByTestId('test-mode-banner')).toHaveCount(0);
    await expect(page.getByTestId('test-tools')).toHaveCount(0);
    await expect(page.getByTestId('free-badge').first()).not.toContainText('不限');
  });

  test('損壞紀錄視為新玩家；reason 由 debug API 讀取；無 console warning／error', async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await page.goto('/');
    // #267：首次載入之預載圖片請求若被 reload 中斷會產生 net::ERR_ABORTED（載入競態）；reload 前先等網路閒置，斷言本身不放寬。
    await page.waitForLoadState('networkidle');
    await page.evaluate(`localStorage.setItem(${JSON.stringify(SESSION_STORAGE_KEY)}, '{bad json')`);
    await page.evaluate(() => document.fonts.ready);
    await page.reload();
    await page.evaluate(() => document.fonts.ready);
    await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
    await expect(page.getByTestId('record-corrupt')).toHaveCount(0);
    await expect(page.getByTestId('free-badge').first()).toContainText('今日 3/3 胎');
    const boot = await vs(page, (api) => api.getBootInfo());
    expect(boot!.sessionLoad).toBe('corrupt');
    expect(boot!.corruptReason).toBe('MALFORMED_JSON');
    watch.assertClean();
  });
});
