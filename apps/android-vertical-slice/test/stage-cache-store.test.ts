/**
 * SHINUAN-HOME-LIFE-01 B-2：目前這隻貓的合成結果跨啟動重用。
 * 前半測保存清單本身，後半以替身原生模組測 compose-service 的「下次啟動」。開發自測不等於獨立 QA 驗收。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createFixtureDataSource, parseFixtureCore, type KittenView } from '@shinuan/adoption-flow';
import { DEFAULT_NOSE_PINK, DEFAULT_NOSE_SEAL, FACE_LINE_SLOT_NAMES, SLOT_NAMES } from '@shinuan/cat-compositor';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixtureJson from '../../../packages/adoption-flow/fixtures/fixture-core.v1.json';
import type { NativeComposeApi } from '../src/compose/compose-service';
import { STAGE_CACHE_STORAGE_KEY, StageCacheStore, createAssetTag, hashFile } from '../src/compose/stage-cache-store';
import { createComposeCodec, type ComposeCodec } from '../src/native/png-codec-core';
import { createFakeNative } from './helpers/fake-native-codec';

/** 以最小替身取代 react，讓 useStillCat 在 Node 直接執行並取得結果與 cleanup。 */
const hook = vi.hoisted(() => ({ effects: [] as (() => () => void)[], state: null as unknown }));
vi.mock('react', () => ({
  useEffect: (fn: () => () => void) => void hook.effects.push(fn),
  useState: () => [hook.state, (v: unknown) => void (hook.state = v)],
}));

const uriOf = (target: string, name: string): string => `file:///cache/${target}/${name}`;

/** 裝置上跨啟動留下來的東西：儲存區與快取目錄。 */
class Disk {
  readonly kv = new Map<string, string>();
  readonly files = new Map<string, Uint8Array>();
  readonly warnings: string[] = [];
  failWrites = false;

  put(target: 'slot' | 'card', name: string, text = name): string {
    this.files.set(`${target}/${name}`, new TextEncoder().encode(text));
    return uriOf(target, name);
  }
  names(target: 'slot' | 'card'): string[] {
    return [...this.files.keys()].filter((k) => k.startsWith(`${target}/`)).map((k) => k.slice(target.length + 1)).sort();
  }
  store(): StageCacheStore {
    return new StageCacheStore({
      storage: {
        getItem: async (k) => this.kv.get(k) ?? null,
        setItem: async (k, v) => {
          if (this.failWrites) throw new Error('空間不足');
          this.kv.set(k, v);
        },
        removeItem: async (k) => void this.kv.delete(k),
      },
      readFile: async (target, name) => {
        const f = this.files.get(`${target}/${name}`);
        if (!f) throw new Error(`E_FILE_NOT_FOUND: ${name}`);
        return new Uint8Array(f).buffer;
      },
      removeFile: async (target, name) => void this.files.delete(`${target}/${name}`),
      warn: (m) => void this.warnings.push(m),
    });
  }
  clearAll = async (): Promise<void> => this.files.clear();
}

async function boot(disk: Disk): Promise<StageCacheStore> {
  const store = disk.store();
  await store.start(disk.clearAll);
  return store;
}

async function save(disk: Disk, store: StageCacheStore, key: string, names: string[], side: string[] = []): Promise<void> {
  store.own([...names, ...side]);
  await store.saveStage(key, names.map((n) => disk.put('slot', n)), side.map((n) => ({ slot: `slot_${n}`, uri: disk.put('slot', n) })));
}

let disk: Disk;
beforeEach(() => {
  disk = new Disk();
});

