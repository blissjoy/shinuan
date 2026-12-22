/**
 * AC-3：6 支 P0-B 動作與各 Input 逐一列表（觸發值、預期狀態、實際結果、重複 3 次、互斥／狀態限制）。
 *
 * 自動判定（D14）：不以像素差異作為通過門檻，改為
 *   (a) 每次寫入後，讀回的 `coreAnimIndex` 與寫入值一致；
 *   (b) 6 支動作各寫入 3 次，每次合法的狀態切換（idle→動作、動作→idle）都恰好觸發 1 次 Runtime `statechange` 事件；
 *   (c) 寫入非法值 6、-1 時不觸發事件。
 * Runtime／RML 無法提供 State 名稱（事件 data 僅為空字串），因此「動作身分是否正確」以人工檢視截圖判定，
 * 報告表格另附人工判定欄。像素差異只記錄、不作門檻。
 */
import { expect, test } from '@playwright/test';
import { applyInputs, diffStats, openSpike, shotCanvas, waitMs, writeJson, writeSheet, evidencePath, type SpikeApi } from './helpers';

const ACTIONS = ['idle', 'walk', 'sit', 'sleep', 'eat', 'pet'] as const;
const SETTLE_MS = 1800;

type Ev = Array<{ tMs: number; data: unknown }>;
const spikeEval = {
  readCore: (page: import('@playwright/test').Page) =>
    page.evaluate(() => (window as unknown as { __spike: SpikeApi }).__spike.readInputs()['coreAnimIndex']),
  reset: (page: import('@playwright/test').Page) => page.evaluate(() => (window as unknown as { __spike: SpikeApi }).__spike.resetStateChangeEvents()),
  events: (page: import('@playwright/test').Page): Promise<Ev> => page.evaluate(() => (window as unknown as { __spike: SpikeApi }).__spike.getStateChangeEvents()),
};

/** 清空事件計數 → 寫入 coreAnimIndex → 等待穩定 → 回傳讀回值與 statechange 事件次數。 */
async function writeCore(page: import('@playwright/test').Page, value: number, extra: Record<string, number | boolean> = {}) {
  await spikeEval.reset(page);
  const res = await applyInputs(page, { coreAnimIndex: value, ...extra });
  await waitMs(page, SETTLE_MS);
  const readBack = await spikeEval.readCore(page);
  const events = (await spikeEval.events(page)).length;
  return { writeOk: res.ok as boolean, readBack, events };
}

test.describe.configure({ mode: 'serial' });

