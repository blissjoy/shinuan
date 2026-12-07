import { describe, expect, it } from 'vitest';
import { SLOT_NAMES } from '@shinuan/cat-compositor';
import type { CatMainSMInputs } from '@shinuan/cat-rive-bridge';
import {
  CatInputContractError,
  CatRiveDisposedError,
  CatRiveLoadError,
  MAX_PNG_CHUNKS,
  MAX_PNG_INPUT_BYTES,
  checkInputContract,
  createCatRiveWeb,
  parsePngInfo,
  prepareSlotInjection,
  safeAdd,
  safeMul,
  validatePng,
  writeCatMainSMInputs,
  type DecodedImageLike,
  type RiveCreateParams,
  type RiveInstanceLike,
  type RiveRuntimeFacade,
  type SlotImageSet,
} from '../src/index';
import {
  FakeAsset,
  FakeInput,
  SIG,
  TYPE_NUM,
  chunk,
  concat,
  contractInputs,
  expectRejected,
  fakeRuntime,
  fullSources,
  idatFor,
  ihdr,
  png,
  tagChunk,
  tagOf,
} from './helpers';

// SHINUAN-CAT-RIVE-WEB-HARDEN-01（#137）：非阻擋安全與生命週期強化的回歸測試。
// 含 QA 稽核探針 p2-m4-02（生命週期清理）、p2-m4-03（Input 契約）缺陷情境的正式回歸版本。

function inputs12(over: Partial<CatMainSMInputs> = {}): CatMainSMInputs {
  return {
    coreAnimIndex: 1,
    isSleeping: false,
    isHealthCritical: true,
    tailStateIndex: 3,
    eyelidExprIndex: 4,
    mouthExprIndex: 1,
    blinkTrigger: true,
    lookX: 0.5,
    lookY: -0.25,
    turnDir: 1,
    petTilt: -1,
    localMotionIndex: 2,
    ...over,
  };
}

const iend = (): Uint8Array => chunk('IEND', new Uint8Array(0));

describe('D-06 重複的 Runtime Input 名稱必須 fail-closed', () => {
  it('不重複：行為不變，duplicateRuntimeInputs 為空陣列（契約全部欄位）', () => {
    const r = checkInputContract(contractInputs());
    expect(r.ok).toBe(true);
    expect(r.entries).toHaveLength(12);
    expect(r.entries.every((e) => e.ok && e.reason === null && e.runtimeType === e.contractType)).toBe(true);
    expect(r.extraRuntimeInputs).toEqual([]);
    expect(r.duplicateRuntimeInputs).toEqual([]);
  });

  it('探針 p2-m4-03：13 支、首支契約名稱重名 → ok=false、列入 duplicateRuntimeInputs、該項 entry 失敗', () => {
    const base = contractInputs();
    const dup = [...base, new FakeInput(base[0]!.name, base[0]!.type)];
    expect(dup).toHaveLength(13);
    const r = checkInputContract(dup);
    expect(r.ok).toBe(false);
    expect(r.duplicateRuntimeInputs).toEqual(['coreAnimIndex']);
    expect(r.extraRuntimeInputs).toEqual([]);
    expect(r.entries).toHaveLength(12);
    const e0 = r.entries[0]!;
    expect(e0.name).toBe('coreAnimIndex');
    expect(e0.ok).toBe(false);
    expect(e0.runtimeType).toBeNull();
    expect(e0.contractType).toBe('Number');
    expect(e0.reason).toMatch(/名稱重複/);
    expect(r.entries.slice(1).every((e) => e.ok && e.reason === null)).toBe(true);
  });

  it('重複者即使型別不同、或重複三次，仍只列一次，依首次出現順序', () => {
    const base = contractInputs();
    const list = [
      new FakeInput('zeta', TYPE_NUM.Number),
      ...base,
      new FakeInput('lookX', TYPE_NUM.Boolean),
      new FakeInput('zeta', TYPE_NUM.Number),
      new FakeInput('zeta', TYPE_NUM.Number),
      new FakeInput('alpha', TYPE_NUM.Number),
      new FakeInput('alpha', TYPE_NUM.Number),
    ];
    const r = checkInputContract(list);
    expect(r.ok).toBe(false);
    expect(r.duplicateRuntimeInputs).toEqual(['zeta', 'lookX', 'alpha']);
  });

  it('非契約名稱重複：ok=false，extraRuntimeInputs 照舊逐項列出，契約 entries 不受影響', () => {
    const r = checkInputContract([...contractInputs(), new FakeInput('mystery', TYPE_NUM.Number), new FakeInput('mystery', TYPE_NUM.Number)]);
    expect(r.ok).toBe(false);
    expect(r.duplicateRuntimeInputs).toEqual(['mystery']);
    expect(r.extraRuntimeInputs).toEqual([
      { name: 'mystery', runtimeType: 'Number' },
      { name: 'mystery', runtimeType: 'Number' },
    ]);
    expect(r.entries.every((e) => e.ok)).toBe(true);
  });

  it('writeCatMainSMInputs：契約名稱重複 → 該項 error、不寫入任何一支同名 Input；strict 預設拋 CatInputContractError', () => {
    const base = contractInputs();
    const dupA = new FakeInput('blinkTrigger', TYPE_NUM.Trigger);
    const dupB = new FakeInput('coreAnimIndex', TYPE_NUM.Number);
    const list = [...base, dupA, dupB];
    let thrown: unknown;
    try {
      writeCatMainSMInputs(list, inputs12());
    } catch (e) {
      thrown = e;
    }
    expect(thrown).toBeInstanceOf(CatInputContractError);
    const result = (thrown as CatInputContractError).result;
    expect(result.ok).toBe(false);
    expect(result.entries).toHaveLength(12);
    expect(result.errors).toHaveLength(2);
    expect(result.errors.join('|')).toMatch(/blinkTrigger：.*名稱重複/);
    expect(result.errors.join('|')).toMatch(/coreAnimIndex：.*名稱重複/);
    for (const name of ['blinkTrigger', 'coreAnimIndex']) {
      const e = result.entries.find((x) => x.name === name)!;
      expect(e.status).toBe('error');
      expect(e.readBack).toBeNull();
      expect(e.runtimeType).toBeNull();
    }
    // 任何一支同名 Input 都沒被碰
    expect(base.find((i) => i.name === 'blinkTrigger')!.fired).toBe(0);
    expect(dupA.fired).toBe(0);
    expect(base.find((i) => i.name === 'coreAnimIndex')!.value).toBe(0);
    expect(dupB.value).toBe(0);
    // 其餘 10 項仍正常寫入
    expect(result.entries.filter((e) => e.status !== 'error')).toHaveLength(10);
    expect(base.find((i) => i.name === 'lookX')!.value).toBe(0.5);
  });

  it('writeCatMainSMInputs strict:false：回傳 ok=false 不拋出；非契約名稱重複不影響寫入', () => {
    const base = contractInputs();
    const res = writeCatMainSMInputs([...base, new FakeInput('coreAnimIndex', TYPE_NUM.Number)], inputs12(), { strict: false });
    expect(res.ok).toBe(false);
    expect(res.entries.find((e) => e.name === 'coreAnimIndex')!.status).toBe('error');
    const extra = writeCatMainSMInputs([...contractInputs(), new FakeInput('mystery', TYPE_NUM.Number), new FakeInput('mystery', TYPE_NUM.Number)], inputs12());
    expect(extra.ok).toBe(true);
  });

  it('探針 p2-m4-03：值為 NaN／Infinity 仍回報錯誤（既有行為回歸）', () => {
    const res = writeCatMainSMInputs(contractInputs(), { ...inputs12(), lookX: Number.NaN, lookY: Number.POSITIVE_INFINITY }, { strict: false });
    expect(res.ok).toBe(false);
    expect(res.errors.join('|')).toMatch(/lookX：.*有限數字/);
    expect(res.errors.join('|')).toMatch(/lookY：.*有限數字/);
  });
});

