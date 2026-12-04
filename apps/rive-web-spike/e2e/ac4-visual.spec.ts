/**
 * AC-4：視覺檢查清單。每項產出 Runtime 截圖與（可得時）CLI 基準截圖，並附自動量測值。
 * 最終 PASS／FAIL／NOT TESTED 由人工檢視截圖後填入報告；像素差異只作輔助。
 */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  CLI_BASELINE_DIR,
  REPO_ROOT,
  applyInputs,
  colorStats,
  cropPng,
  darkAverage,
  evidencePath,
  foregroundBBox,
  openSpike,
  shotCanvas,
  waitMs,
  writeComparison,
  writeJson,
  writeSheet,
  type SpikeApi,
} from './helpers';

test.describe.configure({ mode: 'serial' });

const NEUTRAL = { coreAnimIndex: 0, isSleeping: false, isHealthCritical: false, tailStateIndex: 0, eyelidExprIndex: 0, mouthExprIndex: 0, lookX: 0, lookY: 0, turnDir: 0, petTilt: 0, localMotionIndex: 0 };
const IDLE_FRAMES = [0, 20, 40, 60, 80, 100];
const SETTLE = 1500;

function ensureCliBaseline(): void {
  if (existsSync(join(CLI_BASELINE_DIR, 'shinuan_cat_core_idle_f000.png'))) return;
  // 與 `pnpm rive:screenshot` 相同指令（需已安裝 Rive CLI）
  execFileSync(process.execPath, [join(REPO_ROOT, 'scripts', 'rive-build.mjs'), 'screenshot', '--out-dir', CLI_BASELINE_DIR], { stdio: 'inherit' });
}

test('AC-4 ⑥ 槽位錯位／整體對位：RAW（CLI 同源母片）Runtime 與 CLI 基準並排', async ({ page }) => {
  ensureCliBaseline();
  const results: unknown[] = [];
  for (const f of IDLE_FRAMES) {
    // 每個影格重新載入，使「自內容幀起算的時間」對應 CLI --advance=N（60 fps）；Web 以真實時間前進，屬近似
    await openSpike(page, { variant: 'cream_tabby', mode: 'RAW', preserve: 1, bg: '1d1d1d' });
    await waitMs(page, (f / 60) * 1000);
    const rt = await shotCanvas(page, `ac4/runtime/raw_idle_f${String(f).padStart(3, '0')}.png`, '#1d1d1d');
    const cli = join(CLI_BASELINE_DIR, `shinuan_cat_core_idle_f${String(f).padStart(3, '0')}.png`);
    const stats = writeComparison(cli, rt, evidencePath(`ac4/compare/raw_idle_f${String(f).padStart(3, '0')}.png`));
    results.push({ frame: f, cli, runtime: rt, stats });
  }
  writeJson('ac4/ac4-raw-vs-cli.json', results);
  expect(results).toHaveLength(IDLE_FRAMES.length);
});

test('AC-4 ① 眼皮 Clipping（鐵律 A）、③ 眼球與眼皮 1.0x、⑤ 線稿染色、⑦ 淺粉紅區', async ({ page }) => {
  const out: Record<string, unknown> = {};
  const eyeRegion = { x: 300, y: 300, w: 424, h: 200 };
  for (const variant of ['hetero_blue_gold', 'pure_white', 'tortoiseshell', 'cream_tabby']) {
    await openSpike(page, { variant, mode: 'A', res: 1024, preserve: 1 });
    const crops: string[] = [];
    const v: Record<string, unknown> = {};
    for (const [i, name] of ['neutral', 'happy_squint', 'sleep_closed', 'angry_brow', 'sad_droopy'].entries()) {
      await applyInputs(page, { ...NEUTRAL, eyelidExprIndex: i });
      await waitMs(page, SETTLE);
      const full = await shotCanvas(page, `ac4/runtime/${variant}-eyelid-${i}-${name}.png`);
      const crop = evidencePath(`ac4/runtime/${variant}-eyelid-${i}-${name}-crop.png`);
      cropPng(full, eyeRegion, crop, 1.5);
      crops.push(crop);
    }
    writeSheet(crops, evidencePath(`ac4/runtime/_${variant}-eyelid-sheet.png`), 3, 0.6);
    // ⑤ 線稿顏色（neutral）：最暗像素的平均色應為暖深棕（#3A281E）而非被毛色染色
    await applyInputs(page, NEUTRAL);
    await waitMs(page, SETTLE);
    const neutralShot = await shotCanvas(page, `ac4/runtime/${variant}-neutral.png`);
    const head = { x: 330, y: 280, w: 370, h: 260 };
    v['linework'] = { darkAvg: darkAverage(neutralShot, head, 200), expectedHex: '#3A281E' };
    // ⑦ 耳窩粉紅（#E8A6A0 容差 24）：耳朵區域
    v['earPink'] = { left: colorStats(neutralShot, { x: 330, y: 170, w: 140, h: 130 }, '#E8A6A0', 24), right: colorStats(neutralShot, { x: 560, y: 170, w: 140, h: 130 }, '#E8A6A0', 24) };
    // ⑦ 舌頭粉紅（blep_tongue，#E67B7B 容差 24）：嘴部區域
    await applyInputs(page, { ...NEUTRAL, mouthExprIndex: 1 });
    await waitMs(page, SETTLE);
    const blep = await shotCanvas(page, `ac4/runtime/${variant}-mouth-1-blep.png`);
    v['tonguePink'] = colorStats(blep, { x: 400, y: 410, w: 230, h: 130 }, '#E67B7B', 24);
    cropPng(blep, { x: 380, y: 380, w: 270, h: 170 }, evidencePath(`ac4/runtime/${variant}-mouth-1-blep-crop.png`), 2);
    out[variant] = v;
  }
  writeJson('ac4/ac4-eyelid-linework-pink.json', out);
});

