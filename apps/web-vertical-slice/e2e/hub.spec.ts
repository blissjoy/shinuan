/**
 * #232 PR-2：SCR-ADOPT-01「拾起你我緣分」配對中控台（Web）。
 * 涵蓋：預載預設配對、3 實心＋2 虛線預覽格、換貓重算、放棄重抽保留父母、重開未領養胎直導 LITTER_RESULT、無「怎麼挑爸媽？」、字型。
 */
import { expect, test } from '@playwright/test';
import { ConsoleWatch, FATHER, MOTHER, birthAndWaitCards, openParents, pickPairAndConfirm } from './helpers';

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
  await expect(page.getByTestId('free-badge')).toContainText('今日免費 3/3 胎');
  await expect(page.getByTestId('btn-birth')).toContainText('迎接一胎小貓');
  watch.assertClean();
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
  await expect(page.getByTestId('parent-picker')).toHaveAttribute('data-gender', 'male');
  await page.getByTestId('btn-picker-cancel').click();
  await expect(page.getByTestId('hub-father-card')).toHaveAttribute('data-parent-id', before ?? '');

  await pickPairAndConfirm(page);
  await page.getByTestId('hub-father-card').click();
  await page
    .getByTestId('parent-picker')
    .locator(`[data-testid^="parent-card-"]:not([data-testid="parent-card-${FATHER}"]):not([disabled])`)
    .first()
    .click();
  await expect(page.getByTestId('parent-picker')).toHaveCount(0);
  await expect(page.getByTestId('hub-father-card')).not.toHaveAttribute('data-parent-id', FATHER);
  await expect(page.getByTestId('hub-mother-card')).toHaveAttribute('data-parent-id', MOTHER);
  await expect(page.locator('[data-slot-kind="coat"]')).toHaveCount(3);
  watch.assertClean();
});

test('放棄重抽保留父母；重開頁面（未領養胎）進入中控台直導 LITTER_RESULT', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await openParents(page);
  await pickPairAndConfirm(page);
  await birthAndWaitCards(page);
  await page.getByTestId('btn-redraw').click();
  await page.getByTestId('abandon-confirm-confirm').click();
  await expect(page.getByTestId('screen-litter')).toBeVisible();
  await page.getByTestId('btn-back-to-pairing').click();
  await expect(page.getByTestId('hub-father-card')).toHaveAttribute('data-parent-id', FATHER);
  await expect(page.getByTestId('hub-mother-card')).toHaveAttribute('data-parent-id', MOTHER);

  await page.reload();
  await expect(page.getByTestId('screen-entry')).toBeVisible();
  await page.getByTestId('btn-start').click();
  await expect(page.getByTestId('screen-litter')).toBeVisible();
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
