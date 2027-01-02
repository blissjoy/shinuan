/**
 * 舞台製圖 Worker 的接線：以真實素材走完 `compose-service`，用假的 Worker 驗證取消、釋放、退回主執行緒與結束 Worker。
 * 假 Worker 的 `real` 模式直接執行 `stage-worker.ts`，收送的資料都經過 `structuredClone`；PNG 編碼以像素雜湊代替。
 */
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { KittenView } from '@shinuan/adoption-flow';
import { BODY_LEVEL_SLOTS, SIDE_WALK_LOAD_OPTIONS, type RgbaImage } from '@shinuan/cat-compositor';
import pngjs from 'pngjs';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const CATS = join(import.meta.dirname, '..', '..', '..', 'assets', 'cats');
const PATHS = new Map(
  ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks', 'pattern_masks', 'side_rig'].flatMap((d) =>
    readdirSync(join(CATS, d)).filter((f) => f.endsWith('.png')).map((f) => [f, join(CATS, d, f)] as const),
  ),
);

const io = vi.hoisted(() => ({ fetched: [] as string[], onFetch: (() => undefined) as () => unknown, fault: null as string | null }));

vi.mock('../src/compositing/faults', () => ({ activeFault: () => io.fault }));
vi.mock('../src/compositing/browser-codec', () => ({
  fetchBytes: async (url: string) => {
    io.fetched.push(url);
    await io.onFetch();
    return new Uint8Array(readFileSync(PATHS.get(basename(url.split('?')[0]!))!));
  },
  decodePng: async (bytes: Uint8Array): Promise<RgbaImage> => {
    const p = pngjs.PNG.sync.read(Buffer.from(bytes));
    return { width: p.width, height: p.height, data: new Uint8Array(p.data.buffer, p.data.byteOffset, p.data.byteLength) };
  },
  encodePng: async (img: RgbaImage) => Uint8Array.from(Buffer.from(`${img.width}:${createHash('sha256').update(img.data).digest('hex')}`)),
  rgbaToObjectUrl: async () => 'blob:test',
  drawPngLayers: async (_size: number, layers: { cx: number }[]) => `blob:still-${layers.length}`,
}));

type Handler = ((event: unknown) => void) | null;
type Message = { partFiles: Record<string, string>; sideFiles: Record<string, string> };

/** `real` 執行真正的 worker 程式；`hold` 不回應，由測試自行觸發事件。 */
let mode: 'real' | 'hold' | 'throw' | 'throw-post' = 'hold';
let workers: FakeWorker[] = [];
/** `real` 模式一次只跑一個。 */
let current: FakeWorker | null = null;

class FakeWorker {
  onmessage: Handler = null;
  onerror: Handler = null;
  onmessageerror: Handler = null;
  terminated = 0;
  message!: Message;
  readonly url: string;
  readonly options: unknown;
  constructor(url: URL, options: unknown) {
    if (mode === 'throw') throw new Error('建立失敗');
    this.url = String(url);
    this.options = options;
    workers.push(this);
  }
  postMessage(message: Message): void {
    if (mode === 'throw-post') throw new Error('送出失敗');
    this.message = structuredClone(message);
    if (mode !== 'real') return;
    current = this;
    scope.onmessage!({ data: this.message });
  }
  terminate(): void {
    this.terminated += 1;
  }
}
const scope = {
  onmessage: null as Handler,
  postMessage(reply: unknown, transfer: ArrayBuffer[] = []): void {
    current!.onmessage!({ data: structuredClone(reply, { transfer }) });
  },
};

vi.stubGlobal('self', scope);
vi.stubGlobal('location', { href: 'http://app.test/index.html', search: '' });
// 路徑不寫成字面常數：這兩個檔案用到瀏覽器型別，由網頁套件自己檢查。
const WORKER_PATH: string = '../src/compositing/stage-worker';
const SERVICE_PATH: string = '../src/compositing/compose-service';
await import(WORKER_PATH);
const EARLY_PATH: string = '../src/compositing/early-stage';
const { createWebEarlyStage } = await import(EARLY_PATH);
const { COMPOSE_LOG, getStageImages, peekCardImageUrl, releaseComposeCaches, releaseStageImages } = await import(SERVICE_PATH);
afterAll(() => vi.unstubAllGlobals());

