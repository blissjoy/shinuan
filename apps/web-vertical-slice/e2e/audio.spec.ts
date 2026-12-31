/** 聲音單音 B（D-HL-23）：齒輪開關、第一次點擊後才播、分頁隱藏時暫停。 */
import { expect, test, type Page } from '@playwright/test';
import { ADOPTED_STORAGE_KEY, ConsoleWatch, adoptToHome, birthAndWaitCards, callToPlay, petByKeyboard, setPlayful, startAtHour, waitStageSettled } from './helpers';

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
  const watch = new ConsoleWatch(page);
  await startAtHour(page, 12);
  await spyAudio(page);
  await adoptToHome(page);
  await expect.poll(() => playing(page)).toEqual(['bgm_home_warm_day__v01__r001.ogg']);

  await reloadHome(page);
  // 開關讀完、配樂該播的時間都過了，仍要等到點擊。
  await page.waitForTimeout(1500);
  expect(await calls(page)).toEqual([]);
  await page.getByTestId('btn-home-settings').click();
  await expect.poll(() => playing(page)).toEqual(['bgm_home_warm_day__v01__r001.ogg']);

  const bgm = page.getByRole('switch', { name: '背景音樂' });
  await bgm.click();
  await expect.poll(() => playing(page)).toEqual([]);
  await bgm.click();
  await expect.poll(() => playing(page)).toEqual(['bgm_home_warm_day__v01__r001.ogg']);

  await setHidden(page, true);
  await expect.poll(() => playing(page)).toEqual([]);
  await setHidden(page, false);
  await expect.poll(() => playing(page)).toEqual(['bgm_home_warm_day__v01__r001.ogg']);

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

test('貓叫：領養完成、摸貓輪流、玩耍、餓了等吃、心情低時抗議與生氣；待機與關掉音效時不叫', async ({ page }) => {
  test.setTimeout(240_000);
  const watch = new ConsoleWatch(page);
  await startAtHour(page, 12);
  await spyAudio(page);
  const id = page.getByTestId.bind(page);
  /** 播過的貓叫（不含貓門聲）。 */
  const cats = async (): Promise<string[]> =>
    (await calls(page)).flatMap((src) => /sfx_cat_(?!door)(\w+?)__/.exec(src)?.[1] ?? []);
  const pet = async (): Promise<void> => {
    await petByKeyboard(page);
    await page.waitForTimeout(2500); // 摸頭動作與冷卻都過了
  };
  const setNeeds = async (needs: Record<string, number>): Promise<void> => {
    await page.evaluate(([key, patch]) => {
      const save = JSON.parse(localStorage.getItem(key)!);
      Object.assign(save.gameState.pet.needs, patch);
      localStorage.setItem(key, JSON.stringify(save));
    }, [ADOPTED_STORAGE_KEY, needs] as const);
    await reloadHome(page);
  };

  await adoptToHome(page);
  expect(await cats()).toEqual(['happy_meow']);

  await setPlayful(page);
  await page.getByTestId('btn-home-settings').click();
  await page.getByTestId('menu-backdrop').click({ position: { x: 5, y: 5 } });
  await page.waitForTimeout(8000);
  expect(await cats()).toEqual([]);
  await pet();
  await pet();
  expect(await cats()).toEqual(['happy_meow', 'content_purr']);

  await callToPlay(page, () => id('btn-toy_ball_yarn').click());
  await expect.poll(async () => (await cats()).at(-1)).toBe('play_invite');

  await setNeeds({ hunger: 40, mood: 30 });
  await id('btn-home-food').click();
  await id('btn-bowl-fill').click();
  await expect.poll(cats).toEqual(['food_anticipation']);
  await setNeeds({ hunger: 100, mood: 30 });
  await pet();
  expect(await cats()).toEqual(['protest']);
  await setNeeds({ mood: 10 });
  await pet();
  expect(await cats()).toEqual(['angry']);

  await id('btn-home-settings').click();
  await page.getByRole('switch', { name: '音效' }).click();
  await id('menu-backdrop').click({ position: { x: 5, y: 5 } });
  await pet();
  expect(await cats()).toEqual(['angry']);
  watch.assertClean();
});