describe('N-3＝D-05 onLoad 同步觸發', () => {
  function syncRuntime(onCreate: (params: RiveCreateParams) => RiveInstanceLike | null | undefined | string) {
    const unrefs: string[] = [];
    let cleanups = 0;
    let created: RiveInstanceLike | null = null;
    const runtime: RiveRuntimeFacade = {
      packageName: 'fake',
      version: '0',
      decodeImage: async (b) => ({ unref: () => void unrefs.push(tagOf(b)) }),
      createRive: (params) => {
        const r = onCreate(params);
        return r as RiveInstanceLike;
      },
    };
    const makeInstance = (): RiveInstanceLike => {
      created = {
        activeArtboard: 'ShinuanCatRoot',
        stateMachineNames: ['CatMainSM'],
        stateMachineInputs: () => contractInputs(),
        cleanup: () => void (cleanups += 1),
      };
      return created;
    };
    return { runtime, unrefs, cleanups: () => cleanups, makeInstance, created: () => created };
  }
  const base = { canvas: {}, rivBytes: new ArrayBuffer(1), slotImages: { sources: fullSources() } } as const;

  it('onLoad 在 createRive 回傳前同步觸發：以實際回傳的實例完成解析，且尚未清理', async () => {
    const c = syncRuntime((params) => {
      params.onLoad();
      return c.makeInstance();
    });
    const h = await createCatRiveWeb({ ...base, runtime: c.runtime });
    expect(h.instance).toBe(c.created());
    expect(h.diagnostics.contract.ok).toBe(true);
    expect(h.writeInputs(inputs12()).ok).toBe(true);
    expect(c.cleanups()).toBe(0);
    expect(c.unrefs).toHaveLength(0);
    h.dispose();
    expect(c.cleanups()).toBe(1);
    expect(c.unrefs).toHaveLength(17);
  });

  it('探針 p2-m4-02：同步 onLoad 後又同步 onLoadError（先到先贏）→ 仍成功，不重複清理', async () => {
    const c = syncRuntime((params) => {
      params.onLoad();
      params.onLoadError(new Error('late-double-error'));
      return c.makeInstance();
    });
    const h = await createCatRiveWeb({ ...base, runtime: c.runtime });
    expect(h.instance).toBe(c.created());
    expect(c.cleanups()).toBe(0);
    h.dispose();
    h.dispose();
    expect(c.cleanups()).toBe(1);
    expect(c.unrefs).toHaveLength(17);
  });

  for (const [label, value] of [['null', null], ['undefined', undefined], ['字串（非物件）', 'oops']] as const) {
    it(`createRive 回傳 ${label}（同步 onLoad）→ CatRiveLoadError 拒絕、影像各 unref 一次`, async () => {
      const c = syncRuntime((params) => {
        params.onLoad();
        return value as never;
      });
      const p = createCatRiveWeb({ ...base, runtime: c.runtime });
      await expect(p).rejects.toBeInstanceOf(CatRiveLoadError);
      await expect(p).rejects.toThrow(/有效的 Rive 實例/);
      expect(c.unrefs).toHaveLength(17);
      expect(new Set(c.unrefs).size).toBe(17);
    });

    it(`createRive 回傳 ${label}（非同步 onLoad）→ 立即以 CatRiveLoadError 拒絕、影像各 unref 一次`, async () => {
      const c = syncRuntime((params) => {
        queueMicrotask(() => params.onLoad());
        return value as never;
      });
      await expect(createCatRiveWeb({ ...base, runtime: c.runtime })).rejects.toBeInstanceOf(CatRiveLoadError);
      expect(c.unrefs).toHaveLength(17);
    });
  }

  it('非同步 onLoad 的既有行為不變', async () => {
    const c = syncRuntime((params) => {
      const inst = c.makeInstance();
      queueMicrotask(() => params.onLoad());
      return inst;
    });
    const h = await createCatRiveWeb({ ...base, runtime: c.runtime });
    expect(h.instance).toBe(c.created());
    h.dispose();
    expect(c.cleanups()).toBe(1);
  });

  it('createRive 回傳 null 且同步 onLoadError：只清理影像一次，仍以 CatRiveLoadError 拒絕', async () => {
    const c = syncRuntime((params) => {
      params.onLoadError('sync boom');
      return null;
    });
    await expect(createCatRiveWeb({ ...base, runtime: c.runtime })).rejects.toThrow(/Runtime 回報載入失敗/);
    expect(c.unrefs).toHaveLength(17);
  });

  it('探針 p2-m4-02：逾時後遲到的 onLoad 無效；實例 cleanup 一次、影像各 unref 一次', async () => {
    let late: (() => void) | null = null;
    const c = syncRuntime((params) => {
      late = params.onLoad;
      return c.makeInstance();
    });
    await expect(createCatRiveWeb({ ...base, runtime: c.runtime, loadTimeoutMs: 10 })).rejects.toThrow(/逾時/);
    (late as (() => void) | null)?.();
    expect(c.cleanups()).toBe(1);
    expect(c.unrefs).toHaveLength(17);
  });

  it('onLoadError（非同步）：cleanup 實例一次、影像各 unref 一次（既有行為回歸）', async () => {
    const c = syncRuntime((params) => {
      const inst = c.makeInstance();
      queueMicrotask(() => params.onLoadError('boom'));
      return inst;
    });
    await expect(createCatRiveWeb({ ...base, runtime: c.runtime })).rejects.toBeInstanceOf(CatRiveLoadError);
    expect(c.cleanups()).toBe(1);
    expect(c.unrefs).toHaveLength(17);
  });

  it('預審 NB-1：createRive 同步拋例外 → CatRiveLoadError（建立 Rive 實例失敗）、影像各 unref 一次', async () => {
    const c = syncRuntime(() => {
      throw new Error('create boom');
    });
    const p = createCatRiveWeb({ ...base, runtime: c.runtime });
    await expect(p).rejects.toBeInstanceOf(CatRiveLoadError);
    await expect(p).rejects.toThrow(/建立 Rive 實例失敗/);
    await expect(p).rejects.toThrow(/create boom/);
    expect(c.unrefs).toHaveLength(17);
    expect(new Set(c.unrefs).size).toBe(17);
  });

  it('預審 NB-1：同步 onLoad 觸發後 createRive 才拋錯 → 仍以 CatRiveLoadError 拒絕、影像各 unref 一次', async () => {
    const c = syncRuntime((params) => {
      params.onLoad();
      throw new Error('late create boom');
    });
    const p = createCatRiveWeb({ ...base, runtime: c.runtime });
    await expect(p).rejects.toBeInstanceOf(CatRiveLoadError);
    await expect(p).rejects.toThrow(/建立 Rive 實例失敗/);
    expect(c.unrefs).toHaveLength(17);
    expect(new Set(c.unrefs).size).toBe(17);
  });

  it('預審 NB-2：其中一張 unref 拋錯 → 其餘仍各釋放一次，且 onLoadError 拒絕原因仍為原始 CatRiveLoadError', async () => {
    const unrefs: string[] = [];
    const runtime: RiveRuntimeFacade = {
      packageName: 'fake',
      version: '0',
      decodeImage: async (b) => {
        const tag = tagOf(b);
        return {
          unref: () => {
            unrefs.push(tag);
            if (unrefs.length === 3) throw new Error('unref boom');
          },
        };
      },
      createRive: (params) => {
        queueMicrotask(() => params.onLoadError('orig'));
        return { activeArtboard: 'ShinuanCatRoot', stateMachineNames: ['CatMainSM'], stateMachineInputs: () => contractInputs(), cleanup: () => {} };
      },
    };
    const p = createCatRiveWeb({ ...base, runtime });
    await expect(p).rejects.toBeInstanceOf(CatRiveLoadError);
    await expect(p).rejects.toThrow(/Runtime 回報載入失敗/);
    expect(unrefs).toHaveLength(17);
    expect(new Set(unrefs).size).toBe(17);
  });

  it('預審 NB-2：dispose() 時單張 unref 拋錯不外拋、不中斷其餘釋放', async () => {
    const unrefs: string[] = [];
    const runtime: RiveRuntimeFacade = {
      packageName: 'fake',
      version: '0',
      decodeImage: async (b) => {
        const tag = tagOf(b);
        return {
          unref: () => {
            unrefs.push(tag);
            if (unrefs.length === 1) throw new Error('unref boom');
          },
        };
      },
      createRive: (params) => {
        queueMicrotask(() => params.onLoad());
        return { activeArtboard: 'ShinuanCatRoot', stateMachineNames: ['CatMainSM'], stateMachineInputs: () => contractInputs(), cleanup: () => {} };
      },
    };
    const h = await createCatRiveWeb({ ...base, runtime });
    expect(() => h.dispose()).not.toThrow();
    expect(unrefs).toHaveLength(17);
    h.dispose();
    expect(unrefs).toHaveLength(17);
  });

  // 預審 NB-4：載入完成後讀取實例／建立診斷途中的任何例外 → CatRiveLoadError（載入後初始化失敗）
  const postLoadCases: Array<[string, (inst: RiveInstanceLike) => void, RegExp, (detail: unknown) => void]> = [
    [
      'stateMachineInputs 不是函式',
      (inst) => void ((inst as unknown as Record<string, unknown>).stateMachineInputs = 123),
      /載入後初始化失敗：.*not a function/,
      (d) => expect(d).toBeInstanceOf(TypeError),
    ],
    [
      'stateMachineInputs() 拋錯',
      (inst) =>
        void ((inst as unknown as Record<string, unknown>).stateMachineInputs = () => {
          throw new Error('smi boom');
        }),
      /載入後初始化失敗：smi boom/,
      (d) => expect((d as Error).message).toBe('smi boom'),
    ],
    [
      'stateMachineNames 不是陣列',
      (inst) => void ((inst as unknown as Record<string, unknown>).stateMachineNames = { length: 1 }),
      /載入後初始化失敗：/,
      (d) => expect(d).toBeInstanceOf(TypeError),
    ],
    [
      'stateMachineNames 為字串（具 slice／includes 的非陣列）',
      (inst) => void ((inst as unknown as Record<string, unknown>).stateMachineNames = 'CatMainSM'),
      /載入後初始化失敗：stateMachineNames 不是陣列/,
      (d) => {
        expect(d).toBeInstanceOf(TypeError);
        expect((d as Error).message).toMatch(/stateMachineNames 不是陣列/);
      },
    ],
  ];
  for (const [label, mutate, msg, checkDetail] of postLoadCases) {
    for (const mode of ['同步 onLoad', '非同步 onLoad'] as const) {
      it(`預審 NB-4：${label}（${mode}）→ CatRiveLoadError、detail 保留原始例外、實例 cleanup 與影像各釋放一次`, async () => {
        const c = syncRuntime((params) => {
          const inst = c.makeInstance();
          mutate(inst);
          if (mode === '同步 onLoad') params.onLoad();
          else queueMicrotask(() => params.onLoad());
          return inst;
        });
        let err: unknown;
        try {
          await createCatRiveWeb({ ...base, runtime: c.runtime });
        } catch (e) {
          err = e;
        }
        expect(err).toBeInstanceOf(CatRiveLoadError);
        expect((err as CatRiveLoadError).message).toMatch(msg);
        checkDetail((err as CatRiveLoadError).detail);
        expect(c.cleanups()).toBe(1);
        expect(c.unrefs).toHaveLength(17);
        expect(new Set(c.unrefs).size).toBe(17);
      });
    }
  }

  it('預審 NB-4：初始化途中拋出的已是 CatRiveLoadError → 原樣拋出，不重複包裝', async () => {
    const original = new CatRiveLoadError('原始載入錯誤', 'orig-detail');
    const c = syncRuntime((params) => {
      const inst = c.makeInstance();
      (inst as unknown as Record<string, unknown>).stateMachineInputs = () => {
        throw original;
      };
      queueMicrotask(() => params.onLoad());
      return inst;
    });
    let err: unknown;
    try {
      await createCatRiveWeb({ ...base, runtime: c.runtime });
    } catch (e) {
      err = e;
    }
    expect(err).toBe(original);
    expect((err as CatRiveLoadError).message).toBe('原始載入錯誤');
    expect(c.cleanups()).toBe(1);
    expect(c.unrefs).toHaveLength(17);
  });
});

