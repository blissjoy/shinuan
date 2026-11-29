/**
 * S1-04 個體父母模式測試共用工具（非測試檔）：以「全顯性預設＋覆寫」快速建構合成父母與基因型。
 */
import type {
  AppearanceLayers,
  BreedId,
  CoatGenotype,
  PetGender,
  PresetParentCat,
} from '@shinuan/contracts';

export const BASE_GENOTYPE: CoatGenotype = Object.freeze({
  orange: ['o'],
  black: ['B', 'B'],
  dilute: ['D', 'D'],
  agouti: ['a', 'a'],
  colorpoint: ['C', 'C'],
  whiteSpotting: ['s', 's'],
  dominantWhite: ['w', 'w'],
  silverInhibitor: ['i', 'i'],
  coatLength: ['L', 'L'],
  irisPigment: 1,
}) as unknown as CoatGenotype;

/** 建立基因型（未覆寫之基因座取 BASE_GENOTYPE）。 */
export function genotype(overrides: Partial<Record<keyof CoatGenotype, unknown>> = {}): CoatGenotype {
  return { ...BASE_GENOTYPE, ...overrides } as CoatGenotype;
}

const BASE_LAYERS: AppearanceLayers = Object.freeze({
  head: 'standard_round',
  ears: 'pointed_medium',
  eyes: 'almond',
  pupilColor: 'amber',
  coatPattern: 'solid',
  tail: 'long_straight',
  body: 'normal',
});

/** 建立合成父母；公貓預設 orange ['o']、母貓預設 ['o','o']。 */
export function parent(
  gender: PetGender,
  overrides: Partial<Record<keyof CoatGenotype, unknown>> = {},
  breedId: BreedId = 'domestic',
  parentId = `${gender}-${breedId}`,
): PresetParentCat {
  return {
    parentId,
    name: parentId,
    breedId,
    gender,
    sourceType: 'system',
    portraitAssetId: null,
    appearanceLayers: BASE_LAYERS,
    coatGenotype: genotype({ orange: gender === 'male' ? ['o'] : ['o', 'o'], ...overrides }),
  };
}
