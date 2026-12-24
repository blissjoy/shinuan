import { expect, test } from '@playwright/test';
import pngjs from 'pngjs';
import type { CatRiveWebHandle, SlotSource } from '@shinuan/cat-rive-web';

// Run against the real artboard without changing adoption fixtures.
// 圖集檢查的是美術：直接寫入 cat-rive-web 的 ViewModel 屬性，不經舞台控制器。
// 控制器一律依 deriveExpressionIndices 推導表情（#188），無法指定「不滿 3／3」等樣本；推導規則由 stage-controller 單元測試負責。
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
      const mounted = await page.evaluate(async ({ head, eye, coat, id }) => {
        const load = (path: string) => import(path);
        const { getStageSlots } = await load('/src/compositing/compose-service.ts');
        const { createCatRiveWeb } = await load('/@id/@shinuan/cat-rive-web');
        const { loadRivBytes, wasmUrl, RIVE_RUNTIME_VERSION } = await load('/src/rive-stage/RiveStage.tsx');
        const appearance = { head, eyes: eye, ears: 'small_round', pupilColor: 'amber', body: 'normal',
          tail: 'short_bobtail', coatPattern: coat,
          colorParams: { primaryHex: '#F7E2BC', secondaryHex: '#875533', lightnessDelta: 0, saturationDelta: 0 } };
        const canvas = document.querySelector('canvas')!;
        const slots: ReadonlyArray<SlotSource & { slot: string }> =
          await getStageSlots({ kitten: { kittenId: id, genetics: { appearance } }, placeholderWarnings: [] });
        const sources = Object.fromEntries(slots.map(({ slot, pngBytes, origin }) => [slot, { pngBytes, origin }]));
        const handle: CatRiveWebHandle = await createCatRiveWeb({ canvas, rivBytes: await loadRivBytes(), slotImages: { sources },
          runtimeOptions: { wasmUrl, version: RIVE_RUNTIME_VERSION } });
        handle.instance.resizeDrawingSurfaceToCanvas?.();
        Object.assign(window, { preview: handle });
        const { contract, artboardMatches, stateMachineFound, slotInjection } = handle.diagnostics;
        return { contractOk: contract.ok && artboardMatches && stateMachineFound, total: slotInjection.slots.length,
          loaded: slotInjection.slots.filter(slot => slot.status === 'loaded').length };
      }, { head, eye, coat: coats[i], id });
      expect(mounted).toEqual({ contractOk: true, total: 24, loaded: 24 });
      await page.waitForTimeout(3500);
      const frames: Buffer[] = [];
      for (const [name, lid, mouth] of [['curious', 0, 0], ['relaxed', 1, 0], ['grumpy', 3, 3],
        ['sad', 4, 1], ['eat', 0, 2], ['sleep', 2, 0]] as const) {
        await page.evaluate(({ name, lid, mouth }) => {
          const handle = (window as unknown as { preview: CatRiveWebHandle }).preview;
          handle.writeProperties({ coreAnimIndex: name === 'sleep' ? 3 : name === 'eat' ? 4 : 0,
            isSleeping: name === 'sleep', isHealthCritical: false, tailStateIndex: name === 'sleep' ? 6 : 0,
            eyelidExprIndex: lid, mouthExprIndex: mouth, blinkTrigger: false, lookX: name === 'curious' ? 0.7 : 0,
            lookY: 0, turnDir: 0, petTilt: 0, localMotionIndex: 0 });
        }, { name, lid, mouth });
        await page.waitForTimeout(450);
        const vm = await page.evaluate(() => (window as unknown as { preview: CatRiveWebHandle }).preview.readProperties());
        expect(vm).toMatchObject({ eyelidExprIndex: lid, mouthExprIndex: mouth, isSleeping: name === 'sleep',
          coreAnimIndex: name === 'sleep' ? 3 : name === 'eat' ? 4 : 0,
          tailStateIndex: name === 'sleep' ? 6 : 0, isHealthCritical: false, lookY: 0,
          turnDir: 0, petTilt: 0, localMotionIndex: 0 });
        expect(vm['lookX']).toBeCloseTo(name === 'curious' ? 0.7 : 0);
        const shot = await page.screenshot({ path: info.outputPath(id + '-' + name + '.png') });
        const { data } = pngjs.PNG.sync.read(shot);
        for (const prior of frames) expect(data.equals(prior), name).toBe(false);
        frames.push(data);
        let ink = 0;
        for (let p = 0; p < data.length; p += 4) if (data[p]! < 200) ink++;
        expect(ink, name).toBeGreaterThan(500);
        expect(ink, name).toBeLessThan(320 * 320 * 0.8);
      }
      const restored = await page.evaluate(async () => {
        const handle = (window as unknown as { preview: CatRiveWebHandle }).preview;
        handle.writeProperties({ coreAnimIndex: 0, isSleeping: false, isHealthCritical: false, tailStateIndex: 0,
          eyelidExprIndex: 0, mouthExprIndex: 0, blinkTrigger: false, lookX: 0, lookY: 0,
          turnDir: 0, petTilt: 0, localMotionIndex: 0 });
        await new Promise(requestAnimationFrame);
        const vm = handle.readProperties();
        handle.dispose();
        return vm;
      });
      expect(restored).toMatchObject({ coreAnimIndex: 0, eyelidExprIndex: 0, mouthExprIndex: 0,
        lookX: 0, lookY: 0, isSleeping: false, tailStateIndex: 0, isHealthCritical: false,
        turnDir: 0, petTilt: 0, localMotionIndex: 0 });
    });
  }
}
