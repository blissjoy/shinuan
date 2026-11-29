import { describe, expect, it } from 'vitest';
import type { BreedId, RandomGenerator } from '@shinuan/contracts';
import {
  COMMON_TRAIT_WHITELISTS,
  GENETICS_VERSION,
  GeneticsEngine,
  GeneticsError,
  PRNG_ALGORITHM_VERSION,
  adjustHexHsl,
  calculateInitialBasePersonality,
  classifyBreedPairing,
  createSeededRandom,
  drawQuirks,
  fnv1a32,
  generateCatGenetics,
  interpolateHexRgb,
  pickUniform,
  pickWeightedTrait,
  type GeneticsConfig,
  type GeneticsGenerateInput,
} from '../src/index';
import { V1_CONFIG, sequenceRng } from './helpers';

function gen(fatherBreed: BreedId, motherBreed: BreedId, rng: RandomGenerator, extra: Partial<GeneticsGenerateInput> = {}) {
  return generateCatGenetics(V1_CONFIG, { fatherBreed, motherBreed, seed: 'unit-seed', rng, ...extra });
}

function expectCode(fn: () => unknown, code: string): void {
  try {
    fn();
    expect.unreachable();
  } catch (error) {
    expect(error).toBeInstanceOf(GeneticsError);
    expect((error as GeneticsError).code).toBe(code);
  }
}

describe('常數與輔助函式', () => {
  it('exposes version constants', () => {
    expect(PRNG_ALGORITHM_VERSION).toBe('mulberry32-v1');
    expect(GENETICS_VERSION).toBe('1.0.0');
  });

  it('COMMON_TRAIT_WHITELISTS matches design §4.3 literally', () => {
    expect(COMMON_TRAIT_WHITELISTS).toEqual({
      head: ['standard_round', 'chubby_round', 'flat_face', 'square_muzzle'],
      ears: ['pointed_medium', 'small_round', 'tufted_large'],
      eyes: ['almond', 'big_round', 'droopy_cute'],
      pupilColor: ['amber', 'emerald', 'sapphire', 'copper'],
      coatPattern: ['solid', 'tabby_mackerel', 'bicolor_tuxedo', 'colorpoint', 'calico', 'tortoiseshell'],
      tail: ['long_straight', 'fluffy_plume', 'short_bobtail'],
      body: ['normal', 'chubby', 'short_legs', 'large_fluffy', 'giant_fluffy'],
    });
  });

  it('classifies breed pairings', () => {
    expect(classifyBreedPairing('ragdoll', 'ragdoll')).toBe('same_purebred');
    expect(classifyBreedPairing('domestic', 'ragdoll')).toBe('domestic_purebred');
    expect(classifyBreedPairing('ragdoll', 'domestic')).toBe('domestic_purebred');
    expect(classifyBreedPairing('domestic', 'domestic')).toBe('other');
    expect(classifyBreedPairing('ragdoll', 'maine_coon')).toBe('other');
  });

  it('pickUniform does not consume randomness for a single item', () => {
    const rng = sequenceRng([]);
    expect(pickUniform(['only'], rng)).toBe('only');
    expect(rng.consumed).toBe(0);
    const rng2 = sequenceRng([0.99]);
    expect(pickUniform(['a', 'b', 'c'], rng2)).toBe('c');
    expect(rng2.consumed).toBe(1);
  });

  it('pickWeightedTrait follows cumulative weights and protects the float tail', () => {
    const pool = [
      { trait: 'x', weight: 0.7 },
      { trait: 'y', weight: 0.3 },
    ] as const;
    expect(pickWeightedTrait(pool, sequenceRng([0.6999]))).toBe('x');
    expect(pickWeightedTrait(pool, sequenceRng([0.7]))).toBe('y');
    const short = [
      { trait: 'x', weight: 0.5 },
      { trait: 'y', weight: 0.49 },
    ] as const;
    expect(pickWeightedTrait(short, sequenceRng([0.995]))).toBe('y');
    const single = sequenceRng([]);
    expect(pickWeightedTrait([{ trait: 'z', weight: 1 }], single)).toBe('z');
    expect(single.consumed).toBe(0);
  });
});

