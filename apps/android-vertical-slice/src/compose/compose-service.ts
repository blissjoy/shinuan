/**
 * Android 合成服務（Web `compose-service.ts` 之移植）：資產池單例、一胎卡片靜態圖與 Rive 注入用槽位 PNG。
 *
 * - 不 import react-native：母片清單與位元組讀取由 {@link configureComposeEnv} 注入
 *   （App 啟動時由 `./rn-env.ts` 注入 Metro 資產與 `fetch`；Node 測試注入 fs 讀取）。
 * - 解析度預設 1024（契約 §2.3）；Hermes 效能疑慮時改 `kitten-compositor.ts` 的 `INJECT_RESOLUTION` 為 512。
 * - 合成輸入為 `kitten.genetics` 的 `appearance`、`noseColor`、`pawPadColor`（#391）；執行期暫代警告與夾具 `placeholderWarnings` 比對結果記入 {@link COMPOSE_LOG}。
 * - 不快取 17 槽 RGBA（每隻約 68 MB）；卡片只保留靜態圖 `file://` URI（原生寫入 card 目錄），
 *   舞台只保留最近 1 隻之槽位 PNG 檔（引用計數見 `SlotFileSet`，歸零才刪檔）；提供 `persist` 時跨啟動重用（`stage-cache-store.ts`）。
 * - 解碼／編碼一律走注入的原生 codec（ADR-005），不 import `../codec/png`，亦無 TS 退路。
 * - 本檔屬 App 層（非 Game Core），可用 `Date.now()`／`performance.now()` 計時。
 */
import type { KittenView } from '@shinuan/adoption-flow';
import {
  ALL_STAGE_SLOT_NAMES,
  DEFAULT_SIDE_LOAD_OPTIONS,
  FACE_LINE_SLOT_NAMES,
  GROOM_SLOT_NAMES,
  POSED_BODY_SLOTS,
  SIDE_SLOT_NAMES,
  SLOT_NAMES,
  bodyLevelCacheId,
  geneticCacheId,
  geneticVisualOptions,
  missingFaceLineSlots,
  type normalizeBodyLevel,
  planSideLoad,
  resolveSideLoadOptions,
  resolveSideReady,
  sideCacheId,
  type CompositorWarning,
  type ExtendedVisualOptions,
  type GroomSlotName,
  type SideLoadOptions,
  type SideLoadPlan,
  type StageSlotName,
} from '@shinuan/cat-compositor';
import { compareWarnings, type WarningComparison } from '../view-model/kitten-card';
import { FACE_OVERLAY_FILES } from '../view-model/snapshot-layout';
import { isComposeCodec, type ComposeCodec } from '../native/png-codec-core';
import { SlotFileSet } from '../native/slot-file-set';
import type {
  ComposeAppearance as NativeComposeAppearance,
  ComposeCardResult,
  ComposeSideOptions,
  ComposeSideSlot,
  ComposeStageResult,
} from '../native/ShinuanPngCodec.nitro';
import { STAGE_TIMING } from '../perf/stage-timing-runtime';
import { activeFault } from './faults';
import { COMPOSE_CODE_VERSION, fileNameOf as baseName, type StageCacheStore } from './stage-cache-store';
import {
  CompositingError,
  INJECT_RESOLUTION,
  compositorLayerFiles,
  loadAssetPool,
  type AssetPoolTimings,
  type EncodedSideSlot,
  type EncodedSlot,
  type LoadedPool,
  type composeKitten,
} from './kitten-compositor';

/**
 * 原生背景合成 API（SHINUAN-PERF-01；對應 Nitro `ShinuanPngCodec` 之合成方法）。
 * 像素合成全在原生背景執行緒；JS 只傳外觀與 cacheKey（不透明字串）並取回 `file://` 路徑。
 */
export interface NativeComposeApi {
  configureComposeMasters(layerFiles: string[], sources: string[]): Promise<void>;
  composeCard(groupId: string, cacheKey: string, appearance: NativeComposeAppearance): Promise<ComposeCardResult>;
  composeStageSlots(
    groupId: string,
    cacheKey: string,
    appearance: NativeComposeAppearance,
    side?: ComposeSideOptions,
  ): Promise<ComposeStageResult>;
  cancelGroup(groupId: string): Promise<void>;
}

/** 原生取消錯誤碼。 */
export const COMPOSE_CANCELLED_CODE = 'ERR_COMPOSE_CANCELLED';

/**
 * 是否為原生協作式取消所致之拒絕（呼叫端應靜默吞掉，不顯示錯誤畫面）。
 * 真機經 JNI 傳回的訊息前面會帶 Java 例外類別名稱，因此比對訊息中第一個錯誤碼，不要求位於開頭。
 */
export function isComposeCancelled(e: unknown): boolean {
  const m = e instanceof Error ? e.message : typeof e === 'string' ? e : '';
  return /ERR_[A-Z_]+/.exec(m)?.[0] === COMPOSE_CANCELLED_CODE;
}

