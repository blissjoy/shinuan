/**
 * Rive 舞台元件（E6：全站唯一 Rive 舞台；單隻小貓頁與 Home 共用此元件，同一時間最多 1 個 Rive 實例）。
 *
 * Q3 規則①：本目錄（`src/rive-stage/`）是全 App 唯一 import `@shinuan/cat-rive-web`、`@rive-app/webgl2` 的地方。
 * 錯誤（合成失敗、資產讀取失敗、`.riv` 讀取失敗、Rive 載入失敗、槽位注入失敗）一律於畫面顯示並釋放資源。
 */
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
import { pairClass } from '../view-model/ui-tokens';
import { INJECT_RESOLUTION } from '../compositing/kitten-compositor';
import { StageError, mountCatStage, type CatStage } from './stage-controller';

export const RIVE_RUNTIME_VERSION: string = runtimePackage.version;

async function loadRivBytes(): Promise<Uint8Array> {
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

interface StageViewProps {
  readonly kitten: KittenView;
}

function StageView({ kitten }: StageViewProps): React.JSX.Element {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [info, setInfo] = useState<StageDebugInfo>(() => emptyInfo(kitten.kitten.kittenId));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    let cancelled = false;
    let stage: CatStage | null = null;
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
      } catch (e) {
        stage?.dispose();
        stage = null;
        publish({ phase: 'error', error: errorInfo(e) });
      }
    })();

    return () => {
      cancelled = true;
      stage?.dispose();
      stage = null;
      VS_DEBUG.stage = null;
      notifyDebug();
    };
  }, [kitten]);

  return (
    <div className="stage" data-testid="rive-stage" data-phase={info.phase} data-kitten-id={info.kittenId}>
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
export function RiveStage({ kitten }: StageViewProps): React.JSX.Element {
  return <StageView key={kitten.kitten.kittenId} kitten={kitten} />;
}
