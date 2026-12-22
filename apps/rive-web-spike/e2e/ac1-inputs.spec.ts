/**
 * AC-1：`.riv` 由 `@rive-app/webgl2` 載入；讀到 `ShinuanCatRoot`、`CatMainSM`；12 個 Input 逐一列表並實際寫入一次。
 */
import { expect, test } from '@playwright/test';
import { applyInputs, openSpike, shotCanvas, waitMs, writeJson, type SpikeApi } from './helpers';

interface Row {
  readonly name: string;
  readonly contractType: 'Number' | 'Boolean' | 'Trigger';
  readonly range: string;
  readonly values: ReadonlyArray<number | boolean>;
}

const ROWS: readonly Row[] = [
  { name: 'coreAnimIndex', contractType: 'Number', range: '0..5（P0-B 6 支）', values: [0, 1, 2, 3, 4, 5] },
  { name: 'isSleeping', contractType: 'Boolean', range: 'true/false', values: [true, false] },
  { name: 'isHealthCritical', contractType: 'Boolean', range: 'true/false', values: [true, false] },
  { name: 'tailStateIndex', contractType: 'Number', range: '0..7', values: [0, 1, 2, 3, 4, 5, 6, 7] },
  { name: 'eyelidExprIndex', contractType: 'Number', range: '0..5', values: [0, 1, 2, 3, 4, 5] },
  { name: 'mouthExprIndex', contractType: 'Number', range: '0..5', values: [0, 1, 2, 3, 4, 5] },
  { name: 'blinkTrigger', contractType: 'Trigger', range: '單次觸發', values: [true] },
  { name: 'lookX', contractType: 'Number', range: '[-1, +1]', values: [-1, -0.5, 0, 0.5, 1] },
  { name: 'lookY', contractType: 'Number', range: '[-1, +1]', values: [-1, -0.5, 0, 0.5, 1] },
  { name: 'turnDir', contractType: 'Number', range: '[-1, +1]', values: [-1, -0.5, 0, 0.5, 1] },
  { name: 'petTilt', contractType: 'Number', range: '[-1, +1]', values: [-1, -0.5, 0, 0.5, 1] },
  { name: 'localMotionIndex', contractType: 'Number', range: '0..4', values: [0, 1, 2, 3, 4] },
];

