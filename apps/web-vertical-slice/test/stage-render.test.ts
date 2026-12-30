/**
 * 舞台用圖純函式：只載入這隻貓需要的圖層，輸出須與載入全部母片的現行流程逐位元組相同。
 * 以真實素材比對；PNG 編碼以「尺寸＋原始像素」的 SHA-256 代替。
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import {
  FACE_LINE_SLOT_NAMES,
  PATTERN_MASK_LAYERS,
  SIDE_SLOT_NAMES,
  geneticVisualOptions,
  planSideLoad,
  resolveSideLoadOptions,
  resolveVisualOptions,
  type CatCompositor,
  type RgbaImage,
} from '@shinuan/cat-compositor';
import pngjs from 'pngjs';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  CompositingError,
  composeKitten,
  compositorLayerFiles,
  createKittenCompositor,
  encodeSideSlots,
  encodeSlots,
  loadAssetPool,
  loadFaceLineSlots,
  loadSidePool,
  recolorFaceLineSlots,
  type LoadedPool,
} from '../src/compositing/kitten-compositor';
import { listStageLayers, renderStageImages, type StageRenderInput, type StageRenderIo, type StageRenderResult } from '../src/compositing/stage-render';

const CATS = join(import.meta.dirname, '..', '..', '..', 'assets', 'cats');
const filesIn = (...dirs: string[]): Record<string, string> =>
  Object.fromEntries(dirs.flatMap((d) => readdirSync(join(CATS, d)).filter((f) => f.endsWith('.png')).map((f) => [f, join(CATS, d, f)])));
const PART_FILES = filesIn('exotic_flat_face', 'shared_variants', 'poses', 'limb_masks', 'pattern_masks');
const SIDE_FILES = filesIn('side_rig');
const PART_NAMES = new Set(compositorLayerFiles(PART_FILES).map(([f]) => f.replace(/\.png$/, '')));

const OFF = resolveSideLoadOptions();
const SIDE_512 = resolveSideLoadOptions({ enabled: true, resolution: 512 });
const SIDE_1024 = resolveSideLoadOptions({ enabled: true, resolution: 1024 });

type Genetics = StageRenderInput['genetics'];

function genetics(over: Record<string, unknown> = {}, colors: Record<string, unknown> = {}): Genetics {
  const appearance = {
    head: 'flat_face',
    ears: 'small_round',
    eyes: 'big_round',
    pupilColor: 'amber',
    coatPattern: 'solid',
    tail: 'short_bobtail',
    body: 'chubby',
    colorParams: { primaryHex: '#E89246', secondaryHex: '#2E2E2E', lightnessDelta: 0, saturationDelta: 0 },
    ...over,
  };
  return { appearance, ...colors } as unknown as Genetics;
}

const fetchBytes = async (path: string): Promise<Uint8Array> => new Uint8Array(readFileSync(path));
async function decodePng(bytes: Uint8Array): Promise<RgbaImage> {
  const p = pngjs.PNG.sync.read(Buffer.from(bytes));
  return { width: p.width, height: p.height, data: new Uint8Array(p.data.buffer, p.data.byteOffset, p.data.byteLength) };
}
async function encodePng(img: RgbaImage): Promise<Uint8Array> {
  return new TextEncoder().encode(`${img.width}x${img.height}:${createHash('sha256').update(img.data).digest('hex')}`);
}
const now = (): number => performance.now();

function recordingIo(over: Partial<StageRenderIo> = {}): { io: StageRenderIo; fetched: string[] } {
  const fetched: string[] = [];
  return {
    fetched,
    io: {
      fetchBytes: (url) => {
        fetched.push(basename(url));
        return fetchBytes(url);
      },
      decodePng,
      encodePng,
      now,
      ...over,
    },
  };
}
const input = (g: Genetics, side = OFF): StageRenderInput => ({ genetics: g, side, partFiles: PART_FILES, sideFiles: SIDE_FILES });

/** 槽位 → 內容，方便比對時指出是哪一槽不同。 */
function readable(r: Omit<StageRenderResult, 'composeMs' | 'encodeMs'>) {
  const text = (b: Uint8Array): string => (b.length < 100 ? new TextDecoder().decode(b) : createHash('sha256').update(b).digest('hex'));
  return {
    slots: r.slots.map((s) => [s.slot, s.origin, text(s.pngBytes)]),
    faceSlots: r.faceSlots.map((s) => [s.slot, s.origin, text(s.pngBytes)]),
    sideSlots: r.sideSlots.map((s) => [s.slot, text(s.pngBytes)]),
    sideReady: r.sideReady,
    warnings: r.warnings,
  };
}

