/**
 * 個體父母模式遺傳引擎：`generateKittenFromParents`、`generateLitterFromParents`
 * （Master PRD v2.1.31 §8.A.5；S1-04 設計 §2、§3；PO 決策 Q1 = A（含附帶確認）、Q4 第 5 項）。
 *
 * 9 個孟德爾基因座（1 個 X 染色體 `O/o` ＋ 8 個常染色體 `B/b`、`D/d`、`A/a`、`C/cs`、`S/s`、`W/w`、`I/i`、`L/l`，
 * 即 8 毛色＋1 毛長）＋ 1 個對稱多基因 `irisPigment`（0 | 1 | 2）。
 *
 * 每隻小貓以獨立 `kittenSeed` 初始化 mulberry32-v1，全程單一 RandomGenerator，固定亂數消耗順序：
 *   步驟 1 特殊骨架（munchkin body ➔ exotic head；沿用 S1-03 品種池機制，雙曼赤肯改 2:1）
 *   ➔ 步驟 2 一般圖層（head ➔ ears ➔ eyes ➔ pupilColor ➔ coatPattern ➔ tail ➔ body；沿用 S1-03 品種池，
 *      變異白名單排除 short_legs／flat_face）
 *   ➔ 步驟 3 真實遺傳（gender ➔ momO ➔［rXxy］➔ 8 常染色體 × 2（先爸後媽）➔ rIris ➔［rEye］）
 *   ➔ 步驟 4 相容規則 1～4（零亂數）➔ 步驟 5 HSL ±8%（lightnessDelta ➔ saturationDelta）
 *   ➔ 步驟 6 小怪癖 ➔ 步驟 7 breedBase（零亂數）。
 */
import {
  COAT_AUTOSOMAL_LOCI,
  LITTER_SIZES,
  RARE_MUTATION_LAYER_NAMES,
  RARE_MUTATION_TRAITS,
  type AdoptionKittenPreview,
  type AdoptionLitter,
  type AllelePair,
  type AppearanceLayerName,
  type AppearanceLayers,
  type BasePersonality,
  type BreedDefinition,
  type BreedId,
  type BreedTraitPool,
  type CoatGenotype,
  type GeneticsEasterEggId,
  type IrisPigmentLevel,
  type LitterSize,
  type OrangeAllele,
  type PetGender,
  type PetGenetics,
  type PresetParentCat,
  type PupilColorTrait,
  type QuirkId,
  type RandomGenerator,
  type RareMutationLayerName,
} from '@shinuan/contracts';
import {
  DOMESTIC_PUREBRED_SOURCE_THRESHOLDS,
  EXOTIC_BOTH_FLAT_FACE_THRESHOLD,
  EXOTIC_SINGLE_FLAT_FACE_THRESHOLD,
  GENETICS_LAYER_ORDER,
  GENETICS_VERSION,
  MUNCHKIN_SINGLE_THRESHOLDS,
  OTHER_PAIR_SOURCE_THRESHOLDS,
  PRNG_ALGORITHM_VERSION,
  RARE_LAYER_COMMON_RECOMBINE_THRESHOLD,
  SAME_PUREBRED_INHERIT_THRESHOLD,
} from '../domain/genetics-constants';
import { GeneticsError, type GeneticsConfig, type LayerDrawSource } from '../domain/genetics-types';
import {
  ALLELE_FIRST_THRESHOLD,
  COAT_LENGTH_INDEPENDENT_TAILS,
  EYE_DOMINANT_WHITE_THRESHOLDS,
  EYE_WHITE_SPOTTING_THRESHOLDS,
  GENDER_MALE_THRESHOLD,
  INDIVIDUAL_COMMON_TRAIT_WHITELISTS,
  INDIVIDUAL_MUNCHKIN_BOTH_SHORT_LEGS_THRESHOLD,
  IRIS_EVEN_THRESHOLDS,
  IRIS_ODD_LIGHTER_THRESHOLD,
  LITTER_SIZE_THRESHOLDS,
  XXY_EASTER_EGG_THRESHOLD,
} from '../domain/individual-genetics-constants';
import { applyCompatibilityRules, type RawAppearanceLayers } from './appearance-compatibility';
import {
  resolveCoatColorFamilyUnchecked,
  resolveCoatPhenotypeUnchecked,
  resolveGeneticsSummaryTags,
  resolveNoseAndPawPadColors,
  type CoatColorFamily,
  type CoatColorKey,
} from './coat-phenotype';
import { generateColorParams } from './color-params';
import { calculateInitialBasePersonality, classifyBreedPairing, drawQuirks, pickUniform, pickWeightedTrait } from './genetics-engine';
import { assertPresetParent } from './preset-parent-guard';
import { createSeededRandom, fnv1a32, nextRandom } from './prng';

