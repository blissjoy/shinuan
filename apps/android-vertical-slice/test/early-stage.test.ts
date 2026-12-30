/**
 * 命名時提前製作貓家用圖（TC-HOME-06）：手機端沿用同一次結果、取消不留檔、失敗重試。
 * 原生模組以替身代替；開發自測不等於獨立 QA 驗收。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createFixtureDataSource, parseFixtureCore, type KittenView } from '@shinuan/adoption-flow';
import { FACE_LINE_SLOT_NAMES, SIDE_LAYER_NAMES, SIDE_SLOT_NAMES, SLOT_NAMES } from '@shinuan/cat-compositor';
import type { EarlyStageFlow } from '@shinuan/pet-session';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fixtureJson from '../../../packages/adoption-flow/fixtures/fixture-core.v1.json';
import {
  COMPOSE_LOG,
  cancelComposeGroup,
  configureComposeEnv,
  releaseComposeCaches,
  stageCachedKittenId,
  type NativeComposeApi,
} from '../src/compose/compose-service';
import { createAppEarlyStage } from '../src/compose/early-stage';
import type { StageCacheStore } from '../src/compose/stage-cache-store';
import { createComposeCodec } from '../src/native/png-codec-core';
import { STAGE_TIMING } from '../src/perf/stage-timing-runtime';
import { loadStageSlots } from '../src/screens/hooks';
import { createFakeNative } from './helpers/fake-native-codec';

const src = (files: readonly string[]): Record<string, string> => Object.fromEntries(files.map((f) => [f, `src:${f}`]));
const FRONT = [...SLOT_NAMES, ...FACE_LINE_SLOT_NAMES];
const TOTAL = FRONT.length + SIDE_SLOT_NAMES.length;
const [catA, catB] = ((): readonly KittenView[] => {
  const parsed = parseFixtureCore(fixtureJson);
  if (!parsed.ok) throw new Error('FIXTURE-CORE 驗證失敗');
  const e = parsed.fixture.entries[0]!;
  const litter = createFixtureDataSource(parsed.fixture).getLitter(e.fatherParentId, e.motherParentId, e.seed);
  if (!litter.ok) throw new Error(litter.error.message);
  return litter.value.kittens;
})() as [KittenView, KittenView];

const flow = (step: EarlyStageFlow['step'], view: KittenView): EarlyStageFlow => ({
  step,
  litter: { kittens: [catA, catB] } as unknown as EarlyStageFlow['litter'],
  viewedKittenId: view.kitten.kittenId,
  adopted: step === 'ADOPTED' ? ({ name: '小暖', kitten: view } as unknown as EarlyStageFlow['adopted']) : null,
});

interface Job { readonly group: string; finish(): void; fail(message: string): void }
let jobs: Job[];
let files: Set<string>;
let cancelled: string[];
let holdRemoval: Promise<void> | null;
const store = {
  own: vi.fn(),
  disown: vi.fn(() => true),
  findStage: vi.fn(async () => null),
  invalidate: vi.fn(async () => undefined),
  saveStage: vi.fn(async () => undefined),
  keepsCard: () => false,
};
const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 5));

beforeEach(() => {
  jobs = [];
  cancelled = [];
  holdRemoval = null;
  const disk = (files = new Set<string>());
  vi.clearAllMocks();
  STAGE_TIMING.reset();
  configureComposeEnv({
    files: src([...['head', 'body'].map((n) => `${n}.png`), ...FACE_LINE_SLOT_NAMES.map((s) => `${s}.png`)]),
    sideFiles: () => src(SIDE_LAYER_NAMES.map((n) => `${n}.png`)),
    fetchBytes: async () => new Uint8Array(),
    codec: {
      ...createComposeCodec(() => createFakeNative()),
      removeSlotFile: async (n: string) => {
        await holdRemoval;
        disk.delete(n);
      },
    },
    native: {
      configureComposeMasters: async () => undefined,
      cancelGroup: async (g: string) => void cancelled.push(g),
      composeStageSlots: (group: string, key: string) =>
        new Promise((resolve, reject) => {
          const uri = (slot: string): string => `file:///slot/${key.replace(/\W/g, '_')}_${slot}.png`;
          jobs.push({
            group,
            finish: () => {
              const slotUris = FRONT.map(uri);
              const sideSlots = SIDE_SLOT_NAMES.map((slot) => ({ slot, uri: uri(slot) }));
              for (const u of [...slotUris, ...sideSlots.map((s) => s.uri)]) disk.add(u.slice(u.lastIndexOf('/') + 1));
              resolve({ cacheKey: key, slotUris, sideSlots, warnings: [] });
            },
            fail: (m) => reject(new Error(m)),
          });
        }),
    } as unknown as NativeComposeApi,
    persist: { store: store as unknown as StageCacheStore, assetTag: () => 'v1' },
  });
});
afterEach(() => vi.restoreAllMocks());

const named = async (view = catA) => {
  const early = createAppEarlyStage();
  early.update(flow('NAMING', view));
  await settle();
  return early;
};

describe('貓家沿用命名時的結果', () => {
  it('命名時已做完：貓家不再合成，取用時才保存與開始計時', async () => {
    const early = await named();
    jobs[0]!.finish();
    await settle();
    expect([store.saveStage.mock.calls.length, STAGE_TIMING.isActive()]).toEqual([0, false]);
    const home = loadStageSlots(catA, 'home');
    early.update(flow('ADOPTED', catA));
    expect((await home).length).toBe(TOTAL);
    expect([jobs.length, store.saveStage.mock.calls.length, STAGE_TIMING.isActive()]).toEqual([1, 1, true]);
    await loadStageSlots(catA, 'home-2');
    early.dispose();
    await settle();
    expect([jobs.length, store.saveStage.mock.calls.length, files.size]).toEqual([1, 1, TOTAL]);
  });

  it('還在做：貓家接著等同一次，完成後保存一次', async () => {
    const early = await named();
    const home = loadStageSlots(catA, 'home');
    early.update(flow('ADOPTED', catA));
    jobs[0]!.finish();
    expect((await home).length).toBe(TOTAL);
    expect([jobs.length, store.saveStage.mock.calls.length]).toEqual([1, 1]);
  });

  it('接手後改由貓家決定取消，原生工作真的中止', async () => {
    const early = await named();
    const home = loadStageSlots(catA, 'home', () => true);
    early.update(flow('ADOPTED', catA));
    cancelComposeGroup('home');
    expect(cancelled).toContain(jobs[0]!.group);
    jobs[0]!.fail('ERR_COMPOSE_CANCELLED: x');
    await expect(home).rejects.toThrow('ERR_COMPOSE_CANCELLED');
  });

  it('命名時失敗：不影響領養，貓家重新製作', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const early = await named();
    jobs[0]!.fail('記憶體不足');
    await settle();
    expect(warn).toHaveBeenCalledTimes(1);
    const home = loadStageSlots(catA, 'home');
    early.update(flow('ADOPTED', catA));
    await settle();
    jobs[1]!.finish();
    expect((await home).length).toBe(TOTAL);
  });
});

describe('放棄時取消並釋放', () => {
  it('製作中返回：中止原生工作，不保存也不記錄', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const early = await named();
    early.update(flow('VIEW_KITTEN', catA));
    expect(cancelled).toContain(jobs[0]!.group);
    expect(stageCachedKittenId()).toBeNull();
    jobs[0]!.finish(); // 取消送達前原生端已做完
    await settle();
    expect([files.size, store.saveStage.mock.calls.length, COMPOSE_LOG.length, warn.mock.calls.length]).toEqual([0, 0, 0, 0]);
  });

  it('做完後返回：刪掉全部檔案', async () => {
    const early = await named();
    jobs[0]!.finish();
    await settle();
    expect(files.size).toBe(TOTAL);
    early.update(flow('VIEW_KITTEN', catA));
    await settle();
    expect([files.size, stageCachedKittenId(), store.saveStage.mock.calls.length]).toEqual([0, null, 0]);
  });

  it('改選別隻：只留下新的那隻', async () => {
    const early = await named();
    jobs[0]!.finish();
    await settle();
    early.update(flow('NAMING', catB));
    await settle();
    jobs[1]!.finish();
    await settle();
    expect([files.size, stageCachedKittenId()]).toEqual([TOTAL, catB.kitten.kittenId]);
  });

  it('返回後立刻再選同一隻：等舊檔刪完才重做，不會刪到新檔', async () => {
    const early = await named();
    jobs[0]!.finish();
    await settle();
    let removed = (): void => undefined;
    holdRemoval = new Promise((r) => (removed = r));
    early.update(flow('VIEW_KITTEN', catA));
    early.update(flow('NAMING', catA));
    await settle();
    expect(jobs.length).toBe(1);
    removed();
    await settle();
    jobs[1]!.finish();
    await settle();
    expect(files.size).toBe(TOTAL);
  });

  it('清除資料後離開命名：可安全重複釋放', async () => {
    const early = await named();
    jobs[0]!.finish();
    await settle();
    releaseComposeCaches();
    early.update(flow('SELECT_PARENTS', catA));
    await settle();
    expect(files.size).toBe(0);
  });
});

it('App 接線：隨領養流程更新，只在 App 結束時 dispose', () => {
  const app = readFileSync(join(import.meta.dirname, '..', 'src', 'App.tsx'), 'utf8');
  expect(app).toContain('useMemo(createAppEarlyStage, [])');
  expect(app).toContain('useEffect(() => earlyStage.update(flow), [earlyStage, flow]);');
  expect(app).toContain('useEffect(() => earlyStage.dispose, [earlyStage]);');
});
