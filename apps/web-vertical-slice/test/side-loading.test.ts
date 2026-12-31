/**
 * 網頁側面圖載入（#292 B1-b）：以真實素材走完 `compose-service`，只把瀏覽器解碼／編碼換成 Node 版本，並記錄每次下載。
 * 開發自測不等於獨立 QA 驗收。
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { KittenView } from '@shinuan/adoption-flow';
import {
  ALL_STAGE_SLOT_NAMES,
  FACE_LINE_SLOT_NAMES,
  GROOM_SLOT_NAMES,
  SIDE_LAYER_NAMES,
  SIDE_SLOT_NAMES,
  createCatCompositor,
  listSideLayersToPreload,
  recolorFaceLine,
  type RgbaImage,
} from '@shinuan/cat-compositor';
import { loadCatSideAssetPoolFromDirectory } from '@shinuan/cat-compositor/node';
import pngjs from 'pngjs';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

/** 不含臉部線稿的正面舞台槽：姿勢後接理毛。 */
const STAGE_NAMES = [...ALL_STAGE_SLOT_NAMES, ...GROOM_SLOT_NAMES] as const;
const CATS = join(import.meta.dirname, '..', '..', '..', 'assets', 'cats');
const PATHS = new Map(
  ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks', 'pattern_masks', 'side_rig'].flatMap((d) =>
    readdirSync(join(CATS, d)).filter((f) => f.endsWith('.png')).map((f) => [f, join(CATS, d, f)] as const),
  ),
);

const io = vi.hoisted(() => ({
  fetched: [] as string[],
  /** 每次下載前呼叫，可用來暫停或拋錯。 */
  onFetch: (async () => undefined) as (file: string) => Promise<void>,
  sideUrls: {} as Record<string, string>,
  /** 每次編碼前呼叫，可用來暫停。 */
  onEncode: (async () => undefined) as () => Promise<void>,
  encodes: 0,
  /** 雜湊 → 原始像素。 */
  encoded: new Map<string, Uint8Array>(),
}));

/** 編碼成「寬 + 像素雜湊」，方便比對又不必真的壓縮。 */
const digest = (img: RgbaImage): string => `${img.width}:${createHash('sha256').update(img.data).digest('hex')}`;

vi.mock('../src/compositing/browser-codec', () => ({
  fetchBytes: async (url: string) => {
    const file = basename(url.split('?')[0]!);
    io.fetched.push(file);
    await io.onFetch(file);
    return new Uint8Array(readFileSync(PATHS.get(file)!));
  },
  decodePng: async (bytes: Uint8Array): Promise<RgbaImage> => {
    const p = pngjs.PNG.sync.read(Buffer.from(bytes));
    return { width: p.width, height: p.height, data: new Uint8Array(p.data.buffer, p.data.byteOffset, p.data.byteLength) };
  },
  encodePng: async (img: RgbaImage) => {
    io.encodes += 1;
    await io.onEncode();
    const key = digest(img);
    io.encoded.set(key, img.data.slice());
    return new TextEncoder().encode(key);
  },
  rgbaToObjectUrl: async () => 'blob:test',
}));

vi.mock('../src/compositing/asset-urls', async (original) => {
  const actual = await original<Record<string, unknown>>();
  io.sideUrls = { ...(actual.SIDE_FILE_URLS as Record<string, string>) };
  return { ...actual, SIDE_FILE_URLS: io.sideUrls };
});

// 路徑不寫成字面常數：compose-service 用到瀏覽器型別，不納入 tests 的型別檢查範圍（由網頁套件自己檢查）。
const SERVICE_PATH: string = '../src/compositing/compose-service';
const service = await import(SERVICE_PATH);
const STAGE_PATH: string = '../src/rive-stage/RiveStage';
const { SIDE_FALLBACK_LOG, loadStageSlots, mountWithSideFallback } = await import(STAGE_PATH);
const { composeKitten, createKittenCompositor } = await import('../src/compositing/kitten-compositor');
const { getStageImages, getStageSlots, releaseComposeCaches, getPool, getCardImageUrl, peekCardImageUrl } = service;

