/**
 * CORE-SIM 執行期資料來源（SHINUAN-ADOPT-LIVE-01／#212，設計草案 §2.2；PO 裁定 D2-Q3、D4）。
 *
 * 每次呼叫直接使用 game-core 公開匯出：配對預覽＝`calculatePairingPreviewProbability`＋代表花色
 * `calculatePairingTopCoats`（#232 D2；兩者一併依配對快取）、
 * 一胎＝`generateLitterFromParents`。本檔不含任何自製基因、胎數或遺傳公式；
 * 暫代警告由注入的 `collectWarnings` 提供（F-5：只轉述，不過濾、不重抽）。
 * 父母清單＝設定檔全部預設父母（D2-Q3：不再只開放一組加菲），配對＝全部公 × 全部母。
 * 不寫存檔、不碰帳號額度、不模擬每日額度（R1 屬 PR-2）。純函式工廠，零平台 I/O。
 */
import type { PresetParentCat, ValidatedGameConfig } from '../../contracts/src/index';
import {
  GeneticsError,
  calculatePairingPreviewProbability,
  calculatePairingTopCoats,
  generateLitterFromParents,
  resolveGeneticsSummaryTags,
} from '../../game-core/src/index';
import { buildParentDisplayAppearance } from './parent-appearance';
import type { CollectWarnings, LitterSeedProvider } from './ports';
import type {
  AdoptionDataSource,
  DataResult,
  KittenView,
  LitterView,
  PairingPreviewView,
  ParentPairView,
  ParentView,
  PlaceholderWarning,
  R1SourceCapabilities,
} from './types';
import type { AdoptionLitter } from '../../contracts/src/index';

export const LIVE_DATA_SOURCE_TAG = 'CORE-SIM' as const;

export interface CreateLiveDataSourceInput {
  /** 已通過 config-loader 驗證、含 `presetParents` 的設定。 */
  readonly config: ValidatedGameConfig;
  readonly collectWarnings: CollectWarnings;
  readonly seedProvider: LitterSeedProvider;
}

/** 執行期資料來源：`listParents` 必定提供。 */
export interface LiveAdoptionDataSource extends AdoptionDataSource {
  readonly dataSource: typeof LIVE_DATA_SOURCE_TAG;
  listParents(): readonly ParentView[];
  /** R1 模式所需能力（#212 PR-2）。 */
  readonly r1: R1SourceCapabilities;
}

function ok<T>(value: T): DataResult<T> {
  return { ok: true, value };
}

function fail<T>(code: 'PARENT_PAIR_NOT_FOUND' | 'DATA_SOURCE_ERROR', message: string): DataResult<T> {
  return { ok: false, error: { code, message } };
}

/** 只有 game-core 的 `GeneticsError` 轉為 `DATA_SOURCE_ERROR`；其他例外原樣拋出。 */
function geneticsFailure<T>(error: unknown): DataResult<T> {
  if (error instanceof GeneticsError) {
    return fail('DATA_SOURCE_ERROR', `game-core rejected the request [${error.code}]: ${error.message}`);
  }
  throw error;
}

/** 與夾具產生器相同：只保留 5 個欄位，順序不變。 */
function copyWarnings(warnings: readonly PlaceholderWarning[]): PlaceholderWarning[] {
  return warnings.map((w) => ({
    code: w.code,
    field: w.field,
    requested: w.requested,
    fallback: w.fallback,
    message: w.message,
  }));
}

