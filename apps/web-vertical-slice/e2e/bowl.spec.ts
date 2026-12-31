/** #350：碗裡的東西會被貓吃掉、會變舊；不新鮮就不吃；背包食物倒掉前先確認。#416：貓砂盆的狀態、過久提示與清理。 */
import { expect, test, type Page } from '@playwright/test';
import { ADOPTED_STORAGE_KEY, adoptToHome, readVm, startAtHour, waitStageSettled } from './helpers';

const HOUR = 3_600_000;
interface Patch {
  readonly hunger?: number;
  readonly hydration?: number;
  /** 食物碗；`ageHours` 為放了多久。 */
  readonly food?: { readonly itemId: string; readonly servings: number; readonly ageHours: number };
  /** 貓砂盆；`ageHours` 為變髒多久。 */
  readonly litter?: { readonly pee: number; readonly poop: number; readonly ageHours: number };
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
      if (p.litter !== undefined) pet.litterBox = { pee: p.litter.pee, poop: p.litter.poop, dirtySince: pet.lastSimulatedAt - p.litter.ageHours * hour, bladder: 0, bowel: 0, pending: [] };
      localStorage.setItem(key, JSON.stringify(save));
    },
    [ADOPTED_STORAGE_KEY, patch, HOUR] as const,
  );
  await page.reload();
  await expect(page.getByTestId('screen-home')).toBeVisible();
  expect(await waitStageSettled(page)).toBe('ready');
}

test('餓了放飼料：貓低頭吃、碗裡變少；重新整理後碗還在', async ({ page }, info) => {
  await startAtHour(page, 12);
  await adoptToHome(page);
  // 50 → 75 → 100：三種食性都吃 2 份、剩 1 份，不受載入期間的少量衰退影響。
  await reloadWith(page, { hunger: 50, hydration: 90 });
  await page.getByTestId('btn-home-food').click();
  await page.getByTestId('btn-bowl-fill').click();
  await expect.poll(async () => (await readVm(page))['coreAnimIndex'], { intervals: [50] }).toBe(4);
  await page.screenshot({ path: info.outputPath('eating.png') });
  await page.getByTestId('btn-food_bowl').click();
  await expect(page.getByTestId('bowl-panel')).toHaveAccessibleName('飼料・還很新鮮');
  await expect(page.getByTestId('home-prop-food_bowl')).toHaveAttribute('data-image', 'food_bowl__half');
  await page.reload();
  expect(await waitStageSettled(page)).toBe('ready');
  await expect(page.getByTestId('home-prop-food_bowl')).toHaveAttribute('data-image', 'food_bowl__half');
});

test('不新鮮：飼料變色、冒臭味線、說明改變；太舊時貓聞一聞不吃', async ({ page }, info) => {
  await startAtHour(page, 12);
  await adoptToHome(page);
  const bowl = page.getByTestId('home-prop-food_bowl');
  const levels = ['stale', 'spoiled'] as const;
  for (const [i, ageHours] of [18, 40].entries()) {
    await reloadWith(page, { hunger: ageHours === 40 ? 45 : 100, hydration: 100, food: { itemId: 'free_basic_kibble', servings: 3, ageHours } });
    await expect(bowl).toHaveAttribute('data-freshness', levels[i]!);
    await expect(bowl.getByTestId('bowl-stale-food_bowl')).toHaveAttribute('data-stale', i === 0 ? 'dull' : 'spoiled');
    await expect(bowl.getByTestId('home-food-smell')).toBeVisible();
    await page.getByTestId('btn-food_bowl').click();
    await expect(page.getByTestId('bowl-panel')).toHaveAccessibleName(i === 0 ? '飼料・不太新鮮了' : '飼料・該換新的了');
    await page.screenshot({ path: info.outputPath(levels[i] + '.png') });
  }
  await expect(page.getByTestId('home-feedback')).toHaveText('聞一聞，不想吃 💦', { timeout: 40_000 });
  await expect(page.locator('.home-cue')).toHaveAttribute('src', /icon_sweat/);
  await expect(bowl).toHaveAttribute('data-image', 'food_bowl__full');
});

test('貓砂盆：髒了或乾淨都只有貓砂鏟；清完後過久的提示一併消失', async ({ page }, info) => {
  await startAtHour(page, 12);
  await adoptToHome(page);
  const box = page.getByTestId('home-litter-box');
  const button = page.getByTestId('btn-litter-box');
  const panel = page.getByTestId('litter-box-panel');
  const cue = page.getByTestId('litter-box-cue');
  const alert = page.getByTestId('alert-cue-litter_box');
  await expect(box).toHaveAttribute('data-level', 'clean');
  await expect(alert).toHaveCount(0);
  await expect(box.locator('img')).toHaveCount(4);
  // 用鍵盤開啟：貓擋在盆前面時，滑鼠會點到貓。
  await button.focus();
  await page.keyboard.press('Enter');
  await expect(panel).toHaveText('');
  await expect(panel.getByRole('button', { name: '清理' })).toHaveCount(1);
  await page.getByTestId('btn-litter-box-clean').click();
  await expect(page.getByTestId('home-feedback')).toHaveText('貓砂盆很乾淨');

  const cases = [
    { pee: 1, poop: 0, ageHours: 1, level: 'pee', overdue: false },
    { pee: 0, poop: 1, ageHours: 1, level: 'poop', overdue: false },
    { pee: 1, poop: 1, ageHours: 25, level: 'both', overdue: true },
  ];
  for (const { pee, poop, ageHours, level, overdue } of cases) {
    await reloadWith(page, { hunger: 100, hydration: 100, litter: { pee, poop, ageHours } });
    await expect(box).toHaveAttribute('data-level', level);
    await expect(cue).toHaveCount(overdue ? 1 : 0);
    await expect(alert).toHaveCount(overdue ? 0 : 1);
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(panel).toHaveText('');
    await expect(panel.getByRole('button', { name: '清理' })).toHaveCount(1);
    // 貓砂鏟取代提示符號，緊貼在盆的正上方。
    await expect(cue).toHaveCount(0);
    await expect(alert).toHaveCount(0);
    const [clean, tray] = [(await panel.boundingBox())!, (await button.boundingBox())!];
    expect(Math.abs(clean.x + clean.width / 2 - (tray.x + tray.width / 2))).toBeLessThan(tray.width / 4);
    expect(Math.abs(clean.y + clean.height - tray.y)).toBeLessThan(tray.height / 2);
    await page.screenshot({ path: info.outputPath(`litter-${level}.png`) });
  }
  // 貓砂鏟左右擺動時盆還是髒的，擺完才變乾淨。
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const during = await page.getByTestId('btn-litter-box-clean').evaluate(async (el) => {
    (el as HTMLElement).click();
    const angles = new Set<string>();
    const levels = new Set<string | undefined>();
    for (let i = 0; i < 40 && el.isConnected; i++) {
      await new Promise(requestAnimationFrame);
      if (!el.isConnected) break;
      angles.add(getComputedStyle(el.querySelector('img')!).transform);
      levels.add(document.querySelector<HTMLElement>('[data-testid="home-litter-box"]')!.dataset['level']);
    }
    return { angles: angles.size, levels: [...levels] };
  });
  expect(during.angles).toBeGreaterThan(3);
  expect(during.levels).toEqual(['both']);
  await expect(panel).toHaveCount(0);
  await expect(page.getByTestId('home-feedback')).toHaveText('貓砂盆清乾淨了');
  await expect(box).toHaveAttribute('data-level', 'clean');
  await expect(cue).toHaveCount(0);
  await expect(alert).toHaveCount(0);
});
