/**
 * AC-3：6 支 P0-B 動作與各 Input 逐一列表（觸發值、預期狀態、實際結果、重複 3 次、互斥／狀態限制）。
 *
 * 自動判定只確認「寫入成功且畫面確實改變／回復」；動作語意（例如 walk 是否真的在走）由人工檢視截圖判定，
 * 報告表格另附人工判定欄。
 */
import { expect, test } from '@playwright/test';
import { applyInputs, diffStats, openSpike, shotCanvas, waitMs, writeJson, writeSheet, evidencePath, type SpikeApi } from './helpers';

const ACTIONS = ['idle', 'walk', 'sit', 'sleep', 'eat', 'pet'] as const;
const SETTLE_MS = 1800;

test.describe.configure({ mode: 'serial' });

test('AC-3：6 支動作各重複觸發 3 次（寫入→變化→回 idle）', async ({ page }) => {
  await openSpike(page, { variant: 'cream_tabby', mode: 'A', res: 1024, preserve: 1 });
  await applyInputs(page, { coreAnimIndex: 0 });
  await waitMs(page, SETTLE_MS);

  const idleA = await shotCanvas(page, 'ac3/idle-ref-a.png');
  await waitMs(page, 900);
  const idleB = await shotCanvas(page, 'ac3/idle-ref-b.png');
  const idleNoise = diffStats(idleA, idleB);

  const rows: unknown[] = [];
  const sheetPaths: string[] = [];
  for (const [index, name] of ACTIONS.entries()) {
    const repeats: unknown[] = [];
    for (let rep = 1; rep <= 3; rep++) {
      const res = await applyInputs(page, { coreAnimIndex: index, isSleeping: false });
      const readBack = await page.evaluate(() => (window as unknown as { __spike: SpikeApi }).__spike.readInputs()['coreAnimIndex']);
      await waitMs(page, SETTLE_MS);
      const shot = await shotCanvas(page, `ac3/action-${index}-${name}-rep${rep}.png`);
      if (rep === 1) sheetPaths.push(shot);
      const vsIdle = diffStats(idleA, shot);
      repeats.push({ rep, writeOk: res.ok, readBack, vsIdle, shot });
      // 回 idle
      await applyInputs(page, { coreAnimIndex: 0 });
      await waitMs(page, SETTLE_MS);
    }
    const effective = index === 0 ? null : (repeats as Array<{ vsIdle: { meanAbs: number } }>).every((r) => r.vsIdle.meanAbs > Math.max(idleNoise.meanAbs * 2, 0.3));
    rows.push({ action: name, coreAnimIndex: index, trigger: `coreAnimIndex=${index}`, repeats, visibleChangeEvery3: effective });
    if (index !== 0) expect.soft(effective, `${name}：3 次寫入皆須使畫面與 idle 有可辨差異`).toBe(true);
  }
  writeSheet(sheetPaths, evidencePath('ac3/_actions-sheet.png'), 3, 0.5);

  // 互斥／狀態限制：isSleeping 與 coreAnimIndex 的關係
  const combos: unknown[] = [];
  for (const c of [
    { label: 'core=3(sleep), isSleeping=false', core: 3, sleeping: false },
    { label: 'core=0(idle), isSleeping=true', core: 0, sleeping: true },
    { label: 'core=3(sleep), isSleeping=true', core: 3, sleeping: true },
    { label: 'core=1(walk), isSleeping=true', core: 1, sleeping: true },
  ]) {
    await applyInputs(page, { coreAnimIndex: 0, isSleeping: false });
    await waitMs(page, 1200);
    await applyInputs(page, { coreAnimIndex: c.core, isSleeping: c.sleeping });
    await waitMs(page, SETTLE_MS);
    const shot = await shotCanvas(page, `ac3/combo-${c.core}-${c.sleeping ? 'sleepTrue' : 'sleepFalse'}.png`);
    combos.push({ ...c, vsIdle: diffStats(idleA, shot), shot });
  }
  await applyInputs(page, { coreAnimIndex: 0, isSleeping: false });
  writeSheet(
    combos.map((c) => (c as { shot: string }).shot),
    evidencePath('ac3/_combos-sheet.png'),
    4,
    0.5,
  );

  // Phase C 保留值與非法值：契約 §4 第 3 點要求安全回退 idle（直接寫 Runtime，不經 bridge 消毒）
  const fallbackRows: unknown[] = [];
  for (const v of [6, 9, 14, 99, -1]) {
    await applyInputs(page, { coreAnimIndex: 0 });
    await waitMs(page, 1200);
    await applyInputs(page, { coreAnimIndex: v });
    await waitMs(page, SETTLE_MS);
    const shot = await shotCanvas(page, `ac3/fallback-core-${v}.png`);
    fallbackRows.push({ coreAnimIndex: v, vsIdle: diffStats(idleA, shot), shot });
  }
  await applyInputs(page, { coreAnimIndex: 0 });

  // 經 bridge 映射（mapViewModelToRiveInputs）的路徑：Phase C 動作（play）應回退 idle，睡眠旗標等同步
  const vmRows: unknown[] = [];
  const baseVm = (animationId: string, tailState: string, extra: { sleeping?: boolean; critical?: boolean } = {}) => ({
    petId: 'spike',
    name: 'spike',
    microchipId: null,
    appearance: {},
    needs: { hunger: 50, hydration: 50, mood: 50, health: 50 },
    behavior: { animationId, tailState, iconIds: [], soundId: null, durationMs: 1000 },
    display: { isSleeping: extra.sleeping ?? animationId === 'sleep', isHealthCritical: extra.critical ?? false, recoveryState: 'normal', isCarePaused: false },
    updatedAt: 0,
  });
  for (const vm of [baseVm('pet', 'slow_sway'), baseVm('sleep', 'curled_sleep'), baseVm('eat', 'neutral', { critical: true }), baseVm('play', 'fast_whip')]) {
    const r = await page.evaluate((v) => (window as unknown as { __spike: SpikeApi }).__spike.applyViewModel(v), vm);
    vmRows.push({ animationId: vm.behavior.animationId, mapped: r.mapped, writeOk: r.write.ok });
    expect(r.write.ok).toBe(true);
    await waitMs(page, 800);
  }

  const errors = await page.evaluate(() => (window as unknown as { __spike: SpikeApi }).__spike.getPageErrors());
  writeJson('ac3/ac3-actions.json', { idleNoise, rows, combos, fallbackRows, vmRows, pageErrors: errors });
  expect(errors).toEqual([]);
});

