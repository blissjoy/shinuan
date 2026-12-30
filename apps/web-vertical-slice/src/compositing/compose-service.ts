/**
 * 瀏覽器內合成服務：資產池（1024）單例、一胎卡片靜態圖與 Rive 注入用 PNG（正面與姿勢 24、臉部線稿 9、側面 20）。
 *
 * - 合成輸入為 `kitten.genetics` 的 `appearance`、`noseColor`、`pawPadColor`（#391）；每次合成之執行期暫代警告與夾具 `placeholderWarnings` 比對結果記入 {@link COMPOSE_LOG}。
 * - 不快取 17 槽 RGBA（每隻約 68 MB）；卡片只保留靜態圖 Object URL，舞台只保留最近 1 隻之 PNG 位元組。
 * - 重置（{@link releaseComposeCaches}）時撤銷全部 Object URL 並清空快取；資產池保留重用。
 */
import type { KittenView } from '@shinuan/adoption-flow';
import {
  DEFAULT_SIDE_LOAD_OPTIONS,
  geneticCacheId,
  geneticVisualOptions,
  planSideLoad,
  resolveSideLoadOptions,
  resolveSideReady,
  resolveVisualOptions,
  sideCacheId,
  type CatAssetPool,
  type CatSideAssetPool,
  type CompositorWarning,
  type SideLoadOptions,
  type SideLoadPlan,
} from '@shinuan/cat-compositor';
import { compareWarnings, type WarningComparison } from '../view-model/kitten-card';
import { resolveHeadVariant } from '../view-model/snapshot-layout';
import { PART_FILE_URLS, SIDE_FILE_URLS } from './asset-urls';
import { decodePng, encodePng, fetchBytes, rgbaToObjectUrl } from './browser-codec';
import { activeFault } from './faults';
import {
  CompositingError,
  type Appearance,
  composeCardSnapshot,
  composeKitten,
  createKittenCompositor,
  encodeSideSlots,
  encodeSlots,
  loadAssetPool,
  loadFaceLineSlots,
  loadFaceOverlays,
  loadSidePool,
  recolorFaceLineSlots,
  type AssetPoolTimings,
  type EncodedFaceLineSlot,
  type EncodedSideSlot,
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

let faceLinePromise: Promise<readonly EncodedFaceLineSlot[]> | null = null;

/** 9 張臉部線稿原圖單例：每隻貓共用同一份位元組，換貓或重置都不重複下載；失敗後清除記憶，下次呼叫會重試。 */
function getFaceLineOriginals(): Promise<readonly EncodedFaceLineSlot[]> {
  if (faceLinePromise === null) {
    faceLinePromise = loadFaceLineSlots({ files: PART_FILE_URLS, fetchBytes }).catch((e: unknown) => {
      faceLinePromise = null;
      throw e;
    });
  }
  return faceLinePromise;
}

/**
 * 這隻貓要注入的 9 張臉部線稿：深色貓的嘴線與閉眼線換成提亮的主色（裁定 M-395-3、M-395-6），
 * 不換色的槽沿用原圖的同一份位元組。回傳值必須 9 張齊全，否則 Rive 拒絕載入。
 */
export async function faceLineSlotsFor(view: KittenView, checkCancelled: () => void = () => undefined): Promise<readonly EncodedFaceLineSlot[]> {
  const originals = await getFaceLineOriginals();
  const { appearance } = view.kitten.genetics;
  return recolorFaceLineSlots(originals, resolveVisualOptions(appearance).coatPattern, appearance.colorParams, { decodePng, encodePng }, checkCancelled);
}

/** 依共用規則載入這隻貓的側面圖；未啟用或素材全缺時回傳 `undefined`。 */
async function loadSideFor(
  appearance: Appearance,
  mainPool: CatAssetPool,
  options: SideLoadOptions,
  throwIfCancelled: () => void,
): Promise<CatSideAssetPool | undefined> {
  let plan: SideLoadPlan;
  try {
    const availableNames = Object.keys(SIDE_FILE_URLS).map((f) => f.replace(/\.png$/i, ''));
    plan = planSideLoad({ options, availableNames, appearance, mainLayerKeys: mainPool.layers });
  } catch (e) {
    throw new CompositingError('asset-fetch', e instanceof Error ? e.message : String(e), e);
  }
  if (plan.layers === null) return undefined;
  return loadSidePool({ files: SIDE_FILE_URLS, fetchBytes, decodePng }, plan.layers, plan.resolution, throwIfCancelled);
}

async function composeFor(
  view: KittenView,
  purpose: 'card' | 'stage',
  side: SideLoadOptions = DEFAULT_SIDE_LOAD_OPTIONS,
  throwIfCancelled: () => void = () => undefined,
) {
  const { pool } = await getPool();
  if (activeFault() === 'compose') throw new CompositingError('compose', '合成失敗：診斷用故障注入（vsFault=compose）');
  const { appearance } = view.kitten.genetics;
  const sidePool = await loadSideFor(appearance, pool, side, throwIfCancelled);
  const compositor = createKittenCompositor(pool, sidePool);
  const composed = composeKitten(compositor, appearance, now, purpose === 'stage', sidePool !== undefined, geneticVisualOptions(view.kitten.genetics));
  const comparison = compareWarnings(composed.warnings, view.placeholderWarnings);
  return { composed, comparison, purpose };
}

const cardUrls = new Map<string, Promise<string>>();
const resolvedCardUrls = new Set<string>();
/** 已合成完成的卡片圖，供舞台就緒前直接顯示。 */
const readyCardUrls = new Map<string, string>();

/** 這隻貓已經合成好的靜態圖；沒有時回 null，不啟動合成。 */
export function peekCardImageUrl(view: KittenView): string | null {
  return readyCardUrls.get(geneticCacheId(view.kitten.kittenId, view.kitten.genetics)) ?? null;
}

/** 一胎卡片靜態圖（Object URL）；同一隻小貓只合成一次。 */
export function getCardImageUrl(view: KittenView): Promise<string> {
  const { kittenId, genetics } = view.kitten;
  const id = geneticCacheId(kittenId, genetics);
  let p = cardUrls.get(id);
  if (!p) {
    p = (async () => {
      const { composed, comparison } = await composeFor(view, 'card');
      const s0 = now();
      const overlays = await getFaceOverlays();
      const snap = composeCardSnapshot(composed, CARD_SNAPSHOT_SIZE, resolveHeadVariant(view.kitten.genetics.appearance), overlays);
      const url = await rgbaToObjectUrl(snap);
      COMPOSE_LOG.push({ kittenId, purpose: 'card', composeMs: composed.composeMs, snapshotOrEncodeMs: now() - s0, runtimeWarnings: composed.warnings, comparison });
      resolvedCardUrls.add(url);
      readyCardUrls.set(id, url);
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

/** 舞台用圖：`slots` 為正面與姿勢槽；側面未啟用或素材全缺時 `sideSlots` 為空、`sideReady` 為 `false`。 */
export interface StageImages {
  readonly slots: EncodedSlot[];
  /** 9 張嘴線與閉眼線；永遠齊全，與側面是否備妥無關。 */
  readonly faceSlots: readonly EncodedFaceLineSlot[];
  readonly sideSlots: EncodedSideSlot[];
  /** 20 張側面槽是否都已備妥；注入 Rive 的結果由播放端另行確認。 */
  readonly sideReady: boolean;
}

let stageCache: { cacheId: string; images: Promise<StageImages> } | null = null;
/** 每次開始新的舞台載入或重置時加一；較早的啟用側面呼叫據此停止。 */
let stageGeneration = 0;

async function prepareStage(view: KittenView, side: SideLoadOptions, generation: number): Promise<StageImages> {
  const throwIfCancelled = (): void => {
    if (generation !== stageGeneration) throw new CompositingError('cancelled', `已換貓或重置，停止準備舞台圖：${view.kitten.kittenId}`);
  };
  // 只開正面時不中止舊呼叫，行為與側面功能加入前相同。
  const checkCancelled = side.enabled ? throwIfCancelled : (): void => undefined;
  const [{ composed, comparison }, faceSlots] = await Promise.all([composeFor(view, 'stage', side, throwIfCancelled), faceLineSlotsFor(view, checkCancelled)]);
  checkCancelled();
  const e0 = now();
  const encode: typeof encodePng = async (img) => {
    const bytes = await encodePng(img);
    checkCancelled();
    return bytes;
  };
  let slots: EncodedSlot[];
  let sideSlots: EncodedSideSlot[];
  const sideReady = resolveSideReady(Object.keys(composed.slots));
  try {
    slots = await encodeSlots(composed, encode);
    checkCancelled();
    sideSlots = sideReady ? await encodeSideSlots(composed, encode) : [];
  } catch (e) {
    // 逐張檢查丟出的錯誤會被包成 `encode` 階段，這裡還原為 `cancelled`。
    checkCancelled();
    throw e;
  }
  checkCancelled();
  COMPOSE_LOG.push({ kittenId: view.kitten.kittenId, purpose: 'stage', composeMs: composed.composeMs, snapshotOrEncodeMs: now() - e0, runtimeWarnings: composed.warnings, comparison });
  return { slots, faceSlots, sideSlots, sideReady };
}

/**
 * 舞台用圖；只保留最近 1 隻。側面預設關閉，關閉時不下載任何側面檔（#292）。
 * 啟用側面時，載入、合成或編碼途中若換貓、改設定或重置，舊的呼叫會以 `cancelled` 階段的 {@link CompositingError} 結束。
 */
export function getStageImages(view: KittenView, sideOptions?: Partial<SideLoadOptions>): Promise<StageImages> {
  const side = resolveSideLoadOptions(sideOptions);
  const cacheId = sideCacheId(geneticCacheId(view.kitten.kittenId, view.kitten.genetics), side);
  if (stageCache?.cacheId === cacheId) return stageCache.images;
  const images = prepareStage(view, side, ++stageGeneration);
  stageCache = { cacheId, images };
  images.catch(() => {
    if (stageCache?.images === images) stageCache = null;
  });
  return images;
}

/** Rive 注入用正面、姿勢槽與臉部線稿 PNG（1024，共 33 張），不含側面。 */
export async function getStageSlots(view: KittenView): Promise<(EncodedSlot | EncodedFaceLineSlot)[]> {
  const { slots, faceSlots } = await getStageImages(view);
  return [...slots, ...faceSlots];
}

/** 重置時釋放：撤銷卡片 Object URL、清空快取與紀錄（資產池保留）。 */
export function releaseComposeCaches(): void {
  for (const url of resolvedCardUrls) URL.revokeObjectURL(url);
  resolvedCardUrls.clear();
  cardUrls.clear();
  readyCardUrls.clear();
  appearanceUrls.clear();
  stageCache = null;
  stageGeneration += 1;
  COMPOSE_LOG.length = 0;
}