describe('保存清單', () => {
  it('下次啟動識別鍵相同就重用同一組圖（含側面與靜態圖），不清掉檔案', async () => {
    const first = await boot(disk);
    await save(disk, first, 'k1', ['a.png', 'b.png'], ['s.png']);
    await first.saveCard('k1', 'c1', disk.put('card', 'c.png'), []);

    const next = await boot(disk);
    const hit = await next.findStage('k1');
    expect(hit?.slots.map((f) => f.uri)).toEqual([uriOf('slot', 'a.png'), uriOf('slot', 'b.png')]);
    expect(hit?.sideSlots.map((f) => [f.slot, f.uri])).toEqual([['slot_s.png', uriOf('slot', 's.png')]]);
    expect(await next.findCard('c1')).toBe(uriOf('card', 'c.png'));
    expect(await next.findStage('k2')).toBeNull();
    expect(await next.findCard('c2')).toBeNull();
  });

  it.each<[string, (d: Disk) => void]>([
    ['缺檔', (d) => void d.files.delete('slot/b.png')],
    ['檔案變短', (d) => void d.put('slot', 'b.png', 'b')],
    ['長度相同但內容不同', (d) => void d.put('slot', 'b.png', 'x.png')],
  ])('%s：不重用', async (_name, damage) => {
    await save(disk, await boot(disk), 'k1', ['a.png', 'b.png']);
    damage(disk);
    expect(await (await boot(disk)).findStage('k1')).toBeNull();
  });

  it('靜態圖損壞時不顯示，舞台那一組仍可重用', async () => {
    const first = await boot(disk);
    await save(disk, first, 'k1', ['a.png']);
    await first.saveCard('k1', 'c1', disk.put('card', 'c.png'), []);
    disk.put('card', 'c.png', '');
    const next = await boot(disk);
    expect(await next.findCard('c1')).toBeNull();
    expect(await next.findStage('k1')).not.toBeNull();
  });

  it.each(['{', '{"key":"k1"}', '{"key":"k1","slots":[],"sideSlots":[],"card":null,"stale":{"slot":[],"card":[]}}'])('清單無法使用（%s）：全部清除並移除清單', async (text) => {
    disk.put('slot', 'a.png');
    disk.kv.set(STAGE_CACHE_STORAGE_KEY, text);
    await boot(disk);
    expect(disk.files.size).toBe(0);
    expect(disk.kv.size).toBe(0);
  });

  it('換貓後只留新的一組，舊的檔案與靜態圖都清掉', async () => {
    const store = await boot(disk);
    await save(disk, store, 'k1', ['a.png']);
    await store.saveCard('k1', 'c1', disk.put('card', 'c1.png'), []);
    store.disown('a.png');
    await store.invalidate();
    expect(disk.names('slot')).toEqual([]);
    expect(disk.names('card')).toEqual([]);
    await save(disk, store, 'k2', ['b.png']);
    await store.saveCard('k2', 'c2', disk.put('card', 'c2.png'), []);
    const next = await boot(disk);
    expect(await next.findStage('k1')).toBeNull();
    expect(await next.findStage('k2')).not.toBeNull();
    expect(disk.names('slot')).toEqual(['b.png']);
    expect(disk.names('card')).toEqual(['c2.png']);
  });

  it('換貓時舊圖還在畫面上：先不刪，釋放時才可刪；沒來得及刪的下次啟動清掉', async () => {
    const store = await boot(disk);
    await save(disk, store, 'k1', ['a.png']);
    await store.invalidate();
    expect(disk.names('slot')).toEqual(['a.png']);
    await save(disk, store, 'k2', ['b.png']);
    expect(store.disown('a.png')).toBe(true);
    await store.saveCard('k2', 'c2', disk.put('card', 'c2.png'), ['other.png']);
    disk.put('card', 'other.png');
    await boot(disk);
    expect(disk.names('slot')).toEqual(['b.png']);
    expect(disk.names('card')).toEqual(['c2.png']);
  });

  it('保存中的檔案不因畫面釋放而刪除；同一檔案有兩個使用者時最後一個釋放才算', async () => {
    const store = await boot(disk);
    await save(disk, store, 'k1', ['a.png']);
    expect(store.disown('a.png')).toBe(false);
    store.own(['b.png']);
    store.own(['b.png']);
    expect(store.disown('b.png')).toBe(false);
    expect(store.disown('b.png')).toBe(true);
  });

  it('保存途中被作廢：不會再把舊的寫回去', async () => {
    const store = await boot(disk);
    const saving = save(disk, store, 'k1', ['a.png']);
    await store.invalidate();
    await saving;
    expect(disk.kv.size).toBe(0);
    expect(await store.findStage('k1')).toBeNull();
  });

  it('儲存失敗只寫警告，下次啟動全部清除重來', async () => {
    const store = await boot(disk);
    disk.failWrites = true;
    await expect(save(disk, store, 'k1', ['a.png'])).resolves.toBeUndefined();
    expect(disk.warnings).toHaveLength(1);
    await boot(disk);
    expect(disk.files.size).toBe(0);
  });

  it('檔案雜湊涵蓋不足 4 位元組的尾端', () => {
    const h = (...b: number[]): string => hashFile(new Uint8Array(b).buffer);
    expect(h(1, 2, 3, 4, 5)).toBe(h(1, 2, 3, 4, 5));
    expect(new Set([h(1, 2, 3, 4, 5), h(1, 2, 3, 4, 6), h(2, 2, 3, 4, 5)]).size).toBe(3);
  });
});

