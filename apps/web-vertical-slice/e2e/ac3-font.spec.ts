/**
 * AC-3（U-8）：jf open 粉圓 v2.1 實際載入（HTTP 200、FontFace loaded）、頁面套用指定字型堆疊、無 404；
 * 並以字型 cmap 檢查全部畫面文字：中日韓漢字與全形標點須全部由 jf-openhuninn 涵蓋（不落到備援字型），
 * 其餘符號（emoji 等）如不在字型內則列出（由字型堆疊之備援字型顯示）。另擷取粗體（瀏覽器合成）截圖作證據。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { ConsoleWatch, REPO_ROOT, birthAndWaitCards, evidencePath, litterOpenCard, pickPairAndConfirm, selectSeed, waitStageSettled, writeEvidence, passAdoptedCard } from './helpers';

const FONT_FILE = join(REPO_ROOT, 'assets', 'fonts', 'jf-openhuninn-2.1', 'jf-openhuninn-2.1.ttf');
const STACK = '"jf-openhuninn", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif';

/** 解析 TrueType cmap（format 4、12）取得涵蓋之碼點集合。 */
function readCmap(path: string): Set<number> {
  const b = readFileSync(path);
  const numTables = b.readUInt16BE(4);
  let cmapOff = -1;
  for (let i = 0; i < numTables; i++) {
    const o = 12 + i * 16;
    if (b.toString('latin1', o, o + 4) === 'cmap') cmapOff = b.readUInt32BE(o + 8);
  }
  if (cmapOff < 0) throw new Error('字型無 cmap 表');
  const cps = new Set<number>();
  const n = b.readUInt16BE(cmapOff + 2);
  for (let i = 0; i < n; i++) {
    const sub = cmapOff + b.readUInt32BE(cmapOff + 4 + i * 8 + 4);
    const format = b.readUInt16BE(sub);
    if (format === 4) {
      const segX2 = b.readUInt16BE(sub + 6);
      const ends = sub + 14;
      const starts = ends + segX2 + 2;
      const deltas = starts + segX2;
      const ranges = deltas + segX2;
      for (let s = 0; s < segX2 / 2; s++) {
        const end = b.readUInt16BE(ends + s * 2);
        const start = b.readUInt16BE(starts + s * 2);
        const delta = b.readInt16BE(deltas + s * 2);
        const rangeOffset = b.readUInt16BE(ranges + s * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let glyph: number;
          if (rangeOffset === 0) glyph = (c + delta) & 0xffff;
          else {
            const g = b.readUInt16BE(ranges + s * 2 + rangeOffset + (c - start) * 2);
            glyph = g === 0 ? 0 : (g + delta) & 0xffff;
          }
          if (glyph !== 0) cps.add(c);
        }
      }
    } else if (format === 12) {
      const groups = b.readUInt32BE(sub + 12);
      for (let g = 0; g < groups; g++) {
        const o = sub + 16 + g * 12;
        const start = b.readUInt32BE(o);
        const end = b.readUInt32BE(o + 4);
        if (b.readUInt32BE(o + 8) === 0 && start === end) continue;
        for (let c = start; c <= end; c++) cps.add(c);
      }
    }
  }
  return cps;
}

