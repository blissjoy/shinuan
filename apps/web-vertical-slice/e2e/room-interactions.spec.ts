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
  // The runtime may still be displaying its startup animation after the VM is ready.
  await page.waitForTimeout(4500);
  const canvas = page.locator('.stage-canvas');
  const box = (await canvas.boundingBox())!;
  for (const [x, y, icon] of [[0.5, 0.36, 'heart'], [0.5, 0.68, 'heart'], [0.84, 0.7, 'ball']] as const) {
    await canvas.click({ position: { x: box.width * x, y: box.height * y } });
    await expect(page.locator('.home-cue')).toHaveAttribute('src', new RegExp('icon_' + icon));
    await page.waitForTimeout(350);
    await page.screenshot({ path: info.outputPath('touch-' + y + '.png') });
  }
  for (const [action, prop] of [['eat', 'kibble'], ['water', 'water']] as const) {
    await id('btn-home-' + action).click();
    await expect(page.locator('.home-prop')).toHaveAttribute('src', new RegExp(prop + '_bowl'));
    await page.waitForTimeout(450);
    await page.screenshot({ path: info.outputPath(action + '.png') });
  }
  await id('btn-home-sleep').click();
  await expect(id('home-bg')).toHaveAttribute('src', /cozy_night/);
  await expect(page.locator('.home-cue')).toHaveAttribute('src', /sleep_zzz/);
  await page.waitForTimeout(900);
  await page.screenshot({ path: info.outputPath('night.png') });
  await id('btn-home-sleep').click();
  await expect(id('home-bg')).toHaveAttribute('src', /warm_day/);
  await expect(page.locator('.home-cue')).toHaveCount(0);
  for (const [width, height] of [[320, 680], [390, 844], [480, 900]] as const) {
    await page.setViewportSize({ width, height });
    await id('btn-home-pet').click();
    await expect(canvas).toBeInViewport({ ratio: 0.95 });
    await expect(page.locator('.home-cue')).toHaveAttribute('src', /icon_heart/);
    await page.waitForTimeout(400);
    await page.screenshot({ path: info.outputPath('room-' + width + '.png') });
  }
});