let full: LoadedPool;
let frontCompositor: CatCompositor;

beforeAll(async () => {
  full = await loadAssetPool({ files: PART_FILES, fetchBytes, decodePng }, now);
  frontCompositor = createKittenCompositor(full.pool);
}, 180_000);

/** 現行流程：全部母片建池後合成（與 `compose-service.ts` 的 `prepareStage` 同樣的呼叫）。 */
async function current(g: Genetics, side = OFF) {
  const { appearance } = g;
  const plan = planSideLoad({ options: side, availableNames: Object.keys(SIDE_FILES).map((f) => f.replace(/\.png$/, '')), appearance, mainLayerKeys: full.pool.layers });
  const sidePool = plan.layers === null ? undefined : await loadSidePool({ files: SIDE_FILES, fetchBytes, decodePng }, plan.layers, plan.resolution);
  const compositor = sidePool ? createKittenCompositor(full.pool, sidePool) : frontCompositor;
  const composed = composeKitten(compositor, appearance, now, true, sidePool !== undefined, geneticVisualOptions(g));
  const faceSlots = await recolorFaceLineSlots(
    await loadFaceLineSlots({ files: PART_FILES, fetchBytes }),
    resolveVisualOptions(appearance).coatPattern,
    appearance.colorParams,
    { decodePng, encodePng },
    () => undefined,
  );
  return {
    slots: await encodeSlots(composed, encodePng),
    faceSlots,
    sideSlots: sidePool ? await encodeSideSlots(composed, encodePng) : [],
    sideReady: sidePool !== undefined,
    warnings: composed.warnings,
  };
}

const seenMasks = new Set<string>();

async function expectSame(g: Genetics, side = OFF): Promise<StageRenderResult> {
  // 正面母片沿用已解碼的同一份像素，縮短測試時間；側面與臉部線稿照常解碼。
  const names = new WeakMap<Uint8Array, string>();
  const fetched: string[] = [];
  const { io } = recordingIo({
    fetchBytes: async (url) => {
      const bytes = await fetchBytes(url);
      fetched.push(basename(url));
      names.set(bytes, basename(url, '.png'));
      return bytes;
    },
    decodePng: async (bytes) => full.pool.layers.get(names.get(bytes) ?? '') ?? decodePng(bytes),
  });
  const actual = await renderStageImages(input(g, side), io);
  expect(readable(actual)).toEqual(readable(await current(g, side)));
  expect(actual.slots).toHaveLength(24);
  expect(actual.faceSlots.map((s) => s.slot)).toEqual([...FACE_LINE_SLOT_NAMES]);
  expect(new Set(fetched).size, '不重複下載').toBe(fetched.length);
  for (const f of fetched) if (f.includes('__mask_') && !f.startsWith('side_')) seenMasks.add(f);
  return actual;
}

/** 5 組外觀合起來涵蓋所有頭、耳、眼、身體、尾巴與短腿四肢。 */
const LOOKS = [
  { head: 'flat_face', ears: 'small_round', eyes: 'big_round', body: 'chubby', tail: 'short_bobtail', pupilColor: 'amber' },
  { head: 'chubby_round', ears: 'folded_tip', eyes: 'almond', body: 'short_legs', tail: 'kinked_kirin', pupilColor: 'emerald' },
  { head: 'square_muzzle', ears: 'tufted_large', eyes: 'droopy_cute', body: 'giant_fluffy', tail: 'fluffy_plume', pupilColor: 'sapphire' },
  { head: 'standard_round', ears: 'pointed_medium', eyes: 'almond', body: 'normal', tail: 'long_straight', pupilColor: 'heterochromia_blue_gold' },
  { head: 'standard_round', ears: 'pointed_medium', eyes: 'big_round', body: 'large_fluffy', tail: 'fluffy_plume', pupilColor: 'copper' },
] as const;

