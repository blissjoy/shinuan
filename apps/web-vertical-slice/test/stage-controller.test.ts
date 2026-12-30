/**
 * Rive 舞台控制器：成功路徑與錯誤路徑（.riv 讀取失敗、Rive 載入失敗、槽位注入失敗）皆須釋放資源；
 * 全程不寫入任何 ViewModel 屬性（Q3 規則②）。以假 Runtime 驗證（不需瀏覽器）。
 */
import { FACE_LINE_SLOT_NAMES, SLOT_NAMES } from '@shinuan/cat-compositor';
import {
  TRANSPARENT_1X1_PNG,
  type RiveCreateParams,
  type RiveInstanceLike,
  type RiveRuntimeFacade,
  type ViewModelInstanceLike,
} from '@shinuan/cat-rive-web';
import { CAT_MAIN_VM_PROPERTIES, TOUCH_REACTIONS, deriveExpressionIndices } from '../../../packages/cat-rive-bridge/src/index';
import { describe, expect, it } from 'vitest';
import { RIVE_CONTROL_MODE_LABEL, StageError, liveStageCount, mountCatStage, type StageStats } from '../src/rive-stage/stage-controller';

const RUNTIME_TYPE = { Number: 'number', Boolean: 'boolean', Trigger: 'trigger' } as const;

/** 假 ViewModel 屬性：計數寫入與觸發（Q3 規則②：舞台控制器不得寫入）。 */
class SpyProp {
  writes = 0;
  fires = 0;
  private v: number | boolean;
  constructor(
    readonly name: string,
    initial: number | boolean,
    private readonly log: [string, number | boolean][] = [],
  ) {
    this.v = initial;
  }
  get value(): number | boolean {
    return this.v;
  }
  set value(x: number | boolean) {
    this.writes += 1;
    this.log.push([this.name, x]);
    this.v = x;
  }
  trigger(): void {
    this.fires += 1;
  }
}

/** 最小合法組合：基本 17 槽加 9 張臉部線稿。 */
const BASE_SLOTS = [...SLOT_NAMES, ...FACE_LINE_SLOT_NAMES];

interface FakeOptions {
  readonly loadError?: boolean;
  readonly coreAnimIndex?: number;
  /** 省略這些名稱的 ViewModel 屬性（模擬 .riv 缺屬性，契約不符）。 */
  readonly omitInputs?: readonly string[];
  /** 不綁定 viewModelInstance（autoBind 失敗）。 */
  readonly noViewModel?: boolean;
  readonly artboard?: string;
  readonly stateMachines?: readonly string[];
  /** `.riv` 只請求這些槽位（預設最小合法組合 26 槽）。 */
  readonly requestSlots?: readonly string[];
  /** 第幾次解碼起失敗。 */
  readonly decodeFailsFrom?: number;
  /** 第幾次換圖時拋錯（從 0 起算）。 */
  readonly setFailsAt?: number;
}

function fake(opt: FakeOptions = {}) {
  const unrefs: number[] = [];
  let decoded = 0;
  let sets = 0;
  /** 各槽目前顯示第幾張解碼的影像。 */
  const showing = new Map<string, number>();
  let cleanups = 0;
  /** 全部屬性的寫入順序（#292）。 */
  const log: [string, number | boolean][] = [];
  const specs = CAT_MAIN_VM_PROPERTIES.filter((s) => !(opt.omitInputs ?? []).includes(s.name));
  const inputs = specs.map((s) => new SpyProp(s.name, s.name === 'coreAnimIndex' ? (opt.coreAnimIndex ?? 0) : s.type === 'Boolean' ? false : 0, log));
  const find = (path: string): SpyProp | null => inputs.find((p) => p.name === path) ?? null;
  const vm: ViewModelInstanceLike = {
    viewModelName: 'CatMainVM',
    properties: specs.map((s) => ({ name: s.name, type: RUNTIME_TYPE[s.type] })),
    number: (p) => find(p) as { value: number } | null,
    boolean: (p) => find(p) as { value: boolean } | null,
    trigger: (p) => find(p),
  };
  const runtime: RiveRuntimeFacade = {
    packageName: 'fake-rive',
    version: '0.0.0-fake',
    async decodeImage() {
      if (decoded >= (opt.decodeFailsFrom ?? Infinity)) throw new Error('decode');
      const id = decoded++;
      return { id, unref: () => void unrefs.push(id) };
    },
    createRive(params: RiveCreateParams): RiveInstanceLike {
      const inst: RiveInstanceLike = {
        activeArtboard: opt.artboard ?? 'ShinuanCatRoot',
        stateMachineNames: [...(opt.stateMachines ?? ['CatMainSM'])],
        viewModelInstance: opt.noViewModel ? null : vm,
        cleanup: () => void (cleanups += 1),
      };
      setTimeout(() => {
        if (opt.loadError) {
          params.onLoadError(new Error('fake load error'));
          return;
        }
        for (const name of opt.requestSlots ?? BASE_SLOTS) params.assetLoader({ name, isImage: true, setRenderImage: (image) => {
          if (sets++ === opt.setFailsAt) throw new Error('set');
          showing.set(name, (image as { id: number }).id);
        } }, new Uint8Array());
        params.onLoad();
      }, 0);
      return inst;
    },
  };
  return { runtime, inputs, log, unrefs, showing, get decoded() { return decoded; }, get cleanups() { return cleanups; } };
}

