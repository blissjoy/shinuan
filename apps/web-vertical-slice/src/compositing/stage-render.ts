/**
 * 舞台用圖的純函式版本：只下載並解碼這隻貓用得到的圖層，合成後編碼成 PNG。
 *
 * 輸出須與「載入全部母片再合成」逐位元組相同（`test/stage-render.test.ts`）。
 * 不碰 DOM，下載、解碼、編碼與時間都由呼叫端注入，可在 Worker 或 Node 執行。
 */
import {
  BASELINE_VARIANTS,
  FIXED_VARIANTS,
  MASTER_RESOLUTION,
  PATTERN_APPLICABLE_PARTS,
  PATTERN_MASK_LAYERS,
  POSE_SLOT_NAMES,
  POSE_SLOT_VARIANTS,
  assertRgbaImage,
  createTransparentPixel,
  geneticVisualOptions,
  layerKey,
  planSideLoad,
  resolveCompositorVariants,
  resolveSideReady,
  resolveVisualOptions,
  type CatAssetPool,
  type CompositorWarning,
  type ExtendedVisualOptions,
  type RgbaImage,
  type SideLoadOptions,
  type SideLoadPlan,
} from '@shinuan/cat-compositor';
import {
  CompositingError,
  INJECT_RESOLUTION,
  composeKitten,
  compositorLayerFiles,
  createKittenCompositor,
  encodeSideSlots,
  encodeSlots,
  loadFaceLineSlots,
  loadSidePool,
  recolorFaceLineSlots,
  type Appearance,
  type BodyLevel,
  type ComposedKitten,
  type EncodedFaceLineSlot,
  type EncodedSideSlot,
  type EncodedSlot,
} from './kitten-compositor';

export interface StageRenderInput {
  readonly genetics: Parameters<typeof geneticVisualOptions>[0] & { readonly appearance: Appearance };
  readonly side: SideLoadOptions;
  /** 體型等級；省略為 0。 */
  readonly bodyLevel?: BodyLevel | undefined;
  /** 正面、姿勢、遮罩與臉部線稿：檔名（含 `.png`）→ URL。 */
  readonly partFiles: Readonly<Record<string, string>>;
  /** 側面圖：檔名（含 `.png`）→ URL。 */
  readonly sideFiles: Readonly<Record<string, string>>;
}

export interface StageRenderIo {
  readonly fetchBytes: (url: string) => Promise<Uint8Array>;
  readonly decodePng: (bytes: Uint8Array) => Promise<RgbaImage>;
  readonly encodePng: (img: RgbaImage) => Promise<Uint8Array>;
  readonly now: () => number;
  /** 已取消時拋出 `cancelled` 階段的 {@link CompositingError}；省略代表不中止。 */
  readonly throwIfCancelled?: () => void;
}

export interface StageRenderResult {
  readonly slots: EncodedSlot[];
  readonly faceSlots: EncodedFaceLineSlot[];
  readonly sideSlots: EncodedSideSlot[];
  readonly sideReady: boolean;
  readonly warnings: readonly CompositorWarning[];
  readonly composeMs: number;
  readonly encodeMs: number;
}

export interface StageLayerPlan {
  /** 要下載的圖層（不含副檔名），已排序且不重複。 */
  readonly load: readonly string[];
  /** 合成器建立時一定會讀、但這隻貓用不到的基準圖層，以透明圖代替。 */
  readonly placeholders: readonly string[];
}

const FUR_LAYERS = ['fur_base', 'linework'] as const;
const EARS = ['ear_L', 'ear_R'] as const;
const LIMBS = ['arm_L', 'arm_R', 'leg_L', 'leg_R'] as const;
const SOCKETS = ['eye_socket_L', 'eye_socket_R'] as const;

