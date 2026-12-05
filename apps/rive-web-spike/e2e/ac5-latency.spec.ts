/** AC-5：Input 寫入到畫面變化的延遲（3 輪，每輪 10 次；需 preserve 讀回畫素，數據僅供相對參考）。 */
import { test } from '@playwright/test';
import { openSpike, writeJson, type SpikeApi } from './helpers';

test('AC-5 Input 延遲 ×3 輪', async ({ browser }) => {
  const reps: unknown[] = [];
  for (let rep = 1; rep <= 3; rep++) {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await openSpike(page, { variant: 'cream_tabby', mode: 'A', res: 1024, preserve: 1 });
    reps.push({ rep, ...(await page.evaluate(() => (window as unknown as { __spike: SpikeApi }).__spike.measureInputLatency(10))) });
    await ctx.close();
  }
  writeJson('ac5/ac5-latency.json', reps);
});