describe('步驟 1：特殊顯性骨架規則邊界', () => {
  it.each([
    [0.8999, 'short_legs'],
    [0.9, 'normal'],
  ])('munchkin + munchkin r=%s -> %s', (r, body) => {
    const result = gen('munchkin', 'munchkin', sequenceRng([r], 0));
    expect(result.trace.rawLayers.body).toBe(body);
    expect(result.trace.layerSources.body).toBe('special_rule');
  });

  it.each([
    [0.4999, 'short_legs'],
    [0.5, 'giant_fluffy'],
    [0.7499, 'giant_fluffy'],
    [0.75, 'normal'],
  ])('munchkin + maine_coon r=%s -> %s', (r, body) => {
    expect(gen('munchkin', 'maine_coon', sequenceRng([r], 0)).trace.rawLayers.body).toBe(body);
    expect(gen('maine_coon', 'munchkin', sequenceRng([r], 0)).trace.rawLayers.body).toBe(body);
  });

  it('munchkin + domestic: other-breed branch yields domestic body (normal)', () => {
    expect(gen('munchkin', 'domestic', sequenceRng([0.6], 0)).trace.rawLayers.body).toBe('normal');
  });

  it.each([
    [0.8999, 'flat_face'],
    [0.9, 'standard_round'],
  ])('exotic + exotic r=%s -> %s', (r, head) => {
    const result = gen('exotic', 'exotic', sequenceRng([r], 0));
    expect(result.trace.rawLayers.head).toBe(head);
    expect(result.trace.layerSources.head).toBe('special_rule');
  });

  it.each([
    ['domestic', 0.5999, 'flat_face'],
    ['domestic', 0.6, 'standard_round'],
    ['maine_coon', 0.6, 'square_muzzle'],
    ['british_shorthair', 0.99, 'chubby_round'],
  ] as const)('exotic + %s r=%s -> %s', (other, r, head) => {
    expect(gen('exotic', other, sequenceRng([r], 0)).trace.rawLayers.head).toBe(head);
    expect(gen(other, 'exotic', sequenceRng([r], 0)).trace.rawLayers.head).toBe(head);
  });

  it('exotic (father) + munchkin (mother): both rules fire, body first then head; exact consumption', () => {
    const rng = sequenceRng([0.6, 0.7, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.5, 0.4, 0.5, 0.5, 0.6, 0.3]);
    const result = gen('exotic', 'munchkin', rng);
    expect(rng.consumed).toBe(14);
    expect(result.trace.rawLayers).toEqual({
      head: 'standard_round',
      ears: 'small_round',
      eyes: 'big_round',
      pupilColor: 'copper',
      coatPattern: 'tabby_mackerel',
      tail: 'short_bobtail',
      body: 'chubby',
    });
    expect(result.trace.layerSources).toEqual({
      head: 'special_rule',
      ears: 'father',
      eyes: 'father',
      pupilColor: 'father',
      coatPattern: 'father',
      tail: 'father',
      body: 'special_rule',
    });
    expect(result.trace.colorPaletteBreed).toBe('munchkin');
    expect(result.trace.colorSwatchIndex).toBe(1);
    expect(result.genetics.appearance.colorParams).toEqual({
      primaryHex: '#D98245',
      secondaryHex: '#333333',
      lightnessDelta: 0,
      saturationDelta: 0,
    });
    expect(result.quirks).toEqual(['sun_bather']);
    expect(result.basePersonality).toEqual({ affection: 73, laziness: 63, tsundere: 48, curiosity: 65 });
  });
});

