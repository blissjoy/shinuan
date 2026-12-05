/**
 * 階段 C（Android Rive Runtime Spike）驗證畫面。
 *
 * - 以 `@rive-app/react-native` 從裝置檔案（file://）載入 `shinuan_cat_core.riv`，
 *   並以 referenced assets 注入 17 個槽位 PNG（模式 A：電腦端預合成後 `adb push`）。
 * - 電腦端以深層連結 `shinuanspike://c?cmd=...` 下指令（見 README 階段 C），
 *   App 把結構化結果以 `[ShinuanSpikeC] <事件> <JSON>` 寫入 Logcat（tag：ReactNativeJS）。
 * - Input 只保留 C0 探測：`probe` 命令對 12 個 Input 各試寫一次，只記錄結果（不讀回、不提供操作、
 *   不接受外部指定的 Input 名稱或數值）。C1、C4、C6 延至 #130 事項 D（Data Binding）。
 *
 * 錯誤處理：載入失敗、被新的載入取代或卸載時，一律釋放 Rive 檔案（`dispose()`，失敗只記錄 Logcat）；
 * 預檢只讀檔（原生模組 SpikeFileCheck），不建立 RiveImage；RiveView 卸載時由套件自行 dispose 原生 View。
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Linking,
  NativeModules,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import {
  Fit,
  RiveFileFactory,
  RiveView,
  type RiveError,
  type RiveFile,
  type RiveViewRef,
} from '@rive-app/react-native';
import {
  ARTBOARD_NAME,
  DEVICE_BASE_DIR,
  DEVICE_CORRUPT_PNG,
  DEVICE_RIV_FILE,
  INPUTS,
  LOG_PREFIX,
  RIV_SHA256,
  SLOT_NAMES,
  STATE_MACHINE_NAME,
  VARIANT_IDS,
  slotUniqueName,
  type SlotName,
} from './contract';

const RIVE_PACKAGE_VERSION = '0.5.18';

type Json = null | boolean | number | string | Json[] | { [k: string]: Json | undefined };

function log(event: string, data: Json): void {
  console.log(`${LOG_PREFIX} ${event} ${JSON.stringify(data)}`);
}

function errMsg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

/** RN（Hermes）提供全域 `performance.now()`；型別定義未含此全域，故以結構型別取用。 */
const perf = (globalThis as unknown as { performance?: { now(): number } }).performance;
function nowMs(): number {
  return perf ? perf.now() : Date.now();
}

/** 深層連結參數。 */
interface LoadParams {
  readonly variant: string;
  /** 不提供來源的槽位（回報 missing：未提供）。 */
  readonly skip: readonly string[];
  /** 指向不存在檔案的槽位（回報 missing：檔案不存在）。 */
  readonly absent: readonly string[];
  /** 指向損毀 PNG 的槽位（回報 error）。 */
  readonly corrupt: readonly string[];
  /** 每次載入的識別碼（電腦端用來對應 Logcat 結果）。 */
  readonly runId: string;
  /** referenced assets 的鍵值：`unique`（預設，uniqueName）或 `name`（資產名稱，C0 對照用）。 */
  readonly keyMode: 'unique' | 'name';
  /** 覆寫 Artboard／State Machine 名稱（C0 負向檢查：名稱錯誤時 Runtime 應回報錯誤）。 */
  readonly artboard: string;
  readonly stateMachine: string;
  /** 預期的 `.riv` SHA-256（預設為 RIV_SHA256；負向測試可覆寫以驗證保護路徑）。 */
  readonly expectRivSha: string;
}

/** 槽位最終狀態：`loaded`＝檔案檢查通過並以 uniqueName 交給 Runtime；`missing`／`error` 一律附原因，不靜默。 */
type SlotStatus = 'loaded' | 'missing' | 'error';

interface SlotPreflight {
  slot: SlotName;
  status: SlotStatus;
  source: 'variant' | 'absent' | 'corrupt' | 'skip';
  /** 交給 Runtime 的鍵值（未交給 Runtime 時為 null）。 */
  key: string | null;
  uri: string | null;
  width: number | null;
  height: number | null;
  checkMs: number | null;
  reason: string | null;
}

interface PngCheck {
  status: 'ok' | 'missing' | 'error';
  reason?: string;
  width?: number;
  height?: number;
  checkMs: number;
}

