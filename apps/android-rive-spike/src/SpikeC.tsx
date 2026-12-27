/**
 * 階段 C（Android Rive Runtime Spike）驗證畫面。
 *
 * - 以 `@rive-app/react-native` 從裝置檔案（file://）載入 `shinuan_cat_core.riv`，
 *   並以 referenced assets 注入 24 個正面槽位 PNG 與 9 張嘴線、閉眼線（模式 A：電腦端預合成後 `adb push`；線稿缺一即拒絕載入）。
 * - 電腦端以深層連結 `shinuanspike://c?cmd=...` 下指令（見 README 階段 C），
 *   App 把結構化結果以 `[ShinuanSpikeC] <事件> <JSON>` 寫入 Logcat（tag：ReactNativeJS）。
 * - 驅動方式（ADR-004 Data Binding，#170 第 2b 單）：不再使用 State Machine Inputs API。載入後取
 *   `defaultArtboardViewModelAsync()`（須為 `CatMainVM`）建立預設 `ViewModelInstance`，以 `dataBind={instance}`
 *   綁定，並逐項核對 12 個 VM 屬性名稱／型別與 manifest 一致（不一致即載入失敗，fail-closed）。
 * - `probe` 命令對 12 個 VM 屬性各以安全預設值寫入並讀回（Number→0、Boolean→false、Trigger→觸發），
 *   只記錄結果；不接受外部指定的屬性名稱或數值。C1／C4／C6 的逐項補驗由後續交付項的命令負責。
 *
 * 錯誤處理：載入失敗、被新的載入取代或卸載時，一律釋放 Rive 檔案（`dispose()`，失敗只記錄 Logcat）；
 * 預檢只讀檔（原生模組 SpikeFileCheck），不建立 RiveImage；RiveView 卸載時由套件自行 dispose 原生 View。
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Linking,
  NativeModules,
  PixelRatio,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type LayoutChangeEvent,
} from 'react-native';
import {
  Fit,
  RiveFileFactory,
  RiveView,
  type RiveError,
  type RiveFile,
  type RiveViewRef,
  type ViewModelInstance,
} from '@rive-app/react-native';
import {
  ARTBOARD_NAME,
  DEVICE_BASE_DIR,
  DEVICE_CORRUPT_PNG,
  DEVICE_RIV_FILE,
  LOG_PREFIX,
  hostNormalize,
  RIV_SHA256,
  INJECT_SLOT_NAMES,
  missingFaceLines,
  slotRelPath,
  STATE_MACHINE_NAME,
  VARIANT_IDS,
  VIEW_MODEL_NAME,
  VM_PROPERTIES,
  slotUniqueName,
  type InjectSlotName,
  type VmPropertySpec,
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
  slot: InjectSlotName;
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
async function preflightSlot(slot: InjectSlotName, p: LoadParams, rivShaOk: boolean): Promise<SlotPreflight> {
  const base = { slot, key: null, uri: null, width: null, height: null, checkMs: null };
  if (p.skip.includes(slot)) {
    return { ...base, status: 'missing', source: 'skip', reason: '未提供此槽位的圖片來源（skip）' };
  }
  const source: SlotPreflight['source'] = p.corrupt.includes(slot) ? 'corrupt' : p.absent.includes(slot) ? 'absent' : 'variant';
  const rel = source === 'corrupt' ? DEVICE_CORRUPT_PNG : source === 'absent' ? `absent/${slot}.png` : slotRelPath(slot, p.variant);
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
  /** `CatMainVM` 預設實例（`dataBind={instance}` 綁定與 12 屬性驅動）。 */
  readonly instance: ViewModelInstance;
  readonly slots: SlotPreflight[];
  readonly t: { preflightMs: number; fileLoadMs: number; tStart: number };
}

const DEFAULT_PARAMS: LoadParams = { variant: 'cream_tabby', skip: [], absent: [], corrupt: [], runId: 'boot', keyMode: 'unique', artboard: ARTBOARD_NAME, stateMachine: STATE_MACHINE_NAME, expectRivSha: RIV_SHA256 };