test('AC-4 ② 轉身（鐵律 B）：scaleX 不歸零、異色瞳左右不對調', async ({ page }) => {
  await openSpike(page, { variant: 'hetero_blue_gold', mode: 'A', res: 1024, preserve: 1 });
  const rows: unknown[] = [];
  const shots: string[] = [];
  let ref: { head: number; body: number } | null = null;
  const sequence = [0, -0.5, -1, -0.5, 0, 0.5, 1, 0.5, 0];
  for (const [i, t] of sequence.entries()) {
    await applyInputs(page, { ...NEUTRAL, turnDir: t });
    await waitMs(page, SETTLE);
    const shot = await shotCanvas(page, `ac4/runtime/turn-${String(i).padStart(2, '0')}-${t}.png`);
    shots.push(shot);
    const head = foregroundBBox(shot, { x: 200, y: 250, w: 620, h: 300 });
    const body = foregroundBBox(shot, { x: 150, y: 600, w: 700, h: 300 });
    const blue = colorStats(shot, { x: 250, y: 330, w: 520, h: 160 }, '#5C95C9', 36);
    const gold = colorStats(shot, { x: 250, y: 330, w: 520, h: 160 }, '#D89438', 36);
    if (t === 0 && ref === null && head && body) ref = { head: head.width, body: body.width };
    rows.push({
      turnDir: t,
      headWidth: head?.width ?? null,
      bodyWidth: body?.width ?? null,
      headWidthRatio: ref && head ? head.width / ref.head : null,
      bodyWidthRatio: ref && body ? body.width / ref.body : null,
      blue,
      gold,
      blueLeftOfGold: blue.cx !== null && gold.cx !== null ? blue.cx < gold.cx : null,
      shot,
    });
  }
  writeSheet(shots, evidencePath('ac4/runtime/_turn-sheet.png'), 5, 0.4);
  writeJson('ac4/ac4-turn.json', rows);
  // 自動斷言：異色瞳不對調（藍在金左側）
  for (const r of rows as Array<{ turnDir: number; blueLeftOfGold: boolean | null }>) {
    expect.soft(r.blueLeftOfGold, `turnDir=${r.turnDir}：藍色虹膜應在金色虹膜左側`).toBe(true);
  }
});

test('AC-4 ④ 尾巴獨立軌：tailStateIndex 0..7 與主動作互不影響', async ({ page }) => {
  await openSpike(page, { variant: 'cream_tabby', mode: 'A', res: 1024, preserve: 1 });
  const shots: string[] = [];
  const rows: unknown[] = [];
  for (const [coreIdx, label] of [[0, 'idle'], [1, 'walk'], [3, 'sleep']] as const) {
    for (let t = 0; t < 8; t++) {
      await applyInputs(page, { ...NEUTRAL, coreAnimIndex: coreIdx, isSleeping: coreIdx === 3, tailStateIndex: t });
      await waitMs(page, 1200);
      const shot = await shotCanvas(page, `ac4/runtime/tail-${label}-${t}.png`);
      if (coreIdx === 0) shots.push(shot);
      rows.push({ core: label, tailStateIndex: t, shot });
    }
  }
  writeSheet(shots, evidencePath('ac4/runtime/_tail-idle-sheet.png'), 4, 0.4);
  writeJson('ac4/ac4-tail.json', rows);
  const errors = await page.evaluate(() => (window as unknown as { __spike: SpikeApi }).__spike.getPageErrors());
  expect(errors).toEqual([]);
});
