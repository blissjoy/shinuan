/**
 * TC-02：特殊骨架雙親與跨品種統計分布（Master PRD v2.1.29 §8.E.2 第 2 點；S1-03 設計 §4.5）。
 *
 * 統一使用獨立固定種子序列 seed_0001 ~ seed_1000（每筆以 FNV-1a + mulberry32-v1 獨立初始化 PRNG）。
 * 理論閉式值見 S1-03 設計 §4.5 TC-02 表。
 */
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  APPEARANCE_LAYER_NAMES,
  APPEARANCE_LAYER_TRAITS,
  COLOR_PARAMS_DELTA_RANGE,
  MVP_QUIRK_IDS,
  type AppearanceLayerName,
  type BreedId,
  type ValidatedGameConfig,
} from '../../packages/contracts/src/index';
import { loadGameConfig } from '../../packages/config-loader/src/index';
import { generateCatGenetics, type GeneticsGenerationResult } from '../../packages/game-core/src/index';

const CONTENT_DIR = fileURLToPath(new URL('../../content', import.meta.url));
const N = 1000;
const SEEDS = Array.from({ length: N }, (_, i) => `seed_${String(i + 1).padStart(4, '0')}`);

let config: ValidatedGameConfig;
const cache = new Map<string, readonly GeneticsGenerationResult[]>();

beforeAll(async () => {
  const loaded = await loadGameConfig({ contentDir: CONTENT_DIR });
  if (!loaded.ok) throw new Error(`content config failed validation: ${JSON.stringify(loaded.errors)}`);
  config = loaded.config;
});

function run(fatherBreed: BreedId, motherBreed: BreedId): readonly GeneticsGenerationResult[] {
  const key = `${fatherBreed}+${motherBreed}`;
  let results = cache.get(key);
  if (results === undefined) {
    results = SEEDS.map((seed) => generateCatGenetics(config, { fatherBreed, motherBreed, seed }));
    cache.set(key, results);
  }
  return results;
}

function ratio(results: readonly GeneticsGenerationResult[], pred: (r: GeneticsGenerationResult) => boolean): number {
  return results.filter(pred).length / results.length;
}

function expectWithin(actual: number, expected: number, tolerance: number, label: string): void {
  expect(
    Math.abs(actual - expected) <= tolerance + 1e-12,
    `${label}: actual ${(actual * 100).toFixed(2)}% vs expected ${(expected * 100).toFixed(2)}% ± ${(tolerance * 100).toFixed(2)}%`,
  ).toBe(true);
}

const isMutation = (source: string) => source === 'mutation_common' || source === 'mutation_rare';
const hasRare = (r: GeneticsGenerationResult) => Object.values(r.trace.layerSources).includes('mutation_rare');
const TOL = 0.05;

describe('TC-02 組 1：munchkin + maine_coon（單親曼赤肯 body 50 / 25 / 25）', () => {
  it('raw step-1 body distribution', () => {
    const results = run('munchkin', 'maine_coon');
    const short = ratio(results, (r) => r.trace.rawLayers.body === 'short_legs');
    const giant = ratio(results, (r) => r.trace.rawLayers.body === 'giant_fluffy');
    const normal = ratio(results, (r) => r.trace.rawLayers.body === 'normal');
    expect(short + giant + normal).toBeCloseTo(1, 12);
    expectWithin(short, 0.5, TOL, 'raw short_legs');
    expectWithin(giant, 0.25, TOL, 'raw giant_fluffy');
    expectWithin(normal, 0.25, TOL, 'raw normal');
    expect(results.every((r) => r.trace.layerSources.body === 'special_rule')).toBe(true);
  });

  it('final appearance body distribution (giant_fluffy ≈ 23.75% after rule 1)', () => {
    const results = run('munchkin', 'maine_coon');
    expectWithin(ratio(results, (r) => r.genetics.appearance.body === 'short_legs'), 0.5, TOL, 'final short_legs');
    expectWithin(ratio(results, (r) => r.genetics.appearance.body === 'giant_fluffy'), 0.25, TOL, 'final giant_fluffy');
    expectWithin(ratio(results, (r) => r.genetics.appearance.body === 'normal'), 0.25, TOL, 'final normal');
    // 規則 1 只會把 giant_fluffy 轉為 chubby：最終 chubby 筆數等於規則 1 觸發筆數
    const chubby = results.filter((r) => r.genetics.appearance.body === 'chubby').length;
    const rule1 = results.filter((r) => r.trace.appliedCompatibilityRuleIds.includes('flat_face_giant_body')).length;
    expect(chubby).toBe(rule1);
  });
});

