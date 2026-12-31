import { deriveExpressionIndices } from '@shinuan/cat-rive-bridge';
import { createHomeController } from '@shinuan/pet-session';
import { beforeEach, describe, expect, it } from 'vitest';
import { FACE_LINE_SLOT_NAMES, sha256Hex } from '@shinuan/cat-compositor';
import {
  STAGE_STATS,
  StageError,
  liveStageCount,
  mountStage,
  resetStageStateForTest,
  verifyRivBytes,
  type StageFactory,
  type StageInstance,
} from '../src/rive-stage/stage-controller';
import { BASE_SLOT_NAMES, VM_PROPERTIES, hostNormalize, slotUniqueName } from '../src/rive-stage/contract';
import type { EncodedSlot } from '../src/compose/kitten-compositor';
import { SlotFileSet } from '../src/native/slot-file-set';

/** 最小合法組合：基本 17 槽＋9 張嘴線、閉眼線。 */
const SLOT_NAMES = [...BASE_SLOT_NAMES, ...FACE_LINE_SLOT_NAMES];

interface FakeImg {
  id: number;
  disposed: boolean;
  dispose(): void;
}

function makeSlots(): EncodedSlot[] {
  const fileSet = new SlotFileSet(SLOT_NAMES.map((s) => `s1-${s}.png`), async () => undefined);
  return SLOT_NAMES.map((slot) => ({ slot, fileUri: `file:///cache/rive-slots/s1-${slot}.png`, fileName: `s1-${slot}.png`, origin: 'test', fileSet }));
}

const RIV = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8]);

interface Rig {
  factory: StageFactory<FakeImg, any, StageInstance>;
  images: FakeImg[];
  files: { disposed: boolean }[];
  /** 依序記錄 vm／instance／file 的 dispose 呼叫（#340）。 */
  released: string[];
  blinks: number;
  /** 各次掛載寫入 `bodyShapeIndex` 的值（SHINUAN-FIX-349）。 */
  bodyShapeWrites: number[];
  /** 動作與側走屬性的寫入順序（#292）。 */
  writes: [string, number][];
  liveAtFromBytes: number[];
  receivedKeys: string[][];
  receivedUris: string[];
  loadKeys: string[];
  receivedAssets: Record<string, FakeImg>[];
  /** 預檢、載圖、正式解析、預檢釋放的呼叫順序（M-395-7）。 */
  calls: string[];
  preflightBytes: ArrayBuffer[];
  opts: {
    failPreflight?: boolean;
    preflightDisposeThrows?: boolean;
    failImageAt: number | null;
    failFromBytes: boolean;
    props: { name: string; type: string }[];
    noVm: boolean;
    noTrigger?: boolean;
    vmFailure?: 'properties' | 'create' | 'no-instance';
    instanceDisposeThrows?: boolean;
    noCritical?: boolean;
    failCriticalSet?: boolean;
  };
}

function makeRig(): Rig {
  const rig: Rig = {
    images: [],
    files: [],
    released: [],
    blinks: 0,
    bodyShapeWrites: [],
    writes: [],
    liveAtFromBytes: [],
    receivedKeys: [],
    receivedUris: [],
    loadKeys: [],
    receivedAssets: [],
    calls: [],
    preflightBytes: [],
    opts: {
      failImageAt: null,
      failFromBytes: false,
      props: VM_PROPERTIES.map((p) => ({ name: p.name, type: p.type.toLowerCase() })),
      noVm: false,
    },
    factory: undefined as never,
  };
  rig.factory = {
    async loadImage(slot, uniqueName) {
      rig.calls.push('image');
      rig.loadKeys.push(uniqueName);
      if (rig.opts.failImageAt === rig.images.length) throw new Error('decode boom');
      rig.receivedUris.push(slot.fileUri);
      const img: FakeImg = { id: rig.images.length, disposed: false, dispose() { this.disposed = true; } };
      rig.images.push(img);
      return img;
    },
    async preflight(bytes) {
      rig.calls.push('preflight');
      rig.preflightBytes.push(bytes);
      if (rig.opts.failPreflight) throw new Error('preflight boom');
      return {
        dispose: () => {
          rig.calls.push('preflight-dispose');
          if (rig.opts.preflightDisposeThrows) throw new Error('dispose boom');
        },
      };
    },
    async fromBytes(_bytes, assets) {
      rig.calls.push('load');
      rig.liveAtFromBytes.push(liveStageCount());
      rig.receivedKeys.push(Object.keys(assets));
      rig.receivedAssets.push(assets);
      if (rig.opts.failFromBytes) throw new Error('riv boom');
      const store: { core: number; sleep: boolean; eyelid: number; mouth: number; critical: boolean } = { core: 0, sleep: false, eyelid: -1, mouth: -1, critical: false };
      const state = { disposed: false };
      rig.files.push(state);
      const local = new Map<string, number>();
      const instance: StageInstance = {
        dispose: () => {
          rig.released.push('instance');
          if (rig.opts.instanceDisposeThrows) throw new Error('dispose boom');
        },
        triggerProperty: n => !rig.opts.noTrigger && n === 'blinkTrigger' ? { trigger: () => { rig.blinks++; } } : undefined,
        numberProperty: (n) => {
          if (['lookX', 'lookY', 'turnDir', 'petTilt', 'tailStateIndex', 'localMotionIndex', 'sideWalkSpeed'].includes(n)) {
            return { getValueAsync: async () => local.get(n) ?? 0, set: v => { rig.writes.push([n, v]); local.set(n, v); } };
          }
          if (n === 'bodyShapeIndex') return { getValueAsync: async () => rig.bodyShapeWrites.at(-1) ?? 0, set: (v: number) => { rig.bodyShapeWrites.push(v); } };
          if (n === 'coreAnimIndex') return { getValueAsync: async () => store.core, set: (v: number) => { rig.writes.push([n, v]); store.core = v; } };
          if (n === 'eyelidExprIndex') return { getValueAsync: async () => store.eyelid, set: (v: number) => { store.eyelid = v; } };
          if (n === 'mouthExprIndex') return { getValueAsync: async () => store.mouth, set: (v: number) => { store.mouth = v; } };
          return undefined;
        },
        booleanProperty: (n) => {
          if (n === 'isSleeping') return { getValueAsync: async () => store.sleep, set: (v: boolean) => { store.sleep = v; } };
          if (n === 'isHealthCritical' && rig.opts.noCritical) return undefined;
          if (n === 'isHealthCritical') {
            return {
              getValueAsync: async () => store.critical,
              set: (v: boolean) => {
                if (rig.opts.failCriticalSet) throw new Error('critical boom');
                store.critical = v;
              },
            };
          }
          return undefined;
        },
      };
      return {
        defaultArtboardViewModelAsync: async () =>
          rig.opts.noVm ? undefined : {
            getPropertiesAsync: async () => {
              if (rig.opts.vmFailure === 'properties') throw new Error('props boom');
              return rig.opts.props;
            },
            createDefaultInstanceAsync: async () => {
              if (rig.opts.vmFailure === 'create') throw new Error('create boom');
              return rig.opts.vmFailure === 'no-instance' ? undefined : instance;
            },
            dispose: () => { rig.released.push('vm'); },
          },
        dispose: () => {
          state.disposed = true;
          rig.released.push('file');
        },
      };
    },
  };
  return rig;
}