describe('N-4 dispose() 後阻擋 writeInputs()', () => {
  it('dispose 之後 writeInputs 一律拋 CatRiveDisposedError（不論 strict），且不觸碰 Runtime Input', async () => {
    const ins = contractInputs();
    const { runtime } = fakeRuntime({ riveInputs: ins });
    const h = await createCatRiveWeb({ canvas: {}, rivBytes: new ArrayBuffer(1), slotImages: { sources: fullSources() }, runtime });
    expect(h.writeInputs(inputs12()).ok).toBe(true);
    const lookX = ins.find((i) => i.name === 'lookX')!;
    const blink = ins.find((i) => i.name === 'blinkTrigger')!;
    expect(lookX.value).toBe(0.5);
    expect(blink.fired).toBe(1);
    h.dispose();
    for (const opts of [undefined, { strict: true }, { strict: false }] as const) {
      expect(() => h.writeInputs(inputs12({ lookX: 0.9 }), opts)).toThrow(CatRiveDisposedError);
    }
    expect(() => h.writeInputs(inputs12())).toThrow(/已釋放/);
    expect(lookX.value).toBe(0.5);
    expect(blink.fired).toBe(1);
  });

  it('dispose 維持冪等：重複呼叫不拋錯，cleanup 與 unref 只執行一次', async () => {
    const unrefs: string[] = [];
    let cleanups = 0;
    const runtime: RiveRuntimeFacade = {
      packageName: 'fake',
      version: '0',
      decodeImage: async (b) => ({ unref: () => void unrefs.push(tagOf(b)) }),
      createRive: (params) => {
        queueMicrotask(() => params.onLoad());
        return { stateMachineNames: ['CatMainSM'], stateMachineInputs: () => contractInputs(), cleanup: () => void (cleanups += 1) };
      },
    };
    const h = await createCatRiveWeb({ canvas: {}, rivBytes: new ArrayBuffer(1), slotImages: { sources: fullSources() }, runtime });
    h.dispose();
    expect(() => h.dispose()).not.toThrow();
    expect(cleanups).toBe(1);
    expect(unrefs).toHaveLength(17);
    expect(new CatRiveDisposedError().name).toBe('CatRiveDisposedError');
  });
});

