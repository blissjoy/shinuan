/**
 * Rive 舞台元件（E6：全站唯一 Rive 舞台；單隻小貓頁與 Home 共用此元件，同一時間最多 1 個 Rive 實例）。
 *
 * Q3 規則①：本目錄（`src/rive-stage/`）是全 App 唯一 import `@shinuan/cat-rive-web`、`@rive-app/webgl2` 的地方。
 * 錯誤（合成失敗、資產讀取失敗、`.riv` 讀取失敗、Rive 載入失敗、槽位注入失敗）一律於畫面顯示並釋放資源。
 */
import { bodyShapeIndexOf, touchRegion, TOUCH_REACTIONS, type TouchRegion } from '@shinuan/cat-rive-bridge';
import runtimePackage from '@rive-app/webgl2/package.json';
import wasmUrl from '@rive-app/webgl2/rive.wasm?url';
import type { KittenView } from '@shinuan/adoption-flow';
import { useEffect, useRef, useState } from 'react';
import { getStageSlots } from '../compositing/compose-service';
import { fetchBytes } from '../compositing/browser-codec';
import { parseRivManifest, verifyRivAgainstManifest } from '@shinuan/cat-rive-web';
import { RIV_FILE_URLS, RIV_MANIFEST_URL } from '../compositing/asset-urls';
import { activeFault } from '../compositing/faults';
import { CompositingError } from '../compositing/kitten-compositor';
import { VS_DEBUG, notifyDebug, type StageDebugInfo } from '../debug/vs-debug';
import { BODY_LAYOUT_OFFSETS, resolveBodyVariant } from '../view-model/snapshot-layout';
import { pairClass } from '../view-model/ui-tokens';
import { INJECT_RESOLUTION } from '../compositing/kitten-compositor';
import { StageError, mountCatStage, type CatStage, type StageVmPatch } from './stage-controller';
import { startLifeMotion } from './life-motion-timer';
import { HISS_MS, buildHissPatch, composeHissPoke, createPokeHissTracker } from './poke-hiss';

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
  };
}

function errorInfo(e: unknown): { phase: string; message: string } {
  if (e instanceof StageError || e instanceof CompositingError) return { phase: e.phase, message: e.message };
  return { phase: 'unknown', message: e instanceof Error ? e.message : String(e) };
}

export type HomeCatAction = 'idle' | 'pet' | 'back' | 'tail' | 'water' | 'eat' | 'sleep' | 'belly_roll';