/**
 * 建立 `CatMainVM` 預設實例並核對契約（fail-closed）：
 * ViewModel 名稱須為 manifest 的 `viewModel`；12 個屬性須逐一存在且型別（number／boolean／trigger）與 manifest 相同。
 * 任一不符即拋錯（呼叫端判載入失敗、釋放檔案），不得在契約不符時繼續綁定。
 */
async function createCatMainInstance(file: RiveFile): Promise<ViewModelInstance> {
  const vm = await file.defaultArtboardViewModelAsync();
  if (!vm) throw new Error('defaultArtboardViewModelAsync 回傳 undefined（Artboard 未綁定 ViewModel）');
  if (vm.modelName !== VIEW_MODEL_NAME) throw new Error(`ViewModel 名稱 ${vm.modelName} 與 manifest ${VIEW_MODEL_NAME} 不符`);
  const props = await vm.getPropertiesAsync();
  const actual = new Map(props.map((p) => [p.name, String(p.type)]));
  const problems = VM_PROPERTIES.filter((s) => actual.get(s.name) !== s.type.toLowerCase()).map(
    (s) => `${s.name}（預期 ${s.type.toLowerCase()}，實際 ${actual.get(s.name) ?? '不存在'}）`,
  );
  if (problems.length) throw new Error(`CatMainVM 屬性與 manifest 不符：${problems.join('、')}`);
  const instance = await vm.createDefaultInstanceAsync();
  if (!instance) throw new Error('createDefaultInstanceAsync 回傳 undefined');
  log('VM_CONTRACT', { viewModel: vm.modelName, properties: props.length, matched: VM_PROPERTIES.length, extras: props.filter((p) => !VM_PROPERTIES.some((s) => s.name === p.name)).map((p) => p.name) });
  return instance;
}

/** 單一屬性的安全預設值探測：寫入後讀回（Number→0、Boolean→false；Trigger 觸發，無讀回）。 */
async function probeVmProperty(instance: ViewModelInstance, spec: VmPropertySpec): Promise<{ written: number | boolean | null; readBack: number | boolean | null }> {
  if (spec.type === 'Trigger') {
    const t = instance.triggerProperty(spec.name);
    if (!t) throw new Error(`triggerProperty(${spec.name}) 回傳 undefined`);
    t.trigger();
    return { written: null, readBack: null };
  }
  if (spec.type === 'Boolean') {
    const b = instance.booleanProperty(spec.name);
    if (!b) throw new Error(`booleanProperty(${spec.name}) 回傳 undefined`);
    await b.setValueAsync(false);
    return { written: false, readBack: await b.getValueAsync() };
  }
  const n = instance.numberProperty(spec.name);
  if (!n) throw new Error(`numberProperty(${spec.name}) 回傳 undefined`);
  await n.setValueAsync(0);
  return { written: 0, readBack: await n.getValueAsync() };
}

interface WriteResult {
  name: string;
  type: string;
  mode: 'raw' | 'host';
  requested: number | boolean | null;
  applied: number | boolean | null;
  rule: string | null;
  readBack: number | boolean | null;
  ok: boolean;
  error: string | null;
}

/**
 * C1／C4／C6 補驗寫入：屬性名稱必須在 manifest 的 12 個 VM 屬性內（白名單）。
 * mode=raw：原值寫入（驗證 Runtime 行為）；mode=host：先經 `hostNormalize`（clamp／回退 idle）再寫入。
 * Number／Boolean 寫入後立即讀回；Trigger 只觸發（無讀回）。
 */
