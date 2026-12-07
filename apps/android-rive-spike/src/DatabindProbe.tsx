/**
 * SHINUAN-SPIKE-RIVE-DATABINDING-01（#139）Android 端 Data Binding 最小實驗畫面。
 *
 * - 以 `RiveFileFactory.fromResource('databind_probe')` 載入 `res/raw/databind_probe.riv`（預設 `experimental` backend，
 *   不切換 backend），取得預設 Artboard 的 ViewModel（ProbeVM）預設實例，並以 `dataBind={instance}` 綁定到 RiveView。
 * - 透過 `numberProperty('coreAnimIndex')` 寫入（`setValueAsync`）與讀回（`getValueAsync`）；寫入前先註冊 `addListener`。
 * - 電腦端以深層連結 `shinuanspike://c?cmd=db-...` 下指令（沿用 debug manifest 既有 host `c`，不改 manifest），
 *   結果以 `[ShinuanDatabind] <事件> <JSON>` 寫入 Logcat（tag：ReactNativeJS）。
 *   指令：`db-set&v=<0..5>&tag=<識別>`（寫入並讀回）、`db-reload`（重新載入）、`db-read&tag=<識別>`（僅讀回）。
 * - 不使用 State Machine Inputs API（#122 C1 不在本單範圍）。
 *
 * 注意：Rive 免費方案產出的 `.riv` 會在啟動時播放 RIVE 標誌（約 2 秒、黑底），截圖須待標誌結束
 * （見 `VIEW_READY` 事件後等待）。
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  Fit,
  RiveFileFactory,
  RiveView,
  type RiveError,
  type RiveFile,
  type RiveViewRef,
  type ViewModelInstance,
  type ViewModelNumberProperty,
} from '@rive-app/react-native';

export const DATABIND_LOG_PREFIX = '[ShinuanDatabind]';
const RESOURCE_NAME = 'databind_probe';
const ARTBOARD = 'DatabindProbeRoot';
const STATE_MACHINE = 'ProbeSM';
const PROPERTY = 'coreAnimIndex';
const VALUES = [0, 1, 2, 3, 4, 5] as const;

type Json = null | boolean | number | string | Json[] | { [k: string]: Json | undefined };

function log(event: string, data: Json): void {
  console.log(`${DATABIND_LOG_PREFIX} ${event} ${JSON.stringify(data)}`);
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

interface Loaded {
  readonly file: RiveFile;
  readonly instance: ViewModelInstance;
  readonly prop: ViewModelNumberProperty;
  readonly unlisten: () => void;
  readonly runId: string;
}

function parseDbCommand(url: string): Record<string, string> | null {
  const m = /^shinuanspike:\/\/c\?(.*)$/.exec(url);
  if (!m) return null;
  const q: Record<string, string> = {};
  for (const part of (m[1] ?? '').split('&')) {
    if (!part) continue;
    const i = part.indexOf('=');
    q[decodeURIComponent(i < 0 ? part : part.slice(0, i))] = decodeURIComponent(i < 0 ? '' : part.slice(i + 1));
  }
  return (q.cmd ?? '').startsWith('db-') ? q : null;
}

export function DatabindProbe() {
  const [status, setStatus] = useState('尚未載入');
  const [lastWrite, setLastWrite] = useState<string>('-');
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const loadedRef = useRef<Loaded | null>(null);
  const loadSeq = useRef(0);
  const viewRef = useRef<RiveViewRef | null>(null);
  const viewReadyLogged = useRef<string | null>(null);

  const release = useCallback((reason: string) => {
    const cur = loadedRef.current;
    loadedRef.current = null;
    setLoaded(null);
    if (!cur) return;
    try {
      cur.unlisten();
    } catch (e) {
      log('RELEASE_WARN', { step: 'unlisten', message: errMsg(e) });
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
    let file: RiveFile | null = null;
    try {
      file = await RiveFileFactory.fromResource(RESOURCE_NAME, undefined, false);
      const artboardNames = await file.getArtboardNamesAsync();
      const viewModelNames = await file.getViewModelNamesAsync();
      const vm = await file.defaultArtboardViewModelAsync();
      if (!vm) throw new Error('defaultArtboardViewModelAsync 回傳 undefined（Artboard 未綁定 ViewModel）');
      const props = await vm.getPropertiesAsync();
      const instance = await vm.createDefaultInstanceAsync();
      if (!instance) throw new Error('createDefaultInstanceAsync 回傳 undefined');
      const prop = instance.numberProperty(PROPERTY);
      if (!prop) throw new Error(`ViewModel 缺少 Number 屬性 ${PROPERTY}`);
      if (seq !== loadSeq.current) {
        file.dispose();
        log('LOAD_SUPERSEDED', { runId });
        return;
      }
      const initial = await prop.getValueAsync();
      const unlisten = prop.addListener((v) => log('LISTENER', { runId, value: v }));
      const next: Loaded = { file, instance, prop, unlisten, runId };
      loadedRef.current = next;
      setLoaded(next);
      setStatus('已載入');
      log('LOAD_OK', {
        runId,
        backend: RiveFileFactory.getBackend(),
        artboardNames,
        viewModelNames,
        properties: props.map((p) => ({ name: p.name, type: String(p.type) })),
        initialValue: initial,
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

  /** 寫入並讀回：`setValueAsync` → `getValueAsync`；結果與耗時寫入 Logcat。 */
  const setValue = useCallback(async (v: number, tag: string) => {
    const cur = loadedRef.current;
    if (!cur) {
      log('DB_SET', { tag, written: v, ok: false, error: '尚未載入' });
      return;
    }
    const t0 = Date.now();
    try {
      await cur.prop.setValueAsync(v);
      const readBack = await cur.prop.getValueAsync();
      setLastWrite(`寫入 ${v} → 讀回 ${readBack}`);
      log('DB_SET', { tag, runId: cur.runId, written: v, readBack, ok: readBack === v, elapsedMs: Date.now() - t0 });
    } catch (e) {
      log('DB_SET', { tag, runId: cur.runId, written: v, ok: false, error: errMsg(e) });
    }
  }, []);

  const readValue = useCallback(async (tag: string) => {
    const cur = loadedRef.current;
    if (!cur) {
      log('DB_READ', { tag, ok: false, error: '尚未載入' });
      return;
    }
    try {
      log('DB_READ', { tag, runId: cur.runId, value: await cur.prop.getValueAsync(), ok: true });
    } catch (e) {
      log('DB_READ', { tag, runId: cur.runId, ok: false, error: errMsg(e) });
    }
  }, []);

  const runCommand = useCallback(
    (url: string) => {
      const q = parseDbCommand(url);
      if (!q) return;
      const tag = q.tag ?? '';
      log('CMD', { cmd: q.cmd ?? '', tag });
      switch (q.cmd) {
        case 'db-set': {
          const n = Number(q.v);
          if (!(VALUES as readonly number[]).includes(n)) {
            log('CMD_REJECTED', { cmd: 'db-set', reason: 'v 須為 0..5 整數', v: q.v ?? null });
            break;
          }
          void setValue(n, tag);
          break;
        }
        case 'db-read':
          void readValue(tag);
          break;
        case 'db-reload':
          void load();
          break;
        case 'db-mode':
          break; // 由 App.tsx 處理模式切換；此處僅記錄 CMD
        default:
          log('CMD_UNKNOWN', { cmd: q.cmd ?? '' });
      }
    },
    [load, readValue, setValue],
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
    viewRef.current = ref;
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
          Databind Probe｜Rive RN（{RiveFileFactory.getBackend()}）｜{status}
        </Text>
        <Text style={styles.infoText}>
          {PROPERTY}：{lastWrite}
        </Text>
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
      <View style={styles.bar}>
        {VALUES.map((v) => (
          <Pressable key={v} style={styles.btn} onPress={() => void setValue(v, `btn${v}`)}>
            <Text style={styles.btnText}>{v}</Text>
          </Pressable>
        ))}
        <Pressable style={styles.btn} onPress={() => void load()}>
          <Text style={styles.btnText}>重載</Text>
        </Pressable>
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
  bar: { flexDirection: 'row', justifyContent: 'center', paddingBottom: 4 },
  btn: { marginHorizontal: 4, paddingHorizontal: 12, paddingVertical: 6, borderRadius: 6, backgroundColor: '#e08a3c' },
  btnText: { color: '#ffffff', fontSize: 12 },
});
