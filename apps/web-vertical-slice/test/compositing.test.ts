/**
 * 瀏覽器內合成管線（E1）之純 TS 部分：以真實母片（Node 以 pngjs 解碼，取代瀏覽器 createImageBitmap）驗證
 * 1024 資產池、全部夾具小貓之執行期暫代警告與 FIXTURE-CORE `kittenWarnings` 一致、卡片靜態圖，以及各錯誤路徑。
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { SLOT_NAMES, type RgbaImage } from '@shinuan/cat-compositor';
import pngjs from 'pngjs';
import { beforeAll, describe, expect, it } from 'vitest';
import fixtureJson from '../../../packages/adoption-flow/fixtures/fixture-core.v1.json';
import {
  CompositingError,
  INJECT_RESOLUTION,
  composeCardSnapshot,
  composeKitten,
  compositorLayerFiles,
  mergePartUrls,
  createKittenCompositor,
  encodeSlots,
  loadAssetPool,
  loadFaceOverlays,
  type LoadedPool,
} from '../src/compositing/kitten-compositor';
import { loadFixture } from '../src/view-model/flow';
import { buildFaceOverlayLayers } from '../src/view-model/snapshot-layout';
import { compareWarnings } from '../src/view-model/kitten-card';

// #209：與執行期 asset-urls.ts 相同，五個目錄（exotic_flat_face、shared_variants、poses、limb_masks、pattern_masks）合併為同一資產池
const ASSET_DIRS = ['exotic_flat_face', 'shared_variants', 'poses', 'limb_masks', 'pattern_masks'].map((d) => join(import.meta.dirname, '..', '..', '..', 'assets', 'cats', d));
const FILES: Record<string, string> = {};
for (const dir of ASSET_DIRS) {
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.png'))) {
    if (f in FILES) throw new Error(`跨目錄資產同名：${f}`);
    FILES[f] = join(dir, f);
  }
}
const now = (): number => performance.now();

async function fsFetch(path: string): Promise<Uint8Array> {
  return new Uint8Array(readFileSync(path));
}

async function pngDecode(bytes: Uint8Array): Promise<RgbaImage> {
  const p = pngjs.PNG.sync.read(Buffer.from(bytes));
  return { width: p.width, height: p.height, data: new Uint8Array(p.data.buffer, p.data.byteOffset, p.data.byteLength) };
}

let loaded: LoadedPool;

beforeAll(async () => {
  loaded = await loadAssetPool({ files: FILES, fetchBytes: fsFetch, decodePng: pngDecode }, now);
}, 120_000);

describe('loadAssetPool（1024 注入解析度）', () => {
  it('只載入合成用圖層並建立 1024 資產池', () => {
    expect(INJECT_RESOLUTION).toBe(1024);
    expect(loaded.pool.resolution).toBe(1024);
    expect(loaded.timings.layerCount).toBe(compositorLayerFiles(FILES).length);
    expect(compositorLayerFiles(FILES).some(([f]) => f.startsWith('eyelid_expr'))).toBe(false);
  });

  it('資產讀取失敗：CompositingError(asset-fetch) 並指出檔名', async () => {
    const victim = 'head__flat_face__fur_base.png';
    const err = await loadAssetPool(
      {
        files: FILES,
        fetchBytes: async (p) => {
          if (p.endsWith(victim)) throw new Error('HTTP 404');
          return fsFetch(p);
        },
        decodePng: pngDecode,
      },
      now,
    ).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(CompositingError);
    expect((err as CompositingError).phase).toBe('asset-fetch');
    expect((err as CompositingError).message).toContain(victim);
    expect((err as CompositingError).message).toContain('HTTP 404');
  });

  it('母片解碼失敗：CompositingError(asset-decode)', async () => {
    const err = await loadAssetPool(
      {
        files: FILES,
        fetchBytes: fsFetch,
        decodePng: async () => {
          throw new Error('bad png');
        },
      },
      now,
    ).catch((e: unknown) => e);
    expect((err as CompositingError).phase).toBe('asset-decode');
  });

  it('沒有任何母片：CompositingError(asset-fetch)', async () => {
    const err = await loadAssetPool({ files: {}, fetchBytes: fsFetch, decodePng: pngDecode }, now).catch((e: unknown) => e);
    expect((err as CompositingError).phase).toBe('asset-fetch');
  });

  it('母片尺寸不符：CompositingError(asset-pool)', async () => {
    const err = await loadAssetPool(
      { files: FILES, fetchBytes: fsFetch, decodePng: async () => ({ width: 2, height: 2, data: new Uint8Array(16) }) },
      now,
    ).catch((e: unknown) => e);
    expect((err as CompositingError).phase).toBe('asset-pool');
  });

  it('資產池缺少基準圖層：建立合成器失敗 CompositingError(asset-pool)', () => {
    const partial = { resolution: loaded.pool.resolution, layers: new Map([...loaded.pool.layers].filter(([k]) => !k.startsWith('head__'))) };
    expect(() => createKittenCompositor(partial)).toThrow(CompositingError);
    try {
      createKittenCompositor(partial);
    } catch (e) {
      expect((e as CompositingError).phase).toBe('asset-pool');
    }
  });
});

describe('B 組 shared_variants 於執行期資產池生效（#209 AC-7）', () => {
  const base = { body: 'chubby', coatPattern: 'solid', ears: 'small_round', eyes: 'big_round', head: 'flat_face', pupilColor: 'amber', tail: 'short_bobtail' } as const;
  const colorParams = { lightnessDelta: 0, primaryHex: '#808080', saturationDelta: 0, secondaryHex: null };
  const appearance = (over: Record<string, string>): Parameters<typeof composeKitten>[1] => ({ ...base, colorParams, ...over }) as never;

  it('資產池含 B 組圖層（head standard_round）', () => {
    expect(loaded.pool.layers.has('head__standard_round__fur_base')).toBe(true);
    expect(loaded.pool.layers.has('leg_L__short_legs__fur_base')).toBe(true);
  });

  it('head standard_round 不再 variant_fallback，且 slot_head 與加菲基準不同', () => {
    const compositor = createKittenCompositor(loaded.pool);
    const b = composeKitten(compositor, appearance({ head: 'standard_round' }), now);
    const a = composeKitten(compositor, appearance({}), now);
    expect(b.warnings.filter((w) => w.code === 'variant_fallback' && w.field === 'appearance.head')).toHaveLength(0);
    expect(Buffer.compare(Buffer.from(b.slots.slot_head.data), Buffer.from(a.slots.slot_head.data))).not.toBe(0);
  });

  it('兩目錄同名檔案：mergePartUrls 拋錯', () => {
    expect(() => mergePartUrls({ '/a/head__x__linework.png': 'u1' }, { '/b/head__x__linework.png': 'u2' })).toThrow(/重複/);
    expect(mergePartUrls({ '/a/x.png': 'u1' }, { '/b/y.png': 'u2' })).toEqual({ 'x.png': 'u1', 'y.png': 'u2' });
  });
});

describe('composeKitten：合成輸入只用 genetics.appearance', () => {
  it('全部 20 組 seed、每隻小貓之執行期暫代警告與夾具 kittenWarnings 完全一致（不過濾、不重抽）', () => {
    const { fixture, source } = loadFixture(fixtureJson);
    const compositor = createKittenCompositor(loaded.pool);
    let kittens = 0;
    let withWarnings = 0;
    for (const entry of fixture.entries) {
      const litter = source.getLitter(entry.fatherParentId, entry.motherParentId, entry.seed);
      if (!litter.ok) throw new Error(litter.error.message);
      for (const view of litter.value.kittens) {
        const c = composeKitten(compositor, view.kitten.genetics.appearance, now);
        const cmp = compareWarnings(c.warnings, view.placeholderWarnings);
        expect(cmp.equal, `${view.kitten.kittenId} runtimeOnly=${cmp.runtimeOnly.join('|')} fixtureOnly=${cmp.fixtureOnly.join('|')}`).toBe(true);
        // 契約 §3.1：短毛 slot_chest_ruff 為 1×1 全透明，其餘槽位為 1024
        for (const slot of SLOT_NAMES) expect([1024, 1]).toContain(c.slots[slot].width);
        expect(c.slots.slot_head.width).toBe(1024);
        kittens += 1;
        if (view.placeholderWarnings.length > 0) withWarnings += 1;
      }
    }
    expect(kittens).toBe(fixture.entries.reduce((n, e) => n + e.litter.kittens.length, 0));
    expect(withWarnings).toBe(0); // 遮罩補齊後全數無警告；逐隻一致比對仍保留
  }, 300_000);

  it('合成器拋錯：CompositingError(compose)', () => {
    const broken = {
      ...createKittenCompositor(loaded.pool),
      composeCatParts: () => {
        throw new Error('boom');
      },
    };
    expect(() => composeKitten(broken, {} as never, now)).toThrow(/合成失敗：boom/);
  });
});

describe('卡片靜態圖與 PNG 編碼', () => {
  it('composeCardSnapshot：256×256，含足量非透明像素且四角透明', () => {
    const { fixture } = loadFixture(fixtureJson);
    const kitten = fixture.entries[0]!.litter.kittens[0]!;
    const c = composeKitten(createKittenCompositor(loaded.pool), kitten.genetics.appearance, now);
    const snap = composeCardSnapshot(c, 256);
    expect(snap.width).toBe(256);
    expect(snap.height).toBe(256);
    let opaque = 0;
    for (let i = 3; i < snap.data.length; i += 4) if (snap.data[i]! > 16) opaque++;
    const ratio = opaque / (256 * 256);
    expect(ratio).toBeGreaterThan(0.2);
    expect(ratio).toBeLessThan(0.9);
    for (const [x, y] of [[0, 0], [255, 0], [0, 255], [255, 255]] as const) expect(snap.data[(y * 256 + x) * 4 + 3]).toBe(0);
  });

  it('loadFaceOverlays＋composeCardSnapshot：疊加嘴／鬍鬚後輸出不同且仍 256×256；缺檔拋 asset-fetch', async () => {
    const { fixture } = loadFixture(fixtureJson);
    const appearance = fixture.entries[0]!.litter.kittens[0]!.genetics.appearance;
    const c = composeKitten(createKittenCompositor(loaded.pool), appearance, now);
    const overlays = await loadFaceOverlays({ files: FILES, fetchBytes: fsFetch, decodePng: pngDecode });
    expect(overlays.mouth.width).toBe(1024);
    const plain = composeCardSnapshot(c, 256);
    const withFace = composeCardSnapshot(c, 256, 'flat_face', overlays);
    expect(withFace.width).toBe(256);
    expect(withFace.height).toBe(256);
    expect(Buffer.from(withFace.data).equals(Buffer.from(plain.data))).toBe(false);
    const other = composeCardSnapshot(c, 256, 'square_muzzle', overlays);
    expect(Buffer.from(other.data).equals(Buffer.from(withFace.data))).toBe(false);
    const { 'whiskers__standard__linework.png': _w, ...rest } = FILES;
    await expect(loadFaceOverlays({ files: rest, fetchBytes: fsFetch, decodePng: pngDecode })).rejects.toThrow(CompositingError);
  });

  it('深色貓的嘴線換色：composeKitten 帶出顯示色，卡片只有嘴部改變；其他毛色不帶', async () => {
    const { fixture } = loadFixture(fixtureJson);
    const base = fixture.entries[0]!.litter.kittens[0]!.genetics.appearance;
    const compose = (coatPattern: typeof base.coatPattern, primaryHex: string) =>
      composeKitten(createKittenCompositor(loaded.pool), { ...base, coatPattern, colorParams: { ...base.colorParams, primaryHex } }, now);
    expect(compose('solid', '#DF7D38').mouthLine).toBeNull();
    expect(compose('bicolor_tuxedo', '#2B2B2B').mouthLine).toBeNull();
    const black = compose('solid', '#2B2B2B');
    expect(black.mouthLine).toEqual({ r: 88, g: 88, b: 88 });
    const overlays = await loadFaceOverlays({ files: FILES, fetchBytes: fsFetch, decodePng: pngDecode });
    const shown = composeCardSnapshot(black, 256, 'flat_face', overlays);
    const plain = composeCardSnapshot({ ...black, mouthLine: null }, 256, 'flat_face', overlays);
    const mouth = buildFaceOverlayLayers(256, 256, 'flat_face', black.bodyVariant)[0]!;
    let changed = 0;
    for (let i = 0; i < shown.data.length; i++) {
      if (shown.data[i] === plain.data[i]) continue;
      changed++;
      expect(i % 4).not.toBe(3);
      const x = Math.floor(i / 4) % 256;
      const y = Math.floor(i / 4 / 256);
      expect(x >= mouth.dx - 1 && x <= mouth.dx + 256 * mouth.scale + 1).toBe(true);
      expect(y >= mouth.dy - 1 && y <= mouth.dy + 256 * mouth.scale + 1).toBe(true);
    }
    expect(changed).toBeGreaterThan(0);
  });

  it('composeCardSnapshot 版面不合法：CompositingError(snapshot)', () => {
    const { fixture } = loadFixture(fixtureJson);
    const c = composeKitten(createKittenCompositor(loaded.pool), fixture.entries[0]!.litter.kittens[0]!.genetics.appearance, now);
    expect(() => composeCardSnapshot(c, 0)).toThrow(CompositingError);
  });

  it('encodeSlots：依 17 槽順序編碼；編碼失敗為 CompositingError(encode)', async () => {
    const { fixture } = loadFixture(fixtureJson);
    const c = composeKitten(createKittenCompositor(loaded.pool), fixture.entries[0]!.litter.kittens[0]!.genetics.appearance, now);
    const ok = await encodeSlots(c, async () => new Uint8Array([1]));
    expect(ok.map((s) => s.slot)).toEqual([...SLOT_NAMES]);
    expect(ok[0]!.origin).toContain('1024px');
    const err = await encodeSlots(c, async () => {
      throw new Error('no canvas');
    }).catch((e: unknown) => e);
    expect((err as CompositingError).phase).toBe('encode');
    expect((err as CompositingError).message).toContain('slot_head');
  });
});
