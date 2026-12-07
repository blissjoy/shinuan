/**
 * SHINUAN-SPIKE-RIVE-DATABINDING-01（#139）AC-2：Web Data Binding 實測。
 *
 * - `@rive-app/webgl2` 以 autoBind 綁定 `databind_probe.riv` 預設 ViewModel 實例；
 * - 透過 `viewModelInstance.number('coreAnimIndex')` 寫入並讀回（0..5 全部、至少三值來回）；
 * - 每個值擷取 Canvas PNG，驗證不同值之間有客觀像素差異（色塊位置與顏色），同值重寫則還原；
 * - 監聽 console.warn 與 pageerror：0 個 deprecated 警告、0 個未捕捉錯誤。
 */
import { writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { diffStats, evidencePath, readPng, writeJson } from './helpers';

interface ProbeApi {
  ready: Promise<{ runtimeVersion: string; artboard: string; stateMachineNames: string[]; viewModelBound: boolean; initialValue: number | null }>;
  write(v: number): number;
  read(): number;
  settle(frames?: number, extraMs?: number): Promise<void>;
  waitContent(timeoutMs?: number): Promise<number>;
  capture(): Promise<string>;
  getAdvanceCount(): number;
  getWarnings(): string[];
  getPageErrors(): string[];
}

/** 期望色塊（與 scene.rml 一致）：中心座標與 RGB。 */
const EXPECT: ReadonlyArray<{ idx: number; cx: number; cy: number; rgb: [number, number, number] }> = [
  { idx: 0, cx: 64, cy: 64, rgb: [0xe5, 0x39, 0x35] },
  { idx: 1, cx: 128, cy: 64, rgb: [0x43, 0xa0, 0x47] },
  { idx: 2, cx: 192, cy: 64, rgb: [0x1e, 0x88, 0xe5] },
  { idx: 3, cx: 64, cy: 192, rgb: [0xfd, 0xd8, 0x35] },
  { idx: 4, cx: 128, cy: 192, rgb: [0x8e, 0x24, 0xaa] },
  { idx: 5, cx: 192, cy: 192, rgb: [0x00, 0xac, 0xc1] },
];

async function shot(page: import('@playwright/test').Page, name: string): Promise<string> {
  const dataUrl = await page.evaluate(() => (window as unknown as { __probe: ProbeApi }).__probe.capture());
  const p = evidencePath('databind-probe', `${name}.png`);
  writeFileSync(p, Buffer.from(dataUrl.replace(/^data:image\/png;base64,/, ''), 'base64'));
  return p;
}

function pixelAt(file: string, x: number, y: number): [number, number, number] {
  const png = readPng(file);
  const k = png.width / 256; // 畫布解析度 = 256 × devicePixelRatio
  x = Math.round(x * k);
  y = Math.round(y * k);
  const o = (y * png.width + x) * 4;
  return [png.data[o]!, png.data[o + 1]!, png.data[o + 2]!];
}

test('AC-2：Data Binding 寫入／讀回 coreAnimIndex，Canvas 像素隨值切換，0 deprecated 警告、0 pageerror', async ({ page }) => {
  const pageErrors: string[] = [];
  const consoleWarnings: string[] = [];
  const consoleErrors: string[] = [];
  page.on('pageerror', (e) => pageErrors.push(String(e)));
  page.on('console', (m) => {
    if (m.type() === 'warning') consoleWarnings.push(m.text());
    if (m.type() === 'error') consoleErrors.push(m.text());
  });

  await page.goto('/databind-probe.html');
  const diag = await page.evaluate(() => (window as unknown as { __probe: ProbeApi }).__probe.ready);
  expect(diag.runtimeVersion).toBe('2.52.0');
  expect(diag.artboard).toBe('DatabindProbeRoot');
  expect(diag.stateMachineNames).toContain('ProbeSM');
  expect(diag.viewModelBound, 'autoBind 應綁定預設 ViewModel 實例').toBe(true);
  expect(diag.initialValue, '預設實例 coreAnimIndex 初始值').toBe(0);

  const settle = () => page.evaluate(() => (window as unknown as { __probe: ProbeApi }).__probe.settle(8, 200));
  const write = (v: number) => page.evaluate((x) => (window as unknown as { __probe: ProbeApi }).__probe.write(x), v);
  const read = () => page.evaluate(() => (window as unknown as { __probe: ProbeApi }).__probe.read());

  // Rive 免費方案之 .riv 會於啟動時播放 RIVE 標誌（黑底），等標誌結束後內容才可觀測
  const contentReadyMs = await page.evaluate(() => (window as unknown as { __probe: ProbeApi }).__probe.waitContent(20000));
  await settle();
  // 序列：依序遍歷 0..5，再來回 5→2→4→0→3（涵蓋至少三個不同值的來回），每步擷取畫面
  const sequence = [0, 1, 2, 3, 4, 5, 2, 4, 0, 3];
  const rows: Array<Record<string, unknown>> = [];
  const firstShot: Record<number, string> = {};
  for (const [step, value] of sequence.entries()) {
    const readBackImmediate = await write(value);
    expect(readBackImmediate, `step ${step} 寫入 ${value} 立即讀回`).toBe(value);
    await settle();
    const readBackSettled = await read();
    expect(readBackSettled, `step ${step} 穩定後讀回`).toBe(value);
    const file = await shot(page, `step${String(step).padStart(2, '0')}_v${value}`);
    const exp = EXPECT[value]!;
    // 色塊中心像素應為該值之顏色（容差 12），並且非預期位置（其他 5 個中心）為背景（白）
    const center = pixelAt(file, exp.cx, exp.cy);
    for (let k = 0; k < 3; k++) expect(Math.abs(center[k]! - exp.rgb[k]!), `step ${step} v${value} 中心像素 RGB[${k}]=${center[k]}`).toBeLessThanOrEqual(12);
    const others = EXPECT.filter((e) => e.idx !== value).map((e) => ({ idx: e.idx, px: pixelAt(file, e.cx, e.cy) }));
    for (const o of others) expect(o.px, `step ${step} v${value} 其他槽位 ${o.idx} 應為白底`).toEqual([255, 255, 255]);
    if (!(value in firstShot)) firstShot[value] = file;
    rows.push({ step, written: value, readBackImmediate, readBackSettled, centerRgb: center, expectedRgb: exp.rgb });
  }

  // 不同值之間的像素差異：兩兩比較（以首次擷取），changedRatio 須明顯大於 0（兩個 96x96 色塊 → 約 2*9216/65536 = 28%）
  const pairs: Array<{ a: number; b: number; meanAbs: number; changedRatio: number }> = [];
  for (let a = 0; a < 6; a++) {
    for (let b = a + 1; b < 6; b++) {
      const d = diffStats(firstShot[a]!, firstShot[b]!);
      pairs.push({ a, b, meanAbs: d.meanAbs, changedRatio: d.changedRatio });
      expect(d.changedRatio, `v${a} vs v${b} changedRatio`).toBeGreaterThan(0.1);
    }
  }
  // 同值重現：序列中 2 出現兩次（step2、step6）、0 兩次（step0、step8），像素差異應趨近 0
  const stepFile = (step: number, v: number) => evidencePath('databind-probe', `step${String(step).padStart(2, '0')}_v${v}.png`);
  const repeat2 = diffStats(stepFile(2, 2), stepFile(6, 2));
  const repeat0 = diffStats(stepFile(0, 0), stepFile(8, 0));
  expect(repeat2.changedRatio, '值 2 兩次擷取').toBeLessThan(0.005);
  expect(repeat0.changedRatio, '值 0 兩次擷取').toBeLessThan(0.005);

  const warnings = await page.evaluate(() => (window as unknown as { __probe: ProbeApi }).__probe.getWarnings());
  const inPageErrors = await page.evaluate(() => (window as unknown as { __probe: ProbeApi }).__probe.getPageErrors());
  const allWarnings = [...consoleWarnings, ...warnings];
  const deprecated = allWarnings.filter((w) => /deprecat/i.test(w));
  // Chromium GL 驅動訊息「GPU stall due to ReadPixels」由本測試自身的畫素讀回（getImageData／drawImage 擷取）觸發，
  // 非 Rive Runtime 輸出；單獨分類記錄，其餘（Rive／頁面）console.warn 一律須為 0。
  const readbackNoise = allWarnings.filter((w) => /GL Driver Message .*GPU stall due to ReadPixels/.test(w));
  const rivePageWarnings = allWarnings.filter((w) => !readbackNoise.includes(w));
  const advance = await page.evaluate(() => (window as unknown as { __probe: ProbeApi }).__probe.getAdvanceCount());

  writeJson('databind-probe/result.json', {
    runtimeVersion: diag.runtimeVersion,
    rows,
    pairs,
    repeat: { v2: repeat2, v0: repeat0 },
    contentReadyMs,
    advanceCount: advance,
    consoleWarnings: allWarnings,
    deprecatedWarnings: deprecated,
    readbackNoiseWarnings: readbackNoise,
    rivePageWarnings,
    consoleErrors,
    pageErrors: [...pageErrors, ...inPageErrors],
  });

  expect(deprecated, `deprecated 警告：${JSON.stringify(deprecated)}`).toHaveLength(0);
  expect(rivePageWarnings, `console.warn（排除本測試讀回觸發之 GL 驅動訊息）：${JSON.stringify(rivePageWarnings)}`).toHaveLength(0);
  expect(pageErrors, `pageerror：${JSON.stringify(pageErrors)}`).toHaveLength(0);
  expect(inPageErrors, `頁內錯誤：${JSON.stringify(inPageErrors)}`).toHaveLength(0);
  expect(consoleErrors, `console.error：${JSON.stringify(consoleErrors)}`).toHaveLength(0);
});
