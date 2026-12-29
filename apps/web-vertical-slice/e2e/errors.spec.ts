/**
 * 錯誤路徑（診斷用故障注入 `?vsFault=`）：畫面須明確顯示錯誤，且 Rive 實例不殘留（存活 0）。
 * 故障情境下之 console 訊息（如 404 資源載入失敗）屬預期，逐一記錄原文；
 * 除「預期之 404」與放行之 Rive 棄用警告外，其他 warning／error 一律判失敗。
 */
import { expect, test } from '@playwright/test';
import { ConsoleWatch, adoptToHome, birthAndWaitCards, litterPickCat, openParents, passAdoptedCard, pickPairAndConfirm, vs, waitStageSettled, writeEvidence } from './helpers';

const HTTP_404_CONSOLE = 'Failed to load resource: the server responded with a status of 404 (Not Found)';

interface Case {
  readonly fault: string;
  readonly stagePhase: string;
  readonly message: RegExp;
  readonly cardsFail: boolean;
  readonly expect404: boolean;
  /** 該故障預期之其他 console error 原文（精確比對）；riv-corrupt 時由 Rive Runtime 輸出。 */
  readonly expectedErrors: readonly string[];
}

const CASES: readonly Case[] = [
  { fault: 'riv-missing', stagePhase: 'riv-fetch', message: /\.riv 讀取失敗：HTTP 404/, cardsFail: false, expect404: true, expectedErrors: [] },
  { fault: 'riv-corrupt', stagePhase: 'rive-load', message: /Rive 載入失敗/, cardsFail: false, expect404: false, expectedErrors: ['Bad header', 'The file failed to load'] },
  { fault: 'part-missing', stagePhase: 'asset-fetch', message: /母片讀取失敗：head__flat_face__fur_base\.png/, cardsFail: true, expect404: true, expectedErrors: [] },
  { fault: 'compose', stagePhase: 'compose', message: /合成失敗：診斷用故障注入/, cardsFail: true, expect404: false, expectedErrors: [] },
];

for (const c of CASES) {
  test(`故障注入 vsFault=${c.fault}：顯示錯誤並釋放資源`, async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await openParents(page, `?vsFault=${c.fault}`);
    await pickPairAndConfirm(page);
    await birthAndWaitCards(page);
    // 全部小貓圖片狀態須一致（不只第一張）：error／ready 數量等於全部小貓卡片數
    const total = await page.locator('[data-testid^="litter-avatar-"][data-kitten-id]').count();
    expect(total).toBeGreaterThan(0);
    const state = c.cardsFail ? 'error' : 'ready';
    await expect(page.locator(`[data-testid^="litter-avatar-"][data-kitten-id] [data-image-state="${state}"]`)).toHaveCount(total);
    // 育兒房無舞台：領養後在 Home 才建立 Rive 舞台，故障於該處顯示
    await litterPickCat(page, 0);
    await page.getByTestId('name-input').fill('故障測試');
    await page.getByTestId('btn-confirm-name').click();
    await passAdoptedCard(page);
    await expect(page.getByTestId('screen-home')).toBeVisible();
    expect(await waitStageSettled(page)).toBe('error');
    const err = page.getByTestId('stage-error');
    await expect(err).toBeVisible();
    await expect(err).toHaveAttribute('data-error-phase', c.stagePhase);
    await expect(err).toContainText(c.message);
    await expect(err).toContainText('已釋放 Rive 實例與圖片資源');
    await expect(page.locator('canvas.stage-canvas')).toBeHidden();
    const stats = await vs(page, (api) => api.getStageStats());
    expect(stats.live).toBe(0);
    // Rive 階段失敗計入 failed；合成／資產階段失敗則根本未建立 Rive 實例
    if (c.stagePhase === 'riv-fetch' || c.stagePhase === 'rive-load') expect(stats.failed).toBeGreaterThanOrEqual(1);
    else expect(stats.created).toBe(0);
    // 診斷面板同步顯示錯誤
    await page.getByTestId('diag-toggle').click();
    await expect(page.locator('[data-diag="Rive 舞台"]')).toContainText(`error：${c.stagePhase}`);
    // 重置後回到起點、無殘留
    await page.getByTestId('btn-home-settings').click();
    await page.getByTestId('btn-reset').click();
    await page.getByTestId('reset-confirm-confirm').click();
    await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
    expect((await vs(page, (api) => api.getStageStats())).live).toBe(0);

    const unexpected = watch.records.filter(
      (r) => !(c.expect404 && r.type === 'error' && r.text === HTTP_404_CONSOLE) &&
        !(r.type === 'error' && c.expectedErrors.includes(r.text)),
    );
    writeEvidence(`errors/${c.fault}.json`, { stats, console: watch.records, http: watch.httpErrors });
    expect(unexpected, JSON.stringify(unexpected, null, 1)).toEqual([]);
    for (const t of c.expectedErrors) expect(watch.records.some((r) => r.type === 'error' && r.text === t), t).toBe(true);
    if (c.expect404) expect(watch.httpErrors.every((h) => h.startsWith('HTTP 404') && h.includes('__missing__'))).toBe(true);
    else expect(watch.httpErrors).toEqual([]);
  });
}

test('清除資料失敗：確認後仍顯示提示，留在首頁', async ({ page }) => {
  await adoptToHome(page);
  await page.evaluate(() => {
    Storage.prototype.removeItem = () => {
      throw new Error('診斷用：無法刪除');
    };
  });
  await page.getByTestId('btn-home-settings').click();
  await page.getByTestId('btn-reset').click();
  await page.getByTestId('reset-confirm-confirm').click();
  await expect(page.getByTestId('flow-error')).toContainText('存檔未能完全清除');
  await expect(page.getByTestId('reset-confirm')).toHaveCount(0);
  await expect(page.getByTestId('screen-home')).toBeVisible();
});