export function createLiveDataSource(input: CreateLiveDataSourceInput): LiveAdoptionDataSource {
  const { config, collectWarnings, seedProvider } = input;
  const parents: readonly PresetParentCat[] = config.presetParents?.parents ?? [];
  const fathers = parents.filter((p) => p.gender === 'male');
  const mothers = parents.filter((p) => p.gender === 'female');

  const pairs: readonly ParentPairView[] = Object.freeze(
    fathers.flatMap((father) =>
      mothers.map((mother) => ({
        dataSource: LIVE_DATA_SOURCE_TAG,
        fatherParentId: father.parentId,
        motherParentId: mother.parentId,
      })),
    ),
  );

  const previewCache = new Map<string, PairingPreviewView>();
  let parentViews: readonly ParentView[] | null = null;

  const findPair = (
    fatherParentId: string,
    motherParentId: string,
  ): { father: PresetParentCat; mother: PresetParentCat } | null => {
    const father = fathers.find((p) => p.parentId === fatherParentId);
    const mother = mothers.find((p) => p.parentId === motherParentId);
    return father === undefined || mother === undefined ? null : { father, mother };
  };

  const pairNotFound = <T>(fatherParentId: string, motherParentId: string): DataResult<T> =>
    fail('PARENT_PAIR_NOT_FOUND', `No preset parent pair ${fatherParentId} (male) x ${motherParentId} (female).`);

  return {
    dataSource: LIVE_DATA_SOURCE_TAG,

    listParentPairs: () => pairs,

    listParents(): readonly ParentView[] {
      if (parentViews === null) {
        parentViews = Object.freeze(
          parents.map((parent) => {
            const displayAppearance = buildParentDisplayAppearance(parent);
            return {
              dataSource: LIVE_DATA_SOURCE_TAG,
              parent,
              displayAppearance,
              placeholderWarnings: copyWarnings(collectWarnings(displayAppearance)),
              summaryTags: Object.freeze([...resolveGeneticsSummaryTags(parent.coatGenotype)]),
            };
          }),
        );
      }
      return parentViews;
    },

    getPairingPreview(fatherParentId, motherParentId): DataResult<PairingPreviewView> {
      const pair = findPair(fatherParentId, motherParentId);
      if (pair === null) return pairNotFound(fatherParentId, motherParentId);
      const key = `${fatherParentId}|${motherParentId}`;
      const cached = previewCache.get(key);
      if (cached !== undefined) return ok(cached);
      try {
        const view: PairingPreviewView = {
          dataSource: LIVE_DATA_SOURCE_TAG,
          fatherParentId,
          motherParentId,
          probability: calculatePairingPreviewProbability(pair.father, pair.mother),
          topCoats: calculatePairingTopCoats(pair.father, pair.mother),
        };
        previewCache.set(key, view);
        return ok(view);
      } catch (error) {
        return geneticsFailure(error);
      }
    },

    getLitter(fatherParentId, motherParentId, litterSeed): DataResult<LitterView> {
      const pair = findPair(fatherParentId, motherParentId);
      if (pair === null) return pairNotFound(fatherParentId, motherParentId);
      const seed = litterSeed === undefined ? seedProvider.next() : litterSeed;
      let litter;
      try {
        litter = generateLitterFromParents(config, { father: pair.father, mother: pair.mother, litterSeed: seed });
      } catch (error) {
        return geneticsFailure(error);
      }
      const kittens: KittenView[] = litter.kittens.map((kitten) => ({
        dataSource: LIVE_DATA_SOURCE_TAG,
        kitten,
        placeholderWarnings: copyWarnings(collectWarnings(kitten.genetics.appearance)),
      }));
      return ok({
        dataSource: LIVE_DATA_SOURCE_TAG,
        litterSeed: litter.litterSeed,
        litterSize: litter.litterSize,
        fatherParentId: litter.fatherParentId,
        motherParentId: litter.motherParentId,
        kittens,
      });
    },

    r1: Object.freeze({
      config,
      findParentPair: (fatherParentId: string, motherParentId: string) => findPair(fatherParentId, motherParentId),
      nextLitterSeed: () => seedProvider.next(),
      buildLitterView(litter: AdoptionLitter): LitterView {
        return {
          dataSource: LIVE_DATA_SOURCE_TAG,
          litterSeed: litter.litterSeed,
          litterSize: litter.litterSize,
          fatherParentId: litter.fatherParentId,
          motherParentId: litter.motherParentId,
          kittens: litter.kittens.map((kitten) => ({
            dataSource: LIVE_DATA_SOURCE_TAG,
            kitten,
            placeholderWarnings: copyWarnings(collectWarnings(kitten.genetics.appearance)),
          })),
        };
      },
    }),
  };
}
