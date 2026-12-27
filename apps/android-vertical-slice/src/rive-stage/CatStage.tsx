/**
 * Rive Data Binding 單實例舞台元件。
 *
 * - slots 為 null 時不掛載；slots／kittenKey 改變或卸載時 dispose 舊實例（mountStage 另有單實例保證）。
 * - 成功後 `<RiveView dataBind={instance} file={file} />`；以 onLayout＋measureInWindow 回報舞台螢幕座標。
 * - 以 forwardRef 暴露 controller（setCoreAnim、setSleeping、readState）。
 * - 不呼叫任何螢幕方向 API。
 */

import type { RiveValues } from '@shinuan/pet-session';
import { SIDE_SLOT_NAMES } from '@shinuan/cat-compositor';
import type { SideWalkView, TouchRegion } from '@shinuan/cat-rive-bridge';
import { forwardRef, type ComponentRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { useSystemReduceMotion } from '../platform/reduce-motion';
import { AppState, StyleSheet, View } from 'react-native';
import { Fit, RiveView, type RiveFile, type ViewModelInstance } from '@rive-app/react-native';
import type { EncodedSlot } from '../compose/kitten-compositor';
import { mountWithSideFallback, type StageInjectSlot } from '../screens/hooks';
import { STAGE_TIMING, perfNow } from '../perf/stage-timing-runtime';
import { ARTBOARD_NAME, STATE_MACHINE_NAME } from './contract';
import { loadRivBytes } from './rive-assets';
import { riveFactory } from './rive-factory';
import {
  StageError,
  mountStage,
  type CoreAnimResult,
  type StageHandle,
  type StagePhase,
  type StageState,
  type ExpressionState,
} from './stage-controller';

export interface StageRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface StageSnapshot {
  kittenKey: string;
  justMounted?: boolean;
  status: 'idle' | 'loading' | 'ready' | 'error';
  coreAnimIndex: number | null;
  isSleeping: boolean | null;
  error: { phase: StagePhase | 'unknown'; message: string } | null;
}

export interface CatStageController {
  setCoreAnim(index: number, region?: TouchRegion): Promise<CoreAnimResult | null>;
  setSleeping(value: boolean): Promise<boolean | null>;
  /** 連戳尾巴哈氣（mouth 4、tail 4）；結束傳 false 恢復。 */
  setHissing(value: boolean): Promise<boolean | null>;
  /** 健康危急旗標（#188；值由 App 讀 Game Core display.isHealthCritical 推入）。 */
  setHealthCritical(value: boolean): Promise<boolean | null>;
  /** 套用沒互動時的姿勢；null＝離開姿勢，回到站立（#338）。 */
  applyPose(rive: RiveValues | null): Promise<boolean | null>;
  setTurn(turnDir: number): Promise<boolean | null>;
  /** 側走（#292）；null＝離開側面，恢復目前姿勢。舞台沒有完整側面圖時不寫入並回 false。不回報狀態快照，走動中會連續呼叫。 */
  setSideWalk(view: SideWalkView | null): Promise<boolean | null>;
  /** 舞台目前顯示的尾巴狀態（#292）；舞台未就緒為 undefined。 */
  readonly tailStateIndex: number | undefined;
  readState(): Promise<StageState | null>;
  /** 讀回 Track 3 eyelidExprIndex／mouthExprIndex（#183，供實機驗收）。 */
  readExpression(): Promise<ExpressionState | null>;
}

export interface CatStageProps {
  slots: StageInjectSlot[] | null;
  kittenKey: string;
  /** 體型骨架（`bodyShapeIndexOf(appearance.body)`）；必填，避免漏傳時短腿貓以一般骨架顯示。 */
  bodyShapeIndex: number;
  onState?: (s: StageSnapshot) => void;
  onStageRect?: (rect: StageRect | null) => void;
  /** 目前舞台能否側走（#292）：在 `justMounted` 之前回報；換貓、卸載或失敗時立即回報 false。 */
  onSideReady?: (ready: boolean) => void;
}

type Handle = StageHandle<RiveFile, ViewModelInstance>;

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

export const CatStage = forwardRef<CatStageController, CatStageProps>(function CatStage(
  { slots, kittenKey, bodyShapeIndex, onState, onStageRect, onSideReady },
  ref,
) {
  const [stage, setStage] = useState<Handle | null>(null);
  const reduced = useSystemReduceMotion();
  useEffect(() => {
    if (!stage) return;
    let running: boolean | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    const update = (state: string | null | undefined) => {
      const active = state === 'active';
      if (running === active) return;
      running = active;
      clearInterval(timer);
      stage.setMotionMode(active, reduced);
      if (!active) return;
      let previous = perfNow();
      timer = setInterval(() => {
        const now = perfNow();
        try {
          stage.tickMotion(now - previous);
          previous = now;
        } catch (error) {
          clearInterval(timer);
          sideGateRef.current?.end();
          const message = error instanceof Error ? error.message : String(error);
          onStateRef.current?.({
            kittenKey, status: 'error', coreAnimIndex: null, isSleeping: null,
            error: { phase: 'contract', message: 'LifeMotion VM: ' + message },
          });
        }
      }, reduced ? 250 : 50);
    };
    const subscription = AppState.addEventListener('change', update);
    update(AppState.currentState);
    return () => {
      subscription.remove();
      clearInterval(timer);
      stage.setMotionMode(false, reduced);
    };
  }, [stage, reduced, kittenKey]);
  const handleRef = useRef<Handle | null>(null);
  const sideGateRef = useRef<SideReadyGate | null>(null);
  const viewRef = useRef<ComponentRef<typeof View>>(null);
  const onStateRef = useRef(onState);
  const onRectRef = useRef(onStageRect);
  const onSideReadyRef = useRef(onSideReady);
  onStateRef.current = onState;
  onRectRef.current = onStageRect;
  onSideReadyRef.current = onSideReady;

  const emit = useCallback((s: StageSnapshot) => onStateRef.current?.(s), []);

  useEffect(() => {
    if (!slots) {
      emit({ kittenKey, status: 'idle', coreAnimIndex: null, isSleeping: null, error: null });
      return undefined;
    }
    let cancelled = false;
    let mine: Handle | null = null;
    const gate = openSideReadyGate((ready) => onSideReadyRef.current?.(ready));
    sideGateRef.current = gate;
    emit({ kittenKey, status: 'loading', coreAnimIndex: null, isSleeping: null, error: null });
    void (async () => {
      try {
        const rivBytes = await loadRivBytes();
        const h = await mountWithSideFallback(
          slots,
          // 側面槽同樣以 fileUri 載入；mountStage 依槽名決定要注入哪些
          (used) => {
            gate.use(used);
            return mountStage({ rivBytes, slots: used as readonly EncodedSlot[], bodyShapeIndex }, riveFactory);
          },
          () => cancelled,
        );
        if (cancelled) {
          await h.dispose();
          return;
        }
        mine = h;
        handleRef.current = h;
        setStage(h);
        const st = await h.readState();
        if (!cancelled) {
          STAGE_TIMING.endStage('ready', kittenKey); // #182：舞台就緒（stageReadyAfterAdoptMs 終點）
          gate.confirm();
          emit({ kittenKey, status: 'ready', justMounted: true, ...st, error: null });
        }
      } catch (e) {
        if (cancelled) return;
        gate.end();
        STAGE_TIMING.endStage('error', kittenKey);
        const phase = e instanceof StageError ? e.phase : 'unknown';
        const message = e instanceof Error ? e.message : String(e);
        emit({ kittenKey, status: 'error', coreAnimIndex: null, isSleeping: null, error: { phase, message } });
      }
    })();
    return () => {
      cancelled = true;
      gate.end();
      setStage(null);
      if (handleRef.current === mine) handleRef.current = null;
      if (mine) void mine.dispose();
    };
  }, [slots, kittenKey, bodyShapeIndex, emit]);

  useEffect(
    () => () => {
      onRectRef.current?.(null);
    },
    [],
  );

  useImperativeHandle(
    ref,
    () => ({
      async setCoreAnim(index, region) {
        const h = handleRef.current;
        if (!h) return null;
        const r = await h.setCoreAnim(index, region);
        if (handleRef.current !== h) return null;
        const st = await h.readState();
        if (handleRef.current === h) emit({ kittenKey, status: 'ready', ...st, error: null });
        return r;
      },
      async setSleeping(value) {
        const h = handleRef.current;
        if (!h) return null;
        const r = await h.setSleeping(value);
        if (handleRef.current !== h) return null;
        const st = await h.readState();
        if (handleRef.current === h) emit({ kittenKey, status: 'ready', ...st, error: null });
        return r;
      },
      async setHissing(value) {
        const h = handleRef.current;
        return h ? h.setHissing(value) : null;
      },
      async setHealthCritical(value) {
        const h = handleRef.current;
        return h ? h.setHealthCritical(value) : null;
      },
      async applyPose(rive) {
        const h = handleRef.current;
        if (!h) return null;
        const r = await h.applyPose(rive);
        if (handleRef.current !== h) return null;
        const st = await h.readState();
        if (handleRef.current === h) emit({ kittenKey, status: 'ready', ...st, error: null });
        return r;
      },
      async setTurn(turnDir) {
        const h = handleRef.current;
        return h ? h.setTurn(turnDir) : null;
      },
      async setSideWalk(view) {
        const h = handleRef.current;
        if (!h) return null;
        return sideWalkAllowed(sideGateRef.current, view) ? h.setSideWalk(view) : false;
      },
      get tailStateIndex() {
        return handleRef.current?.tailStateIndex;
      },
      async readState() {
        const h = handleRef.current;
        return h ? h.readState() : null;
      },
      async readExpression() {
        const h = handleRef.current;
        return h ? h.readExpression() : null;
      },
    }),
    [emit, kittenKey],
  );

  const onLayout = useCallback(() => {
    viewRef.current?.measureInWindow((x, y, width, height) => {
      onRectRef.current?.({ x, y, width, height });
    });
  }, []);

  return (
    <View ref={viewRef} style={styles.root} onLayout={onLayout} collapsable={false}>
      {stage ? (
        <RiveView
          file={stage.file}
          dataBind={stage.instance}
          artboardName={ARTBOARD_NAME}
          stateMachineName={STATE_MACHINE_NAME}
          autoPlay
          fit={Fit.Contain}
          style={styles.rive}
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  rive: { flex: 1 },
});
