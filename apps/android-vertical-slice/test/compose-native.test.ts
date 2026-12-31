/**
 * PERF-01：compose-service 改走原生背景合成（以 mock 原生模組驗證）。
 * 涵蓋：母片只注入一次、原生呼叫參數、cacheKey 去重、警告碼轉換、取消靜默與 cancelGroup、hooks unmount 取消。
 * 不含任何像素運算（原生行為由 Kotlin 單元／實機測試負責）；開發自測不等於獨立 QA 驗收。
 */
import { createFixtureDataSource, parseFixtureCore, type KittenView } from '@shinuan/adoption-flow';
import { ALL_STAGE_SLOT_NAMES, BODY_FIT_TAG, FACE_LINE_SLOT_NAMES, GROOM_SLOT_NAMES, POSED_BODY_SLOTS, SLOT_NAMES as BASE_SLOT_NAMES } from '@shinuan/cat-compositor';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixtureJson from '../../../packages/adoption-flow/fixtures/fixture-core.v1.json';
import {
  COMPOSE_LOG,
  cancelComposeGroup,
  configureComposeEnv,
  getAppearanceCardUri,
  getCardImageUri,
  getStageSlots,
  isComposeCancelled,
  newComposeGroupId,
  releaseComposeCaches,
  stageCachedKittenId,
  type NativeComposeApi,
} from '../src/compose/compose-service';
import { setFault } from '../src/compose/faults';
import { createComposeCodec } from '../src/native/png-codec-core';
import { STAGE_TIMING } from '../src/perf/stage-timing-runtime';
import { createFakeNative } from './helpers/fake-native-codec';

// ---- 以最小 stub 取代 react，讓 hooks 可在 Node 直接執行並取得 cleanup ----
const effects: Array<() => (() => void) | undefined> = [];
vi.mock('react', () => ({
  useEffect: (fn: () => (() => void) | undefined) => {
    effects.push(fn);
  },
  useState: (init: unknown) => [init, () => undefined],
}));

const { useCardUri, useStageSlots } = await import('../src/screens/hooks');

function firstKitten(): KittenView {
  const parsed = parseFixtureCore(fixtureJson);
  if (!parsed.ok) throw new Error('FIXTURE-CORE 驗證失敗');
  const source = createFixtureDataSource(parsed.fixture);
  const entry = parsed.fixture.entries[0]!;
  const litter = source.getLitter(entry.fatherParentId, entry.motherParentId, entry.seed);
  if (!litter.ok) throw new Error(litter.error.message);
  return litter.value.kittens[0]!;
}

/** 沒有姿勢素材時的舞台槽：基本 17 槽＋9 張嘴線、閉眼線。 */
const SLOT_NAMES = [...BASE_SLOT_NAMES, ...FACE_LINE_SLOT_NAMES];

interface MockNative extends NativeComposeApi {
  configure: ReturnType<typeof vi.fn>;
  card: ReturnType<typeof vi.fn>;
  stage: ReturnType<typeof vi.fn>;
  cancel: ReturnType<typeof vi.fn>;
}

function createMockNative(): MockNative {
  const configure = vi.fn(async () => undefined);
  const card = vi.fn(async (_g: string, cacheKey: string) => ({
    cacheKey,
    uri: `file:///cache/card-snapshots/${cacheKey.replace(/[^a-z0-9]/gi, '_')}.png`,
    warnings: [] as string[],
  }));
  const stage = vi.fn(async (_g: string, cacheKey: string) => ({
    cacheKey,
    slotUris: SLOT_NAMES.map((s) => `file:///cache/rive-slots/${cacheKey.replace(/[^a-z0-9]/gi, '_')}_${s}.png`),
    warnings: [] as string[],
  }));
  const cancel = vi.fn(async () => undefined);
  return {
    configure,
    card,
    stage,
    cancel,
    configureComposeMasters: configure as NativeComposeApi['configureComposeMasters'],
    composeCard: card as NativeComposeApi['composeCard'],
    composeStageSlots: stage as unknown as NativeComposeApi['composeStageSlots'],
    cancelGroup: cancel as NativeComposeApi['cancelGroup'],
  };
}

const LINE_FILES: Record<string, string> = Object.fromEntries(FACE_LINE_SLOT_NAMES.map((s) => [`${s}.png`, `src:${s}`]));
const FILES: Record<string, string> = { ...LINE_FILES, 'head__flat_face__fur_base.png': 'head_flat_face_fur_base', 'notes.txt': 'ignored', 'ears__small_round__fur_base.png': 'ears_small_round_fur_base' };