function cat(kittenId: string, over: Record<string, string> = {}): KittenView {
  const appearance = {
    head: 'standard_round',
    ears: 'pointed_medium',
    eyes: 'almond',
    pupilColor: 'heterochromia_blue_gold',
    coatPattern: 'calico',
    tail: 'long_straight',
    body: 'normal',
    colorParams: { primaryHex: '#E89246', secondaryHex: '#2E2E2E', lightnessDelta: 0, saturationDelta: 0 },
    ...over,
  };
  return { kitten: { kittenId, genetics: { appearance } }, placeholderWarnings: [] } as unknown as KittenView;
}
const SHORT = cat('short');
const LONG = cat('long', { body: 'giant_fluffy', head: 'square_muzzle', ears: 'tufted_large', tail: 'fluffy_plume', coatPattern: 'tabby_mackerel' });
const look = (v: KittenView) => v.kitten.genetics.appearance;

const text = (slots: ReadonlyArray<{ slot: string; pngBytes: Uint8Array }>): Record<string, string> =>
  Object.fromEntries(slots.map((s) => [s.slot, new TextDecoder().decode(s.pngBytes)]));
const sideFetches = (): string[] => io.fetched.filter((f) => f.startsWith('side_')).sort();

/** 不經網頁服務，直接合成的預期值。 */
async function expected(view: KittenView, resolution: 512 | 1024): Promise<Record<string, string>> {
  const { pool } = await getPool();
  const compositor = createCatCompositor(pool, {
    onWarning: () => undefined,
    cacheCapacity: 0,
    sidePool: loadCatSideAssetPoolFromDirectory(join(CATS, 'side_rig'), { resolution }),
  });
  const { slots } = compositor.composeCatParts(look(view), { includePoseSlots: true, includeSideSlots: true });
  return Object.fromEntries(Object.entries(slots).map(([slot, img]) => [slot, digest(img!)]));
}
const pick = (all: Record<string, string>, names: readonly string[]) => Object.fromEntries(names.map((n) => [n, all[n]]));

let short1024: Record<string, string>;
let long512: Record<string, string>;

beforeAll(async () => {
  await getPool();
  // 臉部線稿原圖單例先載入，之後各案例只計側面與正面的下載。
  await service.faceLineSlotsFor(SHORT);
  short1024 = await expected(SHORT, 1024);
  long512 = await expected(LONG, 512);
}, 180_000);

beforeEach(() => {
  releaseComposeCaches();
  io.fetched.length = 0;
  io.onFetch = async () => undefined;
  io.onEncode = async () => undefined;
  io.encodes = 0;
});

describe('關閉（預設）', () => {
  it('不下載任何側面檔，正面與姿勢槽逐位元組不變', async () => {
    const images = await getStageImages(SHORT);
    expect(images.sideReady).toBe(false);
    expect(images.sideSlots).toEqual([]);
    expect(images.slots.map((s: { slot: string }) => s.slot)).toEqual([...STAGE_NAMES]);
    expect(text(images.slots)).toEqual(pick(short1024, STAGE_NAMES));
    expect(await getStageSlots(SHORT)).toEqual([...images.slots, ...images.faceSlots]);
    await getCardImageUrl(SHORT);
    expect(sideFetches()).toEqual([]);
    // 舞台就緒前的靜態圖只取已合成的結果，重置後清掉。
    expect(peekCardImageUrl(SHORT)).toBe('blob:test');
    releaseComposeCaches();
    expect(peekCardImageUrl(SHORT)).toBeNull();
  }, 60_000);

  it('17 槽與快取識別和不帶側面選項時逐位元組相同', async () => {
    const { pool } = await getPool();
    const base = createCatCompositor(pool, { onWarning: () => undefined, cacheCapacity: 0 }).composeCatParts(look(SHORT));
    const actual = composeKitten(createKittenCompositor(pool), look(SHORT), () => 0);
    expect(actual.cacheKey).toBe(base.cacheKey);
    expect(Object.keys(actual.slots)).toEqual(Object.keys(base.slots));
    expect(Object.keys(actual.slots)).toHaveLength(17);
    for (const [slot, img] of Object.entries(base.slots)) expect(digest(actual.slots[slot as keyof typeof actual.slots]!), slot).toBe(digest(img!));
  }, 60_000);

  it('側面網址對照為整組 325 張', () => {
    expect(Object.keys(io.sideUrls).sort()).toEqual(SIDE_LAYER_NAMES.map((n) => `${n}.png`));
  });
});

