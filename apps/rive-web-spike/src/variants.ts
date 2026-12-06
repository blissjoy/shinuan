import { SPIKE_COMPOSITOR_RESOLUTION, SPIKE_VARIANTS, type SpikeVariantFixture } from '@shinuan/cat-compositor/fixtures';

export type VariantFixture = SpikeVariantFixture;

export const COMPOSITOR_RESOLUTION: 512 | 1024 = SPIKE_COMPOSITOR_RESOLUTION;
export const VARIANTS: readonly VariantFixture[] = SPIKE_VARIANTS;

export function getVariant(id: string): VariantFixture {
  const v = VARIANTS.find((x) => x.id === id);
  if (!v) throw new Error(`未知外觀 ${id}；可用：${VARIANTS.map((x) => x.id).join(', ')}`);
  return v;
}