interface StageViewProps {
  readonly kitten: KittenView;
  readonly actionCommand?: { readonly seq: number; readonly action: HomeCatAction } | null | undefined;
  readonly autonomous?: boolean | undefined;
  readonly onStageTap?: ((region: TouchRegion) => void) | undefined;
  /** #188／D-263-60 W2：外部推入的健康危急旗標，預設 false（網頁版目前無資料來源，屬 #338）。 */
  readonly isHealthCritical?: boolean | undefined;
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

const ACTION_PATCHES: Readonly<Record<HomeCatAction, StageVmPatch>> = {
  idle: { ...BASE_INPUTS },
  pet: { ...BASE_INPUTS, coreAnimIndex: 5, eyelidExprIndex: 1, ...TOUCH_REACTIONS.head },
  back: { ...BASE_INPUTS, coreAnimIndex: 5, eyelidExprIndex: 1, ...TOUCH_REACTIONS.back },
  tail: { ...BASE_INPUTS, ...TOUCH_REACTIONS.tail, blinkTrigger: true },
  water: { ...BASE_INPUTS, lookY: 0.65, tailStateIndex: 3 },
  eat: { ...BASE_INPUTS, coreAnimIndex: 4, mouthExprIndex: 2, tailStateIndex: 3 },
  sleep: { ...BASE_INPUTS, coreAnimIndex: 3, isSleeping: true, eyelidExprIndex: 2, tailStateIndex: 6 },
  belly_roll: { ...BASE_INPUTS, localMotionIndex: 5, eyelidExprIndex: 1, tailStateIndex: 1 },
};

const AUTONOMOUS_SCRIPT: ReadonlyArray<StageVmPatch> = [
  { ...BASE_INPUTS, tailStateIndex: 3, lookX: 0.55, lookY: 0.1, blinkTrigger: true },
  { ...BASE_INPUTS, coreAnimIndex: 2, lookX: -0.5, lookY: 0.15 },
  { ...BASE_INPUTS, coreAnimIndex: 1, tailStateIndex: 1, turnDir: 0.7, lookX: 0.3 },
  { ...BASE_INPUTS, eyelidExprIndex: 1, tailStateIndex: 1, blinkTrigger: true },
  { ...BASE_INPUTS, coreAnimIndex: 3, isSleeping: true, eyelidExprIndex: 2, tailStateIndex: 6 },
  { ...BASE_INPUTS, blinkTrigger: true },
];

function StageView({ kitten, actionCommand, autonomous = false, onStageTap, isHealthCritical = false }: StageViewProps): React.JSX.Element {
  const body = resolveBodyVariant(kitten.kitten.genetics.appearance);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<CatStage | null>(null);
  const manualLockUntilRef = useRef<number>(0);
  const sleepingRef = useRef<boolean>(false);
  const tracking = useRef(false);
  const pokeTracker = useRef(createPokeHissTracker(() => performance.now()));
  const hissTimerRef = useRef<number | null>(null);
  const endHiss = (restore: boolean) => {
    if (hissTimerRef.current !== null) window.clearTimeout(hissTimerRef.current);
    hissTimerRef.current = null;
    pokeTracker.current.cancel();
    if (restore) {
      currentPose.current = ACTION_PATCHES.idle;
      stageRef.current?.applyAction(ACTION_PATCHES.idle);
    }
  };
  const startHiss = () => {
    const patch = buildHissPatch();
    tracking.current = false;
    currentPose.current = patch;
    manualLockUntilRef.current = performance.now() + HISS_MS;
    stageRef.current?.applyAction(patch);
    hissTimerRef.current = window.setTimeout(() => {
      hissTimerRef.current = null;
      if (!sleepingRef.current) endHiss(true);
    }, HISS_MS);
  };
  const restoreGaze = () => {
    if (!tracking.current) return;
    tracking.current = false;
    const { lookX, lookY } = currentPose.current;
    stageRef.current?.setGaze(lookX, lookY);
  };
  const currentPose = useRef<StageVmPatch>(BASE_INPUTS);
  const [info, setInfo] = useState<StageDebugInfo>(() => emptyInfo(kitten.kitten.kittenId));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    let cancelled = false;
    let stage: CatStage | null = null;
    let stopMotion: (() => void) | null = null;
    let current = emptyInfo(kitten.kitten.kittenId);
    const publish = (patch: Partial<StageDebugInfo>): void => {
      current = { ...current, ...patch };
      if (cancelled) return;
      setInfo(current);
      VS_DEBUG.stage = current;
      notifyDebug();
    };
    VS_DEBUG.advanceCount = 0;
    publish({});

    void (async () => {
      try {
        const p0 = performance.now();
        const slots = await getStageSlots(kitten);
        publish({ phase: 'loading', prepareMs: performance.now() - p0 });
        if (cancelled) return;
        const m0 = performance.now();
        const mounted = await mountCatStage({
          canvas,
          loadRivBytes,
          slots,
          bodyShapeIndex: bodyShapeIndexOf(resolveBodyVariant(kitten.kitten.genetics.appearance)),
          runtimeOptions: { wasmUrl, version: RIVE_RUNTIME_VERSION },
          onAdvance: () => {
            VS_DEBUG.advanceCount += 1;
          },
        });
        if (cancelled) {
          mounted.dispose();
          return;
        }
        stage = mounted;
        stageRef.current = mounted;
        currentPose.current = BASE_INPUTS;
        tracking.current = false;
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
        });
        stopMotion = startLifeMotion(stage, (message) => {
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
      } catch (e) {
        stopMotion?.();
        stopMotion = null;
        stage?.dispose();
        stage = null;
        publish({ phase: 'error', error: errorInfo(e) });
      }
    })();

    return () => {
      cancelled = true;
      if (import.meta.env.DEV) Reflect.deleteProperty(canvas, 'readVm');
      stageRef.current = null;
      if (hissTimerRef.current !== null) window.clearTimeout(hissTimerRef.current);
      hissTimerRef.current = null;
      stopMotion?.();
      stopMotion = null;
      stage?.dispose();
      stage = null;
      VS_DEBUG.stage = null;
      notifyDebug();
    };
  }, [kitten]);

  useEffect(() => {
    if (!actionCommand || info.phase !== 'ready' || !stageRef.current) return;
    const patch = ACTION_PATCHES[actionCommand.action];
    const hissPoke = pokeTracker.current.isHissing() &&
      (actionCommand.action === 'pet' || actionCommand.action === 'back' || actionCommand.action === 'tail');
    if (!hissPoke) endHiss(false);
    sleepingRef.current = actionCommand.action === 'sleep';
    manualLockUntilRef.current = performance.now() + (actionCommand.action === 'sleep' ? 20000 : 4500);
    tracking.current = false;
    const shown = hissPoke ? composeHissPoke(patch) : patch;
    currentPose.current = shown;
    stageRef.current.applyAction(shown);
    if (actionCommand.action !== 'sleep' && actionCommand.action !== 'idle') {
      const timer = window.setTimeout(() => {
        if (!sleepingRef.current) {
          // 哈氣尚未結束則回哈氣 patch（哈氣自有 4 秒計時器回 idle）。
          const back = pokeTracker.current.isHissing() ? buildHissPatch() : ACTION_PATCHES.idle;
          currentPose.current = back;
          stageRef.current?.applyAction(back);
        }
      }, 3600);
      return () => window.clearTimeout(timer);
    }
    return undefined;
  }, [actionCommand, info.phase]);

  useEffect(() => {
    if (info.phase !== 'ready') return;
    try {
      stageRef.current?.setHealthCritical(isHealthCritical);
    } catch (e) {
      // N3：攔截 StageError，以舞台錯誤狀態呈現（與掛載失敗同一格式）。
      setInfo((cur) => ({ ...cur, phase: 'error', error: errorInfo(e) }));
    }
  }, [isHealthCritical, info.phase]);

  useEffect(() => {
    if (!autonomous || info.phase !== 'ready') return undefined;
    let step = 0;
    const timer = window.setInterval(() => {
      if (!stageRef.current || sleepingRef.current || pokeTracker.current.isHissing()) return;
      if (performance.now() < manualLockUntilRef.current) return;
      const patch = AUTONOMOUS_SCRIPT[step % AUTONOMOUS_SCRIPT.length]!;
      step += 1;
      tracking.current = false;
      currentPose.current = patch;
      stageRef.current.applyAction(patch);
    }, 4200);
    return () => window.clearInterval(timer);
  }, [autonomous, info.phase]);

  return (
    <div className="stage" data-testid="rive-stage" data-phase={info.phase} data-kitten-id={info.kittenId} onClick={event => {
      if (!onStageTap || info.phase !== 'ready' || sleepingRef.current) return;
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      const region = touchRegion(event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height, {
        offsets: BODY_LAYOUT_OFFSETS[body],
        coreAnimIndex: currentPose.current.coreAnimIndex,
        localMotionIndex: currentPose.current.localMotionIndex,
      });
      if (!region) return;
      const result = pokeTracker.current.poke(region);
      if (result === 'hiss') startHiss();
      else onStageTap(region); // normal 與哈氣中（ignored，不計戳）皆播摸摸；哈氣中由 action effect 合成哈氣 patch
    }} onPointerLeave={restoreGaze} onPointerCancel={restoreGaze} onPointerMove={event => {
      if (!onStageTap || event.pointerType !== 'mouse' || sleepingRef.current || pokeTracker.current.isHissing() ||
          performance.now() < manualLockUntilRef.current) return;
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect?.width || !rect.height) return;
      const clamp = (n: number) => Math.max(-1, Math.min(1, n));
      const pose = currentPose.current;
      if (!stageRef.current || pose.isSleeping || pose.coreAnimIndex !== 0 || pose.localMotionIndex !== 0) return;
      tracking.current = true;
      stageRef.current.setGaze(
        clamp(2 * (event.clientX - rect.left) / rect.width - 1),
        clamp(2 * (event.clientY - rect.top) / rect.height - 1),
      );
    }}>
      <canvas ref={canvasRef} className="stage-canvas" width={INJECT_RESOLUTION} height={INJECT_RESOLUTION} hidden={info.phase === 'error'} aria-label="Rive 貓咪舞台" />
      {info.phase === 'composing' || info.phase === 'loading' ? (
        <p className={`stage-status ${pairClass('page.textSecondary')}`} data-testid="stage-loading">
          {info.phase === 'composing' ? '正在為小貓上色…' : '正在載入 Rive 動畫…'}
        </p>
      ) : null}
      {info.phase === 'error' && info.error ? (
        <div className={`stage-error ${pairClass('chip.pinkStrong')}`} role="alert" data-testid="stage-error" data-error-phase={info.error.phase}>
          <strong>舞台載入失敗（{info.error.phase}）</strong>
          <span>{info.error.message}</span>
          <span>已釋放 Rive 實例與圖片資源。</span>
        </div>
      ) : null}
    </div>
  );
}

/** 依小貓切換時以 `key` 重建（先 dispose 舊實例再建立新實例）。 */
export function RiveStage(props: StageViewProps): React.JSX.Element {
  return <StageView key={props.kitten.kitten.kittenId} {...props} />;
}