describe('啟用', () => {
  it.each([
    ['短毛、1024', SHORT, { resolution: 1024 }, 1024],
    ['長毛、預設 512', LONG, {}, 512],
  ] as const)('%s：只下載這隻貓的檔案，輸出 20 槽且正面不變', async (_name, view, options, size) => {
    const images = await getStageImages(view, { enabled: true, ...options });
    const want = size === 1024 ? short1024 : long512;
    expect(sideFetches()).toEqual(listSideLayersToPreload(look(view), (await getPool()).pool.layers).map((n) => `${n}.png`));
    expect(images.sideReady).toBe(true);
    expect(images.sideSlots.map((s: { slot: string }) => s.slot)).toEqual([...SIDE_SLOT_NAMES]);
    expect(text(images.sideSlots)).toEqual(pick(want, SIDE_SLOT_NAMES));
    expect(text(images.sideSlots).slot_side_head_right).toMatch(new RegExp(`^${size}:`));
    expect(text(images.slots)).toEqual(pick(want, STAGE_NAMES));
  }, 60_000);

  it('全缺：維持正面且不下載；缺一張：明確失敗；補回後可成功', async () => {
    const saved = { ...io.sideUrls };
    try {
      for (const k of Object.keys(saved)) delete io.sideUrls[k];
      const images = await getStageImages(SHORT, { enabled: true });
      expect([images.sideReady, images.sideSlots.length, images.slots.length]).toEqual([false, 0, 27]);

      releaseComposeCaches();
      Object.assign(io.sideUrls, saved);
      delete io.sideUrls['side_tail__fluffy_plume__fur_base.png'];
      await expect(getStageImages(SHORT, { enabled: true })).rejects.toMatchObject({
        phase: 'asset-fetch',
        message: expect.stringContaining('side_tail__fluffy_plume__fur_base.png'),
      });
      expect(sideFetches()).toEqual([]);
    } finally {
      Object.assign(io.sideUrls, saved);
    }
    // 失敗結果不留在快取
    expect((await getStageImages(SHORT, { enabled: true })).sideReady).toBe(true);
  }, 60_000);

  it('下載失敗：指出檔名，不改用正面', async () => {
    io.onFetch = async (file) => {
      if (file.startsWith('side_torso')) throw new Error('HTTP 404');
    };
    await expect(getStageImages(SHORT, { enabled: true })).rejects.toMatchObject({
      phase: 'asset-fetch',
      message: expect.stringMatching(/side_torso.*\.png.*HTTP 404/),
    });
  });

  it('快取區分開關與尺寸，同設定不重複下載', async () => {
    const off = await getStageImages(SHORT);
    const on = await getStageImages(SHORT, { enabled: true });
    expect(on).not.toBe(off);
    const count = io.fetched.length;
    expect(await getStageImages(SHORT, { enabled: true, resolution: 512 })).toBe(on);
    expect(io.fetched.length).toBe(count);
    const big = await getStageImages(SHORT, { enabled: true, resolution: 1024 });
    expect(text(big.sideSlots).slot_side_torso).toMatch(/^1024:/);
    expect(text(on.sideSlots).slot_side_torso).toMatch(/^512:/);
  }, 60_000);
});

describe('異色瞳', () => {
  /** 回傳左右側面睜眼槽的原始像素（測試的「編碼」只存雜湊，另由 io.encoded 取回影像）。 */
  async function sideEyes(pupilColor: string): Promise<Record<'right' | 'left', Uint8Array>> {
    const images = await getStageImages(cat(`eyes-${pupilColor}`, { pupilColor }), { enabled: true, resolution: 512 });
    const slots = text(images.sideSlots);
    return { right: io.encoded.get(slots.slot_side_eye_open_right!)!, left: io.encoded.get(slots.slot_side_eye_open_left!)! };
  }

  it('朝右近側（大眼）為藍、遠側為金；朝左相反', async () => {
    const hetero = await sideEyes('heterochromia_blue_gold');
    const blue = await sideEyes('sapphire');
    const gold = await sideEyes('amber');
    /** 與單色貓逐像素比對，只數藍、金兩版不同的虹膜像素。 */
    const count = (side: 'right' | 'left') => {
      const n = { blue: 0, gold: 0 };
      const same = (a: Uint8Array, i: number) => [0, 1, 2, 3].every((c) => hetero[side][i + c] === a[i + c]);
      for (let i = 0; i < hetero[side].length; i += 4) {
        const isBlue = same(blue[side], i);
        const isGold = same(gold[side], i);
        if (isBlue && !isGold) n.blue += 1;
        if (isGold && !isBlue) n.gold += 1;
      }
      return n;
    };
    const right = count('right');
    const left = count('left');
    expect(right.gold).toBeGreaterThan(0);
    expect(right.blue).toBeGreaterThan(right.gold);
    expect(left.blue).toBeGreaterThan(0);
    expect(left.gold).toBeGreaterThan(left.blue);
  }, 60_000);
});