describe('步驟 2：第一階段來源門檻', () => {
  it.each([
    ['domestic', 'ragdoll', 0.2999, 'domestic', 'standard_round'],
    ['domestic', 'ragdoll', 0.3, 'purebred', 'standard_round'],
    ['ragdoll', 'domestic', 0.7999, 'purebred', 'standard_round'],
    ['ragdoll', 'domestic', 0.8, 'mutation_common', 'standard_round'],
    ['ragdoll', 'ragdoll', 0.8999, 'same_breed', 'standard_round'],
    ['ragdoll', 'ragdoll', 0.9, 'mutation_common', 'standard_round'],
    ['maine_coon', 'british_shorthair', 0.3999, 'father', 'square_muzzle'],
    ['maine_coon', 'british_shorthair', 0.4, 'mother', 'chubby_round'],
    ['maine_coon', 'british_shorthair', 0.7999, 'mother', 'chubby_round'],
    ['maine_coon', 'british_shorthair', 0.8, 'mutation_common', 'standard_round'],
    ['domestic', 'domestic', 0.4, 'mother', 'standard_round'],
  ] as const)('%s + %s head rSource=%s -> %s', (f, m, r, source, head) => {
    const result = gen(f, m, sequenceRng([r], 0));
    expect(result.trace.layerSources.head).toBe(source);
    expect(result.trace.rawLayers.head).toBe(head);
  });

  it('domestic + ragdoll uses the purebred pool regardless of parent order', () => {
    expect(gen('domestic', 'ragdoll', sequenceRng([0, 0, 0.5], 0)).trace.rawLayers.eyes).toBe('big_round');
    expect(gen('ragdoll', 'domestic', sequenceRng([0, 0, 0.5], 0)).trace.rawLayers.eyes).toBe('big_round');
    expect(gen('ragdoll', 'domestic', sequenceRng([0, 0, 0.1], 0)).trace.rawLayers.eyes).toBe('almond');
  });

  it.each([
    [0.7499, 'mutation_common', 'pointed_medium'],
    [0.75, 'mutation_rare', 'folded_tip'],
  ] as const)('rare-capable layer (ears) rMut=%s -> %s', (rMut, source, ears) => {
    const result = gen('ragdoll', 'ragdoll', sequenceRng([0, 0.95, rMut], 0));
    expect(result.trace.layerSources.ears).toBe(source);
    expect(result.trace.rawLayers.ears).toBe(ears);
  });

  it('ragdoll + ragdoll full pipeline with rare mutations, rules 2 and 3, exact consumption', () => {
    const rng = sequenceRng([
      0, // head: same_breed
      0.95, 0.75, // ears: mutation -> rare folded_tip
      0.95, 0.99, // eyes: mutation -> droopy_cute
      0.95, 0.5, 0.0, // pupilColor: mutation -> common -> amber
      0, 0, // coatPattern: same_breed -> colorpoint
      0.95, 0.99, // tail: mutation -> rare kinked_kirin
      0.95, 0.99, // body: mutation -> giant_fluffy
      0.6, // swatch index 1
      0.5, 0.5, // lightness, saturation
      0, // quirk count 0
    ]);
    const result = gen('ragdoll', 'ragdoll', rng);
    expect(rng.consumed).toBe(18);
    expect(result.trace.rawLayers).toEqual({
      head: 'standard_round',
      ears: 'folded_tip',
      eyes: 'droopy_cute',
      pupilColor: 'amber',
      coatPattern: 'colorpoint',
      tail: 'kinked_kirin',
      body: 'giant_fluffy',
    });
    expect(result.trace.layerSources).toEqual({
      head: 'same_breed',
      ears: 'mutation_rare',
      eyes: 'mutation_common',
      pupilColor: 'mutation_common',
      coatPattern: 'same_breed',
      tail: 'mutation_rare',
      body: 'mutation_common',
    });
    expect(result.trace.appliedCompatibilityRuleIds).toEqual(['colorpoint_amber_pupil', 'folded_ear_giant_body']);
    expect(result.trace.fallbackTriggered).toBe(false);
    const { colorParams, ...layers } = result.genetics.appearance;
    expect(layers).toEqual({
      head: 'standard_round',
      ears: 'tufted_large',
      eyes: 'droopy_cute',
      pupilColor: 'sapphire',
      coatPattern: 'colorpoint',
      tail: 'kinked_kirin',
      body: 'giant_fluffy',
    });
    expect(colorParams).toEqual({ primaryHex: '#FAF5EE', secondaryHex: '#6B7A8F', lightnessDelta: 0, saturationDelta: 0 });
    expect(result.trace.colorPaletteBreed).toBe('ragdoll');
    expect(result.quirks).toEqual([]);
  });

  it('domestic + ragdoll full pipeline with range color, two quirks, exact consumption', () => {
    const rng = sequenceRng([
      0.1, 0.1, 0.1, 0.1, // head, ears, eyes, pupilColor: domestic
      0.1, 0.8, // coatPattern: domestic -> calico (0.8 >= 0.7)
      0.1, 0.1, // tail, body: domestic
      0.2, // palette: domestic
      0.3, // swatch index 1 (range #6E5D4F~#A89888)
      0.5, // interpolation t
      0.5, 0.5, // lightness, saturation
      0.9, 0.99, 0, // quirks: 2 -> shy_observer, cursor_hunter
    ]);
    const result = gen('domestic', 'ragdoll', rng);
    expect(rng.consumed).toBe(16);
    const { colorParams, ...layers } = result.genetics.appearance;
    expect(layers).toEqual({
      head: 'standard_round',
      ears: 'pointed_medium',
      eyes: 'almond',
      pupilColor: 'amber',
      coatPattern: 'calico',
      tail: 'long_straight',
      body: 'normal',
    });
    expect(result.trace.colorPaletteBreed).toBe('domestic');
    expect(result.trace.colorSwatchIndex).toBe(1);
    expect(colorParams.primaryHex).toBe(adjustHexHsl(interpolateHexRgb('#6E5D4F', '#A89888', 0.5), 0, 0));
    expect(colorParams.primaryHex).toBe('#8B7B6C');
    expect(colorParams.secondaryHex).toBeNull();
    expect(result.quirks).toEqual(['shy_observer', 'cursor_hunter']);
  });
});