// ---------------------------------------------------------------------------
// 對外型別
// ---------------------------------------------------------------------------

/** 個體模式所需之已驗證設定子集（與 S1-03 GeneticsConfig 相同）。 */
export type IndividualGeneticsConfig = GeneticsConfig;

/** 眼色判定情況（S1-04 §2.4 第 2 點 A～D）。 */
export type EyeColorCase = 'dominant_white' | 'colorpoint' | 'white_spotting' | 'base_iris';

/** 不含 irisPigment 之子代基因型（步驟 3 前半：性別、性聯與 8 個常染色體基因座）。 */
export type InheritedCoatLoci = Omit<CoatGenotype, 'irisPigment'>;

export interface CoatInheritanceResult {
  readonly gender: PetGender;
  readonly genotype: InheritedCoatLoci;
  /** 是否具 E1 雙色 XXY 觸發條件（僅公寶有意義；母寶恆為 false）。 */
  readonly xxyEligible: boolean;
  readonly xxyTriggered: boolean;
}

export interface CoatInheritanceOptions {
  /**
   * 內部測試專用（PO Q4 第 5 項）：強制性別並略過 `rGender` 抽取，
   * 供 TC-10 E1 條件式公貓抽樣精確執行 `N = 5,000`。正式生成流程不得使用。
   */
  readonly forceGender?: PetGender;
}

export interface PupilColorResult {
  readonly irisPigment: IrisPigmentLevel;
  readonly pupilColor: PupilColorTrait;
  readonly eyeCase: EyeColorCase;
}

export interface KittenFromParentsInput {
  readonly father: PresetParentCat;
  readonly mother: PresetParentCat;
  readonly seed: string;
  /** 選填：僅供確定性單元測試注入受控 PRNG；未提供時以 FNV-1a + mulberry32-v1 建立。 */
  readonly rng?: RandomGenerator;
  /** 選填：預設 true；false 時略過步驟 6 小怪癖。 */
  readonly includeQuirks?: boolean;
}

export interface KittenFromParentsTrace {
  readonly seedUint32: number;
  /** 步驟 2 完成時之原始抽選值。 */
  readonly rawLayers: AppearanceLayers;
  readonly layerSources: Readonly<Record<AppearanceLayerName, LayerDrawSource>>;
  /** 步驟 3 真實遺傳覆寫後、相容修正前之圖層。 */
  readonly geneticLayers: AppearanceLayers;
  readonly appliedCompatibilityRuleIds: readonly string[];
  readonly fallbackTriggered: boolean;
  readonly coatColorKey: CoatColorKey;
  readonly coatColorFamily: CoatColorFamily;
  readonly eyeCase: EyeColorCase;
  readonly xxyEligible: boolean;
  readonly xxyTriggered: boolean;
}

export interface KittenFromParentsResult {
  readonly genetics: PetGenetics;
  readonly basePersonality: BasePersonality;
  readonly quirks: readonly QuirkId[];
  readonly geneticsSummaryTags: readonly string[];
  readonly trace: KittenFromParentsTrace;
}

export interface LitterFromParentsInput {
  readonly father: PresetParentCat;
  readonly mother: PresetParentCat;
  readonly litterSeed: string;
}

// ---------------------------------------------------------------------------
// 設定解析（fail-closed；與 S1-03 相同之錯誤碼語義）
// ---------------------------------------------------------------------------