describe('換貓與重置', () => {
  /** 讓第一隻貓停在第一張側面圖，回傳放行函式。 */
  async function startHeld(): Promise<{ first: Promise<unknown>; release: () => void }> {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let reached!: () => void;
    const started = new Promise<void>((r) => (reached = r));
    let held = false;
    io.onFetch = async () => {
      if (held) return;
      held = true;
      reached();
      await gate;
    };
    const first = getStageImages(SHORT, { enabled: true }).catch((e: unknown) => e);
    await started;
    return { first, release };
  }

  it('較晚完成的舊載入停止下載，不覆蓋新貓', async () => {
    const { first, release } = await startHeld();
    const next = getStageImages(LONG, { enabled: true, resolution: 512 });
    const images = await next;
    const before = io.fetched.length;
    release();
    expect(await first).toMatchObject({ phase: 'cancelled' });
    expect(io.fetched.length).toBe(before);
    expect(text(images.sideSlots)).toEqual(pick(long512, SIDE_SLOT_NAMES));
    expect(getStageImages(LONG, { enabled: true, resolution: 512 })).toBe(next);
  }, 60_000);

  it('重置後舊載入停止；同一隻貓重新載入可得到完整結果', async () => {
    const { first, release } = await startHeld();
    const before = io.fetched.length;
    releaseComposeCaches();
    release();
    // 尚未開始新載入，單靠重置就必須停止
    expect(await first).toMatchObject({ phase: 'cancelled' });
    expect(io.fetched.length).toBe(before);
    const again = getStageImages(SHORT, { enabled: true, resolution: 1024 });
    expect(text((await again).sideSlots)).toEqual(pick(short1024, SIDE_SLOT_NAMES));
    expect(getStageImages(SHORT, { enabled: true, resolution: 1024 })).toBe(again);
  }, 60_000);
});