describe('TC-02 組 2：munchkin + munchkin（body 90 / 10）', () => {
  it('body distribution', () => {
    const results = run('munchkin', 'munchkin');
    const short = ratio(results, (r) => r.genetics.appearance.body === 'short_legs');
    const normal = ratio(results, (r) => r.genetics.appearance.body === 'normal');
    expect(short + normal).toBeCloseTo(1, 12);
    expectWithin(short, 0.9, TOL, 'short_legs');
    expectWithin(normal, 0.1, TOL, 'normal');
  });
});

describe('TC-02 組 3：exotic + domestic（head 60 / 40）', () => {
  it('head distribution', () => {
    const results = run('exotic', 'domestic');
    const flat = ratio(results, (r) => r.genetics.appearance.head === 'flat_face');
    const round = ratio(results, (r) => r.genetics.appearance.head === 'standard_round');
    expect(flat + round).toBeCloseTo(1, 12);
    expectWithin(flat, 0.6, TOL, 'flat_face');
    expectWithin(round, 0.4, TOL, 'standard_round');
  });
});

describe('TC-02 組 4：exotic + exotic（head 90 / 10）', () => {
  it('head distribution', () => {
    const results = run('exotic', 'exotic');
    const flat = ratio(results, (r) => r.genetics.appearance.head === 'flat_face');
    const round = ratio(results, (r) => r.genetics.appearance.head === 'standard_round');
    expect(flat + round).toBeCloseTo(1, 12);
    expectWithin(flat, 0.9, TOL, 'flat_face');
    expectWithin(round, 0.1, TOL, 'standard_round');
  });
});

describe.each([
  ['domestic', 'ragdoll'],
  ['ragdoll', 'domestic'],
] as const)('TC-02 組 5：%s + %s（米克斯＋純種 30 / 50 / 20）', (father, mother) => {
  it('(a) first-stage source weights per unlocked layer', () => {
    const results = run(father, mother);
    for (const layer of APPEARANCE_LAYER_NAMES) {
      expectWithin(ratio(results, (r) => r.trace.layerSources[layer] === 'domestic'), 0.3, TOL, `${layer} domestic`);
      expectWithin(ratio(results, (r) => r.trace.layerSources[layer] === 'purebred'), 0.5, TOL, `${layer} purebred`);
      expectWithin(ratio(results, (r) => isMutation(r.trace.layerSources[layer])), 0.2, TOL, `${layer} mutation`);
    }
  });

  it('(b) final eyes / body distributions match closed-form values', () => {
    const results = run(father, mother);
    expectWithin(ratio(results, (r) => r.genetics.appearance.eyes === 'almond'), 0.3 + 0.2 / 3, TOL, 'eyes almond');
    expectWithin(ratio(results, (r) => r.genetics.appearance.eyes === 'big_round'), 0.5 + 0.2 / 3, TOL, 'eyes big_round');
    expectWithin(ratio(results, (r) => r.genetics.appearance.eyes === 'droopy_cute'), 0.2 / 3, TOL, 'eyes droopy_cute');
    expectWithin(ratio(results, (r) => r.genetics.appearance.body === 'normal'), 0.34, TOL, 'body normal');
    expectWithin(ratio(results, (r) => r.genetics.appearance.body === 'large_fluffy'), 0.54, TOL, 'body large_fluffy');
  });

  it('(c) palette source 30 / 70', () => {
    const results = run(father, mother);
    expectWithin(ratio(results, (r) => r.trace.colorPaletteBreed === 'domestic'), 0.3, TOL, 'palette domestic');
    expectWithin(ratio(results, (r) => r.trace.colorPaletteBreed === 'ragdoll'), 0.7, TOL, 'palette ragdoll');
  });

  it('(d) breedBase equals round(domestic * 0.3 + ragdoll * 0.7) for every cat', () => {
    for (const r of run(father, mother)) {
      expect(r.basePersonality).toEqual({ affection: 81, laziness: 68, tsundere: 29, curiosity: 59 });
    }
  });
});

describe('TC-02 組 6：ragdoll + ragdoll（同種純種 90 / 10）', () => {
  it('(a) first-stage source weights per layer', () => {
    const results = run('ragdoll', 'ragdoll');
    for (const layer of APPEARANCE_LAYER_NAMES) {
      expectWithin(ratio(results, (r) => r.trace.layerSources[layer] === 'same_breed'), 0.9, TOL, `${layer} same_breed`);
      expectWithin(ratio(results, (r) => isMutation(r.trace.layerSources[layer])), 0.1, TOL, `${layer} mutation`);
    }
  });

  it('(b) body large_fluffy ≈ 92%', () => {
    expectWithin(ratio(run('ragdoll', 'ragdoll'), (r) => r.genetics.appearance.body === 'large_fluffy'), 0.92, TOL, 'large_fluffy');
  });

  it('(c) at least one rare mutation ≈ 9.63% ± 3%', () => {
    expectWithin(ratio(run('ragdoll', 'ragdoll'), hasRare), 1 - (1 - 0.025) ** 4, 0.03, 'rare ≥ 1');
  });
});