/** 卡片靜態圖輸出邊長（像素）。 */
export const CARD_SNAPSHOT_SIZE = 256;

export interface ComposeLogEntry {
  readonly kittenId: string;
  readonly purpose: 'card' | 'stage';
  readonly composeMs: number;
  readonly snapshotOrEncodeMs: number;
  readonly runtimeWarnings: readonly CompositorWarning[];
  readonly comparison: WarningComparison;
}

export interface ComposeEnv {
  /** 母片檔名（含 `.png`）→ 資源名（原生直接解碼）或可取得位元組之 URI／鍵。 */
  readonly files: Readonly<Record<string, string>>;
  /** 側面圖檔名（含 `.png`）→ 來源，格式同 `files`；只在側面啟用時呼叫。未提供視同素材全缺。 */
  readonly sideFiles?: () => Readonly<Record<string, string>>;
  readonly fetchBytes: (uri: string) => Promise<Uint8Array>;
  /** 原生 PNG 編解碼（ADR-005）；必填，缺失即丟 {@link CompositingError}，不退回 TS 編解碼。 */
  readonly codec: ComposeCodec;
  /** 原生背景合成（PERF-01）；卡片與 17 槽合成必填，缺失即丟 {@link CompositingError}。 */
  readonly native?: NativeComposeApi;
  /** 目前這隻貓的合成結果跨啟動保存；未提供時每次啟動都重新合成。 */
  readonly persist?: ComposePersist;
}

export interface ComposePersist {
  readonly store: StageCacheStore;
  /** 全部素材內容的指紋；取不到時回 `null`，視同沒有保存。 */
  readonly assetTag: () => string | null;
}

/** 舞台用圖：`slots` 為正面、姿勢槽與 9 張嘴線、閉眼線（退回正面時也保留）；側面未啟用或素材全缺時 `sideSlots` 為空、`sideReady` 為 `false`。 */
export interface StageImages {
  readonly slots: EncodedSlot[];
  /** 依 `SIDE_SLOT_NAMES` 排序。 */
  readonly sideSlots: EncodedSideSlot[];
  /** 20 個側面槽都可用時才為 `true`。 */
  readonly sideReady: boolean;
}

interface StageCache {
  readonly kittenId: string;
  readonly level: BodyLevel;
  /** 小貓 ID 加上體型等級與側面設定。 */
  readonly cacheId: string;
  readonly images: Promise<StageImages>;
  readonly slots: Promise<EncodedSlot[]>;
  /** 跨啟動保存用的識別鍵；不保存時沒有。 */
  persistKey?: string;
  /** 命名時提前製作、貓家還沒取用時，為提前製作的 group；取用後清除。 */
  preparedBy?: string | undefined;
  /** 貓家取用的時間；計時從這裡算起，不含命名時已做的部分。 */
  claimedAt: number;
  /** 提前製作已完成、等貓家取用才執行的保存。 */
  saveOnClaim?: () => void;
  /** 圖檔刪除工作；提前製作取消後，同一隻要等這些結束才重做。 */
  readonly removals: Promise<void>[];
}

export const COMPOSE_LOG: ComposeLogEntry[] = [];
export let POOL_TIMINGS: AssetPoolTimings | null = null;

export const now = (): number => {
  const p = (globalThis as { performance?: { now?: () => number } }).performance;
  return typeof p?.now === 'function' ? p.now() : Date.now();
};

let env: ComposeEnv | null = null;
let poolPromise: Promise<LoadedPool> | null = null;
let stageCache: StageCache | null = null;
const cardUris = new Map<string, Promise<string>>();
const cardFiles = new Map<string, string>();
let mastersPromise: Promise<void> | null = null;
let groupSeq = 0;

/** 產生頁面／批次 groupId（每次呼叫唯一）。 */
export function newComposeGroupId(prefix: string): string {
  groupSeq += 1;
  return `${prefix}#${groupSeq}`;
}

/**
 * 共享合成工作（同一 cacheKey 之並行呼叫共用同一 Promise）。原生任務掛在專屬 `nativeGroup` 下，
 * 而非任一呼叫端的 group；`subs` 為仍在等待的呼叫端 group。全部訂閱者都取消才真正取消原生任務（R1 Blocking #1）。
 */
interface Inflight {
  readonly nativeGroup: string;
  readonly subs: Set<string>;
  readonly abandon: () => void;
}
const inflight = new Map<string, Inflight>();

/** 提前製作取消後仍在收尾（原生中止、刪檔）的工作。同一隻貓的檔名相同，須等它結束才能重做，否則會刪到新檔。 */
const retiring = new Map<string, Promise<unknown>>();

/** 登記共享工作；完成（成功或失敗）後自動移除。 */
function registerInflight(key: string, groupId: string, nativeGroup: string, p: Promise<unknown>, abandon: () => void): void {
  const entry: Inflight = { nativeGroup, subs: new Set([groupId]), abandon };
  inflight.set(key, entry);
  const done = (): void => {
    if (inflight.get(key) === entry) inflight.delete(key);
  };
  p.then(done, done);
}

