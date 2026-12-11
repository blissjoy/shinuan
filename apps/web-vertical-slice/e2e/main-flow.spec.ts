/**
 * AC-1／AC-5：完整使用者流程（入口 → 選父母 → 配對預覽 → 一胎 → 單隻小貓 → 命名 → Home 只播 idle → 重置重現），
 * 並套用 Q3 規則③（全程不放行任何警告，Rive 棄用警告數為 0）；AC-2 之 17 槽 loaded 與 ViewModel 契約亦在此驗證。
 * 本檔不讀取畫布像素（像素讀取會觸發 GPU 驅動警告，另於 ac2-stage-pixels.spec.ts 處理）。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  ConsoleWatch,
  FATHER,
  FIXTURE,
  MOTHER,
  REPO_ROOT,
  birthAndWaitCards,
  fixtureEntry,
  pickPairAndConfirm,
  vs,
  waitStageSettled,
  writeEvidence,
} from './helpers';

const FIELD = { 'appearance.head': '頭型', 'appearance.ears': '耳型', 'appearance.eyes': '眼型', 'appearance.body': '體型', 'appearance.tail': '尾型', 'appearance.coatPattern': '花色' } as Record<string, string>;

test('完整領養流程＋重置重現（預設 seed vs-core-001）', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  const entry = fixtureEntry('vs-core-001');
  const evidence: Record<string, unknown> = {};

  // 入口：資料來源徽章、可收合診斷面板
  await page.goto('/');
  await expect(page.getByTestId('screen-entry')).toBeVisible();
  await expect(page.getByTestId('data-source-badge')).toHaveText('資料來源：FIXTURE-CORE');
  const diag = page.getByTestId('diag-panel');
  await expect(diag).not.toHaveAttribute('open', '');
  await page.getByTestId('diag-toggle').click();
  await expect(diag).toHaveAttribute('open', '');
  await expect(page.locator('[data-diag="Rive 控制方式"]')).toHaveText('ViewModel Data Binding（ADR-004 第 2a 單）');
  await expect(page.locator('[data-diag="資料來源"]')).toHaveText('FIXTURE-CORE');
  await page.getByTestId('diag-toggle').click();
  await expect(diag).not.toHaveAttribute('open', '');

  watch.step = 'parents';
  // 選父母（F-2）：公／母卡數取自預設父母內容檔；可選父母＝夾具實際提供之配對所含父母（與 App createFixtureDataSource／buildParentList 同判定），其餘「美術製作中」
  await page.getByTestId('btn-start').click();
  await expect(page.getByTestId('screen-select-parents')).toBeVisible();
  const presetParents = (JSON.parse(readFileSync(join(REPO_ROOT, 'content', 'genetics', 'preset-parents.v1.json'), 'utf8')) as { parents: Array<{ parentId: string; gender: string }> }).parents;
  const fixtureEntries = FIXTURE.entries as unknown as Array<{ fatherParentId: string; motherParentId: string }>;
  const offeredFathers = new Set(fixtureEntries.map((e) => e.fatherParentId));
  const offeredMothers = new Set(fixtureEntries.map((e) => e.motherParentId));
  const fatherCount = presetParents.filter((p) => p.gender === 'male').length;
  const motherCount = presetParents.filter((p) => p.gender === 'female').length;
  const selectableCount = presetParents.filter((p) => (p.gender === 'male' ? offeredFathers : offeredMothers).has(p.parentId)).length;
  const lockedCount = presetParents.length - selectableCount;
  await expect(page.getByTestId('fathers').locator('[data-testid^="parent-card-"]')).toHaveCount(fatherCount);
  await expect(page.getByTestId('mothers').locator('[data-testid^="parent-card-"]')).toHaveCount(motherCount);
  await expect(page.locator('[data-selectable="true"]')).toHaveCount(selectableCount);
  await expect(page.locator('[data-selectable="false"]')).toHaveCount(lockedCount);
  await expect(page.locator('[data-selectable="false"]', { hasText: '美術製作中' })).toHaveCount(lockedCount);
  await expect(page.getByTestId(`parent-card-${FATHER}`)).toContainText('奶油加菲');
  await expect(page.getByTestId(`parent-card-${MOTHER}`)).toContainText('玳瑁加菲');
  await expect(page.getByTestId('btn-next')).toBeDisabled();
  await page.locator('[data-selectable="false"]').first().click({ force: true });
  await expect(page.getByTestId('btn-next')).toBeDisabled();

  watch.step = 'pairing';
  // 配對預覽：機率原樣轉述夾具
  await pickPairAndConfirm(page);
  await expect(page.getByTestId('pair-father')).toHaveText('奶油加菲');
  await expect(page.getByTestId('pair-mother')).toHaveText('玳瑁加菲');
  await expect(page.getByTestId('prob-likeFather')).toContainText(`${entry.pairingPreview['likeFatherPct']}%`);
  await expect(page.getByTestId('prob-likeMother')).toContainText(`${entry.pairingPreview['likeMotherPct']}%`);
  await expect(page.getByTestId('prob-surprise')).toContainText(`${entry.pairingPreview['surprisePct']}%`);

  watch.step = 'litter';
  // 一胎（F-5）：胎數、暫代標示與夾具一致，不過濾
  const t0 = Date.now();
  await birthAndWaitCards(page);
  evidence['cardsReadyMs'] = Date.now() - t0;
  await expect(page.getByTestId('litter-count')).toHaveText(`✨ 誕生了 ${entry.litter.litterSize} 隻小貓！`);
  await expect(page.locator('[data-testid^="kitten-card-"]')).toHaveCount(entry.litter.litterSize);
  await expect(page.locator('[data-image-state="ready"]')).toHaveCount(entry.litter.litterSize);
  for (let i = 0; i < entry.litter.litterSize; i++) {
    const card = page.getByTestId(`kitten-card-${i}`);
    await expect(card).toHaveAttribute('data-kitten-id', entry.litter.kittens[i]!.kittenId);
    const ws = entry.kittenWarnings[i]!.warnings;
    if (ws.length === 0) {
      await expect(card.getByTestId('placeholder-label')).toHaveCount(0);
    } else {
      const actual = ws.map((w) => `${FIELD[w.field] ?? w.field} ${String(w.requested)}`).join('、');
      await expect(card.getByTestId('placeholder-label')).toHaveText(`🎨 部分部位美術製作中（實際：${actual}）`);
    }
  }
  // E1：執行期暫代警告（卡片合成）與夾具 kittenWarnings 一致
  const cardLog = await vs(page, (api) => api.getComposeLog().filter((e) => e.purpose === 'card'));
  expect(cardLog.length).toBe(entry.litter.litterSize);
  for (const e of cardLog) expect(e.comparison.equal, e.kittenId).toBe(true);
  evidence['cardCompose'] = cardLog.map((e) => ({ kittenId: e.kittenId, composeMs: e.composeMs, snapshotMs: e.snapshotOrEncodeMs, warnings: e.runtimeWarnings.length }));
  evidence['pool'] = await vs(page, (api) => api.getPoolTimings());

  watch.step = 'view-kitten';
  // 單隻小貓：有暫代警告者優先，沒有就挑第 1 隻（index 0；#209 D5），真實 Rive 舞台
  const warnedIndex = entry.litter.kittens.findIndex((_, i) => entry.kittenWarnings[i]!.warnings.length > 0);
  const target = warnedIndex >= 0 ? warnedIndex : 0;
  expect(target).toBeGreaterThanOrEqual(0);
  await page.getByTestId(`kitten-card-${target}`).click();
  await expect(page.getByTestId('screen-view-kitten')).toBeVisible();
  if (entry.kittenWarnings[target]!.warnings.length > 0) await expect(page.getByTestId('placeholder-label')).toBeVisible();
  else await expect(page.getByTestId('placeholder-label')).toHaveCount(0);
  expect(await waitStageSettled(page)).toBe('ready');
  const stage1 = await vs(page, (api) => api.getStage());
  expect(stage1!.kittenId).toBe(entry.litter.kittens[target]!.kittenId);
  expect(stage1!.slotStatuses.length).toBe(17);
  expect(stage1!.slotStatuses.every((s) => s.status === 'loaded')).toBe(true);
  expect(stage1!.contractOk).toBe(true);
  expect(stage1!.artboard).toBe('ShinuanCatRoot');
  expect(stage1!.stateMachineFound).toBe(true);
  expect(stage1!.runtimeVersion).toBe('2.52.0');
  expect(stage1!.coreAnimIndex).toBe(0);
  expect(stage1!.isIdle).toBe(true);
  expect((await vs(page, (api) => api.getStageStats())).live).toBe(1);
  const stageLog = await vs(page, (api) => api.getComposeLog().filter((e) => e.purpose === 'stage'));
  expect(stageLog.length).toBe(1);
  expect(stageLog[0]!.comparison.equal).toBe(true);
  evidence['viewKittenStage'] = { ...stage1, composeMs: stageLog[0]!.composeMs, encodeMs: stageLog[0]!.snapshotOrEncodeMs };
  // 狀態機持續前進（idle 動畫播放中）
  const adv0 = await vs(page, (api) => api.getAdvanceCount());
  await page.waitForTimeout(1000);
  expect(await vs(page, (api) => api.getAdvanceCount())).toBeGreaterThan(adv0);

  watch.step = 'switch';
  // 切換同胎其他小貓：舊實例釋放、同時只存活 1 個
  const other = target === 0 ? 1 : 0;
  await page.getByTestId(`sibling-${other}`).click();
  expect(await waitStageSettled(page)).toBe('ready');
  expect((await vs(page, (api) => api.getStage()))!.kittenId).toBe(entry.litter.kittens[other]!.kittenId);
  const statsSwitch = await vs(page, (api) => api.getStageStats());
  expect(statsSwitch.live).toBe(1);
  expect(statsSwitch.created).toBe(2);
  expect(statsSwitch.disposed).toBe(1);
  await page.getByTestId(`sibling-${target}`).click();
  expect(await waitStageSettled(page)).toBe('ready');

  watch.step = 'naming';
  // 命名：非法名稱顯示錯誤、合法名稱 trim 後領養
  await page.getByTestId('btn-adopt').click();
  await expect(page.getByTestId('screen-naming')).toBeVisible();
  expect((await vs(page, (api) => api.getStageStats())).live).toBe(0);
  await page.getByTestId('name-input').fill('   ');
  await page.getByTestId('btn-confirm-name').click();
  await expect(page.getByTestId('name-error')).toContainText('INVALID_NAME');
  await page.getByTestId('name-input').fill('  小黑糖  ');
  await page.getByTestId('btn-confirm-name').click();

  watch.step = 'home';
  // Home：只播 idle
  await expect(page.getByTestId('screen-home')).toBeVisible();
  await expect(page.getByTestId('adopted-name')).toHaveText('小黑糖');
  expect(await waitStageSettled(page)).toBe('ready');
  const home = await vs(page, (api) => ({ flow: api.getFlowState(), stage: api.getStage(), stats: api.getStageStats() }));
  expect(home.flow.step).toBe('ADOPTED');
  expect(home.flow.adopted!.homeAnimation).toBe('idle');
  expect(home.stage!.isIdle).toBe(true);
  expect(home.stage!.slotStatuses.every((s) => s.status === 'loaded')).toBe(true);
  expect(home.stats.live).toBe(1);
  evidence['homeStage'] = home.stage;
  await page.waitForTimeout(3000);
  expect((await vs(page, (api) => api.getStage()))!.coreAnimIndex).toBe(0);

  watch.step = 'reset';
  // 重置：回到入口、Rive 實例全部釋放
  await page.getByTestId('btn-reset').click();
  await expect(page.getByTestId('screen-entry')).toBeVisible();
  const afterReset = await vs(page, (api) => ({ flow: api.getFlowState(), stats: api.getStageStats(), log: api.getComposeLog().length }));
  expect(afterReset.flow.step).toBe('SELECT_PARENTS');
  expect(afterReset.flow.litter).toBeNull();
  expect(afterReset.stats.live).toBe(0);
  expect(afterReset.log).toBe(0);

  watch.step = 'reproduce';
  // 重現：同樣操作得到同一胎
  await page.getByTestId('btn-start').click();
  await pickPairAndConfirm(page);
  await birthAndWaitCards(page);
  for (let i = 0; i < entry.litter.litterSize; i++) {
    await expect(page.getByTestId(`kitten-card-${i}`)).toHaveAttribute('data-kitten-id', entry.litter.kittens[i]!.kittenId);
  }
  expect((await vs(page, (api) => api.getFlowState())).litter!.litterSeed).toBe('vs-core-001');

  // 中途重置（非 ADOPTED 步驟）亦回到起點
  await page.getByTestId('btn-reset').click();
  await expect(page.getByTestId('screen-entry')).toBeVisible();

  const stats = await vs(page, (api) => api.getStageStats());
  evidence['stageStats'] = stats;
  evidence['allowedRiveDeprecationWarnings'] = watch.allowedCount();
  evidence['consoleRecords'] = watch.records;
  writeEvidence('main-flow/main-flow.json', evidence);
  // ADR-004 第 2a 單後：已遷移至 ViewModel Data Binding，Rive 棄用警告放行數為 0
  expect(stats.created).toBeGreaterThanOrEqual(1);
  expect(watch.allowedCount()).toBe(0);
  watch.assertClean();
});