interface IndividualContext {
  readonly father: PresetParentCat;
  readonly mother: PresetParentCat;
  readonly fatherBreed: BreedId;
  readonly motherBreed: BreedId;
  readonly rulesVersion: string;
  readonly traitPools: Readonly<Partial<Record<BreedId, BreedTraitPool>>>;
}

function resolveRulesVersion(config: IndividualGeneticsConfig): string {
  const versions = [config.breeds?.version, config.traits?.version, config.appearanceCompatibility?.version];
  const first = versions[0];
  if (typeof first !== 'string' || first.length === 0 || versions.some((v) => v !== first)) {
    throw new GeneticsError(
      'CONFIG_VERSION_MISMATCH',
      'breeds / traits / appearanceCompatibility versions must be identical non-empty strings.',
    );
  }
  return first;
}

function requireBreedDefinition(config: IndividualGeneticsConfig, breed: BreedId): BreedDefinition {
  const def = Array.isArray(config.breeds.breeds) ? config.breeds.breeds.find((b) => b.id === breed) : undefined;
  if (def === undefined) {
    throw new GeneticsError('BREED_CONFIG_MISSING', `Breed "${breed}" is missing in breeds config.`);
  }
  return def;
}

function requireTraitPool(config: IndividualGeneticsConfig, breed: BreedId): BreedTraitPool {
  const pools = config.traits.traitPools as Readonly<Partial<Record<BreedId, BreedTraitPool>>> | undefined;
  const pool = pools?.[breed];
  if (pool === undefined || pool === null) {
    throw new GeneticsError('TRAIT_POOL_MISSING', `Trait pool for breed "${breed}" is missing.`);
  }
  for (const layer of GENETICS_LAYER_ORDER) {
    const layerPool: unknown = pool[layer];
    if (!Array.isArray(layerPool) || layerPool.length === 0) {
      throw new GeneticsError('TRAIT_POOL_MISSING', `Trait pool "${breed}.${layer}" is missing or empty.`);
    }
  }
  return pool;
}

function resolveIndividualContext(
  config: IndividualGeneticsConfig,
  father: unknown,
  mother: unknown,
): IndividualContext {
  assertPresetParent(father, 'father', 'male');
  assertPresetParent(mother, 'mother', 'female');
  const rulesVersion = resolveRulesVersion(config);
  const fatherBreed = father.breedId;
  const motherBreed = mother.breedId;
  const traitPools: Partial<Record<BreedId, BreedTraitPool>> = {};
  for (const breed of [fatherBreed, motherBreed]) requireBreedDefinition(config, breed);
  for (const breed of [fatherBreed, motherBreed]) traitPools[breed] = requireTraitPool(config, breed);
  return { father, mother, fatherBreed, motherBreed, rulesVersion, traitPools };
}

// ---------------------------------------------------------------------------
// 步驟 1～2：外觀圖層（PO Q1 = A：完全沿用 S1-03 品種池機制）
// ---------------------------------------------------------------------------

type MutableLayers = { [K in AppearanceLayerName]?: string };
type MutableSources = { [K in AppearanceLayerName]?: LayerDrawSource };

function poolOf(ctx: IndividualContext, breed: BreedId): BreedTraitPool {
  return ctx.traitPools[breed]!;
}

