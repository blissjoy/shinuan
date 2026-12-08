/**
 * SHINUAN-RIVE-DATABIND-S21-2B（#170）階段 1：Android 端擴充版 Data Binding probe 畫面。
 *
 * - 以 `RiveFileFactory.fromResource('databind_probe_ext', referencedAssets)` 載入 `res/raw/databind_probe_ext.riv`
 *   （預設 `experimental` backend，不切換 backend），`dataBind={instance}` 綁定 ProbeExtVM 預設實例。
 * - ProbeExtVM：`num`（Number）、`flag`（Boolean）、`fire`（Trigger）、`blend`（Number，驅動 BlendState1DViewModel）。
 * - 17 個 referenced ImageAsset：以 `uniqueName`（`<slot>-<1..17>`）為鍵，指向電腦端推送的高對比 PNG
 *   （`<DEVICE_BASE_DIR>/probe-ext/<slot>.png`），交給 Runtime；Runtime 逐一寫 Logcat `Image '<uniqueName>' registered`。
 * - 電腦端以深層連結 `shinuanspike://c?cmd=dbx-...` 下指令，結果以 `[ShinuanDbxExt] <事件> <JSON>` 寫入 Logcat（tag ReactNativeJS）。
 *   指令：`dbx-set&prop=<num|blend>&v=<數字>&tag=`、`dbx-flag&v=<0|1>&tag=`、`dbx-fire&tag=`、`dbx-read&tag=`、`dbx-reload`。
 * - 不使用 State Machine Inputs API。
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import {
  Fit,
  RiveFileFactory,
  RiveView,
  type RiveError,
  type RiveFile,
  type RiveViewRef,
  type ViewModelBooleanProperty,
  type ViewModelInstance,
  type ViewModelNumberProperty,
  type ViewModelTriggerProperty,
} from '@rive-app/react-native';
import { DEVICE_BASE_DIR, SLOT_NAMES, slotUniqueName } from './contract';

export const DBX_LOG_PREFIX = '[ShinuanDbxExt]';
const RESOURCE_NAME = 'databind_probe_ext';
const ARTBOARD = 'DatabindProbeExtRoot';
const STATE_MACHINE = 'ProbeExtSM';
const PROBE_DIR = `${DEVICE_BASE_DIR}/probe-ext`;

type Json = null | boolean | number | string | Json[] | { [k: string]: Json | undefined };

function log(event: string, data: Json): void {
  console.log(`${DBX_LOG_PREFIX} ${event} ${JSON.stringify(data)}`);
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

interface Loaded {
  readonly file: RiveFile;
  readonly instance: ViewModelInstance;
  readonly num: ViewModelNumberProperty;
  readonly blend: ViewModelNumberProperty;
  readonly flag: ViewModelBooleanProperty;
  readonly fire: ViewModelTriggerProperty;
  readonly unlisten: Array<() => void>;
  readonly runId: string;
  readonly fireCount: { n: number };
}

function parseDbxCommand(url: string): Record<string, string> | null {
  const m = /^shinuanspike:\/\/c\?(.*)$/.exec(url);
  if (!m) return null;
  const q: Record<string, string> = {};
  for (const part of (m[1] ?? '').split('&')) {
    if (!part) continue;
    const i = part.indexOf('=');
    q[decodeURIComponent(i < 0 ? part : part.slice(0, i))] = decodeURIComponent(i < 0 ? '' : part.slice(i + 1));
  }
  return (q.cmd ?? '').startsWith('dbx-') ? q : null;
}

export function DatabindProbeExt() {
  const [status, setStatus] = useState('尚未載入');
  const [lastWrite, setLastWrite] = useState<string>('-');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const loadedRef = useRef<Loaded | null>(null);
  const loadSeq = useRef(0);
  const viewReadyLogged = useRef<string | null>(null);

  const release = useCallback((reason: string) => {
    const cur = loadedRef.current;
    loadedRef.current = null;
    setLoaded(null);
    if (!cur) return;
    for (const u of cur.unlisten) {
      try {
        u();
      } catch (e) {
        log('RELEASE_WARN', { step: 'unlisten', message: errMsg(e) });
      }
    }
    try {
      cur.file.dispose();
    } catch (e) {
      log('RELEASE_WARN', { step: 'dispose', message: errMsg(e) });
    }
    log('RELEASED', { reason, runId: cur.runId });
  }, []);

  const load = useCallback(async () => {
    const seq = ++loadSeq.current;
    const runId = String(Date.now());
    release('reload');
    setStatus('載入中…');
    const referencedAssets: Record<string, { sourceUrl: string; type: 'image' }> = {};
    for (const slot of SLOT_NAMES) referencedAssets[slotUniqueName(slot)] = { sourceUrl: `file://${PROBE_DIR}/${slot}.png`, type: 'image' };
    let file: RiveFile | null = null;
    try {
      file = await RiveFileFactory.fromResource(RESOURCE_NAME, referencedAssets, false);
      const artboardNames = await file.getArtboardNamesAsync();
      const viewModelNames = await file.getViewModelNamesAsync();
      const vm = await file.defaultArtboardViewModelAsync();
      if (!vm) throw new Error('defaultArtboardViewModelAsync 回傳 undefined（Artboard 未綁定 ViewModel）');
      const props = await vm.getPropertiesAsync();
      const instance = await vm.createDefaultInstanceAsync();
      if (!instance) throw new Error('createDefaultInstanceAsync 回傳 undefined');
      const num = instance.numberProperty('num');
      const blend = instance.numberProperty('blend');
      const flag = instance.booleanProperty('flag');
      const fire = instance.triggerProperty('fire');
      if (!num || !blend || !flag || !fire) throw new Error(`ProbeExtVM 缺少屬性：num=${!!num} blend=${!!blend} flag=${!!flag} fire=${!!fire}`);
      if (seq !== loadSeq.current) {
        file.dispose();
        log('LOAD_SUPERSEDED', { runId });
        return;
      }
      const fireCount = { n: 0 };
      const unlisten = [
        num.addListener((v) => log('LISTENER', { runId, prop: 'num', value: v })),
        blend.addListener((v) => log('LISTENER', { runId, prop: 'blend', value: v })),
        flag.addListener((v) => log('LISTENER', { runId, prop: 'flag', value: v })),
        fire.addListener(() => {
          fireCount.n++;
          log('LISTENER', { runId, prop: 'fire', count: fireCount.n });
        }),
      ];
      const initial = { num: await num.getValueAsync(), blend: await blend.getValueAsync(), flag: await flag.getValueAsync() };
      const next: Loaded = { file, instance, num, blend, flag, fire, unlisten, runId, fireCount };
      loadedRef.current = next;
      setLoaded(next);
      setStatus('已載入');
      log('LOAD_OK', {
        runId,
        backend: RiveFileFactory.getBackend(),
        artboardNames,
        viewModelNames,
        properties: props.map((p) => ({ name: p.name, type: String(p.type) })),
        injectedKeys: Object.keys(referencedAssets),
        initial,
      });
    } catch (e) {
      try {
        file?.dispose();
      } catch {
        // 載入失敗後的釋放失敗不遮蔽原始錯誤
      }
      setStatus(`載入失敗：${errMsg(e)}`);
      log('LOAD_ERROR', { runId, message: errMsg(e) });
    }
  }, [release]);

  const setNumber = useCallback(async (prop: 'num' | 'blend', v: number, tag: string) => {
    const cur = loadedRef.current;
    if (!cur) return log('DBX_SET', { tag, prop, written: v, ok: false, error: '尚未載入' });
    const t0 = Date.now();
    try {
      await cur[prop].setValueAsync(v);
      const readBack = await cur[prop].getValueAsync();
      setLastWrite(`${prop} 寫入 ${v} → 讀回 ${readBack}`);
      // Number 以 float32 儲存：容許相對 1e-6 內的捨入誤差（精確值如 0、±1、5、6 仍須完全相等）
      const ok = Math.abs(readBack - v) <= 1e-6 * Math.max(1, Math.abs(v));
      log('DBX_SET', { tag, prop, runId: cur.runId, written: v, readBack, ok, exact: readBack === v, elapsedMs: Date.now() - t0 });
    } catch (e) {
      log('DBX_SET', { tag, prop, runId: cur.runId, written: v, ok: false, error: errMsg(e) });
    }
  }, []);

  const setFlag = useCallback(async (v: boolean, tag: string) => {
    const cur = loadedRef.current;
    if (!cur) return log('DBX_FLAG', { tag, written: v, ok: false, error: '尚未載入' });
    try {
      await cur.flag.setValueAsync(v);
      const readBack = await cur.flag.getValueAsync();
      setLastWrite(`flag 寫入 ${String(v)} → 讀回 ${String(readBack)}`);
      log('DBX_FLAG', { tag, runId: cur.runId, written: v, readBack, ok: readBack === v });
    } catch (e) {
      log('DBX_FLAG', { tag, runId: cur.runId, written: v, ok: false, error: errMsg(e) });
    }
  }, []);

  const fire = useCallback((tag: string) => {
    const cur = loadedRef.current;
    if (!cur) return log('DBX_FIRE', { tag, ok: false, error: '尚未載入' });
    try {
      cur.fire.trigger();
      setLastWrite('fire 觸發');
      log('DBX_FIRE', { tag, runId: cur.runId, ok: true });
    } catch (e) {
      log('DBX_FIRE', { tag, runId: cur.runId, ok: false, error: errMsg(e) });
    }
  }, []);

  const readAll = useCallback(async (tag: string) => {
    const cur = loadedRef.current;
    if (!cur) return log('DBX_READ', { tag, ok: false, error: '尚未載入' });
    try {
      log('DBX_READ', {
        tag,
        runId: cur.runId,
        num: await cur.num.getValueAsync(),
        blend: await cur.blend.getValueAsync(),
        flag: await cur.flag.getValueAsync(),
        fireListenerCount: cur.fireCount.n,
        ok: true,
      });
    } catch (e) {
      log('DBX_READ', { tag, runId: cur.runId, ok: false, error: errMsg(e) });
    }
  }, []);

  const runCommand = useCallback(
    (url: string) => {
      const q = parseDbxCommand(url);
      if (!q) return;
      const tag = q.tag ?? '';
      log('CMD', { cmd: q.cmd ?? '', tag });
      switch (q.cmd) {
        case 'dbx-set': {
          const n = Number(q.v);
          if ((q.prop !== 'num' && q.prop !== 'blend') || !Number.isFinite(n)) {
            log('CMD_REJECTED', { cmd: 'dbx-set', reason: 'prop 須為 num|blend 且 v 須為有限數字', prop: q.prop ?? null, v: q.v ?? null });
            break;
          }
          void setNumber(q.prop, n, tag);
          break;
        }
        case 'dbx-flag':
          if (q.v !== '0' && q.v !== '1') log('CMD_REJECTED', { cmd: 'dbx-flag', reason: 'v 須為 0|1', v: q.v ?? null });
          else void setFlag(q.v === '1', tag);
          break;
        case 'dbx-fire':
          fire(tag);
          break;
        case 'dbx-read':
          void readAll(tag);
          break;
        case 'dbx-reload':
          void load();
          break;
        case 'dbx-mode':
          break; // 由 App.tsx 處理模式切換；此處僅記錄 CMD
        default:
          log('CMD_UNKNOWN', { cmd: q.cmd ?? '' });
      }
    },
    [fire, load, readAll, setFlag, setNumber],
  );

  useEffect(() => {
    const sub = Linking.addEventListener('url', (e) => runCommand(e.url));
    void load().then(() => Linking.getInitialURL().then((u) => (u ? runCommand(u) : undefined)));
    return () => sub.remove();
  }, [runCommand, load]);

  useEffect(() => () => release('unmount'), [release]);

  const onRiveError = useCallback((e: RiveError) => {
    log('RIVE_ERROR', { runId: loadedRef.current?.runId ?? null, type: String(e.type), message: e.message });
  }, []);

  const onViewRef = useCallback((ref: RiveViewRef | null) => {
    const cur = loadedRef.current;
    if (!ref || !cur || viewReadyLogged.current === cur.runId) return;
    viewReadyLogged.current = cur.runId;
    void ref.awaitViewReady().then(
      (ok) => log('VIEW_READY', { runId: cur.runId, ok }),
      (e: unknown) => log('VIEW_READY_ERROR', { runId: cur.runId, message: errMsg(e) }),
    );
  }, []);
  const hybridRef = useMemo(() => ({ f: onViewRef }), [onViewRef]);

  return (
    <View style={styles.root}>
      <View style={styles.info}>
        <Text style={styles.infoText}>
          Databind Probe Ext｜Rive RN（{RiveFileFactory.getBackend()}）｜{status}
        </Text>
        <Text style={styles.infoText}>{lastWrite}</Text>
      </View>
      <View style={styles.stage}>
        {loaded ? (
          <RiveView
            key={loaded.runId}
            file={loaded.file}
            artboardName={ARTBOARD}
            stateMachineName={STATE_MACHINE}
            autoPlay
            dataBind={loaded.instance}
            fit={Fit.Contain}
            style={styles.rive}
            onError={onRiveError}
            hybridRef={hybridRef}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  info: { paddingHorizontal: 8, paddingTop: 4 },
  infoText: { fontSize: 11, color: '#3a2a1a' },
  stage: { flex: 1, margin: 8, backgroundColor: '#ffffff', borderWidth: 1, borderColor: '#bbb' },
  rive: { flex: 1 },
});
