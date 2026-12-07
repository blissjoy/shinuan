/**
 * GeneticsEngine：遺傳生成 6 步驟純函式管線（Master PRD v2.1.29 §3.1、§3.2、§8.A.1～§8.A.4、§8.B.2；
 * S1-03 設計 §4.3、§4.4）。
 *
 * 全程僅使用單一 RandomGenerator 實例，並依固定順序消費亂數：
 *   步驟 1 特殊骨架（munchkin body ➔ exotic head）➔ 步驟 2 一般圖層（head ➔ ... ➔ body）
 *   ➔ 步驟 3 相容修正（零亂數）➔ 步驟 4 毛色（色盤 ➔ 色碼 ➔［插值］➔ 明度 ➔ 飽和度）
 *   ➔ 步驟 5 小怪癖 ➔ 步驟 6 初始基礎性格（零亂數）。
 */
import {
  BREED_IDS,
  MVP_QUIRK_IDS,
  RARE_MUTATION_LAYER_NAMES,
  RARE_MUTATION_TRAITS,
  type AppearanceLayerName,
  type AppearanceLayers,
  type BasePersonality,
  type BreedDefinition,
  type BreedId,
  type BreedsConfig,
  type BreedTraitPool,
  type PetGenetics,
  type QuirkId,
  type RandomGenerator,
  type RareMutationLayerName,
  type WeightedTrait,
} from '@shinuan/contracts';
import {
  COMMON_TRAIT_WHITELISTS,
  DOMESTIC_PUREBRED_SOURCE_THRESHOLDS,
  EXOTIC_BOTH_FLAT_FACE_THRESHOLD,
  EXOTIC_SINGLE_FLAT_FACE_THRESHOLD,
  GENETICS_LAYER_ORDER,
  GENETICS_VERSION,
  MUNCHKIN_BOTH_SHORT_LEGS_THRESHOLD,
  MUNCHKIN_SINGLE_THRESHOLDS,
  OTHER_PAIR_SOURCE_THRESHOLDS,
  PALETTE_DOMESTIC_THRESHOLD,
  PALETTE_FATHER_THRESHOLD,
  PRNG_ALGORITHM_VERSION,
  QUIRK_COUNT_THRESHOLDS,
  RARE_LAYER_COMMON_RECOMBINE_THRESHOLD,
  SAME_PUREBRED_INHERIT_THRESHOLD,
} from '../domain/genetics-constants';
import {
  GeneticsError,
  type GeneticsConfig,
  type GeneticsGenerateInput,
  type GeneticsGenerationResult,
  type LayerDrawSource,
} from '../domain/genetics-types';
import { applyCompatibilityRules, type RawAppearanceLayers } from './appearance-compatibility';
import { generateColorParams } from './color-params';
import { createSeededRandom, fnv1a32, nextRandom } from './prng';

const PERSONALITY_KEYS = ['affection', 'laziness', 'tsundere', 'curiosity'] as const;

/** 配對類型（PRD §3.1 第 3 點）。 */
export type BreedPairingType = 'same_purebred' | 'domestic_purebred' | 'other';

export function classifyBreedPairing(fatherBreed: BreedId, motherBreed: BreedId): BreedPairingType {
  if (fatherBreed === motherBreed && fatherBreed !== 'domestic') return 'same_purebred';
  if ((fatherBreed === 'domestic') !== (motherBreed === 'domestic')) return 'domestic_purebred';
  return 'other';
}

function purebredOf(fatherBreed: BreedId, motherBreed: BreedId): BreedId {
  return fatherBreed === 'domestic' ? motherBreed : fatherBreed;
}

// ---------------------------------------------------------------------------
// 共用抽取輔助函式（S1-03 設計 §4.3）
// ---------------------------------------------------------------------------

/** 等權重單選並回傳索引：1 筆時不消耗亂數；多筆時消耗 1 次。 */
export function pickUniformIndex(length: number, rng: RandomGenerator): number {
  if (length === 1) return 0;
  return Math.floor(nextRandom(rng) * length);
}

/** 等權重單選：1 筆時不消耗亂數；多筆時消耗 1 次並取 `items[Math.floor(r * length)]`。 */
export function pickUniform<T>(items: readonly T[], rng: RandomGenerator): T {
  return items[pickUniformIndex(items.length, rng)]!;
}

/** 權重池單選：1 筆時不消耗亂數；多筆時消耗 1 次，依陣列順序累加權重取第一個 `r < acc`。 */
export function pickWeightedTrait<T extends string>(pool: readonly WeightedTrait<T>[], rng: RandomGenerator): T {
  if (pool.length === 1) return pool[0]!.trait;
  const r = nextRandom(rng);
  let acc = 0;
  for (const entry of pool) {
    acc += entry.weight;
    if (r < acc) return entry.trait;
  }
  return pool[pool.length - 1]!.trait;
}