/** App 內建原生模組（android/app/.../SpikeFileCheckModule.kt），只讀檔。 */
const FileCheck = NativeModules.SpikeFileCheck as {
  checkPng(path: string): Promise<PngCheck>;
  sha256(path: string): Promise<string>;
};

function csv(v: string | null | undefined): string[] {
  return v ? v.split(',').map((s) => s.trim()).filter((s) => s.length > 0) : [];
}

/**
 * 解析 `shinuanspike://c?cmd=...&k=v`（不依賴 URL 物件，Hermes 的 URL 實作不完整）。
 * 百分比編碼錯誤（`decodeURIComponent` 拋出 URIError）時回傳 `{ error }`，不讓例外往外傳。
 */
function parseCommand(url: string): { cmd: string; q: Record<string, string> } | { error: string } | null {
  const m = /^shinuanspike:\/\/c\?(.*)$/.exec(url);
  if (!m) return null;
  const q: Record<string, string> = {};
  try {
    for (const part of (m[1] ?? '').split('&')) {
      if (!part) continue;
      const i = part.indexOf('=');
      const k = decodeURIComponent(i < 0 ? part : part.slice(0, i));
      const v = decodeURIComponent(i < 0 ? '' : part.slice(i + 1));
      q[k] = v;
    }
  } catch (e) {
    return { error: errMsg(e) };
  }
  return { cmd: q.cmd ?? '', q };
}

function fileUri(rel: string): string {
  return `file://${DEVICE_BASE_DIR}/${rel}`;
}

/**
 * 換圖失敗偵測（交給 Runtime 之前）：
 * 1. 未提供來源 → missing；
 * 2. 原生檢查：檔案不存在 → missing；簽章／chunk CRC／IHDR／IDAT 解壓長度／系統解碼任一失敗 → error；
 * 3. `.riv` SHA-256 與 uniqueName 對照表所依據的檔案不同 → 全部 error（鍵值可能不符，Runtime 不會報錯）；
 * 4. 鍵值不是 uniqueName（keyMode=name，僅供 C0 對照）→ error。
 * 一般情況只有 loaded 的槽位會交給 Runtime；唯一例外是 keyMode=name（C0 對照）：
 * 該模式下槽位雖判為 error，仍以資產名稱交給 Runtime，用來重現「Runtime 不套用也不報錯」。
 */
async function preflightSlot(slot: SlotName, p: LoadParams, rivShaOk: boolean): Promise<SlotPreflight> {
  const base = { slot, key: null, uri: null, width: null, height: null, checkMs: null };
  if (p.skip.includes(slot)) {
    return { ...base, status: 'missing', source: 'skip', reason: '未提供此槽位的圖片來源（skip）' };
  }
  const source: SlotPreflight['source'] = p.corrupt.includes(slot) ? 'corrupt' : p.absent.includes(slot) ? 'absent' : 'variant';
  const rel = source === 'corrupt' ? DEVICE_CORRUPT_PNG : source === 'absent' ? `absent/${slot}.png` : `slots/${p.variant}/${slot}.png`;
  const uri = fileUri(rel);
  let c: PngCheck;
  try {
    c = await FileCheck.checkPng(`${DEVICE_BASE_DIR}/${rel}`);
  } catch (e) {
    return { ...base, uri, status: 'error', source, reason: `檔案檢查失敗：${errMsg(e)}` };
  }
  const dims = { width: c.width ?? null, height: c.height ?? null, checkMs: c.checkMs };
  if (c.status !== 'ok') return { ...base, ...dims, uri, status: c.status, source, reason: c.reason ?? '未知原因' };
  if (!rivShaOk) {
    return { ...base, ...dims, uri, status: 'error', source, reason: '.riv SHA-256 與 uniqueName 對照表不符，鍵值可能失效，未交給 Runtime' };
  }
  if (p.keyMode === 'name') {
    // C0 對照：以資產名稱交給 Runtime，Runtime 不會套用也不報錯，故一律判 error
    return { ...base, ...dims, uri, key: slot, status: 'error', source, reason: '鍵值不是 uniqueName（C0 實測 Runtime 不套用且不報錯）' };
  }
  return { ...base, ...dims, uri, key: slotUniqueName(slot), status: 'loaded', source, reason: null };
}