/** 步驟 1：個體模式特殊骨架（雙曼赤肯 2:1；單親曼赤肯 50/25/25；加菲沿用 90/10、60/40）。 */
function applyIndividualSkeletonRules(
  ctx: IndividualContext,
  rng: RandomGenerator,
  layers: MutableLayers,
  sources: MutableSources,
): void {
  const { fatherBreed, motherBreed } = ctx;
  if (fatherBreed === 'munchkin' || motherBreed === 'munchkin') {
    const r = nextRandom(rng);
    if (fatherBreed === 'munchkin' && motherBreed === 'munchkin') {
      layers.body = r < INDIVIDUAL_MUNCHKIN_BOTH_SHORT_LEGS_THRESHOLD ? 'short_legs' : 'normal';
    } else {
      const otherBreed = fatherBreed === 'munchkin' ? motherBreed : fatherBreed;
      if (r < MUNCHKIN_SINGLE_THRESHOLDS.shortLegs) {
        layers.body = 'short_legs';
      } else if (r < MUNCHKIN_SINGLE_THRESHOLDS.otherBreedBody) {
        layers.body = pickWeightedTrait(poolOf(ctx, otherBreed).body, rng);
      } else {
        layers.body = 'normal';
      }
    }
    sources.body = 'special_rule';
  }
  if (fatherBreed === 'exotic' || motherBreed === 'exotic') {
    const r = nextRandom(rng);
    if (fatherBreed === 'exotic' && motherBreed === 'exotic') {
      layers.head = r < EXOTIC_BOTH_FLAT_FACE_THRESHOLD ? 'flat_face' : 'standard_round';
    } else {
      const otherBreed = fatherBreed === 'exotic' ? motherBreed : fatherBreed;
      layers.head =
        r < EXOTIC_SINGLE_FLAT_FACE_THRESHOLD ? 'flat_face' : pickWeightedTrait(poolOf(ctx, otherBreed).head, rng);
    }
    sources.head = 'special_rule';
  }
}

function isRareMutationLayer(layer: AppearanceLayerName): layer is RareMutationLayerName {
  return (RARE_MUTATION_LAYER_NAMES as readonly AppearanceLayerName[]).includes(layer);
}

/** 個體模式變異路徑：通用白名單排除 short_legs／flat_face。 */
function drawIndividualMutation(
  layer: AppearanceLayerName,
  rng: RandomGenerator,
): { readonly trait: string; readonly source: LayerDrawSource } {
  if (isRareMutationLayer(layer)) {
    const rMut = nextRandom(rng);
    if (rMut < RARE_LAYER_COMMON_RECOMBINE_THRESHOLD) {
      return { trait: pickUniform<string>(INDIVIDUAL_COMMON_TRAIT_WHITELISTS[layer], rng), source: 'mutation_common' };
    }
    return { trait: RARE_MUTATION_TRAITS[layer], source: 'mutation_rare' };
  }
  return { trait: pickUniform<string>(INDIVIDUAL_COMMON_TRAIT_WHITELISTS[layer], rng), source: 'mutation_common' };
}

/** 步驟 2：一般圖層（固定 7 層順序抽完，維持 PRNG 順序穩定；PO Q1 附帶確認）。 */
function drawIndividualGeneralLayers(
  ctx: IndividualContext,
  rng: RandomGenerator,
  layers: MutableLayers,
  sources: MutableSources,
): void {
  const { fatherBreed, motherBreed } = ctx;
  const pairing = classifyBreedPairing(fatherBreed, motherBreed);
  for (const layer of GENETICS_LAYER_ORDER) {
    if (layers[layer] !== undefined) continue;
    const rSource = nextRandom(rng);
    let inheritFrom: BreedId | null = null;
    let source: LayerDrawSource | null = null;
    if (pairing === 'same_purebred') {
      if (rSource < SAME_PUREBRED_INHERIT_THRESHOLD) {
        inheritFrom = fatherBreed;
        source = 'same_breed';
      }
    } else if (pairing === 'domestic_purebred') {
      if (rSource < DOMESTIC_PUREBRED_SOURCE_THRESHOLDS.domestic) {
        inheritFrom = 'domestic';
        source = 'domestic';
      } else if (rSource < DOMESTIC_PUREBRED_SOURCE_THRESHOLDS.purebred) {
        inheritFrom = fatherBreed === 'domestic' ? motherBreed : fatherBreed;
        source = 'purebred';
      }
    } else if (rSource < OTHER_PAIR_SOURCE_THRESHOLDS.father) {
      inheritFrom = fatherBreed;
      source = 'father';
    } else if (rSource < OTHER_PAIR_SOURCE_THRESHOLDS.mother) {
      inheritFrom = motherBreed;
      source = 'mother';
    }
    if (inheritFrom !== null && source !== null) {
      layers[layer] = pickWeightedTrait<string>(poolOf(ctx, inheritFrom)[layer], rng);
      sources[layer] = source;
    } else {
      const mutation = drawIndividualMutation(layer, rng);
      layers[layer] = mutation.trait;
      sources[layer] = mutation.source;
    }
  }
}