// ---------------------------------------------------------------------------
// 步驟 0：輸入 fail-closed 驗證（S1-03 設計 §4.1）
// ---------------------------------------------------------------------------

interface ResolvedContext {
  readonly fatherBreed: BreedId;
  readonly motherBreed: BreedId;
  readonly fatherPetId: string | null;
  readonly motherPetId: string | null;
  readonly rulesVersion: string;
  readonly breedDefs: Readonly<Partial<Record<BreedId, BreedDefinition>>>;
  readonly traitPools: Readonly<Partial<Record<BreedId, BreedTraitPool>>>;
}

function isBreedId(value: unknown): value is BreedId {
  return typeof value === 'string' && (BREED_IDS as readonly string[]).includes(value);
}

function normalizePetId(value: unknown, label: string): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value !== 'string' || value.length === 0) {
    throw new GeneticsError('INVALID_PET_ID', `${label} must be a non-empty string or null.`);
  }
  return value;
}

function findBreedDefinition(breeds: BreedsConfig, breed: BreedId): BreedDefinition {
  const def = Array.isArray(breeds.breeds) ? breeds.breeds.find((b) => b.id === breed) : undefined;
  if (def === undefined) {
    throw new GeneticsError('BREED_CONFIG_MISSING', `Breed "${breed}" is missing in breeds config.`);
  }
  return def;
}