describe('合成與編碼期間換貓或重置（NB-1）', () => {
  const LONG_OPTIONS = { enabled: true, resolution: 512 } as const;
  const stageLog = (): string[] => service.COMPOSE_LOG.filter((e: { purpose: string }) => e.purpose === 'stage').map((e: { kittenId: string }) => e.kittenId);

  /** 合成剛完成時執行 `act`：服務在合成後才讀 `placeholderWarnings`。 */
  function duringCompose(view: KittenView, act: () => void): KittenView {
    return {
      kitten: view.kitten,
      get placeholderWarnings() {
        act();
        return [];
      },
    } as unknown as KittenView;
  }

  it('合成中換貓：舊呼叫取消、一張都不編碼、不寫紀錄', async () => {
    let next: Promise<unknown> | undefined;
    const first = getStageImages(duringCompose(SHORT, () => (next = getStageImages(LONG, LONG_OPTIONS))), { enabled: true });
    await expect(first).rejects.toMatchObject({ phase: 'cancelled' });
    expect(io.encodes).toBe(0);
    await next;
    expect(stageLog()).toEqual(['long']);
  }, 60_000);

  it('合成中重置：舊呼叫取消、一張都不編碼、不寫紀錄', async () => {
    const first = getStageImages(duringCompose(SHORT, releaseComposeCaches), { enabled: true });
    await expect(first).rejects.toMatchObject({ phase: 'cancelled' });
    expect(io.encodes).toBe(0);
    expect(stageLog()).toEqual([]);
  }, 60_000);

  /** 讓第一隻貓停在第 `at` 次編碼，回傳放行函式。 */
  async function holdEncode(at: number, options: { enabled: boolean }) {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let reached!: () => void;
    const started = new Promise<void>((r) => (reached = r));
    let n = 0;
    io.onEncode = async () => {
      if (++n !== at) return;
      reached();
      await gate;
    };
    const first: Promise<unknown> = getStageImages(SHORT, options).catch((e: unknown) => e);
    await started;
    return { first, release };
  }

  const POINTS = [
    ['第一張正面', 1],
    ['第一張側面', STAGE_NAMES.length + 1],
    ['最後一張側面', STAGE_NAMES.length + SIDE_SLOT_NAMES.length],
  ] as const;

  it.each(POINTS)('%s編碼中換貓：舊呼叫取消、不再編碼、不寫紀錄', async (_name, at) => {
    const { first, release } = await holdEncode(at, { enabled: true });
    await getStageImages(LONG, LONG_OPTIONS);
    const before = io.encodes;
    release();
    expect(await first).toMatchObject({ phase: 'cancelled' });
    expect(io.encodes).toBe(before);
    expect(stageLog()).toEqual(['long']);
  }, 60_000);

  it.each(POINTS)('%s編碼中重置：舊呼叫取消、不再編碼、不寫紀錄', async (_name, at) => {
    const { first, release } = await holdEncode(at, { enabled: true });
    releaseComposeCaches();
    release();
    expect(await first).toMatchObject({ phase: 'cancelled' });
    expect(io.encodes).toBe(at);
    expect(stageLog()).toEqual([]);
  }, 60_000);

  it('只開正面：編碼中換貓，舊呼叫照常完成並寫紀錄', async () => {
    const { first, release } = await holdEncode(1, { enabled: false });
    await getStageImages(LONG);
    release();
    expect(((await first) as { slots: unknown[] }).slots).toHaveLength(STAGE_NAMES.length);
    expect(stageLog()).toEqual(['long', 'short']);
  }, 60_000);
});