/** 快取命中且工作尚未完成時，把新呼叫端納入訂閱者。 */
function subscribeInflight(key: string, groupId: string): void {
  inflight.get(key)?.subs.add(groupId);
}

/** 取消 group：佇列中者立即拒絕、執行中者協作中止；原生缺失或失敗只警告。共享工作須全部訂閱者取消才中止。 */
export function cancelComposeGroup(groupId: string): void {
  const n = env?.native;
  if (!n) return;
  for (const [key, entry] of [...inflight]) {
    if (entry.subs.delete(groupId) && entry.subs.size === 0) {
      inflight.delete(key);
      entry.abandon(); // 立即清快取，避免取消後新呼叫命中即將被拒絕的 Promise
      try {
        n.cancelGroup(entry.nativeGroup).catch((e: unknown) => warnCleanup(`cancelGroup 失敗 ${entry.nativeGroup}`, e));
      } catch (e) {
        warnCleanup(`cancelGroup 失敗 ${entry.nativeGroup}`, e);
      }
    }
  }
  try {
    n.cancelGroup(groupId).catch((e: unknown) => warnCleanup(`cancelGroup 失敗 ${groupId}`, e));
  } catch (e) {
    warnCleanup(`cancelGroup 失敗 ${groupId}`, e);
  }
}

function requireNative(e: ComposeEnv, phase: 'compose' | 'encode' = 'compose'): NativeComposeApi {
  if (!e.native) throw new CompositingError(phase, '未注入原生合成模組（ComposeEnv.native），不退回 JS 像素合成');
  return e.native;
}

/** 母片只對原生注入一次（含重複呼叫防護）；失敗後清除記憶可重試。 */
function ensureMasters(e: ComposeEnv): Promise<void> {
  if (mastersPromise === null) {
    const n = requireNative(e);
    const files = poolFiles(e);
    // 非合成器零件也須一併注入：靜態卡片另疊的嘴／鬍鬚線稿，以及舞台的 9 張嘴線與閉眼線（smile 兩邊都用，只送一次）。
    const overlays = [...new Set<string>([...Object.values(FACE_OVERLAY_FILES), ...FACE_LINE_SLOT_NAMES.map((s) => `${s}.png`)])]
      .filter((f) => Object.prototype.hasOwnProperty.call(files, f))
      .map((f) => [f, files[f]!] as const);
    const layers = [...compositorLayerFiles(files), ...overlays].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    const p: Promise<void> = n
      .configureComposeMasters(
        layers.map(([f]) => f),
        layers.map(([, s]) => s),
      )
      .catch((err: unknown) => {
        if (mastersPromise === p) mastersPromise = null;
        throw new CompositingError('asset-pool', `原生母片注入失敗：${err instanceof Error ? err.message : String(err)}`, err);
      });
    mastersPromise = p;
  }
  return mastersPromise;
}

export function toNativeAppearance(a: ComposeAppearance): NativeComposeAppearance {
  const x = a as ComposeAppearance & {
    coatLength?: string;
    noseColor?: { id: string; hex: string; secondaryHex?: string | null };
    pawPadColor?: { id: string; hex: string; secondaryHex?: string | null };
  };
  const feat = (f: { id: string; hex: string; secondaryHex?: string | null } | undefined) =>
    f ? { id: f.id, hex: f.hex, ...(f.secondaryHex ? { secondaryHex: f.secondaryHex } : {}) } : undefined;
  const out: NativeComposeAppearance = {
    head: x.head,
    ears: x.ears,
    eyes: x.eyes,
    body: x.body,
    tail: x.tail,
    coatPattern: x.coatPattern,
    pupilColor: x.pupilColor,
    primaryHex: x.colorParams.primaryHex,
    lightnessDelta: x.colorParams.lightnessDelta ?? 0,
    saturationDelta: x.colorParams.saturationDelta ?? 0,
  };
  if (x.colorParams.secondaryHex) out.secondaryHex = x.colorParams.secondaryHex;
  if (x.coatLength) out.coatLength = x.coatLength;
  const nose = feat(x.noseColor);
  if (nose) out.noseColor = nose;
  const paw = feat(x.pawPadColor);
  if (paw) out.pawPadColor = paw;
  return out;
}

/** 原生警告 `code:field` → 既有警告型別；以 fixture 警告補齊 requested／fallback／message（找不到則填空值）。 */
function mapNativeWarnings(raw: readonly string[], fixture: KittenView['placeholderWarnings']): CompositorWarning[] {
  return raw.map((w) => {
    const i = w.indexOf(':');
    const code = (i < 0 ? w : w.slice(0, i)) as CompositorWarning['code'];
    const field = i < 0 ? '' : w.slice(i + 1);
    const hit = fixture.find((f) => f.code === code && f.field === field);
    return hit
      ? ({ code, field, requested: hit.requested, fallback: hit.fallback, message: hit.message } as CompositorWarning)
      : ({ code, field, requested: null, fallback: '', message: w } as CompositorWarning);
  });
}

function warnCleanup(message: string, error: unknown): void {
  console.warn(`[compose] ${message}`, error);
}

