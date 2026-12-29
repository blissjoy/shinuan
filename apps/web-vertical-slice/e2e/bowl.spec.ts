/** #350：碗裡的東西會被貓吃掉、會變舊；不新鮮就不吃；背包食物倒掉前先確認。 */
import { expect, test, type Page } from '@playwright/test';
import { ADOPTED_STORAGE_KEY, adoptToHome, readVm, startAtHour, waitStageSettled } from './helpers';

const HOUR = 3_600_000;
interface Patch {
  readonly hunger?: number;
  readonly hydration?: number;
  /** 食物碗；`ageHours` 為放了多久。 */
  readonly food?: { readonly itemId: string; readonly servings: number; readonly ageHours: number };
}
/** 改寫存檔後重新整理。 */
async function reloadWith(page: Page, patch: Patch): Promise<void> {
  await page.evaluate(
    ([key, p, hour]) => {
      const save = JSON.parse(localStorage.getItem(key)!);
      const pet = save.gameState.pet;
      if (p.hunger !== undefined) pet.needs.hunger = p.hunger;
      if (p.hydration !== undefined) pet.needs.hydration = p.hydration;
      if (p.food !== undefined) pet.foodBowl = { itemId: p.food.itemId, servings: p.food.servings, placedAt: pet.lastSimulatedAt - p.food.ageHours * hour };
      localStorage.setItem(key, JSON.stringify(save));
    },
    [ADOPTED_STORAGE_KEY, patch, HOUR] as const,
  );
  await page.reload();
  await expect(page.getByTestId('screen-home')).toBeVisible();
  expect(await waitStageSettled(page)).toBe('ready');
}

test('餓了放飼料：貓低頭吃、碗裡少一份；重新整理後碗還在', async ({ page }, info) => {
  await startAtHour(page, 12);
  await adoptToHome(page);
  await reloadWith(page, { hunger: 45, hydration: 90 });
  await page.getByTestId('btn-home-food').click();
  await page.getByTestId('btn-bowl-fill').click();
  await expect.poll(async () => (await readVm(page))['coreAnimIndex'], { intervals: [50] }).toBe(4);
  await page.screenshot({ path: info.outputPath('eating.png') });
  await page.getByTestId('btn-food_bowl').click();
  await expect(page.getByTestId('bowl-panel')).toHaveText('飼料・還很新鮮'); // 只寫新鮮度，不寫剩餘份數
  await expect(page.getByTestId('home-prop-food_bowl')).toHaveAttribute('data-image', 'food_bowl__half');
  await page.reload();
  expect(await waitStageSettled(page)).toBe('ready');
  await expect(page.getByTestId('home-prop-food_bowl')).toHaveAttribute('data-image', 'food_bowl__half');
});

test('不新鮮：碗變暗、說明改變；太舊時貓聞一聞不吃', async ({ page }, info) => {
  await startAtHour(page, 12);
  await adoptToHome(page);
  const bowl = page.getByTestId('home-prop-food_bowl');
  const levels = ['stale', 'spoiled'] as const;
  for (const [i, ageHours] of [15, 40].entries()) {
    await reloadWith(page, { hunger: ageHours === 40 ? 45 : 100, hydration: 100, food: { itemId: 'free_basic_kibble', servings: 3, ageHours } });
    await expect(bowl).toHaveAttribute('data-freshness', levels[i]!);
    await expect(bowl.locator('.home-shadow')).toHaveCount(1);
    await page.getByTestId('btn-food_bowl').click();
    await expect(page.getByTestId('bowl-panel')).toContainText(i === 0 ? '不太新鮮了' : '該換新的了');
    await page.screenshot({ path: info.outputPath(levels[i] + '.png') });
  }
  await expect(page.getByTestId('home-feedback')).toHaveText('聞一聞，不想吃 💦', { timeout: 40_000 });
  await expect(page.locator('.home-cue')).toHaveAttribute('src', /icon_sweat/);
  await expect(bowl).toHaveAttribute('data-image', 'food_bowl__full');
});