async function phaseOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    if (e instanceof StageError) return e.phase;
    throw e;
  }
  return 'none';
}

beforeEach(() => resetStageStateForTest());

describe('verifyRivBytes（riv-sha fail-closed）', () => {
  it('SHA 與大小相符則通過', () => {
    expect(() => verifyRivBytes(RIV, { sha256: sha256Hex(RIV), size: RIV.byteLength })).not.toThrow();
  });
  it('SHA 不符即拒絕，phase=riv-sha', () => {
    try {
      verifyRivBytes(RIV, { sha256: '0'.repeat(64), size: RIV.byteLength });
      throw new Error('should throw');
    } catch (e) {
      expect(e).toBeInstanceOf(StageError);
      expect((e as StageError).phase).toBe('riv-sha');
    }
  });
  it('大小不符即拒絕', () => {
    expect(() => verifyRivBytes(RIV, { sha256: sha256Hex(RIV), size: 1 })).toThrow(/大小不符/);
  });
  it('預設以 manifest 常數核對，隨意位元組必不符', () => {
    expect(() => verifyRivBytes(RIV)).toThrow(StageError);
  });
});

describe('mountStage', () => {
  it('載入成功：26 槽以 uniqueName 注入、回傳 handle、統計正確', async () => {
    const rig = makeRig();
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    expect(rig.images).toHaveLength(26);
    expect(rig.receivedKeys[0]).toEqual(SLOT_NAMES.map((s) => slotUniqueName(s)));
    expect(rig.receivedUris).toEqual(SLOT_NAMES.map((s) => `file:///cache/rive-slots/s1-${s}.png`));
    // R7：loadImage 收到該槽 uniqueName，fromBytes 收到工廠回傳的資產物件本身（不再包成 { image }）
    expect(rig.loadKeys).toEqual(SLOT_NAMES.map((s) => slotUniqueName(s)));
    expect(SLOT_NAMES.map((s) => rig.receivedAssets[0]?.[slotUniqueName(s)])).toEqual(rig.images);
    expect(STAGE_STATS).toEqual({ created: 1, disposed: 0, failed: 0 });
    expect(liveStageCount()).toBe(1);
    expect(await h.readState()).toEqual({ coreAnimIndex: 0, isSleeping: false });
    await h.dispose();
    expect(liveStageCount()).toBe(0);
    expect(rig.files[0]?.disposed).toBe(true);
    expect(rig.images.every((i) => i.disposed)).toBe(true);
  });

  it('SHINUAN-FIX-349：掛載完成前寫入體型；換貓、重新載入皆重新寫入，未提供時明確寫 0', async () => {
    const rig = makeRig();
    const mount = async (bodyShapeIndex?: number): Promise<void> => {
      const h = await mountStage({ rivBytes: RIV, slots: makeSlots(), ...(bodyShapeIndex === undefined ? {} : { bodyShapeIndex }) }, rig.factory);
      await h.dispose();
    };
    await mount(1);
    expect(rig.bodyShapeWrites).toEqual([1]);
    await mount(0);
    await mount(1);
    await mount();
    expect(rig.bodyShapeWrites).toEqual([1, 0, 1, 0]);
  });

  it('#340：vm 於建立 instance 後即釋放；dispose 時 instance 先於 file 釋放，且各只釋放一次', async () => {
    const rig = makeRig();
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    expect(rig.released).toEqual(['vm']);
    await h.dispose();
    await h.dispose();
    expect(rig.released).toEqual(['vm', 'instance', 'file']);
  });

  it('#340：契約核對失敗仍釋放 vm 與 file；instance 建立後才失敗則一併釋放 instance', async () => {
    const rig = makeRig();
    rig.opts.props = [];
    expect(await phaseOf(mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory))).toBe('contract');
    expect(rig.released).toEqual(['vm', 'file']);

    const rig2 = makeRig();
    rig2.opts.noTrigger = true;
    expect(await phaseOf(mountStage({ rivBytes: RIV, slots: makeSlots() }, rig2.factory))).toBe('contract');
    expect(rig2.released).toEqual(['vm', 'instance', 'file']);
  });

  it.each(['properties', 'create', 'no-instance'] as const)('#340：ViewModel 階段失敗（%s）仍釋放 vm、file 與 image', async (vmFailure) => {
    const rig = makeRig();
    rig.opts.vmFailure = vmFailure;
    expect(await phaseOf(mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory))).toBe('rive-load');
    expect(rig.released).toEqual(['vm', 'file']);
    expect(rig.images.every((i) => i.disposed)).toBe(true);
    expect(liveStageCount()).toBe(0);
  });

  it('#340：instance.dispose 拋例外時，file 與 image 仍須釋放', async () => {
    const rig = makeRig();
    rig.opts.instanceDisposeThrows = true;
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    await h.dispose();
    expect(rig.released).toEqual(['vm', 'instance', 'file']);
    expect(rig.images.every((i) => i.disposed)).toBe(true);
    expect(liveStageCount()).toBe(0);
  });

  it('缺槽位：slot-injection，並釋放已建立資源', async () => {
    const rig = makeRig();
    const slots = makeSlots().slice(0, 10);
    expect(await phaseOf(mountStage({ rivBytes: RIV, slots }, rig.factory))).toBe('slot-injection');
    expect(STAGE_STATS.failed).toBe(1);
    expect(liveStageCount()).toBe(0);
    expect(rig.images.every((i) => i.disposed)).toBe(true);
  });

  it.each([...FACE_LINE_SLOT_NAMES])('#391：缺 %s 即拒絕，不建立任何圖片', async (name) => {
    const rig = makeRig();
    const slots = makeSlots().filter((s) => s.slot !== name);
    expect(slots).toHaveLength(25);
    await expect(mountStage({ rivBytes: RIV, slots }, rig.factory)).rejects.toThrow(name);
    expect(rig.images).toHaveLength(0);
    expect(rig.files).toHaveLength(0);
    expect(liveStageCount()).toBe(0);
  });

  it('#391：第 1 張嘴線載入失敗：slot-injection，先前 17 張全部釋放', async () => {
    const rig = makeRig();
    rig.opts.failImageAt = 17;
    expect(await phaseOf(mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory))).toBe('slot-injection');
    expect(rig.images).toHaveLength(17);
    expect(rig.images.every((i) => i.disposed)).toBe(true);
    expect(rig.files).toHaveLength(0);
  });

  it('第 5 槽載入失敗：slot-injection，已建立的 4 個 image 被釋放', async () => {
    const rig = makeRig();
    rig.opts.failImageAt = 4;
    expect(await phaseOf(mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory))).toBe('slot-injection');
    expect(rig.images).toHaveLength(4);
    expect(rig.images.every((i) => i.disposed)).toBe(true);
    expect(rig.files).toHaveLength(0);
    expect(STAGE_STATS).toEqual({ created: 0, disposed: 0, failed: 1 });
  });

  it('M-395-7：先預檢並釋放，才載入圖片與正式解析；預檢用獨立的完整位元組', async () => {
    const rig = makeRig();
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    expect(rig.calls).toEqual(['preflight', 'preflight-dispose', ...SLOT_NAMES.map(() => 'image'), 'load']);
    expect(new Uint8Array(rig.preflightBytes[0] as ArrayBuffer)).toEqual(RIV);
    expect(rig.preflightBytes[0]).not.toBe(RIV.buffer);
    await h.dispose();
    expect(rig.calls.filter((c) => c === 'preflight-dispose')).toHaveLength(1);
  });

  it('M-395-7：預檢失敗即 rive-load，不載入圖片、不正式解析；之後可重新掛載', async () => {
    const rig = makeRig();
    rig.opts.failPreflight = true;
    const failed = mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    await expect(failed).rejects.toThrow('預檢失敗：preflight boom');
    expect(await phaseOf(failed)).toBe('rive-load');
    expect(rig.calls).toEqual(['preflight']);
    expect(rig.images).toHaveLength(0);
    expect(rig.files).toHaveLength(0);
    expect(STAGE_STATS).toEqual({ created: 0, disposed: 0, failed: 1 });

    rig.opts.failPreflight = false;
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    expect(liveStageCount()).toBe(1);
    await h.dispose();
  });

  it('M-395-7：預檢檔案釋放時拋例外，不影響正式載入', async () => {
    const rig = makeRig();
    rig.opts.preflightDisposeThrows = true;
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    expect(liveStageCount()).toBe(1);
    await h.dispose();
  });

  it('M-395-7：槽位不齊全時不做預檢', async () => {
    const rig = makeRig();
    expect(await phaseOf(mountStage({ rivBytes: RIV, slots: makeSlots().slice(0, 10) }, rig.factory))).toBe('slot-injection');
    expect(rig.calls).toEqual([]);
  });

  it('fromBytes 失敗：rive-load，image 全數釋放', async () => {
    const rig = makeRig();
    rig.opts.failFromBytes = true;
    expect(await phaseOf(mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory))).toBe('rive-load');
    expect(rig.images.every((i) => i.disposed)).toBe(true);
    expect(liveStageCount()).toBe(0);
  });

  it('ViewModel 屬性缺少或型別不符：contract，file 與 image 皆釋放', async () => {
    const rig = makeRig();
    rig.opts.props = rig.opts.props.filter((p) => p.name !== 'lookX');
    expect(await phaseOf(mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory))).toBe('contract');
    expect(rig.files[0]?.disposed).toBe(true);
    expect(rig.images.every((i) => i.disposed)).toBe(true);

    const rig2 = makeRig();
    rig2.opts.props = rig2.opts.props.map((p) => (p.name === 'isSleeping' ? { ...p, type: 'number' } : p));
    expect(await phaseOf(mountStage({ rivBytes: RIV, slots: makeSlots() }, rig2.factory))).toBe('contract');
  });

  it('額外屬性（數量不符）亦判契約不符', async () => {
    const rig = makeRig();
    rig.opts.props = [...rig.opts.props, { name: 'extra', type: 'number' }];
    expect(await phaseOf(mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory))).toBe('contract');
  });

  it('Artboard 未綁定 ViewModel：rive-load 並釋放', async () => {
    const rig = makeRig();
    rig.opts.noVm = true;
    expect(await phaseOf(mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory))).toBe('rive-load');
    expect(rig.files[0]?.disposed).toBe(true);
  });

  it('換貓：mount 新的之前先 dispose 舊的，liveStageCount 始終 ≤ 1', async () => {
    const rig = makeRig();
    const a = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    const b = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    expect(rig.liveAtFromBytes).toEqual([0, 0]); // 第二次 fromBytes 呼叫時舊實例已 dispose
    expect(rig.files[0]?.disposed).toBe(true);
    expect(rig.files[1]?.disposed).toBe(false);
    expect(liveStageCount()).toBe(1);
    expect(STAGE_STATS).toEqual({ created: 2, disposed: 1, failed: 0 });
    await a.dispose(); // 重複／過期 dispose 為冪等
    expect(STAGE_STATS.disposed).toBe(1);
    expect(await a.readState()).toEqual({ coreAnimIndex: null, isSleeping: null });
    await b.dispose();
    expect(liveStageCount()).toBe(0);
  });

  it('併發 mount 以佇列序列化，任何時刻存活實例 ≤ 1', async () => {
    const rig = makeRig();
    const ps = [1, 2, 3].map(() => mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory));
    const hs = await Promise.all(ps);
    expect(rig.liveAtFromBytes).toEqual([0, 0, 0]);
    expect(liveStageCount()).toBe(1);
    expect(hs).toHaveLength(3);
  });

  it('失敗的 mount 之前會先處置舊實例（舊的不殘留）', async () => {
    const rig = makeRig();
    await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    rig.opts.failFromBytes = true;
    expect(await phaseOf(mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory))).toBe('rive-load');
    expect(liveStageCount()).toBe(0);
    expect(rig.files[0]?.disposed).toBe(true);
  });
});