/** 釋放舞台快取持有的那 1 個引用（舞台資產各自持有的引用不受影響）。 */
function dropStageCache(c: { slots: Promise<EncodedSlot[]> } | null): void {
  if (!c) return;
  c.slots.then(
    (s) => s[0]?.fileSet.release(),
    () => undefined,
  );
}

/** 刪除已追蹤的卡片檔（失敗只警告）；跨啟動保存中的那張留著。 */
function dropCardFiles(codec: ComposeCodec | undefined): void {
  const names = [...cardFiles.values()].filter((n) => env?.persist?.store.keepsCard(n) !== true);
  cardFiles.clear();
  if (!codec) return;
  for (const n of names) {
    try {
      codec.removeCardFile(n).catch((e: unknown) => warnCleanup(`卡片暫存刪除失敗 ${n}`, e));
    } catch (e) {
      warnCleanup(`卡片暫存刪除失敗 ${n}`, e);
    }
  }
}

/** 注入母片來源與位元組讀取；重新注入會清空資產池與全部快取。 */
export function configureComposeEnv(next: ComposeEnv): void {
  dropStageCache(stageCache);
  dropCardFiles(env?.codec);
  env = next;
  mastersPromise = null;
  if (next.native) {
    // 啟動時注入母片一次（失敗不阻擋；首次合成時會重試）
    ensureMasters(next).catch(() => undefined);
  }
  poolPromise = null;
  POOL_TIMINGS = null;
  stageCache = null;
  cardUris.clear();
  COMPOSE_LOG.length = 0;
}

/** 同步檢查 codec 是否注入；缺失丟指定階段之 {@link CompositingError}。 */
function requireCodec(e: ComposeEnv, phase: 'asset-decode' | 'encode'): ComposeCodec {
  if (!isComposeCodec(e.codec)) throw new CompositingError(phase, '未注入原生編解碼器（ComposeEnv.codec），不退回 TS 編解碼');
  return e.codec;
}

function requireEnv(): ComposeEnv {
  if (env === null) throw new CompositingError('asset-fetch', '合成服務尚未注入環境（請先呼叫 configureComposeEnv）');
  return env;
}

function poolFiles(e: ComposeEnv): Record<string, string> {
  const files: Record<string, string> = { ...e.files };
  if (activeFault() === 'part-missing') {
    const victim = Object.keys(files).find((f) => f.startsWith('head__flat_face__fur_base'));
    if (victim) files[victim] = `${files[victim]}.__missing__.png`;
  }
  return files;
}

/** 取得（必要時建立）資產池；失敗後清除記憶，下次呼叫會重試。 */
export function getPool(): Promise<LoadedPool> {
  if (poolPromise === null) {
    const e = requireEnv();
    const codec = requireCodec(e, 'asset-decode');
    const p: Promise<LoadedPool> = loadAssetPool({ files: poolFiles(e), fetchBytes: e.fetchBytes, codec }, now).then(
      (loaded) => {
        if (poolPromise === p) {
          POOL_TIMINGS = loaded.timings;
          STAGE_TIMING.recordPool(loaded.timings); // #182／#190：fetch／nativeDecode／poolBuild
        }
        return loaded;
      },
      (err: unknown) => {
        if (poolPromise === p) poolPromise = null;
        throw err;
      },
    );
    poolPromise = p;
  }
  return poolPromise;
}

/** 預設 groupId（呼叫端未指定時；整批共用，離開時可由呼叫端取消）。 */
const DEFAULT_GROUP = 'default';

/** 體型等級（`PetViewModel.bodyLevel`）：0 標準、1 微胖、2 胖胖。 */
export type BodyLevel = ReturnType<typeof normalizeBodyLevel>;

/** 原生合成前置：母片已注入（一次）＋診斷故障注入。 */
async function prepareNative(e: ComposeEnv, phase: 'compose' | 'encode'): Promise<NativeComposeApi> {
  const n = requireNative(e, phase);
  await ensureMasters(e);
  if (activeFault() === 'compose') throw new CompositingError('compose', '合成失敗：診斷用故障注入（fault=compose）');
  return n;
}

/** 小貓的原生合成輸入：外觀加上遺傳鼻色與肉球色。體型等級 0 不帶欄位，識別鍵與舊快取相同。 */
const toNativeKitten = ({ kitten: { genetics } }: KittenView, level: BodyLevel = 0): NativeComposeAppearance => {
  const appearance = toNativeAppearance({ ...genetics.appearance, ...geneticVisualOptions(genetics) });
  return level === 0 ? appearance : { ...appearance, bodyLevel: level };
};