const cat = (kittenId: string, over: Record<string, unknown> = {}): KittenView =>
  ({
    kitten: {
      kittenId,
      genetics: {
        appearance: {
          head: 'standard_round',
          ears: 'pointed_medium',
          eyes: 'almond',
          pupilColor: 'heterochromia_blue_gold',
          coatPattern: 'calico',
          tail: 'long_straight',
          body: 'normal',
          colorParams: { primaryHex: '#E89246', secondaryHex: '#2E2E2E', lightnessDelta: 0, saturationDelta: 0 },
          ...over,
        },
      },
    },
    placeholderWarnings: [],
  }) as unknown as KittenView;
const A = cat('a');
const B = cat('b');
/** 深色毛：臉部線稿要換色。 */
const DARK = cat('dark', { coatPattern: 'solid', colorParams: { primaryHex: '#242424', secondaryHex: null, lightnessDelta: 0, saturationDelta: 0 } });
const SIDE = { enabled: true, resolution: 512 } as const;

const settle = (p: Promise<unknown>): Promise<unknown> => p.catch((e: unknown) => e);
/** 讓已排入的 Promise 回呼跑完。 */
const flush = (): Promise<void> => new Promise((r) => setImmediate(r));
const CANCELLED = { phase: 'cancelled' };

beforeEach(() => {
  releaseStageImages(A);
  releaseStageImages(B);
  releaseStageImages(DARK);
  releaseComposeCaches();
  vi.stubGlobal('Worker', FakeWorker);
  mode = 'hold';
  workers = [];
  io.fetched.length = 0;
  io.onFetch = () => undefined;
  io.fault = null;
});

/** 沒有 Worker 時的現有做法。 */
async function onMain(view: KittenView, side?: object, level?: number) {
  vi.stubGlobal('Worker', undefined);
  releaseStageImages(view);
  return getStageImages(view, side, level);
}

describe('體型等級（SHINUAN-HOME-LIFE-01 F3b）', () => {
  it('等級 2：Worker 與主執行緒相同；軀幹、胸毛、後腿為 1280，頭與等級 0 相同', async () => {
    mode = 'real';
    type Images = { slots: { slot: string; pngBytes: Uint8Array }[]; sideSlots: { slot: string; pngBytes: Uint8Array }[] };
    const read = (r: Images): Map<string, string> => new Map([...r.slots, ...r.sideSlots].map((s) => [s.slot, new TextDecoder().decode(s.pngBytes)]));
    // 有胸毛的體型。
    const fluffy = cat('fluffy', { body: 'large_fluffy' });
    const fat = await getStageImages(fluffy, SIDE, 2);
    const fatBySlot = read(fat);
    const thinBySlot = read(await getStageImages(fluffy, SIDE, 0));
    expect([...fatBySlot].filter(([, v]) => v.startsWith('1280:')).map(([k]) => k).sort()).toEqual(['slot_body_torso', 'slot_chest_ruff', 'slot_leg_L', 'slot_leg_R']);
    expect([...thinBySlot].filter(([, v]) => v.startsWith('1280:'))).toEqual([]);
    const changed = [...fatBySlot].filter(([k, v]) => thinBySlot.get(k) !== v).map(([k]) => k);
    expect(changed).toEqual(expect.arrayContaining(['slot_body_torso', 'slot_pose_loaf', 'slot_side_torso']));
    expect(changed.filter((slot) => !(BODY_LEVEL_SLOTS as readonly string[]).includes(slot))).toEqual([]);
    expect(await onMain(fluffy, SIDE, 2)).toEqual(fat);
  }, 120_000);

  it('快取分等級；等級 0 與省略等級是同一份', () => {
    const thin = getStageImages(A);
    expect(getStageImages(A, undefined, 0)).toBe(thin);
    const fat = getStageImages(A, undefined, 2);
    expect(fat).not.toBe(thin);
    expect(getStageImages(A, undefined, 2)).toBe(fat);
    expect(workers.map((w) => (w.message as unknown as { bodyLevel: number }).bodyLevel)).toEqual([0, 2]);
    void settle(thin);
    void settle(fat);
  });

  it('變胖的貓做好舞台圖後才有該等級的靜止圖，不拿瘦的代替；重置後清掉', async () => {
    mode = 'real';
    expect(peekCardImageUrl(A, 2)).toBeNull();
    await getStageImages(A, undefined, 2);
    // 身體 15 槽加嘴與鬍鬚。
    await vi.waitFor(() => expect(peekCardImageUrl(A, 2)).toBe('blob:still-17'));
    expect(peekCardImageUrl(A)).toBeNull();
    expect(peekCardImageUrl(A, 1)).toBeNull();
    releaseComposeCaches();
    expect(peekCardImageUrl(A, 2)).toBeNull();
  }, 60_000);
});