describe('素材指紋', () => {
  const tag = (assets: Record<string, number>, hashes: Record<number, unknown>): string | null => createAssetTag(() => assets, (id) => hashes[id])();
  const base = tag({ 'a.png': 1, 'b.png': 2 }, { 1: 'x', 2: 'y' });

  it('與排列、編號無關；內容、檔名、增減任一改變就不同', () => {
    expect(tag({ 'b.png': 8, 'a.png': 9 }, { 9: 'x', 8: 'y' })).toBe(base);
    expect(tag({ 'a.png': 1, 'b.png': 2 }, { 1: 'x', 2: 'z' })).not.toBe(base);
    expect(tag({ 'a.png': 1, 'c.png': 2 }, { 1: 'x', 2: 'y' })).not.toBe(base);
    expect(tag({ 'a.png': 1 }, { 1: 'x' })).not.toBe(base);
  });

  it('任何一張沒有內容雜湊就不保存', () => {
    expect(tag({ 'a.png': 1, 'b.png': 2 }, { 1: 'x' })).toBeNull();
  });
});

describe('compose-service 跨啟動重用', () => {
  const STAGE = [...SLOT_NAMES, ...FACE_LINE_SLOT_NAMES];
  const FILES: Record<string, string> = Object.fromEntries([...FACE_LINE_SLOT_NAMES.map((s) => [`${s}.png`, s]), ['head__flat_face__fur_base.png', 'head']]);
  const kittens = ((): KittenView[] => {
    const parsed = parseFixtureCore(fixtureJson);
    if (!parsed.ok) throw new Error('FIXTURE-CORE 驗證失敗');
    const e = parsed.fixture.entries[0]!;
    const litter = createFixtureDataSource(parsed.fixture).getLitter(e.fatherParentId, e.motherParentId, e.seed);
    if (!litter.ok) throw new Error(litter.error.message);
    return [...litter.value.kittens];
  })();

  /** 重新啟動：模組重新載入，只剩磁碟內容。 */
  async function launch(assets: string | null = 'v1') {
    vi.resetModules();
    const service = await import('../src/compose/compose-service');
    const faults = await import('../src/compose/faults');
    const store = await boot(disk);
    const safe = (key: string): string => key.replace(/[^a-z0-9]/gi, '_');
    const stage = vi.fn(async (_g: string, cacheKey: string) => ({ cacheKey, warnings: [] as string[], slotUris: STAGE.map((s) => disk.put('slot', `${safe(cacheKey)}_${s}.png`)) }));
    const card = vi.fn(async (_g: string, cacheKey: string) => ({ cacheKey, warnings: [] as string[], uri: disk.put('card', `${safe(cacheKey)}.png`) }));
    const cancel = vi.fn(async () => undefined);
    const native = { configureComposeMasters: async () => undefined, composeCard: card, composeStageSlots: stage, cancelGroup: cancel } as unknown as NativeComposeApi;
    hook.effects.length = 0;
    hook.state = null;
    const codec: ComposeCodec = {
      ...createComposeCodec(() => createFakeNative()),
      removeSlotFile: async (n: string) => void disk.files.delete(`slot/${n}`),
      removeCardFile: async (n: string) => void disk.files.delete(`card/${n}`),
    };
    service.configureComposeEnv({ files: FILES, fetchBytes: async () => new Uint8Array(), codec, native, persist: { store, assetTag: () => assets } });
    return { ...service, ...faults, ...(await import('../src/screens/hooks')), stage, card, cancel };
  }
  const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 20));
  /** 第一次啟動：合成並備妥靜態圖。 */
  async function firstRun(view = kittens[0]!): Promise<string[]> {
    const app = await launch();
    expect(await app.getStillCatUri(view)).toBeNull();
    const slots = await app.getStageSlots(view);
    expect(app.stage).toHaveBeenCalledTimes(1);
    expect(await app.rememberStillCat(view)).toMatch(/^file:/);
    await settle();
    return slots.map((s) => s.fileUri);
  }

  it('第二次啟動不再合成，圖與第一次相同，並馬上有靜態圖', async () => {
    const uris = await firstRun();
    const app = await launch();
    expect(await app.getStillCatUri(kittens[0]!)).toMatch(/^file:\/\/\/cache\/card\//);
    const slots = await app.getStageSlots(kittens[0]!);
    expect(slots.map((s) => s.fileUri)).toEqual(uris);
    expect(slots.map((s) => s.slot)).toEqual(STAGE);
    await app.rememberStillCat(kittens[0]!);
    expect(app.stage).not.toHaveBeenCalled();
    expect(app.card).not.toHaveBeenCalled();
  });

  it('檔案缺漏時重新合成，之後又可重用', async () => {
    await firstRun();
    disk.files.delete(`slot/${disk.names('slot')[3]!}`);
    const second = await launch();
    await second.getStageSlots(kittens[0]!);
    expect(second.stage).toHaveBeenCalledTimes(1);
    await settle();
    const third = await launch();
    await third.getStageSlots(kittens[0]!);
    expect(third.stage).not.toHaveBeenCalled();
    expect(disk.names('slot')).toHaveLength(STAGE.length);
  });

  it('素材內容改變時重新合成，不顯示舊的靜態圖', async () => {
    await firstRun();
    const app = await launch('v2');
    expect(await app.getStillCatUri(kittens[0]!)).toBeNull();
    await app.getStageSlots(kittens[0]!);
    expect(app.stage).toHaveBeenCalledTimes(1);
  });

  it('外觀輸入改變（同一隻貓）時重新合成', async () => {
    await firstRun();
    const app = await launch();
    const { kitten } = kittens[0]!;
    const noseColor = JSON.stringify(kitten.genetics.noseColor) === JSON.stringify(DEFAULT_NOSE_SEAL) ? DEFAULT_NOSE_PINK : DEFAULT_NOSE_SEAL;
    const view: KittenView = { ...kittens[0]!, kitten: { ...kitten, genetics: { ...kitten.genetics, noseColor } } };
    expect(await app.getStillCatUri(view)).toBeNull();
    await app.getStageSlots(view);
    expect(app.stage).toHaveBeenCalledTimes(1);
  });

  it('體型等級不同就重新合成並帶入等級，只留目前等級的檔案', async () => {
    await firstRun();
    const app = await launch();
    expect(await app.getStillCatUri(kittens[0]!, 1)).toBeNull();
    await app.getStageImages(kittens[0]!, 'g', undefined, 1);
    expect(app.stage.mock.calls).toEqual([[expect.any(String), expect.stringMatching(/\|body-1-/), expect.objectContaining({ bodyLevel: 1 })]]);
    expect(await app.rememberStillCat(kittens[0]!, 'g', 0)).toBeNull(); // 舞台已是等級 1，不把等級 0 的圖存進去
    const still = await app.rememberStillCat(kittens[0]!, 'g', 1);
    await settle();
    expect(disk.names('slot')).toHaveLength(STAGE.length);
    expect(disk.names('card')).toEqual([still!.split('/').pop()]);
    const next = await launch();
    expect(await next.getStillCatUri(kittens[0]!)).toBeNull();
    expect(await next.getStillCatUri(kittens[0]!, 1)).toBe(still);
    await next.getStageImages(kittens[0]!, 'g', undefined, 1);
    expect(next.stage).not.toHaveBeenCalled();
  });

  it('換貓後只留新貓的一組', async () => {
    await firstRun();
    const app = await launch();
    await app.getStageSlots(kittens[1]!);
    await app.rememberStillCat(kittens[1]!);
    await settle();
    expect(disk.names('slot')).toHaveLength(STAGE.length);
    expect(disk.names('card')).toHaveLength(1);
    const next = await launch();
    expect(await next.getStillCatUri(kittens[0]!)).toBeNull();
    await next.getStageSlots(kittens[1]!);
    expect(next.stage).not.toHaveBeenCalled();
  });

  it('舞台目前是別隻貓時，不把靜態圖存進那一組', async () => {
    const app = await launch();
    await app.getStageSlots(kittens[0]!);
    expect(await app.rememberStillCat(kittens[1]!)).toBeNull();
    expect(app.card).not.toHaveBeenCalled();
  });

  it('清除資料重來：清單與檔案都不留', async () => {
    await firstRun();
    const app = await launch();
    await app.getStageSlots(kittens[0]!);
    app.releaseComposeCaches();
    await settle();
    expect(disk.kv.size).toBe(0);
    expect(disk.files.size).toBe(0);
  });

  it('useStillCat：就緒前只取現成的圖，就緒後才備妥；換貓時不回傳別隻的圖', async () => {
    const app = await launch();
    await app.getStageSlots(kittens[0]!);
    expect(app.useStillCat(kittens[0]!, false)).toBeNull();
    const leave = hook.effects.shift()!();
    await settle();
    expect(app.card).not.toHaveBeenCalled();
    leave();
    app.useStillCat(kittens[0]!, true);
    hook.effects.shift()!();
    await settle();
    expect(app.card).toHaveBeenCalledTimes(1);
    expect(app.useStillCat(kittens[0]!, true)).toMatch(/^file:/);
    expect(app.useStillCat(kittens[1]!, false)).toBeNull();
  });

  it('useStillCat：備妥途中離開畫面就取消，不寫警告', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const app = await launch();
    await app.getStageSlots(kittens[0]!);
    app.card.mockImplementation(async (g: string) => {
      await vi.waitFor(() => expect(app.cancel).toHaveBeenCalledWith(g));
      throw new Error(`ERR_COMPOSE_CANCELLED: 合成任務已取消（group=${g}）`);
    });
    app.useStillCat(kittens[0]!, true);
    const leave = hook.effects.shift()!();
    await vi.waitFor(() => expect(app.card).toHaveBeenCalled());
    leave();
    await new Promise((r) => setTimeout(r, 120));
    expect(hook.state).toBeNull();
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });

  it('取不到素材指紋或正在注入故障時不讀也不寫', async () => {
    const noTag = await launch(null);
    await noTag.getStageSlots(kittens[0]!);
    expect(await noTag.rememberStillCat(kittens[0]!)).toBeNull();
    await settle();
    expect(disk.kv.size).toBe(0);
    await firstRun();
    const faulty = await launch();
    faulty.setFault('part-missing');
    expect(await faulty.getStillCatUri(kittens[0]!)).toBeNull();
    faulty.setFault(null);
  });
});

describe('接線（parts-assets 匯入 React Native，以原文比對）', () => {
  const source = readFileSync(join(import.meta.dirname, '..', 'src', 'compose', 'parts-assets.ts'), 'utf8').replaceAll('\r\n', '\n');
  it('素材指紋涵蓋正面與側面素材；沒有可用清單時兩個圖檔目錄都清；合成環境帶入保存', () => {
    expect(source).toContain('({ ...PART_ASSETS, ...sidePartAssets() })');
    expect(source).toContain('stageCacheStore.start(async () => {');
    expect(source).toContain("await clearOwnImages('card');");
    expect(source).toContain('persist: { store: stageCacheStore, assetTag }');
  });
});