function findTraitPool(config: GeneticsConfig, breed: BreedId): BreedTraitPool {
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

function resolveRulesVersion(config: GeneticsConfig): string {
  const versions = [config.breeds?.version, config.traits?.version, config.appearanceCompatibility?.version];
  const first = versions[0];
  if (typeof first !== 'string' || first.length === 0 || versions.some((v) => v !== first)) {
    throw new GeneticsError(
      'CONFIG_VERSION_MISMATCH',
      `breeds / traits / appearanceCompatibility versions must be identical non-empty strings (got ${versions
        .map((v) => JSON.stringify(v))
        .join(', ')}).`,
    );
  }
  return first;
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

function resolveContext(config: GeneticsConfig, input: GeneticsGenerateInput, seed: unknown): ResolvedContext {
  if (typeof seed !== 'string' || seed.length === 0) {
    throw new GeneticsError('INVALID_SEED', 'seed must be a non-empty string.');
  }
  const fatherBreed: unknown = input.fatherBreed;
  const motherBreed: unknown = input.motherBreed;
  if (!isBreedId(fatherBreed) || !isBreedId(motherBreed)) {
    throw new GeneticsError(
      'INVALID_BREED',
      `fatherBreed / motherBreed must be one of ${BREED_IDS.join(', ')} (got ${String(fatherBreed)}, ${String(motherBreed)}).`,
    );
  }
  const fatherPetId = normalizePetId(input.fatherPetId, 'fatherPetId');
  const motherPetId = normalizePetId(input.motherPetId, 'motherPetId');
  const rulesVersion = resolveRulesVersion(config);

  const breedDefs: Partial<Record<BreedId, BreedDefinition>> = {};
  const traitPools: Partial<Record<BreedId, BreedTraitPool>> = {};
  for (const breed of [fatherBreed, motherBreed]) {
    breedDefs[breed] = findBreedDefinition(config.breeds, breed);
  }
  for (const breed of [fatherBreed, motherBreed]) {
    traitPools[breed] = findTraitPool(config, breed);
  }
  for (const breed of [fatherBreed, motherBreed]) {
    const palette = breedDefs[breed]!.colorPalette;
    if (!Array.isArray(palette) || palette.length === 0) {
      throw new GeneticsError('EMPTY_COLOR_PALETTE', `Color palette for breed "${breed}" is empty.`);
    }
  }
  return { fatherBreed, motherBreed, fatherPetId, motherPetId, rulesVersion, breedDefs, traitPools };
}

// ---------------------------------------------------------------------------
// 步驟 1～2：外觀圖層抽選
// ---------------------------------------------------------------------------

type MutableLayers = { [K in AppearanceLayerName]?: string };
type MutableSources = { [K in AppearanceLayerName]?: LayerDrawSource };

function poolOf(ctx: ResolvedContext, breed: BreedId): BreedTraitPool {
  return ctx.traitPools[breed]!;
}

/** 步驟 1：特殊顯性骨架規則（先 munchkin body，後 exotic head）。 */
function applySpecialSkeletonRules(
  ctx: ResolvedContext,
  rng: RandomGenerator,
  layers: MutableLayers,
  sources: MutableSources,
): void {
  const { fatherBreed, motherBreed } = ctx;

  if (fatherBreed === 'munchkin' || motherBreed === 'munchkin') {
    const r = nextRandom(rng);
    if (fatherBreed === 'munchkin' && motherBreed === 'munchkin') {
      layers.body = r < MUNCHKIN_BOTH_SHORT_LEGS_THRESHOLD ? 'short_legs' : 'normal';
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

/** 第二階段變異路徑。 */
function drawMutation(
  layer: AppearanceLayerName,
  rng: RandomGenerator,
): { readonly trait: string; readonly source: LayerDrawSource } {
  if (isRareMutationLayer(layer)) {
    const rMut = nextRandom(rng);
    if (rMut < RARE_LAYER_COMMON_RECOMBINE_THRESHOLD) {
      return { trait: pickUniform<string>(COMMON_TRAIT_WHITELISTS[layer], rng), source: 'mutation_common' };
    }
    return { trait: RARE_MUTATION_TRAITS[layer], source: 'mutation_rare' };
  }
  return { trait: pickUniform<string>(COMMON_TRAIT_WHITELISTS[layer], rng), source: 'mutation_common' };
}

/** 步驟 2：一般未鎖定圖層獨立抽選（固定順序）。 */
function drawGeneralLayers(
  ctx: ResolvedContext,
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
        inheritFrom = purebredOf(fatherBreed, motherBreed);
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
      const mutation = drawMutation(layer, rng);
      layers[layer] = mutation.trait;
      sources[layer] = mutation.source;
    }
  }
}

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

// ---------------------------------------------------------------------------
// 步驟 4：色盤品種
// ---------------------------------------------------------------------------

function choosePaletteBreed(fatherBreed: BreedId, motherBreed: BreedId, rng: RandomGenerator): BreedId {
  if (fatherBreed === motherBreed) return fatherBreed;
  const rPal = nextRandom(rng);
  if (classifyBreedPairing(fatherBreed, motherBreed) === 'domestic_purebred') {
    return rPal < PALETTE_DOMESTIC_THRESHOLD ? 'domestic' : purebredOf(fatherBreed, motherBreed);
  }
  return rPal < PALETTE_FATHER_THRESHOLD ? fatherBreed : motherBreed;
}

// ---------------------------------------------------------------------------
// 步驟 5：小怪癖
// ---------------------------------------------------------------------------

/** 小怪癖獨立抽選：50% 0 個 / 35% 1 個 / 15% 2 個，自 MVP 白名單不重複等權重抽取。 */
export function drawQuirks(rng: RandomGenerator): readonly QuirkId[] {
  const rCount = nextRandom(rng);
  if (rCount < QUIRK_COUNT_THRESHOLDS.zero) return Object.freeze([]);
  const count = rCount < QUIRK_COUNT_THRESHOLDS.one ? 1 : 2;
  const remaining: QuirkId[] = [...MVP_QUIRK_IDS];
  const result: QuirkId[] = [];
  for (let i = 0; i < count; i += 1) {
    const idx = Math.floor(nextRandom(rng) * remaining.length);
    result.push(remaining[idx]!);
    remaining.splice(idx, 1);
  }
  return Object.freeze(result);
}

// ---------------------------------------------------------------------------
// 步驟 6：初始基礎性格
// ---------------------------------------------------------------------------

/**
 * 初始基礎性格 `breedBase`（PRD §3.2 第一層）：
 * 同品種 = parentBase；米克斯＋純種 = round((domestic*3 + purebred*7) / 10)；其他跨純種 = round((father + mother) / 2)。
 */
export function calculateInitialBasePersonality(
  fatherBreed: BreedId,
  motherBreed: BreedId,
  breedsConfig: BreedsConfig,
): BasePersonality {
  if (!isBreedId(fatherBreed) || !isBreedId(motherBreed)) {
    throw new GeneticsError('INVALID_BREED', `Invalid breed pair: ${String(fatherBreed)}, ${String(motherBreed)}.`);
  }
  const father = findBreedDefinition(breedsConfig, fatherBreed).basePersonality;
  const mother = findBreedDefinition(breedsConfig, motherBreed).basePersonality;
  const pairing = classifyBreedPairing(fatherBreed, motherBreed);
  const result = {} as { -readonly [K in keyof BasePersonality]: number };
  for (const key of PERSONALITY_KEYS) {
    if (fatherBreed === motherBreed) {
      result[key] = father[key];
    } else if (pairing === 'domestic_purebred') {
      const domesticBase = fatherBreed === 'domestic' ? father[key] : mother[key];
      const purebredBase = fatherBreed === 'domestic' ? mother[key] : father[key];
      result[key] = Math.round((domesticBase * 3 + purebredBase * 7) / 10);
    } else {
      result[key] = Math.round((father[key] + mother[key]) / 2);
    }
  }
  return Object.freeze(result);
}

// ---------------------------------------------------------------------------
// 主入口
// ---------------------------------------------------------------------------

/** 遺傳生成 6 步驟主入口（純函式；回傳結果全面凍結）。 */
export function generateCatGenetics(config: GeneticsConfig, input: GeneticsGenerateInput): GeneticsGenerationResult {
  // 入口單次快照：seed／rng 各只讀一次，之後一律使用快照
  const seedSnapshot = snapshotInputField(() => input.seed, 'INVALID_SEED', 'seed');
  const rngSnapshot = snapshotInputField(() => input.rng, 'INVALID_RANDOM_VALUE', 'rng');
  const ctx = resolveContext(config, input, seedSnapshot);
  const seed = seedSnapshot as string;
  const injected: unknown = rngSnapshot;
  if (injected !== undefined && (typeof injected !== 'object' || injected === null || typeof (injected as RandomGenerator).next !== 'function')) {
    throw new GeneticsError('INVALID_RANDOM_VALUE', 'rng must provide a next() function.');
  }
  const rng = (injected as RandomGenerator | undefined) ?? createSeededRandom(seed);
  const seedUint32 = fnv1a32(seed);

  // 步驟 1～2
  const layers: MutableLayers = {};
  const sources: MutableSources = {};
  applySpecialSkeletonRules(ctx, rng, layers, sources);
  drawGeneralLayers(ctx, rng, layers, sources);
  const rawLayers = completeLayers(layers);

  // 步驟 3
  const compat = applyCompatibilityRules(rawLayers, config.appearanceCompatibility);

  // 步驟 4
  const paletteBreed = choosePaletteBreed(ctx.fatherBreed, ctx.motherBreed, rng);
  const paletteDef = ctx.breedDefs[paletteBreed]!;
  const swatchIndex = pickUniformIndex(paletteDef.colorPalette.length, rng);
  const colorParams = generateColorParams(paletteDef.colorPalette[swatchIndex]!, rng);

  // 步驟 5（嚴格排在步驟 1～4 之後）
  const quirks: readonly QuirkId[] = input.includeQuirks === false ? Object.freeze([]) : drawQuirks(rng);

  // 步驟 6（零亂數）
  const basePersonality = calculateInitialBasePersonality(ctx.fatherBreed, ctx.motherBreed, config.breeds);

  const genetics: PetGenetics = Object.freeze({
    seed,
    prngAlgorithmVersion: PRNG_ALGORITHM_VERSION,
    geneticsVersion: GENETICS_VERSION,
    rulesVersion: ctx.rulesVersion,
    fatherBreed: ctx.fatherBreed,
    motherBreed: ctx.motherBreed,
    fatherPetId: ctx.fatherPetId,
    motherPetId: ctx.motherPetId,
    appearance: Object.freeze({ ...compat.appearance, colorParams }),
  });

  const layerSources = Object.freeze({
    head: sources.head!,
    ears: sources.ears!,
    eyes: sources.eyes!,
    pupilColor: sources.pupilColor!,
    coatPattern: sources.coatPattern!,
    tail: sources.tail!,
    body: sources.body!,
  });

  return Object.freeze({
    genetics,
    basePersonality,
    quirks,
    trace: Object.freeze({
      seedUint32,
      // rawLayers 為步驟 2 完成時之原始抽選值（v1 設定下必為合法枚舉）
      rawLayers: Object.freeze({ ...rawLayers }) as AppearanceLayers,
      layerSources,
      appliedCompatibilityRuleIds: compat.appliedRuleIds,
      fallbackTriggered: compat.fallbackTriggered,
      colorPaletteBreed: paletteBreed,
      colorSwatchIndex: swatchIndex,
    }),
  });
}

/** 薄包裝類別（對齊 PRD §0 / §8.A 命名）：建構子注入已驗證設定。 */
export class GeneticsEngine {
  readonly #config: GeneticsConfig;

  constructor(config: GeneticsConfig) {
    this.#config = config;
  }

  generate(input: GeneticsGenerateInput): GeneticsGenerationResult {
    return generateCatGenetics(this.#config, input);
  }

  calculateInitialBasePersonality(fatherBreed: BreedId, motherBreed: BreedId): BasePersonality {
    return calculateInitialBasePersonality(fatherBreed, motherBreed, this.#config.breeds);
  }
}