describe('在 Worker 製作', () => {
  it.each([
    ['側面開啟', A, SIDE],
    ['只開正面、線稿換色', DARK, undefined],
  ] as const)('%s：結果與主執行緒做法逐位元組相同，只載入需要的圖層，做完就結束', async (_name, view, side) => {
    mode = 'real';
    const images = await getStageImages(view, side);
    expect(workers).toHaveLength(1);
    const [worker] = workers;
    expect(worker!.url).toMatch(/\/stage-worker\.ts$/);
    expect(worker!.options).toEqual({ type: 'module' });
    expect(worker!.terminated).toBe(1);
    const urls = [...Object.values(worker!.message.partFiles), ...Object.values(worker!.message.sideFiles)];
    expect(urls.length).toBeGreaterThan(325);
    expect(urls.filter((u) => !u.startsWith('http://app.test/'))).toEqual([]);
    // 沒有另外建立整份資產池。
    expect(io.fetched.every((u) => u.startsWith('http://app.test/'))).toBe(true);
    expect(io.fetched.length).toBeLessThan(urls.length / 2);
    expect(COMPOSE_LOG).toMatchObject([{ kittenId: view.kitten.kittenId, purpose: 'stage', runner: { kind: 'worker' } }]);
    expect(getStageImages(view, side)).toBe(getStageImages(view, side));
    expect(workers).toHaveLength(1);

    const main = await onMain(view, side);
    expect(images).toEqual(main);
    expect(images.sideReady).toBe(side !== undefined);
    expect(COMPOSE_LOG[1]).toMatchObject({ runner: { kind: 'main', reason: '不支援 Web Worker' } });
    expect(COMPOSE_LOG[1].runtimeWarnings).toEqual(COMPOSE_LOG[0].runtimeWarnings);
    expect(COMPOSE_LOG[1].comparison).toEqual(COMPOSE_LOG[0].comparison);
  }, 120_000);
});

describe('取消與釋放', () => {
  it.each([undefined, SIDE])('releaseStageImages（側面 %o）：立即結束 Worker、以 cancelled 結束、不退回重做', async (side) => {
    const first = settle(getStageImages(A, side));
    expect(releaseStageImages(A)).toBe(true);
    expect(workers[0]!.terminated).toBe(1);
    // 結束後才送達的訊息不得有作用。
    workers[0]!.onmessage!({ data: { ok: false, error: '遲到' } });
    expect(await first).toMatchObject(CANCELLED);
    await flush();
    expect(io.fetched).toEqual([]);
    expect(COMPOSE_LOG).toEqual([]);
    expect(releaseStageImages(A)).toBe(false);

    const again = settle(getStageImages(A, side));
    expect(workers).toHaveLength(2);
    // 舊的那次結束後不得清掉新的快取。
    await flush();
    void settle(getStageImages(A, side));
    expect(workers).toHaveLength(2);
    releaseStageImages(A);
    expect(await again).toMatchObject(CANCELLED);
  });

  it('只釋放指定的貓：別隻不受影響；同一隻的多次製作一起取消', async () => {
    const a = settle(getStageImages(A));
    const b1 = settle(getStageImages(B));
    const b2 = settle(getStageImages(B, SIDE));
    expect(workers.map((w) => w.terminated)).toEqual([0, 0, 0]);
    expect(releaseStageImages(DARK)).toBe(false);
    expect(releaseStageImages(B)).toBe(true);
    expect(workers.map((w) => w.terminated)).toEqual([0, 1, 1]);
    expect(await b1).toMatchObject(CANCELLED);
    expect(await b2).toMatchObject(CANCELLED);
    releaseStageImages(A);
    expect(await a).toMatchObject(CANCELLED);
  });

  it('已做好的圖：釋放後不再沿用', async () => {
    const result = { slots: [], faceSlots: [], sideSlots: [], sideReady: false, warnings: [], composeMs: 1, encodeMs: 2 };
    const first = getStageImages(A);
    workers[0]!.onmessage!({ data: { ok: true, result } });
    await first;
    expect(COMPOSE_LOG).toMatchObject([{ composeMs: 1, snapshotOrEncodeMs: 2 }]);
    expect(releaseStageImages(B)).toBe(false);
    expect(getStageImages(A)).toBe(first);
    expect(releaseStageImages(A)).toBe(true);
    void settle(getStageImages(A));
    expect(workers).toHaveLength(2);
  });

  it.each([
    ['換貓', (): void => void settle(getStageImages(B))],
    ['重置', (): void => releaseComposeCaches()],
  ] as const)('%s：側面開啟的製作立即結束，只開正面的照常做完', async (_name, act) => {
    const side = settle(getStageImages(A, SIDE));
    act();
    expect(workers[0]!.terminated).toBe(1);
    expect(await side).toMatchObject(CANCELLED);

    releaseStageImages(B);
    workers = [];
    void settle(getStageImages(A));
    act();
    expect(workers[0]!.terminated).toBe(0);
  });

  it('退回主執行緒後仍可取消，不再繼續下載', async () => {
    let reached!: () => void;
    let release!: () => void;
    const started = new Promise<void>((r) => (reached = r));
    const gate = new Promise<void>((r) => (release = r));
    const first = settle(getStageImages(DARK, SIDE));
    io.onFetch = () => {
      if (!io.fetched.at(-1)!.includes('side_')) return undefined;
      reached();
      return gate;
    };
    workers[0]!.onerror!({ message: '壞了', preventDefault: () => undefined });
    await started;
    const count = io.fetched.length;
    expect(releaseStageImages(DARK)).toBe(true);
    release();
    expect(await first).toMatchObject(CANCELLED);
    expect(io.fetched).toHaveLength(count);
    expect(COMPOSE_LOG).toEqual([]);
  }, 120_000);
});

