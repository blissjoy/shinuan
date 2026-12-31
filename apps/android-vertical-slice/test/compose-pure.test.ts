/**
 * Android 合成服務純 TS 部分（Node 執行，不 import react-native）：
 * 注入 fs 版 fetchBytes，以真實母片驗證資產池（除錯／驗證用 JS 資產池，PERF-01 後不再用於卡片／17 槽合成）。
 * 卡片／17 槽走原生合成之行為見 `compose-native.test.ts`。
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { bytesToBase64, pngToDataUri } from '../src/compose/base64';
import { POOL_TIMINGS, configureComposeEnv, getPool } from '../src/compose/compose-service';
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

describe('base64', () => {
  it('與 Buffer 結果一致（含 0／1／2 位元組餘數）', () => {
    for (const len of [0, 1, 2, 3, 4, 5, 100, 20000]) {
      const b = new Uint8Array(len).map((_, i) => (i * 37 + 11) & 255);
      expect(bytesToBase64(b)).toBe(Buffer.from(b).toString('base64'));
    }
    expect(pngToDataUri(new Uint8Array([1, 2, 3]))).toBe('data:image/png;base64,AQID');
  });
});

describe('compose-service 資產池（注入 fs 版 fetchBytes ＋ fake native codec）', () => {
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
    // #252：另含 assets/cats/poses 專用姿勢資產 98 張（含 #316 側面走路 8 張、理毛 21 張；FILES 不含，避免其他測試池意外含姿勢槽）
    const poses = readdirSync(join(CATS_DIR, 'poses')).filter((f) => f.endsWith('.png'));
    expect(poses.length).toBe(98);
    for (const f of poses) expect(names).toContain(f);
    const limbs = readdirSync(join(CATS_DIR, 'limb_masks')).filter((f) => f.endsWith('.png'));
    expect(limbs).toHaveLength(16);
    const patterns = readdirSync(join(CATS_DIR, 'pattern_masks')).filter((f) => f.endsWith('.png'));
    expect(patterns).toHaveLength(68);
    for (const file of patterns) {
      expect(keys.find(k => k.key === file)?.path).toBe('../../../../assets/cats/pattern_masks/' + file);
    }
    expect([...names].sort()).toEqual([...Object.keys(FILES), ...poses, ...limbs, ...patterns].sort());
  });
});