describe('handle 寫入與 hostNormalize', () => {
  it('clears region-specific gaze and tail values on idle', async () => {
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, makeRig().factory);
    const value = (name: string) => h.instance.numberProperty(name)!.getValueAsync();
    await h.setCoreAnim(5, 'back');
    expect(await value('lookX')).toBeLessThan(0);
    expect(await value('tailStateIndex')).toBe(3);
    await h.setCoreAnim(5, 'tail');
    expect(await value('lookX')).toBeGreaterThan(0);
    expect(await value('tailStateIndex')).toBe(2);
    expect(await value('eyelidExprIndex')).toBe(0);
    await h.setCoreAnim(0);
    for (const name of ['lookX', 'lookY', 'turnDir', 'petTilt', 'tailStateIndex']) expect(await value(name)).toBe(0);
  });

  it('setCoreAnim：合法值直接寫入並讀回', async () => {
    const rig = makeRig();
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    expect(await h.setCoreAnim(3)).toEqual({ requested: 3, applied: 3, readBack: 3, rule: null });
    expect((await h.readState()).coreAnimIndex).toBe(3);
  });
  it('setCoreAnim：非 0..5／6／7／14 整數回退 0（idle）', async () => {
    const rig = makeRig();
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    await h.setCoreAnim(4);
    for (const bad of [8, 13, 15, -1, 2.5, Number.NaN]) {
      const r = await h.setCoreAnim(bad);
      expect(r.applied).toBe(0);
      expect(r.readBack).toBe(0);
      expect(r.rule).toBe('fallback-idle(0)');
    }
  });
  it('setCoreAnim：PR-B 放行 6／7／14 直接寫入', async () => {
    const rig = makeRig();
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    for (const v of [6, 7, 14]) expect(await h.setCoreAnim(v)).toEqual({ requested: v, applied: v, readBack: v, rule: null });
  });
  it('setSleeping 寫入並讀回', async () => {
    const rig = makeRig();
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    expect(await h.setSleeping(true)).toBe(true);
    expect((await h.readState()).isSleeping).toBe(true);
  });
  it('Track 3（#183）：mount 初始寫入 eyelid=0／mouth=0', async () => {
    const rig = makeRig();
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    expect(await h.readExpression()).toEqual({ eyelidExprIndex: 0, mouthExprIndex: 0 });
  });
  it('Track 3（#183）：睡眠 → eyelid=2（sleep_closed）、mouth=0；醒來 → 回 0／0', async () => {
    const rig = makeRig();
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    await h.setCoreAnim(3);
    await h.setSleeping(true);
    expect(await h.readExpression()).toEqual({ eyelidExprIndex: 2, mouthExprIndex: 0 });
    await h.setCoreAnim(0);
    expect(await h.readExpression()).toEqual({ eyelidExprIndex: 2, mouthExprIndex: 0 }); // isSleeping 仍 true，優先序第 1
    await h.setSleeping(false);
    expect(await h.readExpression()).toEqual({ eyelidExprIndex: 0, mouthExprIndex: 0 });
  });
  it('Track 3（#183）：coreAnimIndex=3 即使 isSleeping=false 亦 eyelid=2', async () => {
    const rig = makeRig();
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    await h.setCoreAnim(3);
    expect((await h.readExpression()).eyelidExprIndex).toBe(2);
  });
  it('Track 3（#183）：pet → eyelid=1；eat → mouth=2、eyelid=0；結束回 idle 皆 0', async () => {
    const rig = makeRig();
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    await h.setCoreAnim(5);
    expect(await h.readExpression()).toEqual({ eyelidExprIndex: 1, mouthExprIndex: 0 });
    await h.setCoreAnim(4);
    expect(await h.readExpression()).toEqual({ eyelidExprIndex: 0, mouthExprIndex: 2 });
    await h.setCoreAnim(0);
    expect(await h.readExpression()).toEqual({ eyelidExprIndex: 0, mouthExprIndex: 0 });
  });
  it('Track 3（#183）：非法 coreAnimIndex 回退 idle 後表情為 0／0', async () => {
    const rig = makeRig();
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    await h.setCoreAnim(5);
    await h.setCoreAnim(99);
    expect(await h.readExpression()).toEqual({ eyelidExprIndex: 0, mouthExprIndex: 0 });
  });
  it('#188：mount 初始 isHealthCritical=false；進入危急即寫入屬性並重推表情（不等動作切換），恢復後回 0／0', async () => {
    const rig = makeRig();
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    expect(await h.readHealthCritical()).toBe(false);
    await h.setHealthCritical(true);
    const e = deriveExpressionIndices(0, false, true);
    expect(await h.readHealthCritical()).toBe(true);
    expect(await h.readExpression()).toEqual(e);
    await h.setHealthCritical(false);
    expect(await h.readHealthCritical()).toBe(false);
    expect(await h.readExpression()).toEqual({ eyelidExprIndex: 0, mouthExprIndex: 0 });
  });
  it('#188：危急時睡覺／摸摸／吃飯／哈氣，表情依 deriveExpressionIndices，isHealthCritical 維持 true', async () => {
    const rig = makeRig();
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    await h.setHealthCritical(true);
    await h.setCoreAnim(3);
    await h.setSleeping(true);
    expect(await h.readExpression()).toEqual(deriveExpressionIndices(3, true, true));
    await h.setSleeping(false);
    await h.setCoreAnim(5);
    expect(await h.readExpression()).toEqual(deriveExpressionIndices(5, false, true));
    await h.setCoreAnim(4);
    expect(await h.readExpression()).toEqual(deriveExpressionIndices(4, false, true));
    await h.setCoreAnim(0);
    await h.setHissing(true);
    expect(await h.readExpression()).toEqual(deriveExpressionIndices(0, false, true, { hissing: true }));
    await h.setHissing(false);
    expect(await h.readExpression()).toEqual(deriveExpressionIndices(0, false, true));
    expect(await h.readHealthCritical()).toBe(true);
  });
  it('N2：屬性缺失時 setHealthCritical 回 null、不更新本地旗標；寫入拋例外不更新旗標（之後同值仍會重試）', async () => {
    const rig = makeRig();
    rig.opts.noCritical = true;
    const h0 = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    expect(await h0.setHealthCritical(true)).toBeNull();
    await h0.dispose();
    const rig2 = makeRig();
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig2.factory);
    rig2.opts.failCriticalSet = true;
    await expect(h.setHealthCritical(true)).rejects.toThrow('critical boom');
    expect(await h.readHealthCritical()).toBe(false);
    expect(await h.readExpression()).toEqual({ eyelidExprIndex: 0, mouthExprIndex: 0 });
    rig2.opts.failCriticalSet = false;
    expect(await h.setHealthCritical(true)).toBe(true);
    expect(await h.readHealthCritical()).toBe(true);
    expect(await h.readExpression()).toEqual(deriveExpressionIndices(0, false, true));
  });
  it('hostNormalize 夾限 [-1,1]、NaN→0，未定義屬性不改值', () => {
    expect(hostNormalize('lookX', 5)).toEqual({ value: 1, adjusted: true, rule: 'clamp[-1,1]' });
    expect(hostNormalize('petTilt', -9)).toEqual({ value: -1, adjusted: true, rule: 'clamp[-1,1]' });
    expect(hostNormalize('turnDir', Number.NaN).value).toBe(0);
    expect(hostNormalize('lookY', 0.25)).toEqual({ value: 0.25, adjusted: false, rule: null });
    expect(hostNormalize('tailStateIndex', 99)).toEqual({ value: 99, adjusted: false, rule: null });
    expect(hostNormalize('coreAnimIndex', 5).value).toBe(5);
    expect(hostNormalize('coreAnimIndex', 6).value).toBe(6); // #262 PR-B 放行 cat_loaf
    expect(hostNormalize('coreAnimIndex', 8).value).toBe(0);
    for (const i of [21, 22, 23, 24, 25]) expect(hostNormalize('coreAnimIndex', i).value).toBe(i);
    expect(hostNormalize('coreAnimIndex', 26).value).toBe(0);
  });
});