describe('退回主執行緒', () => {
  let prevented = 0;
  const preventDefault = (): void => void (prevented += 1);
  it.each<[string, typeof mode, (w: FakeWorker) => void, RegExp]>([
    ['建立失敗', 'throw', () => undefined, /建立失敗/],
    ['送出失敗', 'throw-post', () => undefined, /送出失敗/],
    ['載入或執行失敗', 'hold', (w) => w.onerror!({ message: '壞了', preventDefault }), /壞了/],
    ['回傳無法讀取', 'hold', (w) => w.onmessageerror!({}), /無法讀取/],
    ['Worker 回報失敗', 'hold', (w) => w.onmessage!({ data: { ok: false, error: 'compose：不行' } }), /compose：不行/],
  ])('%s：結束 Worker，仍得到完整結果並記下原因', async (name, how, act, reason) => {
    mode = how;
    prevented = 0;
    const images = getStageImages(A);
    if (how === 'hold') act(workers[0]!);
    expect((await images).slots).toHaveLength(27);
    expect(workers.map((w) => w.terminated)).toEqual(how === 'throw' ? [] : [1]);
    expect(COMPOSE_LOG).toMatchObject([{ runner: { kind: 'main', reason: expect.stringMatching(reason) } }]);
    // 已攔下未處理錯誤，瀏覽器不會再印一次。
    expect(prevented).toBe(name === '載入或執行失敗' ? 1 : 0);
  }, 120_000);

  describe('30 秒沒有回應', () => {
    // 只替換計時器；`setImmediate` 與素材讀取照常執行。
    beforeEach(() => void vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
    afterEach(() => void vi.useRealTimers());

    it('滿 30 秒才結束 Worker，退回後仍得到完整結果並記下原因', async () => {
      const images = getStageImages(A);
      vi.advanceTimersByTime(29_999);
      expect(workers[0]!.terminated).toBe(0);
      vi.advanceTimersByTime(1);
      expect(workers[0]!.terminated).toBe(1);
      // 結束後才送達的結果不得採用。
      workers[0]!.onmessage!({ data: { ok: true, result: { slots: [], faceSlots: [], sideSlots: [], sideReady: false, warnings: [], composeMs: 1, encodeMs: 2 } } });
      expect((await images).slots).toHaveLength(27);
      expect(workers).toHaveLength(1);
      expect(COMPOSE_LOG).toMatchObject([{ runner: { kind: 'main', reason: 'Worker 超過 30 秒沒有回應' } }]);
    }, 120_000);

    it.each<[string, (w: FakeWorker) => void]>([
      ['完成', (w) => w.onmessage!({ data: { ok: true, result: { slots: [], faceSlots: [], sideSlots: [], sideReady: false, warnings: [], composeMs: 1, encodeMs: 2 } } })],
      ['取消', () => void releaseStageImages(A)],
    ])('%s後不留下計時器', async (_name, act) => {
      const images = settle(getStageImages(A));
      expect(vi.getTimerCount()).toBe(1);
      act(workers[0]!);
      expect(vi.getTimerCount()).toBe(0);
      await images;
      expect(workers[0]!.terminated).toBe(1);
    });
  });

  it('Worker 內下載失敗會主動回報，不會一直等', async () => {
    mode = 'real';
    let failed = false;
    io.onFetch = () => {
      if (failed) return;
      failed = true;
      throw new Error('HTTP 404');
    };
    expect((await getStageImages(A)).slots).toHaveLength(27);
    expect(COMPOSE_LOG).toMatchObject([{ runner: { kind: 'main', reason: expect.stringMatching(/^asset-fetch：.*HTTP 404/) } }]);
  }, 120_000);

  it('故障注入 compose：不開 Worker，錯誤階段不變', async () => {
    io.fault = 'compose';
    await expect(getStageImages(A)).rejects.toMatchObject({ phase: 'compose' });
    expect(workers).toEqual([]);
  }, 120_000);
});

describe('命名時提前製作（TC-HOME-06）', () => {
  const naming = (view: KittenView) => ({ step: 'NAMING', litter: { kittens: [A, B] }, viewedKittenId: view.kitten.kittenId, adopted: null });
  const adopted = (view: KittenView) => ({ ...naming(view), step: 'ADOPTED', adopted: { kitten: view } });
  const back = { step: 'LITTER_RESULT', litter: { kittens: [A, B] }, viewedKittenId: null, adopted: null };

  it('領養後貓家沿用同一次製作，之後結束也不釋放它的圖', async () => {
    mode = 'hold';
    const early = createWebEarlyStage();
    early.update(naming(A));
    early.update(naming(A));
    expect(workers).toHaveLength(1);
    early.update(adopted(A));
    const home = getStageImages(A, SIDE_WALK_LOAD_OPTIONS);
    early.dispose();
    expect(workers).toHaveLength(1);
    expect(workers[0]!.terminated).toBe(0);
    expect(getStageImages(A, SIDE_WALK_LOAD_OPTIONS)).toBe(home);
    releaseStageImages(A);
    await settle(home);
  });

  it('Worker 失敗就放棄，不在主執行緒做；進貓家時再做', async () => {
    const early = createWebEarlyStage();
    early.update(naming(A));
    workers[0]!.onmessage!({ data: { ok: false, error: '不行' } });
    await flush();
    expect(COMPOSE_LOG).toEqual([]);
    expect(io.fetched).toEqual([]);
    early.update(adopted(A));
    const home = settle(getStageImages(A, SIDE_WALK_LOAD_OPTIONS));
    expect(workers).toHaveLength(2);
    releaseStageImages(A);
    await home;
  });

  it('製作途中已進貓家，Worker 才失敗：照樣退回主執行緒做完', async () => {
    const early = createWebEarlyStage();
    early.update(naming(A));
    early.update(adopted(A));
    const home = getStageImages(A, SIDE_WALK_LOAD_OPTIONS);
    workers[0]!.onmessage!({ data: { ok: false, error: '不行' } });
    expect((await home).slots).toHaveLength(27);
    expect(workers).toHaveLength(1);
    expect(COMPOSE_LOG).toMatchObject([{ runner: { kind: 'main', reason: '不行' } }]);
  }, 120_000);

  it('返回與改選別隻會結束 Worker，再選回來才重新製作', async () => {
    mode = 'hold';
    const early = createWebEarlyStage();
    early.update(naming(A));
    early.update(back);
    expect(workers[0]!.terminated).toBe(1);
    early.update(naming(B));
    early.update(naming(A));
    expect(workers).toHaveLength(3);
    expect(workers[1]!.terminated).toBe(1);
    expect(workers[2]!.terminated).toBe(0);
    early.dispose();
    expect(workers[2]!.terminated).toBe(1);
    await flush();
    expect(COMPOSE_LOG).toHaveLength(0);
  });

  it('沒有 Worker 時不在命名畫面用主執行緒製作', async () => {
    vi.stubGlobal('Worker', undefined);
    const early = createWebEarlyStage();
    early.update(naming(A));
    await flush();
    early.dispose();
    expect(io.fetched).toEqual([]);
  });
});
