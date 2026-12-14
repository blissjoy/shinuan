/**
 * Android 合成服務純 TS 部分（Node 執行，不 import react-native）：
 * 注入 fs 版 fetchBytes，以真實母片對 FIXTURE-CORE 前 3 隻小貓驗證 17 槽、快取只留最近 1 隻、release 清空。
 * 解碼／編碼走 fake native codec（`./helpers/fake-native-codec`，內部借用 `src/codec/png`）。
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createFixtureDataSource, parseFixtureCore, type KittenView } from '@shinuan/adoption-flow';
import { SLOT_NAMES } from '@shinuan/cat-compositor';
import { beforeAll, describe, expect, it } from 'vitest';
import fixtureJson from '../../../packages/adoption-flow/fixtures/fixture-core.v1.json';
import { bytesToBase64, pngToDataUri } from '../src/compose/base64';
import {
  COMPOSE_LOG,
  POOL_TIMINGS,
  configureComposeEnv,
  getAppearanceCardUri,
  getCardImageUri,
  getPool,
  getStageSlots,
  releaseComposeCaches,
  stageCachedKittenId,
} from '../src/compose/compose-service';
import { setFault } from '../src/compose/faults';
import { INJECT_RESOLUTION, composeKitten, compositorLayerFiles, createKittenCompositor } from '../src/compose/kitten-compositor';
import { createComposeCodec } from '../src/native/png-codec-core';
import { createFakeNative } from './helpers/fake-native-codec';

const CATS_DIR = join(import.meta.dirname, '..', '..', '..', 'assets', 'cats');
// #209：與 parts-assets.ts 相同——兩目錄（exotic_flat_face ＋ shared_variants）合併，排除 ANCHOR 母片；同名即拋錯
const FILES: Record<string, string> = {};
for (const d of ['exotic_flat_face', 'shared_variants']) {
  for (const f of readdirSync(join(CATS_DIR, d)).filter((x) => x.endsWith('.png') && !x.startsWith('ANCHOR_'))) {
    if (f in FILES) throw new Error(`兩目錄資產同名：${f}`);
    FILES[f] = join(CATS_DIR, d, f);
  }
}

async function fsFetch(path: string): Promise<Uint8Array> {
  return new Uint8Array(readFileSync(path));
}

function firstKittens(n: number): KittenView[] {
  const parsed = parseFixtureCore(fixtureJson);
  if (!parsed.ok) throw new Error('FIXTURE-CORE 驗證失敗');
  const source = createFixtureDataSource(parsed.fixture);
  const out: KittenView[] = [];
  for (const entry of parsed.fixture.entries) {
    const litter = source.getLitter(entry.fatherParentId, entry.motherParentId, entry.seed);
    if (!litter.ok) throw new Error(litter.error.message);
    for (const v of litter.value.kittens) {
      if (out.length < n) out.push(v);
    }
    if (out.length >= n) break;
  }
  return out;
}

describe('base64', () => {
  it('與 Buffer 結果一致（含 0／1／2 位元組餘數）', () => {
    for (const len of [0, 1, 2, 3, 4, 5, 100, 20000]) {
      const b = new Uint8Array(len).map((_, i) => (i * 37 + 11) & 255);
      expect(bytesToBase64(b)).toBe(Buffer.from(b).toString('base64'));
    }
    expect(pngToDataUri(new Uint8Array([1, 2, 3]))).toBe('data:image/png;base64,AQID');
  });
});

describe('compose-service（注入 fs 版 fetchBytes ＋ fake native codec）', () => {
  const native = createFakeNative();
  beforeAll(() => {
    configureComposeEnv({ files: FILES, fetchBytes: fsFetch, codec: createComposeCodec(() => native) });
  });

  it('注入後載入合成用母片並建立 1024 資產池', async () => {
    expect(INJECT_RESOLUTION).toBe(1024);
    const { pool, timings } = await getPool();
    expect(pool.resolution).toBe(INJECT_RESOLUTION);
    expect(timings.layerCount).toBe(compositorLayerFiles(FILES).length);
    expect(POOL_TIMINGS?.layerCount).toBe(timings.layerCount);
  }, 300_000);

  it('B 組 shared_variants 於執行期資產池生效：head standard_round 不再 variant_fallback（#209 AC-6①）', async () => {
    const { pool } = await getPool();
    expect(pool.layers.has('head__standard_round__fur_base')).toBe(true);
    const compositor = await createKittenCompositor(pool);
    const appearance = {
      body: 'chubby',
      coatPattern: 'solid',
      colorParams: { lightnessDelta: 0, primaryHex: '#808080', saturationDelta: 0, secondaryHex: null },
      ears: 'small_round',
      eyes: 'big_round',
      head: 'standard_round',
      pupilColor: 'amber',
      tail: 'short_bobtail',
    } as never;
    const c = composeKitten(compositor, appearance, () => 0);
    expect(c.warnings.filter((w) => w.code === 'variant_fallback' && w.field === 'appearance.head')).toHaveLength(0);
  }, 300_000);

  it('parts-assets.ts 的 PART_ASSETS 涵蓋 B 組 85 張（含 batch-06 遮罩 38 張）、與 exotic 檔名無重複（#209 AC-6②；該檔 import react-native，改讀原始碼文字）', () => {
    const src = readFileSync(join(import.meta.dirname, '..', 'src', 'compose', 'parts-assets.ts'), 'utf8');
    const keys = [...src.matchAll(/^\s+'([^']+\.png)': require\('([^']+)'\),\s*$/gm)].map((m) => ({ key: m[1]!, path: m[2]! }));
    const names = keys.map((k) => k.key);
    expect(new Set(names).size).toBe(names.length);
    const shared = readdirSync(join(CATS_DIR, 'shared_variants')).filter((f) => f.endsWith('.png'));
    expect(shared.length).toBe(85);
    for (const f of shared) {
      const entry = keys.find((k) => k.key === f);
      expect(entry, f).toBeDefined();
      expect(entry!.path).toBe(`../../../../assets/cats/shared_variants/${f}`);
    }
    // 與測試用 FILES（排除 ANCHOR）一致：Metro 對照表鍵集合 === 兩目錄合成檔名集合
    expect([...names].sort()).toEqual(Object.keys(FILES).sort());
  });

  it('前 3 隻小貓各產出 17 槽（槽名與 SLOT_NAMES 一致），快取只保留最近 1 隻，release 後清空', async () => {
    const kittens = firstKittens(3);
    expect(kittens.length).toBe(3);
    for (const view of kittens) {
      const slots = await getStageSlots(view);
      expect(slots.map((s) => s.slot)).toEqual([...SLOT_NAMES]);
      expect(slots.length).toBe(17);
      for (const s of slots) {
        expect(s.fileUri.startsWith('file:///')).toBe(true);
        const stored = native.files.get(`slot/${s.fileName}`);
        expect(stored?.length ?? 0).toBeGreaterThan(0);
        // PNG 簽章
        expect(Array.from(stored!.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
      }
      expect(stageCachedKittenId()).toBe(view.kitten.kittenId);
    }
    expect(COMPOSE_LOG.filter((l) => l.purpose === 'stage').length).toBe(3);

    // 同一隻（最近 1 隻）命中快取，不再合成
    const last = kittens[2]!;
    expect(await getStageSlots(last)).toBe(await getStageSlots(last));
    expect(COMPOSE_LOG.filter((l) => l.purpose === 'stage').length).toBe(3);

    // 第 1 隻已被擠出，重新取得需再合成
    await getStageSlots(kittens[0]!);
    expect(COMPOSE_LOG.filter((l) => l.purpose === 'stage').length).toBe(4);
    expect(stageCachedKittenId()).toBe(kittens[0]!.kitten.kittenId);

    for (const l of COMPOSE_LOG) {
      expect(l.composeMs).toBeGreaterThanOrEqual(0);
      expect(l.comparison.equal, `${l.kittenId}`).toBe(true);
    }

    releaseComposeCaches();
    expect(stageCachedKittenId()).toBeNull();
    expect(COMPOSE_LOG.length).toBe(0);
    // 資產池保留
    expect(POOL_TIMINGS).not.toBeNull();
  }, 600_000);

  it('卡片靜態圖回傳 file:// URI（card 目錄）並只合成一次', async () => {
    const view = firstKittens(1)[0]!;
    const a = await getCardImageUri(view);
    expect(a.startsWith('file:///cache/card-snapshots/c')).toBe(true);
    expect(Array.from(native.files.get(`card/${a.slice(a.lastIndexOf('/') + 1)}`)!.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(await getCardImageUri(view)).toBe(a);
    expect(COMPOSE_LOG.filter((l) => l.purpose === 'card').length).toBe(1);
    releaseComposeCaches();
  }, 300_000);

  it('getAppearanceCardUri：以 PetAppearance 合成卡片靜態圖，相同 key 只合成一次，且不寫入 COMPOSE_LOG／不影響 getCardImageUri', async () => {
    const view = firstKittens(1)[0]!;
    const appearance = view.kitten.genetics.appearance;
    const logBefore = COMPOSE_LOG.length;
    const a = await getAppearanceCardUri('k-test', appearance);
    expect(a.startsWith('file:///cache/card-snapshots/')).toBe(true);
    expect(Array.from(native.files.get(`card/${a.slice(a.lastIndexOf('/') + 1)}`)!.slice(0, 4))).toEqual([0x89, 0x50, 0x4e, 0x47]);
    const [b, c] = await Promise.all([getAppearanceCardUri('k-test', appearance), getAppearanceCardUri('k-test', appearance)]);
    expect(b).toBe(a);
    expect(c).toBe(a);
    expect(COMPOSE_LOG.length).toBe(logBefore);
    // 與同一隻小貓的 KittenView 卡片圖為不同快取鍵
    const kittenUri = await getCardImageUri(view);
    expect(kittenUri).not.toBe(a);
    releaseComposeCaches();
  }, 300_000);

  it('getAppearanceCardUri：compose 故障時拋 CompositingError 且失敗不留快取（可重試）', async () => {
    const appearance = firstKittens(1)[0]!.kitten.genetics.appearance;
    setFault('compose');
    const err = await getAppearanceCardUri('k-fail', appearance).catch((e: unknown) => e);
    setFault(null);
    expect((err as { phase?: string }).phase).toBe('compose');
    const ok = await getAppearanceCardUri('k-fail', appearance);
    expect(ok.startsWith('file:///cache/card-snapshots/')).toBe(true);
    releaseComposeCaches();
  }, 300_000);

  it('診斷故障注入：compose 故障拋 CompositingError(compose)，且失敗不留快取', async () => {
    const view = firstKittens(1)[0]!;
    setFault('compose');
    const err = await getStageSlots(view).catch((e: unknown) => e);
    setFault(null);
    expect((err as { phase?: string }).phase).toBe('compose');
    expect(stageCachedKittenId()).toBeNull();
    releaseComposeCaches();
  }, 300_000);
});
