/** #395：rive-web-spike 注入來源必須含 9 張臉部線稿原圖（`.riv` 必備）。 */
import { ALL_STAGE_SLOT_NAMES, FACE_LINE_SLOT_NAMES, SLOT_NAMES, missingFaceLineSlots } from '@shinuan/cat-compositor';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// 以變數路徑載入：本測試由無 DOM 型別的 tests/tsconfig.json 檢查，不可靜態引入瀏覽器程式。
const SOURCES_PATH = '../src/slot-sources';
const { loadModeA, loadModeRaw } = await import(SOURCES_PATH);

const NONE: ReadonlySet<string> = new Set();
let failUrl: string | null = null;

beforeEach(() => {
  failUrl = null;
  vi.stubGlobal('fetch', async (url: string) =>
    url === failUrl ? new Response(null, { status: 404 }) : new Response(new TextEncoder().encode(url)),
  );
});
afterEach(() => vi.unstubAllGlobals());

const load = {
  A: (skip: ReadonlySet<string>) => loadModeA('cream_tabby', skip, 1024),
  RAW: (skip: ReadonlySet<string>) => loadModeRaw(skip),
};

describe.each([
  ['A', SLOT_NAMES],
  ['RAW', ALL_STAGE_SLOT_NAMES],
] as const)('模式 %s', (mode, base) => {
  it('來源恰為既有槽位加 9 張線稿，線稿取自原檔', async () => {
    const { sources } = (await load[mode](NONE)).set;
    expect(Object.keys(sources).sort()).toEqual([...base, ...FACE_LINE_SLOT_NAMES].sort());
    for (const slot of FACE_LINE_SLOT_NAMES) {
      const src = sources[slot];
      expect(new TextDecoder().decode(src.pngBytes)).toBe(`/_parts/${slot}.png`);
    }
  });

  it.each(FACE_LINE_SLOT_NAMES)('%s 下載失敗即拋錯，不以其他圖代替', async (slot) => {
    failUrl = `/_parts/${slot}.png`;
    await expect(load[mode](NONE)).rejects.toThrow(slot);
  });

  it('skipSlot 指定的線稿不提供來源', async () => {
    const slot = FACE_LINE_SLOT_NAMES[0]!;
    expect(missingFaceLineSlots(Object.keys((await load[mode](new Set([slot]))).set.sources))).toEqual([slot]);
  });
});
