/**
 * 側面槽預載清單（#292 A-2；契約 §3.1.2）。
 *
 * 側面資產池是同步取圖，而網頁與手機的解碼是非同步：先依本清單解碼，再合成。
 * 變體回退、身體／四肢變體與花色遮罩的選擇和合成器共用同一實作。純函式，零平台 I/O。
 */

import type { PetAppearance } from '../../contracts/src/index';
import { layerKey } from './asset-pool';
import { resolveCompositorVariants } from './compositor';
import { resolveVisualOptions, type ExtendedVisualOptions } from './options';
import { SIDE_POSE_VARIANTS, resolveSideLayerName, sideBodyVariants, sidePatternMasks } from './side-assets';
import type { AvailableLayerKeys } from './warning-predictor';

/**
 * 列出這隻貓合成 20 張側面槽會讀取的檔案（不含副檔名；已解析別名、排除空遮罩、不重複，依名稱排序）。
 *
 * @param mainLayerKeys 正面資產池的圖層 key（可直接傳 `CatAssetPool.layers`）；正面缺變體時側面會跟著回退。
 * @param options 與合成時相同的選項；只有 `coatLength` 影響結果，不看 `includeSideSlots`。
 */
export function listSideLayersToPreload(
  appearance: PetAppearance,
  mainLayerKeys: AvailableLayerKeys,
  options?: ExtendedVisualOptions,
): readonly string[] {
  const resolved = resolveVisualOptions(appearance, options);
  const { variants } = resolveCompositorVariants(appearance, resolved, (part, variant, layer) =>
    mainLayerKeys.has(layerKey(part, variant, layer)),
  );
  const { torso, limb } = sideBodyVariants(variants.body);
  const names = new Set<string>();

  const required = (name: string): void => {
    const actual = resolveSideLayerName(name);
    if (actual === null) throw new Error(`cat-compositor：側面零件清單沒有 ${name}`);
    names.add(actual);
  };
  const optional = (name: string): void => {
    const actual = resolveSideLayerName(name);
    if (actual !== null) names.add(actual);
  };
  const fur = (part: string, variant: string, facings: readonly boolean[] = [false]): void => {
    required(`${part}__${variant}__fur_base`);
    required(`${part}__${variant}__linework`);
    for (const facingLeft of facings) {
      for (const mask of sidePatternMasks(part, resolved.coatPattern, facingLeft)) optional(`${part}__${variant}__${mask}`);
    }
  };

  const bothFacings = [false, true];
  fur('side_head', variants.head, bothFacings);
  optional(`side_head__${variants.head}__mask_nose`);
  fur('side_ear_near', variants.ears, bothFacings);
  fur('side_ear_far', variants.ears, bothFacings);
  const eyes = `side_eye_open__${variants.head}_${variants.eyes}`;
  required(`${eyes}__base`);
  required(`${eyes}__linework`);
  optional(`${eyes}__mask_iris_far`);
  required(`side_eye_closed__${variants.head}__linework`);
  for (const variant of [torso, ...SIDE_POSE_VARIANTS]) fur('side_torso', variant);
  for (const part of ['side_arm_near', 'side_arm_far', 'side_leg_near', 'side_leg_far']) fur(part, limb);
  fur('side_tail', variants.tail);
  if (resolved.coatLength === 'long') {
    for (const variant of ['side', ...SIDE_POSE_VARIANTS]) fur('side_chest_ruff', variant);
  }
  return Object.freeze([...names].sort());
}
