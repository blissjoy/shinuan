import type { ExtendedVisualOptions } from '@shinuan/cat-compositor';
import raw from '../fixtures/variants.json';

type Appearance = Parameters<ReturnType<typeof import('@shinuan/cat-compositor').createCatCompositor>['composeCatParts']>[0];

export interface VariantFixture {
  readonly id: string;
  readonly label: string;
  readonly appearance: Appearance;
  readonly options: ExtendedVisualOptions;
}

export const COMPOSITOR_RESOLUTION = raw.compositorResolution as 512 | 1024;
export const VARIANTS: readonly VariantFixture[] = raw.variants as unknown as readonly VariantFixture[];

export function getVariant(id: string): VariantFixture {
  const v = VARIANTS.find((x) => x.id === id);
  if (!v) throw new Error(`未知外觀 ${id}；可用：${VARIANTS.map((x) => x.id).join(', ')}`);
  return v;
}