describe('N-6 prepareSlotInjection 中途拋錯須釋放已解碼影像', () => {
  /** 讓第 k 個槽位（SLOT_NAMES 順序）的來源 getter 拋錯。 */
  function throwingSources(k: number, error: Error): SlotImageSet['sources'] {
    const sources = { ...fullSources() } as Record<string, unknown>;
    Object.defineProperty(sources, SLOT_NAMES[k]!, {
      enumerable: true,
      get() {
        throw error;
      },
    });
    return sources as SlotImageSet['sources'];
  }

  it('來源物件 getter 在第 6 槽拋錯：前 5 張已解碼影像各 unref 一次，原始例外原樣拋出', async () => {
    const { runtime, unrefs } = fakeRuntime();
    const boom = new Error('getter boom');
    await expect(prepareSlotInjection(runtime, { sources: throwingSources(5, boom) })).rejects.toBe(boom);
    expect(unrefs).toEqual(SLOT_NAMES.slice(0, 5));
  });

  it('第 1 槽就拋錯：沒有影像可釋放，仍拋出原始例外', async () => {
    const { runtime, unrefs } = fakeRuntime();
    const boom = new Error('first boom');
    await expect(prepareSlotInjection(runtime, { sources: throwingSources(0, boom) })).rejects.toBe(boom);
    expect(unrefs).toEqual([]);
  });

  it('src.pngBytes getter 拋錯同樣釋放已解碼影像', async () => {
    const { runtime, unrefs } = fakeRuntime();
    const boom = new Error('bytes boom');
    const sources = { ...fullSources() } as Record<string, unknown>;
    sources[SLOT_NAMES[3]!] = {
      origin: 'x',
      get pngBytes(): Uint8Array {
        throw boom;
      },
    };
    await expect(prepareSlotInjection(runtime, { sources: sources as SlotImageSet['sources'] })).rejects.toBe(boom);
    expect(unrefs).toEqual(SLOT_NAMES.slice(0, 3));
  });

  it('unref 本身拋錯不得遮蔽原始例外，且其餘影像仍會被釋放', async () => {
    const attempted: string[] = [];
    const runtime: Pick<RiveRuntimeFacade, 'decodeImage'> = {
      decodeImage: async (b): Promise<DecodedImageLike> => ({
        unref: () => {
          attempted.push(tagOf(b));
          throw new Error('unref boom');
        },
      }),
    };
    const boom = new Error('original');
    await expect(prepareSlotInjection(runtime, { sources: throwingSources(4, boom) })).rejects.toBe(boom);
    expect(attempted).toEqual(SLOT_NAMES.slice(0, 4));
  });

  it('經 createCatRiveWeb：來源例外原樣拋出，已解碼影像已釋放', async () => {
    const { runtime, unrefs } = fakeRuntime();
    const boom = new Error('via create');
    await expect(
      createCatRiveWeb({ canvas: {}, rivBytes: new ArrayBuffer(1), slotImages: { sources: throwingSources(2, boom) }, runtime }),
    ).rejects.toBe(boom);
    expect(unrefs).toHaveLength(2);
  });

  it('正常路徑不受影響：不在準備階段 unref，dispose 才釋放全部 17 張', async () => {
    const { runtime, unrefs } = fakeRuntime();
    const inj = await prepareSlotInjection(runtime, { sources: fullSources() });
    expect(unrefs).toHaveLength(0);
    inj.dispose();
    expect(unrefs).toHaveLength(17);
  });
});

