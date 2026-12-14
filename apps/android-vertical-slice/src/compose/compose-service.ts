/**
 * Android 合成服務（Web `compose-service.ts` 之移植）：資產池單例、一胎卡片靜態圖與 Rive 注入用 17 槽 PNG。
 *
 * - 不 import react-native：母片清單與位元組讀取由 {@link configureComposeEnv} 注入
 *   （App 啟動時由 `./rn-env.ts` 注入 Metro 資產與 `fetch`；Node 測試注入 fs 讀取）。
 * - 解析度預設 1024（契約 §2.3）；Hermes 效能疑慮時改 `kitten-compositor.ts` 的 `INJECT_RESOLUTION` 為 512。
 * - 合成輸入只用 `kitten.genetics.appearance`；執行期暫代警告與夾具 `placeholderWarnings` 比對結果記入 {@link COMPOSE_LOG}。
 * - 不快取 17 槽 RGBA（每隻約 68 MB）；卡片只保留靜態圖 `file://` URI（原生寫入 card 目錄），
 *   舞台只保留最近 1 隻之槽位 PNG 檔（引用計數見 `SlotFileSet`，歸零才刪檔）。
 * - 解碼／編碼一律走注入的原生 codec（ADR-005），不 import `../codec/png`，亦無 TS 退路。
 * - 本檔屬 App 層（非 Game Core），可用 `Date.now()`／`performance.now()` 計時。
 */
import type { KittenView } from '@shinuan/adoption-flow';
import type { CompositorWarning } from '@shinuan/cat-compositor';
import { compareWarnings, type WarningComparison } from '../view-model/kitten-card';
import { isComposeCodec, type ComposeCodec } from '../native/png-codec-core';
import { STAGE_TIMING } from '../perf/stage-timing-runtime';
import { activeFault } from './faults';
import {
  CompositingError,
  composeCardSnapshot,
  composeKitten,
  createKittenCompositor,
  encodeSlots,
  loadAssetPool,
  type AssetPoolTimings,
  type EncodedSlot,
  type LoadedPool,
} from './kitten-compositor';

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
  readonly fetchBytes: (uri: string) => Promise<Uint8Array>;
  /** 原生 PNG 編解碼（ADR-005）；必填，缺失即丟 {@link CompositingError}，不退回 TS 編解碼。 */
  readonly codec: ComposeCodec;
}

export const COMPOSE_LOG: ComposeLogEntry[] = [];
export let POOL_TIMINGS: AssetPoolTimings | null = null;

export const now = (): number => {
  const p = (globalThis as { performance?: { now?: () => number } }).performance;
  return typeof p?.now === 'function' ? p.now() : Date.now();
};

let env: ComposeEnv | null = null;
let poolPromise: Promise<LoadedPool> | null = null;
let stageCache: { kittenId: string; slots: Promise<EncodedSlot[]> } | null = null;
const cardUris = new Map<string, Promise<string>>();
const cardFiles = new Map<string, string>();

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

