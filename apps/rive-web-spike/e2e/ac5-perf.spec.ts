/**
 * AC-5：測試環境與效能基準數據（只建立基準數據，不判定「符合產品效能要求」）。
 *
 * 每輪（共 3 輪）量測：
 *  - 冷啟動／熱啟動載入時間（模式 A、模式 B 各一）；
 *  - 首幀（首次 onAdvance）與首次出現貓咪內容的時間；
 *  - 30 秒平均 FPS 與最低 FPS；
 *  - Input 寫入到畫面變化的延遲；
 *  - 持續運作（預設 5 分鐘，可用 SPIKE_SOAK_MS 縮短供除錯）的錯誤與記憶體變化。
 */
import { cpus, platform, release, totalmem } from 'node:os';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { test } from '@playwright/test';
import { EVIDENCE_DIR, evidencePath, openSpike, query, waitMs, writeJson, type SpikeApi } from './helpers';

const SOAK_MS = Number(process.env['SPIKE_SOAK_MS'] ?? 5 * 60 * 1000);
const FPS_MS = Number(process.env['SPIKE_FPS_MS'] ?? 30_000);

test.describe.configure({ mode: 'serial' });
test.use({ launchOptions: { args: ['--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-precise-memory-info'] } });

async function environment(page: import('@playwright/test').Page, browserVersion: string): Promise<unknown> {
  const gl = await page.evaluate(() => {
    const c = document.createElement('canvas');
    const g = c.getContext('webgl2');
    if (!g) return { webgl2: false };
    const ext = g.getExtension('WEBGL_debug_renderer_info');
    return {
      webgl2: true,
      vendor: ext ? g.getParameter(ext.UNMASKED_VENDOR_WEBGL) : g.getParameter(g.VENDOR),
      renderer: ext ? g.getParameter(ext.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER),
      version: g.getParameter(g.VERSION),
    };
  });
  const rt = await page.evaluate(() => (window as unknown as { __spike: SpikeApi }).__spike.runtimeVersion);
  return {
    os: `${platform()} ${release()}`,
    node: process.version,
    cpu: cpus()[0]?.model ?? 'unknown',
    cpuCount: cpus().length,
    memoryGB: Math.round(totalmem() / 1024 ** 3),
    browser: `Chromium ${browserVersion}（Playwright headless shell）`,
    headless: process.env['SPIKE_HEADED'] !== '1',
    runtimePackage: `@rive-app/webgl2@${rt}`,
    gpu: gl,
    userAgent: await page.evaluate(() => navigator.userAgent),
    devicePixelRatio: await page.evaluate(() => devicePixelRatio),
  };
}

for (const rep of [1, 2, 3]) {
  test(`AC-5 第 ${rep} 輪`, async ({ browser }) => {
    test.setTimeout(SOAK_MS + 12 * 60 * 1000);
    const result: Record<string, unknown> = { rep, startedAt: new Date().toISOString() };

    // --- 載入：冷／熱 × 模式 A／B（每次冷啟動使用全新 context，無 HTTP 快取） ---
    const loads: Record<string, unknown> = {};
    for (const mode of ['A', 'B'] as const) {
      const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      await openSpike(page, { variant: 'cream_tabby', mode, res: 1024 });
      await waitMs(page, 3500);
      const cold = await page.evaluate(() => {
        const s = (window as unknown as { __spike: SpikeApi }).__spike;
        return { metrics: s.getMetrics(), slotTimings: s.getSlotTimings() };
      });
      await page.goto(query({ variant: 'cream_tabby', mode, res: 1024 }));
      await page.evaluate(async () => await (window as unknown as { __spike: SpikeApi }).__spike.ready);
      await waitMs(page, 3500);
      const hot = await page.evaluate(() => {
        const s = (window as unknown as { __spike: SpikeApi }).__spike;
        return { metrics: s.getMetrics(), slotTimings: s.getSlotTimings() };
      });
      loads[`mode${mode}`] = { cold, hot };
      await ctx.close();
    }
    result['loads'] = loads;

    // --- 首次內容幀（preserve 模式；冷啟動 context） ---
    {
      const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      await openSpike(page, { variant: 'cream_tabby', mode: 'A', res: 1024, preserve: 1 });
      result['firstContent'] = await page.evaluate(() => (window as unknown as { __spike: SpikeApi }).__spike.getMetrics());
      await ctx.close();
    }

    // --- FPS、延遲、持續運作 ---
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: 2 });
    const page = await ctx.newPage();
    await openSpike(page, { variant: 'cream_tabby', mode: 'A', res: 1024 });
    result['environment'] = await environment(page, browser.version());
    await waitMs(page, 5000); // 跳過 RIVE 標誌動畫期間再量測
    result['fps'] = await page.evaluate((ms) => (window as unknown as { __spike: SpikeApi }).__spike.measureFps(ms), FPS_MS);
    result['soak'] = await page.evaluate(([d, s]) => (window as unknown as { __spike: SpikeApi }).__spike.soak(d!, s!, true), [SOAK_MS, 5000] as const);
    result['pageErrorsTotal'] = await page.evaluate(() => (window as unknown as { __spike: SpikeApi }).__spike.getPageErrors());
    await ctx.close();

    result['finishedAt'] = new Date().toISOString();
    writeJson(`ac5/ac5-rep${rep}.json`, result);
  });
}

test('AC-5 彙整', () => {
  const dir = evidencePath('ac5', '_x');
  void dir;
  const base = EVIDENCE_DIR + '/ac5';
  const reps = readdirSync(base)
    .filter((f) => /^ac5-rep\d\.json$/.test(f))
    .sort()
    .map((f) => JSON.parse(readFileSync(`${base}/${f}`, 'utf8')) as Record<string, any>);
  const header = ['rep', 'modeA_cold_readyFromNavMs', 'modeA_hot_readyFromNavMs', 'modeB_cold_readyFromNavMs', 'modeB_hot_readyFromNavMs', 'modeA_cold_riveLoadMs', 'modeA_cold_firstAdvanceMs', 'firstContentMs', 'fps_avg', 'fps_min', 'fps_min_1s_window', 'soak_errors', 'heap_start_MB', 'heap_end_MB'];
  const rows = reps.map((r) => {
    const mb = (b: number | null) => (b === null ? '' : (b / 1024 / 1024).toFixed(1));
    const s = r['soak']?.samples ?? [];
    return [
      r['rep'],
      r['loads']?.modeA?.cold?.metrics?.readyFromNavMs?.toFixed(0),
      r['loads']?.modeA?.hot?.metrics?.readyFromNavMs?.toFixed(0),
      r['loads']?.modeB?.cold?.metrics?.readyFromNavMs?.toFixed(0),
      r['loads']?.modeB?.hot?.metrics?.readyFromNavMs?.toFixed(0),
      r['loads']?.modeA?.cold?.metrics?.riveLoadMs?.toFixed(0),
      r['loads']?.modeA?.cold?.metrics?.firstAdvanceMs?.toFixed(0),
      r['firstContent']?.firstContentMs?.toFixed(0),
      r['fps']?.avgFps?.toFixed(1),
      r['fps']?.minFps?.toFixed(1),
      r['fps']?.minFps1sWindow?.toFixed(1),
      r['soak']?.errorsDuringSoak?.length,
      mb(s[0]?.jsHeapBytes ?? null),
      mb(s[s.length - 1]?.jsHeapBytes ?? null),
    ].join(',');
  });
  writeFileSync(`${base}/ac5-summary.csv`, [header.join(','), ...rows].join('\n'), 'utf8');
  writeJson('ac5/ac5-summary.json', { header, rows });
});