describe('N-5／R4-1 chunk 型別第 3 字元 reserved bit', () => {
  const good = (tag: string, t: string): Uint8Array => concat(SIG, ihdr(1, 1), tagChunk(tag), chunk(t, new Uint8Array(2)), idatFor(1, 1), iend());

  it('正向：第 3 字元大寫（teXt、abCD）通過', async () => {
    for (const [i, t] of ['teXt', 'abCD'].entries()) {
      const bytes = good(`ok${i}`, t);
      expect(await validatePng(bytes)).toMatchObject({ ok: true, inflateChecked: true });
      expect(parsePngInfo(bytes)).toEqual({ width: 1, height: 1 });
    }
  });

  it('負向：第 3 字元小寫（text）→ 拒絕並指出 reserved bit，不送交 decodeImage', async () => {
    const bytes = good('rb1', 'text');
    expect(parsePngInfo(bytes)).toBeNull();
    await expectRejected(bytes, /reserved bit 不合法/);
  });

  it('負向：critical 型別第 3 字元小寫（ABcD）也以 reserved bit 拒絕', async () => {
    await expectRejected(good('rb2', 'ABcD'), /reserved bit 不合法/);
  });

  it('負向：IHDR 位置的 chunk 第 3 字元小寫（IHdR）→ 拒絕', async () => {
    const bad = concat(SIG, chunk('IHdR', ihdr(1, 1).slice(8, 21)), tagChunk('rb3'), idatFor(1, 1), iend());
    await expectRejected(bad, /reserved bit 不合法/);
  });
});