/** 一胎卡片靜態圖（原生寫入 card 目錄之 `file://` URI，供 RN `<Image source={{ uri }}>`）；同一隻小貓同一體型等級只合成一次。領養與育種的卡片一律等級 0。 */
export function getCardImageUri(view: KittenView, groupId: string = DEFAULT_GROUP, level: BodyLevel = 0): Promise<string> {
  const { kittenId } = view.kitten;
  const id = kittenCacheId(view, level);
  let p = cardUris.get(id);
  if (p) subscribeInflight(id, groupId);
  if (!p) {
    const e = requireEnv();
    requireCodec(e, 'encode');
    requireNative(e, 'encode');
    const nativeGroup = newComposeGroupId('shared-card');
    const created: Promise<string> = (async () => {
      const n = await prepareNative(e, 'compose');
      const t0 = now();
      const r = await n.composeCard(nativeGroup, id, toNativeKitten(view, level));
      const composeMs = now() - t0;
      const warnings = mapNativeWarnings(r.warnings, view.placeholderWarnings);
      const comparison = compareWarnings(warnings, view.placeholderWarnings);
      cardFiles.set(id, baseName(r.uri));
      COMPOSE_LOG.push({ kittenId, purpose: 'card', composeMs, snapshotOrEncodeMs: 0, runtimeWarnings: warnings, comparison });
      return r.uri;
    })();
    created.catch(() => {
      if (cardUris.get(id) === created) cardUris.delete(id);
    });
    cardUris.set(id, created);
    registerInflight(id, groupId, nativeGroup, created, () => {
      if (cardUris.get(id) === created) cardUris.delete(id);
    });
    p = created;
  }
  return p;
}

/** 合成輸入之外觀型別（即 `PetAppearance`，見 kitten-compositor.composeKitten）。 */
export type ComposeAppearance = Parameters<typeof composeKitten>[1];

/**
 * 以外觀（`PetAppearance`）為輸入之卡片靜態圖（#232 PR-2／D21）：供 SCR-ADOPT-01 父母卡 displayAppearance 與
 * 前 3 格代表花色 topCoats[i].appearance。`cacheKey` 由呼叫端提供（相同外觀同 key，只合成一次；
 * 外觀含 `head`＝頭型，原生端據此選五官座標並疊嘴／鬍鬚，故 key 須對應完整外觀，呼叫端不得跨頭型共用 key）；
 * 既有 {@link getCardImageUri}／{@link getStageSlots} 行為不變。失敗不留快取，呼叫端應降級為 Swatch。
 */
export function getAppearanceCardUri(cacheKey: string, appearance: ComposeAppearance, groupId: string = DEFAULT_GROUP): Promise<string> {
  const id = `appearance:${cacheKey}`;
  let p = cardUris.get(id);
  if (p) subscribeInflight(id, groupId);
  if (!p) {
    const e = requireEnv();
    requireCodec(e, 'encode');
    requireNative(e, 'encode');
    const nativeGroup = newComposeGroupId('shared-card');
    const created: Promise<string> = (async () => {
      const n = await prepareNative(e, 'compose');
      const r = await n.composeCard(nativeGroup, id, toNativeAppearance(appearance));
      cardFiles.set(id, baseName(r.uri));
      return r.uri;
    })();
    created.catch(() => {
      if (cardUris.get(id) === created) cardUris.delete(id);
    });
    cardUris.set(id, created);
    registerInflight(id, groupId, nativeGroup, created, () => {
      if (cardUris.get(id) === created) cardUris.delete(id);
    });
    p = created;
  }
  return p;
}

/** 母片檔名是否含全部姿勢與理毛素材（`body_torso__<pose>__{fur_base,linework}.png`）。 */
export function hasPoseMasterFiles(files: Readonly<Record<string, string>>): boolean {
  return POSED_BODY_SLOTS.every(([, variant]) => ['fur_base', 'linework'].every((layer) => `body_torso__${variant}__${layer}.png` in files));
}

/** 舞台正面槽位名稱（不含 9 張嘴線與閉眼線）：含姿勢母片＝27 槽（assetId 1..24、54..56），否則 17 槽。 */
export function stageSlotNamesFor(files: Readonly<Record<string, string>>): readonly (StageSlotName | GroomSlotName)[] {
  return hasPoseMasterFiles(files) ? [...ALL_STAGE_SLOT_NAMES, ...GROOM_SLOT_NAMES] : SLOT_NAMES;
}

/** 9 張嘴線與閉眼線的來源須齊全；缺任何一張即拋錯，不以透明圖或舊圖代替。 */
function requireFaceLineFiles(files: Readonly<Record<string, string>>): void {
  const missing = missingFaceLineSlots(Object.keys(files).map(stripPng));
  if (missing.length > 0) throw new CompositingError('asset-pool', `嘴線與閉眼線素材不齊全，缺少 ${missing.join('、')}`);
}

const stripPng = (file: string): string => file.replace(/\.png$/i, '');

