/**
 * 遺傳鼻色與肉球色（#391 必修 2；PRD §8.A.1）：手機與網頁的卡片、舞台、側面圖是否使用同一組顏色，以及快取是否區分。
 * 手機原生模組與瀏覽器編解碼以替身代替；網頁合成使用真實素材。開發自測不等於獨立 QA 驗收。
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { KittenView } from '@shinuan/adoption-flow';
import { ALL_STAGE_SLOT_NAMES, FACE_LINE_SLOT_NAMES, GROOM_SLOT_NAMES, SIDE_SLOT_NAMES, geneticCacheId, geneticVisualOptions, type RgbaImage } from '@shinuan/cat-compositor';
import { resolveNoseAndPawPadColors } from '@shinuan/game-core';
import pngjs from 'pngjs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { genotype } from '../../../packages/game-core/test/individual-helpers';

const CATS = join(import.meta.dirname, '..', '..', '..', 'assets', 'cats');
const PATHS = new Map(
  ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks', 'pattern_masks', 'side_rig'].flatMap((d) =>
    readdirSync(join(CATS, d)).filter((f) => f.endsWith('.png')).map((f) => [f, join(CATS, d, f)] as const),
  ),
);

type Color = { id: string; hex: string; secondaryHex?: string | null };
type Colors = { noseColor?: Color; pawPadColor?: Color };
const web = vi.hoisted(() => ({ options: [] as unknown[], urls: 0, reuse: false }));
const digest = (img: RgbaImage): string => createHash('sha256').update(img.data).digest('hex');

vi.mock('@shinuan/cat-compositor', async (original) => {
  const actual = await original<typeof import('@shinuan/cat-compositor')>();
  /** 只檢查傳入值的案例重用同一份合成結果，縮短測試時間。 */
  const done = new Map<string, ReturnType<ReturnType<typeof actual.createCatCompositor>['composeCatParts']>>();
  return {
    ...actual,
    createCatCompositor: (...args: Parameters<typeof actual.createCatCompositor>) => {
      const real = actual.createCatCompositor(...args);
      return {
        ...real,
        composeCatParts: (...input: Parameters<typeof real.composeCatParts>) => {
          web.options.push(input[1]);
          if (!web.reuse) return real.composeCatParts(...input);
          const key = `${input[1]?.includePoseSlots}|${input[1]?.includeSideSlots}`;
          if (!done.has(key)) done.set(key, real.composeCatParts(...input));
          return done.get(key)!;
        },
      };
    },
  };
});

vi.mock('../src/compositing/browser-codec', () => ({
  fetchBytes: async (url: string) => new Uint8Array(readFileSync(PATHS.get(basename(url.split('?')[0]!))!)),
  decodePng: async (bytes: Uint8Array): Promise<RgbaImage> => {
    const p = pngjs.PNG.sync.read(Buffer.from(bytes));
    return { width: p.width, height: p.height, data: new Uint8Array(p.data.buffer, p.data.byteOffset, p.data.byteLength) };
  },
  encodePng: async (img: RgbaImage) => new TextEncoder().encode(digest(img)),
  rgbaToObjectUrl: async (img: RgbaImage) => `blob:${(web.urls += 1)}:${digest(img)}`,
}));

// 路徑不寫成字面常數：兩端服務各由所屬 App 做型別檢查。
const WEB_PATH: string = '../src/compositing/compose-service';
const PHONE_PATH: string = '../../android-vertical-slice/src/compose/compose-service';
const webService = await import(WEB_PATH);
const phoneService = await import(PHONE_PATH);

const APPEARANCE = {
  head: 'standard_round',
  ears: 'pointed_medium',
  eyes: 'almond',
  pupilColor: 'amber',
  coatPattern: 'solid',
  tail: 'long_straight',
  body: 'normal',
  colorParams: { primaryHex: '#242424', secondaryHex: null, lightnessDelta: 0, saturationDelta: 0 },
};
const cat = (kittenId: string, colors: Colors = {}): KittenView =>
  ({ kitten: { kittenId, genetics: { appearance: APPEARANCE, ...colors } }, placeholderWarnings: [] }) as unknown as KittenView;

const native = { card: vi.fn(), stage: vi.fn() };
const slotFile = (key: string, slot: string): string => `file:///c/${key}_${slot}.png`;

beforeAll(async () => {
  await webService.getPool();
}, 180_000);

