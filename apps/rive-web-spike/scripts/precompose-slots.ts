/**
 * 模式 A：以 `@shinuan/cat-compositor/node` 預先合成 4 組外觀 × 17 槽 PNG。
 *
 * 用法（於 Repo 根目錄）：`corepack pnpm exec tsx apps/rive-web-spike/scripts/precompose-slots.ts`
 * 輸出：`test-results/_tmp/rive-web-spike/slots/<variant>/<slot>.png` 與 `manifest.json`（已被 .gitignore 忽略）。
 */

import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { SLOT_NAMES, createCatCompositor } from '@shinuan/cat-compositor';
import { encodePng, loadCatAssetPoolFromDirectory } from '@shinuan/cat-compositor/node';

const ROOT = resolve(import.meta.dirname, '..', '..', '..');
const PARTS_DIR = join(ROOT, 'assets', 'cats', 'exotic_flat_face');
const OUT_ROOT = join(ROOT, 'test-results', '_tmp', 'rive-web-spike', 'slots');

const fixtures = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'fixtures', 'variants.json'), 'utf8')) as {
  compositorResolution: 512 | 1024;
  variants: Array<{ id: string; label: string; appearance: Parameters<ReturnType<typeof createCatCompositor>['composeCatParts']>[0]; options: Parameters<ReturnType<typeof createCatCompositor>['composeCatParts']>[1] }>;
};

const warnings: string[] = [];

/** 規格解析度 512（`slots/<variant>/`）；另輸出 1024（`slots/<variant>__r1024/`）供「Rive 資產尺寸假設」對照。 */
for (const resolution of [fixtures.compositorResolution, 1024] as const) {
  const t0 = performance.now();
  const pool = loadCatAssetPoolFromDirectory(PARTS_DIR, { resolution });
  const poolMs = performance.now() - t0;
  const compositor = createCatCompositor(pool, { cacheCapacity: 0, onWarning: (w) => warnings.push(w.message) });
  for (const v of fixtures.variants) {
    const dir = join(OUT_ROOT, resolution === fixtures.compositorResolution ? v.id : `${v.id}__r${resolution}`);
    mkdirSync(dir, { recursive: true });
    const c0 = performance.now();
    const parts = compositor.composeCatParts(v.appearance, v.options);
    const composeMs = performance.now() - c0;
    const files: Record<string, { bytes: number; sha256: string; width: number; height: number }> = {};
    for (const slot of SLOT_NAMES) {
      const img = parts.slots[slot];
      const png = encodePng(img);
      writeFileSync(join(dir, `${slot}.png`), png);
      files[slot] = { bytes: png.length, sha256: createHash('sha256').update(png).digest('hex'), width: img.width, height: img.height };
    }
    writeFileSync(
      join(dir, 'manifest.json'),
      JSON.stringify({ variant: v.id, label: v.label, cacheKey: parts.cacheKey, resolution: parts.resolution, composeMs, files }, null, 2),
    );
    console.log(`[precompose] ${v.id} @${resolution}: ${SLOT_NAMES.length} 槽 → ${dir}（合成 ${composeMs.toFixed(1)} ms，cacheKey ${parts.cacheKey.slice(0, 12)}…）`);
  }
  console.log(`[precompose] @${resolution} 資產池載入 ${poolMs.toFixed(0)} ms`);
}
console.log(`[precompose] 警告 ${warnings.length} 則${warnings.length ? '：' + warnings.join('；') : ''}`);
