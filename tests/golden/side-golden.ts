/**
 * #292 A-2 側面 20 槽黃金基準（契約 §3.1.2），由 gen-native-compositor-golden.ts 呼叫。
 * 輸出 `<根目錄>/side/<id>/stage__<槽位>.png` 與 `params.json`，另有 `side/cases.json`；PNG 不入庫。
 * 比對端為 SideGoldenPixelTest.kt，其案例 id 清單須與此處一致。
 */
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import {
  SIDE_SLOT_NAMES,
  createCatCompositor,
  type CatAssetPool,
  type CompositorResolution,
} from '../../packages/cat-compositor/src/index';
import { loadCatSideAssetPoolFromDirectory, writePngFile } from '../../packages/cat-compositor/src/node';
import type { PetAppearance } from '../../packages/contracts/src/index';

interface SideGoldenCase {
  readonly id: string;
  readonly appearance: PetAppearance;
  readonly coatLength: 'long' | 'short';
  readonly sideResolution: CompositorResolution;
}

type Shape = Pick<PetAppearance, 'head' | 'ears' | 'eyes' | 'body' | 'tail'>;

function side(
  id: string,
  [head, ears, eyes, body, tail]: readonly [Shape['head'], Shape['ears'], Shape['eyes'], Shape['body'], Shape['tail']],
  [coatPattern, primaryHex, secondaryHex, pupilColor]: readonly [PetAppearance['coatPattern'], string, string | null, PetAppearance['pupilColor']],
  coatLength: 'long' | 'short' = 'short',
  sideResolution: CompositorResolution = 512,
): SideGoldenCase {
  return {
    id,
    appearance: {
      head, ears, eyes, body, tail, coatPattern, pupilColor,
      colorParams: { primaryHex, secondaryHex, lightnessDelta: 0, saturationDelta: 0 },
    },
    coatLength,
    sideResolution,
  };
}

/** 七花色、異色瞳（含遠側眼）、長毛、短腿，並涵蓋全部頭、耳、眼、體型、尾；每例都含朝左與朝右槽。 */
export const SIDE_GOLDEN_CASES: readonly SideGoldenCase[] = [
  side('side_solid_short_legs', ['standard_round', 'pointed_medium', 'almond', 'short_legs', 'long_straight'], ['solid', '#F7E2BC', null, 'amber']),
  side('side_colorpoint', ['square_muzzle', 'tufted_large', 'droopy_cute', 'normal', 'fluffy_plume'], ['colorpoint', '#F2E6D8', '#5C3D2E', 'sapphire']),
  side('side_tabby_chubby', ['chubby_round', 'small_round', 'big_round', 'chubby', 'short_bobtail'], ['tabby_mackerel', '#E89246', '#A8572A', 'emerald']),
  side('side_tuxedo_long', ['standard_round', 'tufted_large', 'big_round', 'giant_fluffy', 'fluffy_plume'], ['bicolor_tuxedo', '#2E2E2E', null, 'emerald'], 'long'),
  side('side_calico', ['flat_face', 'folded_tip', 'big_round', 'normal', 'kinked_kirin'], ['calico', '#E89246', '#2E2E2E', 'copper']),
  side('side_calico_long_hetero', ['standard_round', 'pointed_medium', 'droopy_cute', 'large_fluffy', 'fluffy_plume'], ['calico', '#E89246', '#2E2E2E', 'heterochromia_blue_gold'], 'long'),
  side('side_tortoiseshell', ['square_muzzle', 'pointed_medium', 'almond', 'normal', 'long_straight'], ['tortoiseshell', '#D9822B', '#3B2A20', 'copper']),
  side('side_tortoiseshell_short_legs', ['chubby_round', 'folded_tip', 'almond', 'short_legs', 'kinked_kirin'], ['tortoiseshell', '#D9822B', '#3B2A20', 'amber']),
  side('side_starry_hetero', ['standard_round', 'small_round', 'big_round', 'normal', 'short_bobtail'], ['starry_rare', '#9EABB8', null, 'heterochromia_blue_gold']),
  // 短腿蓬鬆長尾：尾圖上移（#395）
  side('side_short_legs_plume', ['standard_round', 'pointed_medium', 'almond', 'short_legs', 'fluffy_plume'], ['calico', '#E89246', '#2E2E2E', 'copper'], 'long'),
  // 1024：不縮圖的輸出路徑
  side('side_calico_hetero_1024', ['standard_round', 'tufted_large', 'almond', 'chubby', 'long_straight'], ['calico', '#E89246', '#2E2E2E', 'heterochromia_blue_gold'], 'long', 1024),
];

/** 合成並寫出全部側面案例。`mainPool` 只用來決定變體與上色計畫，不影響側面像素尺寸。 */
export function writeSideGolden(outRoot: string, mainPool: CatAssetPool): void {
  const root = join(outRoot, 'side');
  const manifest: unknown[] = [];
  for (const c of SIDE_GOLDEN_CASES) {
    const compositor = createCatCompositor(mainPool, {
      cacheCapacity: 0,
      onWarning: () => undefined,
      sidePool: loadCatSideAssetPoolFromDirectory(resolve('assets/cats/side_rig'), { resolution: c.sideResolution }),
    });
    const p = c.appearance;
    const { slots, warnings } = compositor.composeCatParts(p, { coatLength: c.coatLength, includeSideSlots: true });
    // pattern_mask_missing 只表示正面零件缺花色遮罩，不影響側面；其餘警告代表造型或花色被回退。
    const fallback = warnings.filter((w) => w.code !== 'pattern_mask_missing');
    if (fallback.length > 0) throw new Error(`${c.id}：造型被回退，無法作為基準：${JSON.stringify(fallback)}`);
    const dir = join(root, c.id);
    mkdirSync(dir, { recursive: true });
    const sha256: Record<string, string> = {};
    for (const slot of SIDE_SLOT_NAMES) {
      const image = slots[slot];
      if (!image) throw new Error(`${c.id}：沒有輸出 ${slot}`);
      writePngFile(join(dir, `stage__${slot}.png`), image);
      sha256[slot] = createHash('sha256').update(image.data).digest('hex');
    }
    const params = {
      id: c.id,
      head: p.head,
      ears: p.ears,
      eyes: p.eyes,
      body: p.body,
      tail: p.tail,
      coatPattern: p.coatPattern,
      pupilColor: p.pupilColor,
      primaryHex: p.colorParams.primaryHex,
      secondaryHex: p.colorParams.secondaryHex,
      lightnessDelta: p.colorParams.lightnessDelta,
      saturationDelta: p.colorParams.saturationDelta,
      coatLength: c.coatLength,
      sideResolution: c.sideResolution,
      warnings: warnings.length,
      // 各槽非預乘 RGBA 位元組之 SHA-256
      sha256,
    };
    writeFileSync(join(dir, 'params.json'), JSON.stringify(params, null, 2), 'utf8');
    manifest.push(params);
    console.log(`golden side/${c.id}: ok`);
  }
  writeFileSync(join(root, 'cases.json'), JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`輸出 ${SIDE_GOLDEN_CASES.length} 組側面基準至 ${root}`);
}