describe('ART-05 Android 動畫分層', () => {
  it('尾巴互動即使顯示 idle 仍獨占，睡眠與背景暫停，回前景不補發，卸載後停止', async () => {
    const rig = makeRig();
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    const read = (key: string) => h.instance.numberProperty(key)!.getValueAsync();
    const advance = (ms: number) => {
      for (let t = 0; t < ms; t += 50) h.tickMotion(50);
    };
    h.setMotionMode(true, false);
    advance(3800);
    expect(await read('tailStateIndex')).toBe(3);
    expect(Math.abs(await read('turnDir'))).toBeGreaterThan(0);
    const before = rig.blinks;
    await h.setCoreAnim(5, 'tail');
    advance(12000);
    expect(rig.blinks).toBe(before);
    expect(await read('coreAnimIndex')).toBe(0);
    expect(await read('lookX')).toBe(0.9);
    expect(await read('tailStateIndex')).toBe(2);
    await h.setCoreAnim(0);
    advance(3800);
    expect(await read('tailStateIndex')).toBe(3);
    advance(2300);
    expect(rig.blinks).toBeGreaterThan(before);
    await h.setSleeping(true);
    advance(3800);
    expect(await read('lookX')).toBe(0);
    expect(await read('tailStateIndex')).toBe(6);
    await h.setSleeping(false);
    h.setMotionMode(false, false);
    advance(3800);
    expect(await read('tailStateIndex')).toBe(0);
    h.setMotionMode(true, false);
    h.tickMotion(3600000);
    expect(await read('tailStateIndex')).toBe(0);
    await h.setCoreAnim(2);
    advance(3500); // 上面的長時間 tick 已計入 250 ms，合計仍為 3750 ms；轉頭最早 1500 ms 開始、持續 2500 ms
    expect(await read('tailStateIndex')).toBe(3);
    await h.dispose();
    advance(4000);
    expect(await read('tailStateIndex')).toBe(3);
  });
});