describe('步驟 4：色盤品種門檻', () => {
  const eightDraws = [0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1, 0.1];

  it.each([
    [0.2999, 'domestic'],
    [0.3, 'ragdoll'],
  ] as const)('domestic + ragdoll rPal=%s -> %s', (rPal, breed) => {
    expect(gen('domestic', 'ragdoll', sequenceRng([...eightDraws, rPal], 0)).trace.colorPaletteBreed).toBe(breed);
    expect(gen('ragdoll', 'domestic', sequenceRng([...eightDraws, rPal], 0)).trace.colorPaletteBreed).toBe(breed);
  });

  it.each([
    [0.4999, 'ragdoll'],
    [0.5, 'british_shorthair'],
  ] as const)('ragdoll + british_shorthair rPal=%s -> %s', (rPal, breed) => {
    expect(gen('ragdoll', 'british_shorthair', sequenceRng([...eightDraws, rPal], 0)).trace.colorPaletteBreed).toBe(
      breed,
    );
  });

  it('domestic + domestic uses the domestic palette without consuming rPal', () => {
    const result = gen('domestic', 'domestic', sequenceRng([], 0));
    expect(result.trace.colorPaletteBreed).toBe('domestic');
  });
});

describe('步驟 5：小怪癖', () => {
  it.each([
    [0.4999, 0],
    [0.5, 1],
    [0.8499, 1],
    [0.85, 2],
  ])('rCount=%s -> %s quirks', (r, count) => {
    expect(drawQuirks(sequenceRng([r], 0))).toHaveLength(count);
  });

  it('draws without replacement in deterministic order', () => {
    expect(drawQuirks(sequenceRng([0.9, 0, 0]))).toEqual(['cursor_hunter', 'sun_bather']);
    expect(drawQuirks(sequenceRng([0.9, 0.99, 0.99]))).toEqual(['shy_observer', 'treat_lover']);
    expect(drawQuirks(sequenceRng([0.6, 0.5]))).toEqual(['treat_lover']);
  });

  it('includeQuirks: false skips step 5 without changing steps 1-4', () => {
    const withQuirks = generateCatGenetics(V1_CONFIG, { fatherBreed: 'munchkin', motherBreed: 'maine_coon', seed: 's-1' });
    const without = generateCatGenetics(V1_CONFIG, {
      fatherBreed: 'munchkin',
      motherBreed: 'maine_coon',
      seed: 's-1',
      includeQuirks: false,
    });
    expect(without.quirks).toEqual([]);
    expect(without.genetics).toEqual(withQuirks.genetics);
  });
});

