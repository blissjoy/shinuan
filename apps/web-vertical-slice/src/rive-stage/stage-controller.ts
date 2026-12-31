/**
 * Rive 舞台控制器（Q3 規則①：全 App 只有 `src/rive-stage/` 可 import `@shinuan/cat-rive-web`／`@rive-app/webgl2`）。
 *
 * - 動作與姿勢只在本檔以 `writeProperties()` 寫入（D12）；數值來源為首頁控制器與 Game Core 決策（#338）。
 * - 錯誤路徑（`.riv` 讀取失敗、Rive 載入失敗、槽位注入未全數 loaded、ViewModel 契約不符）一律以 {@link StageError} 拋出，
 *   並保證已建立之資源（Rive 實例、已解碼槽位影像）被釋放。
 * 本檔不依賴 React／DOM 型別，可於 Node 單元測試以假 Runtime 驗證。
 */
import {
  CatRiveLoadError,
  createCatRiveWeb,
  loadWebgl2Runtime,
  type CatRiveDiagnostics,
  type CatRiveWebHandle,
  type DecodedImageLike,
  type LoadWebgl2RuntimeOptions,
  type RiveFileAssetLike,
  type RiveRuntimeFacade,
  type SlotSource,
} from '@shinuan/cat-rive-web';
import { LifeMotion, MOUTH_EXPR_INDEX_MAP, SmoothStance, deriveExpressionIndices, sanitizeSideWalkSpeed, type MotionFrame, type SideWalkView } from '@shinuan/cat-rive-bridge';
import type { RivSlotName } from '@shinuan/cat-compositor';
import type { RiveValues } from '@shinuan/pet-session';

export type StageVmPatch = Parameters<CatRiveWebHandle['writeProperties']>[0];

/** 診斷面板固定顯示之控制方式（Q3 規則③）。 */
export const RIVE_CONTROL_MODE_LABEL = 'ViewModel Data Binding（ADR-004 第 2a 單）';

/** idle 對應之 `coreAnimIndex`（`CORE_ANIM` 順序 idle, walk, sit, sleep, eat, pet）。 */
export const IDLE_CORE_ANIM_INDEX = 0;

export type StagePhase = 'riv-fetch' | 'rive-load' | 'slot-injection' | 'contract' | 'disposed';

export class StageError extends Error {
  readonly phase: StagePhase;
  readonly detail: unknown;
  constructor(phase: StagePhase, message: string, detail?: unknown) {
    super(message);
    this.name = 'StageError';
    this.phase = phase;
    this.detail = detail;
  }
}

export interface StageStats {
  created: number;
  disposed: number;
  failed: number;
}

/** 全 App 舞台生命週期計數（E6：同一時間最多 1 個 Rive 實例；E2E 斷言用）。 */
export const STAGE_STATS: StageStats = { created: 0, disposed: 0, failed: 0 };

export function liveStageCount(stats: StageStats = STAGE_STATS): number {
  return stats.created - stats.disposed;
}

export interface MountStageOptions {
  readonly canvas: unknown;
  readonly loadRivBytes: () => Promise<Uint8Array>;
  readonly slots: ReadonlyArray<{ readonly slot: RivSlotName; readonly pngBytes: Uint8Array; readonly origin: string }>;
  readonly runtimeOptions?: LoadWebgl2RuntimeOptions;
  /** 測試注入之假 Runtime；未提供時載入真實 `@rive-app/webgl2`。 */
  readonly runtime?: RiveRuntimeFacade;
  readonly loadTimeoutMs?: number;
  readonly onAdvance?: () => void;
  /** 體型骨架（`bodyShapeIndexOf(appearance.body)`）；第一格繪製前寫入。未提供時不寫入（新實例預設 0）。 */
  readonly bodyShapeIndex?: number;
  /** 生命動畫用 0..1 亂數來源；未提供時用固定種子之確定性 PRNG（E5：本 App 不使用 Math.random）。 */
  readonly random?: () => number;
  readonly stats?: StageStats;
}

export interface StageIdleCheck {
  /** Runtime 讀到之 `coreAnimIndex`（讀取，不寫入）。 */
  readonly coreAnimIndex: number | null;
  readonly isIdle: boolean;
}

