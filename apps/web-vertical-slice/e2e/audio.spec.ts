/** 聲音單音 B（D-HL-23）：齒輪開關、第一次點擊後才播、分頁隱藏時暫停。需要音檔的案例在音檔入庫前略過。 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { ConsoleWatch, REPO_ROOT, adoptToHome, birthAndWaitCards, startAtHour, waitStageSettled } from './helpers';

const HAS_FILES = ['bgm_home_warm_day.ogg', 'sfx_pour_water.ogg'].every((f) => existsSync(join(REPO_ROOT, 'assets', 'audio', f)));

/** 記下每次播放呼叫與用到的音訊元素（它們不在 DOM 裡）。 */
async function spyAudio(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const spy = { calls: [] as string[], elements: new Set<HTMLMediaElement>() };
    (window as unknown as { __audio: typeof spy }).__audio = spy;
    const play = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function (this: HTMLMediaElement) {
      spy.calls.push(this.src);
      spy.elements.add(this);
      return play.call(this);
    };
  });
}

const calls = (page: Page): Promise<string[]> => page.evaluate(() => (window as unknown as { __audio: { calls: string[] } }).__audio.calls);
/** 正在出聲的檔名。 */
const playing = (page: Page): Promise<string[]> =>
  page.evaluate(() => [...(window as unknown as { __audio: { elements: Set<HTMLMediaElement> } }).__audio.elements]
    .filter((e) => !e.paused).map((e) => e.src.replace(/^.*\/|\?.*$/g, '')));

async function setHidden(page: Page, hidden: boolean): Promise<void> {
  await page.evaluate((value) => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (value ? 'hidden' : 'visible') });
    document.dispatchEvent(new Event('visibilitychange'));
  }, hidden);
}

async function reloadHome(page: Page): Promise<void> {
  await page.reload();
  await expect(page.getByTestId('screen-home')).toBeVisible();
  expect(await waitStageSettled(page)).toBe('ready');
}

test('兩個開關預設開，切換後重新整理與重置都保留', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  await startAtHour(page, 12);
  await adoptToHome(page);
  const id = page.getByTestId.bind(page);
  const bgm = page.getByRole('switch', { name: '背景音樂' });
  const sfx = page.getByRole('switch', { name: '音效' });
  await id('btn-home-settings').click();
  await expect(bgm).toHaveText('背景音樂：開');
  await expect(sfx).toHaveText('音效：開');
  await bgm.click();
  await sfx.click();
  await expect(bgm).toHaveText('背景音樂：關');
  await expect(sfx).toHaveAttribute('aria-checked', 'false');

  await reloadHome(page);
  await id('btn-home-settings').click();
  await expect(bgm).toHaveAttribute('aria-checked', 'false');
  await expect(sfx).toHaveAttribute('aria-checked', 'false');

  await id('btn-reset').click();
  await id('reset-confirm-confirm').click();
  await expect(id('screen-adopt-hub')).toBeVisible();
  await birthAndWaitCards(page);
  await id('litter-cat-0').click();
  await id('btn-focus-pick').click();
  await id('name-input').fill('Nori');
  await id('btn-confirm-name').click();
  // 新手引導看過就不再出現，重置後也是。
  await id('adopted-card').click();
  await expect(id('adopted-card')).toHaveCount(0, { timeout: 20_000 });
  await expect(id('screen-home')).toBeVisible();
  await id('btn-home-settings').click();
  await expect(bgm).toHaveAttribute('aria-checked', 'false');
  await expect(sfx).toHaveAttribute('aria-checked', 'false');
  watch.assertClean();
});

test('第一次點擊後才播；開關立即生效；分頁隱藏時暫停', async ({ page }) => {
  test.skip(!HAS_FILES, 'assets/audio 尚未入庫');
  const watch = new ConsoleWatch(page);
  await startAtHour(page, 12);
  await spyAudio(page);
  await adoptToHome(page);
  await expect.poll(() => playing(page)).toEqual(['bgm_home_warm_day.ogg']);

  await reloadHome(page);
  // 開關讀完、配樂該播的時間都過了，仍要等到點擊。
  await page.waitForTimeout(1500);
  expect(await calls(page)).toEqual([]);
  await page.getByTestId('btn-home-settings').click();
  await expect.poll(() => playing(page)).toEqual(['bgm_home_warm_day.ogg']);

  const bgm = page.getByRole('switch', { name: '背景音樂' });
  await bgm.click();
  await expect.poll(() => playing(page)).toEqual([]);
  await bgm.click();
  await expect.poll(() => playing(page)).toEqual(['bgm_home_warm_day.ogg']);

  await setHidden(page, true);
  await expect.poll(() => playing(page)).toEqual([]);
  await setHidden(page, false);
  await expect.poll(() => playing(page)).toEqual(['bgm_home_warm_day.ogg']);

  // 倒水成功才有音效；關掉音效後不播。
  const waterCalls = async () => (await calls(page)).filter((src) => src.includes('sfx_pour_water')).length;
  await page.getByTestId('menu-backdrop').click({ position: { x: 5, y: 5 } });
  await page.getByTestId('btn-home-water').click();
  await page.getByTestId('btn-bowl-fill').click();
  await expect.poll(waterCalls).toBe(1);
  await page.getByTestId('btn-home-settings').click();
  await page.getByRole('switch', { name: '音效' }).click();
  await expect.poll(async () => (await playing(page)).filter((f) => f.startsWith('sfx_'))).toEqual([]);
  watch.assertClean();
});