test('AC-3：各 Input 極值逐一截圖（供人工比對）', async ({ page }) => {
  await openSpike(page, { variant: 'hetero_blue_gold', mode: 'A', res: 1024, preserve: 1 });
  const neutral = { coreAnimIndex: 0, isSleeping: false, isHealthCritical: false, tailStateIndex: 0, eyelidExprIndex: 0, mouthExprIndex: 0, lookX: 0, lookY: 0, turnDir: 0, petTilt: 0, localMotionIndex: 0 };
  const cases: Array<{ id: string; set: Record<string, number | boolean> }> = [
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ id: `tail-${i}`, set: { tailStateIndex: i } })),
    ...[0, 1, 2, 3, 4].map((i) => ({ id: `eyelid-${i}`, set: { eyelidExprIndex: i } })),
    ...[0, 1, 2, 3].map((i) => ({ id: `mouth-${i}`, set: { mouthExprIndex: i } })),
    ...[-1, 0, 1].map((v) => ({ id: `lookX-${v}`, set: { lookX: v } })),
    ...[-1, 0, 1].map((v) => ({ id: `lookY-${v}`, set: { lookY: v } })),
    ...[-1, -0.5, 0, 0.5, 1].map((v) => ({ id: `turn-${v}`, set: { turnDir: v } })),
    ...[-1, 0, 1].map((v) => ({ id: `petTilt-${v}`, set: { petTilt: v } })),
    ...[0, 1, 2, 3, 4].map((i) => ({ id: `localMotion-${i}`, set: { localMotionIndex: i } })),
    { id: 'isHealthCritical-true', set: { isHealthCritical: true } },
    { id: 'isSleeping-true', set: { isSleeping: true } },
  ];
  await applyInputs(page, neutral);
  await waitMs(page, 1500);
  const base = await shotCanvas(page, 'ac3/inputs/neutral.png');
  const out: unknown[] = [];
  for (const c of cases) {
    await applyInputs(page, neutral);
    await waitMs(page, 1000);
    const res = await applyInputs(page, c.set);
    await waitMs(page, 1500);
    const shot = await shotCanvas(page, `ac3/inputs/${c.id}.png`);
    out.push({ id: c.id, set: c.set, writeOk: res.ok, vsNeutral: diffStats(base, shot), shot });
  }
  await applyInputs(page, neutral);
  writeJson('ac3/ac3-inputs-extremes.json', out);
  for (const group of ['tail', 'eyelid', 'mouth', 'turn', 'localMotion']) {
    const shots = (out as Array<{ id: string; shot: string }>).filter((o) => o.id.startsWith(group)).map((o) => o.shot);
    writeSheet(shots, evidencePath(`ac3/inputs/_sheet-${group}.png`), 4, 0.4);
  }
  expect(out.every((o) => (o as { writeOk: boolean }).writeOk)).toBe(true);
});