it('哈氣：mouth 4、tail 4、look／turn 0，生命動畫暫停，結束恢復', async () => {
  const rig = makeRig();
  const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
  const read = (key: string) => h.instance.numberProperty(key)!.getValueAsync();
  const advance = (ms: number) => {
    for (let t = 0; t < ms; t += 50) h.tickMotion(50);
  };
  h.setMotionMode(true, false);
  advance(3800);
  expect(await read('tailStateIndex')).toBe(3);
  expect(await h.setHissing(true)).toBe(true);
  expect(await h.readExpression()).toEqual({ eyelidExprIndex: 0, mouthExprIndex: 4 });
  expect(await read('tailStateIndex')).toBe(4);
  expect(await read('lookX')).toBe(0);
  expect(await read('lookY')).toBe(0);
  expect(await read('turnDir')).toBe(0);
  const before = rig.blinks;
  advance(12000);
  expect(rig.blinks).toBe(before);
  expect(await read('tailStateIndex')).toBe(4);
  expect(await h.setHissing(false)).toBe(false);
  expect(await h.readExpression()).toEqual({ eyelidExprIndex: 0, mouthExprIndex: 0 });
  advance(3800);
  expect(await read('tailStateIndex')).toBe(3);
});

it('rejects an unbound blinkTrigger even if the VM declaration matches', async () => {
  const rig = makeRig();
  rig.opts.noTrigger = true;
  await expect(mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory))
    .rejects.toMatchObject({ phase: 'contract', message: expect.stringContaining('blinkTrigger') });
  expect(rig.files[0]?.disposed).toBe(true);
});

