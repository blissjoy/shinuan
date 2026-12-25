/**
 * 側面零件清單與資產池（#292 A-2；素材 `assets/cats/side_rig/`，契約 §3.1.2）。
 *
 * 與 `COMPOSITOR_PART_IDS` 分開，既有載入流程不會讀到這批圖。
 * 清單、別名與空遮罩須與 `side_rig/manifest.json` 一致，由單元測試鎖定。
 */

import type { CoatPatternTrait } from '../../contracts/src/index';
import {
  DEFAULT_RUNTIME_RESOLUTION,
  MASTER_RESOLUTION,
  SUPPORTED_RESOLUTIONS,
  type CompositorResolution,
} from './asset-pool';
import { PATTERN_MASK_LAYERS, SHORT_LEGS_BODY } from './constants';
import { assertRgbaImage, resampleToResolution, type RgbaImage } from './raster';

const HEADS = ['chubby_round', 'flat_face', 'square_muzzle', 'standard_round'];
const EARS = ['folded_tip', 'pointed_medium', 'small_round', 'tufted_large'];
const EYES = ['almond', 'big_round', 'droopy_cute'];
const TORSOS = ['chubby', 'giant_fluffy', 'large_fluffy', 'normal'];
const TAILS = ['fluffy_plume', 'kinked_kirin', 'long_straight', 'short_bobtail'];
const LIMBS = ['chubby', 'normal', 'short_legs'];
/** 轉身與蹲伏變體。 */
export const SIDE_POSE_VARIANTS = Object.freeze([
  'pose_turn_15',
  'pose_turn_34',
  'pose_turn_profile',
  'pose_side_crouch',
] as const);

const FUR = ['fur_base', 'linework'];
const CALICO = ['mask_calico_patch_a', 'mask_calico_patch_b'];
const CALICO_LEFT = ['mask_calico_patch_a_left', 'mask_calico_patch_b_left'];
const COLORPOINT = 'mask_colorpoint';
const TABBY = 'mask_tabby_mackerel';
const TUXEDO = 'mask_bicolor_tuxedo';
const STARRY = 'mask_starry_rare';
const TORTIE = 'mask_tortoiseshell';

/** 共用其他檔案的圖層：別名 → 實際圖層（`manifest.aliases`）。 */
export const SIDE_LAYER_ALIASES: Readonly<Record<string, string>> = Object.freeze({
  side_head__chubby_round__mask_calico_patch_b_left: 'side_head__chubby_round__mask_calico_patch_a',
  side_head__flat_face__mask_calico_patch_b_left: 'side_head__flat_face__mask_calico_patch_a',
});

/** 刻意留空、沒有檔案的遮罩（`manifest.emptyMasks`）；視為全零遮罩，不是缺檔。 */
export const SIDE_EMPTY_MASKS: readonly string[] = Object.freeze(LIMBS.map((v) => `side_arm_near__${v}__${TORTIE}`));

/** 每個零件、變體應有的圖層（含別名與空遮罩）。 */
const SIDE_LOGICAL_LAYERS: ReadonlySet<string> = (() => {
  const names = new Set<string>();
  const add = (part: string, variants: readonly string[], layers: readonly string[]): void => {
    for (const v of variants) for (const l of layers) names.add(`${part}__${v}__${l}`);
  };
  add('side_head', HEADS, [...FUR, 'mask_nose', ...CALICO, ...CALICO_LEFT, COLORPOINT, TABBY, TUXEDO, STARRY]);
  add('side_ear_near', EARS, [...FUR, ...CALICO, ...CALICO_LEFT, COLORPOINT]);
  add('side_ear_far', EARS, [...FUR, ...CALICO, ...CALICO_LEFT, COLORPOINT]);
  for (const head of HEADS) add('side_eye_open', EYES.map((eye) => `${head}_${eye}`), ['base', 'linework']);
  add('side_eye_open', EYES.map((eye) => `standard_round_${eye}`), ['mask_iris_far']);
  add('side_eye_closed', HEADS, ['linework']);
  add('side_torso', TORSOS, [...FUR, ...CALICO, TABBY, TUXEDO, STARRY]);
  add('side_torso', SIDE_POSE_VARIANTS, [...FUR, ...CALICO, COLORPOINT, TABBY, TUXEDO, STARRY]);
  add('side_chest_ruff', ['side', ...SIDE_POSE_VARIANTS], [...FUR, TUXEDO]);
  add('side_tail', TAILS, [...FUR, ...CALICO, COLORPOINT, TABBY, STARRY]);
  for (const part of ['side_arm_near', 'side_leg_near', 'side_arm_far', 'side_leg_far']) {
    add(part, LIMBS, [...FUR, ...CALICO, COLORPOINT, TABBY, TUXEDO]);
    if (part.endsWith('_near')) add(part, LIMBS, [STARRY, TORTIE]);
  }
  return names;
})();