describe('步驟 6：初始基礎性格', () => {
  it('same breed inherits parentBase', () => {
    expect(calculateInitialBasePersonality('ragdoll', 'ragdoll', V1_CONFIG.breeds)).toEqual({
      affection: 90,
      laziness: 75,
      tsundere: 20,
      curiosity: 50,
    });
  });

  it('domestic + purebred uses integer-scaled 30/70 (order independent)', () => {
    const expected = { affection: 81, laziness: 68, tsundere: 29, curiosity: 59 };
    expect(calculateInitialBasePersonality('domestic', 'ragdoll', V1_CONFIG.breeds)).toEqual(expected);
    expect(calculateInitialBasePersonality('ragdoll', 'domestic', V1_CONFIG.breeds)).toEqual(expected);
  });

  it('other cross-breed uses round((father + mother) / 2)', () => {
    expect(calculateInitialBasePersonality('ragdoll', 'british_shorthair', V1_CONFIG.breeds)).toEqual({
      affection: 73,
      laziness: 80,
      tsundere: 43,
      curiosity: 45,
    });
  });

  it('GeneticsEngine class delegates to the functional API', () => {
    const engine = new GeneticsEngine(V1_CONFIG);
    expect(engine.calculateInitialBasePersonality('domestic', 'ragdoll')).toEqual(
      calculateInitialBasePersonality('domestic', 'ragdoll', V1_CONFIG.breeds),
    );
    const input = { fatherBreed: 'exotic', motherBreed: 'domestic', seed: 'class-seed' } as const;
    expect(engine.generate(input)).toEqual(generateCatGenetics(V1_CONFIG, input));
  });
});

describe('輸出結構與不可變性', () => {
  it('fills PetGenetics identity fields and normalizes pet ids', () => {
    const result = generateCatGenetics(V1_CONFIG, { fatherBreed: 'domestic', motherBreed: 'ragdoll', seed: 'abc' });
    expect(result.genetics).toMatchObject({
      seed: 'abc',
      prngAlgorithmVersion: 'mulberry32-v1',
      geneticsVersion: '1.0.0',
      rulesVersion: 'v1',
      fatherBreed: 'domestic',
      motherBreed: 'ragdoll',
      fatherPetId: null,
      motherPetId: null,
    });
    expect(result.trace.seedUint32).toBe(fnv1a32('abc'));
    const withIds = generateCatGenetics(V1_CONFIG, {
      fatherBreed: 'domestic',
      motherBreed: 'ragdoll',
      seed: 'abc',
      fatherPetId: 'pet-f',
      motherPetId: null,
    });
    expect(withIds.genetics.fatherPetId).toBe('pet-f');
    expect(withIds.genetics.motherPetId).toBeNull();
    expect(withIds.genetics.appearance).toEqual(result.genetics.appearance);
  });

  it('default rng equals createSeededRandom(seed)', () => {
    const a = generateCatGenetics(V1_CONFIG, { fatherBreed: 'ragdoll', motherBreed: 'maine_coon', seed: 'x-1' });
    const b = generateCatGenetics(V1_CONFIG, {
      fatherBreed: 'ragdoll',
      motherBreed: 'maine_coon',
      seed: 'x-1',
      rng: createSeededRandom('x-1'),
    });
    expect(b).toEqual(a);
  });

  it('freezes every returned object', () => {
    const r = generateCatGenetics(V1_CONFIG, { fatherBreed: 'munchkin', motherBreed: 'exotic', seed: 'freeze' });
    for (const obj of [
      r,
      r.genetics,
      r.genetics.appearance,
      r.genetics.appearance.colorParams,
      r.basePersonality,
      r.quirks,
      r.trace,
      r.trace.rawLayers,
      r.trace.layerSources,
      r.trace.appliedCompatibilityRuleIds,
    ]) {
      expect(Object.isFrozen(obj)).toBe(true);
    }
  });
});

