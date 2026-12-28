/**
 * #202 交付項 2：暖暖育兒房 SCR-ADOPT-03 與命名彈窗 MOD-ADOPT-04（SPEC-ADOPT-01 §3.2／§3.3）。
 * E1 彩蛋以測試模式查詢參數 `vsEasterEgg=<calico|tortoiseshell>[:<序號>]` 注入顯示用副本（不改遊戲規則）。
 */
import { expect, test } from '@playwright/test';
import { ConsoleWatch, birthAndWaitCards, litterPickCat, openParents, pickPairAndConfirm, selectSeed, passAdoptedCard } from './helpers';

test('E1 彩蛋（三花）：橫幅、皇冠、粒子與資訊卡徽章；重複點選不再重播', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page, '?vsEasterEgg=calico:1');
  await pickPairAndConfirm(page);
  await selectSeed(page, 'vs-core-001');
  await birthAndWaitCards(page);

  // 預設選取第 0 隻（非彩蛋）：無橫幅、無粒子，但頭像列已標示彩蛋皇冠
  await expect(page.getByTestId('litter-egg-banner')).toHaveCount(0);
  await expect(page.getByTestId('vfx-egg-particles')).toHaveCount(0);
  await expect(page.getByTestId('litter-avatar-crown-1')).toBeVisible();
  await expect(page.getByTestId('litter-avatar-1')).toHaveAttribute('data-easter-egg', 'true');
  await expect(page.getByTestId('litter-avatar-0')).toHaveAttribute('data-easter-egg', 'false');

  // 首次點選彩蛋貓：祝賀橫幅＋粒子＋資訊卡「招財彩蛋」
  // （常駐資訊卡已移除：單擊房內貓開中央檢視卡，徽章在檢視卡內）
  await page.getByTestId('litter-cat-1').click();
  await expect(page.getByTestId('litter-egg-banner')).toHaveText(/幸運彩蛋！極罕見的招財公三花誕生了！/);
  await expect(page.getByTestId('vfx-egg-particles')).toHaveCount(1);
  await expect(page.getByTestId('litter-info-egg')).toBeVisible();
  await page.getByTestId('btn-focus-cancel').click();

  // 切到別隻再點回同一隻：不重播橫幅與粒子（檢視卡徽章仍在）
  await page.getByTestId('litter-avatar-0').click();
  await expect(page.getByTestId('litter-egg-banner')).toHaveCount(0);
  await page.getByTestId('litter-avatar-1').click();
  await expect(page.getByTestId('litter-egg-banner')).toHaveCount(0);
  await expect(page.getByTestId('vfx-egg-particles')).toHaveCount(0);
  await page.getByTestId('litter-cat-1').click();
  await expect(page.getByTestId('litter-info-egg')).toBeVisible();
  watch.assertClean();
});

test('E1 彩蛋（玳瑁）：文案為招財公玳瑁', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page, '?vsEasterEgg=tortoiseshell:0');
  await pickPairAndConfirm(page);
  await selectSeed(page, 'vs-core-001');
  await birthAndWaitCards(page);
  await expect(page.getByTestId('litter-egg-banner')).toHaveText(/幸運彩蛋！極罕見的招財公玳瑁誕生了！/);
  await expect(page.getByTestId('litter-avatar-crown-0')).toBeVisible();
  watch.assertClean();
});

test('無測試參數時不出現彩蛋；命名彈窗：空白與超長被擋、隨機取名、先再看看、確定領養', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  await pickPairAndConfirm(page);
  await selectSeed(page, 'vs-core-001');
  await birthAndWaitCards(page);
  // 無測試參數時彩蛋只來自真實基因：皇冠數必須等於基因帶彩蛋的頭像數（不依賴種子是否巧合出彩蛋）
  await expect(page.locator('[data-testid^="litter-avatar-crown-"]')).toHaveCount(
    await page.locator('[data-testid^="litter-avatar-"][data-easter-egg="true"]').count(),
  );

  // 未選定前沒有「帶牠回家 →」；單擊開檢視卡→「♡ 選這隻」選定後才出現
  await expect(page.getByTestId('btn-adopt')).toHaveCount(0);
  await litterPickCat(page, 0);
  await page.getByTestId('btn-adopt').click();
  await expect(page.getByTestId('naming-modal')).toBeVisible();
  await expect(page.getByTestId('sibling-notice')).toBeVisible();

  await page.getByTestId('name-input').fill('   ');
  await page.getByTestId('btn-confirm-name').click();
  await expect(page.getByTestId('name-error')).toBeVisible();
  await page.getByTestId('name-input').fill('一二三四五六七八九十一二三');
  await page.getByTestId('btn-confirm-name').click();
  await expect(page.getByTestId('name-error')).toBeVisible();
  await expect(page.getByTestId('naming-modal')).toBeVisible();

  await page.getByTestId('btn-random-name').click();
  expect((await page.getByTestId('name-input').inputValue()).trim().length).toBeGreaterThan(0);

  await page.getByTestId('btn-naming-back').click();
  await expect(page.getByTestId('naming-modal')).toHaveCount(0);
  await expect(page.getByTestId('screen-litter-room')).toBeVisible();

  await page.getByTestId('btn-adopt').click();
  await page.getByTestId('name-input').fill('奶茶');
  await page.getByTestId('btn-confirm-name').click();
  await passAdoptedCard(page);
  await expect(page.getByTestId('screen-home')).toBeVisible();
  watch.assertClean();
});

