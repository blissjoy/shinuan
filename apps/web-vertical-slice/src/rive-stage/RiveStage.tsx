/**
 * Rive 舞台元件（E6：全站唯一 Rive 舞台；單隻小貓頁與 Home 共用此元件，同一時間最多 1 個 Rive 實例）。
 *
 * Q3 規則①：本目錄（`src/rive-stage/`）是全 App 唯一 import `@shinuan/cat-rive-web`、`@rive-app/webgl2` 的地方。
 * 錯誤（合成失敗、資產讀取失敗、`.riv` 讀取失敗、Rive 載入失敗、槽位注入失敗）一律於畫面顯示並釋放資源。
 */
import { bodyShapeIndexOf, touchRegion, TOUCH_REACTIONS, type SideWalkView, type TouchRegion } from '@shinuan/cat-rive-bridge';
import runtimePackage from '@rive-app/webgl2/package.json';
import wasmUrl from '@rive-app/webgl2/rive.wasm?url';
import type { KittenView } from '@shinuan/adoption-flow';
import { BODY_LEVEL_SLOTS, SIDE_SLOT_NAMES, SIDE_WALK_LOAD_OPTIONS, runWithSideFallback, type SideLoadOptions } from '@shinuan/cat-compositor';
import type { RiveValues } from '@shinuan/pet-session';
import { useEffect, useImperativeHandle, useRef, useState, type Ref, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { getStageImages, peekCardImageUrl } from '../compositing/compose-service';
import { fetchBytes } from '../compositing/browser-codec';
import { parseRivManifest, verifyRivAgainstManifest } from '@shinuan/cat-rive-web';
import { RIV_FILE_URLS, RIV_MANIFEST_URL } from '../compositing/asset-urls';
import { activeFault } from '../compositing/faults';
import { CompositingError, type BodyLevel, type EncodedFaceLineSlot, type EncodedSideSlot, type EncodedSlot } from '../compositing/kitten-compositor';
import { VS_DEBUG, notifyDebug, type StageDebugInfo } from '../debug/vs-debug';
import { BODY_LAYOUT_OFFSETS, resolveBodyVariant } from '../view-model/snapshot-layout';
import { pairClass } from '../view-model/ui-tokens';
import { INJECT_RESOLUTION } from '../compositing/kitten-compositor';
import { StageError, mountCatStage, type CatStage, type MountStageOptions, type StageVmPatch } from './stage-controller';
import { startLifeMotion } from './life-motion-timer';
import { buildHissPatch } from './hiss-pose';

export { wasmUrl };
export const RIVE_RUNTIME_VERSION: string = runtimePackage.version;

export async function loadRivBytes(): Promise<Uint8Array> {
  const fault = activeFault();
  // ADR-004 P-10：先讀 manifest，載入帶版本號檔名，並以 SHA-256／size fail-closed 核對。
  const manifest = parseRivManifest(JSON.parse(new TextDecoder().decode(await fetchBytes(RIV_MANIFEST_URL))));
  const rivUrl = RIV_FILE_URLS[manifest.versionedFile];
  if (rivUrl === undefined) throw new Error(`manifest 指名之 .riv 不在建置資產內：${manifest.versionedFile}`);
  if (fault === 'riv-missing') return fetchBytes(`${rivUrl}.__missing__.riv`);
  const bytes = await fetchBytes(rivUrl);
  await verifyRivAgainstManifest(manifest, bytes);
  if (fault === 'riv-corrupt') return new Uint8Array(bytes.length).fill(0x5a);
  return bytes;
}

type StageInjectSlot = EncodedSlot | EncodedFaceLineSlot | (EncodedSideSlot & { readonly origin: string });

/** 側面退回紀錄。src 不得新增 console 訊息（source-guard），比照 `COMPOSE_LOG` 留在記憶體。 */
export const SIDE_FALLBACK_LOG: string[] = [];

const warnSideFallback = (error: unknown): void => {
  SIDE_FALLBACK_LOG.push(`側面圖無法使用，改用正面圖：${error instanceof Error ? error.message : String(error)}`);
};

/** 取舞台槽位；側面圖失敗時改取正面圖一次（#292）。換貓或重置造成的取消原樣拋出。 */
export function loadStageSlots(
  kitten: KittenView,
  isCancelled: () => boolean,
  options: Partial<SideLoadOptions> = SIDE_WALK_LOAD_OPTIONS,
  level: BodyLevel = 0,
): Promise<StageInjectSlot[]> {
  return runWithSideFallback(
    options,
    async (side) => {
      const images = await getStageImages(kitten, side, level);
      return [...images.slots, ...images.faceSlots, ...images.sideSlots.map((s) => ({ ...s, origin: `side/${s.slot}` }))];
    },
    { isCancelled: (e) => isCancelled() || (e instanceof CompositingError && e.phase === 'cancelled'), onFallback: warnSideFallback },
  );
}

/** 舞台載入含側面槽失敗時，只帶正面重新載入一次（#292）。 */
export function mountWithSideFallback<S extends { readonly slot: string }, T>(
  slots: readonly S[],
  mount: (slots: readonly S[]) => Promise<T>,
  isCancelled: () => boolean,
): Promise<T> {
  const isSide = (s: S): boolean => (SIDE_SLOT_NAMES as readonly string[]).includes(s.slot);
  return runWithSideFallback(
    { enabled: slots.some(isSide) },
    (side) => mount(side.enabled ? slots : slots.filter((s) => !isSide(s))),
    { isCancelled, onFallback: warnSideFallback },
  );
}

/** 一次掛載的「可用側走」狀態（#292）：依實際交給舞台的圖判斷；結束後不再回報，舊掛載晚到也不影響新的。 */
export interface SideReadyGate {
  readonly ready: boolean;
  /** 記下這次交給舞台的圖；退回正面重試時以最後一次為準。 */
  use(slots: readonly { readonly slot: string }[]): void;
  /** 舞台已可操作：回報是否含完整側面圖。 */
  confirm(): void;
  /** 換貓、卸載或舞台失敗：立即回到 false。 */
  end(): void;
}

/** 開始一次掛載，先回報 false。 */
export function openSideReadyGate(report: (ready: boolean) => void): SideReadyGate {
  let used: readonly { readonly slot: string }[] = [];
  let ready = false;
  let ended = false;
  const set = (value: boolean): void => {
    ready = value;
    report(value);
  };
  set(false);
  return {
    get ready() {
      return ready;
    },
    use(slots) {
      used = slots;
    },
    confirm() {
      if (!ended) set(SIDE_SLOT_NAMES.every((name) => used.some((s) => s.slot === name)));
    },
    end() {
      if (ended) return;
      ended = true;
      set(false);
    },
  };
}

/** 能否寫入側走：離開側面（null）一律可以；沒有完整側面圖時不寫入，貓維持正面。 */
export function sideWalkAllowed(gate: SideReadyGate | null, view: SideWalkView | null): boolean {
  return view === null || gate?.ready === true;
}

function emptyInfo(kittenId: string): StageDebugInfo {
  return {
    kittenId,
    phase: 'composing',
    error: null,
    prepareMs: null,
    mountMs: null,
    slotStatuses: [],
    contractOk: null,
    artboard: null,
    stateMachineFound: null,
    runtimeVersion: null,
    coreAnimIndex: null,
    isIdle: null,
    bodyLevel: null,
  };
}

function errorInfo(e: unknown): { phase: string; message: string } {
  if (e instanceof StageError || e instanceof CompositingError) return { phase: e.phase, message: e.message };
  return { phase: 'unknown', message: e instanceof Error ? e.message : String(e) };
}

/**
 * 首頁控制器對舞台的操作（與手機 `CatStageController` 同名同義，#338）。
 * 舞台未就緒或寫入失敗時回 null；寫入失敗以舞台錯誤狀態呈現。動作時間一律由控制器決定。
 */
export interface HomeStageHandle {
  setCoreAnim(index: number, region?: TouchRegion): Promise<true | null>;
  setSleeping(value: boolean): Promise<true | null>;
  setHissing(value: boolean): Promise<true | null>;
  /** 套用沒互動時的姿勢；null＝離開姿勢，回到站立。 */
  applyPose(rive: RiveValues | null): Promise<true | null>;
  setTurn(turnDir: number): Promise<true | null>;
  /** 側走（#292）；null＝離開側面，恢復目前姿勢。舞台沒有完整側面圖時不寫入並回 null。 */
  setSideWalk(view: SideWalkView | null): Promise<true | null>;
  /** 健康危急旗標（值由 Game Core `display.isHealthCritical` 提供）。 */
  setHealthCritical(value: boolean): Promise<true | null>;
  /** 舞台目前顯示的尾巴狀態（#292）；舞台未就緒為 undefined。 */
  readonly tailStateIndex: number | undefined;
  /** 舞台目前顯示的體型等級；舞台未就緒為 undefined。換圖期間與換圖失敗時仍是舊等級。 */
  readonly bodyLevel: BodyLevel | undefined;
}

interface StageViewProps {
  readonly kitten: KittenView;
  /** 體型等級（PRD §8.C.6）；省略為 0。 */
  readonly bodyLevel?: BodyLevel | undefined;
  /** 失敗訊息要掛到哪個容器（缺省掛在舞台自身）；首頁傳房間舞台。 */
  readonly messageHost?: RefObject<HTMLElement | null> | undefined;
  readonly stageRef?: Ref<HomeStageHandle> | undefined;
  /** 舞台（重新）就緒：呼叫端重送目前姿勢與危急旗標。 */
  readonly onReady?: (() => void) | undefined;
  /** 舞台已就緒或載入失敗時回報 true，開始載入時回報 false（#404）。 */
  readonly onSettled?: ((settled: boolean) => void) | undefined;
  /** 目前舞台能否側走（#292）：在 onReady 之前回報；換貓、卸載或失敗時立即回報 false。 */
  readonly onSideReady?: ((ready: boolean) => void) | undefined;
  readonly onStageTap?: ((region: TouchRegion) => void) | undefined;
}

const BASE_INPUTS: StageVmPatch = {
  coreAnimIndex: 0,
  isSleeping: false,
  isHealthCritical: false,
  tailStateIndex: 0,
  eyelidExprIndex: 0,
  mouthExprIndex: 0,
  blinkTrigger: false,
  lookX: 0,
  lookY: 0,
  turnDir: 0,
  petTilt: 0,
  localMotionIndex: 0,
};

const PET_PATCHES: Readonly<Record<TouchRegion, StageVmPatch>> = {
  head: { ...BASE_INPUTS, coreAnimIndex: 5, eyelidExprIndex: 1, ...TOUCH_REACTIONS.head },
  back: { ...BASE_INPUTS, coreAnimIndex: 5, eyelidExprIndex: 1, ...TOUCH_REACTIONS.back },
  tail: { ...BASE_INPUTS, ...TOUCH_REACTIONS.tail, blinkTrigger: true },
};
const SLEEP_PATCH: StageVmPatch = { ...BASE_INPUTS, coreAnimIndex: 3, isSleeping: true, eyelidExprIndex: 2, tailStateIndex: 6 };
const HISS_PATCH: StageVmPatch = buildHissPatch();
const PLAY_PATCH: StageVmPatch = { ...BASE_INPUTS, coreAnimIndex: 7, tailStateIndex: 1 };
const EAT_PATCH: StageVmPatch = { ...BASE_INPUTS, coreAnimIndex: 4, mouthExprIndex: 2, tailStateIndex: 3 };

function actionPatch(index: number, region: TouchRegion | undefined): StageVmPatch {
  switch (index) {
    case 3: return SLEEP_PATCH;
    case 4: return EAT_PATCH;
    case 7: return PLAY_PATCH;
    case 5: return PET_PATCHES[region ?? 'head'];
    default: return BASE_INPUTS;
  }
}

function StageView({ kitten, bodyLevel = 0, messageHost, stageRef: handleRef, onReady, onSettled, onSideReady, onStageTap }: StageViewProps): React.JSX.Element {
  const body = resolveBodyVariant(kitten.kitten.genetics.appearance);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<CatStage | null>(null);
  /** 動作、睡覺或哈氣進行中：滑鼠不影響視線。 */
  const actingRef = useRef(false);
  const tracking = useRef(false);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onSettledRef = useRef(onSettled);
  onSettledRef.current = onSettled;
  const onSideReadyRef = useRef(onSideReady);
  onSideReadyRef.current = onSideReady;
  const shownLevelRef = useRef<BodyLevel | undefined>(undefined);
  /** 載入時讀當下的等級；等級改變不重建舞台。 */
  const bodyLevelRef = useRef(bodyLevel);
  bodyLevelRef.current = bodyLevel;
  const sideGateRef = useRef<SideReadyGate | null>(null);
  const restoreGaze = () => {
    if (!tracking.current) return;
    tracking.current = false;
    const { lookX, lookY } = currentPose.current;
    stageRef.current?.setGaze(lookX, lookY);
  };
  const currentPose = useRef<StageVmPatch>(BASE_INPUTS);
  const [info, setInfo] = useState<StageDebugInfo>(() => emptyInfo(kitten.kitten.kittenId));

  useImperativeHandle(handleRef, (): HomeStageHandle => {
    const write = (job: (stage: CatStage) => void): Promise<true | null> => {
      const stage = stageRef.current;
      if (stage === null) return Promise.resolve(null);
      try {
        job(stage);
        return Promise.resolve(true);
      } catch (e) {
        setInfo((cur) => ({ ...cur, phase: 'error', error: errorInfo(e) }));
        return Promise.resolve(null);
      }
    };
    const act = (patch: StageVmPatch, acting: boolean): Promise<true | null> =>
      write((stage) => {
        tracking.current = false;
        actingRef.current = acting;
        currentPose.current = patch;
        stage.applyAction(patch);
      });
    return {
      setCoreAnim: (index, region) => act(actionPatch(index, region), index !== 0),
      // 入睡姿勢由 setCoreAnim(3) 一次寫入；醒來與哈氣結束只在確實處於該狀態時寫入，不蓋掉其他動作。
      setSleeping: (value) => (!value && currentPose.current.isSleeping === true ? act(BASE_INPUTS, false) : write(() => undefined)),
      setHissing: (value) => {
        if (value) return act(HISS_PATCH, true);
        return currentPose.current === HISS_PATCH ? act(BASE_INPUTS, false) : write(() => undefined);
      },
      applyPose: (rive) =>
        rive === null
          ? act(BASE_INPUTS, false)
          : write((stage) => {
              tracking.current = false;
              actingRef.current = false;
              currentPose.current = { ...BASE_INPUTS, ...rive };
              stage.applyPose(rive);
            }),
      setTurn: (turnDir) => write((stage) => stage.setTurn(turnDir)),
      setSideWalk: (view) => {
        if (!sideWalkAllowed(sideGateRef.current, view)) return Promise.resolve(null);
        return write((stage) => {
          if (view !== null) tracking.current = false;
          stage.setSideWalk(view);
        });
      },
      setHealthCritical: (value) => write((stage) => stage.setHealthCritical(value)),
      get tailStateIndex() {
        return stageRef.current?.tailStateIndex;
      },
      get bodyLevel() {
        return shownLevelRef.current;
      },
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    let cancelled = false;
    let stage: CatStage | null = null;
    let stopMotion: (() => void) | null = null;
    const gate = openSideReadyGate((ready) => onSideReadyRef.current?.(ready));
    sideGateRef.current = gate;
    let current = emptyInfo(kitten.kitten.kittenId);
    const publish = (patch: Partial<StageDebugInfo>): void => {
      current = { ...current, ...patch };
      if (cancelled) return;
      setInfo(current);
      if (patch.phase === 'error') onSettledRef.current?.(true);
      VS_DEBUG.stage = current;
      notifyDebug();
    };
    VS_DEBUG.advanceCount = 0;
    publish({});
    onSettledRef.current?.(false);

    void (async () => {
      try {
        const p0 = performance.now();
        const level = bodyLevelRef.current;
        const slots = await loadStageSlots(kitten, () => cancelled, undefined, level);
        publish({ phase: 'loading', prepareMs: performance.now() - p0 });
        if (cancelled) return;
        const m0 = performance.now();
        const mounted = await mountWithSideFallback(
          slots,
          (used) => {
            gate.use(used);
            return mountCatStage({
              canvas,
              loadRivBytes,
              // 側面槽名稱不在 StageSlotName 內；Rive 端依槽名注入
              slots: used as MountStageOptions['slots'],
              bodyShapeIndex: bodyShapeIndexOf(resolveBodyVariant(kitten.kitten.genetics.appearance)),
              runtimeOptions: { wasmUrl, version: RIVE_RUNTIME_VERSION },
              onAdvance: () => {
                VS_DEBUG.advanceCount += 1;
              },
            });
          },
          () => cancelled,
        );
        if (cancelled) {
          mounted.dispose();
          return;
        }
        stage = mounted;
        stageRef.current = mounted;
        currentPose.current = BASE_INPUTS;
        tracking.current = false;
        actingRef.current = false;
        if (import.meta.env.DEV) Object.assign(canvas, { readVm: mounted.readInputs });
        stage.resizeToCanvas();
        const d = stage.diagnostics;
        const idle = stage.idleCheck();
        publish({
          phase: 'ready',
          mountMs: performance.now() - m0,
          slotStatuses: d.slotInjection.slots.map((s) => ({ slot: s.slot, status: s.status })),
          contractOk: stage.contractOk,
          artboard: d.artboard,
          stateMachineFound: d.stateMachineFound,
          runtimeVersion: d.runtime.version,
          coreAnimIndex: idle.coreAnimIndex,
          isIdle: idle.isIdle,
          bodyLevel: level,
        });
        stopMotion = startLifeMotion(stage, (message) => {
          gate.end();
          try {
            stopMotion?.();
          } catch {
            // VM 已失效：停止時的 setMotionMode(false) 可能再丟錯；仍須釋放舞台並回報原錯誤。
          }
          stopMotion = null;
          stageRef.current = null;
          stage?.dispose();
          stage = null;
          publish({ phase: 'error', error: { phase: 'contract', message } });
        });
        gate.confirm();
        onReadyRef.current?.();
        onSettledRef.current?.(true);
      } catch (e) {
        gate.end();
        stopMotion?.();
        stopMotion = null;
        stage?.dispose();
        stage = null;
        publish({ phase: 'error', error: errorInfo(e) });
      }
    })();

    return () => {
      cancelled = true;
      gate.end();
      if (import.meta.env.DEV) Reflect.deleteProperty(canvas, 'readVm');
      stageRef.current = null;
      stopMotion?.();
      stopMotion = null;
      stage?.dispose();
      stage = null;
      VS_DEBUG.stage = null;
      notifyDebug();
    };
  }, [kitten]);

  // 執行中體型等級改變：背景做好新圖才一次換上，期間續顯示舊圖；失敗沿用舊圖，等級再變或下次載入時再試。
  const shownLevel = info.phase === 'ready' && info.kittenId === kitten.kitten.kittenId ? info.bodyLevel : null;
  shownLevelRef.current = (shownLevel ?? undefined) as BodyLevel | undefined;
  useEffect(() => {
    const stage = stageRef.current;
    if (stage === null || shownLevel === null || shownLevel === bodyLevel) return undefined;
    let cancelled = false;
    const isCurrent = (): boolean => !cancelled && stageRef.current === stage;
    void (async () => {
      try {
        const side = sideGateRef.current?.ready === true;
        const images = await getStageImages(kitten, side ? SIDE_WALK_LOAD_OPTIONS : { enabled: false }, bodyLevel);
        // 舞台已有側面圖卻做不出新的側面圖時不換，避免正面與側面胖瘦不同。
        if (!isCurrent() || (side && !images.sideReady)) return;
        const slots = [...images.slots, ...images.sideSlots.map((s) => ({ ...s, origin: `side/${s.slot}` }))].filter((s) =>
          (BODY_LEVEL_SLOTS as readonly string[]).includes(s.slot),
        );
        if (!(await stage.replaceSlots(slots as MountStageOptions['slots'], isCurrent)) || !isCurrent()) return;
        setInfo((cur) => ({ ...cur, bodyLevel }));
        if (VS_DEBUG.stage) VS_DEBUG.stage = { ...VS_DEBUG.stage, bodyLevel };
        notifyDebug();
      } catch {
        // 沿用舊圖
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [kitten, bodyLevel, shownLevel]);

  // 外層的 ref 在子元件掛載之後才接上，因此在 passive effect 取得。
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(messageHost?.current ?? null), [messageHost]);
  // 動畫就緒前不顯示畫布，只放這隻貓已有的靜態圖；同一次更新一起換，不會同時看到兩隻。
  const waiting = info.phase === 'composing' || info.phase === 'loading';
  const still = waiting ? peekCardImageUrl(kitten, bodyLevel) : null;
  const failure = info.phase === 'error' && info.error ? (
    <div className={`stage-error ${pairClass('chip.pinkStrong')}`} role="alert" data-testid="stage-error" data-error-phase={info.error.phase}>
      <strong>舞台載入失敗（{info.error.phase}）</strong>
      <span>{info.error.message}</span>
      <span>已釋放 Rive 實例與圖片資源。</span>
    </div>
  ) : null;
  return (
    <div className="stage" data-testid="rive-stage" data-phase={info.phase} data-kitten-id={info.kittenId} onClick={event => {
      if (!onStageTap || info.phase !== 'ready') return;
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const side = stageRef.current?.sideWalk;
      const region = touchRegion(event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height, {
        offsets: BODY_LAYOUT_OFFSETS[body],
        coreAnimIndex: side ? 0 : currentPose.current.coreAnimIndex,
        localMotionIndex: side ? side.localMotionIndex : currentPose.current.localMotionIndex,
        facing: side?.turnDir === -1 ? -1 : 1,
        bodyLevel: (info.bodyLevel ?? 0) as BodyLevel,
      });
      if (region) onStageTap(region);
    }} onPointerLeave={restoreGaze} onPointerCancel={restoreGaze} onPointerMove={event => {
      if (!onStageTap || event.pointerType !== 'mouse' || actingRef.current) return;
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect?.width || !rect.height) return;
      const clamp = (n: number) => Math.max(-1, Math.min(1, n));
      const pose = currentPose.current;
      if (!stageRef.current || stageRef.current.sideWalk || pose.isSleeping || pose.coreAnimIndex !== 0 || pose.localMotionIndex !== 0) return;
      tracking.current = true;
      stageRef.current.setGaze(
        clamp(2 * (event.clientX - rect.left) / rect.width - 1),
        clamp(2 * (event.clientY - rect.top) / rect.height - 1),
      );
    }}>
      <canvas ref={canvasRef} className="stage-canvas" width={INJECT_RESOLUTION} height={INJECT_RESOLUTION} hidden={info.phase === 'error'} aria-label="Rive 貓咪舞台" style={waiting ? { opacity: 0 } : undefined} />
      {still === null ? null : <img className="stage-still" src={still} alt="" aria-hidden="true" data-testid="stage-still" />}
      {/* 首頁的舞台包在跟著貓移動的圖層裡；失敗訊息改掛到房間舞台，才不會跟著移動或超出舞台。 */}
      {host === null ? failure : createPortal(failure, host)}
    </div>
  );
}

/** 依小貓切換時以 `key` 重建（先 dispose 舊實例再建立新實例）。 */
export function RiveStage(props: StageViewProps): React.JSX.Element {
  return <StageView key={props.kitten.kitten.kittenId} {...props} />;
}
