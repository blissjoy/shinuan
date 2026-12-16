/**
 * 瀏覽器內合成服務：資產池（1024）單例、一胎卡片靜態圖與 Rive 注入用 17 槽 PNG。
 *
 * - 合成輸入只用 `kitten.genetics.appearance`；每次合成之執行期暫代警告與夾具 `placeholderWarnings` 比對結果記入 {@link COMPOSE_LOG}。
 * - 不快取 17 槽 RGBA（每隻約 68 MB）；卡片只保留靜態圖 Object URL，舞台只保留最近 1 隻之 PNG 位元組。
 * - 重置（{@link releaseComposeCaches}）時撤銷全部 Object URL 並清空快取；資產池保留重用。
 */
import type { KittenView } from '@shinuan/adoption-flow';
import type { CompositorWarning } from '@shinuan/cat-compositor';
import { compareWarnings, type WarningComparison } from '../view-model/kitten-card';
import { resolveHeadVariant } from '../view-model/snapshot-layout';
import { PART_FILE_URLS } from './asset-urls';
import { decodePng, encodePng, fetchBytes, rgbaToObjectUrl } from './browser-codec';
import { activeFault } from './faults';
import {
  CompositingError,
  type Appearance,
  composeCardSnapshot,
  composeKitten,
  createKittenCompositor,
  encodeSlots,
  loadAssetPool,
  loadFaceOverlays,
  type AssetPoolTimings,
  type EncodedSlot,
  type FaceOverlays,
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

export const COMPOSE_LOG: ComposeLogEntry[] = [];
export let POOL_TIMINGS: AssetPoolTimings | null = null;

const now = (): number => performance.now();

let poolPromise: Promise<LoadedPool> | null = null;

function poolFiles(): Record<string, string> {
  const files: Record<string, string> = { ...PART_FILE_URLS };
  if (activeFault() === 'part-missing') {
    const victim = Object.keys(files).find((f) => f.startsWith('head__flat_face__fur_base'));
    if (victim) files[victim] = `${files[victim]}.__missing__.png`;
  }
  return files;
}

/** 取得（必要時建立）1024 資產池；失敗後清除記憶，下次呼叫會重試。 */
export function getPool(): Promise<LoadedPool> {
  if (poolPromise === null) {
    poolPromise = loadAssetPool({ files: poolFiles(), fetchBytes, decodePng }, now).then(
      (p) => {
        POOL_TIMINGS = p.timings;
        return p;
      },
      (e: unknown) => {
        poolPromise = null;
        throw e;
      },
    );
  }
  return poolPromise;
}

let overlayPromise: Promise<FaceOverlays> | null = null;

/** 取得（必要時載入）嘴／鬍鬚疊加線稿單例；失敗後清除記憶，下次呼叫會重試。 */
function getFaceOverlays(): Promise<FaceOverlays> {
  if (overlayPromise === null) {
    overlayPromise = loadFaceOverlays({ files: PART_FILE_URLS, fetchBytes, decodePng }).catch((e: unknown) => {
      overlayPromise = null;
      throw e;
    });
  }
  return overlayPromise;
}

async function composeFor(view: KittenView, purpose: 'card' | 'stage') {
  const { pool } = await getPool();
  if (activeFault() === 'compose') throw new CompositingError('compose', '合成失敗：診斷用故障注入（vsFault=compose）');
  const compositor = createKittenCompositor(pool);
  const composed = composeKitten(compositor, view.kitten.genetics.appearance, now, purpose === 'stage');
  const comparison = compareWarnings(composed.warnings, view.placeholderWarnings);
  return { composed, comparison, purpose };
}

const cardUrls = new Map<string, Promise<string>>();
const resolvedCardUrls = new Set<string>();

/** 一胎卡片靜態圖（Object URL）；同一隻小貓只合成一次。 */
export function getCardImageUrl(view: KittenView): Promise<string> {
  const id = view.kitten.kittenId;
  let p = cardUrls.get(id);
  if (!p) {
    p = (async () => {
      const { composed, comparison } = await composeFor(view, 'card');
      const s0 = now();
      const overlays = await getFaceOverlays();
      const snap = composeCardSnapshot(composed, CARD_SNAPSHOT_SIZE, resolveHeadVariant(view.kitten.genetics.appearance), overlays);
      const url = await rgbaToObjectUrl(snap);
      COMPOSE_LOG.push({ kittenId: id, purpose: 'card', composeMs: composed.composeMs, snapshotOrEncodeMs: now() - s0, runtimeWarnings: composed.warnings, comparison });
      resolvedCardUrls.add(url);
      return url;
    })();
    p.catch(() => cardUrls.delete(id));
    cardUrls.set(id, p);
  }
  return p;
}

const appearanceUrls = new Map<string, Promise<string>>();

/**
 * 以外觀（`PetAppearance`）為輸入之靜態圖（Object URL）：供 SCR-ADOPT-01 代表花色預覽與父母立繪使用
 * （topCoats[i].appearance、父母 displayAppearance）。相同外觀只合成一次；既有 `KittenView` 路徑不變。
 */
export function getAppearanceImageUrl(appearance: Appearance): Promise<string> {
  const key = JSON.stringify(appearance);
  let p = appearanceUrls.get(key);
  if (!p) {
    p = (async () => {
      const { pool } = await getPool();
      if (activeFault() === 'compose') throw new CompositingError('compose', '合成失敗：診斷用故障注入（vsFault=compose）');
      const compositor = createKittenCompositor(pool);
      const composed = composeKitten(compositor, appearance, now);
      const overlays = await getFaceOverlays();
      const snap = composeCardSnapshot(composed, CARD_SNAPSHOT_SIZE, resolveHeadVariant(appearance), overlays);
      const url = await rgbaToObjectUrl(snap);
      resolvedCardUrls.add(url);
      return url;
    })();
    p.catch(() => appearanceUrls.delete(key));
    appearanceUrls.set(key, p);
  }
  return p;
}

let stageCache: { kittenId: string; slots: Promise<EncodedSlot[]> } | null = null;

/** Rive 注入用 17 槽 PNG（1024）；只保留最近 1 隻。 */
export function getStageSlots(view: KittenView): Promise<EncodedSlot[]> {
  const id = view.kitten.kittenId;
  if (stageCache && stageCache.kittenId === id) return stageCache.slots;
  const slots = (async () => {
    const { composed, comparison } = await composeFor(view, 'stage');
    const e0 = now();
    const encoded = await encodeSlots(composed, encodePng);
    COMPOSE_LOG.push({ kittenId: id, purpose: 'stage', composeMs: composed.composeMs, snapshotOrEncodeMs: now() - e0, runtimeWarnings: composed.warnings, comparison });
    return encoded;
  })();
  stageCache = { kittenId: id, slots };
  slots.catch(() => {
    if (stageCache?.slots === slots) stageCache = null;
  });
  return slots;
}

/** 重置時釋放：撤銷卡片 Object URL、清空快取與紀錄（資產池保留）。 */
export function releaseComposeCaches(): void {
  for (const url of resolvedCardUrls) URL.revokeObjectURL(url);
  resolvedCardUrls.clear();
  cardUrls.clear();
  appearanceUrls.clear();
  stageCache = null;
  COMPOSE_LOG.length = 0;
}