describe('與載入全部母片的結果逐位元組相同', () => {
  for (const coatPattern of Object.keys(PATTERN_MASK_LAYERS)) {
    it(`${coatPattern}：全部部位變體`, async () => {
      for (const look of LOOKS) await expectSame(genetics({ ...look, coatPattern }));
    }, 180_000);

    it(`${coatPattern}：側面、深色毛、無次要色`, async () => {
      const r = await expectSame(
        genetics({ ...LOOKS[2], coatPattern, colorParams: { primaryHex: '#1E1C1C', secondaryHex: null, lightnessDelta: 0, saturationDelta: 0 } }),
        SIDE_512,
      );
      expect(r.sideReady).toBe(true);
      expect(r.sideSlots.map((s) => s.slot)).toEqual([...SIDE_SLOT_NAMES]);
    }, 180_000);
  }

  it('上列案例已用到正面與舞台姿勢的每一張花紋遮罩', () => {
    const unusedPoses = /^body_torso__pose_(side_crouch|turn_\w+?)__/;
    const all = Object.keys(PART_FILES).filter((f) => f.includes('__mask_') && !unusedPoses.test(f));
    const reachable = all.filter((f) => {
      const layer = f.replace(/\.png$/, '').split('__')[2]!;
      return Object.values(PATTERN_MASK_LAYERS).some((m) => m.includes(layer));
    });
    expect(reachable.filter((f) => !seenMasks.has(f))).toEqual([]);
    expect(seenMasks.size).toBeGreaterThan(50);
  });

  it('側面 1024、短腿', async () => {
    await expectSame(genetics({ ...LOOKS[1], coatPattern: 'calico' }), SIDE_1024);
  }, 180_000);

  it('遺傳鼻色與肉球色（含斑駁）', async () => {
    const spotted = { hex: '#D98C8C', secondaryHex: '#3A2A2A' };
    const plain = await expectSame(genetics());
    const colored = await expectSame(genetics({}, { noseColor: spotted, pawPadColor: spotted }), SIDE_512);
    const changed = colored.slots.filter((s, i) => !Buffer.from(s.pngBytes).equals(Buffer.from(plain.slots[i]!.pngBytes))).map((s) => s.slot);
    expect(changed).toContain('slot_nose');
    expect(changed.length).toBeGreaterThan(1);
  }, 180_000);

  it('深色貓的臉部線稿有換色，淺色貓沿用原檔', async () => {
    const original = await loadFaceLineSlots({ files: PART_FILES, fetchBytes });
    const same = (r: StageRenderResult): number => r.faceSlots.filter((s, i) => Buffer.from(s.pngBytes).equals(Buffer.from(original[i]!.pngBytes))).length;
    expect(same(await expectSame(genetics()))).toBe(9);
    expect(same(await expectSame(genetics({ colorParams: { primaryHex: '#1E1C1C', secondaryHex: null, lightnessDelta: 0, saturationDelta: 0 } })))).toBe(0);
  }, 180_000);

  it('未知的變體與花紋：回退結果與警告相同', async () => {
    const r = await expectSame(genetics({ head: 'x', ears: 'x', eyes: 'x', body: 'x', tail: 'x', coatPattern: 'x', pupilColor: 'x' }));
    expect(r.warnings.length).toBeGreaterThanOrEqual(7);
  }, 180_000);
});

