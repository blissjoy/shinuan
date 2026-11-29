/**
 * 1,000 隻批次生成之計數彙整（S1-03 設計 §4.6 `POST /api/genetics/simulate`）。
 *
 * 本檔只對 `@shinuan/game-core` 已產出之結果做次數與百分比統計，不含任何遺傳規則計算。
 */
import {
  APPEARANCE_LAYER_NAMES,
  APPEARANCE_LAYER_TRAITS,
  BREED_IDS,
  MVP_QUIRK_IDS,
  RARE_MUTATION_TRAITS,
  type AppearanceCompatibilityConfig,
  type AppearanceLayerName,
  type BasePersonality,
  type BreedId,
} from '@shinuan/contracts';
import type { GeneticsGenerationResult, LayerDrawSource } from '@shinuan/game-core';

export const LAYER_DRAW_SOURCES: readonly LayerDrawSource[] = Object.freeze([
  'special_rule',
  'same_breed',
  'domestic',
  'purebred',
  'father',
  'mother',
  'mutation_common',
  'mutation_rare',
]);

export interface CountEntry {
  readonly count: number;
  readonly percent: number;
}

export interface TraitCountEntry extends CountEntry {
  readonly trait: string;
  readonly isRare: boolean;
}

export interface SimulationSummary {
  readonly count: number;
  readonly fatherBreed: BreedId;
  readonly motherBreed: BreedId;
  readonly seedPrefix: string;
  readonly firstSeed: string;
  readonly lastSeed: string;
  readonly basePersonality: BasePersonality | null;
  readonly layers: Readonly<Record<AppearanceLayerName, readonly TraitCountEntry[]>>;
  readonly layerSources: Readonly<Record<AppearanceLayerName, Readonly<Record<LayerDrawSource, CountEntry>>>>;
  readonly rareSummary: CountEntry;
  readonly compatibilitySummary: {
    readonly rules: readonly { readonly id: string; readonly order: number; readonly count: number; readonly percent: number }[];
    readonly fallbackCount: number;
    readonly fallbackPercent: number;
  };
  readonly paletteBreedCounts: readonly ({ readonly breed: BreedId } & CountEntry)[];
  readonly quirkCountDistribution: Readonly<Record<'0' | '1' | '2', CountEntry>>;
  readonly quirkIdCounts: readonly ({ readonly quirkId: string } & CountEntry)[];
}

/** 百分比（保留 2 位小數）。 */
export function percentOf(count: number, total: number): number {
  return total === 0 ? 0 : Math.round((count / total) * 10000) / 100;
}

function entry(count: number, total: number): CountEntry {
  return { count, percent: percentOf(count, total) };
}

function rareTraitOf(layer: AppearanceLayerName): string | null {
  return (RARE_MUTATION_TRAITS as Readonly<Partial<Record<AppearanceLayerName, string>>>)[layer] ?? null;
}

export function summarizeSimulation(
  results: readonly GeneticsGenerationResult[],
  meta: {
    readonly fatherBreed: BreedId;
    readonly motherBreed: BreedId;
    readonly seedPrefix: string;
    readonly seeds: readonly string[];
    readonly compatibility: AppearanceCompatibilityConfig;
  },
): SimulationSummary {
  const total = results.length;

  const layers = {} as Record<AppearanceLayerName, TraitCountEntry[]>;
  const layerSources = {} as Record<AppearanceLayerName, Record<LayerDrawSource, CountEntry>>;
  for (const layer of APPEARANCE_LAYER_NAMES) {
    const rare = rareTraitOf(layer);
    layers[layer] = (APPEARANCE_LAYER_TRAITS[layer] as readonly string[]).map((trait) => {
      const count = results.filter((r) => r.genetics.appearance[layer] === trait).length;
      return { trait, isRare: trait === rare, ...entry(count, total) };
    });
    const sources = {} as Record<LayerDrawSource, CountEntry>;
    for (const source of LAYER_DRAW_SOURCES) {
      sources[source] = entry(results.filter((r) => r.trace.layerSources[layer] === source).length, total);
    }
    layerSources[layer] = sources;
  }

  const rareCount = results.filter((r) =>
    APPEARANCE_LAYER_NAMES.some((layer) => {
      const rare = rareTraitOf(layer);
      return rare !== null && r.genetics.appearance[layer] === rare;
    }),
  ).length;

  const rules = [...meta.compatibility.rules]
    .sort((a, b) => a.order - b.order)
    .map((rule) => {
      const count = results.filter((r) => r.trace.appliedCompatibilityRuleIds.includes(rule.id)).length;
      return { id: rule.id, order: rule.order, count, percent: percentOf(count, total) };
    });
  const fallbackCount = results.filter((r) => r.trace.fallbackTriggered).length;

  const paletteBreedCounts = BREED_IDS.map((breed) => ({
    breed,
    ...entry(results.filter((r) => r.trace.colorPaletteBreed === breed).length, total),
  })).filter((e) => e.count > 0);

  const quirkCountDistribution = {
    '0': entry(results.filter((r) => r.quirks.length === 0).length, total),
    '1': entry(results.filter((r) => r.quirks.length === 1).length, total),
    '2': entry(results.filter((r) => r.quirks.length === 2).length, total),
  };
  const quirkIdCounts = MVP_QUIRK_IDS.map((quirkId) => ({
    quirkId,
    ...entry(results.filter((r) => r.quirks.includes(quirkId)).length, total),
  }));

  return {
    count: total,
    fatherBreed: meta.fatherBreed,
    motherBreed: meta.motherBreed,
    seedPrefix: meta.seedPrefix,
    firstSeed: meta.seeds[0] ?? '',
    lastSeed: meta.seeds[meta.seeds.length - 1] ?? '',
    basePersonality: results[0]?.basePersonality ?? null,
    layers,
    layerSources,
    rareSummary: entry(rareCount, total),
    compatibilitySummary: { rules, fallbackCount, fallbackPercent: percentOf(fallbackCount, total) },
    paletteBreedCounts,
    quirkCountDistribution,
    quirkIdCounts,
  };
}
