/**
 * FIXTURE-CORE 資料來源（E7）：自已驗證之夾具提供配對預覽與一胎資料。
 * 不實作任何遺傳、胎數或領養規則，只轉述夾具內容；每筆輸出皆帶 `dataSource`。
 * 不寫存檔、不碰帳號額度、不模擬每日額度（E3）。
 */
import { formatSchemaIssues, parseFixtureCore } from './schema';
import type {
  AdoptionDataSource,
  DataResult,
  FixtureCore,
  FixtureEntry,
  KittenView,
  LitterView,
  PairingPreviewView,
  ParentPairView,
} from './types';

function ok<T>(value: T): DataResult<T> {
  return { ok: true, value };
}

function fail<T>(code: 'PARENT_PAIR_NOT_FOUND' | 'LITTER_SEED_NOT_FOUND' | 'NO_LITTER_AVAILABLE', message: string): DataResult<T> {
  return { ok: false, error: { code, message } };
}

/** 夾具不承載代表花色（#232 D2）：一律回傳同一個空凍結陣列，既有夾具 JSON 與 Schema 不變。 */
const EMPTY_TOP_COATS: PairingPreviewView['topCoats'] = Object.freeze([]);

function toLitterView(fixture: FixtureCore, entry: FixtureEntry): LitterView {
  const kittens: KittenView[] = entry.litter.kittens.map((kitten, index) => ({
    dataSource: fixture.dataSource,
    kitten,
    placeholderWarnings: entry.kittenWarnings[index]?.warnings ?? [],
  }));
  return {
    dataSource: fixture.dataSource,
    litterSeed: entry.litter.litterSeed,
    litterSize: entry.litter.litterSize,
    fatherParentId: entry.fatherParentId,
    motherParentId: entry.motherParentId,
    kittens,
  };
}

/** 以已通過 Schema 驗證之夾具建立資料來源。 */
export function createFixtureDataSource(fixture: FixtureCore): AdoptionDataSource {
  const pairs: ParentPairView[] = [];
  const seenPairs = new Set<string>();
  for (const entry of fixture.entries) {
    const key = `${entry.fatherParentId}|${entry.motherParentId}`;
    if (!seenPairs.has(key)) {
      seenPairs.add(key);
      pairs.push({ dataSource: fixture.dataSource, fatherParentId: entry.fatherParentId, motherParentId: entry.motherParentId });
    }
  }
  const entriesOf = (father: string, mother: string): FixtureEntry[] =>
    fixture.entries.filter((e) => e.fatherParentId === father && e.motherParentId === mother);

  return {
    dataSource: fixture.dataSource,
    listParentPairs: () => pairs,
    getPairingPreview(father, mother): DataResult<PairingPreviewView> {
      const first = entriesOf(father, mother)[0];
      if (first === undefined) return fail('PARENT_PAIR_NOT_FOUND', `No fixture data for pair ${father} x ${mother}.`);
      return ok({
        dataSource: fixture.dataSource,
        fatherParentId: first.fatherParentId,
        motherParentId: first.motherParentId,
        probability: first.pairingPreview,
        topCoats: EMPTY_TOP_COATS,
      });
    },
    getLitter(father, mother, litterSeed): DataResult<LitterView> {
      const candidates = entriesOf(father, mother);
      if (candidates.length === 0) return fail('PARENT_PAIR_NOT_FOUND', `No fixture data for pair ${father} x ${mother}.`);
      if (litterSeed === undefined) {
        const first = candidates[0];
        return first === undefined ? fail('NO_LITTER_AVAILABLE', 'No litter available.') : ok(toLitterView(fixture, first));
      }
      const found = candidates.find((e) => e.seed === litterSeed);
      return found === undefined
        ? fail('LITTER_SEED_NOT_FOUND', `Seed ${litterSeed} is not in the fixture for this pair.`)
        : ok(toLitterView(fixture, found));
    },
  };
}

/** 載入未知 JSON（已解析物件）：先 Schema 驗證，失敗時以明確錯誤訊息拋出（載入階段，非流程動作）。 */
export function loadFixtureCoreDataSource(input: unknown): AdoptionDataSource {
  const parsed = parseFixtureCore(input);
  if (!parsed.ok) throw new Error(`FIXTURE-CORE schema validation failed:\n${formatSchemaIssues(parsed.issues)}`);
  return createFixtureDataSource(parsed.fixture);
}
