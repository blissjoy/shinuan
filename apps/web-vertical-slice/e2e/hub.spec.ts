/**
 * #232 PR-2：SCR-ADOPT-01「拾起你我緣分」配對中控台（Web）。
 * 涵蓋：預載預設配對、3 實心＋2 虛線預覽格、換貓重算、放棄重抽保留父母、重開未領養胎直導 LITTER_RESULT、無「怎麼挑爸媽？」、字型。
 */
import { expect, test } from '@playwright/test';
import { ConsoleWatch, FATHER, MOTHER, birthAndWaitCards, catRoomPickOther, litterBackToHub, litterRedrawSameParents, openParents, pickPairAndConfirm, vs } from './helpers';

test('進入中控台：預載預設推薦配對；5 格預覽＝3 實心＋2 虛線；父母卡與機率條就位', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  await expect(page.getByTestId('hub-father-card')).toHaveAttribute('data-parent-id', /.+/);
  await expect(page.getByTestId('hub-mother-card')).toHaveAttribute('data-parent-id', /.+/);
  await expect(page.locator('[data-testid^="hub-slot-"][data-slot-kind="coat"]')).toHaveCount(3);
  await expect(page.locator('[data-testid^="hub-slot-"][data-slot-kind="mystery"]')).toHaveCount(2);
  await expect(page.locator('.hub-slot.dashed')).toHaveCount(2);
  await expect(page.getByTestId('hub-bg')).toBeVisible();
  await expect(page.getByTestId('prob-likeFather')).toContainText('像爸爸色');
  await expect(page.getByTestId('prob-likeMother')).toContainText('像媽媽色');
  await expect(page.getByTestId('prob-surprise')).toContainText('驚喜新色');
  await expect(page.getByTestId('free-badge')).toContainText('今日 3/3 胎');
  await expect(page.getByTestId('btn-birth')).toContainText('迎接小寶貝');
  watch.assertClean();
});

test('D1 精修：爸媽身分標籤、單一標題與胎數膠囊、機率條在 5 格圓框之上、圓框正圓與柔霧', async ({ page }) => {
  await openParents(page);
  await expect(page.getByTestId('hub-father-role')).toHaveText('♂ 爸爸');
  await expect(page.getByTestId('hub-mother-role')).toHaveText('♀ 媽媽');
  // 「點此更換 ▾」提示已移除；↻ 圖示亦已移除，點整張父母卡即可更換（D-UP-03）
  await expect(page.getByTestId('hub-father-hint')).toHaveCount(0);
  await expect(page.getByTestId('hub-father-swap')).toHaveCount(0);
  await expect(page.getByTestId('hub-mother-swap')).toHaveCount(0);
  await expect(page.getByTestId('hub-prob-title')).toHaveText('寶寶預測');
  // 單一標題、單一胎數膠囊，且無第二行「今日剩餘」
  await expect(page.getByText('拾起你我緣分')).toHaveCount(1);
  await expect(page.getByTestId('free-badge')).toHaveCount(1);
  await expect(page.getByText('今日剩餘')).toHaveCount(0);
  await expect(page.getByText('今日免費')).toHaveCount(0);
  const badge = await page.getByTestId('free-badge').boundingBox();
  expect(badge!.height).toBeLessThanOrEqual(28);
  // 機率條位於 5 格圓框之上
  const bar = await page.getByTestId('prob-bar').boundingBox();
  const slots = await page.getByTestId('hub-slots').boundingBox();
  expect(bar!.y + bar!.height).toBeLessThanOrEqual(slots!.y);
  // 前 3 格正圓與柔霧
  for (const i of [0, 1, 2]) {
    const slot = page.getByTestId(`hub-slot-${i}`);
    await expect(slot).toHaveCSS('border-radius', '50%');
    await expect(slot).toHaveCSS('overflow', 'hidden');
    await expect(page.getByTestId(`hub-slot-frost-${i}`)).toHaveCount(1);
  }
  await expect(page.locator('.hub-slot.solid .hub-appearance-img').first()).toHaveCSS('filter', 'blur(4px)');
});

test('無「怎麼挑爸媽？」與 ico_12', async ({ page }) => {
  await openParents(page);
  await expect(page.getByText('怎麼挑爸媽？')).toHaveCount(0);
  await expect(page.locator('img[src*="ico_12"]')).toHaveCount(0);
});

test('換貓重算：取消保留原父母；選新爸爸後預覽重算並送 [BACK, SELECT_PARENTS]', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  const before = await page.getByTestId('hub-father-card').getAttribute('data-parent-id');
  await page.getByTestId('hub-father-card').click();
  await expect(page.getByTestId('screen-catroom')).toHaveAttribute('data-role', 'father');
  await page.getByTestId('catroom-back').click();
  await expect(page.getByTestId('hub-father-card')).toHaveAttribute('data-parent-id', before ?? '');

  await pickPairAndConfirm(page);
  await page.getByTestId('hub-father-card').click();
  await catRoomPickOther(page, FATHER);
  await expect(page.getByTestId('screen-catroom')).toHaveCount(0);
  await expect(page.getByTestId('hub-father-card')).not.toHaveAttribute('data-parent-id', FATHER);
  await expect(page.getByTestId('hub-mother-card')).toHaveAttribute('data-parent-id', MOTHER);
  await expect(page.locator('[data-slot-kind="coat"]')).toHaveCount(3);
  watch.assertClean();
});

test('放棄重抽保留父母；重開頁面（有待領養胎）直導育兒房 LITTER_RESULT', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  await pickPairAndConfirm(page);
  await birthAndWaitCards(page);
  await litterRedrawSameParents(page);
  await expect(page.getByTestId('screen-litter-room')).toBeVisible();
  // ←（未選定）→「要先離開育兒房嗎？」→「尋找下一段緣分」：放棄這胎回中控台並保留爸媽
  await litterBackToHub(page);
  await expect(page.getByTestId('hub-father-card')).toHaveAttribute('data-parent-id', FATHER);
  await expect(page.getByTestId('hub-mother-card')).toHaveAttribute('data-parent-id', MOTHER);

  // 再生一胎後重開頁面：有待領養胎直導育兒房（#232 D8-rev；PO 裁定 D4），仍為同一胎
  await birthAndWaitCards(page);
  const seed = (await vs(page, (api) => api.getFlowState())).litter!.litterSeed;
  await page.reload();
  await expect(page.getByTestId('screen-litter-room')).toBeVisible();
  await expect(page.getByTestId('screen-adopt-hub')).toHaveCount(0);
  expect((await vs(page, (api) => api.getFlowState())).litter!.litterSeed).toBe(seed);
  watch.assertClean();
});

test('字型：jf-openhuninn 載入、@font-face 含 font-display: swap', async ({ page }) => {
  await openParents(page);
  const info = await page.evaluate(async () => {
    await document.fonts.ready;
    const displays: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let rules: CSSRuleList;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      for (const rule of Array.from(rules)) {
        if (rule instanceof CSSFontFaceRule && rule.style.getPropertyValue('font-family').includes('jf-openhuninn')) {
          displays.push(rule.style.getPropertyValue('font-display'));
        }
      }
    }
    return { displays, loaded: document.fonts.check('16px jf-openhuninn') };
  });
  expect(info.displays.length).toBeGreaterThan(0);
  for (const d of info.displays) expect(d).toBe('swap');
  expect(info.loaded).toBe(true);
});
