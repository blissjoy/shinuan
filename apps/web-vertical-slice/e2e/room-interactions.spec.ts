import { expect, test } from '@playwright/test';
import { adoptToHome, readVm, startAtHour } from './helpers';

/** 時間與時區（`playwright.config.ts`）固定時，Game Core 的隨機種子與決策也固定：此刻的姿勢一定是站立。 */
const STANDING_AT = new Date('2027-03-01T12:00:00+08:00');

test('站著時視線跟著滑鼠，離開後放開', async ({ page }) => {
  await page.clock.setFixedTime(STANDING_AT);
  await adoptToHome(page);
  const canvas = page.locator('.stage-canvas');
  await expect.poll(async () => await readVm(page)).toMatchObject({ coreAnimIndex: 0, localMotionIndex: 0, isSleeping: false });
  for (const leave of ['pointercancel', 'pointerout'] as const) {
    await canvas.evaluate((el) => {
      const b = el.getBoundingClientRect();
      for (let i = 0; i < 80; i++) el.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true, pointerType: 'mouse', clientX: b.left + b.width * i / 100, clientY: b.top + b.height / 4,
      }));
    });
    expect((await readVm(page))['lookX']).toBeCloseTo(0.58, 1);
    await canvas.dispatchEvent(leave, { pointerType: 'mouse' });
    expect((await readVm(page))['lookX']).toBe(0);
  }
  expect(await readVm(page)).toMatchObject({ coreAnimIndex: 0, isSleeping: false });
});

test('room touch, food, water and sleep cues', async ({ page }, info) => {
  const id = (value: string) => page.getByTestId(value);
  await startAtHour(page, 12);
  await adoptToHome(page);
  const canvas = page.locator('.stage-canvas');
  const box = (await canvas.boundingBox())!;
  const read = () => readVm(page);
  const move = async () => canvas.evaluate(el => {
    const b = el.getBoundingClientRect();
    for (let i = 0; i < 80; i++) el.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true, pointerType: 'mouse', clientX: b.left + b.width * i / 100, clientY: b.top + b.height / 4,
    }));
  });
  // 點到貓以外的地方沒有反應。
  await canvas.click({ position: { x: 2, y: 2 } });
  await expect(id('home-feedback')).toHaveText('');
  expect((await read())['coreAnimIndex']).not.toBe(5);
  for (const [x, y, icon] of [[0.5, 0.36, 'heart'], [0.5, 0.68, 'heart'], [0.84, 0.7, 'ball']] as const) {
    await canvas.click({ position: { x: box.width * x, y: box.height * y } });
    await expect(page.locator('.home-cue')).toHaveAttribute('src', new RegExp('icon_' + icon));
    const reaction = await read();
    expect(reaction['petTilt']).toBeCloseTo(y === 0.36 ? 0.5 : y === 0.68 ? -0.35 : 0);
    expect(reaction['tailStateIndex']).toBe(y === 0.36 ? 1 : y === 0.68 ? 3 : 2);
    await move();
    expect(await read()).toEqual(reaction);
    await page.waitForTimeout(350);
    await page.screenshot({ path: info.outputPath('touch-' + y + '.png') });
    // 播放中的摸頭會被忽略，等這次結束再點下一處。
    await expect.poll(async () => (await read())['petTilt'], { timeout: 15_000 }).toBe(0);
    await expect.poll(async () => (await read())['tailStateIndex'], { timeout: 15_000 }).not.toBe(reaction['tailStateIndex']);
  }
  // 房間內的碗：目前可見的圖只有一張，且就是該狀態的圖。
  const expectBowl = async (bowl: 'food_bowl' | 'water_bowl', level: 'empty' | 'full') => {
    const prop = id('home-prop-' + bowl);
    await expect(prop).toHaveAttribute('data-image', bowl + '__' + level);
    expect(await prop.locator('img').evaluateAll(els => els
      .filter(el => getComputedStyle(el).opacity === '1')
      .map(el => /furn_(\w+)/.exec((el as HTMLImageElement).src)?.[1]))).toEqual([bowl + '__' + level]);
  };
  await expectBowl('food_bowl', 'empty');
  await expectBowl('water_bowl', 'empty');
  for (const [action, bowl, other] of [['eat', 'food_bowl', 'water_bowl'], ['water', 'water_bowl', 'food_bowl']] as const) {
    await id('btn-home-' + action).click();
    await expectBowl(bowl, 'full');
    await expectBowl(other, 'empty');
    if (action === 'eat') expect(await read()).toMatchObject({ coreAnimIndex: 4, mouthExprIndex: 2 });
    else await expect(id('home-feedback')).toHaveText('喝水中… 💧');
    await page.waitForTimeout(450);
    await page.screenshot({ path: info.outputPath(action + '.png') });
    await expectBowl(bowl, 'empty');
  }
  // 快速連按：餵食播放中再按不會重播或重複結算；結束後恢復空碗。
  for (let i = 0; i < 3; i++) await id('btn-home-eat').click();
  await expectBowl('food_bowl', 'full');
  await expectBowl('water_bowl', 'empty');
  await expectBowl('food_bowl', 'empty');
  await id('btn-home-sleep').click();
  await expect(id('home-bg')).toHaveAttribute('src', /cozy_night_empty/);
  await expect(page.locator('.home-cue')).toHaveAttribute('src', /sleep_zzz/);
  const sleep = await read();
  expect(sleep).toMatchObject({ coreAnimIndex: 3, isSleeping: true, eyelidExprIndex: 2 });
  for (const action of ['pet', 'eat', 'water']) {
    await id('btn-home-' + action).click();
    await expect(id('home-feedback')).toHaveText('睡覺中，先叫醒牠');
    expect(await read()).toEqual(sleep);
    await expectBowl('food_bowl', 'empty');
    await expectBowl('water_bowl', 'empty');
  }
  await canvas.click({ position: { x: box.width / 2, y: box.height * 0.36 } });
  await move();
  await page.waitForTimeout(4700);
  expect(await read()).toEqual(sleep);
  await expect(id('home-bg')).toHaveAttribute('src', /cozy_night_empty/);
  await expect(page.locator('.home-cue')).toHaveAttribute('src', /sleep_zzz/);
  await expect(id('home-feedback')).toHaveText('😴 呼嚕呼嚕…');
  await page.screenshot({ path: info.outputPath('night.png') });
  await id('btn-home-sleep').click();
  await expect(id('home-bg')).toHaveAttribute('src', /warm_day_empty/);
  expect(await read()).toMatchObject({ isSleeping: false });
  for (const [width, height] of [[320, 680], [390, 844], [480, 900]] as const) {
    await page.setViewportSize({ width, height });
    await expect.poll(async () => (await read())['coreAnimIndex'], { timeout: 15_000 }).not.toBe(5);
    await id('btn-home-pet').click();
    await expect(canvas).toBeInViewport({ ratio: 0.95 });
    await expect(page.locator('.home-cue')).toHaveAttribute('src', /icon_heart/);
    await page.waitForTimeout(400);
    await page.screenshot({ path: info.outputPath('room-' + width + '.png') });
  }
});