describe('NB-1 chunk 數上限（位元組上限測項見 cat-rive-web-bomb.test.ts）', () => {
  /** 組出恰好 count 個 chunk 的 PNG：IHDR、tag、(count-4) 個空 ancillary、IDAT、IEND。 */
  function pngWithChunks(count: number, tag: string, tailCorrupt = false): Uint8Array {
    const filler = chunk('teXt', new Uint8Array(0));
    const parts: Uint8Array[] = [SIG, ihdr(1, 1), tagChunk(tag)];
    for (let i = 0; i < count - 4; i++) parts.push(filler);
    parts.push(idatFor(1, 1), iend());
    const out = concat(...parts);
    if (tailCorrupt) out[out.length - 1] = out[out.length - 1]! ^ 0xff; // IEND 的 CRC 破壞：若被走訪到會得到 CRC 錯誤
    return out;
  }

  it('常數：MAX_PNG_INPUT_BYTES ＝ 36 MiB ＝ 37,748,736；MAX_PNG_CHUNKS ＝ 8192', () => {
    expect(MAX_PNG_INPUT_BYTES).toBe(36 * 1024 * 1024);
    expect(MAX_PNG_INPUT_BYTES).toBe(37_748_736);
    expect(MAX_PNG_CHUNKS).toBe(8192);
  });

  it('恰為 8192 個 chunk（含 IHDR、IEND）通過 validatePng 與 parsePngInfo，prepareSlotInjection 照常解碼', async () => {
    const bytes = pngWithChunks(MAX_PNG_CHUNKS, 'edge');
    expect(await validatePng(bytes)).toMatchObject({ ok: true, width: 1, height: 1, inflateChecked: true });
    expect(parsePngInfo(bytes)).toEqual({ width: 1, height: 1 });
    const { runtime, decoded } = fakeRuntime();
    const inj = await prepareSlotInjection(runtime, { sources: { ...fullSources(), slot_nose: { pngBytes: bytes, origin: 'edge.png' } } });
    inj.assetLoader(new FakeAsset('slot_nose'));
    expect(inj.finalize().slots.find((s) => s.slot === 'slot_nose')!.status).toBe('loaded');
    expect(decoded).toContain('edge');
  });

  it('8193 個 chunk → 拒絕；且在走訪到第 8193 個之前即停止（尾端 CRC 損毀不影響原因）', async () => {
    const bytes = pngWithChunks(MAX_PNG_CHUNKS + 1, 'over', true);
    expect(parsePngInfo(bytes)).toBeNull();
    await expectRejected(bytes, /chunk 數超過上限 8192/);
  });
});