/** 決定要交給原生端的側面檔；`undefined` 代表維持正面。素材只缺一部分時拋錯。 */
function planNativeSide(e: ComposeEnv, appearance: ComposeAppearance, coatLength: string | undefined, options: SideLoadOptions): ComposeSideOptions | undefined {
  if (!options.enabled) return undefined;
  const sideFiles = e.sideFiles?.() ?? {};
  let plan: SideLoadPlan;
  try {
    plan = planSideLoad({
      options,
      availableNames: Object.keys(sideFiles).map(stripPng),
      appearance,
      mainLayerKeys: new Set(compositorLayerFiles(poolFiles(e)).map(([f]) => stripPng(f))),
      // 與傳給原生端的毛長相同，清單才會和合成時一致
      visualOptions: { coatLength: coatLength as ExtendedVisualOptions['coatLength'] },
    });
  } catch (err) {
    throw new CompositingError('asset-pool', `側面圖無法載入：${err instanceof Error ? err.message : String(err)}`, err);
  }
  if (plan.layers === null) return undefined;
  const layerFiles = plan.layers.map((n) => `${n}.png`);
  return { enabled: true, resolution: plan.resolution, layerFiles, sources: layerFiles.map((f) => sideFiles[f]!) };
}

/** 核對原生端回傳的側面槽並依 `SIDE_SLOT_NAMES` 排序；不齊全或混入其他槽都拋錯。 */
function orderSideSlots(raw: readonly ComposeSideSlot[]): ComposeSideSlot[] {
  const byName = new Map(raw.map((s) => [s.slot, s]));
  try {
    if (!resolveSideReady(byName.keys())) throw new Error('沒有任何側面槽');
    if (raw.length !== SIDE_SLOT_NAMES.length) throw new Error(`期望 ${SIDE_SLOT_NAMES.length} 張，實得 ${raw.length} 張`);
  } catch (err) {
    throw new CompositingError('encode', `原生側面槽不符：${err instanceof Error ? err.message : String(err)}`, err);
  }
  return SIDE_SLOT_NAMES.map((n) => byName.get(n)!);
}

/** 這隻貓在這個體型等級的識別；等級 0 與加入體型等級前相同。 */
const kittenCacheId = ({ kitten: { kittenId, genetics } }: KittenView, level: BodyLevel): string =>
  bodyLevelCacheId(geneticCacheId(kittenId, genetics), level);

/** 保存用的識別鍵：合成程式版本、素材內容與這隻貓的體型等級；`null` 表示不保存。診斷用故障注入時不讀也不寫。 */
function persistBase(e: ComposeEnv, view: KittenView, level: BodyLevel): { readonly store: StageCacheStore; readonly base: readonly unknown[] } | null {
  if (!e.persist || activeFault() !== null) return null;
  const assets = e.persist.assetTag();
  if (assets === null) return null;
  return { store: e.persist.store, base: [COMPOSE_CODE_VERSION, assets, kittenCacheId(view, level), toNativeKitten(view, level)] };
}

const cardPersistKey = (base: readonly unknown[]): string => JSON.stringify([...base, 'card', CARD_SNAPSHOT_SIZE]);

/** 動畫就緒前顯示的靜態圖：只取已經有的，不為此合成；沒有就回 `null`。 */
export async function getStillCatUri(view: KittenView, level: BodyLevel = 0): Promise<string | null> {
  const known = cardUris.get(kittenCacheId(view, level));
  if (known) return known.catch(() => null);
  const persist = persistBase(requireEnv(), view, level);
  if (persist === null) return null;
  return persist.store.findCard(cardPersistKey(persist.base));
}

/** 動畫就緒後備妥靜態圖並一起保存，供下次啟動使用；回傳其 URI。不保存時回 `null`。 */
export async function rememberStillCat(view: KittenView, groupId: string = DEFAULT_GROUP, level: BodyLevel = 0): Promise<string | null> {
  const persist = persistBase(requireEnv(), view, level);
  const stageKey = stageCache?.kittenId === view.kitten.kittenId && stageCache.level === level ? stageCache.persistKey : undefined;
  if (persist === null || stageKey === undefined) return null;
  const { store, base } = persist;
  const key = cardPersistKey(base);
  const saved = await store.findCard(key);
  if (saved !== null) return saved;
  const uri = await getCardImageUri(view, groupId, level);
  const name = baseName(uri);
  await store.saveCard(stageKey, key, uri, [...cardFiles.values()].filter((n) => n !== name));
  return uri;
}

/** 貓家取用提前製作的結果：計時從現在算起，並改由貓家的 group 決定是否取消。 */
function claimStage(entry: StageCache, key: string): void {
  if (entry.preparedBy === undefined) return;
  inflight.get(key)?.subs.delete(entry.preparedBy);
  entry.preparedBy = undefined;
  entry.claimedAt = now();
  STAGE_TIMING.beginStage(entry.kittenId);
  entry.saveOnClaim?.();
}