for (const width of [320, 360, 390]) {
  test(`命名彈窗：寬 ${width} 時卡片與所有按鈕完整可見、可點（#395）`, async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await openParents(page);
    await pickPairAndConfirm(page);
    await selectSeed(page, 'vs-core-001');
    await birthAndWaitCards(page);
    await litterPickCat(page, 0);
    await page.setViewportSize({ width, height: 844 });
    await page.getByTestId('btn-adopt').click();
    const modal = page.getByTestId('naming-modal');
    await expect(modal).toBeVisible();

    const outer = (await modal.boundingBox())!;
    expect(outer.x).toBeGreaterThanOrEqual(0);
    expect(outer.x + outer.width).toBeLessThanOrEqual(width);
    // 卡片內不得有橫向捲動，否則右側內容會被裁掉
    expect(await modal.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    for (const id of ['name-input', 'btn-random-name', 'btn-naming-back', 'btn-confirm-name']) {
      const el = page.getByTestId(id);
      const box = (await el.boundingBox())!;
      expect(box.x, id).toBeGreaterThanOrEqual(outer.x);
      expect(box.x + box.width, id).toBeLessThanOrEqual(outer.x + outer.width);
      expect(box.y, id).toBeGreaterThanOrEqual(outer.y);
      expect(box.y + box.height, id).toBeLessThanOrEqual(outer.y + outer.height);
      expect(await el.evaluate((node) => node.scrollWidth - node.clientWidth), id).toBeLessThanOrEqual(0);
    }
    // 名字欄要看得到完整的提示文字長度（7 字）
    expect((await page.getByTestId('name-input').boundingBox())!.width).toBeGreaterThanOrEqual(130);

    await page.getByTestId('btn-random-name').click();
    await expect(page.getByTestId('name-input')).not.toHaveValue('');
    await page.getByTestId('btn-confirm-name').click();
    await passAdoptedCard(page);
    await expect(page.getByTestId('screen-home')).toBeVisible();
    watch.assertClean();
  });
}

for (const [width, height] of [[320, 480], [320, 568], [320, 640], [320, 844], [360, 640], [390, 844], [480, 900], [900, 700]] as const) {
  test(`命名彈窗：${width}×${height} 出現錯誤訊息時，訊息與確定按鈕完整可見、可點（#395）`, async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await openParents(page);
    await pickPairAndConfirm(page);
    await selectSeed(page, 'vs-core-001');
    await birthAndWaitCards(page);
    await litterPickCat(page, 0);
    await page.setViewportSize({ width, height });
    await page.getByTestId('btn-adopt').click();
    const modal = page.getByTestId('naming-modal');
    await expect(modal).toBeVisible();

    for (const name of ['', '一二三四五六七八九十一二三']) {
      await page.getByTestId('name-input').fill(name);
      // 直接觸發點擊，不讓測試工具代為捲動，否則按鈕被裁也會通過
      await page.getByTestId('btn-confirm-name').evaluate((el: HTMLElement) => el.click());
      await expect(page.getByTestId('name-error')).toBeVisible();
      // 視窗放得下整張卡片時，標題也要同時看得到；放不下時至少看得到訊息與按鈕
      const ids = height >= 568 ? ['naming-title', 'name-error', 'btn-confirm-name'] : ['name-error', 'btn-confirm-name'];
      for (const id of ids) {
        // ratio 會扣掉卡片與房間裁掉的部分
        await expect(page.getByTestId(id), `${id}「${name}」`).toBeInViewport({ ratio: 0.99 });
      }
      // 真實滑鼠點在按鈕目前的位置（不捲動）：被其他元素遮住時收不到點擊
      const confirm = page.getByTestId('btn-confirm-name');
      await confirm.evaluate((el) => el.addEventListener('click', () => el.setAttribute('data-e2e-hit', '1'), { once: true }));
      const box = (await confirm.boundingBox())!;
      await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
      await expect(confirm, `點擊「${name}」`).toHaveAttribute('data-e2e-hit', '1');
      await confirm.evaluate((el) => el.removeAttribute('data-e2e-hit'));
      await expect(page.getByTestId('name-error')).toBeVisible();
      if (process.env['NAMING_SHOT_DIR']) await page.screenshot({ path: `${process.env['NAMING_SHOT_DIR']}/${width}x${height}-${name.length}.png` });
    }
    await page.getByTestId('name-input').fill('奶茶');
    await page.getByTestId('btn-confirm-name').click();
    await passAdoptedCard(page);
    await expect(page.getByTestId('screen-home')).toBeVisible();
    watch.assertClean();
  });
}