/** 列出這隻貓的正面與姿勢槽需要的圖層。`available` 為全部可用圖層，變體回退依它判斷。 */
export function listStageLayers(
  appearance: Appearance,
  options: ExtendedVisualOptions,
  available: { has(key: string): boolean },
): StageLayerPlan {
  const resolved = resolveVisualOptions(appearance, { ...options, includePoseSlots: true });
  const { variants, limbVariant } = resolveCompositorVariants(appearance, resolved, (part, variant, layer) => available.has(layerKey(part, variant, layer)));
  const pattern = resolved.coatPattern;
  const patternParts: readonly string[] = PATTERN_APPLICABLE_PARTS[pattern];
  const load = new Set<string>();
  /** 沒有圖的選用圖層略過，由合成器照原規則處理並警告。 */
  const addOptional = (part: string, variant: string, layer: string): void => {
    const key = layerKey(part, variant, layer);
    if (available.has(key)) load.add(key);
  };
  const addFur = (part: string, variant: string): void => {
    for (const layer of FUR_LAYERS) load.add(layerKey(part, variant, layer));
    if (patternParts.includes(part)) for (const mask of PATTERN_MASK_LAYERS[pattern]) addOptional(part, variant, mask);
  };

  addFur('head', variants.head);
  for (const part of EARS) addFur(part, variants.ears);
  addFur('body_torso', variants.body);
  for (const part of LIMBS) addFur(part, limbVariant);
  addFur('tail', variants.tail);
  for (const slot of POSE_SLOT_NAMES) {
    addFur('body_torso', POSE_SLOT_VARIANTS[slot]);
    // 重點色的姿勢圖借用白襪遮罩畫腳掌。
    if (pattern === 'colorpoint') addOptional('body_torso', POSE_SLOT_VARIANTS[slot], 'mask_bicolor_tuxedo');
  }
  for (const part of SOCKETS) load.add(layerKey(part, variants.eyes, 'linework'));
  load.add(layerKey('eye_iris', FIXED_VARIANTS.iris, 'base'));
  load.add(layerKey('eye_iris', FIXED_VARIANTS.iris, 'pupil_highlight'));
  load.add(layerKey('nose', FIXED_VARIANTS.nose, 'base'));
  load.add(layerKey('nose', FIXED_VARIANTS.nose, 'linework'));
  load.add(layerKey('paw_pad', FIXED_VARIANTS.pawPad, 'base'));
  addOptional('paw_pad', FIXED_VARIANTS.pawPad, 'mottle_mask');

  const baseline: string[] = [];
  const addBaseline = (part: string, variant: string): void => {
    for (const layer of FUR_LAYERS) baseline.push(layerKey(part, variant, layer));
  };
  addBaseline('head', BASELINE_VARIANTS.head);
  for (const part of EARS) addBaseline(part, BASELINE_VARIANTS.ears);
  addBaseline('body_torso', BASELINE_VARIANTS.body);
  for (const part of LIMBS) addBaseline(part, FIXED_VARIANTS.limb);
  addBaseline('tail', BASELINE_VARIANTS.tail);
  for (const part of SOCKETS) baseline.push(layerKey(part, BASELINE_VARIANTS.eyes, 'linework'));

  const ruff = FUR_LAYERS.map((layer) => layerKey('chest_ruff', FIXED_VARIANTS.chestRuff, layer));
  if (ruff.every((key) => available.has(key))) {
    if (resolved.coatLength === 'long') for (const key of ruff) load.add(key);
    else baseline.push(...ruff);
  }
  return { load: [...load].sort(), placeholders: baseline.filter((key) => !load.has(key)) };
}

/** `has` 回答素材是否存在（變體回退與警告依此判斷），`get` 只有已載入的圖。 */
class StageLayerMap extends Map<string, RgbaImage> {
  readonly #available: ReadonlySet<string>;
  constructor(available: ReadonlySet<string>) {
    super();
    this.#available = available;
  }
  override has(key: string): boolean {
    return this.#available.has(key);
  }
}