export interface CatStage {
  readonly diagnostics: CatRiveDiagnostics;
  readonly slotsAllLoaded: boolean;
  readonly loadedSlotCount: number;
  readonly contractOk: boolean;
  readInputs(): Record<string, number | boolean | null>;
  setGaze(x: number, y: number): void;
  /** 生命動畫開關（active＝前景；reduced＝低動態只保留眨眼）。寫入失敗拋 {@link StageError}('contract')。 */
  setMotionMode(active: boolean, reduced: boolean): void;
  /** 推進生命動畫（眨眼／注視／轉頭／尾巴）；dtMs 由呼叫端傳入。寫入失敗拋 {@link StageError}('contract')。 */
  tickMotion(dtMs: number): void;
  applyAction(patch: StageVmPatch): void;
  /** 套用沒互動時的姿勢（數值由 `@shinuan/pet-session` 算好，照寫，不另行推導表情）。寫入失敗拋 {@link StageError}('contract')。 */
  applyPose(rive: RiveValues): void;
  /** 走動時的轉身值；套用下一個姿勢或動作時歸零。 */
  setTurn(turnDir: number): void;
  /**
   * 側走（#292）：期間 `coreAnimIndex` 寫 0，姿勢、轉身與視線不蓋掉側面動作；null＝離開側面，補寫目前姿勢。
   * 套用動作或睡姿會自行離開側面；動作或睡覺期間送來的側走不寫入。寫入失敗拋 {@link StageError}('contract')。
   */
  setSideWalk(view: SideWalkView | null): void;
  /** 目前寫入的側走值；null＝不在側走。 */
  readonly sideWalk: SideWalkView | null;
  /** 目前寫入的尾巴狀態，含生命動畫的甩尾（#292，供拖曳判定）。 */
  readonly tailStateIndex: number;
  /**
   * #188／D-263-60 W2：由 Game Core `display.isHealthCritical` 推入危急旗標（#338）；預設 false。
   * 值改變即寫入 `isHealthCritical` 並重新推導表情；其後 applyAction 的 patch 內 isHealthCritical 一律以此值為準。
   */
  setHealthCritical(value: boolean): void;
  /**
   * 執行中換掉部分槽位的圖，不重建 Rive（體型等級改變）。新圖全部解碼好才一次換上；
   * 解碼失敗、舞台已釋放、`isCurrent()` 為 false 或中途換圖失敗時保留舊圖並回 false。
   */
  replaceSlots(slots: MountStageOptions['slots'], isCurrent?: () => boolean): Promise<boolean>;
  idleCheck(): StageIdleCheck;
  resizeToCanvas(): void;
  dispose(): void;
  readonly disposed: boolean;
}

/** mulberry32：固定種子之確定性 PRNG（預設生命動畫亂數來源）。 */
function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function release(images: Iterable<DecodedImageLike>): void {
  for (const image of images) {
    try {
      image.unref?.();
    } catch {
      // 單張釋放失敗不影響其餘影像
    }
  }
}

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function summarizeSlots(d: CatRiveDiagnostics): { loaded: number; total: number; notLoaded: string[] } {
  const notLoaded = d.slotInjection.slots.filter((s) => s.status !== 'loaded').map((s) => `${s.slot}=${s.status}${s.reason ? `（${s.reason}）` : ''}`);
  return { loaded: d.slotInjection.slots.length - notLoaded.length, total: d.slotInjection.slots.length, notLoaded };
}

