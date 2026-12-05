/**
 * FIXTURE-CORE 建構器（E4）：呼叫 game-core 公開匯出，為固定 20 組 seed 產生配對預覽與一胎資料。
 * 不含任何自製基因、胎數或遺傳公式；暫代警告由注入之 `collectWarnings` 提供（實際為 cat-compositor 輸出），
 * 不過濾、不重抽 seed（F-5）。本檔不讀檔、不碰平台 API，可於單元測試以修改後的設定注入驗證過期偵測。
 */
import type { PresetParentCat, ValidatedGameConfig } from '../../../contracts/src/index';
import {
  PRNG_ALGORITHM_VERSION,
  calculatePairingPreviewProbability,
  generateLitterFromParents,
} from '../../../game-core/src/index';
import { stableStringify } from '../stable-json';
import {
  FIXTURE_SCHEMA_VERSION,
  type FixtureCore,
  type FixtureEntry,
  type KittenWarnings,
  type PlaceholderWarning,
} from '../types';

/** F-2：第一版只開放一對加菲（奶油加菲公 × 玳瑁加菲母）。 */
export const FIXTURE_FATHER_PARENT_ID = 'sys-exotic-m-cream-tabby' as const;
export const FIXTURE_MOTHER_PARENT_ID = 'sys-exotic-f-tortoiseshell' as const;
export const FIXTURE_SEED_PREFIX = 'vs-core-' as const;
export const FIXTURE_SEED_COUNT = 20 as const;
export const FIXTURE_ID = 'fixture-core.v1' as const;
export const FIXTURE_TASK_ID = 'SHINUAN-VS-CORE-01' as const;
/** 產生工具版本（工具輸出格式或收集方式改變時遞增）。 */
export const FIXTURE_TOOL_VERSION = 'adoption-flow-fixture-tool-1.0.0' as const;

/** 由外觀取得暫代警告之函式（實際由 cat-compositor `composeCatParts(...).warnings` 提供）。 */
export type CollectWarnings = (appearance: FixtureEntryKittenAppearance) => readonly PlaceholderWarning[];
export type FixtureEntryKittenAppearance = FixtureEntry['litter']['kittens'][number]['genetics']['appearance'];

export interface BuildFixtureCoreInput {
  readonly config: ValidatedGameConfig;
  /** `content/genetics/*.json` 之 SHA-256（鍵為檔名）。 */
  readonly configSha256: Readonly<Record<string, string>>;
  readonly collectWarnings: CollectWarnings;
}

export function fixtureSeeds(): readonly string[] {
  return Array.from({ length: FIXTURE_SEED_COUNT }, (_, i) => `${FIXTURE_SEED_PREFIX}${String(i + 1).padStart(3, '0')}`);
}

function findParent(config: ValidatedGameConfig, parentId: string): PresetParentCat {
  const parent = config.presetParents?.parents.find((p) => p.parentId === parentId);
  if (parent === undefined) throw new Error(`FIXTURE-CORE: preset parent ${parentId} is not found in the loaded config.`);
  return parent;
}

export function buildFixtureCore(input: BuildFixtureCoreInput): FixtureCore {
  const father = findParent(input.config, FIXTURE_FATHER_PARENT_ID);
  const mother = findParent(input.config, FIXTURE_MOTHER_PARENT_ID);
  const pairingPreview = calculatePairingPreviewProbability(father, mother);
  const entries: FixtureEntry[] = fixtureSeeds().map((seed) => {
    const litter = generateLitterFromParents(input.config, { father, mother, litterSeed: seed });
    const kittenWarnings: KittenWarnings[] = litter.kittens.map((kitten) => ({
      kittenId: kitten.kittenId,
      warnings: input.collectWarnings(kitten.genetics.appearance).map((w) => ({
        code: w.code,
        field: w.field,
        requested: w.requested,
        fallback: w.fallback,
        message: w.message,
      })),
    }));
    return {
      seed,
      fatherParentId: FIXTURE_FATHER_PARENT_ID,
      motherParentId: FIXTURE_MOTHER_PARENT_ID,
      pairingPreview,
      litter,
      kittenWarnings,
    };
  });
  return {
    schemaVersion: FIXTURE_SCHEMA_VERSION,
    dataSource: 'FIXTURE-CORE',
    metadata: {
      fixtureId: FIXTURE_ID,
      taskId: FIXTURE_TASK_ID,
      prngAlgorithmVersion: PRNG_ALGORITHM_VERSION,
      toolVersion: FIXTURE_TOOL_VERSION,
      configSha256: { ...input.configSha256 },
      seedPrefix: FIXTURE_SEED_PREFIX,
      seedCount: FIXTURE_SEED_COUNT,
    },
    entries,
  };
}

/** 固定排序 JSON 文字（逐位元可重現；與已提交檔案比對之唯一格式）。 */
export function renderFixtureCoreText(input: BuildFixtureCoreInput): string {
  return stableStringify(buildFixtureCore(input));
}
