/**
 * Rive 舞台控制器（純 TypeScript，不 import react-native／@rive-app/react-native；Rive 工廠由呼叫端注入）。
 *
 * 流程（mountStage）：
 * 0. `preflight(rivBytes)`：先不帶圖片解析一次 `.riv`，失敗即停止，不註冊任何圖片；預檢檔案立即釋放（M-395-7）；
 * 1. 26、33 或 53 槽（{@link selectStageSlots}）各以 `loadImage(EncodedSlot（原生已寫好的 file:// 檔）, slotUniqueName(slot))` 建立槽位資產（形式由注入的工廠決定）；
 * 2. `fromBytes(rivBytes, {[slotUniqueName(slot)]: 槽位資產})` 建立 RiveFile（referencedAssets 項目格式由工廠轉換）；
 * 3. `defaultArtboardViewModelAsync` → `createDefaultInstanceAsync`，並核對 ViewModel 屬性符合 VM_PROPERTIES（R-3 契約）。
 * 全站最多 1 個實例：mount 新的之前必須先 dispose 舊的（mount 以佇列序列化）；失敗時釋放已建立資源並拋 StageError(phase)。
 * 本檔不呼叫任何螢幕方向 API。
 */

import { sha256Hex } from '@shinuan/cat-compositor';
import { LifeMotion, SmoothStance, deriveExpressionIndices, TOUCH_REACTIONS, type MotionFrame, type SideWalkView, type TouchRegion, sanitizeSideWalkSpeed } from '@shinuan/cat-rive-bridge';
import type { RiveValues } from '@shinuan/pet-session';
import type { EncodedSlot } from '../compose/kitten-compositor';
import { STAGE_TIMING, perfNow } from '../perf/stage-timing-runtime';
import {
  RIV_SHA256,
  RIV_SIZE,
  VM_PROPERTIES,
  hostNormalize,
  selectStageSlots,
  slotUniqueName,
  type StageInjectSlotName,
} from './contract';

export type StagePhase = 'riv-sha' | 'slot-injection' | 'rive-load' | 'contract';