describe('NB-3 safeMul／safeAdd 防禦分支', () => {
  for (const [name, fn] of [['safeMul', safeMul], ['safeAdd', safeAdd]] as const) {
    it(`${name}：任一輸入為非整數、NaN、Infinity、超出安全整數 → null`, () => {
      for (const bad of [1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 2 ** 53, Number.MAX_SAFE_INTEGER + 2]) {
        expect(fn(bad, 2), `a=${bad}`).toBeNull();
        expect(fn(2, bad), `b=${bad}`).toBeNull();
      }
    });
    it(`${name}：任一輸入為負數（-1）→ null`, () => {
      expect(fn(-1, 2)).toBeNull();
      expect(fn(2, -1)).toBeNull();
      expect(fn(-1, -1)).toBeNull();
    });
    it(`${name}：輸入為 -0 → 視同合法的 0（不為 null；以目前實作行為為準）`, () => {
      // 實作以 `a < 0` 判斷負數，-0 < 0 為 false，故 -0 不被拒絕；結果的零符號（-0／0）不在斷言範圍，以數值相等（===）比較。
      for (const [a, b, expected] of [
        [-0, 0, 0],
        [-0, -0, 0],
        [-0, 5, name === 'safeMul' ? 0 : 5],
        [5, -0, name === 'safeMul' ? 0 : 5],
      ] as const) {
        const r = fn(a, b);
        expect(r, `a=${Object.is(a, -0) ? '-0' : a} b=${Object.is(b, -0) ? '-0' : b}`).not.toBeNull();
        expect(r === expected).toBe(true);
      }
    });
  }
  it('safeMul：輸入合法但結果超出安全整數 → null；邊界值合法', () => {
    expect(safeMul(2 ** 27, 2 ** 27)).toBeNull();
    expect(safeMul(Number.MAX_SAFE_INTEGER, 2)).toBeNull();
    expect(safeMul(Number.MAX_SAFE_INTEGER, 1)).toBe(Number.MAX_SAFE_INTEGER);
    expect(safeMul(0, Number.MAX_SAFE_INTEGER)).toBe(0);
  });
  it('safeAdd：輸入合法但結果超出安全整數 → null；邊界值合法', () => {
    expect(safeAdd(Number.MAX_SAFE_INTEGER, 1)).toBeNull();
    expect(safeAdd(1, Number.MAX_SAFE_INTEGER)).toBeNull();
    expect(safeAdd(Number.MAX_SAFE_INTEGER - 1, 1)).toBe(Number.MAX_SAFE_INTEGER);
    expect(safeAdd(0, 0)).toBe(0);
  });
  // validatePng() 內 IHDR 推算的下列分支受寬高 ≤ 2048 上限遮蔽，無法經由 PNG 輸入觸發，故以上述單元測試直接覆蓋 safeMul／safeAdd：
  //  - `rb === null || exp === null`（rowBytes／stride／expected 超出安全整數）：寬 ≤ 2048、通道 ≤ 4、bitDepth ≤ 16 時乘積遠小於 2^53；
  //  - `exp > MAX_INFLATED_BYTES`：最大合法組合（2048×2048、colorType 6、16-bit）的 expected 恰等於 MAX_INFLATED_BYTES，不可能大於。
  // 寬或高 > 0x7fffffff 的分支則可經 PNG 輸入觸發（見 cat-rive-web.test.ts 之極大 IHDR 測項）。
});