beforeEach(() => {
  webService.releaseComposeCaches();
  web.options.length = 0;
  web.reuse = false;
  native.card = vi.fn(async (_g: string, key: string) => ({ cacheKey: key, uri: `file:///c/${key}.png`, warnings: [] }));
  native.stage = vi.fn(async (_g: string, key: string, _a: unknown, side?: unknown) => ({
    cacheKey: key,
    slotUris: [...ALL_STAGE_SLOT_NAMES, ...GROOM_SLOT_NAMES, ...FACE_LINE_SLOT_NAMES].map((s) => slotFile(key, s)),
    sideSlots: side ? SIDE_SLOT_NAMES.map((slot) => ({ slot, uri: slotFile(key, slot) })) : [],
    warnings: [],
  }));
  const files = Object.fromEntries([...PATHS.keys()].filter((f) => !f.startsWith('side_')).map((f) => [f, f]));
  const sideFiles = Object.fromEntries([...PATHS.keys()].filter((f) => f.startsWith('side_')).map((f) => [f, f]));
  phoneService.configureComposeEnv({
    files,
    sideFiles: () => sideFiles,
    fetchBytes: async () => new Uint8Array(),
    codec: { decodeEach: vi.fn(), writeSlotPng: vi.fn(), writeCardPng: vi.fn(), removeSlotFile: vi.fn(async () => undefined), removeCardFile: vi.fn(async () => undefined) },
    native: {
      configureComposeMasters: vi.fn(async () => undefined),
      composeCard: native.card,
      composeStageSlots: native.stage,
      cancelGroup: vi.fn(async () => undefined),
    },
  });
});

/** 兩端對「沒有第二色」的寫法不同（null 或省略），比對前統一。 */
const plain = (input: unknown): Colors => {
  const { noseColor, pawPadColor } = input as Colors;
  const one = (c: Color | undefined) => (c ? { id: c.id, hex: c.hex, secondaryHex: c.secondaryHex ?? null } : undefined);
  return { ...(noseColor ? { noseColor: one(noseColor)! } : {}), ...(pawPadColor ? { pawPadColor: one(pawPadColor)! } : {}) };
};

const CASES: Array<[string, Record<string, unknown>, string, string, string | null]> = [
  ['黑', {}, '#2E2B2B', '#363131', null],
  ['藍灰', { dilute: ['d', 'd'] }, '#6E7782', '#7A7885', null],
  ['巧克力', { black: ['b', 'b'] }, '#5C4338', '#6B4E42', null],
  ['紅', { orange: ['O'] }, '#E89993', '#F2A7B5', null],
  ['重點色', { colorpoint: ['cs', 'cs'] }, '#3F2E23', '#3F2E23', null],
  ['斑駁', { orange: ['O', 'o'] }, '#7A5656', '#E89FA6', '#3B3434'],
];

describe('遺傳顏色傳到合成器', () => {
  it.each(CASES)('%s：卡片、舞台與側面圖，手機與網頁相同', async (label, genes, nose, paw, pawSecondary) => {
    const colors = resolveNoseAndPawPadColors(genotype(genes));
    expect([colors.noseColor.hex, colors.pawPadColor.hex, colors.pawPadColor.secondaryHex ?? null]).toEqual([nose, paw, pawSecondary]);
    const view = cat(label, colors);
    web.reuse = true;
    await webService.getCardImageUrl(view);
    await webService.getStageImages(view);
    await webService.getStageImages(view, { enabled: true });
    await phoneService.getCardImageUri(view);
    await phoneService.getStageImages(view);
    await phoneService.getStageImages(view, undefined, { enabled: true });
    const phone = [native.card.mock.calls[0]![2], native.stage.mock.calls[0]![2], native.stage.mock.calls[1]![2]];
    expect(native.stage.mock.calls[1]![3]).toMatchObject({ enabled: true });
    expect(web.options).toHaveLength(3);
    expect(web.options.map(plain)).toEqual([plain(colors), plain(colors), plain(colors)]);
    expect(phone.map(plain)).toEqual(web.options.map(plain));
  }, 120_000);

  it('側面頭部與正面鼻頭、肉球的像素會跟著改變，其他正面槽不變', async () => {
    const read = async (v: KittenView): Promise<Record<string, string>> => {
      const r = await webService.getStageImages(v, { enabled: true });
      return Object.fromEntries([...r.slots, ...r.sideSlots].map((s) => [s.slot, new TextDecoder().decode(s.pngBytes)]));
    };
    const before = await read(cat('same'));
    const after = await read(cat('same', resolveNoseAndPawPadColors(genotype())));
    const changed = Object.keys(before).filter((k) => before[k] !== after[k]).sort();
    expect(changed).toEqual(['slot_nose', 'slot_paw_pad_L', 'slot_paw_pad_R', 'slot_side_head_left', 'slot_side_head_right']);
  }, 120_000);
});