describe('TC-02 組 7：ragdoll + british_shorthair（跨純種 40 / 40 / 20）與全組不變量', () => {
  it('(a) first-stage source weights per layer', () => {
    const results = run('ragdoll', 'british_shorthair');
    for (const layer of APPEARANCE_LAYER_NAMES) {
      expectWithin(ratio(results, (r) => r.trace.layerSources[layer] === 'father'), 0.4, TOL, `${layer} father`);
      expectWithin(ratio(results, (r) => r.trace.layerSources[layer] === 'mother'), 0.4, TOL, `${layer} mother`);
      expectWithin(ratio(results, (r) => isMutation(r.trace.layerSources[layer])), 0.2, TOL, `${layer} mutation`);
    }
  });

  it('(b) at least one rare mutation ≈ 18.55%', () => {
    expectWithin(ratio(run('ragdoll', 'british_shorthair'), hasRare), 1 - (1 - 0.05) ** 4, TOL, 'rare ≥ 1');
  });

  it('(c) palette 50 / 50', () => {
    const results = run('ragdoll', 'british_shorthair');
    expectWithin(ratio(results, (r) => r.trace.colorPaletteBreed === 'ragdoll'), 0.5, TOL, 'palette father');
    expectWithin(ratio(results, (r) => r.trace.colorPaletteBreed === 'british_shorthair'), 0.5, TOL, 'palette mother');
  });

  it('(d) quirk count 50 / 35 / 15 with no duplicates', () => {
    const results = run('ragdoll', 'british_shorthair');
    expectWithin(ratio(results, (r) => r.quirks.length === 0), 0.5, TOL, 'quirks 0');
    expectWithin(ratio(results, (r) => r.quirks.length === 1), 0.35, TOL, 'quirks 1');
    expectWithin(ratio(results, (r) => r.quirks.length === 2), 0.15, TOL, 'quirks 2');
  });

  it('(e) every result of every tested pairing satisfies compatibility, quirk and colorParams invariants', () => {
    const pairs: readonly (readonly [BreedId, BreedId])[] = [
      ['munchkin', 'maine_coon'],
      ['munchkin', 'munchkin'],
      ['exotic', 'domestic'],
      ['exotic', 'exotic'],
      ['domestic', 'ragdoll'],
      ['ragdoll', 'domestic'],
      ['ragdoll', 'ragdoll'],
      ['ragdoll', 'british_shorthair'],
      ['maine_coon', 'exotic'],
      ['domestic', 'domestic'],
    ];
    const hex = /^#[0-9A-F]{6}$/;
    for (const [father, mother] of pairs) {
      for (const r of run(father, mother)) {
        const a = r.genetics.appearance;
        for (const layer of APPEARANCE_LAYER_NAMES as readonly AppearanceLayerName[]) {
          expect((APPEARANCE_LAYER_TRAITS[layer] as readonly string[]).includes(a[layer])).toBe(true);
        }
        expect(a.head === 'flat_face' && a.body === 'giant_fluffy').toBe(false);
        expect(a.coatPattern === 'colorpoint' && a.pupilColor === 'amber').toBe(false);
        expect(a.ears === 'folded_tip' && a.body === 'giant_fluffy').toBe(false);
        expect(r.trace.fallbackTriggered).toBe(false);

        expect(a.colorParams.primaryHex).toMatch(hex);
        if (a.colorParams.secondaryHex !== null) expect(a.colorParams.secondaryHex).toMatch(hex);
        for (const delta of [a.colorParams.lightnessDelta, a.colorParams.saturationDelta]) {
          expect(delta).toBeGreaterThanOrEqual(COLOR_PARAMS_DELTA_RANGE.min);
          expect(delta).toBeLessThanOrEqual(COLOR_PARAMS_DELTA_RANGE.max);
          expect(Math.round(delta * 10000) / 10000).toBe(delta);
        }

        expect(r.quirks.length).toBeLessThanOrEqual(2);
        expect(new Set(r.quirks).size).toBe(r.quirks.length);
        for (const q of r.quirks) expect((MVP_QUIRK_IDS as readonly string[]).includes(q)).toBe(true);

        for (const value of Object.values(r.basePersonality)) {
          expect(Number.isInteger(value) && value >= 0 && value <= 100).toBe(true);
        }
      }
    }
  });
});
