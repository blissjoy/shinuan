/**
 * 手機端載入側面圖（#292 B1-c1）：原生模組以 mock 代替，驗證傳給原生的檔案清單、結果核對與取消。
 * 像素內容由原生端負責，不在此測試；開發自測不等於獨立 QA 驗收。
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createFixtureDataSource, parseFixtureCore, type KittenView } from '@shinuan/adoption-flow';
import {
  ALL_STAGE_SLOT_NAMES as FRONT_SLOT_NAMES,
  FACE_LINE_SLOT_NAMES,
  GROOM_SLOT_NAMES,
  SIDE_LAYER_NAMES,
  SIDE_SLOT_NAMES,
  SLOT_NAMES as BASE_SLOT_NAMES,
  geneticCacheId,
  listSideLayersToPreload,
} from '@shinuan/cat-compositor';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixtureJson from '../../../packages/adoption-flow/fixtures/fixture-core.v1.json';
import {
  cancelComposeGroup,
  configureComposeEnv,
  getStageImages,
  getStageSlots,
  isComposeCancelled,
  stageCachedKittenId,
  type NativeComposeApi,
} from '../src/compose/compose-service';
import type { ComposeSideOptions, ComposeStageResult } from '../src/native/ShinuanPngCodec.nitro';
import { createComposeCodec } from '../src/native/png-codec-core';
import { STAGE_TIMING } from '../src/perf/stage-timing-runtime';
import { loadStageSlots, mountWithSideFallback } from '../src/screens/hooks';
import { createFakeNative } from './helpers/fake-native-codec';

/** 原生端回傳的正面清單：末端固定為 9 張嘴線與閉眼線（#391）。 */
const SLOT_NAMES = [...BASE_SLOT_NAMES, ...FACE_LINE_SLOT_NAMES];
const ALL_STAGE_SLOT_NAMES = [...FRONT_SLOT_NAMES, ...GROOM_SLOT_NAMES, ...FACE_LINE_SLOT_NAMES];
const CATS = join(import.meta.dirname, '..', '..', '..', 'assets', 'cats');
const pngs = (dir: string): string[] => readdirSync(join(CATS, dir)).filter((f) => f.endsWith('.png'));
const toSources = (files: readonly string[]): Record<string, string> => Object.fromEntries(files.map((f) => [f, `src:${f}`]));

const FRONT_17 = toSources(['exotic_flat_face', 'shared_variants', 'limb_masks', 'pattern_masks'].flatMap(pngs));
const FRONT_24 = { ...FRONT_17, ...toSources(pngs('poses')) };
const SIDE = toSources(SIDE_LAYER_NAMES.map((n) => `${n}.png`));
const MAIN_KEYS = new Set(Object.keys(FRONT_24).map((f) => f.replace(/\.png$/, '')));
const ON = { enabled: true } as const;
/** 原生端的舞台快取識別（含遺傳鼻色與肉球色，#391）。 */
const stageKey = ({ kitten }: KittenView): string => `stage:${geneticCacheId(kitten.kittenId, kitten.genetics)}`;

const KITTENS: KittenView[] = (() => {
  const parsed = parseFixtureCore(fixtureJson);
  if (!parsed.ok) throw new Error('FIXTURE-CORE 驗證失敗');
  const source = createFixtureDataSource(parsed.fixture);
  return parsed.fixture.entries.flatMap((e) => {
    const litter = source.getLitter(e.fatherParentId, e.motherParentId, e.seed);
    if (!litter.ok) throw new Error(litter.error.message);
    return litter.value.kittens;
  });
})();
const needed = (v: KittenView): string[] => listSideLayersToPreload(v.kitten.genetics.appearance, MAIN_KEYS).map((n) => `${n}.png`);
const catA = KITTENS[0]!;
const catB = KITTENS.find((k) => k.kitten.kittenId !== catA.kitten.kittenId && needed(k).join() !== needed(catA).join())!;

const fileUri = (key: string, slot: string): string => `file:///cache/rive-slots/${key.replace(/[^a-z0-9]/gi, '_')}_${slot}.png`;
const sideResult = (key: string, names: readonly string[]) => names.map((slot) => ({ slot, uri: fileUri(key, slot) }));

let stage: ReturnType<typeof vi.fn>;
let cancel: ReturnType<typeof vi.fn>;
let configure: ReturnType<typeof vi.fn>;
let sideFiles: ReturnType<typeof vi.fn>;
let removed: string[];
/** 原生端回傳的側面槽名稱；預設反序，確認 JS 會依固定順序排列。 */
let returnedSide: readonly string[];

