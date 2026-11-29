/**
 * GeneticsEngine 對外型別與錯誤契約（S1-03 設計 §4.1、§4.4）。
 */
import type {
  AppearanceLayerName,
  AppearanceLayers,
  BasePersonality,
  BreedId,
  PetGenetics,
  QuirkId,
  RandomGenerator,
  ValidatedGameConfig,
} from '@shinuan/contracts';

export type GeneticsErrorCode =
  | 'INVALID_SEED'
  | 'INVALID_BREED'
  | 'INVALID_PET_ID'
  | 'INVALID_RANDOM_VALUE'
  | 'CONFIG_VERSION_MISMATCH'
  | 'BREED_CONFIG_MISSING'
  | 'TRAIT_POOL_MISSING'
  | 'EMPTY_COLOR_PALETTE'
  | 'INVALID_HEX_COLOR'
  // S1-04 個體父母模式與 R1／帳號名額（增量）
  | 'INVALID_PRESET_PARENT'
  | 'INVALID_TIMESTAMP'
  | 'INVALID_TIMEZONE_OFFSET'
  | 'INVALID_DAILY_LIMITS'
  | 'INVALID_ACCOUNT_META';

export class GeneticsError extends Error {
  readonly code: GeneticsErrorCode;
  constructor(code: GeneticsErrorCode, message: string) {
    super(message);
    this.name = 'GeneticsError';
    this.code = code;
  }
}

/** GeneticsEngine 所需之已驗證設定子集。 */
export type GeneticsConfig = Pick<ValidatedGameConfig, 'breeds' | 'traits' | 'appearanceCompatibility'>;

export type LayerDrawSource =
  | 'special_rule'
  | 'same_breed'
  | 'domestic'
  | 'purebred'
  | 'father'
  | 'mother'
  | 'mutation_common'
  | 'mutation_rare';

export interface GeneticsGenerationTrace {
  readonly seedUint32: number;
  readonly rawLayers: AppearanceLayers;
  readonly layerSources: Readonly<Record<AppearanceLayerName, LayerDrawSource>>;
  readonly appliedCompatibilityRuleIds: readonly string[];
  readonly fallbackTriggered: boolean;
  readonly colorPaletteBreed: BreedId;
  readonly colorSwatchIndex: number;
}

export interface GeneticsGenerateInput {
  readonly fatherBreed: BreedId;
  readonly motherBreed: BreedId;
  readonly seed: string;
  readonly fatherPetId?: string | null;
  readonly motherPetId?: string | null;
  /** 選填：僅供確定性單元測試注入受控 PRNG；未提供時自動以 FNV-1a + mulberry32-v1 建立。 */
  readonly rng?: RandomGenerator;
  /** 選填：預設 true；設為 false 時略過步驟 5（供 TC-01 驗證步驟 5 不影響步驟 1～4 外觀）。 */
  readonly includeQuirks?: boolean;
}

export interface GeneticsGenerationResult {
  readonly genetics: PetGenetics;
  readonly basePersonality: BasePersonality;
  readonly quirks: readonly QuirkId[];
  readonly trace: GeneticsGenerationTrace;
}