describe('臉部線稿（#395）', () => {
  const FILES = FACE_LINE_SLOT_NAMES.map((n) => `${n}.png`);
  const faceFetches = (): string[] => io.fetched.filter((f) => FILES.includes(f)).sort();
  type Face = { slot: string; pngBytes: Uint8Array };
  /** 重新載入模組，讓原圖單例回到未載入狀態。 */
  async function freshService() {
    vi.resetModules();
    const s = await import(SERVICE_PATH);
    io.fetched.length = 0;
    return s;
  }

  it.each([false, true])('側面 enabled=%s：9 張齊全，位元組等於原始檔', async (enabled) => {
    const { faceSlots } = (await getStageImages(SHORT, { enabled })) as { faceSlots: Face[] };
    expect(faceSlots.map((s) => s.slot)).toEqual([...FACE_LINE_SLOT_NAMES]);
    for (const s of faceSlots) expect(Buffer.from(s.pngBytes).equals(readFileSync(PATHS.get(`${s.slot}.png`)!)), s.slot).toBe(true);
  }, 60_000);

  /** 換色後的像素須等於共用規則直接算出的結果；不換色的槽沿用原位元組。 */
  it.each([
    ['黑貓全部換色', 'solid', '#2B2B2B', '#585858', '#585858'],
    ['深色燕尾只換閉眼線', 'bicolor_tuxedo', '#2B2B2B', null, '#585858'],
    ['深色三花不換', 'calico', '#2B2B2B', null, null],
    ['未知花色回退後才判斷', 'no_such_coat', '#523A2C', '#8D644C', '#8D644C'],
  ])('%s', async (_name, coatPattern, primaryHex, mouth, eyes) => {
    const view = cat(`line-${coatPattern}`, { coatPattern });
    Object.assign(view.kitten.genetics.appearance.colorParams, { primaryHex });
    const { faceSlots } = (await getStageImages(view)) as { faceSlots: Face[] };
    expect(faceSlots.map((s) => s.slot)).toEqual([...FACE_LINE_SLOT_NAMES]);
    for (const { slot, pngBytes } of faceSlots) {
      const original = readFileSync(PATHS.get(`${slot}.png`)!);
      const hex = slot.startsWith('mouth_') ? mouth : eyes;
      if (hex === null) {
        expect(Buffer.from(pngBytes).equals(original), slot).toBe(true);
        continue;
      }
      const { width, height, data } = pngjs.PNG.sync.read(original);
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
      const want = recolorFaceLine({ width, height, data: new Uint8Array(data) }, { r, g, b });
      expect(new TextDecoder().decode(pngBytes), slot).toBe(digest(want));
      expect(digest(want), slot).not.toBe(digest({ width, height, data: new Uint8Array(data) }));
    }
  }, 60_000);

  it('換色失敗指出槽名與階段', async () => {
    const { recolorFaceLineSlots } = await import('../src/compositing/kitten-compositor');
    const originals = [{ slot: FACE_LINE_SLOT_NAMES[0], pngBytes: new Uint8Array(), origin: 't' }];
    const colors = { ...look(SHORT).colorParams, primaryHex: '#2B2B2B' };
    const ok = async () => ({ width: 1, height: 1, data: new Uint8Array(4) });
    const fail = async () => {
      throw new Error('x');
    };
    const run = (decodePng: typeof ok, encodePng: () => Promise<Uint8Array>) =>
      recolorFaceLineSlots(originals, 'solid', colors, { decodePng, encodePng }, () => undefined);
    await expect(run(fail, fail)).rejects.toMatchObject({ phase: 'asset-decode', message: expect.stringContaining(FACE_LINE_SLOT_NAMES[0]) });
    await expect(run(ok, fail)).rejects.toMatchObject({ phase: 'encode', message: expect.stringContaining(FACE_LINE_SLOT_NAMES[0]) });
  });

  it('換貓與重置：共用同一份位元組，不重複下載也不累加', async () => {
    const a = (await getStageImages(SHORT)).faceSlots as Face[];
    const b = (await getStageImages(LONG)).faceSlots as Face[];
    releaseComposeCaches();
    const c = (await getStageImages(SHORT)).faceSlots as Face[];
    for (const other of [b, c]) {
      expect(other).toHaveLength(9);
      other.forEach((s, i) => expect(s.pngBytes).toBe(a[i]!.pngBytes));
    }
    expect(faceFetches()).toEqual([]);
  }, 60_000);

  it('同時要求只下載一次；缺一張即失敗並指出檔名，修好後可重試', async () => {
    const s = await freshService();
    const victim = 'mouth_expr__yawn__linework.png';
    io.onFetch = async (file) => {
      if (file === victim) throw new Error('HTTP 404');
    };
    await expect(s.faceLineSlotsFor(SHORT)).rejects.toMatchObject({ phase: 'asset-fetch', message: expect.stringContaining(victim) });
    await expect(s.getStageImages(SHORT)).rejects.toMatchObject({ phase: 'asset-fetch', message: expect.stringContaining(victim) });
    io.onFetch = async () => undefined;
    io.fetched.length = 0;
    await Promise.all([s.faceLineSlotsFor(SHORT), s.faceLineSlotsFor(LONG)]);
    expect(faceFetches()).toEqual([...FILES].sort());
  }, 60_000);

  it('對照表沒有這張：指出檔名', async () => {
    const { loadFaceLineSlots } = await import('../src/compositing/kitten-compositor');
    await expect(loadFaceLineSlots({ files: {}, fetchBytes: async () => new Uint8Array() })).rejects.toMatchObject({
      phase: 'asset-fetch',
      message: expect.stringContaining('找不到臉部線稿'),
    });
  });
});