describe('步驟 0：fail-closed 錯誤碼', () => {
  const ok = { fatherBreed: 'domestic', motherBreed: 'ragdoll', seed: 's' } as const;
  const run = (input: unknown, config: GeneticsConfig = V1_CONFIG) =>
    generateCatGenetics(config, input as GeneticsGenerateInput);

  it('INVALID_SEED', () => {
    expectCode(() => run({ ...ok, seed: '' }), 'INVALID_SEED');
    expectCode(() => run({ ...ok, seed: 123 }), 'INVALID_SEED');
    expectCode(() => run({ ...ok, seed: undefined }), 'INVALID_SEED');
  });

  it('INVALID_BREED', () => {
    expectCode(() => run({ ...ok, fatherBreed: 'siamese' }), 'INVALID_BREED');
    expectCode(() => run({ ...ok, motherBreed: null }), 'INVALID_BREED');
    expectCode(() => calculateInitialBasePersonality('x' as BreedId, 'ragdoll', V1_CONFIG.breeds), 'INVALID_BREED');
  });

  it('INVALID_PET_ID', () => {
    expectCode(() => run({ ...ok, fatherPetId: '' }), 'INVALID_PET_ID');
    expectCode(() => run({ ...ok, motherPetId: 42 }), 'INVALID_PET_ID');
  });

  it('CONFIG_VERSION_MISMATCH', () => {
    expectCode(() => run(ok, { ...V1_CONFIG, traits: { ...V1_CONFIG.traits, version: 'v2' } }), 'CONFIG_VERSION_MISMATCH');
    expectCode(
      () =>
        run(ok, {
          breeds: { ...V1_CONFIG.breeds, version: '' },
          traits: { ...V1_CONFIG.traits, version: '' },
          appearanceCompatibility: { ...V1_CONFIG.appearanceCompatibility, version: '' },
        }),
      'CONFIG_VERSION_MISMATCH',
    );
  });

  it('BREED_CONFIG_MISSING', () => {
    const breeds = { ...V1_CONFIG.breeds, breeds: V1_CONFIG.breeds.breeds.filter((b) => b.id !== 'ragdoll') };
    expectCode(() => run(ok, { ...V1_CONFIG, breeds }), 'BREED_CONFIG_MISSING');
  });

  it('TRAIT_POOL_MISSING', () => {
    const { ragdoll: _omit, ...rest } = V1_CONFIG.traits.traitPools;
    expectCode(
      () => run(ok, { ...V1_CONFIG, traits: { ...V1_CONFIG.traits, traitPools: rest as typeof V1_CONFIG.traits.traitPools } }),
      'TRAIT_POOL_MISSING',
    );
    const emptyLayer = {
      ...V1_CONFIG.traits.traitPools,
      ragdoll: { ...V1_CONFIG.traits.traitPools.ragdoll, tail: [] },
    };
    expectCode(() => run(ok, { ...V1_CONFIG, traits: { ...V1_CONFIG.traits, traitPools: emptyLayer } }), 'TRAIT_POOL_MISSING');
  });

  it('EMPTY_COLOR_PALETTE', () => {
    const breeds = {
      ...V1_CONFIG.breeds,
      breeds: V1_CONFIG.breeds.breeds.map((b) => (b.id === 'ragdoll' ? { ...b, colorPalette: [] } : b)),
    };
    expectCode(() => run(ok, { ...V1_CONFIG, breeds }), 'EMPTY_COLOR_PALETTE');
  });

  it('INVALID_HEX_COLOR', () => {
    const breeds = {
      ...V1_CONFIG.breeds,
      breeds: V1_CONFIG.breeds.breeds.map((b) =>
        b.id === 'ragdoll'
          ? { ...b, colorPalette: [{ primary: { kind: 'single' as const, hex: 'red' }, secondaryHex: null }] }
          : b,
      ),
    };
    expectCode(() => run({ ...ok, fatherBreed: 'ragdoll' }, { ...V1_CONFIG, breeds }), 'INVALID_HEX_COLOR');
  });

  it.each([Number.NaN, -0.1, 1.0])('INVALID_RANDOM_VALUE for injected rng returning %s', (v) => {
    expectCode(() => run({ ...ok, rng: { next: () => v } }), 'INVALID_RANDOM_VALUE');
  });

  it('INVALID_RANDOM_VALUE for an rng without next()', () => {
    expectCode(() => run({ ...ok, rng: {} }), 'INVALID_RANDOM_VALUE');
  });

  it('INVALID_RANDOM_VALUE when an out-of-range value appears mid-pipeline', () => {
    expectCode(() => run({ ...ok, rng: sequenceRng([0.1, 0.1, 0.1, 1.0], 0) }), 'INVALID_RANDOM_VALUE');
  });
});
