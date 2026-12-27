/**
 * 遺傳鼻色與肉球色（PRD §8.A.1；#391）：轉成合成器參數，並納入 App 端快取識別。手機與網頁共用。
 */

import type { PetAppearance, PigmentedFeatureColor } from '../../contracts/src/index';
import { faceLineHex, hasBrightHead, liftedNoseHex } from './display-colors';
import { maskEdgeTags } from './mask-edges';
import { resolveVisualOptions, type ExtendedVisualOptions } from './options';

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

function shownColorSuffix(appearance: PetAppearance, options: ExtendedVisualOptions): string {
  const { coatPattern, noseColor } = resolveVisualOptions(appearance, options);
  const shown = liftedNoseHex(coatPattern, appearance.colorParams, noseColor.hex);
  const mouth = faceLineHex('mouth', coatPattern, appearance.colorParams);
  const eyes = faceLineHex('eyes', coatPattern, appearance.colorParams);
  const lines = `${mouth ? `|mouth-line-${mouth}` : ''}${eyes ? `|eye-line-${eyes}` : ''}`;
  const edges = maskEdgeTags(coatPattern, appearance.head, true, false).map((tag) => `|edge-${tag}`).join('');
  const head = hasBrightHead(coatPattern, appearance.head, appearance.colorParams) ? '|head-bright' : '';
  const tail = appearance.tail === 'fluffy_plume' ? '|tail-plume-2' : '';
  return `${shown ? `|nose-shown-${shown}` : ''}${lines}${edges}${head}${tail}`;
}

/**
 * 快取識別：加上鼻色與肉球色；兩者都沒有資料時沿用原識別。
 * 深色貓的鼻頭有提亮時（含使用預設鼻色）再加上顯示色，提亮前的快取因此失效；
 * 臉部線條有換色、花色遮罩邊緣有修整、淺色頭部有提亮、蓬鬆長尾的貓同理。側面圖的修整標籤由 `sideCacheId` 加上。
 */
export function geneticCacheId(baseId: string, genetics: GeneticFeatureColors & { readonly appearance?: PetAppearance }): string {
  const options = geneticVisualOptions(genetics);
  const { noseColor, pawPadColor } = options;
  const suffix = genetics.appearance ? shownColorSuffix(genetics.appearance, options) : '';
  if (!noseColor && !pawPadColor) return `${baseId}${suffix}`;
  const part = (c: typeof noseColor): string => (c ? [c.hex, c.secondaryHex ?? ''].join('+').toUpperCase() : 'default');
  return `${baseId}|nose-${part(noseColor)}|paw-${part(pawPadColor)}${suffix}`;
}
