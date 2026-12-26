/**
 * 遺傳鼻色與肉球色（PRD §8.A.1；#391）：轉成合成器參數，並納入 App 端快取識別。手機與網頁共用。
 */

import type { PigmentedFeatureColor } from '../../contracts/src/index';
import type { ExtendedVisualOptions } from './options';

/** `PetGenetics` 中與鼻頭、肉球有關的選填欄位；舊存檔沒有這些欄位。 */
export interface GeneticFeatureColors {
  readonly noseColor?: PigmentedFeatureColor | null | undefined;
  readonly pawPadColor?: PigmentedFeatureColor | null | undefined;
}

const HEX = /^#[0-9a-f]{6}$/i;
const isHex = (value: unknown): value is string => typeof value === 'string' && HEX.test(value);

/** 合成器遇到格式不符的色碼會拋錯；存檔只保證是文字，因此不能用的顏色視同沒有資料。 */
function usable(color: PigmentedFeatureColor | null | undefined): PigmentedFeatureColor | undefined {
  if (!color || !isHex(color.hex)) return undefined;
  return { id: color.id, hex: color.hex, secondaryHex: isHex(color.secondaryHex) ? color.secondaryHex : null };
}

/** 傳給合成器的鼻色與肉球色；沒有資料的欄位省略，由合成器使用預設色。 */
export function geneticVisualOptions(genetics: GeneticFeatureColors): Pick<ExtendedVisualOptions, 'noseColor' | 'pawPadColor'> {
  const noseColor = usable(genetics.noseColor);
  const pawPadColor = usable(genetics.pawPadColor);
  return { ...(noseColor ? { noseColor } : {}), ...(pawPadColor ? { pawPadColor } : {}) };
}

/** 快取識別：加上鼻色與肉球色；兩者都沒有資料時沿用原識別。 */
export function geneticCacheId(baseId: string, genetics: GeneticFeatureColors): string {
  const { noseColor, pawPadColor } = geneticVisualOptions(genetics);
  if (!noseColor && !pawPadColor) return baseId;
  const part = (c: typeof noseColor): string => (c ? [c.hex, c.secondaryHex ?? ''].join('+').toUpperCase() : 'default');
  return `${baseId}|nose-${part(noseColor)}|paw-${part(pawPadColor)}`;
}
