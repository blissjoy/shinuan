/**
 * AC-1／AC-5：完整使用者流程（入口 → 選父母 → 配對預覽 → 一胎 → 單隻小貓 → 命名 → Home 只播 idle → 重置重現），
 * 並套用 Q3 規則③（全程不放行任何警告，Rive 棄用警告數為 0）；AC-2 之 53 槽（含側面 20 槽、臉部線稿 9 槽）loaded 與 ViewModel 契約亦在此驗證。
 * 本檔不讀取畫布像素（像素讀取會觸發 GPU 驅動警告，另於 ac2-stage-pixels.spec.ts 處理）。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  ADOPTED_STORAGE_KEY,
  ConsoleWatch,
  REPO_ROOT,
  adoptToHome,
  birthAndWaitCards,
  catRoomTotalCount,
  evidencePath,
  fixtureEntry,
  pickPairAndConfirm,
  selectSeed,
  vs,
  waitStageSettled,
  writeEvidence,
  passAdoptedCard,
} from './helpers';

test('完整領養流程＋重置重現（診斷面板指定 seed vs-core-001）', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  const entry = fixtureEntry('vs-core-001');
  const evidence: Record<string, unknown> = {};

  // 啟動直達「拾起你我緣分」（已移除「開始領養」入口頁）：資料來源徽章、可收合診斷面板
  await page.goto('/');
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
  await expect(page.getByTestId('data-source-badge')).toHaveText('資料來源：CORE-SIM');
  const diag = page.getByTestId('diag-panel');
  await expect(diag).not.toHaveAttribute('open', '');
  await page.getByTestId('diag-toggle').click();
  await expect(diag).toHaveAttribute('open', '');
  await expect(page.locator('[data-diag="Rive 控制方式"]')).toHaveText('ViewModel Data Binding（ADR-004 第 2a 單）');
  await expect(page.locator('[data-diag="資料來源"]')).toHaveText('CORE-SIM');
  await page.getByTestId('diag-toggle').click();
  await expect(diag).not.toHaveAttribute('open', '');

  watch.step = 'parents';
  // 選父母（F-2）：公／母卡數取自預設父母內容檔；可選父母＝夾具實際提供之配對所含父母（與 App createFixtureDataSource／buildParentList 同判定），其餘「美術製作中」
  const presetParents = (JSON.parse(readFileSync(join(REPO_ROOT, 'content', 'genetics', 'preset-parents.v1.json'), 'utf8')) as { parents: Array<{ parentId: string; gender: string }> }).parents;
  const fatherCount = presetParents.filter((p) => p.gender === 'male').length;
  const motherCount = presetParents.filter((p) => p.gender === 'female').length;
  // 中控台：點爸爸／媽媽卡開單一性別挑選視窗，清單數＝該性別預設父母數；取消保留原父母。
  const fatherBefore = await page.getByTestId('hub-father-card').getAttribute('data-parent-id');
  await page.getByTestId('hub-father-card').click();
  await expect(page.getByTestId('catroom-role-badge')).toHaveAttribute('data-role-badge', 'male');
  expect(await catRoomTotalCount(page)).toBe(fatherCount);
  await page.getByTestId('catroom-back').click();
  await expect(page.getByTestId('screen-catroom')).toHaveCount(0);
  await expect(page.getByTestId('hub-father-card')).toHaveAttribute('data-parent-id', fatherBefore ?? '');
  await page.getByTestId('hub-mother-card').click();
  await expect(page.getByTestId('catroom-role-badge')).toHaveAttribute('data-role-badge', 'female');
  expect(await catRoomTotalCount(page)).toBe(motherCount);
  await page.getByTestId('catroom-back').click();

  watch.step = 'pairing';
  // 配對預覽：機率原樣轉述夾具
  await pickPairAndConfirm(page);
  await selectSeed(page, 'vs-core-001');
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
  await expect(page.getByTestId('screen-litter-room')).toHaveAttribute('data-kitten-count', String(entry.litter.litterSize));
  await expect(page.locator('[data-testid^="litter-cat-"]')).toHaveCount(entry.litter.litterSize);
  await expect(page.locator('[data-testid^="litter-avatar-"][data-kitten-id]')).toHaveCount(entry.litter.litterSize);
  for (let i = 0; i < entry.litter.litterSize; i++) {
    await expect(page.getByTestId(`litter-cat-${i}`)).toHaveAttribute('data-kitten-id', entry.litter.kittens[i]!.kittenId);
    // 暫代標示：單擊房內貓開中央檢視卡後於卡內顯示（僅聚焦中的小貓）
    await page.getByTestId(`litter-cat-${i}`).click();
    await expect(page.getByTestId(`litter-avatar-${i}`)).toHaveAttribute('data-selected', 'true');
    await expect(page.getByTestId('placeholder-label')).toHaveCount(entry.kittenWarnings[i]!.warnings.length > 0 ? 1 : 0);
    await page.getByTestId('btn-focus-cancel').click();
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
  // 育兒房無 Rive 舞台（SPEC-ADOPT-01 §3.3）：選取只改本地狀態，不觸發 flow
  await page.getByTestId(`litter-cat-${target}`).click();
  await expect(page.getByTestId(`litter-avatar-${target}`)).toHaveAttribute('data-selected', 'true');
  if (entry.kittenWarnings[target]!.warnings.length > 0) await expect(page.getByTestId('placeholder-label')).toBeVisible();
  else await expect(page.getByTestId('placeholder-label')).toHaveCount(0);
  expect((await vs(page, (api) => api.getStageStats())).live).toBe(0);
  await page.getByTestId('btn-focus-cancel').click();

  watch.step = 'switch';
  // 切換同胎其他小貓（本地選取；中央檢視卡跟著單擊的貓）
  const other = target === 0 ? 1 : 0;
  if (entry.litter.litterSize > 1) {
    await page.getByTestId(`litter-cat-${other}`).click();
    await expect(page.getByTestId(`litter-avatar-${other}`)).toHaveAttribute('data-selected', 'true');
    await expect(page.getByTestId('litter-info')).toHaveAttribute('data-kitten-id', entry.litter.kittens[other]!.kittenId);
    await page.getByTestId('btn-focus-cancel').click();
  }
  await page.getByTestId(`litter-cat-${target}`).click();
  await expect(page.getByTestId('litter-info')).toHaveAttribute('data-kitten-id', entry.litter.kittens[target]!.kittenId);
  // 「♡ 選這隻」選定後才出現「帶牠回家 →」
  await page.getByTestId('btn-focus-pick').click();
  await expect(page.getByTestId(`litter-pick-check-${target}`)).toBeVisible();

  watch.step = 'naming';
  // 命名彈窗：非法名稱顯示錯誤、合法名稱 trim 後領養
  await page.getByTestId('btn-adopt').click();
  await expect(page.getByTestId('naming-modal')).toBeVisible();
  expect((await vs(page, (api) => api.getStageStats())).live).toBe(0);
  await page.getByTestId('name-input').fill('   ');
  await page.getByTestId('btn-confirm-name').click();
  await expect(page.getByTestId('name-error')).toBeVisible();
  await expect(page.getByTestId('adopted-card')).toHaveCount(0);
  await page.getByTestId('name-input').fill('  小黑糖  ');
  await page.getByTestId('btn-confirm-name').click();
  await passAdoptedCard(page);

  watch.step = 'home';
  // Home：只播 idle
  await expect(page.getByTestId('screen-home')).toBeVisible();
  // 不顯示標題列（#380）：頁面名稱仍讀得到、狀態列在最上方、重置在最下方；名字在展開面板。
  await expect(page.getByRole('heading', { level: 1, name: '我的貓家' })).toHaveCount(1);
  await expect(page.locator('.topbar')).toHaveCount(0);
  const barBox = (await page.getByTestId('home-status').boundingBox())!;
  expect(barBox.y + barBox.height).toBeLessThanOrEqual((await page.getByTestId('home-stage').boundingBox())!.y);
  expect((await page.getByTestId('btn-reset').boundingBox())!.y).toBeGreaterThan((await page.getByTestId('home-toolbar').boundingBox())!.y);
  // 窄畫面、字級 1.3 倍、大積分：長條至少 24px、列高不變、不水平捲動、重置按鈕不折行。
  const viewport = page.viewportSize()!;
  for (const width of [320, 360]) {
    await page.setViewportSize({ width, height: viewport.height });
    for (const scale of [1, 1.3]) {
      const layout = await page.evaluate((scale) => {
        const bar = document.querySelector<HTMLElement>('[data-testid="home-status"]')!;
        const reset = document.querySelector<HTMLElement>('[data-testid="btn-reset"]')!;
        const scaled = [bar, reset];
        const sizes = scaled.map((el) => parseFloat(getComputedStyle(el).fontSize));
        scaled.forEach((el, i) => (el.style.fontSize = `${sizes[i]! * scale}px`));
        const coins = [...bar.childNodes].find((n) => n.nodeType === Node.TEXT_NODE)!;
        const before = coins.textContent;
        coins.textContent = '999999';
        const range = document.createRange();
        range.selectNodeContents(reset);
        const result = {
          tracks: [...bar.querySelectorAll('.home-status-track')].map((el) => el.getBoundingClientRect().width),
          height: bar.getBoundingClientRect().height,
          overflow: Math.max(document.documentElement.scrollWidth - document.documentElement.clientWidth, bar.scrollWidth - bar.clientWidth),
          resetLines: new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size,
        };
        coins.textContent = before;
        scaled.forEach((el) => (el.style.fontSize = ''));
        return result;
      }, scale);
      expect(layout.tracks).toHaveLength(4);
      for (const track of layout.tracks) expect(track).toBeGreaterThanOrEqual(24);
      expect(layout.height).toBe(44);
      expect(layout.overflow).toBeLessThanOrEqual(0);
      expect(layout.resetLines).toBe(1);
    }
  }
  await page.setViewportSize(viewport);
  await page.getByTestId('home-status').click();
  await expect(page.getByTestId('adopted-name')).toHaveText('小黑糖');
  await page.getByTestId('home-status').click();
  await expect(page.getByTestId('home-status-panel')).toHaveCount(0);
  expect(await waitStageSettled(page)).toBe('ready');
  const home = await vs(page, (api) => ({ flow: api.getFlowState(), stage: api.getStage(), stats: api.getStageStats() }));
  expect(home.flow.step).toBe('ADOPTED');
  expect(home.flow.adopted!.homeAnimation).toBe('idle');
  expect(home.stage!.isIdle).toBe(true);
  expect(home.stage!.kittenId).toBe(entry.litter.kittens[target]!.kittenId);
  expect(home.stage!.slotStatuses.length).toBe(53);
  expect(home.stage!.slotStatuses.every((s) => s.status === 'loaded')).toBe(true);
  expect(home.stage!.contractOk).toBe(true);
  expect(home.stage!.artboard).toBe('ShinuanCatRoot');
  expect(home.stage!.stateMachineFound).toBe(true);
  expect(home.stage!.runtimeVersion).toBe('2.52.0');
  expect(home.stage!.coreAnimIndex).toBe(0);
  expect(home.stats.live).toBe(1);
  evidence['homeStage'] = home.stage;
  await page.waitForTimeout(3000);
  expect((await vs(page, (api) => api.getStage()))!.coreAnimIndex).toBe(0);

  watch.step = 'reset';
  // 重置：回到「拾起你我緣分」（預載預設配對）、Rive 實例全部釋放
  await page.getByTestId('btn-reset').click();
  await page.getByTestId('reset-confirm-confirm').click();
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
  const afterReset = await vs(page, (api) => ({ flow: api.getFlowState(), stats: api.getStageStats(), log: api.getComposeLog().length }));
  expect(afterReset.flow.step).toBe('CONFIRM_PAIRING');
  expect(afterReset.flow.litter).toBeNull();
  expect(afterReset.stats.live).toBe(0);
  expect(afterReset.log).toBe(0);

  watch.step = 'reproduce';
  // 重現：同樣操作得到同一胎
  await pickPairAndConfirm(page);
  await selectSeed(page, 'vs-core-001');
  await birthAndWaitCards(page);
  for (let i = 0; i < entry.litter.litterSize; i++) {
    await expect(page.getByTestId(`litter-cat-${i}`)).toHaveAttribute('data-kitten-id', entry.litter.kittens[i]!.kittenId);
  }
  expect((await vs(page, (api) => api.getFlowState())).litter!.litterSeed).toBe('vs-core-001');

  // 中途重置（非 ADOPTED 步驟）亦回到起點
  await page.getByTestId('btn-reset').click();
  await page.getByTestId('reset-confirm-confirm').click();
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();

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

test('清除資料重來要先確認（首頁）：取消與 Esc 不動資料，確認後回到起點', async ({ page }) => {
  await adoptToHome(page);
  const dialog = page.getByTestId('reset-confirm');
  const petId = (): Promise<string | null> =>
    page.evaluate((key) => {
      const text = localStorage.getItem(key);
      return text === null ? null : (JSON.parse(text).gameState.pet.id as string);
    }, ADOPTED_STORAGE_KEY);
  const before = await petId();
  expect(before).not.toBeNull();

  await page.getByTestId('btn-reset').scrollIntoViewIfNeeded();
  await page.getByTestId('btn-reset').click();
  await expect(dialog).toBeInViewport({ ratio: 1 });
  await expect(page.getByTestId('reset-confirm-cancel')).toBeFocused();
  await expect(page.getByTestId('reset-confirm-message')).toHaveText('要清除所有資料、重新開始嗎？目前的貓和紀錄都會消失，無法復原。');
  await expect(page.getByTestId('reset-confirm-cancel')).toHaveClass(/btn-primary/);
  await expect(page.getByTestId('reset-confirm-confirm')).toHaveClass(/btn-secondary/);
  await expect(page.getByTestId('btn-reset')).toBeEnabled();
  expect((await vs(page, (api) => api.getStageStats())).live).toBe(1);
  await page.screenshot({ path: evidencePath('reset-confirm', 'home.png') });
  await page.getByTestId('reset-confirm-cancel').click();
  await expect(dialog).toHaveCount(0);
  expect(await petId()).toBe(before);

  await page.getByTestId('btn-reset').click();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId('screen-home')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  expect(await petId()).toBe(before);

  await page.getByTestId('btn-reset').click();
  await page.getByTestId('reset-confirm-confirm').dblclick();
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  expect(await petId()).toBeNull();
});

test('清除資料重來要先確認（一般頁面）：標題列入口，捲到底也看得到視窗', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
  await pickPairAndConfirm(page);
  await birthAndWaitCards(page);
  const dialog = page.getByTestId('reset-confirm');
  // 矮視窗讓頁面可捲動
  await page.setViewportSize({ width: 390, height: 480 });
  await page.getByTestId('btn-reset').click();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(dialog).toBeInViewport({ ratio: 1 });
  await page.getByTestId('reset-confirm-cancel').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId('screen-litter-room')).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('screen-litter-room')).toBeVisible();

  await page.getByTestId('btn-reset').click();
  await page.getByTestId('reset-confirm-confirm').click();
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
  await expect(dialog).toHaveCount(0);
});