// ---------------------------------------------------------------------------
// 步驟 3：真實遺傳（S1-04 §2.2、§2.4）
// ---------------------------------------------------------------------------

function pickAllele<T extends string>(pair: readonly T[], rng: RandomGenerator): T {
  return nextRandom(rng) < ALLELE_FIRST_THRESHOLD ? pair[0]! : pair[1]!;
}

/**
 * 步驟 3 前半：性別 ➔ momO ➔［E1 條件成立之公寶抽 rXxy］➔ 8 個常染色體基因座各抽 2 次（先爸後媽）。
 * 輸入須為已驗證之父母（由呼叫端負責；公開入口皆已先行檢查）。
 */
export function inheritCoatGenotype(
  father: PresetParentCat,
  mother: PresetParentCat,
  rng: RandomGenerator,
  options: CoatInheritanceOptions = {},
): CoatInheritanceResult {
  assertPresetParent(father, 'father', 'male');
  assertPresetParent(mother, 'mother', 'female');
  const dad = father.coatGenotype;
  const mom = mother.coatGenotype;

  const gender: PetGender =
    options.forceGender ?? (nextRandom(rng) < GENDER_MALE_THRESHOLD ? 'male' : 'female');
  const momO = pickAllele(mom.orange, rng);
  const dadX = dad.orange[0]!;

  let orange: readonly [OrangeAllele] | AllelePair<OrangeAllele>;
  let xxyEligible = false;
  let xxyTriggered = false;
  if (gender === 'female') {
    orange = [dadX, momO];
  } else {
    xxyEligible = mom.orange[0] !== mom.orange[1] || dadX !== momO;
    if (xxyEligible && nextRandom(rng) < XXY_EASTER_EGG_THRESHOLD) {
      orange = ['O', 'o'];
      xxyTriggered = true;
    } else {
      orange = [momO];
    }
  }

  const autosomal = {} as { -readonly [K in (typeof COAT_AUTOSOMAL_LOCI)[number]]: AllelePair<string> };
  for (const locus of COAT_AUTOSOMAL_LOCI) {
    const fromDad = pickAllele(dad[locus] as AllelePair<string>, rng);
    const fromMom = pickAllele(mom[locus] as AllelePair<string>, rng);
    autosomal[locus] = Object.freeze([fromDad, fromMom]) as AllelePair<string>;
  }

  const genotype = Object.freeze({ orange: Object.freeze([...orange]), ...autosomal }) as unknown as InheritedCoatLoci;
  return Object.freeze({ gender, genotype, xxyEligible, xxyTriggered });
}

const IRIS_TO_PUPIL: Readonly<Record<IrisPigmentLevel, PupilColorTrait>> = Object.freeze({
  0: 'emerald',
  1: 'amber',
  2: 'copper',
});

/** 對稱多基因虹膜光譜（消費 1 次 rIris）。 */
export function inheritIrisPigment(
  fatherIris: IrisPigmentLevel,
  motherIris: IrisPigmentLevel,
  rng: RandomGenerator,
): IrisPigmentLevel {
  const sum = fatherIris + motherIris;
  const rIris = nextRandom(rng);
  if (sum % 2 === 0) {
    const mid = sum / 2;
    if (rIris < IRIS_EVEN_THRESHOLDS.lighter) return Math.max(0, mid - 1) as IrisPigmentLevel;
    if (rIris < IRIS_EVEN_THRESHOLDS.mid) return mid as IrisPigmentLevel;
    return Math.min(2, mid + 1) as IrisPigmentLevel;
  }
  return (rIris < IRIS_ODD_LIGHTER_THRESHOLD ? Math.floor(sum / 2) : Math.ceil(sum / 2)) as IrisPigmentLevel;
}