function loadStage(view: KittenView, groupId: string, side: SideLoadOptions, early = false, level: BodyLevel = 0): StageCache {
  const id = view.kitten.kittenId;
  const cacheId = sideCacheId(kittenCacheId(view, level), side);
  const key = `stage:${cacheId}`;
  if (stageCache && stageCache.cacheId === cacheId) {
    if (!early) claimStage(stageCache, key);
    else if (stageCache.preparedBy !== undefined) stageCache.preparedBy = groupId;
    subscribeInflight(key, groupId);
    return stageCache;
  }
  const e = requireEnv();
  const codec = requireCodec(e, 'encode');
  requireNative(e, 'encode');
  if (!early) STAGE_TIMING.beginStage(id); // #182：舞台載入計時起點（槽位開始合成）
  const nativeGroup = newComposeGroupId('shared-stage');
  let abandoned = false;
  const removals: Promise<void>[] = [];
  const load = async (): Promise<StageImages> => {
    requireFaceLineFiles(e.files);
    // 送出原生合成前就取消時，原生端還沒有這個工作可取消，須在此擋下
    const stopIfAbandoned = (): void => {
      if (abandoned) throw new Error(`${COMPOSE_CANCELLED_CODE}: 送出前已取消（group=${nativeGroup}）`);
    };
    const previous = retiring.get(key);
    if (previous) {
      await previous;
      stopIfAbandoned();
    }
    const appearance = view.kitten.genetics.appearance;
    const nativeAppearance = toNativeKitten(view, level);
    // 正面 27 槽（母片含姿勢素材時，否則 17 槽）後接 9 張嘴線與閉眼線；育種室卡片不經此路徑。缺槽不靜默略過（PIT-015）。
    const stageSlots = [...stageSlotNamesFor(poolFiles(e)), ...FACE_LINE_SLOT_NAMES];
    const persist = persistBase(e, view, level);
    const store = persist?.store;
    const newFileSet = (names: readonly string[]): SlotFileSet => {
      store?.own(names);
      const remove = (name: string): Promise<void> => {
        const p = !store || store.disown(name) ? codec.removeSlotFile(name) : Promise.resolve();
        removals.push(p);
        return p;
      };
      return new SlotFileSet(names, remove, warnCleanup);
    };
    let persistKey: string | null = null;
    if (persist !== null) {
      const plan = planNativeSide(e, appearance, nativeAppearance.coatLength, side);
      persistKey = JSON.stringify([...persist.base, side, plan?.resolution ?? null, plan?.layerFiles ?? [], INJECT_RESOLUTION, stageSlots]);
      const t0 = now();
      const cached = await persist.store.findStage(persistKey);
      stopIfAbandoned();
      if (cached !== null) {
        STAGE_TIMING.record('compose', now() - t0);
        entry.persistKey = persistKey;
        const names = [...cached.slots, ...cached.sideSlots].map((f) => baseName(f.uri));
        const shared = { origin: `沿用上次合成 cacheKey=stage:${id.slice(0, 12)}`, fileSet: newFileSet(names) };
        return {
          slots: stageSlots.map((slot, i) => ({ slot, fileUri: cached.slots[i]!.uri, fileName: names[i]!, ...shared })),
          sideSlots: cached.sideSlots.map((s) => ({ slot: s.slot as EncodedSideSlot['slot'], fileUri: s.uri, fileName: baseName(s.uri), ...shared })),
          sideReady: cached.sideSlots.length > 0,
        };
      }
      if (stageCache === entry) await persist.store.invalidate(new Set(cardFiles.values()));
    }
    const n = await prepareNative(e, 'compose');
    stopIfAbandoned();
    const nativeSide = planNativeSide(e, appearance, nativeAppearance.coatLength, side);
    const t0 = now();
    const r = await (nativeSide
      ? n.composeStageSlots(nativeGroup, key, nativeAppearance, nativeSide)
      : n.composeStageSlots(nativeGroup, key, nativeAppearance));
    const composeMs = now() - t0;
    const names = r.slotUris.map(baseName);
    const rawSide = nativeSide ? r.sideSlots : [];
    const fileSet = newFileSet([...names, ...rawSide.map((s) => baseName(s.uri))]);
    if (abandoned) {
      fileSet.release(); // 取消時原生端已做完：不留檔
      throw new Error(`${COMPOSE_CANCELLED_CODE}: 完成前已取消（group=${nativeGroup}）`);
    }
    STAGE_TIMING.record('compose', now() - Math.max(t0, entry.claimedAt));
    if (r.slotUris.length !== stageSlots.length) {
      fileSet.release(); // 舊版原生端回傳的張數不足；不沿用也不留檔
      throw new CompositingError('encode', `原生槽位數量不符：期望 ${stageSlots.length}，實得 ${r.slotUris.length}`);
    }
    const warnings = mapNativeWarnings(r.warnings, view.placeholderWarnings);
    const comparison = compareWarnings(warnings, view.placeholderWarnings);
    let sideSlots: EncodedSideSlot[] = [];
    if (nativeSide) {
      const sideOrigin = `原生合成 ${nativeSide.resolution}px cacheKey=stage:${id.slice(0, 12)}`;
      try {
        sideSlots = orderSideSlots(rawSide).map((s) => ({
          slot: s.slot as EncodedSideSlot['slot'],
          fileUri: s.uri,
          fileName: baseName(s.uri),
          origin: sideOrigin,
          fileSet,
        }));
      } catch (err) {
        fileSet.release(); // 不留半套槽位檔
        throw err;
      }
    }
    const origin = `原生合成 ${INJECT_RESOLUTION}px cacheKey=stage:${id.slice(0, 12)}`;
    const slots: EncodedSlot[] = stageSlots.map((slot, i) => ({ slot, fileUri: r.slotUris[i]!, fileName: names[i]!, origin, fileSet }));
    COMPOSE_LOG.push({ kittenId: id, purpose: 'stage', composeMs, snapshotOrEncodeMs: 0, runtimeWarnings: warnings, comparison });
    // 載入途中已換貓或重置時不保存，避免蓋掉目前那隻
    if (persistKey !== null && stageCache === entry) {
      const stageKey = persistKey;
      const save = (): void => {
        entry.persistKey = stageKey;
        void store?.saveStage(stageKey, r.slotUris, sideSlots.map((s) => ({ slot: s.slot, uri: s.fileUri })));
      };
      // 命名時不讀檔算雜湊，也不保存可能被放棄的貓
      if (entry.preparedBy === undefined) save();
      else entry.saveOnClaim = save;
    }
    return { slots, sideSlots, sideReady: sideSlots.length > 0 };
  };
  const images = load();
  const slots = images.then((r) => r.slots);
  slots.catch(() => undefined); // 只取 images 的呼叫端不會處理這個 Promise
  const entry: StageCache = { kittenId: id, level, cacheId, images, slots, preparedBy: early ? groupId : undefined, claimedAt: 0, removals };
  dropStageCache(stageCache);
  stageCache = entry;
  registerInflight(key, groupId, nativeGroup, images, () => {
    abandoned = true;
    if (stageCache === entry) stageCache = null;
  });
  images.catch((e: unknown) => {
    // 快取已換成新一輪載入（同一隻貓取消後立刻重開）時，舊任務遲到的拒絕不得結束新一輪計時。
    const replaced = stageCache !== null && stageCache !== entry;
    if (stageCache === entry) stageCache = null;
    // D-263-80：取消（例如放養中重開 App）不是載入失敗，不得記為 error。
    if (!replaced && entry.preparedBy === undefined) STAGE_TIMING.endStage(isComposeCancelled(e) ? 'cancelled' : 'error', id);
  });
  return entry;
}