describe('R4-2 validatePng() 缺少 DecompressionStream', () => {
  async function withoutDs<T>(fn: () => Promise<T>): Promise<T> {
    const g = globalThis as { DecompressionStream?: unknown };
    const original = g.DecompressionStream;
    g.DecompressionStream = undefined;
    try {
      return await fn();
    } finally {
      g.DecompressionStream = original;
    }
  }

  it('validatePng：ok=false、inflateChecked=false，reason 註明缺少 DecompressionStream，寬高仍為結構解析值', async () => {
    const v = await withoutDs(() => validatePng(png('nods2')));
    expect(v.ok).toBe(false);
    expect(v.inflateChecked).toBe(false);
    expect(v.width).toBe(1);
    expect(v.height).toBe(1);
    expect(v.reason).toMatch(/缺少 DecompressionStream/);
    expect(v.reason).toMatch(/無法完整驗證/);
  });

  it('parsePngInfo 不受影響（仍可做結構檢查）', async () => {
    expect(await withoutDs(async () => parsePngInfo(png('nods3')))).toEqual({ width: 1, height: 1 });
  });

  it('prepareSlotInjection：原因文字不變、不呼叫 decodeImage、寬高仍回報', async () => {
    await withoutDs(async () => {
      const { runtime, decoded } = fakeRuntime();
      const inj = await prepareSlotInjection(runtime, { sources: { ...fullSources(), slot_nose: { pngBytes: png('nods4'), origin: 'good.png' } } });
      const a = new FakeAsset('slot_nose');
      expect(inj.assetLoader(a)).toBe(false);
      const r = inj.finalize().slots.find((x) => x.slot === 'slot_nose')!;
      expect(r.status).toBe('error');
      expect(r.reason).toBe('執行環境缺少 DecompressionStream，無法完整驗證 PNG，未送交 decodeImage');
      expect(r.width).toBe(1);
      expect(r.height).toBe(1);
      expect(decoded).not.toContain('nods4');
      expect(a.applied).toBeNull();
    });
  });

  it('prepareSlotInjection：缺少 DecompressionStream 且結構本身就損毀 → 仍回報「無效的 PNG」原因，不送交 decodeImage', async () => {
    await withoutDs(async () => {
      const { runtime, decoded } = fakeRuntime();
      const bad = png('nods5').slice(0, 40);
      const inj = await prepareSlotInjection(runtime, { sources: { ...fullSources(), slot_nose: { pngBytes: bad, origin: 'cut.png' } } });
      inj.assetLoader(new FakeAsset('slot_nose'));
      const r = inj.finalize().slots.find((x) => x.slot === 'slot_nose')!;
      expect(r.status).toBe('error');
      expect(r.reason).toMatch(/無效的 PNG 檔頭或內容損毀/);
      expect(decoded).not.toContain('nods5');
    });
  });

  /**
   * 以自有 `buffer` 存取器計數：checkStructure() 每次呼叫恰讀取一次 `bytes.buffer`（建立 DataView），藉此觀察結構檢查次數。
   * 注意：這是刻意依賴 checkStructure()「每次呼叫恰讀一次 buffer」的實作耦合；日後重構該處（例如改用其他方式建立 DataView）須同步調整本測試。
   */
  function countStructureChecks(bytes: Uint8Array): { bytes: Uint8Array; count: () => number } {
    const copy = bytes.slice();
    let n = 0;
    const buf = copy.buffer;
    Object.defineProperty(copy, 'buffer', {
      get() {
        n++;
        return buf;
      },
    });
    return { bytes: copy, count: () => n };
  }

  it('prepareSlotInjection：缺少 DecompressionStream 時每張圖只做一次結構檢查（結構通過）；reason／寬高／decodeImage 不變', async () => {
    await withoutDs(async () => {
      const { runtime, decoded } = fakeRuntime();
      const c = countStructureChecks(png('nods6'));
      const inj = await prepareSlotInjection(runtime, { sources: { ...fullSources(), slot_nose: { pngBytes: c.bytes, origin: 'good.png' } } });
      inj.assetLoader(new FakeAsset('slot_nose'));
      const r = inj.finalize().slots.find((x) => x.slot === 'slot_nose')!;
      expect(c.count()).toBe(1);
      expect(r.status).toBe('error');
      expect(r.reason).toBe('執行環境缺少 DecompressionStream，無法完整驗證 PNG，未送交 decodeImage');
      expect(r.width).toBe(1);
      expect(r.height).toBe(1);
      expect(decoded).not.toContain('nods6');
    });
  });

  it('prepareSlotInjection：缺少 DecompressionStream 且結構損毀時只做一次結構檢查；reason 為「無效的 PNG」、寬高皆為 0、不呼叫 decodeImage', async () => {
    await withoutDs(async () => {
      const { runtime, decoded } = fakeRuntime();
      const corrupt = png('nods7');
      corrupt[20] = corrupt[20]! ^ 0xff; // IHDR 資料位元組被改動 → CRC 不符（結構損毀，且已進入 chunk 走訪）
      const c = countStructureChecks(corrupt);
      const inj = await prepareSlotInjection(runtime, { sources: { ...fullSources(), slot_nose: { pngBytes: c.bytes, origin: 'cut.png' } } });
      inj.assetLoader(new FakeAsset('slot_nose'));
      const r = inj.finalize().slots.find((x) => x.slot === 'slot_nose')!;
      expect(c.count()).toBe(1);
      expect(r.status).toBe('error');
      expect(r.reason).toMatch(/^無效的 PNG 檔頭或內容損毀（.+；\d+ 位元組），未送交 decodeImage$/);
      expect(r.reason).not.toMatch(/缺少 DecompressionStream，無法完整驗證 PNG，未送交/);
      expect(r.width).toBe(0);
      expect(r.height).toBe(0);
      expect(decoded).not.toContain('nods7');
    });
  });

  it('有 DecompressionStream 時 validatePng 對外結果不變，且每次呼叫只做一次結構檢查', async () => {
    const c = countStructureChecks(png('withds'));
    const v = await validatePng(c.bytes);
    expect(c.count()).toBe(1);
    expect(v).toEqual({ ok: true, width: 1, height: 1, reason: null, inflateChecked: true });
    expect(Object.keys(v).sort()).toEqual(['height', 'inflateChecked', 'ok', 'reason', 'width']);
  });
});