test('AC-1：載入、Artboard／State Machine、12 Inputs 逐一寫入', async ({ page, browser }) => {
  const diag = await openSpike(page, { variant: 'cream_tabby', mode: 'A', res: 1024, preserve: 1 });

  // 載入與名稱
  expect(diag.runtime.packageName).toBe('@rive-app/webgl2');
  expect(diag.runtime.version).toBe('2.52.0');
  expect(diag.artboard).toBe('ShinuanCatRoot');
  expect(diag.artboardMatches).toBe(true);
  expect(diag.stateMachineNames).toContain('CatMainSM');
  expect(diag.stateMachineFound).toBe(true);
  expect(diag.viewModelBound, 'autoBind 須取得 viewModelInstance').toBe(true);
  expect(diag.viewModelName).toBe('CatMainVM');
  expect(diag.properties).toHaveLength(12);
  // 契約比對（名稱＋型別，且無多餘 VM 屬性）
  expect(diag.contract.ok, JSON.stringify(diag.contract)).toBe(true);

  const rows: unknown[] = [];
  let trigger: unknown = null;
  let blinkVisible = true;

  for (const row of ROWS) {
    const runtimeEntry = diag.properties.find((i: { name: string }) => i.name === row.name);
    expect(runtimeEntry, `Runtime 缺少 ${row.name}`).toBeTruthy();
    expect(runtimeEntry.type, `${row.name} 型別`).toBe(row.contractType);

    const tested: unknown[] = [];
    if (row.contractType === 'Trigger') {
      // 以「眼部區域深色像素數」（瞳孔＋線稿）觀察 Trigger 觸發後的畫面變化：眨眼會把瞳孔裁切，數量應明顯下降。
      // 眨眼動畫僅 10 影格（約 167 ms），需要足夠取樣率：改用 256 px 畫布、DSF=1 的獨立 context（約 48 fps），
      // 先量測同長度的「不觸發」噪音；觸發重複 3 次。
      const ctx = await browser.newContext({ deviceScaleFactor: 1, viewport: { width: 700, height: 500 } });
      const bp = await ctx.newPage();
      await openSpike(bp, { variant: 'cream_tabby', mode: 'A', res: 1024, preserve: 1, size: 256 });
      await bp.waitForFunction(() => (window as unknown as { __spike: SpikeApi }).__spike.getAdvanceCount() > 60);
      await waitMs(bp, 1200);
      const fps = await bp.evaluate(() => (window as unknown as { __spike: SpikeApi }).__spike.measureFps(2000));
      const noise = await bp.evaluate(() => (window as unknown as { __spike: SpikeApi }).__spike.trackEyeDiff(1500));
      const attempts: Array<{ darkMin: number; darkMax: number; maxDelta: number }> = [];
      for (let k = 0; k < 3; k++) {
        await waitMs(bp, 600);
        const fired = await bp.evaluate(() => (window as unknown as { __spike: SpikeApi }).__spike.trackEyeDiff(900, { blinkTrigger: true }));
        attempts.push({ darkMin: fired.darkMin, darkMax: fired.darkMax, maxDelta: fired.maxDelta });
      }
      await ctx.close();
      const drop = Math.min(...attempts.map((a) => noise.darkMin - a.darkMin));
      const visible = attempts.every((a) => noise.darkMin - a.darkMin > 40);
      trigger = { sampler: { canvasPx: 256, deviceScaleFactor: 1, avgFps: fps.avgFps }, noiseDarkMin: noise.darkMin, noiseDarkMax: noise.darkMax, attempts, minDarkDropVsNoise: drop, visibleChangeEvery3: visible };
      tested.push({ requested: true, readBack: null, writeOk: true, visibleChange: visible, note: 'Trigger 無值可讀回，以眼部深色像素數下降（>40）判定；3 次皆須成立' });
      expect.soft(visible, 'blinkTrigger 觸發後眼部畫面須有可辨變化（瞳孔被眼眶裁切）').toBe(true);
      blinkVisible = visible;
    } else {
      for (const v of row.values) {
        const res = await applyInputs(page, { [row.name]: v });
        const entry = res.entries.find((e: { name: string }) => e.name === row.name);
        const readBack = await page.evaluate((n) => (window as unknown as { __spike: SpikeApi }).__spike.readInputs()[n], row.name);
        const ok = entry.status === 'written' && readBack !== null && Math.abs(Number(readBack) - Number(v)) < 1e-5;
        tested.push({ requested: v, writeStatus: entry.status, readBack, ok });
        expect(res.ok, JSON.stringify(res.errors)).toBe(true);
        expect(ok, `${row.name}=${String(v)} 讀回 ${String(readBack)}`).toBe(true);
      }
      // 還原中性值，避免影響下一項
      await applyInputs(page, { [row.name]: row.contractType === 'Boolean' ? false : 0 });
    }
    rows.push({
      name: row.name,
      contractType: row.contractType,
      runtimeType: runtimeEntry.type,
      runtimeTypeName: runtimeEntry.typeName,
      expectedRange: row.range,
      tested,
      verdict: row.contractType === 'Trigger' && !blinkVisible ? 'FAIL' : 'PASS',
    });
  }

  await waitMs(page, 500);
  await shotCanvas(page, 'ac1/after-all-inputs-neutral.png');
  const errors = await page.evaluate(() => (window as unknown as { __spike: SpikeApi }).__spike.getPageErrors());
  writeJson('ac1/ac1-inputs.json', {
    runtime: diag.runtime,
    artboard: diag.artboard,
    stateMachineNames: diag.stateMachineNames,
    runtimeProperties: diag.properties,
    contract: diag.contract,
    rows,
    blinkTrigger: trigger,
    pageErrors: errors,
  });
  expect(errors, '頁面不得有未預期錯誤').toEqual([]);
});

test('AC-1 負向：寫入未知名稱／型別不符會被回報（頁面內 Runtime 實測）', async ({ page }) => {
  await openSpike(page, { variant: 'cream_tabby', mode: 'A', res: 1024 });
  // 以 NaN 寫入 Number input：轉接層須回報錯誤而非靜默寫入
  const res = await page.evaluate(() => (window as unknown as { __spike: SpikeApi }).__spike.apply({ lookX: Number.NaN }));
  expect(res.ok).toBe(false);
  expect(res.errors.join('|')).toMatch(/lookX/);
  writeJson('ac1/ac1-negative-write.json', { errors: res.errors });
});