function msg(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

async function loadStagePool(
  plan: StageLayerPlan,
  urls: ReadonlyMap<string, string>,
  io: StageRenderIo,
  throwIfCancelled: () => void,
): Promise<CatAssetPool> {
  const layers = new StageLayerMap(new Set(urls.keys()));
  for (const name of plan.load) {
    const file = `${name}.png`;
    const url = urls.get(name);
    if (url === undefined) throw new CompositingError('asset-fetch', `找不到母片：${file}`);
    throwIfCancelled();
    let bytes: Uint8Array;
    try {
      bytes = await io.fetchBytes(url);
    } catch (e) {
      throw new CompositingError('asset-fetch', `母片讀取失敗：${file}（${msg(e)}）`, e);
    }
    throwIfCancelled();
    let image: RgbaImage;
    try {
      image = await io.decodePng(bytes);
    } catch (e) {
      throw new CompositingError('asset-decode', `母片解碼失敗：${file}（${msg(e)}）`, e);
    }
    try {
      assertRgbaImage(image, name);
      if (image.width !== MASTER_RESOLUTION || image.height !== MASTER_RESOLUTION) {
        throw new RangeError(`${name} 必須為 ${MASTER_RESOLUTION}×${MASTER_RESOLUTION} 母片，收到 ${image.width}×${image.height}`);
      }
    } catch (e) {
      throw new CompositingError('asset-pool', `建立資產池失敗：${msg(e)}`, e);
    }
    layers.set(name, image);
  }
  throwIfCancelled();
  for (const name of plan.placeholders) if (urls.has(name)) layers.set(name, createTransparentPixel());
  return { resolution: INJECT_RESOLUTION, layers };
}

/** 載入圖層並合成；資產池只存在於這個函式內，合成後即可回收。 */
async function composeStage(input: StageRenderInput, io: StageRenderIo, throwIfCancelled: () => void): Promise<ComposedKitten> {
  const { appearance } = input.genetics;
  const options = geneticVisualOptions(input.genetics);
  const urls = new Map(compositorLayerFiles(input.partFiles).map(([file, url]) => [file.replace(/\.png$/i, ''), url] as const));
  if (urls.size === 0) throw new CompositingError('asset-fetch', '找不到任何合成用母片');
  const pool = await loadStagePool(listStageLayers(appearance, options, urls), urls, io, throwIfCancelled);
  let side: SideLoadPlan;
  try {
    const availableNames = Object.keys(input.sideFiles).map((f) => f.replace(/\.png$/i, ''));
    side = planSideLoad({ options: input.side, availableNames, appearance, mainLayerKeys: urls });
  } catch (e) {
    throw new CompositingError('asset-fetch', msg(e), e);
  }
  const sidePool =
    side.layers === null
      ? undefined
      : await loadSidePool({ files: input.sideFiles, fetchBytes: io.fetchBytes, decodePng: io.decodePng }, side.layers, side.resolution, throwIfCancelled);
  return composeKitten(createKittenCompositor(pool, sidePool), appearance, io.now, true, sidePool !== undefined, { ...options, bodyLevel: input.bodyLevel });
}

/** 產生一隻貓的全部舞台用圖：正面與姿勢槽、9 張臉部線稿，以及啟用時的 20 張側面槽。 */
export async function renderStageImages(input: StageRenderInput, io: StageRenderIo): Promise<StageRenderResult> {
  const throwIfCancelled = io.throwIfCancelled ?? ((): void => undefined);
  const { appearance } = input.genetics;
  const composed = await composeStage(input, io, throwIfCancelled);
  throwIfCancelled();
  const encodePng = async (img: RgbaImage): Promise<Uint8Array> => {
    const bytes = await io.encodePng(img);
    throwIfCancelled();
    return bytes;
  };
  try {
    const faceSlots = await recolorFaceLineSlots(
      await loadFaceLineSlots({ files: input.partFiles, fetchBytes: io.fetchBytes }),
      resolveVisualOptions(appearance).coatPattern,
      appearance.colorParams,
      { decodePng: io.decodePng, encodePng },
      throwIfCancelled,
    );
    throwIfCancelled();
    const sideReady = resolveSideReady(Object.keys(composed.slots));
    const e0 = io.now();
    const slots = await encodeSlots(composed, encodePng);
    const sideSlots = sideReady ? await encodeSideSlots(composed, encodePng) : [];
    return { slots, faceSlots, sideSlots, sideReady, warnings: composed.warnings, composeMs: composed.composeMs, encodeMs: io.now() - e0 };
  } catch (e) {
    // 編碼途中的取消會被包成 `encode` 階段，這裡還原為 `cancelled`。
    throwIfCancelled();
    throw e;
  }
}