/** 刪除已追蹤的卡片檔（失敗只警告）。 */
function dropCardFiles(codec: ComposeCodec | undefined): void {
  const names = [...cardFiles.values()];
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

async function composeFor(view: KittenView) {
  const { pool } = await getPool();
  if (activeFault() === 'compose') throw new CompositingError('compose', '合成失敗：診斷用故障注入（fault=compose）');
  const cbT0 = now();
  const compositor = await createKittenCompositor(pool);
  STAGE_TIMING.record('compositorBuild', now() - cbT0);
  const composed = composeKitten(compositor, view.kitten.genetics.appearance, now);
  const comparison = compareWarnings(composed.warnings, view.placeholderWarnings);
  return { composed, comparison };
}

/** 一胎卡片靜態圖（原生寫入 card 目錄之 `file://` URI，供 RN `<Image source={{ uri }}>`）；同一隻小貓只合成一次。 */
export function getCardImageUri(view: KittenView): Promise<string> {
  const id = view.kitten.kittenId;
  let p = cardUris.get(id);
  if (!p) {
    const e = requireEnv();
    const codec = requireCodec(e, 'encode');
    const created: Promise<string> = (async () => {
      const { composed, comparison } = await composeFor(view);
      const s0 = now();
      const snap = composeCardSnapshot(composed, CARD_SNAPSHOT_SIZE);
      const uri = await codec.writeCardPng(snap, id);
      cardFiles.set(id, uri.slice(uri.lastIndexOf('/') + 1));
      COMPOSE_LOG.push({ kittenId: id, purpose: 'card', composeMs: composed.composeMs, snapshotOrEncodeMs: now() - s0, runtimeWarnings: composed.warnings, comparison });
      return uri;
    })();
    created.catch(() => {
      if (cardUris.get(id) === created) cardUris.delete(id);
    });
    cardUris.set(id, created);
    p = created;
  }
  return p;
}

/** 合成輸入之外觀型別（即 `PetAppearance`，見 kitten-compositor.composeKitten）。 */
export type ComposeAppearance = Parameters<typeof composeKitten>[1];

/**
 * 以外觀（`PetAppearance`）為輸入之卡片靜態圖（#232 PR-2／D21）：供 SCR-ADOPT-01 父母卡 displayAppearance 與
 * 前 3 格代表花色 topCoats[i].appearance。`cacheKey` 由呼叫端提供（相同外觀同 key，只合成一次）；
 * 既有 {@link getCardImageUri}／{@link getStageSlots} 行為不變。失敗不留快取，呼叫端應降級為 Swatch。
 */
export function getAppearanceCardUri(cacheKey: string, appearance: ComposeAppearance): Promise<string> {
  const id = `appearance:${cacheKey}`;
  let p = cardUris.get(id);
  if (!p) {
    const e = requireEnv();
    const codec = requireCodec(e, 'encode');
    const created: Promise<string> = (async () => {
      const { pool } = await getPool();
      if (activeFault() === 'compose') throw new CompositingError('compose', '合成失敗：診斷用故障注入（fault=compose）');
      const compositor = await createKittenCompositor(pool);
      const composed = composeKitten(compositor, appearance, now);
      const snap = composeCardSnapshot(composed, CARD_SNAPSHOT_SIZE);
      const uri = await codec.writeCardPng(snap, id);
      cardFiles.set(id, uri.slice(uri.lastIndexOf('/') + 1));
      return uri;
    })();
    created.catch(() => {
      if (cardUris.get(id) === created) cardUris.delete(id);
    });
    cardUris.set(id, created);
    p = created;
  }
  return p;
}

/** Rive 注入用 17 槽 PNG；只保留最近 1 隻。 */
export function getStageSlots(view: KittenView): Promise<EncodedSlot[]> {
  const id = view.kitten.kittenId;
  if (stageCache && stageCache.kittenId === id) return stageCache.slots;
  const e = requireEnv();
  const codec = requireCodec(e, 'encode');
  STAGE_TIMING.beginStage(id); // #182：舞台載入計時起點（槽位開始合成）
  const slots = (async () => {
    const { composed, comparison } = await composeFor(view);
    STAGE_TIMING.record('compose', composed.composeMs);
    const e0 = now();
    const encoded = await encodeSlots(composed, codec, (ms) => STAGE_TIMING.record('encodeWrite', ms), warnCleanup, now);
    COMPOSE_LOG.push({ kittenId: id, purpose: 'stage', composeMs: composed.composeMs, snapshotOrEncodeMs: now() - e0, runtimeWarnings: composed.warnings, comparison });
    return encoded;
  })();
  dropStageCache(stageCache);
  stageCache = { kittenId: id, slots };
  slots.catch(() => {
    if (stageCache?.slots === slots) stageCache = null;
    STAGE_TIMING.endStage('error', id);
  });
  return slots;
}

/** 目前舞台快取所屬小貓（測試／診斷用）；無則 null。 */
export function stageCachedKittenId(): string | null {
  return stageCache?.kittenId ?? null;
}

/** 重置時釋放：清空卡片 URI、舞台快取與紀錄（資產池保留重用）。 */
export function releaseComposeCaches(): void {
  dropStageCache(stageCache);
  dropCardFiles(env?.codec);
  cardUris.clear();
  stageCache = null;
  COMPOSE_LOG.length = 0;
}