interface Loaded {
  readonly params: LoadParams;
  readonly file: RiveFile;
  readonly artboardNames: string[];
  readonly viewModelNames: string[];
  readonly slots: SlotPreflight[];
  readonly t: { preflightMs: number; fileLoadMs: number; tStart: number };
}

const DEFAULT_PARAMS: LoadParams = { variant: 'cream_tabby', skip: [], absent: [], corrupt: [], runId: 'boot', keyMode: 'unique', artboard: ARTBOARD_NAME, stateMachine: STATE_MACHINE_NAME, expectRivSha: RIV_SHA256 };

export function SpikeC() {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [status, setStatus] = useState('尚未載入');
  const [errors, setErrors] = useState<string[]>([]);
  const viewRef = useRef<RiveViewRef | null>(null);
  const loadedRef = useRef<Loaded | null>(null);
  const loadSeq = useRef(0);
  const readyLogged = useRef<string | null>(null);

  /** 釋放目前的 Rive 檔案（View 由 RiveView 卸載時自行釋放）。 */
  const release = useCallback((reason: string) => {
    const cur = loadedRef.current;
    loadedRef.current = null;
    viewRef.current = null;
    setLoaded(null);
    if (cur) {
      // 先讓 RiveView 卸載，再釋放檔案
      setTimeout(() => {
        try {
          cur.file.dispose();
          log('RELEASED', { runId: cur.params.runId, reason });
        } catch (e) {
          // Nitro 已知問題（套件 callDispose 亦同樣處理）：dispose 已執行，只是重設內部屬性時拋出此訊息
          const benign = errMsg(e).includes('failed to define internal native state property');
          log(benign ? 'RELEASED' : 'RELEASE_ERROR', { runId: cur.params.runId, reason, error: errMsg(e), benign });
        }
      }, 0);
    }
  }, []);

  const load = useCallback(
    async (p: LoadParams) => {
      const seq = ++loadSeq.current;
      release('reload');
      setErrors([]);
      setStatus(`載入中（${p.variant}）`);
      const tStart = nowMs();
      log('LOAD_BEGIN', { runId: p.runId, variant: p.variant, skip: [...p.skip], absent: [...p.absent], corrupt: [...p.corrupt], keyMode: p.keyMode, artboard: p.artboard, stateMachine: p.stateMachine, backend: RiveFileFactory.getBackend() });

      let rivSha: string | null = null;
      try {
        rivSha = await FileCheck.sha256(`${DEVICE_BASE_DIR}/${DEVICE_RIV_FILE}`);
      } catch (e) {
        log('RIV_SHA_ERROR', { runId: p.runId, error: errMsg(e) });
      }
      const rivShaOk = rivSha !== null && rivSha === p.expectRivSha;
      const slots: SlotPreflight[] = [];
      for (const slot of SLOT_NAMES) slots.push(await preflightSlot(slot, p, rivShaOk));
      const tPre = nowMs();
      for (const s of slots) log('SLOT_PREFLIGHT', { runId: p.runId, ...s });

      // 只把檢查通過的槽位交給 Runtime；例外：keyMode=name 的 C0 對照（s.key 有值但狀態為 error）也照樣交出，以重現「不套用」
      const referencedAssets: Record<string, { sourceUrl: string; type: 'image' }> = {};
      for (const s of slots) if (s.key && s.uri) referencedAssets[s.key] = { sourceUrl: s.uri, type: 'image' };
      const count = (st: SlotStatus) => slots.filter((x) => x.status === st).length;
      log('SLOT_SUMMARY', {
        runId: p.runId,
        rivSha,
        rivShaOk,
        loaded: count('loaded'),
        missing: count('missing'),
        error: count('error'),
        injectedKeys: Object.keys(referencedAssets).length,
        checkMs: tPre - tStart,
      });

      let file: RiveFile | null = null;
      try {
        file = await RiveFileFactory.fromFileURL(fileUri(DEVICE_RIV_FILE), referencedAssets);
        const tFile = nowMs();
        const artboardNames = await file.getArtboardNamesAsync();
        const viewModelNames = await file.getViewModelNamesAsync();
        if (seq !== loadSeq.current) {
          try {
            file.dispose();
          } catch (e) {
            // 與 release() 相同：dispose 失敗只記錄，不得讓例外遮蔽 LOAD_SUPERSEDED 的處理
            log('RELEASE_ERROR', { runId: p.runId, reason: 'superseded', error: errMsg(e) });
          }
          log('LOAD_SUPERSEDED', { runId: p.runId });
          return;
        }
        const l: Loaded = { params: p, file, artboardNames, viewModelNames, slots, t: { preflightMs: tPre - tStart, fileLoadMs: tFile - tPre, tStart } };
        loadedRef.current = l;
        setLoaded(l);
        setStatus(`已載入 ${p.variant}`);
        log('LOAD_FILE_OK', {
          runId: p.runId,
          preflightMs: l.t.preflightMs,
          fileLoadMs: l.t.fileLoadMs,
          artboardNames,
          artboardFound: artboardNames.includes(p.artboard),
          viewModelNames,
        });
      } catch (e) {
        // 錯誤路徑：釋放已建立的檔案，避免原生資源殘留
        try {
          file?.dispose();
        } catch {
          // 釋放失敗不得遮蔽原始錯誤
        }
        setStatus(`載入失敗：${errMsg(e)}`);
        log('LOAD_FILE_ERROR', { runId: p.runId, error: errMsg(e), released: file !== null });
      }
    },
    [release],
  );

  const onViewRef = useCallback((ref: RiveViewRef | null) => {
    viewRef.current = ref;
    const l = loadedRef.current;
    log('VIEW_REF', { runId: l?.params.runId ?? null, hasRef: ref !== null });
    if (!ref || !l) return;
    if (readyLogged.current === l.params.runId) return;
    readyLogged.current = l.params.runId;
    const t0 = nowMs();
    ref
      .awaitViewReady()
      .then((ok) => {
        const t1 = nowMs();
        log('VIEW_READY', { runId: l.params.runId, ok, waitMs: t1 - t0, sinceLoadStartMs: t1 - l.t.tStart });
      })
      .catch((e: unknown) => log('VIEW_READY_ERROR', { runId: l.params.runId, error: errMsg(e) }));
  }, []);

  // 固定的 hybridRef 物件：每次 render 都給新物件會讓 Fabric 重複呼叫 f
  const hybridRef = useMemo(() => ({ f: onViewRef }), [onViewRef]);

  const onRiveError = useCallback((e: RiveError) => {
    const msg = `[${e.type}] ${e.message}`;
    setErrors((prev) => [...prev, msg].slice(-6));
    log('RIVE_ERROR', { runId: loadedRef.current?.params.runId ?? null, type: e.type, message: e.message });
  }, []);

  /**
   * C0 Input 能力探測（H3）：依 contract 的 12 個 Input 各試寫一次（Number→0、Boolean→false、Trigger→觸發），
   * 只記錄結果（名稱、型別、是否成功、錯誤訊息第一行）。不接受外部指定的 Input 名稱或數值，
   * 不讀回（不呼叫任何 get*InputValue），不提供操作；畫面上也沒有 Input 操作介面。
   */
  const probe = useCallback((tag: string) => {
    const ref = viewRef.current;
    const runId = loadedRef.current?.params.runId ?? null;
    let okCount = 0;
    for (const spec of INPUTS) {
      const op = spec.type === 'Trigger' ? 'trigger' : 'set';
      const base = { runId, tag, name: spec.name, type: spec.type, op };
      if (!ref) {
        log('INPUT_PROBE', { ...base, ok: false, error: 'RiveView 尚未就緒' });
        continue;
      }
      try {
        if (spec.type === 'Trigger') ref.triggerInput(spec.name);
        else if (spec.type === 'Boolean') ref.setBooleanInputValue(spec.name, false);
        else ref.setNumberInputValue(spec.name, 0);
        okCount++;
        log('INPUT_PROBE', { ...base, ok: true, error: null });
      } catch (e) {
        log('INPUT_PROBE', { ...base, ok: false, error: errMsg(e).split('\n')[0] ?? '' });
      }
    }
    log('INPUT_PROBE_DONE', { runId, tag, total: INPUTS.length, ok: okCount, failed: INPUTS.length - okCount });
  }, []);

  const runCommand = useCallback(
    (url: string) => {
      const c = parseCommand(url);
      if (!c) return;
      if ('error' in c) {
        log('CMD_PARSE_ERROR', { error: c.error });
        return;
      }
      const q = c.q;
      const tag = q.tag ?? '';
      log('CMD', { cmd: c.cmd, tag });
      switch (c.cmd) {
        case 'load': {
          const variant = q.variant ?? DEFAULT_PARAMS.variant;
          // variant 會組進裝置檔案路徑（slots/<variant>/...），必須在白名單內，避免路徑穿越
          if (!(VARIANT_IDS as readonly string[]).includes(variant)) {
            log('CMD_REJECTED', { cmd: 'load', reason: 'variant 不在白名單', variant, allowed: [...VARIANT_IDS] });
            break;
          }
          void load({
            variant,
            skip: csv(q.skip),
            absent: csv(q.absent),
            corrupt: csv(q.corrupt),
            runId: q.runId ?? String(Date.now()),
            keyMode: q.keyMode === 'name' ? 'name' : 'unique',
            artboard: q.artboard ?? ARTBOARD_NAME,
            stateMachine: q.sm ?? STATE_MACHINE_NAME,
            expectRivSha: q.expectRivSha ?? RIV_SHA256,
          });
          break;
        }
        case 'unload':
          loadSeq.current++;
          release('unload');
          setStatus('已卸載');
          break;
        case 'probe':
          // 不讀取任何其他參數（只有 tag 供電腦端對應結果）；Input 名稱與數值一律取自 contract
          probe(tag);
          break;
        default:
          log('CMD_UNKNOWN', { cmd: c.cmd });
      }
    },
    [load, release, probe],
  );

  useEffect(() => {
    const sub = Linking.addEventListener('url', (e) => runCommand(e.url));
    Linking.getInitialURL().then((u) => {
      if (u && parseCommand(u)) runCommand(u);
      else void load(DEFAULT_PARAMS);
    });
    return () => sub.remove();
  }, [runCommand, load]);

  // 卸載整個畫面時釋放檔案
  useEffect(() => () => release('unmount'), [release]);

  const onLayout = (e: LayoutChangeEvent) => {
    log('LAYOUT', { w: e.nativeEvent.layout.width || 1, h: e.nativeEvent.layout.height || 1 });
  };

  const slotSummary = loaded
    ? `loaded ${loaded.slots.filter((s) => s.status === 'loaded').length}／missing ${loaded.slots.filter((s) => s.status === 'missing').length}／error ${loaded.slots.filter((s) => s.status === 'error').length}`
    : '-';

  return (
    <View style={styles.root}>
      <View style={styles.info}>
        <Text style={styles.infoText}>
          Rive RN {RIVE_PACKAGE_VERSION}（{RiveFileFactory.getBackend()}）｜{status}
        </Text>
        <Text style={styles.infoText}>
          Artboard：{loaded ? loaded.artboardNames.join(',') : '-'}｜槽位 {slotSummary}
        </Text>
        {errors.map((e, i) => (
          <Text key={i} style={styles.errText}>
            {e}
          </Text>
        ))}
      </View>
      <View style={styles.stage} onLayout={onLayout}>
        {loaded ? (
          <RiveView
            key={loaded.params.runId}
            file={loaded.file}
            artboardName={loaded.params.artboard}
            stateMachineName={loaded.params.stateMachine}
            autoPlay
            fit={Fit.Contain}
            style={styles.rive}
            onError={onRiveError}
            hybridRef={hybridRef}
          />
        ) : null}
      </View>
      <View style={styles.bar}>
        <Pressable style={styles.btn} onPress={() => void load({ ...(loadedRef.current?.params ?? DEFAULT_PARAMS), runId: String(Date.now()) })}>
          <Text style={styles.btnText}>重新載入</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#ffffff' },
  info: { paddingTop: 36, paddingHorizontal: 8, paddingBottom: 4, backgroundColor: '#fff8f0' },
  infoText: { fontSize: 12, color: '#3a2a1a' },
  errText: { fontSize: 11, color: '#b3261e' },
  stage: { flex: 1, backgroundColor: '#ffffff' },
  rive: { flex: 1 },
  bar: { flexDirection: 'row', justifyContent: 'center', padding: 6, backgroundColor: '#fff8f0' },
  btn: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 6, backgroundColor: '#e08a3c' },
  btnText: { color: '#ffffff', fontSize: 14 },
});
