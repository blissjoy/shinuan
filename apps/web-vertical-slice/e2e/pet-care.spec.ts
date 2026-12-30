/** #338：網頁接上共用養成流程——重新整理不洗進度、兩個分頁不互相覆蓋、危急表情、深夜自己睡、較新存檔鎖定。 */
import { expect, test, type Page } from '@playwright/test';
import { ADOPTED_STORAGE_KEY, ConsoleWatch, adoptToHome, petByKeyboard, readVm, startAtHour, vs, waitStageSettled } from './helpers';

interface Pet {
  readonly id: string;
  readonly health: number;
  readonly lastSimulatedAt: number;
  readonly needs: Readonly<Record<string, number>>;
  readonly memories: { readonly totalPlays: number };
}
interface Snapshot {
  readonly state: { readonly pet: Pet };
  readonly display: { readonly isHealthCritical: boolean; readonly isSleeping: boolean };
}
const snapshot = (page: Page): Promise<Snapshot> => vs(page, (api) => (api as unknown as { getGameSnapshot(): Snapshot }).getGameSnapshot());
const hunger = async (page: Page): Promise<number> => (await snapshot(page)).state.pet.needs['hunger']!;
const settled = async (page: Page): Promise<void> => {
  await expect(page.getByTestId('screen-home')).toBeVisible();
  expect(await waitStageSettled(page)).toBe('ready');
};

/** 改寫存檔後重新整理（只動測試指定的欄位）。 */
async function reloadWith(page: Page, patch: { health?: number; hunger?: number; saveVersion?: number }): Promise<void> {
  await page.evaluate(
    ([key, p]) => {
      const save = JSON.parse(localStorage.getItem(key)!);
      if (p.health !== undefined) save.gameState.pet.health = p.health;
      if (p.hunger !== undefined) save.gameState.pet.needs.hunger = p.hunger;
      if (p.saveVersion !== undefined) save.adoptedSaveVersion = p.saveVersion;
      localStorage.setItem(key, JSON.stringify(save));
    },
    [ADOPTED_STORAGE_KEY, patch] as const,
  );
  await page.reload();
  await settled(page);
}

test('照顧結果會保存；重新整理、進出商店都不洗掉', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await startAtHour(page, 12);
  await adoptToHome(page);
  const status = page.getByTestId('home-status');
  await expect(status).toHaveAccessibleName(/^飽食 \d+.*、水分 \d+.*、心情 \d+.*、健康 \d+.*、積分 \d+$/);
  await expect(status).toHaveAttribute('aria-expanded', 'false');
  expect((await status.boundingBox())!.height).toBeGreaterThanOrEqual(48);
  await reloadWith(page, { hunger: 40 });
  expect(await hunger(page)).toBeCloseTo(40, 0);
  await page.getByTestId('btn-home-food').click();
  await page.getByTestId('btn-bowl-fill').click();
  await expect.poll(() => hunger(page)).toBeGreaterThan(45);
  const fed = await hunger(page);
  await page.getByTestId('nav-shop').click();
  await page.getByTestId('btn-back').click();
  await settled(page);
  expect(await hunger(page)).toBeCloseTo(fed, 0);
  await page.reload();
  await settled(page);
  expect(await hunger(page)).toBeCloseTo(fed, 0);
  watch.assertClean();
});

test('兩個分頁：另一頁的照顧會同步過來；另一頁清除資料後本頁回到領養', async ({ page, context }) => {
  await startAtHour(page, 12);
  await adoptToHome(page);
  await reloadWith(page, { hunger: 40 });
  const other = await context.newPage();
  await startAtHour(other, 12);
  await other.goto('/');
  await settled(other);
  await other.getByTestId('btn-home-food').click();
  await other.getByTestId('btn-bowl-fill').click();
  await expect.poll(() => hunger(other)).toBeGreaterThan(45);
  const fed = await hunger(other);
  await expect.poll(() => hunger(page)).toBeCloseTo(fed, 0);
  await page.bringToFront();
  await petByKeyboard(page);
  await expect.poll(async () => (await readVm(page))['coreAnimIndex']).toBe(5);
  const saved = await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).gameState.pet.needs.hunger as number, ADOPTED_STORAGE_KEY);
  expect(saved).toBeCloseTo(fed, 0);

  await other.bringToFront();
  await other.getByTestId('btn-home-settings').click();
  await other.getByTestId('btn-reset').click();
  await other.getByTestId('reset-confirm-confirm').click();
  await expect(other.getByTestId('screen-adopt-hub')).toBeVisible();
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
  expect(await page.evaluate((key) => localStorage.getItem(key), ADOPTED_STORAGE_KEY)).toBeNull();
});