async function writeVm(instance: ViewModelInstance, name: string, rawValue: string | number | boolean | null, mode: 'raw' | 'host'): Promise<WriteResult> {
  const spec = VM_PROPERTIES.find((s) => s.name === name);
  const base = { name, type: spec?.type ?? 'unknown', mode };
  if (!spec) return { ...base, requested: null, applied: null, rule: null, readBack: null, ok: false, error: '屬性不在 CatMainVM 白名單' };
  try {
    if (spec.type === 'Trigger') {
      const t = instance.triggerProperty(name);
      if (!t) throw new Error(`triggerProperty(${name}) 回傳 undefined`);
      t.trigger();
      return { ...base, requested: null, applied: null, rule: null, readBack: null, ok: true, error: null };
    }
    if (spec.type === 'Boolean') {
      const want = rawValue === true || rawValue === 'true';
      const b = instance.booleanProperty(name);
      if (!b) throw new Error(`booleanProperty(${name}) 回傳 undefined`);
      await b.setValueAsync(want);
      const rb = await b.getValueAsync();
      return { ...base, requested: want, applied: want, rule: null, readBack: rb, ok: rb === want, error: null };
    }
    const req = Number(rawValue);
    const norm = mode === 'host' ? hostNormalize(name, req) : { value: req, adjusted: false, rule: null };
    const n = instance.numberProperty(name);
    if (!n) throw new Error(`numberProperty(${name}) 回傳 undefined`);
    await n.setValueAsync(norm.value);
    const rb = await n.getValueAsync();
    return { ...base, requested: req, applied: norm.value, rule: norm.rule, readBack: rb, ok: Math.abs(rb - norm.value) < 1e-6, error: null };
  } catch (e) {
    return { ...base, requested: typeof rawValue === 'string' ? Number(rawValue) : rawValue, applied: null, rule: null, readBack: null, ok: false, error: errMsg(e).split('\n')[0] ?? '' };
  }
}

/** 觸控換算：拖曳 1/4 舞台寬度即達 ±1（超過由 hostNormalize clamp）。 */
const TOUCH_GAIN_DIVISOR = 4;