function result(key: string, side: ComposeSideOptions | undefined, front: readonly string[]): ComposeStageResult {
  return { cacheKey: key, slotUris: front.map((s) => fileUri(key, s)), sideSlots: side?.enabled ? sideResult(key, returnedSide) : [], warnings: [] };
}

function setup(files: Record<string, string> = FRONT_24, side: Record<string, string> | null = SIDE, masters: Promise<void> = Promise.resolve()): void {
  const front = files === FRONT_17 ? SLOT_NAMES : ALL_STAGE_SLOT_NAMES;
  const log: string[] = []; // 每次各用一份，避免上一個測試的快取晚刪檔時混進來
  removed = log;
  returnedSide = [...SIDE_SLOT_NAMES].reverse();
  stage = vi.fn(async (_g: string, key: string, _a: unknown, s?: ComposeSideOptions) => result(key, s, front));
  cancel = vi.fn(async () => undefined);
  configure = vi.fn(() => masters);
  sideFiles = vi.fn(() => side ?? {});
  const codec = createComposeCodec(() => createFakeNative());
  configureComposeEnv({
    files,
    ...(side ? { sideFiles: sideFiles as () => Record<string, string> } : {}),
    fetchBytes: async () => new Uint8Array(),
    codec: { ...codec, removeSlotFile: async (name: string) => void log.push(name) } as typeof codec,
    native: {
      configureComposeMasters: configure,
      composeCard: vi.fn(),
      composeStageSlots: stage,
      cancelGroup: cancel,
    } as unknown as NativeComposeApi,
  });
}

const sideArg = (call: number): ComposeSideOptions => stage.mock.calls[call]![3] as ComposeSideOptions;
const flush = async (): Promise<void> => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

beforeEach(() => setup());

