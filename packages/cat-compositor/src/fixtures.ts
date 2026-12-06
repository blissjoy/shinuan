/**
 * @shinuan/cat-compositor/fixtures — Web／Android 共用的 4 組固定外觀測試資料（SHINUAN-FIXTURE-VARIANTS-01，Issue #134）。
 *
 * 來源：自 rive-web-spike 原 `fixtures` 資料檔原值搬移（該檔已刪除）（零數值變更；PO 決策 D1 選項 (a)）。
 * 純資料模組：不含任何 Node `fs`／平台 I/O，瀏覽器（Vite）、Node／tsx 與 React Native 皆可直接 import。
 * 非正式遊戲資料（不屬 `content/`），僅供 Spike／測試重現用。
 */

import type { PetAppearance } from '../../contracts/src/index';
import type { ExtendedVisualOptions } from './options';

export interface SpikeVariantFixture {
  readonly id: string;
  readonly label: string;
  readonly appearance: PetAppearance;
  readonly options: ExtendedVisualOptions;
}

/** 規格解析度（`slots/<variant>/`）。 */
export const SPIKE_COMPOSITOR_RESOLUTION = 512 as const;

export const SPIKE_VARIANTS: readonly SpikeVariantFixture[] = [
  {
    id: 'cream_tabby',
    label: '奶油虎斑',
    appearance: {
      head: 'flat_face',
      ears: 'small_round',
      eyes: 'big_round',
      pupilColor: 'amber',
      coatPattern: 'tabby_mackerel',
      tail: 'short_bobtail',
      body: 'chubby',
      colorParams: { primaryHex: '#F7E2BC', secondaryHex: '#C8965A', lightnessDelta: 0, saturationDelta: 0 },
    },
    options: {},
  },
  {
    id: 'tortoiseshell',
    label: '玳瑁',
    appearance: {
      head: 'flat_face',
      ears: 'small_round',
      eyes: 'big_round',
      pupilColor: 'copper',
      coatPattern: 'tortoiseshell',
      tail: 'short_bobtail',
      body: 'chubby',
      colorParams: { primaryHex: '#D9822B', secondaryHex: '#3B2A20', lightnessDelta: 0, saturationDelta: 0 },
    },
    options: {},
  },
  {
    id: 'pure_white',
    label: '純白 #FAF6F0',
    appearance: {
      head: 'flat_face',
      ears: 'small_round',
      eyes: 'big_round',
      pupilColor: 'sapphire',
      coatPattern: 'solid',
      tail: 'short_bobtail',
      body: 'chubby',
      colorParams: { primaryHex: '#FAF6F0', secondaryHex: null, lightnessDelta: 0, saturationDelta: 0 },
    },
    options: {},
  },
  {
    id: 'hetero_blue_gold',
    label: '藍金異色瞳（左藍右金）',
    appearance: {
      head: 'flat_face',
      ears: 'small_round',
      eyes: 'big_round',
      pupilColor: 'heterochromia_blue_gold',
      coatPattern: 'solid',
      tail: 'short_bobtail',
      body: 'chubby',
      colorParams: { primaryHex: '#9EABB8', secondaryHex: null, lightnessDelta: 0, saturationDelta: 0 },
    },
    options: {},
  },
];

/** 4 組外觀 id（順序即白名單順序）。 */
export const SPIKE_VARIANT_IDS: readonly string[] = SPIKE_VARIANTS.map((v) => v.id);
