import { expect, test } from '@playwright/test';
import { birthAndWaitCards, pickPairAndConfirm, selectSeed, waitStageSettled } from './helpers';

test('room touch, food, water and sleep cues', async ({ page }, info) => {
  const id = (value: string) => page.getByTestId(value);
  await page.goto('/');
  await pickPairAndConfirm(page);
  await selectSeed(page, 'vs-core-001');
  await birthAndWaitCards(page);
  await id('litter-cat-0').click();
  await id('btn-focus-pick').click();
  await id('btn-adopt').click();
  await id('name-input').fill('Mochi');
  await id('btn-confirm-name').click();
  await expect(id('screen-home')).toBeVisible();
  expect(await waitStageSettled(page)).toBe('ready');
  const canvas = page.locator('.stage-canvas');
  const box = (await canvas.boundingBox())!;
  const read = () => canvas.evaluate(el => (el as HTMLCanvasElement & {
    readVm(): Record<string, number | boolean | null>;
  }).readVm());
  const move = async () => canvas.evaluate(el => {
    const b = el.getBoundingClientRect();
    for (let i = 0; i < 80; i++) el.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true, pointerType: 'mouse', clientX: b.left + b.width * i / 100, clientY: b.top + b.height / 4,
    }));
  });
  // Wait for the first autonomous gaze, not a fixed wall-clock delay after mounting.
  await expect.poll(async () => (await read())['lookX'], { timeout: 12_000 }).toBeCloseTo(0.55);
  const base = await read();
  expect(base['coreAnimIndex']).toBe(0);
  await move();
  expect((await read())['lookX']).toBeCloseTo(0.58, 1);
  await canvas.dispatchEvent('pointercancel');
  expect(await read()).toEqual(base);
  await move();
  await canvas.dispatchEvent('pointerout', { pointerType: 'mouse' });
  expect(await read()).toEqual(base);
  await move();
  await expect.poll(async () => (await read())['coreAnimIndex'], { timeout: 15_000 }).toBe(1);
  await canvas.dispatchEvent('pointerout', { pointerType: 'mouse' });
  expect((await read())['lookX']).toBeCloseTo(0.3);
  const walk = await read();
  await move();
  expect(await read()).toEqual(walk);
  await canvas.click({ position: { x: 2, y: 2 } });
  expect(await read()).toEqual(walk);
  await expect(page.locator('.home-cue')).toHaveCount(0);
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
    await expect(page.locator('.home-cue')).toHaveCount(0);
    const care = await read();
    expect(care['mouthExprIndex']).toBe(action === 'eat' ? 2 : 0);
    expect(care['lookY']).toBeCloseTo(action === 'water' ? 0.65 : 0);
    await page.waitForTimeout(450);
    await page.screenshot({ path: info.outputPath(action + '.png') });
    await expectBowl(bowl, 'empty');
  }
  // 快速連按：只有最後一個動作的碗是滿的，結束後兩碗都恢復空碗。
  for (const [actions, bowl, other] of [
    [['eat', 'water'], 'water_bowl', 'food_bowl'],
    [['water', 'eat', 'eat'], 'food_bowl', 'water_bowl'],
  ] as const) {
    for (const action of actions) await id('btn-home-' + action).click();
    await expectBowl(bowl, 'full');
    await expectBowl(other, 'empty');
    await expectBowl(bowl, 'empty');
  }
  await id('btn-home-sleep').click();
  await expect(id('home-bg')).toHaveAttribute('src', /cozy_night_empty/);
  await expect(page.locator('.home-cue')).toHaveAttribute('src', /sleep_zzz/);
  const sleep = await read();
  expect(sleep).toMatchObject({ coreAnimIndex: 3, isSleeping: true, eyelidExprIndex: 2 });
  for (const action of ['pet', 'eat', 'water', 'belly']) {
    await id('btn-home-' + action).click();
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
  await expect(page.getByText('請先叫醒小貓。')).toBeVisible();
  await page.screenshot({ path: info.outputPath('night.png') });
  await id('btn-home-sleep').click();
  await expect(id('home-bg')).toHaveAttribute('src', /warm_day_empty/);
  await expect(page.locator('.home-cue')).toHaveCount(0);
  expect(await read()).toMatchObject({ coreAnimIndex: 0, isSleeping: false, eyelidExprIndex: 0 });
  await id('btn-home-pet').click();
  await page.waitForTimeout(3800);
  await expect(page.locator('.home-cue')).toHaveCount(0);
  expect(await read()).toMatchObject({ coreAnimIndex: 0, petTilt: 0, tailStateIndex: 0, eyelidExprIndex: 0 });
  for (const [width, height] of [[320, 680], [390, 844], [480, 900]] as const) {
    await page.setViewportSize({ width, height });
    await id('btn-home-pet').click();
    await expect(canvas).toBeInViewport({ ratio: 0.95 });
    await expect(page.locator('.home-cue')).toHaveAttribute('src', /icon_heart/);
    await page.waitForTimeout(400);
    await page.screenshot({ path: info.outputPath('room-' + width + '.png') });
  }
});