test('清除資料確認視窗：Tab 只在視窗內循環，關閉後恢復正常', async ({ page }) => {
  await adoptToHome(page);
  await page.getByTestId('btn-home-settings').click();
  await page.getByTestId('btn-reset').click();
  await expect(page.getByTestId('home-settings-panel')).toHaveCount(0);
  const cancel = page.getByTestId('reset-confirm-cancel');
  const confirm = page.getByTestId('reset-confirm-confirm');
  await expect(cancel).toBeFocused();
  for (const key of ['Tab', 'Shift+Tab'] as const) {
    await page.keyboard.press(key);
    await expect(confirm).toBeFocused();
    await page.keyboard.press(key);
    await expect(cancel).toBeFocused();
  }
  await page.evaluate(() => (document.activeElement as HTMLElement).blur());
  await page.keyboard.press('Tab');
  await expect(confirm).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(cancel).toHaveCount(0);
  await page.getByTestId('btn-home-food').focus();
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('btn-home-food')).not.toBeFocused();
});

test('健康危急：舞台旗標與表情跟著 Game Core；恢復後解除', async ({ page }) => {
  await startAtHour(page, 12);
  await adoptToHome(page);
  expect((await readVm(page))['isHealthCritical']).toBe(false);
  await reloadWith(page, { health: 35, hunger: 20 }); // 夠餓，放飼料後會自己吃；健康低於 30 時求助提醒優先，不播吃飯
  expect((await snapshot(page)).display.isHealthCritical).toBe(true);
  await expect.poll(async () => (await readVm(page))['isHealthCritical']).toBe(true);
  // 危急時摸摸、吃飯都不會把旗標洗掉。
  const feed = async () => {
    await page.getByTestId('btn-home-food').click();
    await page.getByTestId('btn-bowl-fill').click();
  };
  for (const [act, core] of [[() => petByKeyboard(page), 5], [feed, 4]] as const) {
    await act();
    await expect.poll(async () => (await readVm(page))['coreAnimIndex']).toBe(core);
    expect((await readVm(page))['isHealthCritical']).toBe(true);
    await expect.poll(async () => (await readVm(page))['coreAnimIndex'], { timeout: 30_000 }).not.toBe(core);
  }
  // 進出商店會重建舞台，旗標須重送。
  await page.getByTestId('nav-shop').click();
  await page.getByTestId('btn-back').click();
  await settled(page);
  await expect.poll(async () => (await readVm(page))['isHealthCritical']).toBe(true);
  await reloadWith(page, { health: 100 });
  await expect.poll(async () => (await readVm(page))['isHealthCritical']).toBe(false);
});

test('深夜：貓自己睡著，畫面換成夜間；點玩具球會滾、不擋下也不馬上玩，摸牠仍有反應', async ({ page }) => {
  await startAtHour(page, 2);
  await adoptToHome(page);
  await expect(page.getByTestId('home-bg')).toHaveAttribute('src', /cozy_night_empty/, { timeout: 90_000 });
  expect(await readVm(page)).toMatchObject({ coreAnimIndex: 3, isSleeping: true });
  await expect(page.locator('.home-cue')).toHaveAttribute('src', /sleep_zzz/);
  const plays = async () => (await snapshot(page)).state.pet.memories.totalPlays;
  const before = await plays();
  // 會不會醒來由機率決定；不論結果，球都會滾、不提示先叫醒，也不會還沒醒就先玩。
  await page.emulateMedia({ reducedMotion: 'no-preference' }); // 測試設定預設「減少動態」，球不會滾
  const ballX = async () => (await page.getByTestId('home-prop-toy_ball_yarn').locator('img').first().boundingBox())!.x;
  const ballHome = await ballX();
  await page.getByTestId('btn-toy_ball_yarn').click();
  await expect.poll(async () => Math.abs((await ballX()) - ballHome), { intervals: [50] }).toBeGreaterThan(10);
  await expect(page.getByText('睡覺中，先叫醒牠')).toHaveCount(0);
  expect(await plays()).toBe(before);
  await petByKeyboard(page);
  await expect.poll(async () => (await readVm(page))['coreAnimIndex']).toBe(5);
});

test('較新版本的存檔：顯示提示、停用互動、不改寫', async ({ page }) => {
  await startAtHour(page, 12);
  await adoptToHome(page);
  await reloadWith(page, { saveVersion: 99 });
  await expect(page.getByTestId('home-notice')).toBeVisible();
  for (const id of ['cat', 'food', 'water', 'toy']) await expect(page.getByTestId(`btn-home-${id}`)).toBeDisabled();
  // 照顧停用時，齒輪與重置仍可用（D-UP-10）；先確認，取消就不動存檔。
  await page.getByTestId('btn-home-settings').click();
  await page.getByTestId('btn-reset').click();
  await page.getByTestId('reset-confirm-cancel').click();
  expect(await page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).adoptedSaveVersion as number, ADOPTED_STORAGE_KEY)).toBe(99);
});
