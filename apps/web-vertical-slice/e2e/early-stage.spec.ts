/**
 * TC-HOME-06：進命名畫面就在 Worker 製作貓家用圖。返回與改選會取消、製作中輸入不卡、貓家沿用同一次結果。
 */
import { expect, test, type Page } from '@playwright/test';
import { ConsoleWatch, birthAndWaitCards, litterPickCat, openParents, passAdoptedCard, pickPairAndConfirm, selectSeed, vs, writeEvidence } from './helpers';

interface Probe {
  /** 舞台製圖 Worker：依建立順序記錄是否已結束。 */
  workers: Array<{ terminated: boolean }>;
  longTasks: Array<{ start: number; duration: number }>;
}

/** 主執行緒合成舞台圖時單段超過 1 秒；門檻取寬，只分辨有沒有卡住輸入。 */
const MAX_LONG_TASK_MS = 500;

const workerStates = (page: Page): Promise<boolean[]> =>
  page.evaluate(() => (window as unknown as { __probe: Probe }).__probe.workers.map((w) => w.terminated));
const stageLog = (page: Page): Promise<string[]> => vs(page, (api) => api.getComposeLog().filter((e) => e.purpose === 'stage').map((e) => e.kittenId));

test('提前製作貓家用圖：返回與改選會取消、輸入不卡、貓家不重做', async ({ page }) => {
  await page.addInitScript(() => {
    const probe: Probe = { workers: [], longTasks: [] };
    (window as unknown as { __probe: Probe }).__probe = probe;
    const Native = window.Worker;
    window.Worker = class extends Native {
      private readonly record: { terminated: boolean } | null = null;
      constructor(url: string | URL, options?: WorkerOptions) {
        super(url, options);
        if (!String(url).includes('stage-worker')) return;
        this.record = { terminated: false };
        probe.workers.push(this.record);
      }
      override terminate(): void {
        if (this.record) this.record.terminated = true;
        super.terminate();
      }
    };
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) probe.longTasks.push({ start: e.startTime, duration: e.duration });
    }).observe({ type: 'longtask', buffered: true });
  });
  const watch = new ConsoleWatch(page);
  await openParents(page);
  await pickPairAndConfirm(page);
  await selectSeed(page, 'vs-core-001');
  await birthAndWaitCards(page);
  expect(await workerStates(page)).toEqual([]);

  // 返回：製作中就取消
  await litterPickCat(page, 0);
  await expect.poll(() => workerStates(page)).toEqual([false]);
  await page.getByTestId('btn-naming-back').click();
  await expect.poll(() => workerStates(page)).toEqual([true]);
  expect(await stageLog(page)).toEqual([]);

  // 改選別隻：製作中照常輸入
  await litterPickCat(page, 1);
  await expect.poll(() => workerStates(page)).toEqual([true, false]);
  const since = await page.evaluate(() => performance.now());
  await page.getByTestId('name-input').pressSequentially('milktea', { delay: 50 });
  await expect(page.getByTestId('name-input')).toHaveValue('milktea');
  const typedWhileComposing = (await stageLog(page)).length === 0;
  await expect.poll(async () => (await stageLog(page)).length).toBe(1);
  const longest = await page.evaluate(
    (t0) => Math.max(0, ...(window as unknown as { __probe: Probe }).__probe.longTasks.filter((e) => e.start >= t0).map((e) => e.duration)),
    since,
  );
  writeEvidence('early-stage/naming.json', { typedWhileComposing, longestTaskMs: longest });
  console.log(`命名畫面最長工作 ${longest} ms；製作中完成輸入：${typedWhileComposing}`);
  expect(typedWhileComposing).toBe(true);
  expect(longest).toBeLessThan(MAX_LONG_TASK_MS);
  // 偵測器本身有在記錄（前面卡片在主執行緒合成一定有長工作），上面的 0 不是沒量到
  expect(await page.evaluate(() => (window as unknown as { __probe: Probe }).__probe.longTasks.length)).toBeGreaterThan(0);

  // 做好後返回再改選：丟棄成品，重新製作
  await page.getByTestId('btn-naming-back').click();
  await litterPickCat(page, 0);
  await expect.poll(() => workerStates(page)).toEqual([true, true, false]);

  // 製作中就確認：貓家沿用同一次，不取消也不重做
  await page.getByTestId('name-input').fill('奶茶');
  await page.getByTestId('btn-confirm-name').click();
  await passAdoptedCard(page);
  await expect(page.getByTestId('screen-home')).toBeVisible();
  await expect.poll(() => vs(page, (api) => api.getStage()?.phase)).toBe('ready');
  const adoptedId = await vs(page, (api) => api.getStage()!.kittenId);
  const log = await stageLog(page);
  expect(log).toHaveLength(2);
  expect(log[1]).toBe(adoptedId);
  expect(await workerStates(page)).toEqual([true, true, true]);
  watch.assertClean();
});