test('AC-3：6 支動作各重複觸發 3 次（讀回值＋statechange 事件次數＋非法值不觸發）', async ({ page }) => {
  await openSpike(page, { variant: 'cream_tabby', mode: 'A', res: 1024, preserve: 1 });
  await applyInputs(page, { coreAnimIndex: 0, isSleeping: false });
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
      // 前置：idle 列需先離開 idle（改為 walk），讓「寫入 0」是合法的狀態切換；其餘動作自 idle 出發
      if (index === 0) {
        const pre = await writeCore(page, 1, { isSleeping: false });
        expect.soft(pre.readBack, `[idle 第 ${rep} 次前置] 寫入 coreAnimIndex=1，讀回預期 1，實際 ${String(pre.readBack)}`).toBe(1);
        expect.soft(pre.events, `[idle 第 ${rep} 次前置] 寫入 1 的 statechange 事件預期 1，實際 ${pre.events}`).toBe(1);
      }
      const enter = await writeCore(page, index, { isSleeping: false });
      const shot = await shotCanvas(page, `ac3/action-${index}-${name}-rep${rep}.png`);
      if (rep === 1) sheetPaths.push(shot);
      expect.soft(enter.writeOk, `[${name} 第 ${rep} 次] 寫入 coreAnimIndex=${index} 應成功`).toBe(true);
      expect.soft(enter.readBack, `[${name} 第 ${rep} 次] 寫入 coreAnimIndex=${index}，讀回預期 ${index}，實際 ${String(enter.readBack)}`).toBe(index);
      expect.soft(enter.events, `[${name} 第 ${rep} 次] 寫入 coreAnimIndex=${index} 的 statechange 事件預期 1，實際 ${enter.events}`).toBe(1);
      let back: { writeOk: boolean; readBack: unknown; events: number } | null = null;
      if (index !== 0) {
        // 回 idle：動作→idle 亦為合法切換，同樣恰好 1 次事件
        back = await writeCore(page, 0);
        expect.soft(back.readBack, `[${name} 第 ${rep} 次回 idle] 讀回預期 0，實際 ${String(back.readBack)}`).toBe(0);
        expect.soft(back.events, `[${name} 第 ${rep} 次回 idle] statechange 事件預期 1，實際 ${back.events}`).toBe(1);
      }
      repeats.push({
        rep,
        write: index,
        writeOk: enter.writeOk,
        readBack: enter.readBack,
        statechangeEvents: enter.events,
        returnToIdle: back,
        vsIdleInfoOnly: diffStats(idleA, shot),
        shot,
        manualJudgement: '',
      });
    }
    rows.push({ action: name, coreAnimIndex: index, trigger: `coreAnimIndex=${index}`, repeats, manualJudgement: '' });
  }
  writeSheet(sheetPaths, evidencePath('ac3/_actions-sheet.png'), 3, 0.5);

  // 互斥／狀態限制：isSleeping 與 coreAnimIndex 的關係（記錄讀回值與事件次數；不作通過門檻）
  const combos: unknown[] = [];
  for (const c of [
    { label: 'core=3(sleep), isSleeping=false', core: 3, sleeping: false },
    { label: 'core=0(idle), isSleeping=true', core: 0, sleeping: true },
    { label: 'core=3(sleep), isSleeping=true', core: 3, sleeping: true },
    { label: 'core=1(walk), isSleeping=true', core: 1, sleeping: true },
  ]) {
    await applyInputs(page, { coreAnimIndex: 0, isSleeping: false });
    await waitMs(page, 1200);
    const r = await writeCore(page, c.core, { isSleeping: c.sleeping });
    const readSleeping = await page.evaluate(() => (window as unknown as { __spike: SpikeApi }).__spike.readInputs()['isSleeping']);
    const shot = await shotCanvas(page, `ac3/combo-${c.core}-${c.sleeping ? 'sleepTrue' : 'sleepFalse'}.png`);
    combos.push({ ...c, readBackCore: r.readBack, readBackIsSleeping: readSleeping, statechangeEvents: r.events, vsIdleInfoOnly: diffStats(idleA, shot), shot, manualJudgement: '' });
  }
  await applyInputs(page, { coreAnimIndex: 0, isSleeping: false });
  await waitMs(page, 1200);
  writeSheet(
    combos.map((c) => (c as { shot: string }).shot),
    evidencePath('ac3/_combos-sheet.png'),
    4,
    0.5,
  );

  // Phase C 保留值與非法值（直接寫 Runtime，不經 bridge 消毒）：自 idle 寫入，6 與 -1 須不觸發 statechange（D14 (c)）；
  // 9、14、99 僅記錄讀回與事件次數（不在 D14 斷言範圍）
  const fallbackRows: unknown[] = [];
  for (const v of [6, 9, 14, 99, -1]) {
    await applyInputs(page, { coreAnimIndex: 0 });
    await waitMs(page, 1200);
    const r = await writeCore(page, v);
    const shot = await shotCanvas(page, `ac3/fallback-core-${v}.png`);
    fallbackRows.push({ coreAnimIndex: v, readBack: r.readBack, statechangeEvents: r.events, vsIdleInfoOnly: diffStats(idleA, shot), shot });
    if (v === 6 || v === -1) {
      expect.soft(r.events, `[非法值 ${v}] 寫入 coreAnimIndex=${v} 的 statechange 事件預期 0，實際 ${r.events}`).toBe(0);
    }
  }
  await applyInputs(page, { coreAnimIndex: 0 });
  await waitMs(page, 1200);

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
  writeJson('ac3/ac3-actions.json', { note: 'Runtime／RML 無法提供 State 名稱，動作身分以人工判定；statechange 事件 data 僅為空字串', idleNoise, rows, combos, fallbackRows, vmRows, pageErrors: errors });
  expect(errors).toEqual([]);
});

test('AC-3：各 Input 極值逐一截圖（供人工比對）', async ({ page }) => {
  await openSpike(page, { variant: 'hetero_blue_gold', mode: 'A', res: 1024, preserve: 1 });
  const neutral = { coreAnimIndex: 0, isSleeping: false, isHealthCritical: false, tailStateIndex: 0, eyelidExprIndex: 0, mouthExprIndex: 0, lookX: 0, lookY: 0, turnDir: 0, petTilt: 0, localMotionIndex: 0 };
  const cases: Array<{ id: string; set: Record<string, number | boolean> }> = [
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ id: `tail-${i}`, set: { tailStateIndex: i } })),
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ id: `eyelid-${i}`, set: { eyelidExprIndex: i } })),
    ...[0, 1, 2, 3, 4, 5].map((i) => ({ id: `mouth-${i}`, set: { mouthExprIndex: i } })),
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