function eyeCaseOf(genotype: InheritedCoatLoci): EyeColorCase {
  if (genotype.dominantWhite.includes('W')) return 'dominant_white';
  if (genotype.colorpoint[0] === 'cs' && genotype.colorpoint[1] === 'cs') return 'colorpoint';
  if (genotype.whiteSpotting.includes('S')) return 'white_spotting';
  return 'base_iris';
}

/**
 * 真實眼色（S1-04 §2.4）：先消費 1 次 rIris 決定底層 irisPigment，
 * 再依上位順序 `W` > `cs/cs` > `S` > 一般 決定表現型（情況 A／C 各消費 1 次 rEye；B／D 零亂數）。
 */
export function resolvePupilColor(
  genotype: InheritedCoatLoci,
  fatherIris: IrisPigmentLevel,
  motherIris: IrisPigmentLevel,
  rng: RandomGenerator,
): PupilColorResult {
  const irisPigment = inheritIrisPigment(fatherIris, motherIris, rng);
  const base = IRIS_TO_PUPIL[irisPigment];
  const eyeCase = eyeCaseOf(genotype);
  let pupilColor: PupilColorTrait = base;
  if (eyeCase === 'dominant_white') {
    const rEye = nextRandom(rng);
    if (rEye < EYE_DOMINANT_WHITE_THRESHOLDS.sapphire) pupilColor = 'sapphire';
    else if (rEye < EYE_DOMINANT_WHITE_THRESHOLDS.heterochromia) pupilColor = 'heterochromia_blue_gold';
  } else if (eyeCase === 'colorpoint') {
    pupilColor = 'sapphire';
  } else if (eyeCase === 'white_spotting') {
    const rEye = nextRandom(rng);
    if (rEye < EYE_WHITE_SPOTTING_THRESHOLDS.sapphire) pupilColor = 'sapphire';
    else if (rEye < EYE_WHITE_SPOTTING_THRESHOLDS.heterochromia) pupilColor = 'heterochromia_blue_gold';
  }
  return Object.freeze({ irisPigment, pupilColor, eyeCase });
}

// ---------------------------------------------------------------------------
// 主入口：單隻小貓
// ---------------------------------------------------------------------------

function completeLayers(layers: MutableLayers): RawAppearanceLayers {
  return {
    head: layers.head!,
    ears: layers.ears!,
    eyes: layers.eyes!,
    pupilColor: layers.pupilColor!,
    coatPattern: layers.coatPattern!,
    tail: layers.tail!,
    body: layers.body!,
  };
}

function freezeSources(sources: MutableSources): Readonly<Record<AppearanceLayerName, LayerDrawSource>> {
  return Object.freeze({
    head: sources.head!,
    ears: sources.ears!,
    eyes: sources.eyes!,
    pupilColor: sources.pupilColor!,
    coatPattern: sources.coatPattern!,
    tail: sources.tail!,
    body: sources.body!,
  });
}

/** 入口欄位單次快照：getter 拋錯時 fail-closed 為 GeneticsError（保留原始訊息）。 */
function snapshotInputField(read: () => unknown, code: 'INVALID_SEED' | 'INVALID_RANDOM_VALUE', field: string): unknown {
  try {
    return read();
  } catch (error) {
    let reason: string;
    try {
      // 一律轉為原始字串（message 可能是非字串值），避免樣板字串於 try 之外再度拋錯。
      reason = String(error instanceof Error ? error.message : error);
    } catch {
      // 擷取訊息本身也可能拋錯（accessor／Symbol.toPrimitive／toString）：改用固定 fallback。
      reason = 'unreadable error';
    }
    throw new GeneticsError(code, `Failed to read ${field}: ${reason}`);
  }
}