test('命名彈窗：錯誤訊息出現後旋轉或視窗變矮，按鈕或輸入中的名字欄仍看得到（#395）', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  await pickPairAndConfirm(page);
  await selectSeed(page, 'vs-core-001');
  await birthAndWaitCards(page);
  await litterPickCat(page, 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId('btn-adopt').click();
  const confirm = page.getByTestId('btn-confirm-name');
  const input = page.getByTestId('name-input');
  await confirm.click();
  await expect(page.getByTestId('name-error')).toBeVisible();

  for (const [width, height] of [[844, 390], [320, 480], [390, 844], [320, 640]] as const) {
    await page.setViewportSize({ width, height });
    for (const id of ['name-error', 'btn-confirm-name']) {
      await expect(page.getByTestId(id), `${width}×${height} ${id}`).toBeInViewport({ ratio: 0.99, timeout: 5_000 });
    }
  }

  // 輸入中（例如開鍵盤）視窗變矮：留住名字欄
  await input.evaluate((el: HTMLElement) => el.focus({ preventScroll: true }));
  for (const [width, height] of [[390, 420], [320, 320], [390, 844]] as const) {
    await page.setViewportSize({ width, height });
    await expect(input, `輸入中 ${width}×${height}`).toBeInViewport({ ratio: 0.99, timeout: 5_000 });
  }
  await input.fill('奶茶');
  await confirm.click();
  await passAdoptedCard(page);
  await expect(page.getByTestId('screen-home')).toBeVisible();
  watch.assertClean();
});

test('命名彈窗：視窗很矮時改正錯誤名字，正在操作的欄位不會捲出畫面（#395）', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  await pickPairAndConfirm(page);
  await selectSeed(page, 'vs-core-001');
  await birthAndWaitCards(page);
  await litterPickCat(page, 0);
  await page.getByTestId('btn-adopt').click();
  const input = page.getByTestId('name-input');
  for (const height of [250, 220, 200, 180]) {
    await page.setViewportSize({ width: 844, height: 390 });
    await input.fill('');
    await page.getByTestId('btn-confirm-name').click();
    await expect(page.getByTestId('name-error')).toBeVisible();
    await input.click();
    await page.setViewportSize({ width: 844, height });
    await expect(input, `變矮 ${height}`).toBeInViewport({ ratio: 0.95, timeout: 5_000 });
    // insertText 不會像 fill 那樣先把欄位捲進畫面；一次一字，涵蓋空白→正確→超長→正確
    for (const ch of '一二三四五六七八九十一二三') {
      await page.keyboard.insertText(ch);
      await expect(input, `${height} 輸入「${ch}」`).toBeInViewport({ ratio: 0.95, timeout: 2_000 });
    }
    await page.keyboard.press('Backspace');
    await expect(input, `${height} 刪字`).toBeInViewport({ ratio: 0.95, timeout: 2_000 });
  }
  watch.assertClean();
});

for (const [width, height] of [[390, 640], [320, 568], [844, 390]] as const) {
  test(`開關選爸媽的貓屋時停在頂端：${width}×${height}（#395）`, async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await page.setViewportSize({ width, height });
    await openParents(page);
    const toBottom = async (): Promise<void> => {
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    };
    const scrollY = (): Promise<number> => page.evaluate(() => window.scrollY);
    // 直接觸發點擊，不讓工具先捲動畫面
    const tap = (id: string): Promise<void> => page.getByTestId(id).dispatchEvent('click');
    for (const slot of ['father', 'mother'] as const) {
      await toBottom();
      await tap(`hub-${slot}-card`);
      await expect(page.getByTestId('catroom-back')).toBeVisible();
      expect(await scrollY(), `開啟 ${slot}`).toBe(0);
      await toBottom();
      await tap('catroom-back');
      await expect(page.getByTestId(`hub-${slot}-card`)).toBeVisible();
      expect(await scrollY(), `返回 ${slot}`).toBe(0);
    }
    watch.assertClean();
  });
}

for (const [width, height] of [[390, 640], [320, 568], [844, 390]] as const) {
  test(`完成命名進首頁時停在頂端：${width}×${height}（#395）`, async ({ page }) => {
    const watch = new ConsoleWatch(page);
    await openParents(page);
    await pickPairAndConfirm(page);
    await selectSeed(page, 'vs-core-001');
    await birthAndWaitCards(page);
    await litterPickCat(page, 0);
    await page.setViewportSize({ width, height });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    await page.getByTestId('btn-adopt').click();
    await page.getByTestId('name-input').fill('奶茶');
    await page.getByTestId('btn-confirm-name').click();
    await passAdoptedCard(page);
    await expect(page.getByTestId('screen-home')).toBeVisible();
    // 等首頁圖片載入、版面定案後再量
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    watch.assertClean();
  });
}