export class StageError extends Error {
  readonly phase: StagePhase;
  override readonly cause?: unknown;
  constructor(phase: StagePhase, message: string, cause?: unknown) {
    super(message);
    this.name = 'StageError';
    this.phase = phase;
    this.cause = cause;
  }
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

// ---- 注入用的結構型別（真實 @rive-app/react-native 型別在 rive-factory.ts 結構相容地指派）----

export interface StageDisposable {
  dispose?: () => void;
}
export interface StageNumberProperty {
  getValueAsync(): Promise<number>;
  set(value: number): void;
}
export interface StageBooleanProperty {
  getValueAsync(): Promise<boolean>;
  set(value: boolean): void;
}
export interface StageInstance extends StageDisposable {
  triggerProperty?(path: string): { trigger(): void } | undefined;
  numberProperty(path: string): StageNumberProperty | undefined;
  booleanProperty(path: string): StageBooleanProperty | undefined;
}
export interface StageViewModel<I extends StageInstance> extends StageDisposable {
  getPropertiesAsync(): Promise<ReadonlyArray<{ readonly name: string; readonly type: unknown }>>;
  createDefaultInstanceAsync(): Promise<I | undefined>;
}
export interface StageFile<I extends StageInstance> {
  defaultArtboardViewModelAsync(): Promise<StageViewModel<I> | undefined>;
  dispose(): void;
}
export interface StageFactory<Img extends StageDisposable, F extends StageFile<I>, I extends StageInstance> {
  /** 建立單一槽位資產；uniqueName 為該槽在 .riv 中的 referenced asset 鍵值。 */
  loadImage(slot: EncodedSlot, uniqueName: string): Promise<Img>;
  /**
   * 不帶任何圖片解析 `.riv`（M-395-7）。套件的 fromBytes 會先註冊圖片才解析，解析失敗時不釋放已註冊的圖片，
   * 外層也拿不到 handle，因此須先以此確認檔案可解析。回傳的物件由呼叫端立即釋放。
   */
  preflight(bytes: ArrayBuffer): Promise<StageDisposable>;
  /** referencedAssets 以 uniqueName 為鍵；工廠負責轉成 Runtime 實際解析的項目格式。 */
  fromBytes(bytes: ArrayBuffer, referencedAssets: Record<string, Img>): Promise<F>;
}

export interface StageState {
  coreAnimIndex: number | null;
  isSleeping: boolean | null;
}
/** Track 3 表情屬性讀回（契約 §3.2）；屬性不存在或讀取失敗為 null。 */
export interface ExpressionState {
  eyelidExprIndex: number | null;
  mouthExprIndex: number | null;
}
export interface CoreAnimResult {
  requested: number;
  applied: number;
  readBack: number | null;
  rule: string | null;
}

export interface StageHandle<F, I> {
  readonly file: F;
  readonly instance: I;
  setMotionMode(foreground: boolean, reduced: boolean): void;
  tickMotion(ms: number): void;
  readState(): Promise<StageState>;
  /** 讀回 Track 3 `eyelidExprIndex`／`mouthExprIndex`（#183）。 */
  readExpression(): Promise<ExpressionState>;
  setCoreAnim(index: number, region?: TouchRegion): Promise<CoreAnimResult>;
  setSleeping(value: boolean): Promise<boolean | null>;
  /** 連戳尾巴哈氣：mouth 4、tail fast_whip 4、look／turn 0，生命動畫暫停；false 恢復。 */
  setHissing(value: boolean): Promise<boolean>;
  /** #188：由 Game Core `display.isHealthCritical` 推入的危急旗標；值改變即重新推導並寫入表情（不等動作切換）。 */
  setHealthCritical(value: boolean): Promise<boolean | null>;
  /** 套用沒互動時的姿勢（數值由 `@shinuan/pet-session` 算好，照寫）；null＝離開姿勢，回到站立。 */
  applyPose(rive: RiveValues | null): Promise<boolean>;
  /** 走動時的轉身值；套用下一個姿勢或開始互動時歸零。 */
  setTurn(turnDir: number): Promise<boolean>;
  /**
   * 側走（#292）：期間 `coreAnimIndex` 寫 0，姿勢與轉身只記住、不蓋掉側面動作；null＝離開側面，補寫目前姿勢。
   * 開始互動、哈氣或睡覺會自行離開側面；這些期間送來的側走不寫入並回 false。
   */
  setSideWalk(view: SideWalkView | null): Promise<boolean>;
  /** 目前寫入的尾巴狀態，含生命動畫的甩尾（#292，供拖曳判定）。 */
  readonly tailStateIndex: number;
  /** 讀回 `isHealthCritical` 屬性；屬性不存在或讀取失敗為 null。 */
  readHealthCritical(): Promise<boolean | null>;
  dispose(): Promise<void>;
}

// ---- 全站實例統計 ----

export const STAGE_STATS = { created: 0, disposed: 0, failed: 0 };
export function liveStageCount(): number {
  return STAGE_STATS.created - STAGE_STATS.disposed;
}
/** 測試用：重置統計與目前實例（不處置資源）。 */
export function resetStageStateForTest(): void {
  STAGE_STATS.created = 0;
  STAGE_STATS.disposed = 0;
  STAGE_STATS.failed = 0;
  current = null;
  chain = Promise.resolve();
}

let current: { dispose(): Promise<void> } | null = null;
let chain: Promise<unknown> = Promise.resolve();

// ---- .riv 完整性核對 ----

/** 以純 TS sha256 核對 .riv 位元組數與 SHA-256；不符拋 StageError('riv-sha')（fail-closed）。 */
export function verifyRivBytes(
  rivBytes: Uint8Array,
  expected: { readonly sha256: string; readonly size: number } = { sha256: RIV_SHA256, size: RIV_SIZE },
): void {
  if (rivBytes.byteLength !== expected.size) {
    throw new StageError('riv-sha', `.riv 大小不符：實際 ${rivBytes.byteLength}，預期 ${expected.size}`);
  }
  const actual = sha256Hex(rivBytes);
  if (actual !== expected.sha256) {
    throw new StageError('riv-sha', `.riv SHA-256 不符：實際 ${actual}，預期 ${expected.sha256}`);
  }
}

function independentBuffer(bytes: Uint8Array): ArrayBuffer {
  // 複製建構子配置剛好 byteLength 的獨立 ArrayBuffer（不帶原 buffer 的 offset／其餘內容）。
  return new Uint8Array(bytes).buffer as ArrayBuffer;
}

function safeDispose(d: StageDisposable | undefined | null): void {
  try {
    d?.dispose?.();
  } catch {
    // 釋放失敗不遮蔽原始錯誤
  }
}

function checkContract(props: ReadonlyArray<{ readonly name: string; readonly type: unknown }>): void {
  const byName = new Map(props.map((p) => [p.name, String(p.type).toLowerCase()]));
  const problems: string[] = [];
  for (const spec of VM_PROPERTIES) {
    const t = byName.get(spec.name);
    if (t === undefined) problems.push(`缺少 ${spec.name}`);
    else if (t !== spec.type.toLowerCase()) problems.push(`${spec.name} 型別 ${t} ≠ ${spec.type}`);
  }
  if (props.length !== VM_PROPERTIES.length) problems.push(`屬性數 ${props.length} ≠ ${VM_PROPERTIES.length}`);
  if (problems.length > 0) throw new StageError('contract', `ViewModel 與 VM_PROPERTIES 契約不符：${problems.join('；')}`);
}

async function doMount<Img extends StageDisposable, F extends StageFile<I>, I extends StageInstance>(
  input: { readonly rivBytes: Uint8Array; readonly slots: readonly EncodedSlot[]; readonly bodyShapeIndex?: number },
  factory: StageFactory<Img, F, I>,
): Promise<StageHandle<F, I>> {
  // 全站單實例：先處置舊的。
  if (current) {
    const old = current;
    current = null;
    await old.dispose();
  }

  const images: Img[] = [];
  let file: F | null = null;
  let boundInstance: I | null = null;
  // #340：instance 會讓 Rive 原生端繼續持有整份檔案與槽位貼圖，須先於 file 明確釋放，不可等 GC 終結器。
  const releaseAll = (): void => {
    safeDispose(boundInstance);
    boundInstance = null;
    safeDispose(file);
    for (const img of images) safeDispose(img);
    images.length = 0;
    file = null;
  };

  try {
    // 1) 槽位注入：基本 17 槽與 9 張嘴線、閉眼線齊全且唯一
    const bySlot = new Map<string, EncodedSlot>();
    for (const s of input.slots) bySlot.set(s.slot, s);
    const referenced: Record<string, Img> = {};
    // 姿勢槽（18..24）與側面槽（25..44）選配，各自須全有或全無（PIT-015，不靜默略過）。
    let injectSlots: readonly StageInjectSlotName[];
    try {
      injectSlots = selectStageSlots(bySlot.keys());
    } catch (e) {
      throw new StageError('slot-injection', errMsg(e), e);
    }

    // 先不帶圖片預檢 .riv；失敗就不載入、不註冊圖片（M-395-7）
    const preflightT0 = perfNow();
    try {
      safeDispose(await factory.preflight(independentBuffer(input.rivBytes)));
    } catch (e) {
      throw new StageError('rive-load', `.riv 預檢失敗：${errMsg(e)}`, e);
    }
    const preflightMs = perfNow() - preflightT0;

    const loadImgT0 = perfNow();
    for (const slot of injectSlots) {
      const enc = bySlot.get(slot);
      if (!enc) throw new StageError('slot-injection', `缺少槽位 ${slot}`);
      try {
        const key = slotUniqueName(slot);
        const img = await factory.loadImage(enc, key);
        images.push(img);
        referenced[key] = img;
      } catch (e) {
        throw new StageError('slot-injection', `槽位 ${slot} 載入失敗：${errMsg(e)}`, e);
      }
    }

    STAGE_TIMING.record('rivLoadImage', perfNow() - loadImgT0);

    // 2) 建立 RiveFile（#182：步驟 2＋3 與預檢合計為 riveLoad 分段）
    const riveLoadT0 = perfNow();
    try {
      file = await factory.fromBytes(independentBuffer(input.rivBytes), referenced);
    } catch (e) {
      throw new StageError('rive-load', `RiveFileFactory.fromBytes 失敗：${errMsg(e)}`, e);
    }

    // 3) ViewModel 契約核對
    let instance: I;
    try {
      const vm = await file.defaultArtboardViewModelAsync();
      if (!vm) throw new Error('defaultArtboardViewModelAsync 回傳 undefined（Artboard 未綁定 ViewModel）');
      try {
        checkContract(await vm.getPropertiesAsync());
        const inst = await vm.createDefaultInstanceAsync();
        if (!inst) throw new Error('createDefaultInstanceAsync 回傳 undefined');
        instance = inst;
        boundInstance = inst;
      } finally {
        safeDispose(vm); // vm 自帶一個 Artboard，只用來建立 instance，用完即釋放（#340）
      }
    } catch (e) {
      if (e instanceof StageError) throw e;
      throw new StageError('rive-load', `ViewModel 取得失敗：${errMsg(e)}`, e);
    }
    STAGE_TIMING.record('riveLoad', preflightMs + perfNow() - riveLoadT0);
    const coreProp = instance.numberProperty('coreAnimIndex');
    const sleepProp = instance.booleanProperty('isSleeping');
    if (!coreProp || !sleepProp) {
      throw new StageError('contract', `instance 缺少屬性：coreAnimIndex=${!!coreProp} isSleeping=${!!sleepProp}`);
    }

    // Track 3 表情（契約 §3.2，#183）：眼皮／嘴型由渲染層（本 App）依 coreAnimIndex／isSleeping 推導寫入。
    // isHealthCritical 由呼叫端（App 讀 Game Core display.isHealthCritical）經 setHealthCritical 推入，本檔不以健康數值判斷。
    // 屬性缺少時（不應發生，checkContract 已核對）略過寫入。
    const eyelidProp = instance.numberProperty('eyelidExprIndex');
    const mouthProp = instance.numberProperty('mouthExprIndex');
    let curCore = 0;
    let curSleeping = false;
    let hissing = false;
    let curCritical = false;
    const criticalProp = instance.booleanProperty('isHealthCritical');
    const localProp = instance.numberProperty('localMotionIndex');
    /** 目前顯示中的沒互動姿勢；其表情與尾巴照姿勢寫，不另行推導。 */
    let pose: RiveValues | null = null;
    /** 目前寫入的側走值；null＝不在側走。 */
    let side: SideWalkView | null = null;
    const writeExpression = (): void => {
      if (pose !== null) {
        eyelidProp?.set(pose.eyelidExprIndex);
        mouthProp?.set(pose.mouthExprIndex);
        return;
      }
      const expr = deriveExpressionIndices(curCore, curSleeping, curCritical, hissing ? { hissing: true } : {});
      eyelidProp?.set(expr.eyelidExprIndex);
      mouthProp?.set(expr.mouthExprIndex);
    };
    criticalProp?.set(false);
    // 體型骨架：此時 RiveView 尚未掛載，早於第一次顯示；未提供時明確寫 0，不沿用上一隻貓的值。
    instance.numberProperty('bodyShapeIndex')?.set(input.bodyShapeIndex ?? 0);
    const speedProp = instance.numberProperty('sideWalkSpeed');
    speedProp?.set(sanitizeSideWalkSpeed(undefined));
    writeExpression(); // 初始 idle／清醒／非危急 → 0／0

    const mountedFile = file as F;
    let disposed = false;
    let foreground = false;
    let reduced = false;
    let requestedCore = 0;
    let touch: TouchRegion = 'head';
    const channels = {
      lookX: instance.numberProperty('lookX'),
      lookY: instance.numberProperty('lookY'),
      turnDir: instance.numberProperty('turnDir'),
      tailStateIndex: instance.numberProperty('tailStateIndex'),
    };
    const tilt = instance.numberProperty('petTilt');
    const blink = instance.triggerProperty?.('blinkTrigger');
    if (!blink || typeof blink.trigger !== 'function') {
      throw new StageError('contract', 'instance 缺少 blinkTrigger.trigger');
    }
    const last: Partial<MotionFrame> = {};
    // 轉身與歪頭以彈簧平滑輸出；生命動畫張望時的轉身疊加在上面（#291）。
    const stance = new SmoothStance();
    let frameTurn = 0;
    let lastTilt: number | undefined;
    const write = (raw: MotionFrame) => {
      frameTurn = raw.turnDir;
      const frame = { ...raw, turnDir: stance.turn(frameTurn) };
      for (const key of Object.keys(channels) as (keyof MotionFrame)[]) {
        if (last[key] === frame[key]) continue;
        channels[key]?.set(frame[key]);
        last[key] = frame[key];
      }
    };
    const writeStance = () => {
      const turn = stance.turn(frameTurn);
      if (last.turnDir !== turn) {
        channels.turnDir?.set(turn);
        last.turnDir = turn;
      }
      if (lastTilt !== stance.tilt) {
        lastTilt = stance.tilt;
        tilt?.set(lastTilt);
      }
    };
    // 姿勢指定尾巴時，生命動畫沒有甩尾的期間維持該尾巴。
    const writeLife = (frame: MotionFrame) => write(frame.tailStateIndex === 0 && pose !== null ? { ...frame, tailStateIndex: pose.tailStateIndex } : frame);
    const life = new LifeMotion(writeLife, () => {
      try {
        blink.trigger();
      } catch (error) {
        throw new StageError('contract', 'blinkTrigger: ' + errMsg(error), error);
      }
    }, Math.random);
    let ambientEnabled = false;
    let ambientReduced = false;
    const syncMotion = () => {
      const sleeping = curSleeping || requestedCore === 3;
      const reaction = !sleeping && requestedCore === 5 ? TOUCH_REACTIONS[touch] : undefined;
      // Tail touch renders core 0 but still owns the entire interaction window.
      const ambient = foreground && side === null && !sleeping && !hissing && (requestedCore === 0 || requestedCore === 2) && (pose?.localMotionIndex ?? 0) === 0;
      if (ambient !== ambientEnabled || reduced !== ambientReduced) {
        ambientEnabled = ambient;
        ambientReduced = reduced;
        life.reset(ambient, reduced);
      }
      stance.setTilt(reaction?.petTilt ?? 0);
      if (!ambient) write({
        lookX: reaction?.lookX ?? 0,
        lookY: reaction?.lookY ?? 0,
        turnDir: 0,
        tailStateIndex: hissing && !sleeping ? 4 : (reaction?.tailStateIndex ?? pose?.tailStateIndex ?? (sleeping ? 6 : 0)),
      });
      writeStance();
    };
    /** 離開側面：無條件補寫目前姿勢；局部動作先寫，轉身才歸零。 */
    const endSide = (): void => {
      if (side === null) return;
      side = null;
      const local = pose?.localMotionIndex ?? 0;
      localProp?.set(local);
      coreProp.set(curCore);
      stance.setPose(curCore, local, 0);
      writeStance();
      speedProp?.set(sanitizeSideWalkSpeed(undefined));
    };
    const clearPose = (): void => {
      if (pose === null) return;
      pose = null;
      localProp?.set(0);
    };
    const handle: StageHandle<F, I> = {
      file: mountedFile,
      instance,
      setMotionMode(active, lowMotion) {
        if (disposed) return;
        foreground = active;
        reduced = lowMotion;
        stance.setAnimated(active && !lowMotion);
        syncMotion();
      },
      tickMotion(ms) {
        if (disposed) return;
        stance.update(ms);
        writeStance();
        life.tick(ms);
      },
      get tailStateIndex() {
        return last.tailStateIndex ?? 0;
      },
      async readExpression() {
        const read = async (p: StageNumberProperty | undefined): Promise<number | null> => {
          if (disposed || !p) return null;
          try {
            return await p.getValueAsync();
          } catch {
            return null;
          }
        };
        return { eyelidExprIndex: await read(eyelidProp), mouthExprIndex: await read(mouthProp) };
      },
      async readState() {
        if (disposed) return { coreAnimIndex: null, isSleeping: null };
        let coreAnimIndex: number | null = null;
        let isSleeping: boolean | null = null;
        try {
          coreAnimIndex = await coreProp.getValueAsync();
        } catch {
          coreAnimIndex = null;
        }
        try {
          isSleeping = await sleepProp.getValueAsync();
        } catch {
          isSleeping = null;
        }
        return { coreAnimIndex, isSleeping };
      },
      async setCoreAnim(index: number, region?: TouchRegion) {
        const n = hostNormalize('coreAnimIndex', index);
        let readBack: number | null = null;
        // Tail touch looks back without triggering the pet squint.
        const visualCore = n.value === 5 && region === 'tail' ? 0 : n.value;
        if (!disposed) {
          endSide();
          clearPose();
          coreProp.set(visualCore);
          curCore = visualCore;
          requestedCore = n.value;
          stance.setPose(visualCore, 0, 0);
          touch = region ?? 'head';
          syncMotion();
          writeExpression();
          try {
            readBack = await coreProp.getValueAsync();
          } catch {
            readBack = null;
          }
        }
        return { requested: index, applied: visualCore, readBack, rule: n.rule };
      },
      async setSleeping(value: boolean) {
        if (disposed) return null;
        if (value) endSide();
        sleepProp.set(value);
        curSleeping = value === true;
        syncMotion();
        writeExpression();
        try {
          return await sleepProp.getValueAsync();
        } catch {
          return null;
        }
      },
      async setHissing(value: boolean) {
        if (disposed) return false;
        if (value) {
          endSide();
          clearPose();
          stance.setPose(curCore, 0, 0);
        }
        hissing = value === true;
        syncMotion();
        writeExpression();
        return hissing;
      },
      async applyPose(rive: RiveValues | null) {
        if (disposed) return false;
        const core = hostNormalize('coreAnimIndex', rive?.coreAnimIndex ?? 0).value;
        if (side !== null && rive !== null && !rive.isSleeping) {
          // 側走中只記住姿勢（尾巴與表情照寫），離開側面時才補寫動作
          pose = rive;
          curCore = core;
          requestedCore = core;
          syncMotion();
          writeExpression();
          return true;
        }
        endSide();
        pose = rive;
        coreProp.set(core);
        sleepProp.set(rive?.isSleeping ?? false);
        localProp?.set(rive?.localMotionIndex ?? 0);
        curCore = core;
        requestedCore = core;
        stance.setPose(core, rive?.localMotionIndex ?? 0, 0);
        curSleeping = rive?.isSleeping ?? false;
        touch = 'head';
        syncMotion();
        writeExpression();
        return true;
      },
      async setTurn(turnDir: number) {
        if (disposed || pose === null || side !== null) return false;
        stance.setTurn(turnDir);
        writeStance();
        return true;
      },
      async setSideWalk(view: SideWalkView | null) {
        if (disposed || !localProp) return false;
        if (view === null) {
          endSide();
          syncMotion();
          writeExpression();
          return true;
        }
        const interacting = pose === null && requestedCore !== 0;
        if (hissing || curSleeping || requestedCore === 3 || interacting) return false;
        const before = side;
        side = view;
        if (before?.sideWalkSpeed !== view.sideWalkSpeed) speedProp?.set(sanitizeSideWalkSpeed(view.sideWalkSpeed));
        if (before?.localMotionIndex === view.localMotionIndex && before.turnDir === view.turnDir) return true;
        const writeTurn = (): void => {
          stance.setPose(0, view.localMotionIndex, view.turnDir);
          syncMotion();
        };
        // 回正面時先換動作再歸零朝向；其餘先寫朝向，側面圖才不會先朝錯邊
        if (view.localMotionIndex >= 6) writeTurn();
        coreProp.set(0);
        localProp.set(view.localMotionIndex);
        if (view.localMotionIndex < 6) writeTurn();
        return true;
      },
      async setHealthCritical(value: boolean) {
        if (disposed) return null;
        const next = value === true;
        // N2：屬性缺失回 null（呼叫端不記為已送達）；寫入成功後才更新本地旗標。
        if (!criticalProp) return null;
        if (next !== curCritical) {
          criticalProp.set(next);
          curCritical = next;
          writeExpression();
        }
        return curCritical;
      },
      async readHealthCritical() {
        if (disposed || !criticalProp) return null;
        try {
          return await criticalProp.getValueAsync();
        } catch {
          return null;
        }
      },
      async dispose() {
        if (disposed) return;
        disposed = true;
        if (current === handle) current = null;
        releaseAll();
        STAGE_STATS.disposed += 1;
      },
    };
    STAGE_STATS.created += 1;
    current = handle;
    return handle;
  } catch (e) {
    releaseAll();
    STAGE_STATS.failed += 1;
    throw e instanceof StageError ? e : new StageError('rive-load', errMsg(e), e);
  }
}

/** 掛載舞台；呼叫以佇列序列化，確保新的 mount 前舊實例已 dispose（liveStageCount ≤ 1）。 */
export function mountStage<Img extends StageDisposable, F extends StageFile<I>, I extends StageInstance>(
  input: { readonly rivBytes: Uint8Array; readonly slots: readonly EncodedSlot[]; readonly bodyShapeIndex?: number },
  factory: StageFactory<Img, F, I>,
): Promise<StageHandle<F, I>> {
  const run = chain.then(() => doMount(input, factory));
  chain = run.catch(() => undefined);
  return run;
}