describe('側面素材對照檔', () => {
  it('325 筆字面 require 與素材登錄、實際檔案完全一致', () => {
    const src = readFileSync(join(import.meta.dirname, '..', 'src', 'compose', 'side-part-assets.ts'), 'utf8');
    const rows = [...src.matchAll(/^\s+'([^']+)': require\('([^']+)'\),$/gm)].map((m) => ({ key: m[1]!, path: m[2]! }));
    expect(src.match(/\brequire\('/g)).toHaveLength(325);
    expect(rows).toHaveLength(325);
    for (const { key, path } of rows) expect(path).toBe(`../../../../assets/cats/side_rig/${key}`);
    const keys = rows.map((r) => r.key).sort();
    expect(keys).toEqual(SIDE_LAYER_NAMES.map((n) => `${n}.png`).sort());
    expect(keys).toEqual(pngs('side_rig').sort());
  });

  it('App 啟動時以函式注入側面對照，不先解析', () => {
    const src = readFileSync(join(import.meta.dirname, '..', 'src', 'compose', 'parts-assets.ts'), 'utf8');
    expect(src).toMatch(/sideFiles: resolveSideUris,/);
    expect(src).not.toContain('side_rig/head');
  });

  it('Nitro 轉接層會把側面設定原樣交給原生端（該檔 import react-native，改讀原始碼文字）', () => {
    const src = readFileSync(join(import.meta.dirname, '..', 'src', 'native', 'png-codec-rn.ts'), 'utf8');
    expect(src).toContain('getComposeNative().composeStageSlots(groupId, cacheKey, appearance, side)');
  });
});

describe('B1-1 側面關閉', () => {
  it.each([
    ['26 槽', FRONT_17, SLOT_NAMES],
    ['36 槽', FRONT_24, ALL_STAGE_SLOT_NAMES],
  ] as const)('%s：呼叫參數、快取識別與輸出維持原樣，且不讀側面清單', async (_n, files, names) => {
    setup(files as Record<string, string>);
    const id = catA.kitten.kittenId;
    const images = await getStageImages(catA);
    expect(stage.mock.calls[0]).toHaveLength(3);
    expect(stage.mock.calls[0]![1]).toBe(stageKey(catA));
    expect(images.slots.map((s) => s.slot)).toEqual([...names]);
    expect(images.slots.map((s) => s.fileUri)).toEqual(names.map((s) => fileUri(stageKey(catA), s)));
    expect(images).toMatchObject({ sideSlots: [], sideReady: false });
    expect(await getStageSlots(catA)).toBe(images.slots); // 兩個入口共用同一份快取
    expect(stage).toHaveBeenCalledTimes(1);
    expect(sideFiles).not.toHaveBeenCalled();
    expect(stageCachedKittenId()).toBe(id);
  });

  it('明確傳入 enabled: false 與省略相同，尺寸不影響快取', async () => {
    const first = getStageImages(catA);
    expect(getStageImages(catA, undefined, { enabled: false, resolution: 512 })).toBe(first);
    await first;
    expect(stage).toHaveBeenCalledTimes(1);
  });
});

describe('B1-2 側面啟用', () => {
  it('20 個側面槽名稱、順序與檔案逐一對應，正面不變', async () => {
    const key = `${stageKey(catA)}|side-512|edge-side-4`;
    const images = await getStageImages(catA, undefined, ON);
    expect(stage.mock.calls[0]![1]).toBe(key);
    expect(images.sideReady).toBe(true);
    expect(images.sideSlots.map((s) => s.slot)).toEqual([...SIDE_SLOT_NAMES]);
    expect(images.sideSlots.map((s) => s.fileUri)).toEqual(SIDE_SLOT_NAMES.map((s) => fileUri(key, s)));
    expect(images.slots.map((s) => s.slot)).toEqual([...ALL_STAGE_SLOT_NAMES]);
  });

  it('尺寸預設 512、可改 1024；不同尺寸與開關各自合成，換掉時正面與側面檔一起刪除', async () => {
    const first = await getStageImages(catA, undefined, ON);
    await getStageImages(catA, undefined, { enabled: true, resolution: 1024 });
    await getStageImages(catA);
    expect(stage).toHaveBeenCalledTimes(3);
    expect([sideArg(0).resolution, sideArg(1).resolution]).toEqual([512, 1024]);
    expect(new Set(stage.mock.calls.map((c) => c[1])).size).toBe(3);
    await flush();
    for (const s of [...first.slots, ...first.sideSlots]) expect(removed).toContain(s.fileName);
  });

  it('不支援的尺寸直接拒絕，不呼叫原生', () => {
    expect(() => getStageImages(catA, undefined, { enabled: true, resolution: 256 as never })).toThrow();
    expect(stage).not.toHaveBeenCalled();
  });

  it.each([
    ['一張都沒有', []],
    ['少一張', SIDE_SLOT_NAMES.slice(1)],
    ['重複一張', [...SIDE_SLOT_NAMES, SIDE_SLOT_NAMES[0]!]],
    ['張數對但有一張重複、一張缺少', [...SIDE_SLOT_NAMES.slice(1), SIDE_SLOT_NAMES[1]!]],
    ['混入其他槽', [...SIDE_SLOT_NAMES, 'head']],
  ])('原生回傳%s：拋錯、刪除已寫的檔且不留快取', async (_n, names) => {
    returnedSide = names;
    await expect(getStageImages(catA, undefined, ON)).rejects.toThrow('原生側面槽不符');
    await flush();
    expect(new Set(removed).size).toBe(ALL_STAGE_SLOT_NAMES.length + new Set(names).size);
    expect(stageCachedKittenId()).toBeNull();
  });
});

describe('B1-3 素材齊全程度', () => {
  it.each([
    ['清單為空', {}],
    ['未提供清單', null],
  ])('全缺（%s）：維持正面，不要求原生輸出側面', async (_n, side) => {
    setup(FRONT_24, side);
    const images = await getStageImages(catA, undefined, ON);
    expect(images).toMatchObject({ sideSlots: [], sideReady: false });
    expect(images.slots).toHaveLength(36);
    expect(stage.mock.calls[0]).toHaveLength(3);
  });

  it('缺一張（即使這隻貓用不到）：列出缺檔並拋錯，不呼叫原生', async () => {
    const used = new Set(needed(catA));
    const missing = Object.keys(SIDE).find((f) => !used.has(f))!;
    const { [missing]: _omit, ...rest } = SIDE;
    setup(FRONT_24, rest);
    await expect(getStageImages(catA, undefined, ON)).rejects.toThrow(missing.replace(/\.png$/, ''));
    expect(stage).not.toHaveBeenCalled();
    expect(stageCachedKittenId()).toBeNull();
  });
});

describe('B1-4 只處理所需檔案', () => {
  it('每隻貓只傳自己會用到的檔案，來源逐一對應', async () => {
    for (const [i, cat] of [catA, catB].entries()) {
      await getStageImages(cat, undefined, ON);
      const { enabled, layerFiles, sources } = sideArg(i);
      expect(enabled).toBe(true);
      expect([...layerFiles].sort()).toEqual(needed(cat).sort());
      expect(layerFiles.length).toBeLessThan(325);
      expect(sources).toEqual(layerFiles.map((f) => `src:${f}`));
    }
    expect(sideArg(0).layerFiles).not.toEqual(sideArg(1).layerFiles);
  });

  it('清單依傳給原生的毛長計算', async () => {
    const base = catA.kitten.genetics.appearance;
    const withCoat = (coatLength: string, id: string): KittenView =>
      ({ ...catA, kitten: { ...catA.kitten, kittenId: id, genetics: { ...catA.kitten.genetics, appearance: { ...base, coatLength } } } }) as KittenView;
    const lists: string[][] = [];
    for (const coat of ['short', 'long'] as const) {
      await getStageImages(withCoat(coat, `coat-${coat}`), undefined, ON);
      const { layerFiles } = sideArg(lists.length);
      expect([...layerFiles].sort()).toEqual(listSideLayersToPreload(base, MAIN_KEYS, { coatLength: coat }).map((n) => `${n}.png`).sort());
      lists.push(layerFiles);
    }
    expect(lists[0]).not.toEqual(lists[1]);
  });

  it('母片只注入正面檔，不混入側面檔', async () => {
    await getStageImages(catA, undefined, ON);
    const files = configure.mock.calls[0]![0] as string[];
    expect(files.filter((f) => f in SIDE)).toEqual([]);
  });
});

describe('B1-5 換貓與取消', () => {
  const pending = (): { resolve: () => void; reject: (e: Error) => void } => {
    const h = { resolve: (): void => undefined, reject: (_e: Error): void => undefined };
    stage.mockImplementationOnce(
      (_g: string, key: string, _a: unknown, s?: ComposeSideOptions) =>
        new Promise((res, rej) => {
          h.resolve = () => res(result(key, s, ALL_STAGE_SLOT_NAMES));
          h.reject = rej;
        }),
    );
    return h;
  };

  it('換貓後舊貓才完成：不覆蓋新貓，舊檔刪除', async () => {
    const old = pending();
    const a = getStageImages(catA, 'gA', ON);
    await flush();
    const b = getStageImages(catB, 'gB', ON);
    const bImages = await b;
    old.resolve();
    const aImages = await a;
    await flush();
    expect(stageCachedKittenId()).toBe(catB.kitten.kittenId);
    expect(getStageImages(catB, 'gB', ON)).toBe(b);
    const bNames = [...bImages.slots, ...bImages.sideSlots].map((s) => s.fileName);
    for (const s of [...aImages.slots, ...aImages.sideSlots]) {
      expect(removed).toContain(s.fileName);
      expect(bNames).not.toContain(s.fileName);
    }
    for (const n of bNames) expect(removed).not.toContain(n);
  });

  it('取消：原生收到取消、錯誤可辨識、計時記為 cancelled，遲到的拒絕不影響新貓', async () => {
    const end = vi.spyOn(STAGE_TIMING, 'endStage');
    const old = pending();
    const a = getStageImages(catA, 'gA', ON);
    const seen = a.catch((e: unknown) => e);
    await flush();
    cancelComposeGroup('gA');
    expect(cancel).toHaveBeenCalledWith(stage.mock.calls[0]![0]);
    expect(stageCachedKittenId()).toBeNull();
    old.reject(new Error('java.lang.RuntimeException: ERR_COMPOSE_CANCELLED: 已取消'));
    expect(isComposeCancelled(await seen)).toBe(true);
    await flush();
    expect(end.mock.calls).toEqual([['cancelled', catA.kitten.kittenId]]);

    end.mockClear();
    const late = pending();
    const a2 = getStageImages(catA, 'gA2', ON);
    a2.catch(() => undefined);
    await flush();
    cancelComposeGroup('gA2');
    const b = getStageImages(catB, 'gB', ON);
    late.reject(new Error('ERR_COMPOSE_CANCELLED: 已取消'));
    await b;
    await flush();
    expect(end).not.toHaveBeenCalled();
    expect(stageCachedKittenId()).toBe(catB.kitten.kittenId);
    end.mockRestore();
  });

  it('母片還在注入時就取消：不再送出合成，且視為取消而非失敗', async () => {
    let ready: () => void = () => undefined;
    setup(FRONT_24, SIDE, new Promise<void>((res) => { ready = res; })); // 注入環境時就會開始載入母片
    const end = vi.spyOn(STAGE_TIMING, 'endStage');
    const seen = getStageImages(catA, 'gA', ON).catch((e: unknown) => e);
    await flush();
    cancelComposeGroup('gA');
    ready();
    expect(isComposeCancelled(await seen)).toBe(true);
    await flush();
    expect(stage).not.toHaveBeenCalled();
    expect(sideFiles).not.toHaveBeenCalled();
    expect(end.mock.calls).toEqual([['cancelled', catA.kitten.kittenId]]);
    end.mockRestore();
  });
});

describe('D3 首頁入口與側面退回（派工包 §5.4）', () => {
  const nameOf = (s: { slot: string }): string => s.slot;
  const front = [...ALL_STAGE_SLOT_NAMES] as string[];
  const all = [...front, ...SIDE_SLOT_NAMES] as string[];
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => warn.mockRestore());

  it('側面齊全：正面與側面槽一起交給舞台', async () => {
    const slots = await loadStageSlots(catA, 'g', () => false, ON);
    expect(slots.map(nameOf)).toEqual(all);
    expect(warn).not.toHaveBeenCalled();
  });

  it('預設使用三端共用選項（已開啟）：帶側面槽', async () => {
    expect((await loadStageSlots(catA, 'g')).map(nameOf)).toEqual(all);
    expect(warn).not.toHaveBeenCalled();
  });

  it('指定關閉：只有正面，原生呼叫維持 3 個參數', async () => {
    const slots = await loadStageSlots(catA, 'g', () => false, { enabled: false });
    expect(slots.map(nameOf)).toEqual(front);
    expect(stage.mock.calls[0]).toHaveLength(3);
  });

  it('素材全缺：用正面圖，不算錯誤', async () => {
    setup(FRONT_24, {});
    expect((await loadStageSlots(catA, 'g', () => false, ON)).map(nameOf)).toEqual(front);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    ['缺一張素材', () => setup(FRONT_24, Object.fromEntries(Object.entries(SIDE).slice(1)))],
    ['原生側面槽不齊', () => { returnedSide = SIDE_SLOT_NAMES.slice(1); }],
    ['側面合成失敗', () => {
      stage.mockImplementationOnce(async () => {
        throw new Error('OutOfMemoryError');
      });
    }],
  ])('%s：記一次警告，改取正面圖', async (_n, arrange) => {
    arrange();
    expect((await loadStageSlots(catA, 'g', () => false, ON)).map(nameOf)).toEqual(front);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(stage.mock.calls.at(-1)).toHaveLength(3);
  });

  it('已取消：不重試、不記警告', async () => {
    let ready: () => void = () => undefined;
    setup(FRONT_24, SIDE, new Promise<void>((res) => { ready = res; }));
    const seen = loadStageSlots(catA, 'gA', () => false, ON).catch((e: unknown) => e);
    await flush();
    cancelComposeGroup('gA');
    ready();
    expect(isComposeCancelled(await seen)).toBe(true);
    await flush();
    expect(stage).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });

  it('呼叫端已離開：失敗也不重試', async () => {
    returnedSide = [];
    await expect(loadStageSlots(catA, 'g', () => true, ON)).rejects.toThrow('原生側面槽不符');
    expect(stage).toHaveBeenCalledTimes(1);
    expect(warn).not.toHaveBeenCalled();
  });

  it('正面圖也失敗：原樣拋出', async () => {
    stage.mockImplementation(async () => {
      throw new Error('OutOfMemoryError');
    });
    await expect(loadStageSlots(catA, 'g', () => false, ON)).rejects.toThrow('OutOfMemoryError');
    expect(stage).toHaveBeenCalledTimes(2);
  });

  const fake = (names: readonly string[]) => names.map((slot) => ({ slot })) as never as Parameters<typeof mountWithSideFallback>[0];

  it('舞台載入 53 槽失敗：只帶正面重新載入一次，9 張嘴線與閉眼線仍保留', async () => {
    const calls: string[][] = [];
    const value = await mountWithSideFallback(fake(all), async (s) => {
      calls.push(s.map(nameOf));
      if (s.length > front.length) throw new Error('rive-load');
      return 'ok';
    }, () => false);
    expect(value).toBe('ok');
    expect(calls).toEqual([all, front]);
    expect(calls[1]!.slice(-9)).toEqual([...FACE_LINE_SLOT_NAMES]);
    expect(warn).toHaveBeenCalledTimes(1);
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

  it('首頁 hook 與 CatStage 走上述兩個函式（元件依賴原生模組，改讀原始碼文字）', () => {
    const src = (p: string): string => readFileSync(join(import.meta.dirname, '..', 'src', p), 'utf8');
    expect(src('screens/hooks.ts')).toMatch(/loadStageSlots\(view, group, \(\) => cancelled, SIDE_WALK_LOAD_OPTIONS, next\)/);
    expect(src('rive-stage/CatStage.tsx')).toMatch(/mountWithSideFallback\(\s*slots,/);
  });
});