describe('D3 舞台入口與側面退回（派工包 §5.4）', () => {
  const nameOf = (s: { slot: string }): string => s.slot;
  const front = [...STAGE_NAMES, ...FACE_LINE_SLOT_NAMES] as string[];
  const all = [...front, ...SIDE_SLOT_NAMES] as string[];
  beforeEach(() => {
    SIDE_FALLBACK_LOG.length = 0;
  });

  it('側面齊全：正面與側面槽一起交給舞台', async () => {
    const slots = await loadStageSlots(SHORT, () => false, { enabled: true });
    expect(slots.map(nameOf)).toEqual(all);
    expect(SIDE_FALLBACK_LOG).toHaveLength(0);
  }, 60_000);

  it('預設使用三端共用選項（已開啟）：帶側面槽', async () => {
    expect((await loadStageSlots(SHORT, () => false)).map(nameOf)).toEqual(all);
    expect(SIDE_FALLBACK_LOG).toHaveLength(0);
  }, 60_000);

  it('指定關閉：只有正面，不下載側面', async () => {
    expect((await loadStageSlots(SHORT, () => false, { enabled: false })).map(nameOf)).toEqual(front);
    expect(sideFetches()).toEqual([]);
  }, 60_000);

  it('素材全缺：用正面圖，不算錯誤', async () => {
    const saved = { ...io.sideUrls };
    try {
      for (const k of Object.keys(saved)) delete io.sideUrls[k];
      expect((await loadStageSlots(SHORT, () => false, { enabled: true })).map(nameOf)).toEqual(front);
      expect(SIDE_FALLBACK_LOG).toHaveLength(0);
    } finally {
      Object.assign(io.sideUrls, saved);
    }
  }, 60_000);

  it('缺一張素材、下載失敗：記一次警告，改取正面圖', async () => {
    const saved = { ...io.sideUrls };
    try {
      delete io.sideUrls['side_tail__fluffy_plume__fur_base.png'];
      expect((await loadStageSlots(SHORT, () => false, { enabled: true })).map(nameOf)).toEqual(front);
      expect(SIDE_FALLBACK_LOG).toHaveLength(1);
    } finally {
      Object.assign(io.sideUrls, saved);
    }
    releaseComposeCaches();
    SIDE_FALLBACK_LOG.length = 0;
    io.onFetch = async (file) => {
      if (file.startsWith('side_torso')) throw new Error('HTTP 404');
    };
    expect((await loadStageSlots(SHORT, () => false, { enabled: true })).map(nameOf)).toEqual(front);
    expect(SIDE_FALLBACK_LOG).toHaveLength(1);
  }, 60_000);

  it('換貓或重置造成的取消：不重試、不記警告', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let reached!: () => void;
    const started = new Promise<void>((r) => (reached = r));
    io.onFetch = async (file) => {
      if (!file.startsWith('side_')) return;
      reached();
      await gate;
    };
    const first = loadStageSlots(SHORT, () => false, { enabled: true }).catch((e: unknown) => e);
    await started;
    releaseComposeCaches();
    release();
    expect(await first).toMatchObject({ phase: 'cancelled' });
    expect(SIDE_FALLBACK_LOG).toHaveLength(0);
  }, 60_000);

  it('呼叫端已離開：失敗也不重試', async () => {
    io.onFetch = async (file) => {
      if (file.startsWith('side_torso')) throw new Error('HTTP 404');
    };
    await expect(loadStageSlots(SHORT, () => true, { enabled: true })).rejects.toThrow('HTTP 404');
    expect(SIDE_FALLBACK_LOG).toHaveLength(0);
  }, 60_000);

  const fake = (names: readonly string[]) => names.map((slot) => ({ slot }));

  it('舞台載入 56 槽失敗：只帶正面與 9 張臉部線稿重新載入一次', async () => {
    const calls: string[][] = [];
    const value = await mountWithSideFallback(fake(all), async (s: { slot: string }[]) => {
      calls.push(s.map(nameOf));
      if (s.length > front.length) throw new Error('rive-load');
      return 'ok';
    }, () => false);
    expect(value).toBe('ok');
    expect(calls).toEqual([all, front]);
    expect([all.length, front.length]).toEqual([56, 36]);
    expect(SIDE_FALLBACK_LOG).toHaveLength(1);
  });

  it.each([
    ['重載仍失敗', all, false, 2],
    ['本來就只有正面', front, false, 1],
    ['已取消', all, true, 1],
  ] as const)('舞台載入%s：拋出錯誤', async (_n, names, cancelled, count) => {
    const mount = vi.fn(async (_s: unknown) => {
      throw new Error('rive-load');
    });
    await expect(mountWithSideFallback(fake(names), mount, () => cancelled)).rejects.toThrow('rive-load');
    expect(mount).toHaveBeenCalledTimes(count);
  });

  it('載入 effect 走上述兩個函式', () => {
    const src = readFileSync(join(import.meta.dirname, '..', 'src', 'rive-stage', 'RiveStage.tsx'), 'utf8');
    expect(src).toMatch(/loadStageSlots\(kitten, \(\) => cancelled, undefined, level\)/);
    expect(src).toMatch(/mountWithSideFallback\(\s*slots,/);
  });
});