/** 建立舞台：讀取 `.riv` → 注入全部槽位（合法張數 26／33／53，9 張臉部線稿必備）→ 驗證全部 `loaded` 與 Input 契約。失敗一律釋放資源後拋 {@link StageError}。 */
export async function mountCatStage(options: MountStageOptions): Promise<CatStage> {
  const stats = options.stats ?? STAGE_STATS;
  let rivBytes: Uint8Array;
  try {
    rivBytes = await options.loadRivBytes();
  } catch (e) {
    stats.failed += 1;
    throw new StageError('riv-fetch', `.riv 讀取失敗：${msg(e)}`, e);
  }

  const sources: Partial<Record<RivSlotName, SlotSource>> = {};
  for (const s of options.slots) sources[s.slot] = { pngBytes: s.pngBytes, origin: s.origin };

  let handle: CatRiveWebHandle;
  let runtime: RiveRuntimeFacade;
  /** 載入時 Rive 給的圖片資產與目前顯示的影像，供執行中換圖。 */
  const assets = new Map<string, RiveFileAssetLike>();
  const shown = new Map<string, DecodedImageLike>();
  try {
    const base = options.runtime ?? (await loadWebgl2Runtime(options.runtimeOptions));
    runtime = {
      packageName: base.packageName,
      version: base.version,
      decodeImage: (bytes) => base.decodeImage(bytes),
      createRive: (params) =>
        base.createRive({
          ...params,
          assetLoader: (asset, bytes) => {
            if (!asset.isImage || typeof asset.setRenderImage !== 'function') return params.assetLoader(asset, bytes);
            assets.set(asset.name, asset);
            return params.assetLoader(
              {
                name: asset.name,
                isImage: true,
                setRenderImage: (image) => {
                  asset.setRenderImage?.(image);
                  shown.set(asset.name, image);
                },
              },
              bytes,
            );
          },
        }),
    };
    handle = await createCatRiveWeb({
      canvas: options.canvas,
      rivBytes,
      slotImages: { sources },
      runtime,
      ...(options.loadTimeoutMs !== undefined ? { loadTimeoutMs: options.loadTimeoutMs } : {}),
      ...(options.onAdvance ? { onAdvance: options.onAdvance } : {}),
      ...(options.bodyShapeIndex !== undefined ? { initialBodyShapeIndex: options.bodyShapeIndex } : {}),
    });
  } catch (e) {
    // createCatRiveWeb 失敗時已自行清理 Rive 實例與槽位影像（cat-rive-web README「失敗清理」）
    stats.failed += 1;
    const detail = e instanceof CatRiveLoadError ? e.detail : e;
    throw new StageError('rive-load', `Rive 載入失敗：${msg(e)}`, detail);
  }
  stats.created += 1;

  let disposed = false;
  /** 執行中換上的影像由本檔釋放；載入時的影像由 handle 釋放。 */
  const replaced = new Map<string, DecodedImageLike>();
  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    stats.disposed += 1;
    handle.dispose();
    release(replaced.values());
    replaced.clear();
  };

  const summary = summarizeSlots(handle.diagnostics);
  const contractOk = handle.diagnostics.contract.ok && handle.diagnostics.artboardMatches && handle.diagnostics.stateMachineFound;
  if (summary.loaded !== summary.total) {
    dispose();
    stats.failed += 1;
    throw new StageError('slot-injection', `槽位注入未全數成功（${summary.loaded}/${summary.total}）：${summary.notLoaded.join('；')}`, handle.diagnostics);
  }

  if (!contractOk) {
    const d = handle.diagnostics;
    const reasons: string[] = d.contract.entries.filter((e) => !e.ok).map((e) => `${e.name}：${e.reason ?? '不符'}`);
    if (!d.viewModelBound) reasons.push('autoBind 未取得 ViewModelInstance');
    if (d.contract.duplicateRuntimeProperties.length > 0) reasons.push(`重複屬性：${d.contract.duplicateRuntimeProperties.join('、')}`);
    if (!d.artboardMatches) reasons.push('Artboard 名稱不符');
    if (!d.stateMachineFound) reasons.push('找不到 State Machine');
    dispose();
    stats.failed += 1;
    throw new StageError('contract', `Rive Input 契約不符：${reasons.join('；')}`, d);
  }

  const readInputs = (): Record<string, number | boolean | null> => {
    if (disposed) return {};
    return handle.readProperties();
  };

  // 生命動畫（Android 同款 LifeMotion）：屬性名一律取自 CatMainVM 契約，寫入失敗拋 StageError('contract')。
  const vmNumber = (name: string) => {
    const prop = handle.viewModelInstance?.number(name);
    if (!prop) throw new StageError('contract', `viewModelInstance 缺少數值屬性：${name}`);
    return prop;
  };
  const setNumber = (name: string, value: number): void => {
    const prop = vmNumber(name);
    try {
      prop.value = value;
    } catch (e) {
      throw new StageError('contract', `${name} 寫入失敗：${msg(e)}`, e);
    }
  };
  let curCore = 0;
  let curSleeping = false;
  /** 舞台停在沒互動的姿勢上（動作會離開姿勢）。 */
  let posed = false;
  let side: SideWalkView | null = null;
  let foreground = false;
  let reduced = false;
  let ambientEnabled = false;
  let ambientReduced = false;
  const lastFrame: Partial<MotionFrame> = {};
  // 最近一次 patch 寫入之動作值（動作優先：ambient 僅在純待機時推進）。
  const patched = { localMotionIndex: 0, lookX: 0, lookY: 0, tailStateIndex: 0 };
  // 轉身與歪頭以彈簧平滑輸出；生命動畫張望時的轉身疊加在上面（#291）。
  const stance = new SmoothStance();
  let frameTurn = 0;
  let lastTilt = 0;
  const writeStance = (): void => {
    const turn = stance.turn(frameTurn);
    if ((lastFrame.turnDir ?? 0) !== turn) {
      setNumber('turnDir', turn);
      lastFrame.turnDir = turn;
    }
    if (lastTilt !== stance.tilt) {
      lastTilt = stance.tilt;
      setNumber('petTilt', lastTilt);
    }
  };
  let lifeWrote = false;
  /** 姿勢指定的尾巴；生命動畫沒有甩尾的期間維持它。 */
  let poseTail = 0;
  const patchIsPure = (): boolean =>
    patched.localMotionIndex === 0 && patched.lookX === 0 && patched.lookY === 0 && patched.tailStateIndex === poseTail;
  let curCritical = false;
  // hissing／yawn 信號取自動作 patch 的嘴型（hiss_angry／yawn），其餘一律交 deriveExpressionIndices 推導。
  let curHissing = false;
  let curYawn = false;
  const writeExpression = (): void => {
    const expr = deriveExpressionIndices(curCore, curSleeping, curCritical, { hissing: curHissing, yawnRequested: curYawn });
    setNumber('eyelidExprIndex', expr.eyelidExprIndex);
    setNumber('mouthExprIndex', expr.mouthExprIndex);
  };
  const writeFrame = (raw: MotionFrame): void => {
    frameTurn = raw.turnDir;
    const frame = { ...raw, turnDir: stance.turn(frameTurn), tailStateIndex: raw.tailStateIndex === 0 ? poseTail : raw.tailStateIndex };
    for (const key of ['lookX', 'lookY', 'turnDir', 'tailStateIndex'] as const) {
      if (lastFrame[key] === frame[key]) continue;
      setNumber(key, frame[key]);
      lastFrame[key] = frame[key];
      lifeWrote = true;
    }
  };
  const life = new LifeMotion(
    writeFrame,
    () => {
      const trig = handle.viewModelInstance?.trigger('blinkTrigger');
      if (!trig) throw new StageError('contract', 'viewModelInstance 缺少 blinkTrigger');
      try {
        trig.trigger();
      } catch (e) {
        throw new StageError('contract', `blinkTrigger：${msg(e)}`, e);
      }
    },
    // E5：不用 Math.random；種子取自掛載當下時間，每次載入節奏不同但不依賴亂數 API。
    options.random ?? seededRandom((Math.floor(performance.now() * 1000) ^ 0x5a17) >>> 0),
  );
  const syncMotion = (): void => {
    const sleeping = curSleeping || curCore === 3;
    const ambient = foreground && side === null && !sleeping && (curCore === 0 || curCore === 2) && patchIsPure();
    if (ambient !== ambientEnabled || reduced !== ambientReduced) {
      ambientEnabled = ambient;
      ambientReduced = reduced;
      life.reset(ambient, reduced);
    }
    if (!ambient && lifeWrote) {
      // 生命動畫曾寫入：純待機（僅因背景／低動態停止）回靜止 frame；動作狀態不得覆寫動作值。
      if (patchIsPure() && !sleeping) writeFrame({ lookX: 0, lookY: 0, turnDir: 0, tailStateIndex: 0 });
      lifeWrote = false;
    }
  };

  /** 離開側面：無條件補寫目前姿勢；局部動作先寫，轉身才歸零。 */
  const endSide = (): void => {
    if (side === null) return;
    side = null;
    setNumber('localMotionIndex', patched.localMotionIndex);
    setNumber('coreAnimIndex', curCore);
    stance.setPose(curCore, patched.localMotionIndex, 0);
    writeStance();
    setNumber('sideWalkSpeed', sanitizeSideWalkSpeed(undefined));
  };

  const writePatch = (raw: StageVmPatch): void => {
    frameTurn = 0;
    stance.setPose(raw.coreAnimIndex ?? curCore, raw.localMotionIndex ?? patched.localMotionIndex, raw.turnDir ?? 0);
    stance.setTilt(raw.petTilt ?? 0);
    const patch = { ...raw, turnDir: stance.turn(), petTilt: stance.tilt };
    try {
      // 動作 patch 不含體型：一律補上掛載時的體型，避免整組寫入時被清成 0。
      handle.writeProperties({ ...patch, isHealthCritical: curCritical, bodyShapeIndex: options.bodyShapeIndex ?? 0 });
    } catch (e) {
      throw e instanceof StageError ? e : new StageError('contract', `動作寫入失敗：${msg(e)}`, e);
    }
    // patch 已寫入之動作欄位成為目前值；生命動畫不再持有任何殘值。
    lastFrame.turnDir = patch.turnDir;
    lastTilt = patch.petTilt;
    for (const key of ['lookX', 'lookY', 'tailStateIndex'] as const) {
      const v = patch[key];
      if (typeof v === 'number') {
        patched[key] = v;
        lastFrame[key] = v;
      }
    }
    if (typeof patch.localMotionIndex === 'number') patched.localMotionIndex = patch.localMotionIndex;
    lifeWrote = false;
  };

  return {
    diagnostics: handle.diagnostics,
    slotsAllLoaded: true,
    loadedSlotCount: summary.loaded,
    contractOk,
    readInputs,
    setGaze: (x, y) => {
      if (disposed || side !== null) return;
      const horizontal = handle.viewModelInstance?.number('lookX');
      const vertical = handle.viewModelInstance?.number('lookY');
      if (!horizontal || !vertical) return;
      horizontal.value = x;
      vertical.value = y;
      delete lastFrame.lookX;
      delete lastFrame.lookY;
    },
    setMotionMode: (active, lowMotion) => {
      if (disposed) return;
      foreground = active;
      reduced = lowMotion;
      stance.setAnimated(active && !lowMotion);
      writeStance();
      syncMotion();
    },
    tickMotion: (dtMs) => {
      if (disposed) return;
      stance.update(dtMs);
      writeStance();
      life.tick(dtMs);
    },
    applyPose: (rive) => {
      if (disposed) return;
      if (side !== null && !rive.isSleeping) {
        // 側走中只記住姿勢（尾巴與表情照寫），離開側面時才補寫動作
        curCore = rive.coreAnimIndex;
        patched.localMotionIndex = rive.localMotionIndex;
        patched.tailStateIndex = rive.tailStateIndex;
        poseTail = rive.tailStateIndex;
        posed = true;
        setNumber('tailStateIndex', poseTail);
        lastFrame.tailStateIndex = poseTail;
        setNumber('eyelidExprIndex', rive.eyelidExprIndex);
        setNumber('mouthExprIndex', rive.mouthExprIndex);
        return;
      }
      endSide();
      posed = true;
      writePatch({ ...rive, isHealthCritical: curCritical, blinkTrigger: false, lookX: 0, lookY: 0, turnDir: 0, petTilt: 0 });
      poseTail = rive.tailStateIndex;
      curCore = rive.coreAnimIndex;
      curSleeping = rive.isSleeping;
      curHissing = false;
      curYawn = false;
      syncMotion();
    },
    setTurn: (turnDir) => {
      if (disposed || side !== null) return;
      stance.setTurn(turnDir);
      writeStance();
    },
    setSideWalk: (view) => {
      if (disposed) return;
      if (view === null) {
        endSide();
        syncMotion();
        return;
      }
      const interacting = !posed && (curCore !== 0 || curHissing || curYawn || !patchIsPure());
      if (curSleeping || curCore === 3 || interacting) return;
      const before = side;
      side = view;
      if (before === null) {
        // 停掉生命動畫並收回視線與歪頭；轉身由下面依新朝向寫入
        syncMotion();
        stance.setTilt(0);
      }
      if (before?.sideWalkSpeed !== view.sideWalkSpeed) setNumber('sideWalkSpeed', sanitizeSideWalkSpeed(view.sideWalkSpeed));
      if (before?.localMotionIndex === view.localMotionIndex && before.turnDir === view.turnDir) return;
      const writeTurn = (): void => {
        stance.setPose(0, view.localMotionIndex, view.turnDir);
        writeFrame({ lookX: 0, lookY: 0, turnDir: 0, tailStateIndex: 0 });
        writeStance();
        lifeWrote = false;
      };
      // 回正面時先換動作再歸零朝向；其餘先寫朝向，側面圖才不會先朝錯邊
      if (view.localMotionIndex >= 6) writeTurn();
      setNumber('coreAnimIndex', 0);
      setNumber('localMotionIndex', view.localMotionIndex);
      if (view.localMotionIndex < 6) writeTurn();
    },
    get sideWalk() {
      return side;
    },
    get tailStateIndex() {
      return lastFrame.tailStateIndex ?? 0;
    },
    applyAction: (patch: StageVmPatch) => {
      if (disposed) return;
      endSide();
      posed = false;
      writePatch(patch);
      poseTail = 0;
      const hasCore = typeof patch.coreAnimIndex === 'number';
      const hasSleep = typeof patch.isSleeping === 'boolean';
      if (hasCore) curCore = patch.coreAnimIndex as number;
      if (hasSleep) curSleeping = patch.isSleeping as boolean;
      // N4：改變 coreAnim 或睡眠卻未帶嘴型時，hissing／yawn 視為 false。
      if ((hasCore || hasSleep) && typeof patch.mouthExprIndex !== 'number') {
        curHissing = false;
        curYawn = false;
      }
      if (typeof patch.mouthExprIndex === 'number') {
        curHissing = patch.mouthExprIndex === MOUTH_EXPR_INDEX_MAP.hiss_angry;
        curYawn = patch.mouthExprIndex === MOUTH_EXPR_INDEX_MAP.yawn;
      }
      // 局部動作（localMotionIndex≠0，如翻肚）自帶專屬表情，不屬 deriveExpressionIndices 輸入；其餘一律推導。
      if ((hasCore || hasSleep) && !(typeof patch.localMotionIndex === 'number' && patch.localMotionIndex !== 0)) writeExpression();
      syncMotion();
    },
    setHealthCritical: (value) => {
      if (disposed) return;
      const next = value === true;
      if (next === curCritical) return;
      try {
        // 單一屬性寫入（writeProperties 需完整 patch，會覆寫生命動畫目前值）。
        const prop = handle.viewModelInstance?.boolean('isHealthCritical');
        if (!prop) throw new StageError('contract', 'viewModelInstance 缺少布林屬性：isHealthCritical');
        prop.value = next;
      } catch (e) {
        throw e instanceof StageError ? e : new StageError('contract', `isHealthCritical 寫入失敗：${msg(e)}`, e);
      }
      // N3：寫入成功後才更新本地旗標。
      curCritical = next;
      // N4：翻肚（localMotionIndex≠0）進行中只寫屬性，不覆寫翻肚自帶表情；翻肚結束後的下一次推導才套用。
      if (patched.localMotionIndex !== 0) return;
      writeExpression();
    },
    replaceSlots: async (slots, isCurrent = () => true) => {
      const decoded = await Promise.allSettled(slots.map((s) => runtime.decodeImage(s.pngBytes)));
      const images = decoded.flatMap((d) => (d.status === 'fulfilled' ? [d.value] : []));
      if (disposed || images.length !== slots.length || !isCurrent() || slots.some((s) => !assets.has(s.slot) || !shown.has(s.slot))) {
        release(images);
        return false;
      }
      // 以下全部同步：同一格內換完，不會有新舊各半的畫面。
      const before = slots.map((s) => shown.get(s.slot)!);
      try {
        slots.forEach((s, i) => assets.get(s.slot)!.setRenderImage!(images[i]!));
      } catch {
        try {
          slots.forEach((s, i) => assets.get(s.slot)!.setRenderImage!(before[i]!));
        } catch {
          // 換回舊圖也失敗時沒有其他圖可用
        }
        release(images);
        return false;
      }
      slots.forEach((s, i) => {
        const old = replaced.get(s.slot);
        if (old) release([old]);
        replaced.set(s.slot, images[i]!);
        shown.set(s.slot, images[i]!);
      });
      return true;
    },
    idleCheck: () => {
      const v = readInputs()['coreAnimIndex'];
      const n = typeof v === 'number' ? v : null;
      return { coreAnimIndex: n, isIdle: n === IDLE_CORE_ANIM_INDEX };
    },
    resizeToCanvas: () => {
      if (!disposed) handle.instance.resizeDrawingSurfaceToCanvas?.();
    },
    dispose,
    get disposed() {
      return disposed;
    },
  };
}