/** 整組必備檔案（不含副檔名，已排除別名與空遮罩；共 325 張），依名稱排序。 */
export const SIDE_LAYER_NAMES: readonly string[] = Object.freeze(
  [...SIDE_LOGICAL_LAYERS].filter((n) => !(n in SIDE_LAYER_ALIASES) && !SIDE_EMPTY_MASKS.includes(n)).sort(),
);
const SIDE_LAYER_NAME_SET: ReadonlySet<string> = new Set(SIDE_LAYER_NAMES);

/** 解析別名後的實際檔名；空遮罩與不存在的圖層回傳 `null`。 */
export function resolveSideLayerName(name: string): string | null {
  const actual = SIDE_LAYER_ALIASES[name] ?? name;
  return SIDE_LAYER_NAME_SET.has(actual) ? actual : null;
}

/** 身體與四肢使用的側面變體：短腿用標準身體，胖身有專用四肢，其餘用標準四肢。 */
export function sideBodyVariants(body: string): { readonly torso: string; readonly limb: string } {
  const shortLegs = body === SHORT_LEGS_BODY;
  return { torso: shortLegs ? 'normal' : body, limb: shortLegs || body === 'chubby' ? body : 'normal' };
}

/** 帶毛零件要套的花色遮罩（邏輯名稱，零件可能沒有該遮罩）；合成與預載清單共用。 */
export function sidePatternMasks(part: string, pattern: CoatPatternTrait, facingLeft: boolean): readonly string[] {
  // 只有頭與耳有朝左專用的三花／玳瑁遮罩（D-SW03-21）。
  const suffix = facingLeft ? '_left' : '';
  // 玳瑁（M-292-22）：前腳比照正面維持純色（近側為空遮罩、遠側無此遮罩）；近側後腳有專用遮罩，遠側後腳與身體同用 patch_b。
  if (pattern === 'tortoiseshell' && (part.startsWith('side_arm') || part === 'side_leg_near')) return [TORTIE];
  if (pattern === 'calico' || pattern === 'tortoiseshell') return PATTERN_MASK_LAYERS[pattern].map((m) => `${m}${suffix}`);
  return PATTERN_MASK_LAYERS[pattern];
}

/** 側面資產池。整組 325 張解碼約 1.3 GB，故只在用到時載入，不常駐。 */
export interface CatSideAssetPool {
  /** 側面槽輸出解析度，可與主資產池不同。 */
  readonly resolution: CompositorResolution;
  /** 缺少的必備圖層；非空時要求側面槽會失敗。 */
  readonly missing: readonly string[];
  /** 載入圖層並縮至 `resolution`。 */
  loadLayer(name: string): RgbaImage;
}

export interface CreateCatSideAssetPoolOptions {
  /** 可用圖層名稱（不含副檔名）；清單外的名稱會被忽略。 */
  readonly names: Iterable<string>;
  /** 同步取得已解碼的 `1024×1024` 母片。 */
  readonly load: (name: string) => RgbaImage;
  readonly resolution?: CompositorResolution;
}

export function createCatSideAssetPool(options: CreateCatSideAssetPoolOptions): CatSideAssetPool {
  const resolution = options.resolution ?? DEFAULT_RUNTIME_RESOLUTION;
  if (!(SUPPORTED_RESOLUTIONS as readonly number[]).includes(resolution)) {
    throw new RangeError(`cat-compositor：不支援之側面槽解析度 ${String(resolution)}（僅 512／1024）`);
  }
  const available = new Set(options.names);
  return {
    resolution,
    missing: Object.freeze(SIDE_LAYER_NAMES.filter((n) => !available.has(n))),
    loadLayer(name) {
      const image = options.load(name);
      assertRgbaImage(image, name);
      if (image.width !== MASTER_RESOLUTION || image.height !== MASTER_RESOLUTION) {
        throw new RangeError(`cat-compositor：${name} 必須為 1024×1024 母片，收到 ${image.width}×${image.height}`);
      }
      return resampleToResolution(image, resolution);
    },
  };
}

/** 要求側面槽前的整組檢查：全缺或缺一張都拋錯並列出缺檔。 */
export function assertSideAssetsComplete(pool: CatSideAssetPool | undefined): asserts pool is CatSideAssetPool {
  const missing = pool ? pool.missing : SIDE_LAYER_NAMES;
  if (missing.length > 0) {
    throw new Error(
      `cat-compositor：includeSideSlots 需要整組側面素材，缺 ${missing.length}／${SIDE_LAYER_NAMES.length} 張：${missing
        .map((n) => `${n}.png`)
        .join('、')}`,
    );
  }
}