/** 個體父母模式單隻小貓 7 步驟生成（純函式；回傳結果全面凍結）。 */
export function generateKittenFromParents(
  config: IndividualGeneticsConfig,
  input: KittenFromParentsInput,
): KittenFromParentsResult {
  // 入口單次快照：seed／rng 各只讀一次，之後一律使用快照
  const seedSnapshot = snapshotInputField(() => input.seed, 'INVALID_SEED', 'seed');
  const rngSnapshot = snapshotInputField(() => input.rng, 'INVALID_RANDOM_VALUE', 'rng');
  if (typeof seedSnapshot !== 'string' || seedSnapshot.length === 0) {
    throw new GeneticsError('INVALID_SEED', 'seed must be a non-empty string.');
  }
  const seed: string = seedSnapshot;
  const ctx = resolveIndividualContext(config, input.father, input.mother);
  const injected: unknown = rngSnapshot;
  if (
    injected !== undefined &&
    (typeof injected !== 'object' || injected === null || typeof (injected as RandomGenerator).next !== 'function')
  ) {
    throw new GeneticsError('INVALID_RANDOM_VALUE', 'rng must provide a next() function.');
  }
  const rng = (injected as RandomGenerator | undefined) ?? createSeededRandom(seed);
  const { father, mother } = ctx;

  // 步驟 1～2
  const layers: MutableLayers = {};
  const sources: MutableSources = {};
  applyIndividualSkeletonRules(ctx, rng, layers, sources);
  drawIndividualGeneralLayers(ctx, rng, layers, sources);
  const rawLayers = completeLayers(layers);

  // 步驟 3：真實遺傳
  const inheritance = inheritCoatGenotype(father, mother, rng);
  const pupil = resolvePupilColor(
    inheritance.genotype,
    father.coatGenotype.irisPigment,
    mother.coatGenotype.irisPigment,
    rng,
  );
  const coatGenotype: CoatGenotype = Object.freeze({ ...inheritance.genotype, irisPigment: pupil.irisPigment });
  const phenotype = resolveCoatPhenotypeUnchecked(coatGenotype);
  const coatLength = coatGenotype.coatLength[0] === 'l' && coatGenotype.coatLength[1] === 'l' ? 'long' : 'short';
  const easterEggs: readonly GeneticsEasterEggId[] = inheritance.xxyTriggered
    ? Object.freeze([coatGenotype.whiteSpotting.includes('S') ? 'rare_male_calico' : 'rare_male_tortoiseshell'])
    : Object.freeze([]);
  const { noseColor, pawPadColor } = resolveNoseAndPawPadColors(coatGenotype);

  const keepsRawTail = (COAT_LENGTH_INDEPENDENT_TAILS as readonly string[]).includes(rawLayers.tail);
  const geneticLayers: RawAppearanceLayers = {
    ...rawLayers,
    pupilColor: pupil.pupilColor,
    // 步驟 2 抽到星空稀有突變時保留覆寫花紋（底色仍為真實遺傳色）
    coatPattern: rawLayers.coatPattern === RARE_MUTATION_TRAITS.coatPattern ? rawLayers.coatPattern : phenotype.coatPattern,
    tail: keepsRawTail ? rawLayers.tail : coatLength === 'long' ? 'fluffy_plume' : 'long_straight',
  };

  // 步驟 4：相容規則 1～4（零亂數）
  const compat = applyCompatibilityRules(geneticLayers, config.appearanceCompatibility);

  // 步驟 5：HSL ±8% 微調（基準色來自真實遺傳表現型）
  const colorParams = generateColorParams(
    { primary: { kind: 'single', hex: phenotype.primaryHex }, secondaryHex: phenotype.secondaryHex },
    rng,
  );

  // 步驟 6：小怪癖（嚴格排在步驟 1～5 之後）
  const quirks: readonly QuirkId[] = input.includeQuirks === false ? Object.freeze([]) : drawQuirks(rng);

  // 步驟 7：初始基礎性格（零亂數）
  const basePersonality = calculateInitialBasePersonality(ctx.fatherBreed, ctx.motherBreed, config.breeds);

  const genetics: PetGenetics = Object.freeze({
    seed,
    prngAlgorithmVersion: PRNG_ALGORITHM_VERSION,
    geneticsVersion: GENETICS_VERSION,
    rulesVersion: ctx.rulesVersion,
    fatherBreed: ctx.fatherBreed,
    motherBreed: ctx.motherBreed,
    fatherPetId: father.parentId,
    motherPetId: mother.parentId,
    gender: inheritance.gender,
    coatGenotype,
    coatLength,
    noseColor,
    pawPadColor,
    easterEggs,
    appearance: Object.freeze({ ...compat.appearance, colorParams }),
  });

  return Object.freeze({
    genetics,
    basePersonality,
    quirks,
    geneticsSummaryTags: resolveGeneticsSummaryTags(coatGenotype, easterEggs),
    trace: Object.freeze({
      seedUint32: fnv1a32(seed),
      rawLayers: Object.freeze({ ...rawLayers }) as AppearanceLayers,
      layerSources: freezeSources(sources),
      geneticLayers: Object.freeze({ ...geneticLayers }) as AppearanceLayers,
      appliedCompatibilityRuleIds: compat.appliedRuleIds,
      fallbackTriggered: compat.fallbackTriggered,
      coatColorKey: phenotype.coatColorKey,
      coatColorFamily: resolveCoatColorFamilyUnchecked(coatGenotype),
      eyeCase: pupil.eyeCase,
      xxyEligible: inheritance.xxyEligible,
      xxyTriggered: inheritance.xxyTriggered,
    }),
  });
}

