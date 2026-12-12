/**
 * 預設父母顯示外觀（SHINUAN-ADOPT-LIVE-01／#212，設計草案 §4；PO 裁定 D1-Q1）。
 *
 * 主／副色＝該父母 `coatGenotype` 經 game-core `resolveCoatPhenotype` 得出的標準基準色，
 * 不套用 ±8% 微調（`lightnessDelta`、`saturationDelta` 皆 0），同一隻父母每次相同。
 * 七層外觀（含花紋）沿用設定檔的 `appearanceLayers`；不新增色碼表、不加父母資料欄位。
 * 純函式，零平台 I/O。
 */
import type { PetAppearance, PresetParentCat } from '../../contracts/src/index';
import { resolveCoatPhenotype } from '../../game-core/src/index';

/** 由預設父母資料組出可渲染外觀（D1-Q1）。基因型不合法時由 game-core 拋出 `GeneticsError`。 */
export function buildParentDisplayAppearance(parent: PresetParentCat): PetAppearance {
  const phenotype = resolveCoatPhenotype(parent.coatGenotype);
  const layers = parent.appearanceLayers;
  return {
    head: layers.head,
    ears: layers.ears,
    eyes: layers.eyes,
    pupilColor: layers.pupilColor,
    coatPattern: layers.coatPattern,
    tail: layers.tail,
    body: layers.body,
    colorParams: {
      primaryHex: phenotype.primaryHex,
      secondaryHex: phenotype.secondaryHex,
      lightnessDelta: 0,
      saturationDelta: 0,
    },
  };
}
