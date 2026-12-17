import { expect, test } from '@playwright/test';
import pngjs from 'pngjs';
import type { CatStage } from '../src/rive-stage/stage-controller';

// Run against the real artboard without changing adoption fixtures.
test.use({ viewport: { width: 320, height: 320 }, deviceScaleFactor: 1 });
const eyes = ['big_round', 'almond', 'droopy_cute'];
const coats = ['colorpoint', 'tabby_mackerel', 'calico'];
for (const head of ['flat_face', 'standard_round', 'chubby_round', 'square_muzzle']) {
  for (const [i, eye] of eyes.entries()) {
    const id = head + '-' + eye;
    test('expression gallery ' + id, async ({ page }, info) => {
      await page.route('**/expression-preview.html', route => route.fulfill({
        contentType: 'text/html', body: '<body style="margin:0;background:#fff5e1"><canvas width="320" height="320"></canvas></body>',
      }));
      await page.goto('/expression-preview.html');
      const slots = await page.evaluate(async ({ head, eye, coat, id }) => {
        const load = (path: string) => import(path);
        const { getStageSlots } = await load('/src/compositing/compose-service.ts');
        const { mountCatStage } = await load('/src/rive-stage/stage-controller.ts');
        const { loadRivBytes, wasmUrl, RIVE_RUNTIME_VERSION } = await load('/src/rive-stage/RiveStage.tsx');
        const appearance = { head, eyes: eye, ears: 'small_round', pupilColor: 'amber', body: 'normal',
          tail: 'short_bobtail', coatPattern: coat,
          colorParams: { primaryHex: '#F7E2BC', secondaryHex: '#875533', lightnessDelta: 0, saturationDelta: 0 } };
        const canvas = document.querySelector('canvas')!;
        const stage: CatStage = await mountCatStage({ canvas, loadRivBytes, runtimeOptions: { wasmUrl, version: RIVE_RUNTIME_VERSION },
          slots: await getStageSlots({ kitten: { kittenId: id, genetics: { appearance } }, placeholderWarnings: [] }) });
        stage.resizeToCanvas();
        Object.assign(window, { preview: stage });
        return stage.loadedSlotCount;
      }, { head, eye, coat: coats[i], id });
      expect(slots).toBe(20);
      await page.waitForTimeout(3500);
      for (const [name, lid, mouth] of [['curious', 0, 0], ['relaxed', 1, 0], ['grumpy', 3, 3],
        ['sad', 4, 1], ['eat', 0, 2], ['sleep', 2, 0]] as const) {
        await page.evaluate(({ name, lid, mouth }) => {
          const stage = (window as unknown as { preview: CatStage }).preview;
          stage.applyAction({ coreAnimIndex: name === 'sleep' ? 3 : name === 'eat' ? 4 : 0,
            isSleeping: name === 'sleep', isHealthCritical: false, tailStateIndex: name === 'sleep' ? 6 : 0,
            eyelidExprIndex: lid, mouthExprIndex: mouth, blinkTrigger: false, lookX: name === 'curious' ? 0.7 : 0,
            lookY: 0, turnDir: 0, petTilt: 0, localMotionIndex: 0 });
        }, { name, lid, mouth });
        await page.waitForTimeout(450);
        const shot = await page.screenshot({ path: info.outputPath(id + '-' + name + '.png') });
        const { data } = pngjs.PNG.sync.read(shot);
        let ink = 0;
        for (let p = 0; p < data.length; p += 4) if (data[p]! < 200) ink++;
        expect(ink, name).toBeGreaterThan(500);
        expect(ink, name).toBeLessThan(320 * 320 * 0.8);
      }
      await page.evaluate(() => (window as unknown as { preview: CatStage }).preview.dispose());
    });
  }
}