const allSlots = BASE_SLOTS.map((slot) => ({ slot, pngBytes: TRANSPARENT_1X1_PNG, origin: `test/${slot}` }));
const rivOk = async (): Promise<Uint8Array> => new Uint8Array([1, 2, 3]);
const newStats = (): StageStats => ({ created: 0, disposed: 0, failed: 0 });

describe('mountCatStage', () => {
  it('成功：26 槽 loaded、契約通過、預設 idle；全程未寫入任何 Input；dispose 冪等並釋放資源', async () => {
    const f = fake();
    const stats = newStats();
    const stage = await mountCatStage({ canvas: {}, loadRivBytes: rivOk, slots: allSlots, runtime: f.runtime, stats });
    expect(stage.slotsAllLoaded).toBe(true);
    expect(stage.loadedSlotCount).toBe(26);
    expect(stage.contractOk).toBe(true);
    expect(stage.idleCheck()).toEqual({ coreAnimIndex: 0, isIdle: true });
    expect(stage.readInputs()['blinkTrigger']).toBeNull();
    expect(stats).toEqual({ created: 1, disposed: 0, failed: 0 });
    expect(liveStageCount(stats)).toBe(1);
    expect(f.inputs.reduce((n, i) => n + i.writes + i.fires, 0)).toBe(0);
    stage.dispose();
    stage.dispose();
    expect(stage.disposed).toBe(true);
    expect(stats).toEqual({ created: 1, disposed: 1, failed: 0 });
    expect(liveStageCount(stats)).toBe(0);
    expect(f.cleanups).toBe(1);
    expect(f.unrefs.length).toBe(f.decoded);
    expect(stage.readInputs()).toEqual({});
  });

  it('SHINUAN-FIX-349：掛載時寫入體型，動作寫入不清除；換貓後不殘留', async () => {
    const f = fake();
    const opts = { canvas: {}, loadRivBytes: rivOk, slots: allSlots, runtime: f.runtime, stats: newStats() };
    const short = await mountCatStage({ ...opts, bodyShapeIndex: 1 });
    expect(short.readInputs()).toMatchObject({ bodyShapeIndex: 1 });
    const zeros = Object.fromEntries(CAT_MAIN_VM_PROPERTIES.map((p) => [p.name, p.type === 'Number' ? 0 : false]));
    short.applyAction({ ...zeros, coreAnimIndex: 2 } as unknown as Parameters<typeof short.applyAction>[0]);
    expect(short.readInputs()).toMatchObject({ coreAnimIndex: 2, bodyShapeIndex: 1 });
    short.applyPose({ coreAnimIndex: 6, localMotionIndex: 0, isSleeping: false, tailStateIndex: 0, eyelidExprIndex: 0, mouthExprIndex: 0 });
    expect(short.readInputs()).toMatchObject({ coreAnimIndex: 6, bodyShapeIndex: 1 });
    short.dispose();
    // 同一組假屬性模擬最壞情況：即使值殘留，下一隻貓掛載時也會寫回 0
    const normal = await mountCatStage({ ...opts, bodyShapeIndex: 0 });
    expect(normal.readInputs()).toMatchObject({ bodyShapeIndex: 0 });
    normal.dispose();
  });

  it('追視只寫入兩個視線欄位，不重送姿勢或觸發眨眼，釋放後停止寫入', async () => {
    const f = fake();
    const stage = await mountCatStage({ canvas: {}, loadRivBytes: rivOk, slots: allSlots, runtime: f.runtime, stats: newStats() });
    for (let i = 0; i < 80; i++) stage.setGaze(i / 100, -0.25);
    expect(stage.readInputs()).toMatchObject({ lookX: 0.79, lookY: -0.25 });
    stage.dispose();
    stage.setGaze(0, 0);
    for (const prop of f.inputs) {
      expect(prop.writes, prop.name).toBe(['lookX', 'lookY'].includes(prop.name) ? 80 : 0);
      expect(prop.fires, prop.name).toBe(0);
    }
  });

  it('預設狀態非 idle 時如實回報（不寫入修正）', async () => {
    const f = fake({ coreAnimIndex: 3 });
    const stage = await mountCatStage({ canvas: {}, loadRivBytes: rivOk, slots: allSlots, runtime: f.runtime, stats: newStats() });
    expect(stage.idleCheck()).toEqual({ coreAnimIndex: 3, isIdle: false });
    expect(f.inputs.reduce((n, i) => n + i.writes + i.fires, 0)).toBe(0);
    stage.dispose();
  });

  it('.riv 讀取失敗：StageError(riv-fetch)，未建立 Rive 實例', async () => {
    const f = fake();
    const stats = newStats();
    const err = await mountCatStage({
      canvas: {},
      loadRivBytes: async () => {
        throw new Error('HTTP 404');
      },
      slots: allSlots,
      runtime: f.runtime,
      stats,
    }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StageError);
    expect((err as StageError).phase).toBe('riv-fetch');
    expect((err as StageError).message).toContain('HTTP 404');
    expect(stats).toEqual({ created: 0, disposed: 0, failed: 1 });
    expect(f.decoded).toBe(0);
  });

  it('Rive 載入失敗：StageError(rive-load)，Rive 實例 cleanup 且已解碼影像全部 unref', async () => {
    const f = fake({ loadError: true });
    const stats = newStats();
    const err = await mountCatStage({ canvas: {}, loadRivBytes: rivOk, slots: allSlots, runtime: f.runtime, stats }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StageError);
    expect((err as StageError).phase).toBe('rive-load');
    expect(stats).toEqual({ created: 0, disposed: 0, failed: 1 });
    expect(f.cleanups).toBe(1);
    expect(f.decoded).toBe(26);
    expect(f.unrefs.length).toBe(26);
  });

  it.each([...FACE_LINE_SLOT_NAMES])('缺臉部線稿 %s：StageError(rive-load)，解碼前就拒絕，不建立 Rive 實例', async (missing) => {
    const f = fake();
    const stats = newStats();
    const slots = allSlots.filter((s) => s.slot !== missing);
    const err = await mountCatStage({ canvas: {}, loadRivBytes: rivOk, slots, runtime: f.runtime, stats }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StageError);
    expect((err as StageError).phase).toBe('rive-load');
    expect((err as StageError).message).toContain(missing);
    expect(stats).toEqual({ created: 0, disposed: 0, failed: 1 });
    expect(f.decoded).toBe(0);
  });

  it('槽位注入未全數 loaded（缺圖）：StageError(slot-injection) 並 dispose', async () => {
    const f = fake();
    const stats = newStats();
    const err = await mountCatStage({ canvas: {}, loadRivBytes: rivOk, slots: allSlots.slice(1), runtime: f.runtime, stats }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StageError);
    expect((err as StageError).phase).toBe('slot-injection');
    expect((err as StageError).message).toContain('25/26');
    expect((err as StageError).message).toContain('slot_head=missing');
    expect(stats).toEqual({ created: 1, disposed: 1, failed: 1 });
    expect(f.cleanups).toBe(1);
    expect(f.unrefs.length).toBe(f.decoded);
  });

  it('槽位 PNG 損毀：StageError(slot-injection) 並 dispose', async () => {
    const f = fake();
    const stats = newStats();
    const bad = allSlots.map((s) => (s.slot === 'slot_tail' ? { ...s, pngBytes: new Uint8Array([1, 2, 3, 4]) } : s));
    const err = await mountCatStage({ canvas: {}, loadRivBytes: rivOk, slots: bad, runtime: f.runtime, stats }).catch((e: unknown) => e);
    expect((err as StageError).phase).toBe('slot-injection');
    expect((err as StageError).message).toContain('slot_tail=error');
    expect(liveStageCount(stats)).toBe(0);
    expect(f.unrefs.length).toBe(f.decoded);
  });

  it.each([
    ['缺少契約 ViewModel 屬性', { omitInputs: ['blinkTrigger'] }, 'blinkTrigger'],
    ['autoBind 未取得 ViewModelInstance', { noViewModel: true }, 'autoBind 未取得 ViewModelInstance'],
    ['Artboard 名稱不符', { artboard: 'WrongArtboard' }, 'Artboard 名稱不符'],
    ['找不到 State Machine', { stateMachines: ['OtherSM'] }, '找不到 State Machine'],
  ] as const)('Rive 契約失敗（%s）：StageError(contract) 並 dispose，不進入 ready', async (_label, opt, expectedText) => {
    const f = fake(opt);
    const stats = newStats();
    const err = await mountCatStage({ canvas: {}, loadRivBytes: rivOk, slots: allSlots, runtime: f.runtime, stats }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(StageError);
    expect((err as StageError).phase).toBe('contract');
    expect((err as StageError).message).toContain(expectedText);
    expect(stats).toEqual({ created: 1, disposed: 1, failed: 1 });
    expect(liveStageCount(stats)).toBe(0);
    expect(f.cleanups).toBe(1);
    expect(f.unrefs.length).toBe(f.decoded);
    expect(f.inputs.reduce((n, i) => n + i.writes + i.fires, 0)).toBe(0);
  });

  it('診斷面板之 Rive 控制方式文字（Q3 規則③）', () => {
    expect(RIVE_CONTROL_MODE_LABEL).toBe('ViewModel Data Binding（ADR-004 第 2a 單）');
  });
});

describe('生命動畫（setMotionMode／tickMotion）', () => {
  const ZERO_PATCH = Object.fromEntries(
    CAT_MAIN_VM_PROPERTIES.map((p) => [p.name, p.type === 'Boolean' ? false : p.type === 'Trigger' ? false : 0]),
  ) as unknown as Parameters<Awaited<ReturnType<typeof mountCatStage>>['applyAction']>[0];
  const mount = async (opt: FakeOptions = {}) => {
    const f = fake(opt);
    const stage = await mountCatStage({ canvas: {}, loadRivBytes: rivOk, slots: allSlots, runtime: f.runtime, stats: newStats() });
    const prop = (name: string) => f.inputs.find((p) => p.name === name)!;
    return { f, stage, prop };
  };

  it('applyAction 帶 coreAnimIndex／isSleeping 時（中性表情）以 deriveExpressionIndices 寫入表情編號，尾巴取自 patch', async () => {
    const { stage, prop } = await mount();
    stage.applyAction({ ...ZERO_PATCH, coreAnimIndex: 3, isSleeping: true, tailStateIndex: 6 });
    const expr = deriveExpressionIndices(3, true, false);
    expect(prop('eyelidExprIndex').value).toBe(expr.eyelidExprIndex);
    expect(prop('mouthExprIndex').value).toBe(expr.mouthExprIndex);
    expect(prop('tailStateIndex').value).toBe(6);
    stage.dispose();
  });

  it('摸頭 patch：尾巴維持 TOUCH_REACTIONS.head，表情取 patch，tickMotion 不寫入', async () => {
    const { f, stage, prop } = await mount();
    stage.setMotionMode(true, false);
    stage.applyAction({ ...ZERO_PATCH, coreAnimIndex: 5, eyelidExprIndex: 1, ...TOUCH_REACTIONS.head });
    expect(prop('tailStateIndex').value).toBe(TOUCH_REACTIONS.head.tailStateIndex);
    expect(prop('eyelidExprIndex').value).toBe(1);
    for (let i = 0; i < 60; i++) stage.tickMotion(50); // 歪頭平滑到位（#291）
    const total = () => f.inputs.reduce((n, i) => n + i.writes + i.fires, 0);
    const before = total();
    for (let i = 0; i < 200; i++) stage.tickMotion(50);
    expect(total()).toBe(before);
    stage.dispose();
  });

  it('#338 applyPose：姿勢數值照寫；生命動畫不蓋掉指定尾巴；之後的動作不殘留局部動作', async () => {
    const { stage, prop } = await mount();
    stage.setMotionMode(true, false);
    const pose = { coreAnimIndex: 2, localMotionIndex: 5, isSleeping: false, tailStateIndex: 3, eyelidExprIndex: 1, mouthExprIndex: 2 };
    stage.applyPose(pose);
    for (const [k, v] of Object.entries(pose)) expect(prop(k).value).toBe(v);
    for (let i = 0; i < 40; i++) stage.tickMotion(50);
    expect(prop('tailStateIndex').value).toBe(3);
    stage.applyAction({ ...ZERO_PATCH });
    expect([prop('coreAnimIndex').value, prop('localMotionIndex').value, prop('tailStateIndex').value]).toEqual([0, 0, 0]);
    stage.dispose();
  });

  it('#188：未呼叫 setHealthCritical 時 isHealthCritical 維持 false；進入危急即寫入並重推表情，恢復後回中性', async () => {
    const { stage, prop } = await mount();
    stage.applyAction({ ...ZERO_PATCH, coreAnimIndex: 0 });
    expect(prop('isHealthCritical').value).toBe(false);
    stage.setHealthCritical(true);
    const e = deriveExpressionIndices(0, false, true);
    expect(prop('isHealthCritical').value).toBe(true);
    expect(prop('eyelidExprIndex').value).toBe(e.eyelidExprIndex);
    expect(prop('mouthExprIndex').value).toBe(e.mouthExprIndex);
    stage.setHealthCritical(false);
    expect(prop('isHealthCritical').value).toBe(false);
    expect(prop('eyelidExprIndex').value).toBe(0);
    expect(prop('mouthExprIndex').value).toBe(0);
    stage.dispose();
  });

  it('#188：危急時睡覺／摸摸／吃飯／哈氣一律以 deriveExpressionIndices 推導（patch 自帶表情不再略過推導），旗標不被 patch 覆寫', async () => {
    const { stage, prop } = await mount();
    stage.setHealthCritical(true);
    const check = (core: number, sleeping: boolean, signals: { hissing?: boolean } = {}) => {
      const e = deriveExpressionIndices(core, sleeping, true, signals);
      expect(prop('eyelidExprIndex').value).toBe(e.eyelidExprIndex);
      expect(prop('mouthExprIndex').value).toBe(e.mouthExprIndex);
      expect(prop('isHealthCritical').value).toBe(true);
    };
    stage.applyAction({ ...ZERO_PATCH, coreAnimIndex: 3, isSleeping: true, eyelidExprIndex: 2, tailStateIndex: 6 });
    check(3, true);
    stage.applyAction({ ...ZERO_PATCH, coreAnimIndex: 5, eyelidExprIndex: 1, ...TOUCH_REACTIONS.head });
    check(5, false);
    stage.applyAction({ ...ZERO_PATCH, coreAnimIndex: 4, mouthExprIndex: 2, tailStateIndex: 3 });
    check(4, false);
    const hiss = deriveExpressionIndices(0, false, false, { hissing: true });
    stage.applyAction({ ...ZERO_PATCH, coreAnimIndex: 0, tailStateIndex: 4, eyelidExprIndex: hiss.eyelidExprIndex, mouthExprIndex: hiss.mouthExprIndex });
    check(0, false, { hissing: true });
    stage.dispose();
  });

  it('N3：setHealthCritical 屬性寫入拋例外時不更新本地旗標（之後同值仍會重試）', async () => {
    const { stage, prop } = await mount();
    const p = prop('isHealthCritical') as unknown as SpyProp;
    let fail = true;
    let stored: number | boolean = false;
    Object.defineProperty(p, 'value', {
      get: () => stored,
      set: (x: number | boolean) => {
        if (fail) throw new Error('prop boom');
        stored = x;
      },
    });
    expect(() => stage.setHealthCritical(true)).toThrow();
    expect(prop('eyelidExprIndex').value).not.toBe(deriveExpressionIndices(0, false, true).eyelidExprIndex);
    fail = false;
    stage.setHealthCritical(true);
    expect(stored).toBe(true);
    expect(prop('eyelidExprIndex').value).toBe(deriveExpressionIndices(0, false, true).eyelidExprIndex);
    stage.dispose();
  });

  it('N4：改變 coreAnim 卻未帶 mouthExprIndex 時，先前的哈氣不再沿用', async () => {
    const { stage, prop } = await mount();
    const hiss = deriveExpressionIndices(0, false, false, { hissing: true });
    stage.applyAction({ ...ZERO_PATCH, coreAnimIndex: 0, tailStateIndex: 4, eyelidExprIndex: hiss.eyelidExprIndex, mouthExprIndex: hiss.mouthExprIndex });
    expect(prop('mouthExprIndex').value).toBe(hiss.mouthExprIndex);
    stage.applyAction({ ...ZERO_PATCH, coreAnimIndex: 5 });
    const e = deriveExpressionIndices(5, false, false);
    expect(prop('eyelidExprIndex').value).toBe(e.eyelidExprIndex);
    expect(prop('mouthExprIndex').value).toBe(e.mouthExprIndex);
    stage.dispose();
  });

  it('N4：翻肚進行中 setHealthCritical 只寫屬性、不覆寫翻肚表情；翻肚結束後的下一次推導才套用', async () => {
    const { stage, prop } = await mount();
    stage.applyAction({ ...ZERO_PATCH, localMotionIndex: 5, eyelidExprIndex: 1, tailStateIndex: 1 });
    stage.setHealthCritical(true);
    expect(prop('isHealthCritical').value).toBe(true);
    expect(prop('eyelidExprIndex').value).toBe(1);
    stage.applyAction({ ...ZERO_PATCH, coreAnimIndex: 0, localMotionIndex: 0 });
    const e = deriveExpressionIndices(0, false, true);
    expect(prop('eyelidExprIndex').value).toBe(e.eyelidExprIndex);
    expect(prop('mouthExprIndex').value).toBe(e.mouthExprIndex);
    stage.dispose();
  });

  it('翻肚 patch：eyelid 與 tail 不被覆寫，tickMotion 不寫入', async () => {
    const { f, stage, prop } = await mount();
    stage.setMotionMode(true, false);
    stage.applyAction({ ...ZERO_PATCH, localMotionIndex: 5, eyelidExprIndex: 1, tailStateIndex: 1 });
    expect(prop('eyelidExprIndex').value).toBe(1);
    expect(prop('tailStateIndex').value).toBe(1);
    const total = () => f.inputs.reduce((n, i) => n + i.writes + i.fires, 0);
    const before = total();
    for (let i = 0; i < 200; i++) stage.tickMotion(50);
    expect(total()).toBe(before);
    stage.dispose();
  });

  it('AUTONOMOUS 類 patch（core 1、lookX 0.3、turnDir 0.7、tail 1）值不被歸零', async () => {
    const { stage, prop } = await mount();
    stage.setMotionMode(true, false);
    stage.applyAction({ ...ZERO_PATCH, coreAnimIndex: 1, lookX: 0.3, turnDir: 0.7, tailStateIndex: 1 });
    expect(prop('lookX').value).toBe(0.3);
    expect(prop('turnDir').value).toBe(0); // 轉身從目前角度平滑轉過去（#291）
    expect(prop('tailStateIndex').value).toBe(1);
    stage.tickMotion(50);
    expect(prop('turnDir').value).toBeGreaterThan(0);
    expect(prop('turnDir').value).toBeLessThan(0.2);
    for (let i = 0; i < 200; i++) stage.tickMotion(50);
    expect(prop('lookX').value).toBe(0.3);
    expect(prop('turnDir').value).toBe(0.7);
    expect(prop('tailStateIndex').value).toBe(1);
    stage.dispose();
  });

  it('#291：走路轉身與歪頭平滑，停下後平滑回正；跳躍直接翻面；減少動態立即到位', async () => {
    const { stage, prop } = await mount();
    const turn = (): number => prop('turnDir').value as number;
    const pose = (coreAnimIndex: number, localMotionIndex = 0) => ({
      coreAnimIndex, localMotionIndex, isSleeping: false, tailStateIndex: 0, eyelidExprIndex: 0, mouthExprIndex: 0,
    });
    const ticks = (n: number): void => {
      for (let i = 0; i < n; i++) stage.tickMotion(50);
    };
    stage.setMotionMode(true, false);
    stage.applyPose(pose(1));
    stage.setTurn(-0.8);
    ticks(1);
    expect(turn()).toBeLessThan(0);
    expect(turn()).toBeGreaterThan(-0.2);
    ticks(40);
    expect(turn()).toBe(-0.8);
    stage.applyPose(pose(0));
    expect(turn()).toBe(-0.8);
    ticks(1);
    expect(turn()).toBeGreaterThan(-0.8);
    ticks(25);
    expect(turn()).toBeCloseTo(0, 1);
    for (const [local, value] of [[2, 0.8], [3, 1], [4, 0.8]] as const) {
      stage.applyPose(pose(0, local));
      stage.setTurn(value);
      expect(turn()).toBe(value);
    }
    stage.applyPose(pose(0));
    expect(turn()).toBe(0);
    stage.applyAction({ ...ZERO_PATCH, coreAnimIndex: 5, petTilt: 0.5 });
    expect(prop('petTilt').value).toBe(0);
    ticks(60);
    expect(prop('petTilt').value).toBe(0.5);
    stage.setMotionMode(true, true);
    stage.applyAction({ ...ZERO_PATCH });
    expect(prop('petTilt').value).toBe(0);
    stage.dispose();
  });

  it('純待機 patch 後 tickMotion 仍會寫入與眨眼', async () => {
    const { stage, prop } = await mount();
    stage.setMotionMode(true, false);
    stage.applyAction({ ...ZERO_PATCH });
    for (let i = 0; i < 200; i++) stage.tickMotion(50);
    expect(prop('blinkTrigger').fires).toBeGreaterThanOrEqual(1);
    expect(prop('lookX').writes + prop('turnDir').writes).toBeGreaterThan(0);
    stage.dispose();
  });

  it('動作狀態下 setMotionMode(false) 不覆寫動作值；純待機生命動畫寫過後則回靜止 frame', async () => {
    const a = await mount();
    a.stage.setMotionMode(true, false);
    a.stage.applyAction({ ...ZERO_PATCH, coreAnimIndex: 1, lookX: 0.3, turnDir: 0.7, tailStateIndex: 1 });
    a.stage.setMotionMode(false, false);
    expect(a.prop('lookX').value).toBe(0.3);
    expect(a.prop('tailStateIndex').value).toBe(1);
    a.stage.dispose();
    const b = await mount();
    b.stage.setMotionMode(true, false);
    for (let i = 0; i < 200; i++) b.stage.tickMotion(50);
    b.stage.setMotionMode(false, false);
    expect(b.prop('lookX').value).toBe(0);
    expect(b.prop('turnDir').value).toBe(0);
    expect(b.prop('tailStateIndex').value).toBe(0);
    b.stage.dispose();
  });

  it('前景 idle：tickMotion 推進後觸發眨眼並寫入視線欄位', async () => {
    const { stage, prop } = await mount();
    stage.setMotionMode(true, false);
    for (let i = 0; i < 200; i++) stage.tickMotion(50);
    expect(prop('blinkTrigger').fires).toBeGreaterThanOrEqual(1);
    expect(prop('lookX').writes + prop('turnDir').writes).toBeGreaterThan(0);
    stage.dispose();
  });

  it('setMotionMode(false) 後 tickMotion 不再寫入也不再眨眼', async () => {
    const { f, stage, prop } = await mount();
    stage.setMotionMode(true, false);
    for (let i = 0; i < 100; i++) stage.tickMotion(50);
    stage.setMotionMode(false, false);
    const total = () => f.inputs.reduce((n, i) => n + i.writes + i.fires, 0);
    const before = total();
    for (let i = 0; i < 400; i++) stage.tickMotion(50);
    expect(total()).toBe(before);
    expect(prop('tailStateIndex').value).toBe(0);
    stage.dispose();
  });

  it('reduced 模式只眨眼，不轉頭、不寫視線', async () => {
    const { stage, prop } = await mount();
    stage.setMotionMode(true, true);
    for (let i = 0; i < 40; i++) stage.tickMotion(250);
    expect(prop('blinkTrigger').fires).toBeGreaterThanOrEqual(1);
    expect(prop('turnDir').value).toBe(0);
    expect(prop('lookX').value).toBe(0);
    stage.dispose();
  });

  it('釋放後 setMotionMode／tickMotion 無副作用', async () => {
    const { f, stage } = await mount();
    stage.dispose();
    stage.setMotionMode(true, false);
    stage.tickMotion(100);
    expect(f.inputs.reduce((n, i) => n + i.writes + i.fires, 0)).toBe(0);
  });

  it('數值屬性 setter 丟錯時，applyAction 與 tickMotion 皆轉為 StageError(contract)', async () => {
    const breakSetter = (target: object) =>
      Object.defineProperty(target, 'value', { configurable: true, get: () => 0, set: () => { throw new Error('boom'); } });
    const a = await mount();
    breakSetter(a.prop('eyelidExprIndex'));
    let e1: unknown;
    try { a.stage.applyAction({ ...ZERO_PATCH, coreAnimIndex: 3, isSleeping: true }); } catch (e) { e1 = e; }
    expect(e1).toBeInstanceOf(StageError);
    expect((e1 as StageError).phase).toBe('contract');
    a.stage.dispose();
    const b = await mount();
    breakSetter(b.prop('lookX'));
    breakSetter(b.prop('turnDir'));
    let e2: unknown;
    try {
      b.stage.setMotionMode(true, false);
      for (let i = 0; i < 400; i++) b.stage.tickMotion(50);
    } catch (e) { e2 = e; }
    expect(e2).toBeInstanceOf(StageError);
    expect((e2 as StageError).phase).toBe('contract');
    b.stage.dispose();
  });

  it('寫入失敗拋 StageError(contract)', async () => {
    const { stage } = await mount({ omitInputs: [] });
    const bad = await mount();
    // 以拋錯的 trigger 模擬寫入失敗
    const trig = bad.prop('blinkTrigger');
    trig.trigger = () => {
      throw new Error('boom');
    };
    bad.stage.setMotionMode(true, true);
    let err: unknown;
    try {
      for (let i = 0; i < 40; i++) bad.stage.tickMotion(250);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(StageError);
    expect((err as StageError).phase).toBe('contract');
    stage.dispose();
    bad.stage.dispose();
  });
});

describe('#292 側走寫入', () => {
  const ZERO_PATCH = Object.fromEntries(
    CAT_MAIN_VM_PROPERTIES.map((p) => [p.name, p.type === 'Number' ? 0 : false]),
  ) as unknown as Parameters<Awaited<ReturnType<typeof mountCatStage>>['applyAction']>[0];
  const pose = (coreAnimIndex: number, localMotionIndex = 0, tailStateIndex = 0) => ({
    coreAnimIndex, localMotionIndex, isSleeping: false, tailStateIndex, eyelidExprIndex: 0, mouthExprIndex: 0,
  });
  const view = (localMotionIndex: 0 | 6 | 8 | 9 | 10, turnDir: -1 | 0 | 1, sideWalkSpeed = 1) => ({ localMotionIndex, turnDir, sideWalkSpeed });
  const MOTION = ['turnDir', 'coreAnimIndex', 'localMotionIndex'];
  const setup = async () => {
    const f = fake();
    const stage = await mountCatStage({ canvas: {}, loadRivBytes: rivOk, slots: allSlots, runtime: f.runtime, stats: newStats() });
    const num = (name: string) => f.inputs.find((p) => p.name === name)!.value;
    const state = () => MOTION.slice(1).concat('turnDir').map(num);
    const motion = () => f.log.filter(([n]) => MOTION.includes(n));
    const blinks = () => f.inputs.reduce((n, p) => n + p.fires, 0);
    const ticks = (n: number) => {
      for (let i = 0; i < n; i++) stage.tickMotion(50);
    };
    stage.setMotionMode(true, false);
    f.log.length = 0;
    return { f, stage, num, state, motion, blinks, ticks };
  };

  it('轉身前先寫朝向；側面期間 core 為 0，走路回覆與視線不蓋掉側面動作', async () => {
    const { f, stage, num, state, motion, ticks } = await setup();
    stage.applyPose(pose(1));
    stage.setGaze(0.5, 0.5);
    f.log.length = 0;
    stage.setSideWalk(view(6, -1));
    expect(motion()).toEqual([['turnDir', -1], ['coreAnimIndex', 0], ['localMotionIndex', 6]]);
    expect([num('lookX'), num('lookY')]).toEqual([0, 0]);
    for (const local of [8, 9, 10] as const) {
      stage.setSideWalk(view(local, -1, 1.2));
      f.log.length = 0;
      stage.applyPose(pose(1, 0, 2));
      stage.setTurn(0.8);
      stage.setGaze(0.5, 0.5);
      ticks(40);
      expect(motion()).toEqual([]);
      expect(state()).toEqual([0, local, -1]);
      expect([num('lookX'), num('sideWalkSpeed'), num('tailStateIndex')]).toEqual([0, 1.2, 2]);
      expect(stage.sideWalk).toEqual(view(local, -1, 1.2));
    }
    stage.dispose();
  });

  it('離開側面以最新姿勢重寫動作，且先換動作再歸零朝向', async () => {
    const { f, stage, num, motion } = await setup();
    stage.applyPose(pose(1));
    stage.setSideWalk(view(9, 1, 1.4));
    stage.applyPose(pose(6));
    stage.applyPose(pose(2, 5));
    f.log.length = 0;
    stage.setSideWalk(null);
    expect(motion()).toEqual([['localMotionIndex', 5], ['coreAnimIndex', 2], ['turnDir', 0]]);
    expect(num('sideWalkSpeed')).toBe(1);
    expect(stage.sideWalk).toBeNull();
    // 值與側走最後一格相同也要補寫
    stage.applyPose(pose(0));
    stage.setSideWalk(view(0, 0));
    f.log.length = 0;
    stage.setSideWalk(null);
    expect(motion()).toEqual([['localMotionIndex', 0], ['coreAnimIndex', 0]]);
    stage.dispose();
  });

  it('轉身取消：立即回正面動作 0，朝向後寫', async () => {
    const { f, stage, state, motion } = await setup();
    stage.applyPose(pose(1));
    stage.setSideWalk(view(6, 1));
    f.log.length = 0;
    stage.setSideWalk(view(0, 0));
    expect(motion()).toEqual([['coreAnimIndex', 0], ['localMotionIndex', 0], ['turnDir', 0]]);
    stage.setSideWalk(null);
    expect(state()).toEqual([1, 0, 0]);
    stage.dispose();
  });

  it.each([
    ['摸摸', { coreAnimIndex: 5 }, [5, 0, 0]],
    ['哈氣', { mouthExprIndex: 4 }, [0, 0, 0]],
    ['睡覺', { coreAnimIndex: 3, isSleeping: true }, [3, 0, 0]],
    ['翻肚', { localMotionIndex: 1 }, [0, 1, 0]],
  ])('側走中%s：立即離開側面；之後的 null 與遲到的側走都不蓋掉新動作', async (_name, patch, expected) => {
    const { f, stage, num, state } = await setup();
    stage.applyPose(pose(1));
    stage.setSideWalk(view(8, -1, 1.3));
    stage.applyAction({ ...ZERO_PATCH, ...patch });
    expect(state()).toEqual(expected);
    expect(stage.sideWalk).toBeNull();
    f.log.length = 0;
    stage.setSideWalk(null);
    stage.setSideWalk(view(8, 1));
    expect(f.log).toEqual([]);
    expect(stage.sideWalk).toBeNull();
    stage.applyPose(pose(1));
    stage.setSideWalk(view(8, 1));
    expect([...state(), num('sideWalkSpeed')]).toEqual([0, 8, 1, 1]);
    stage.dispose();
  });

  it('側走中套用睡姿：立即離開側面', async () => {
    const { stage, state } = await setup();
    stage.applyPose(pose(1));
    stage.setSideWalk(view(8, -1));
    stage.applyPose({ ...pose(3), isSleeping: true });
    expect(state()).toEqual([3, 0, 0]);
    expect(stage.sideWalk).toBeNull();
    stage.dispose();
  });

  it('側走中不播生命動畫，危急與前後景切換不動到動作；離開後恢復', async () => {
    const { f, stage, state, blinks, ticks } = await setup();
    stage.applyPose(pose(0));
    ticks(200);
    stage.setSideWalk(view(8, 1));
    const before = blinks();
    stage.setHealthCritical(true);
    stage.setMotionMode(false, false);
    stage.setMotionMode(true, false);
    f.log.length = 0;
    ticks(400);
    expect(blinks()).toBe(before);
    expect(f.log).toEqual([]);
    expect(state()).toEqual([0, 8, 1]);
    stage.setSideWalk(null);
    ticks(400);
    expect(blinks()).toBeGreaterThan(before);
    stage.dispose();
  });

  it('tailStateIndex 回報畫面目前的尾巴狀態，含待機時的甩尾', async () => {
    const { stage, num, ticks } = await setup();
    stage.applyPose(pose(0));
    const seen = new Set<number>();
    for (let i = 0; i < 400; i++) {
      ticks(5);
      expect(stage.tailStateIndex).toBe(num('tailStateIndex'));
      seen.add(stage.tailStateIndex);
    }
    expect([...seen].sort()).toEqual([0, 3]);
    stage.dispose();
  });

  it('速度不合法時改寫安全值，同值不重寫；釋放後不寫入', async () => {
    const { f, stage, num } = await setup();
    stage.setSideWalk(view(8, 1, Number.NaN));
    expect(num('sideWalkSpeed')).toBe(1);
    stage.setSideWalk(view(8, 1, 1.25));
    f.log.length = 0;
    stage.setSideWalk(view(8, 1, 1.25));
    stage.dispose();
    stage.setSideWalk(view(9, 1));
    expect(f.log).toEqual([]);
  });
});

describe('replaceSlots（執行中換圖）', () => {
  const NEXT = ['slot_body_torso', 'slot_leg_L'] as const;
  const next = NEXT.map((slot) => ({ slot, pngBytes: TRANSPARENT_1X1_PNG, origin: 'level' }));
  const open = async (opt: FakeOptions = {}) => {
    const f = fake(opt);
    const stats = newStats();
    const stage = await mountCatStage({ canvas: {}, loadRivBytes: rivOk, slots: allSlots, runtime: f.runtime, stats });
    return { f, stats, stage, first: new Map(f.showing) };
  };

  it('只換指定的槽、不重建舞台；下次取代與釋放時各影像剛好釋放一次', async () => {
    const { f, stats, stage, first } = await open();
    expect(await stage.replaceSlots(next)).toBe(true);
    expect([...f.showing].filter(([slot, id]) => first.get(slot) !== id).map(([slot]) => slot).sort()).toEqual([...NEXT].sort());
    expect(f.unrefs).toEqual([]);
    expect(await stage.replaceSlots(next)).toBe(true);
    expect(f.unrefs).toHaveLength(2);
    expect(stats).toEqual({ created: 1, disposed: 0, failed: 0 });
    stage.dispose();
    expect(new Set(f.unrefs).size).toBe(f.decoded);
    expect(f.unrefs).toHaveLength(f.decoded);
  });

  it.each([
    ['解碼失敗', { decodeFailsFrom: 27 }, 1],
    ['換到一半失敗', { setFailsAt: 27 }, 2],
  ])('%s：續顯示舊圖並釋放新圖', async (_n, opt, released) => {
    const { f, stage, first } = await open(opt);
    expect(await stage.replaceSlots(next)).toBe(false);
    expect(f.showing).toEqual(first);
    expect(f.unrefs).toHaveLength(released);
    stage.dispose();
    expect(f.unrefs).toHaveLength(f.decoded);
  });

  it('等級又變或舞台已釋放：不換圖並釋放新圖', async () => {
    const { f, stage, first } = await open();
    expect(await stage.replaceSlots(next, () => false)).toBe(false);
    const pending = stage.replaceSlots(next);
    stage.dispose();
    expect(await pending).toBe(false);
    expect(f.showing).toEqual(first);
    expect(f.unrefs).toHaveLength(f.decoded);
  });
});