describe('只載入需要的圖層', () => {
  it('下載的檔案就是清單加 9 張臉部線稿，且遠少於全部母片', async () => {
    const g = genetics({ ...LOOKS[3], coatPattern: 'tabby_mackerel' });
    const { io, fetched } = recordingIo();
    const r = await renderStageImages(input(g), io);
    const { load, placeholders } = listStageLayers(g.appearance, {}, PART_NAMES);
    expect([...fetched].sort()).toEqual([...load, ...FACE_LINE_SLOT_NAMES].map((n) => `${n}.png`).sort());
    expect(load.length).toBeLessThan(PART_NAMES.size / 3);
    expect(placeholders.filter((n) => load.includes(n))).toEqual([]);
    expect(load.filter((n) => n.includes('__mask_') && !n.endsWith('__mask_tabby_mackerel'))).toEqual([]);
    expect({ sideReady: r.sideReady, sideSlots: r.sideSlots }).toEqual({ sideReady: false, sideSlots: [] });
  }, 60_000);

  it('側面素材全缺時維持正面', async () => {
    const r = await renderStageImages({ ...input(genetics(), SIDE_512), sideFiles: {} }, recordingIo().io);
    expect(r.sideReady).toBe(false);
    expect(r.slots).toHaveLength(24);
  }, 60_000);
});

describe('錯誤與取消', () => {
  const phaseOf = async (i: StageRenderInput, over: Partial<StageRenderIo>): Promise<string> => {
    const e: unknown = await renderStageImages(i, recordingIo(over).io).then(() => null, (err: unknown) => err);
    expect(e).toBeInstanceOf(CompositingError);
    return (e as CompositingError).phase;
  };
  const fail = async (): Promise<never> => {
    throw new Error('失敗');
  };

  it('讀取、解碼、尺寸、編碼失敗各自回報階段', async () => {
    const i = input(genetics());
    expect(await phaseOf(i, { fetchBytes: fail })).toBe('asset-fetch');
    expect(await phaseOf(i, { decodePng: fail })).toBe('asset-decode');
    expect(await phaseOf(i, { decodePng: async () => ({ width: 1, height: 1, data: new Uint8Array(4) }) })).toBe('asset-pool');
    expect(await phaseOf(i, { encodePng: fail })).toBe('encode');
    expect(await phaseOf({ ...i, partFiles: {} }, {})).toBe('asset-fetch');
  }, 60_000);

  it('缺臉部線稿、側面素材不完整、側面讀取失敗都算讀取失敗', async () => {
    const { [`${FACE_LINE_SLOT_NAMES[0]}.png`]: _line, ...noLine } = PART_FILES;
    expect(await phaseOf({ ...input(genetics()), partFiles: noLine }, {})).toBe('asset-fetch');
    const partial = Object.fromEntries(Object.entries(SIDE_FILES).slice(1));
    expect(await phaseOf({ ...input(genetics(), SIDE_512), sideFiles: partial }, {})).toBe('asset-fetch');
    expect(await phaseOf(input(genetics(), SIDE_512), { fetchBytes: (u) => (basename(u).startsWith('side_') ? fail() : fetchBytes(u)) })).toBe('asset-fetch');
  }, 60_000);

  it('下載途中取消：立即停止下載', async () => {
    let count = 0;
    const phase = await phaseOf(input(genetics()), {
      fetchBytes: (u) => {
        count += 1;
        return fetchBytes(u);
      },
      throwIfCancelled: () => {
        if (count >= 3) throw new CompositingError('cancelled', '已取消');
      },
    });
    expect(phase).toBe('cancelled');
    expect(count).toBe(3);
  }, 60_000);

  it('編碼途中取消：回報 cancelled 而非 encode', async () => {
    let encodes = 0;
    const phase = await phaseOf(input(genetics()), {
      encodePng: (img) => {
        encodes += 1;
        return encodePng(img);
      },
      throwIfCancelled: () => {
        if (encodes >= 2) throw new CompositingError('cancelled', '已取消');
      },
    });
    expect(phase).toBe('cancelled');
    expect(encodes).toBe(2);
  }, 60_000);
});