export function SpikeC() {
  const stageRef = useRef<{ measureInWindow(cb: (x: number, y: number, w: number, h: number) => void): void } | null>(null);
  const stageRect = useRef({ x: 0, y: 0, w: 1, h: 1 });
  const touch = useRef<{ x0: number; y0: number; t0: number; busy: boolean; moved: boolean } | null>(null);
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
      for (const slot of INJECT_SLOT_NAMES) slots.push(await preflightSlot(slot, p, rivShaOk));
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

      // 必備線稿缺一張就不載入 .riv（契約 §3.1.3）。.riv SHA 不符時全部槽位本來就不注入，沿用該診斷路徑。
      const missingLines = rivShaOk ? missingFaceLines(slots) : [];
      if (missingLines.length > 0) {
        if (seq !== loadSeq.current) {
          log('LOAD_SUPERSEDED', { runId: p.runId });
          return;
        }
        const error = `缺少必備嘴線／閉眼線：${missingLines.join('、')}`;
        setStatus(`載入失敗：${error}`);
        log('LOAD_FILE_ERROR', { runId: p.runId, error, released: false });
        return;
      }

      let file: RiveFile | null = null;
      try {
        file = await RiveFileFactory.fromFileURL(fileUri(DEVICE_RIV_FILE), referencedAssets);
        const tFile = nowMs();
        const artboardNames = await file.getArtboardNamesAsync();
        const viewModelNames = await file.getViewModelNamesAsync();
        const instance = await createCatMainInstance(file);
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
        const l: Loaded = { params: p, file, artboardNames, viewModelNames, instance, slots, t: { preflightMs: tPre - tStart, fileLoadMs: tFile - tPre, tStart } };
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
          viewModel: VIEW_MODEL_NAME,
          vmProperties: VM_PROPERTIES.length,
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
   * VM 屬性能力探測：依 manifest 的 12 個 `CatMainVM` 屬性各以安全預設值寫入並讀回
   * （Number→0、Boolean→false、Trigger→觸發），記錄名稱、型別、寫入值、讀回值、是否成功與錯誤訊息第一行。
   * 不接受外部指定的屬性名稱或數值；不使用任何 State Machine Input API。
   */
  const probe = useCallback(async (tag: string) => {
    const cur = loadedRef.current;
    const runId = cur?.params.runId ?? null;
    let okCount = 0;
    for (const spec of VM_PROPERTIES) {
      const op = spec.type === 'Trigger' ? 'trigger' : 'set';
      const base = { runId, tag, name: spec.name, type: spec.type, op };
      if (!cur) {
        log('VM_PROBE', { ...base, ok: false, error: '尚未載入' });
        continue;
      }
      try {
        const r = await probeVmProperty(cur.instance, spec);
        const ok = spec.type === 'Trigger' ? true : r.readBack === r.written;
        if (ok) okCount++;
        log('VM_PROBE', { ...base, written: r.written, readBack: r.readBack, ok, error: null });
      } catch (e) {
        log('VM_PROBE', { ...base, ok: false, error: errMsg(e).split('\n')[0] ?? '' });
      }
    }
    log('VM_PROBE_DONE', { runId, tag, total: VM_PROPERTIES.length, ok: okCount, failed: VM_PROPERTIES.length - okCount });
  }, []);

  /** `vmset` 命令：單一屬性寫入＋讀回（C1／C4／C6 補驗）。結果以 VM_SET 事件輸出。 */
  const vmSet = useCallback(async (tag: string, name: string, value: string, mode: 'raw' | 'host') => {
    const cur = loadedRef.current;
    if (!cur) {
      log('VM_SET', { tag, name, ok: false, error: '尚未載入' });
      return;
    }
    const r = await writeVm(cur.instance, name, value, mode);
    log('VM_SET', { runId: cur.params.runId, tag, ...r });
  }, []);

  /** 觸控換算寫入（host 模式）：值一律經 hostNormalize，結果以 TOUCH_WRITE 事件輸出。 */
  // 寫入一律串行化（start／move／end 不重疊），避免「寫入 N 的讀回」被後續寫入 N+1 搶先覆蓋而造成讀回競態。
  const touchChain = useRef<Promise<void>>(Promise.resolve());
  const touchWrite = useCallback((phase: string, vals: Array<[string, number]>, extra: Record<string, Json> = {}): Promise<void> => {
    const job = touchChain.current.then(async () => {
      const cur = loadedRef.current;
      if (!cur) return;
      const results: Json[] = [];
      for (const [name, v] of vals) {
        const r = await writeVm(cur.instance, name, v, 'host');
        results.push({ name, requested: r.requested, applied: r.applied, rule: r.rule, readBack: r.readBack, ok: r.ok, error: r.error });
      }
      log('TOUCH_WRITE', { runId: cur.params.runId, phase, ...extra, writes: results });
    });
    touchChain.current = job.catch(() => undefined);
    return job;
  }, []);

  const onStageLayout = useCallback(() => {
    stageRef.current?.measureInWindow((x, y, w, h) => {
      const r = PixelRatio.get();
      stageRect.current = { x: x * r, y: y * r, w: Math.max(w * r, 1), h: Math.max(h * r, 1) };
      log('STAGE_RECT', { x: x * r, y: y * r, w: w * r, h: h * r, pixelRatio: r });
    });
  }, []);

  const normPoint = (px: number, py: number): { nx: number; ny: number } => {
    const s = stageRect.current;
    const gx = s.w / TOUCH_GAIN_DIVISOR;
    const gy = s.h / TOUCH_GAIN_DIVISOR;
    return { nx: (px - (s.x + s.w / 2)) / gx, ny: (py - (s.y + s.h / 2)) / gy };
  };

  const onTouchStart = useCallback(
    (e: GestureResponderEvent) => {
      const px = e.nativeEvent.pageX * PixelRatio.get();
      const py = e.nativeEvent.pageY * PixelRatio.get();
      touch.current = { x0: px, y0: py, t0: nowMs(), busy: false, moved: false };
      const { nx, ny } = normPoint(px, py);
      void touchWrite('start', [['lookX', nx], ['lookY', ny]], { px, py, nx, ny });
    },
    [touchWrite],
  );

  const onTouchMove = useCallback(
    (e: GestureResponderEvent) => {
      const t = touch.current;
      if (!t || t.busy) return;
      const px = e.nativeEvent.pageX * PixelRatio.get();
      const py = e.nativeEvent.pageY * PixelRatio.get();
      if (Math.hypot(px - t.x0, py - t.y0) > 24) t.moved = true;
      t.busy = true;
      const { nx, ny } = normPoint(px, py);
      const s = stageRect.current;
      const dx = (px - t.x0) / (s.w / TOUCH_GAIN_DIVISOR);
      void touchWrite('move', [['lookX', nx], ['lookY', ny], ['petTilt', dx], ['turnDir', dx]], { px, py, nx, ny, dx }).finally(() => {
        t.busy = false;
      });
    },
    [touchWrite],
  );

  const onTouchEnd = useCallback(
    (e: GestureResponderEvent) => {
      const t = touch.current;
      touch.current = null;
      if (!t) return;
      const dur = nowMs() - t.t0;
      const px = e.nativeEvent.pageX * PixelRatio.get();
      const py = e.nativeEvent.pageY * PixelRatio.get();
      if (!t.moved && dur < 600) {
        // 點擊：觸發自然眨眼（契約 §3.2 blinkTrigger；點擊互動為本 Spike 的宿主換算）
        const cur = loadedRef.current;
        if (cur) void writeVm(cur.instance, 'blinkTrigger', null, 'host').then((r) => log('TOUCH_WRITE', { runId: cur.params.runId, phase: 'tap', px, py, durMs: dur, writes: [{ name: 'blinkTrigger', ok: r.ok, error: r.error }] }));
      } else {
        // 拖曳結束：視線與傾斜回到中立
        void touchWrite('end', [['lookX', 0], ['lookY', 0], ['petTilt', 0], ['turnDir', 0]], { px, py, durMs: dur });
      }
    },
    [touchWrite],
  );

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
          // 不讀取任何其他參數（只有 tag 供電腦端對應結果）；屬性名稱與數值一律取自 contract（manifest）
          void probe(tag);
          break;
        case 'vmset':
          // 屬性名稱在 writeVm 內以 manifest 白名單檢查；mode=host 才套用 clamp／回退 idle
          void vmSet(tag, q.name ?? '', q.value ?? '', q.mode === 'host' ? 'host' : 'raw');
          break;
        case 'rect':
          onStageLayout();
          break;
        case 'vmget': {
          // 讀回單一 Number／Boolean 屬性目前值（名稱以白名單檢查）
          const cur = loadedRef.current;
          const spec = VM_PROPERTIES.find((s) => s.name === (q.name ?? ''));
          if (!cur || !spec || spec.type === 'Trigger') {
            log('VM_GET', { tag, name: q.name ?? '', ok: false, error: !cur ? '尚未載入' : !spec ? '屬性不在白名單' : 'Trigger 無讀回' });
            break;
          }
          const p = spec.type === 'Boolean' ? cur.instance.booleanProperty(spec.name) : cur.instance.numberProperty(spec.name);
          void (p ? p.getValueAsync() : Promise.reject(new Error('property undefined')))
            .then((v) => log('VM_GET', { runId: cur.params.runId, tag, name: spec.name, value: v, ok: true }))
            .catch((e: unknown) => log('VM_GET', { tag, name: spec.name, ok: false, error: errMsg(e).split('\n')[0] ?? '' }));
          break;
        }
        case 'vmtrig': {
          // 可選 count／intervalMs（上限 40 次、間隔 ≥50ms）：連續觸發使眨眼畫面持續於截圖可見
          const count = Math.max(1, Math.min(40, Number(q.count ?? '1') || 1));
          const gap = Math.max(50, Number(q.intervalMs ?? '100') || 100);
          void (async () => {
            for (let i = 0; i < count; i++) {
              await vmSet(i === count - 1 ? tag : `${tag}#${i}`, q.name ?? '', '', 'raw');
              if (i < count - 1) await new Promise<void>((r) => setTimeout(r, gap));
            }
          })();
          break;
        }
        default:
          log('CMD_UNKNOWN', { cmd: c.cmd });
      }
    },
    [load, release, probe, vmSet, onStageLayout],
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
      <View
        ref={(el) => {
          stageRef.current = el;
        }}
        style={styles.stage}
        onLayout={(e) => {
          onLayout(e);
          onStageLayout();
        }}
        onTouchStart={onTouchStart}
        onTouchMove={onTouchMove}
        onTouchEnd={onTouchEnd}
      >
        {loaded ? (
          <RiveView
            key={loaded.params.runId}
            file={loaded.file}
            artboardName={loaded.params.artboard}
            stateMachineName={loaded.params.stateMachine}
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