/** 字型家族清單正規化（Chromium 計算值會移除不必要之引號）。 */
function families(value: string): string[] {
  return value.split(',').map((f) => f.trim().replace(/^["']|["']$/g, ''));
}

function isCjkTextChar(cp: number): boolean {
  return (cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0x3400 && cp <= 0x4dbf) || (cp >= 0x3000 && cp <= 0x303f) || (cp >= 0xff00 && cp <= 0xffef);
}

async function collectText(page: Page, bucket: Set<string>): Promise<void> {
  const text = await page.evaluate(() => {
    const d = document.querySelector('details[data-testid="diag-panel"]');
    d?.setAttribute('open', '');
    const t = document.body.innerText;
    const opts = Array.from(document.querySelectorAll('option')).map((o) => o.textContent ?? '').join('');
    const aria = Array.from(document.querySelectorAll('[aria-label]')).map((e) => e.getAttribute('aria-label') ?? '').join('');
    d?.removeAttribute('open');
    return t + opts + aria;
  });
  for (const ch of text) if (ch.trim() !== '') bucket.add(ch);
}

test('AC-3：字型 jf-openhuninn 實際載入並套用；漢字全數由該字型涵蓋；無 404', async ({ page }) => {
  const watch = new ConsoleWatch(page);
  const fontResponses: Array<{ url: string; status: number; bytes: number }> = [];
  page.on('response', async (r) => {
    if (r.url().includes('jf-openhuninn-2.1.ttf')) fontResponses.push({ url: r.url(), status: r.status(), bytes: (await r.body()).length });
  });
  const chars = new Set<string>();

  await page.goto('/');
  await expect(page.getByTestId('screen-adopt-hub')).toBeVisible();
  const font = await page.evaluate(async () => {
    await document.fonts.ready;
    const faces = Array.from(document.fonts).filter((f) => f.family.replace(/"/g, '') === 'jf-openhuninn');
    await Promise.all(faces.map((f) => f.load()));
    return {
      faces: faces.map((f) => ({ family: f.family, weight: f.weight, status: f.status, display: f.display })),
      check: document.fonts.check('16px "jf-openhuninn"'),
      bodyFamily: getComputedStyle(document.body).fontFamily,
      titleFamily: getComputedStyle(document.querySelector('[data-testid="screen-title"]')!).fontFamily,
      titleWeight: getComputedStyle(document.querySelector('[data-testid="screen-title"]')!).fontWeight,
    };
  });
  expect(font.faces.length).toBe(1);
  expect(font.faces[0]!.status).toBe('loaded');
  expect(font.faces[0]!.display).toBe('swap');
  expect(font.check).toBe(true);
  expect(families(font.bodyFamily)).toEqual(families(STACK));
  expect(families(font.titleFamily)).toEqual(families(STACK));
  expect(families(STACK)).toEqual(['jf-openhuninn', 'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', 'sans-serif']);
  await collectText(page, chars);

  // 商店／設定佔位頁僅能由領養後的 Home 進入，移到下方 Home 之後收集字元
  await pickPairAndConfirm(page);
  await selectSeed(page, 'vs-core-001');
  await collectText(page, chars);
  await birthAndWaitCards(page);
  await collectText(page, chars);
  await litterOpenCard(page, 4);
  await collectText(page, chars);
  await page.getByTestId('btn-focus-pick').click();
  await expect(page.getByTestId('naming-modal')).toBeVisible();
  await page.getByTestId('name-input').fill(' ');
  await page.getByTestId('btn-confirm-name').click();
  await collectText(page, chars);
  await page.getByTestId('name-input').fill('粉圓');
  await page.getByTestId('btn-confirm-name').click();
  await passAdoptedCard(page);
  await waitStageSettled(page);
  await page.getByTestId('home-status').click();
  await collectText(page, chars);
  await page.getByTestId('home-status').click(); // 面板開著時，點外面只會收合
  await page.getByTestId('nav-shop').click();
  await collectText(page, chars);
  await page.getByTestId('btn-back').click();
  await page.getByTestId('nav-settings').click();
  await collectText(page, chars);
  // 粗體（font.title 700，字型僅 Regular 400 → 瀏覽器合成）證據截圖；首頁不顯示標題（#380），在設定頁拍
  await page.getByTestId('screen-title').screenshot({ path: evidencePath('ac3', 'title-bold-synthesized.png') });
  await page.locator('.heading').first().screenshot({ path: evidencePath('ac3', 'heading-bold-synthesized.png') });
  await page.getByTestId('btn-back').click();
  await waitStageSettled(page);

  const cmap = readCmap(FONT_FILE);
  const all = [...chars].sort();
  const missing = all.filter((ch) => !cmap.has(ch.codePointAt(0)!));
  const missingCjk = missing.filter((ch) => isCjkTextChar(ch.codePointAt(0)!));
  writeEvidence('ac3/ac3-font.json', {
    font,
    fontResponses,
    uniqueChars: all.length,
    cjkChars: all.filter((c) => isCjkTextChar(c.codePointAt(0)!)).length,
    missingFromJfFont: missing.map((c) => `${c} U+${c.codePointAt(0)!.toString(16).toUpperCase()}`),
    titleWeight: font.titleWeight,
  });

  expect(fontResponses.length).toBeGreaterThan(0);
  for (const r of fontResponses) {
    expect(r.status).toBe(200);
    expect(r.bytes).toBe(4_911_464);
  }
  expect(missingCjk, `jf-openhuninn 缺字：${missingCjk.join('')}`).toEqual([]);
  watch.assertClean();
});
