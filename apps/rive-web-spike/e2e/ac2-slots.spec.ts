/**
 * AC-2：各槽位 × 4 組外觀逐一列表（模式 A 26 槽、模式 B 33 槽，皆含 9 張臉部線稿），並做負向測試。
 */
import { expect, test } from '@playwright/test';
import { loadVariants, openSpike, shotCanvas, waitMs, writeJson, type SpikeApi } from './helpers';

const VARIANT_IDS = loadVariants().variants.map((v) => v.id);

/** 模式 A：基本 17＋臉部線稿 9；模式 B 另有姿勢 7。 */
const SLOT_COUNT = { A: 26, B: 33 } as const;

interface SlotRow {
  slot: string;
  status: string;
  origin: string | null;
  reason: string | null;
  width: number | null;
  height: number | null;
  isPlaceholder: boolean;
  requestedByRiv: boolean;
}

test('AC-2：4 外觀 × 模式 A（26 槽）／B（33 槽）逐槽 loaded', async ({ page }) => {
  const table: Array<{ variant: string; mode: string; resolution: number; slots: SlotRow[]; unexpectedAssets: unknown[]; timings: unknown }> = [];
  for (const mode of ['A', 'B'] as const) {
    for (const variant of VARIANT_IDS) {
      const diag = await openSpike(page, { variant, mode, res: 1024, preserve: 1 });
      const timings = await page.evaluate(() => (window as unknown as { __spike: SpikeApi }).__spike.getSlotTimings());
      const slots = diag.slotInjection.slots as SlotRow[];
      table.push({ variant, mode, resolution: 1024, slots, unexpectedAssets: diag.slotInjection.unexpectedAssets, timings });
      expect(slots, `${variant}/${mode} 槽位數`).toHaveLength(SLOT_COUNT[mode]);
      for (const s of slots) {
        expect(s.status, `${variant}/${mode}/${s.slot}：${s.reason ?? ''}`).toBe('loaded');
        expect(s.requestedByRiv, `${variant}/${mode}/${s.slot} 須被 .riv 請求`).toBe(true);
        expect(s.isPlaceholder).toBe(false);
      }
      await waitMs(page, 1200);
      await shotCanvas(page, `ac2/${variant}-mode${mode}-r1024.png`);
    }
  }
  writeJson('ac2/ac2-slots-table.json', table);
});

test('AC-2 負向：移除 1 槽、損毀 1 槽、缺圖暫代皆須有可讀診斷', async ({ page }) => {
  const out: Record<string, unknown> = {};

  // (1) 移除 slot_nose（模式 A）：回報 missing，且其他 25 槽仍 loaded；頁面仍可就緒
  let diag = await openSpike(page, { variant: 'cream_tabby', mode: 'A', res: 1024, preserve: 1, skipSlot: 'slot_nose' });
  let slots = diag.slotInjection.slots as SlotRow[];
  const nose = slots.find((s) => s.slot === 'slot_nose')!;
  out['removeOneSlot'] = { removed: 'slot_nose', report: nose, loadedCount: slots.filter((s) => s.status === 'loaded').length };
  expect(nose.status).toBe('missing');
  expect(nose.reason ?? '').toMatch(/未提供/);
  expect(slots.filter((s) => s.status === 'loaded')).toHaveLength(25);
  await waitMs(page, 1200);
  await shotCanvas(page, 'ac2/negative-missing-slot_nose.png');

  // (2) 損毀 slot_head 的 PNG：轉接層先檢核 PNG 檔頭並回報 error（Runtime decodeImage 對無效資料不會拒絕）
  diag = await openSpike(page, { variant: 'cream_tabby', mode: 'A', res: 1024, preserve: 1, corruptSlot: 'slot_head' });
  slots = diag.slotInjection.slots as SlotRow[];
  const head = slots.find((s) => s.slot === 'slot_head')!;
  out['corruptOneSlot'] = { corrupted: 'slot_head', report: head };
  expect(head.status).toBe('error');
  expect(head.reason ?? '').toMatch(/無效的 PNG 檔頭/);

  // (3) 移除 slot_chest_ruff 並允許暫代：回報 fallback／isPlaceholder
  diag = await openSpike(page, { variant: 'cream_tabby', mode: 'A', res: 1024, preserve: 1, skipSlot: 'slot_chest_ruff', fallback: 1 });
  slots = diag.slotInjection.slots as SlotRow[];
  const ruff = slots.find((s) => s.slot === 'slot_chest_ruff')!;
  out['fallbackTransparent'] = { removed: 'slot_chest_ruff', report: ruff };
  expect(ruff.status).toBe('fallback');
  expect(ruff.isPlaceholder).toBe(true);

  // (4) 規格解析度 512 注入（契約 §2.3）：槽位狀態仍為 loaded（尺寸影響見 AC-4 與報告）
  diag = await openSpike(page, { variant: 'cream_tabby', mode: 'A', res: 512, preserve: 1 });
  out['res512'] = { loaded: (diag.slotInjection.slots as SlotRow[]).filter((s) => s.status === 'loaded').length };
  await waitMs(page, 1200);
  await shotCanvas(page, 'ac2/res512-modeA-cream_tabby.png');

  // (5) 缺一張臉部線稿：即使允許透明暫代也拒絕載入，並指出缺哪一張
  const missingLine = 'mouth_expr__yawn__linework';
  await expect(openSpike(page, { variant: 'cream_tabby', mode: 'A', res: 1024, preserve: 1, fallback: 1, skipSlot: missingLine })).rejects.toThrow(missingLine);
  out['missingFaceLine'] = { removed: missingLine, rejected: true };

  writeJson('ac2/ac2-negative.json', out);
});