/** Rive 注入用舞台槽位 PNG（含姿勢素材母片時 36 槽，否則 26 槽；皆含 9 張嘴線與閉眼線）；只保留最近 1 隻。育種室卡片仍為 17 槽。 */
export function getStageSlots(view: KittenView, groupId: string = DEFAULT_GROUP): Promise<EncodedSlot[]> {
  return loadStage(view, groupId, DEFAULT_SIDE_LOAD_OPTIONS).slots;
}

/**
 * 舞台用圖，可選擇載入側面圖（預設關閉、512）。與 {@link getStageSlots} 共用最近 1 隻的快取；側面設定或體型等級不同視為不同結果。
 * 取消時以 {@link isComposeCancelled} 可辨識的錯誤拒絕，呼叫端不得當成失敗。
 */
export function getStageImages(view: KittenView, groupId: string = DEFAULT_GROUP, sideOptions?: Partial<SideLoadOptions>, level: BodyLevel = 0): Promise<StageImages> {
  return loadStage(view, groupId, resolveSideLoadOptions(sideOptions), false, level).images;
}

/**
 * 命名時提前製作貓家用圖。貓家以相同側面設定呼叫 {@link getStageImages} 時沿用同一次結果；
 * 在那之前可用 {@link cancelPreparedStage} 放棄。
 */
export function prepareStageImages(view: KittenView, groupId: string, sideOptions?: Partial<SideLoadOptions>): Promise<StageImages> {
  return loadStage(view, groupId, resolveSideLoadOptions(sideOptions), true).images;
}

/** 放棄提前製作：進行中就中止，已完成就刪檔；貓家已取用時不影響貓家。可重複呼叫。 */
export function cancelPreparedStage(groupId: string): void {
  const entry = stageCache?.preparedBy === groupId ? stageCache : null;
  cancelComposeGroup(groupId);
  if (entry === null) return;
  if (stageCache === entry) stageCache = null;
  dropStageCache(entry);
  const key = `stage:${entry.cacheId}`;
  const ignore = (): void => undefined;
  const done: Promise<unknown> = entry.slots.then(ignore, ignore).then(() => Promise.all(entry.removals.map((p) => p.catch(ignore))));
  retiring.set(key, done);
  void done.then(() => {
    if (retiring.get(key) === done) retiring.delete(key);
  });
}

/** 目前舞台快取所屬小貓（測試／診斷用）；無則 null。 */
export function stageCachedKittenId(): string | null {
  return stageCache?.kittenId ?? null;
}

/** 重置時釋放：清空卡片 URI、舞台快取、跨啟動保存的結果與紀錄（資產池保留重用）。 */
export function releaseComposeCaches(): void {
  void env?.persist?.store.invalidate();
  dropStageCache(stageCache);
  dropCardFiles(env?.codec);
  cardUris.clear();
  stageCache = null;
  COMPOSE_LOG.length = 0;
}