it('duplicate mode and pose writes preserve cooldown and stall fallback', async () => {
  const rig = makeRig();
  const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
  const tail = () => h.instance.numberProperty('tailStateIndex')!.getValueAsync();
  h.setMotionMode(true, false);
  for (let i = 0; i < 3; i++) h.tickMotion(160);
  for (let i = 0; i < 120; i++) {
    h.setMotionMode(true, false);
    await h.setSleeping(false);
    await h.setCoreAnim(0);
    h.tickMotion(50);
    expect(await tail()).toBe(0);
  }
  expect(rig.blinks).toBeGreaterThan(0);
  h.setMotionMode(false, false);
  h.setMotionMode(true, false);
  for (let i = 0; i < 76; i++) h.tickMotion(50);
  expect(await tail()).toBe(3);
  await h.dispose();
});

function deferred(): { promise: Promise<void>; resolve: () => void; reject: (e?: unknown) => void } {
  let resolve!: () => void;
  let reject!: (e?: unknown) => void;
  const promise = new Promise<void>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

it('serializes slow VM writes across sleep/wake/pet, expiry, replacement and disposal', async () => {
  const rig = makeRig();
  const mount = () => mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
  let h = await mount();
  let expire!: () => void;
  const older = deferred();
  const newer = deferred();
  const delayedWake = deferred();
  const delayedIdle = deferred();
  const writes: (number | boolean)[] = [];
  let holdIdle = false;
  const c = createHomeController({
    async apply(index, region) {
      const target = h;
      writes.push(index);
      if (index === 3) await older.promise;
      if (index === 5) await newer.promise;
      if (index === 0 && holdIdle) await delayedIdle.promise;
      return target.setCoreAnim(index, region);
    },
    async setSleeping(value) {
      const target = h;
      writes.push(value);
      if (!value && writes.length > 3) await delayedWake.promise;
      return target.setSleeping(value);
    },
    setTimer(fn) { expire = fn; return fn; },
    clearTimer() {}, onChange() {},
  });
  const check = async (coreAnimIndex: number, isSleeping: boolean, eyelidExprIndex: number) => {
    expect(await h.readState()).toEqual({ coreAnimIndex, isSleeping });
    expect(await h.readExpression()).toEqual({ eyelidExprIndex, mouthExprIndex: 0 });
  };
  const first = [c.sleep(), c.wake(), c.pet()];
  newer.resolve();
  await newer.promise;
  expect(writes).toEqual([3]);
  older.resolve();
  await Promise.all(first);
  await check(5, false, 1);
  await c.sleep();
  expire(); // cancelled pet callback already posted by the host
  await check(3, true, 2);
  const second = [c.wake(), c.sleep()];
  expect(writes.at(-1)).toBe(false);
  delayedWake.resolve();
  await Promise.all(second);
  await check(3, true, 2);
  h = await mount();
  await c.syncStage();
  await check(3, true, 2);
  await c.wake();
  await c.pet();
  holdIdle = true;
  expire();
  const sleeping = c.sleep();
  expect(writes.at(-1)).toBe(0);
  delayedIdle.resolve();
  await sleeping;
  await check(3, true, 2);
  const final = [c.wake(), c.pet()];
  c.dispose();
  h = await mount();
  await Promise.all(final);
  await check(0, false, 0);
  await h.dispose();
});

it('#338 applyPose：姿勢數值照寫；生命動畫不蓋掉指定尾巴；null 回站立、互動動作會離開姿勢', async () => {
  const rig = makeRig();
  const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
  const num = (n: string) => h.instance.numberProperty(n)!.getValueAsync();
  h.setMotionMode(true, false);
  const pose = { coreAnimIndex: 2, localMotionIndex: 5, isSleeping: false, tailStateIndex: 3, eyelidExprIndex: 1, mouthExprIndex: 2 };
  expect(await h.applyPose(pose)).toBe(true);
  expect([await num('coreAnimIndex'), await num('localMotionIndex'), await num('tailStateIndex')]).toEqual([2, 5, 3]);
  expect(await h.readExpression()).toEqual({ eyelidExprIndex: 1, mouthExprIndex: 2 });
  for (let i = 0; i < 40; i++) h.tickMotion(50);
  expect(await num('tailStateIndex')).toBe(3);
  await h.applyPose(null);
  expect([await num('coreAnimIndex'), await num('localMotionIndex')]).toEqual([0, 0]);
  expect(await h.readExpression()).toEqual({ eyelidExprIndex: 0, mouthExprIndex: 0 });
  await h.applyPose(pose);
  await h.setCoreAnim(5);
  expect([await num('coreAnimIndex'), await num('localMotionIndex')]).toEqual([5, 0]);
  await h.dispose();
});

it('#291：走路轉身與歪頭平滑，停下後平滑回正；跳躍直接翻面；減少動態立即到位', async () => {
  const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, makeRig().factory);
  const num = (n: string) => h.instance.numberProperty(n)!.getValueAsync();
  const pose = (coreAnimIndex: number, localMotionIndex = 0) => ({
    coreAnimIndex, localMotionIndex, isSleeping: false, tailStateIndex: 0, eyelidExprIndex: 0, mouthExprIndex: 0,
  });
  const ticks = (n: number): void => {
    for (let i = 0; i < n; i++) h.tickMotion(50);
  };
  h.setMotionMode(true, false);
  await h.applyPose(pose(1));
  await h.setTurn(-0.8);
  ticks(1);
  expect(await num('turnDir')).toBeLessThan(0);
  expect(await num('turnDir')).toBeGreaterThan(-0.2);
  ticks(40);
  expect(await num('turnDir')).toBe(-0.8);
  await h.applyPose(pose(0));
  expect(await num('turnDir')).toBe(-0.8);
  ticks(1);
  expect(await num('turnDir')).toBeGreaterThan(-0.8);
  ticks(25);
  expect(await num('turnDir')).toBeCloseTo(0, 1);
  for (const [local, turn] of [[2, 0.8], [3, 1], [4, 0.8]] as const) {
    await h.applyPose(pose(0, local));
    await h.setTurn(turn);
    expect(await num('turnDir')).toBe(turn);
  }
  await h.applyPose(null);
  expect(await num('turnDir')).toBe(0);
  await h.setCoreAnim(5, 'head');
  expect(await num('petTilt')).toBe(0);
  ticks(60);
  expect(await num('petTilt')).toBe(0.5);
  h.setMotionMode(true, true);
  await h.setCoreAnim(0);
  expect(await num('petTilt')).toBe(0);
  await h.dispose();
});