describe('舊存檔', () => {
  it('沒有顏色資料時不傳值、不報錯，快取識別只反映深色臉的線條換色（#391）', async () => {
    const view = cat('old');
    await webService.getCardImageUrl(view);
    await webService.getStageImages(view);
    await phoneService.getCardImageUri(view);
    await phoneService.getStageImages(view);
    expect(web.options.map(plain)).toEqual([{}, {}]);
    expect(native.card.mock.calls[0]!.slice(1)).toEqual(['old|mouth-line-#515151|eye-line-#515151', expect.not.objectContaining({ noseColor: expect.anything() })]);
    expect(native.stage.mock.calls[0]!.slice(1)).toEqual(['stage:old|mouth-line-#515151|eye-line-#515151', expect.not.objectContaining({ pawPadColor: expect.anything() })]);
  }, 60_000);

  it('色碼格式不符視同沒有資料；只有一項可用時保留該項', () => {
    const ok = { id: 'charcoal', hex: '#2E2B2B', secondaryHex: null };
    expect(geneticVisualOptions({ noseColor: { id: 'x', hex: 'black' }, pawPadColor: null })).toEqual({});
    expect(geneticVisualOptions({ noseColor: ok, pawPadColor: { id: 'x', hex: '#FFF' } })).toEqual({ noseColor: ok });
    expect(geneticVisualOptions({ pawPadColor: { ...ok, secondaryHex: 'bad' } })).toEqual({ pawPadColor: ok });
    expect(geneticCacheId('k', { noseColor: { id: 'x', hex: 'black' } })).toBe('k');
  });
});

describe('快取識別', () => {
  const black = resolveNoseAndPawPadColors(genotype());
  const variants: Colors[] = [
    {},
    black,
    { ...black, noseColor: { id: 'pink', hex: '#F2A7B5', secondaryHex: null } },
    { ...black, pawPadColor: { id: 'pink', hex: '#F2A7B5', secondaryHex: null } },
    { ...black, pawPadColor: { ...black.pawPadColor, secondaryHex: '#7A7885' } },
    { noseColor: black.noseColor },
    { pawPadColor: black.noseColor },
  ];

  it('鼻色、肉球色或第二色任一不同，識別就不同', () => {
    expect(new Set(variants.map((v) => geneticCacheId('k', v))).size).toBe(variants.length);
  });

  it('同一隻貓的顏色不同時，兩端的卡片與舞台都重新合成；相同時沿用', async () => {
    const a = cat('same', variants[1]);
    const b = cat('same', variants[2]);
    const urls = [await webService.getCardImageUrl(a), await webService.getCardImageUrl(b)];
    expect(urls[0]).not.toBe(urls[1]);
    expect(await webService.getCardImageUrl(a)).toBe(urls[0]);
    const stageA = webService.getStageImages(a);
    expect(webService.getStageImages(a)).toBe(stageA);
    expect(webService.getStageImages(b)).not.toBe(stageA);
    await webService.getStageImages(b);
    expect(web.options).toHaveLength(4);

    for (const v of [a, b, a]) await phoneService.getCardImageUri(v);
    expect(native.card).toHaveBeenCalledTimes(2);
    for (const v of [a, a, b]) await phoneService.getStageImages(v);
    expect(native.stage).toHaveBeenCalledTimes(2);
    // 原生端以識別決定磁碟檔名
    expect(native.card.mock.calls[0]![1]).not.toBe(native.card.mock.calls[1]![1]);
    expect(native.stage.mock.calls[0]![1]).not.toBe(native.stage.mock.calls[1]![1]);
    // 紀錄與診斷仍使用原本的貓咪識別
    expect(phoneService.stageCachedKittenId()).toBe('same');
    expect(new Set([...webService.COMPOSE_LOG, ...phoneService.COMPOSE_LOG].map((e: { kittenId: string }) => e.kittenId))).toEqual(new Set(['same']));
  }, 120_000);
});