// ---------------------------------------------------------------------------
// 主入口：一胎 3～5 隻
// ---------------------------------------------------------------------------

/** 一胎隻數：litterRng 抽 1 次，3 隻 30%／4 隻 40%／5 隻 30%。 */
export function drawLitterSize(rng: RandomGenerator): LitterSize {
  const r = nextRandom(rng);
  if (r < LITTER_SIZE_THRESHOLDS.three) return LITTER_SIZES[0];
  if (r < LITTER_SIZE_THRESHOLDS.four) return LITTER_SIZES[1];
  return LITTER_SIZES[2];
}

/** 同胎第 i 隻（0 起算）之獨立種子 `${litterSeed}#kitten-${i}`。 */
export function deriveKittenSeed(litterSeed: string, index: number): string {
  return `${litterSeed}#kitten-${index}`;
}

/** 將完整生成結果遮罩為領養預覽：僅保留 `hasHiddenQuirks`，不含 quirks 陣列或數量。 */
export function toAdoptionKittenPreview(result: KittenFromParentsResult, kittenIndex: number): AdoptionKittenPreview {
  return Object.freeze({
    kittenId: result.genetics.seed,
    kittenIndex,
    genetics: result.genetics,
    basePersonality: result.basePersonality,
    geneticsSummaryTags: result.geneticsSummaryTags,
    hasHiddenQuirks: result.quirks.length > 0,
  });
}

/** 個體父母模式一胎 3～5 隻（純函式；每隻小貓獨立 kittenSeed，預覽遮罩小怪癖）。 */
export function generateLitterFromParents(
  config: IndividualGeneticsConfig,
  input: LitterFromParentsInput,
): AdoptionLitter {
  // 入口單次快照：litterSeed 只讀一次，之後一律使用快照
  const litterSeedSnapshot = snapshotInputField(() => input.litterSeed, 'INVALID_SEED', 'litterSeed');
  if (typeof litterSeedSnapshot !== 'string' || litterSeedSnapshot.length === 0) {
    throw new GeneticsError('INVALID_SEED', 'litterSeed must be a non-empty string.');
  }
  const litterSeed: string = litterSeedSnapshot;
  // 先完整檢查父母與設定，避免消耗 litterRng 後才失敗
  resolveIndividualContext(config, input.father, input.mother);
  const litterSize = drawLitterSize(createSeededRandom(litterSeed));
  const kittens: AdoptionKittenPreview[] = [];
  for (let i = 0; i < litterSize; i += 1) {
    const result = generateKittenFromParents(config, {
      father: input.father,
      mother: input.mother,
      seed: deriveKittenSeed(litterSeed, i),
    });
    kittens.push(toAdoptionKittenPreview(result, i));
  }
  return Object.freeze({
    litterSeed,
    litterSize,
    fatherParentId: input.father.parentId,
    motherParentId: input.mother.parentId,
    kittens: Object.freeze(kittens),
  });
}