describe('#292 側走寫入', () => {
  const pose = (coreAnimIndex: number, localMotionIndex = 0, tailStateIndex = 0) => ({
    coreAnimIndex, localMotionIndex, isSleeping: false, tailStateIndex, eyelidExprIndex: 0, mouthExprIndex: 0,
  });
  const view = (localMotionIndex: 0 | 6 | 8 | 9 | 10, turnDir: -1 | 0 | 1, sideWalkSpeed = 1) => ({ localMotionIndex, turnDir, sideWalkSpeed });
  const setup = async () => {
    const rig = makeRig();
    const h = await mountStage({ rivBytes: RIV, slots: makeSlots() }, rig.factory);
    const num = (n: string) => h.instance.numberProperty(n)!.getValueAsync();
    const state = async () => [await num('coreAnimIndex'), await num('localMotionIndex'), await num('turnDir')];
    const ticks = (n: number) => {
      for (let i = 0; i < n; i++) h.tickMotion(50);
    };
    h.setMotionMode(true, false);
    rig.writes.length = 0;
    return { rig, h, num, state, ticks };
  };

  it('轉身前先寫朝向；側面期間 core 為 0，走路回覆不蓋掉側面動作', async () => {
    const { rig, h, num, state, ticks } = await setup();
    await h.applyPose(pose(1));
    rig.writes.length = 0;
    expect(await h.setSideWalk(view(6, -1))).toBe(true);
    const order = rig.writes.filter(([n]) => ['turnDir', 'coreAnimIndex', 'localMotionIndex'].includes(n));
    expect(order).toEqual([['turnDir', -1], ['coreAnimIndex', 0], ['localMotionIndex', 6]]);
    for (const local of [8, 9, 10] as const) {
      expect(await h.setSideWalk(view(local, -1, 1.2))).toBe(true);
      rig.writes.length = 0;
      expect(await h.applyPose(pose(1, 0, 2))).toBe(true);
      expect(await h.setTurn(0.8)).toBe(false);
      ticks(40);
      expect(rig.writes.filter(([n]) => ['turnDir', 'coreAnimIndex', 'localMotionIndex'].includes(n))).toEqual([]);
      expect(await state()).toEqual([0, local, -1]);
      expect(await num('sideWalkSpeed')).toBe(1.2);
      expect(await num('tailStateIndex')).toBe(2);
    }
    await h.dispose();
  });

  it('離開側面以最新姿勢重寫動作，且先換動作再歸零朝向', async () => {
    const { rig, h, num, state } = await setup();
    await h.applyPose(pose(1));
    await h.setSideWalk(view(9, 1, 1.4));
    await h.applyPose(pose(6));
    await h.applyPose(pose(2, 5));
    rig.writes.length = 0;
    expect(await h.setSideWalk(null)).toBe(true);
    const order = rig.writes.filter(([n]) => ['turnDir', 'coreAnimIndex', 'localMotionIndex'].includes(n));
    expect(order).toEqual([['localMotionIndex', 5], ['coreAnimIndex', 2], ['turnDir', 0]]);
    expect(await num('sideWalkSpeed')).toBe(1);
    // 值與側走最後一格相同也要補寫
    await h.applyPose(pose(0));
    await h.setSideWalk(view(0, 0));
    rig.writes.length = 0;
    await h.setSideWalk(null);
    expect(rig.writes).toContainEqual(['localMotionIndex', 0]);
    expect(rig.writes).toContainEqual(['coreAnimIndex', 0]);
    expect(await state()).toEqual([0, 0, 0]);
    await h.dispose();
  });

  it('轉身取消：立即回正面動作 0，朝向後寫', async () => {
    const { rig, h, state } = await setup();
    await h.applyPose(pose(1));
    await h.setSideWalk(view(6, 1));
    rig.writes.length = 0;
    await h.setSideWalk(view(0, 0));
    expect(rig.writes.filter(([n]) => ['turnDir', 'localMotionIndex'].includes(n))).toEqual([['localMotionIndex', 0], ['turnDir', 0]]);
    expect(await state()).toEqual([0, 0, 0]);
    await h.setSideWalk(null);
    expect(await state()).toEqual([1, 0, 0]);
    await h.dispose();
  });

  it.each([
    ['摸摸', (h: any) => h.setCoreAnim(5, 'head'), [5, 0, 0]],
    ['哈氣', (h: any) => h.setHissing(true), [1, 0, 0]],
    ['睡覺', (h: any) => h.setSleeping(true), [1, 0, 0]],
    ['離開姿勢', (h: any) => h.applyPose(null), [0, 0, 0]],
    ['睡姿', (h: any) => h.applyPose({ ...pose(3), isSleeping: true }), [3, 0, 0]],
  ])('側走中%s：立即離開側面，之後的 null 不蓋掉新動作', async (_name, act, expected) => {
    const { rig, h, num, state } = await setup();
    await h.applyPose(pose(1));
    await h.setSideWalk(view(8, -1, 1.3));
    await act(h);
    expect(await state()).toEqual(expected);
    expect(await num('sideWalkSpeed')).toBe(1);
    rig.writes.length = 0;
    await h.setSideWalk(null);
    expect(await state()).toEqual(expected);
    expect(rig.writes.filter(([n]) => ['coreAnimIndex', 'localMotionIndex'].includes(n))).toEqual([]);
    await h.dispose();
  });

  it('互動、哈氣、睡覺期間遲到的側走不寫入；回到姿勢後可再側走', async () => {
    const { rig, h, state } = await setup();
    for (const [act, undo] of [
      [() => h.setCoreAnim(5, 'tail'), () => h.setCoreAnim(0)],
      [() => h.setHissing(true), () => h.setHissing(false)],
      [() => h.setSleeping(true), () => h.setSleeping(false)],
    ]) {
      await act!();
      rig.writes.length = 0;
      expect(await h.setSideWalk(view(8, 1))).toBe(false);
      expect(rig.writes).toEqual([]);
      await undo!();
    }
    await h.applyPose(pose(1));
    expect(await h.setSideWalk(view(8, 1))).toBe(true);
    expect(await state()).toEqual([0, 8, 1]);
    await h.dispose();
    expect(await h.setSideWalk(view(8, 1))).toBe(false);
  });

  it('側走中不播生命動畫，危急與前後景切換不動到動作；離開後恢復', async () => {
    const { rig, h, state, ticks } = await setup();
    await h.applyPose(pose(0));
    await h.setSideWalk(view(8, 1));
    const blinks = rig.blinks;
    await h.setHealthCritical(true);
    h.setMotionMode(false, false);
    h.setMotionMode(true, false);
    rig.writes.length = 0;
    ticks(400);
    expect(rig.blinks).toBe(blinks);
    expect(rig.writes).toEqual([]);
    expect(await state()).toEqual([0, 8, 1]);
    await h.setSideWalk(null);
    ticks(400);
    expect(rig.blinks).toBeGreaterThan(blinks);
    await h.dispose();
  });

  it('tailStateIndex 回報畫面目前的尾巴狀態，含待機時的甩尾', async () => {
    const { h, num, ticks } = await setup();
    await h.applyPose(pose(0));
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) {
      ticks(5);
      expect(h.tailStateIndex).toBe(await num('tailStateIndex'));
      seen.add(h.tailStateIndex);
    }
    expect([...seen].sort()).toEqual([0, 3]);
    await h.dispose();
  });

  it('速度不合法時改寫安全值，同值不重寫', async () => {
    const { rig, h, num } = await setup();
    await h.setSideWalk(view(8, 1, Number.NaN));
    expect(await num('sideWalkSpeed')).toBe(1);
    await h.setSideWalk(view(8, 1, 1.25));
    rig.writes.length = 0;
    await h.setSideWalk(view(8, 1, 1.25));
    expect(rig.writes).toEqual([]);
    await h.dispose();
  });
});