let native: MockNative;
const codec = createComposeCodec(() => createFakeNative());

function setup(): void {
  native = createMockNative();
  configureComposeEnv({ files: FILES, fetchBytes: async () => new Uint8Array(), codec, native });
}

beforeEach(() => {
  effects.length = 0;
  setFault(null);
  setup();
});

/** S21 實測之取消錯誤（PR #346）：經 JNI 傳回時帶 Java 例外類別前綴與堆疊。 */
const nativeCancelled = (group: string): Error =>
  new Error(
    `java.lang.RuntimeException: ERR_COMPOSE_CANCELLED: 合成任務已取消（group=${group}，執行中中止）\n` +
      '\tat com.margelo.nitro.shinuan.pngcodec.ComposeBridge.toError(ComposeBridge.kt:61)',
  );

describe('母片注入（一次）', () => {
  it('configureComposeEnv 只注入合成用母片（排序、過濾非 png／非母片），多次合成不重複呼叫', async () => {
    await getAppearanceCardUri('a', firstKitten().kitten.genetics.appearance);
    await getAppearanceCardUri('b', firstKitten().kitten.genetics.appearance);
    await getStageSlots(firstKitten());
    expect(native.configure).toHaveBeenCalledTimes(1);
    const [files, sources] = native.configure.mock.calls[0] as [string[], string[]];
    expect(files).toEqual([...files].sort());
    expect(files.every((f) => f.endsWith('.png'))).toBe(true);
    expect(sources).toHaveLength(files.length);
    expect(files).not.toContain('notes.txt');
  });

  it('嘴線、閉眼線與鬍鬚線稿（非合成器零件）存在於母片集時一併注入並維持排序，smile 只送一次；其他表情線稿不注入', async () => {
    native = createMockNative();
    configureComposeEnv({
      files: { ...FILES, 'whiskers__standard__linework.png': 'whiskers_std', 'mouth_expr__other__linework.png': 'other' },
      fetchBytes: async () => new Uint8Array(),
      codec,
      native,
    });
    await getAppearanceCardUri('ov', firstKitten().kitten.genetics.appearance);
    const [files, sources] = native.configure.mock.calls[0] as [string[], string[]];
    for (const f of Object.keys(LINE_FILES)) {
      expect(files.filter((x) => x === f)).toEqual([f]);
      expect(sources[files.indexOf(f)]).toBe(LINE_FILES[f]);
    }
    expect(files).toContain('whiskers__standard__linework.png');
    expect(files).not.toContain('mouth_expr__other__linework.png');
    expect(files).toEqual([...files].sort());
    expect(sources[files.indexOf('whiskers__standard__linework.png')]).toBe('whiskers_std');
  });

  it('母片注入失敗：合成拋 asset-pool 錯誤，且下次呼叫會重試', async () => {
    native = createMockNative();
    native.configure.mockRejectedValueOnce(new Error('boom')).mockRejectedValueOnce(new Error('boom2'));
    configureComposeEnv({ files: FILES, fetchBytes: async () => new Uint8Array(), codec, native });
    await Promise.resolve();
    await Promise.resolve();
    const err = await getAppearanceCardUri('x', firstKitten().kitten.genetics.appearance).catch((e: unknown) => e);
    expect((err as { phase?: string }).phase).toBe('asset-pool');
    await expect(getAppearanceCardUri('x', firstKitten().kitten.genetics.appearance)).resolves.toMatch(/^file:\/\//);
    expect(native.configure.mock.calls.length).toBeGreaterThanOrEqual(2);
  });
});

describe('getAppearanceCardUri（原生卡片）', () => {
  it('呼叫 composeCard 並傳入 groupId、cacheKey（appearance: 前綴）與輕量外觀；回傳 file:// URI', async () => {
    const app = firstKitten().kitten.genetics.appearance;
    const uri = await getAppearanceCardUri('k1', app, 'grp-1');
    expect(uri.startsWith('file:///cache/card-snapshots/')).toBe(true);
    expect(native.card).toHaveBeenCalledTimes(1);
    const [g, key, a] = native.card.mock.calls[0] as [string, string, Record<string, unknown>];
    expect(g.startsWith('shared-card#')).toBe(true); // 原生任務掛專屬共享 group，不綁單一呼叫端
    expect(key).toBe('appearance:k1');
    expect(a['head']).toBe(app.head);
    expect(a['primaryHex']).toBe(app.colorParams.primaryHex);
  });

  it('相同 cacheKey 去重：並行與後續呼叫只觸發一次原生合成；不同 key 另算；不寫入 COMPOSE_LOG', async () => {
    const app = firstKitten().kitten.genetics.appearance;
    const [a, b] = await Promise.all([getAppearanceCardUri('dup', app), getAppearanceCardUri('dup', app)]);
    expect(b).toBe(a);
    expect(await getAppearanceCardUri('dup', app)).toBe(a);
    expect(native.card).toHaveBeenCalledTimes(1);
    await getAppearanceCardUri('other', app);
    expect(native.card).toHaveBeenCalledTimes(2);
    expect(COMPOSE_LOG).toHaveLength(0);
  });

  it('失敗不留快取（可重試）；取消錯誤（ERR_COMPOSE_CANCELLED）可由 isComposeCancelled 辨識', async () => {
    const app = firstKitten().kitten.genetics.appearance;
    native.card.mockRejectedValueOnce(nativeCancelled('group g'));
    const err = await getAppearanceCardUri('c', app, 'g').catch((e: unknown) => e);
    expect(isComposeCancelled(err)).toBe(true);
    expect(isComposeCancelled(new Error('ERR_COMPOSE_OOM: x'))).toBe(false);
    // 沒有 JNI 前綴的格式同樣可辨識；真正失敗即使內文提到取消碼也不算取消
    expect(isComposeCancelled(new Error('ERR_COMPOSE_CANCELLED: g'))).toBe(true);
    expect(isComposeCancelled('java.lang.RuntimeException: ERR_COMPOSE_CANCELLED: g')).toBe(true);
    expect(isComposeCancelled(new Error('java.lang.RuntimeException: ERR_COMPOSE_INTERNAL: ERR_COMPOSE_CANCELLED'))).toBe(false);
    expect(isComposeCancelled(new Error('OutOfMemoryError'))).toBe(false);
    await expect(getAppearanceCardUri('c', app, 'g2')).resolves.toMatch(/^file:\/\//);
    expect(native.card).toHaveBeenCalledTimes(2);
  });

  it('診斷故障注入 compose：拋 CompositingError(compose)，不呼叫原生合成，失敗不留快取', async () => {
    const app = firstKitten().kitten.genetics.appearance;
    setFault('compose');
    const err = await getAppearanceCardUri('f', app).catch((e: unknown) => e);
    setFault(null);
    expect((err as { phase?: string }).phase).toBe('compose');
    expect(native.card).not.toHaveBeenCalled();
    await expect(getAppearanceCardUri('f', app)).resolves.toMatch(/^file:\/\//);
  });

  it('未注入原生模組：同步丟錯、不退回 JS 像素合成', () => {
    configureComposeEnv({ files: FILES, fetchBytes: async () => new Uint8Array(), codec });
    expect(() => getAppearanceCardUri('n', firstKitten().kitten.genetics.appearance)).toThrow(/未注入原生合成模組/);
  });
});

describe('getCardImageUri／getStageSlots（原生）', () => {
  it('getCardImageUri：只合成一次，警告碼 code:field 轉為既有警告型別並與 fixture 比對、寫入 COMPOSE_LOG', async () => {
    const view = firstKitten();
    native.card.mockImplementationOnce(async (_g: string, cacheKey: string) => ({
      cacheKey,
      uri: 'file:///cache/card-snapshots/c1.png',
      warnings: view.placeholderWarnings.map((w) => `${w.code}:${w.field}`),
    }));
    const a = await getCardImageUri(view, 'g');
    expect(await getCardImageUri(view, 'g')).toBe(a);
    expect(native.card).toHaveBeenCalledTimes(1);
    expect(COMPOSE_LOG).toHaveLength(1);
    expect(COMPOSE_LOG[0]!.purpose).toBe('card');
    expect(COMPOSE_LOG[0]!.runtimeWarnings.map((w) => `${w.code}:${w.field}`)).toEqual(view.placeholderWarnings.map((w) => `${w.code}:${w.field}`));
    expect(COMPOSE_LOG[0]!.comparison.equal).toBe(true);
  });

  it('體型等級：等級 0 與不傳等級是同一張、不帶 bodyLevel；等級 1、2 各自合成', async () => {
    const view = firstKitten();
    const plain = await getCardImageUri(view, 'g');
    expect(await getCardImageUri(view, 'g', 0)).toBe(plain);
    await getCardImageUri(view, 'g', 1);
    await getCardImageUri(view, 'g', 2);
    const [zero, one, two] = native.card.mock.calls as unknown as [string, string, Record<string, unknown>][];
    expect(native.card).toHaveBeenCalledTimes(3);
    expect(zero![2]).not.toHaveProperty('bodyLevel');
    expect([one![2], two![2]]).toEqual([{ ...zero![2], bodyLevel: 1 }, { ...zero![2], bodyLevel: 2 }]);
    expect([one![1], two![1]]).toEqual([`${zero![1]}|body-1-${BODY_FIT_TAG}`, `${zero![1]}|body-2-${BODY_FIT_TAG}`]);
  });

  it('#260 rebuilds cached cards and stage slots for the same kitten after a 26 to 36 slot upgrade', async () => {
    const view = firstKitten();
    const prior = await getStageSlots(view);
    expect(prior).toHaveLength(26);
    await getCardImageUri(view);
    const files: Record<string, string> = { ...FILES };
    for (const [, variant] of POSED_BODY_SLOTS) {
      for (const layer of ['fur_base', 'linework']) {
        const name = `body_torso__${variant}__${layer}`;
        files[name + '.png'] = name;
      }
    }
    const next = createMockNative();
    next.stage.mockImplementation(async (_group: string, cacheKey: string) => ({
      cacheKey, warnings: [], slotUris: [...ALL_STAGE_SLOT_NAMES, ...GROOM_SLOT_NAMES, ...FACE_LINE_SLOT_NAMES].map(slot => `file:///new/${slot}.png`),
    }));
    configureComposeEnv({ files, fetchBytes: async () => new Uint8Array(), codec, native: next });
    const rebuilt = await getStageSlots(view);
    expect(rebuilt.map(s => s.slot)).toEqual([...ALL_STAGE_SLOT_NAMES, ...GROOM_SLOT_NAMES, ...FACE_LINE_SLOT_NAMES]);
    expect(rebuilt.every(s => s.fileUri.startsWith('file:///new/'))).toBe(true);
    expect(await getStageSlots(view)).toBe(rebuilt);
    await getCardImageUri(view);
    expect(next.card).toHaveBeenCalledTimes(1);
    expect(next.stage).toHaveBeenCalledTimes(1);
  });

  it.each([...FACE_LINE_SLOT_NAMES])('#391：缺 %s 素材：拋 asset-pool 並指出缺哪一張，不呼叫原生、不留快取；補齊後可重試', async (name) => {
    const { [`${name}.png`]: _omit, ...rest } = FILES;
    configureComposeEnv({ files: rest, fetchBytes: async () => new Uint8Array(), codec, native });
    const err = (await getStageSlots(firstKitten()).catch((e: unknown) => e)) as Error & { phase?: string };
    expect(err.phase).toBe('asset-pool');
    expect(err.message).toContain(name);
    expect(native.stage).not.toHaveBeenCalled();
    expect(stageCachedKittenId()).toBeNull();
    setup();
    await expect(getStageSlots(firstKitten())).resolves.toHaveLength(26);
  });

  it('#391：舊版原生端只回傳 17 張：拒絕、刪除已寫的檔且不留快取', async () => {
    const removed: string[] = [];
    configureComposeEnv({ files: FILES, fetchBytes: async () => new Uint8Array(), codec: { ...codec, removeSlotFile: async (n: string) => void removed.push(n) } as typeof codec, native });
    native.stage.mockResolvedValueOnce({ cacheKey: 'k', warnings: [], slotUris: BASE_SLOT_NAMES.map((s) => `file:///old/${s}.png`) });
    await expect(getStageSlots(firstKitten())).rejects.toThrow('期望 26，實得 17');
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    expect([...removed].sort()).toEqual(BASE_SLOT_NAMES.map((s) => `${s}.png`).sort());
    expect(stageCachedKittenId()).toBeNull();
  });

  it('getStageSlots：26 槽依 SLOT_NAMES 排序、`file://` 契約（PIT-015）、快取只留最近 1 隻、release 清空', async () => {
    const view = firstKitten();
    const slots = await getStageSlots(view, 'stage-g');
    expect(slots.map((s) => s.slot)).toEqual([...SLOT_NAMES]);
    expect(slots).toHaveLength(26);
    for (const s of slots) {
      expect(s.fileUri.startsWith('file://')).toBe(true);
      expect(s.fileUri.endsWith(s.fileName)).toBe(true);
    }
    expect(native.stage).toHaveBeenCalledTimes(1);
    expect(((native.stage.mock.calls[0] as unknown[])[0] as string).startsWith('shared-stage#')).toBe(true);
    expect(await getStageSlots(view)).toBe(slots);
    expect(native.stage).toHaveBeenCalledTimes(1);
    expect(stageCachedKittenId()).toBe(view.kitten.kittenId);
    expect(COMPOSE_LOG.filter((l) => l.purpose === 'stage')).toHaveLength(1);
    releaseComposeCaches();
    expect(stageCachedKittenId()).toBeNull();
    expect(COMPOSE_LOG).toHaveLength(0);
  });

  it('getStageSlots 被取消：Promise 以取消錯誤拒絕，快取清空可重試', async () => {
    const view = firstKitten();
    native.stage.mockRejectedValueOnce(nativeCancelled('g'));
    const err = await getStageSlots(view, 'g').catch((e: unknown) => e);
    expect(isComposeCancelled(err)).toBe(true);
    expect(stageCachedKittenId()).toBeNull();
    await expect(getStageSlots(view, 'g2')).resolves.toHaveLength(26);
  });

  it('舞台計時（D-263-80）：取消記 cancelled、真正失敗記 error', async () => {
    const view = firstKitten();
    const end = vi.spyOn(STAGE_TIMING, 'endStage');
    native.stage.mockRejectedValueOnce(nativeCancelled('g'));
    await expect(getStageSlots(view, 'g')).rejects.toThrow('ERR_COMPOSE_CANCELLED');
    expect(end.mock.calls).toEqual([['cancelled', view.kitten.kittenId]]);
    end.mockClear();
    native.stage.mockRejectedValueOnce(new Error('OutOfMemoryError'));
    await expect(getStageSlots(view, 'g')).rejects.toThrow('OutOfMemoryError');
    expect(end.mock.calls).toEqual([['error', view.kitten.kittenId]]);
    end.mockRestore();
  });

  it('舞台計時（D-263-80）：同一隻貓取消後立刻重新載入，舊任務遲到的拒絕不結束新一輪計時', async () => {
    const view = firstKitten();
    let rejectOld: (e: Error) => void = () => undefined;
    native.stage.mockImplementationOnce(() => new Promise((_res, rej) => { rejectOld = rej; }));
    const old = getStageSlots(view, 'g1').catch((e: unknown) => e);
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    cancelComposeGroup('g1');
    const next = getStageSlots(view, 'g2');
    rejectOld(nativeCancelled('g1'));
    expect(isComposeCancelled(await old)).toBe(true);
    await expect(next).resolves.toHaveLength(26);
    expect(STAGE_TIMING.isActive()).toBe(true);
    STAGE_TIMING.endStage('ready', view.kitten.kittenId);
  });
});

describe('cancelGroup', () => {
  it('cancelComposeGroup 轉呼叫原生 cancelGroup；原生拒絕只警告不拋出', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    cancelComposeGroup('abc');
    expect(native.cancel).toHaveBeenCalledWith('abc');
    native.cancel.mockRejectedValueOnce(new Error('x'));
    cancelComposeGroup('abc2');
    await Promise.resolve();
    await Promise.resolve();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
  });

  it('共享快取（R1 Blocking #1）：卡片多 group 同 cacheKey，一組取消不影響另一組；全部取消才取消原生任務並清快取', async () => {
    const app = firstKitten().kitten.genetics.appearance;
    let resolveCard: (v: unknown) => void = () => undefined;
    native.card.mockImplementationOnce(() => new Promise((res) => { resolveCard = res; }));
    const pA = getAppearanceCardUri('shared', app, 'gA');
    const pB = getAppearanceCardUri('shared', app, 'gB');
    expect(pB).toBe(pA);
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    const nativeGroup = (native.card.mock.calls[0] as unknown[])[0] as string;
    cancelComposeGroup('gA');
    expect(native.cancel).not.toHaveBeenCalledWith(nativeGroup); // 仍有 gB 等待
    resolveCard({ cacheKey: 'appearance:shared', uri: 'file:///cache/card-snapshots/s.png', warnings: [] });
    await expect(pB).resolves.toBe('file:///cache/card-snapshots/s.png');
    expect(native.card).toHaveBeenCalledTimes(1);

    // 全部取消：取消共享原生任務，快取立即清除（新呼叫會重新合成）
    native.cancel.mockClear();
    native.card.mockImplementationOnce(() => new Promise(() => undefined));
    const pC = getAppearanceCardUri('shared2', app, 'gC');
    pC.catch(() => undefined);
    const pD = getAppearanceCardUri('shared2', app, 'gD');
    pD.catch(() => undefined);
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    const ng2 = (native.card.mock.calls[1] as unknown[])[0] as string;
    cancelComposeGroup('gC');
    expect(native.cancel).not.toHaveBeenCalledWith(ng2);
    cancelComposeGroup('gD');
    expect(native.cancel).toHaveBeenCalledWith(ng2);
    await expect(getAppearanceCardUri('shared2', app, 'gE')).resolves.toMatch(/^file:\/\//);
    expect(native.card).toHaveBeenCalledTimes(3);
  });

  it('共享快取（R1 Blocking #1）：getCardImageUri／getStageSlots 後到者命中快取時納入訂閱，先到者取消不影響', async () => {
    const view = firstKitten();
    let resolveCard: (v: unknown) => void = () => undefined;
    native.card.mockImplementationOnce(() => new Promise((res) => { resolveCard = res; }));
    let resolveStage: (v: unknown) => void = () => undefined;
    native.stage.mockImplementationOnce(() => new Promise((res) => { resolveStage = res; }));
    const c1 = getCardImageUri(view, 'g1');
    const c2 = getCardImageUri(view, 'g2');
    const s1 = getStageSlots(view, 'g1');
    const s2 = getStageSlots(view, 'g2');
    expect(c2).toBe(c1);
    expect(s2).toBe(s1);
    for (let i = 0; i < 5; i += 1) await Promise.resolve();
    cancelComposeGroup('g1');
    expect(native.cancel.mock.calls.some((c) => String(c[0]).startsWith('shared-'))).toBe(false);
    resolveCard({ cacheKey: 'k', uri: 'file:///cache/card-snapshots/k.png', warnings: [] });
    resolveStage({ cacheKey: 'k', slotUris: SLOT_NAMES.map((s) => `file:///x/${s}.png`), warnings: [] });
    await expect(c2).resolves.toBe('file:///cache/card-snapshots/k.png');
    await expect(s2).resolves.toHaveLength(26);

    // 完成後的取消不再呼叫共享 group
    native.cancel.mockClear();
    cancelComposeGroup('g2');
    expect(native.cancel.mock.calls.every((c) => !String(c[0]).startsWith('shared-'))).toBe(true);
  });

  it('newComposeGroupId 每次唯一', () => {
    expect(newComposeGroupId('p')).not.toBe(newComposeGroupId('p'));
  });

  it('useCardUri：unmount（effect cleanup）於未完成時呼叫 cancelGroup；被取消的拒絕靜默、不產生錯誤狀態', async () => {
    const view = firstKitten();
    let rejectCard: (e: Error) => void = () => undefined;
    native.card.mockImplementationOnce(() => new Promise((_, rej) => { rejectCard = rej; }));
    useCardUri(view);
    const cleanup = effects[0]!();
    await Promise.resolve();
    await Promise.resolve();
    const nativeGroup = (native.card.mock.calls[0] as unknown[])[0] as string;
    expect(nativeGroup.startsWith('shared-card#')).toBe(true);
    cleanup!();
    expect(native.cancel).toHaveBeenCalledWith(nativeGroup); // 唯一訂閱者取消 → 取消原生共享任務
    expect(native.cancel.mock.calls.some((c) => String(c[0]).startsWith('card#'))).toBe(true);
    rejectCard(nativeCancelled('g'));
    await Promise.resolve();
    await Promise.resolve();
  });

  it('useStageSlots：unmount 於未完成時呼叫 cancelGroup；完成後 unmount 不再取消', async () => {
    const view = firstKitten();
    let resolveStage: (v: unknown) => void = () => undefined;
    native.stage.mockImplementationOnce(() => new Promise((res) => { resolveStage = res; }));
    useStageSlots(view);
    const cleanup = effects[0]!();
    await Promise.resolve();
    await Promise.resolve();
    cleanup!();
    expect(native.cancel).toHaveBeenCalledTimes(2); // 共享 group ＋ 呼叫端 group
    resolveStage({ cacheKey: 'k', slotUris: SLOT_NAMES.map((s) => `file:///x/${s}.png`), warnings: [] });

    // 完成後 unmount：不再呼叫
    releaseComposeCaches();
    native.cancel.mockClear();
    useStageSlots(view);
    const cleanup2 = effects[1]!();
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
    cleanup2!();
    expect(native.cancel).not.toHaveBeenCalled();
  });
});
