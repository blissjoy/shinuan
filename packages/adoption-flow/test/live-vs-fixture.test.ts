// SHINUAN-ADOPT-LIVE-01（#212）｜CORE-SIM 與 FIXTURE-CORE 等價測試（AC-1；設計草案 §7 F-A）。
// 夾具 20 個 seed：live 的 getLitter／getPairingPreview 與 createFixtureDataSource 輸出，除 dataSource 外全部欄位深度相等
// （含 kittens[].kitten 與 placeholderWarnings）。live 的暫代警告由 cat-compositor 預測器提供，
// 可用圖層 key 取自與夾具產生器相同的母片目錄（只列檔名，不解碼像素）。
import { basename, extname, join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import type { PresetParentCat, ValidatedGameConfig } from '../../contracts/src/index';
import { calculatePairingTopCoats } from '../../game-core/src/index';
import { predictCompositorWarnings } from '../../cat-compositor/src/index';
import { listCompositorAssetFiles } from '../../cat-compositor/src/node';
import {
  createFixtureDataSource,
  createLiveDataSource,
  parseFixtureCore,
  type AdoptionDataSource,
  type CollectWarnings,
  type FixtureCore,
} from '../src/index';
import { REPO_ROOT, loadGeneticsConfig } from '../src/node/generate';
import { readFixtureJson } from './support';

const HEAVY_TIMEOUT = 120_000;

/**
 * 母片目錄：與 `packages/adoption-flow/src/node/generate.ts` 的 `ASSET_DIRS` 相同的兩個目錄
 * （exotic_flat_face＋shared_variants）。`generate.ts` 未匯出該常數且本 PR 不修改它，故在此另行宣告。
 */
const ASSET_DIRS = [
  join(REPO_ROOT, 'assets', 'cats', 'exotic_flat_face'),
  join(REPO_ROOT, 'assets', 'cats', 'shared_variants'),
];

function availableLayerKeys(): Set<string> {
  const keys = new Set<string>();
  for (const dir of ASSET_DIRS) for (const f of listCompositorAssetFiles(dir)) keys.add(basename(f, extname(f)));
  return keys;
}

/** 遞迴移除 dataSource 欄位（AC-1：只排除此欄位）。 */
function withoutDataSource(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutDataSource);
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) if (k !== 'dataSource') out[k] = withoutDataSource(v);
    return out;
  }
  return value;
}

/** 僅排除 dataSource 與頂層 topCoats（D10-1；其餘欄位維持深度相等）。 */
function withoutTopCoats(value: unknown): unknown {
  const stripped = withoutDataSource(value) as Record<string, unknown>;
  const { topCoats: _omitted, ...rest } = stripped;
  return rest;
}

let config: ValidatedGameConfig;
let fixture: FixtureCore;
let fixtureSource: AdoptionDataSource;
let collectWarnings: CollectWarnings;
let parentsById: Map<string, PresetParentCat>;

beforeAll(async () => {
  config = await loadGeneticsConfig();
  const parsed = parseFixtureCore(readFixtureJson());
  if (!parsed.ok) throw new Error('fixture-core.v1.json failed schema validation');
  fixture = parsed.fixture;
  fixtureSource = createFixtureDataSource(fixture);
  parentsById = new Map((config.presetParents?.parents ?? []).map((p) => [p.parentId, p as PresetParentCat]));
  const keys = availableLayerKeys();
  collectWarnings = (appearance) => predictCompositorWarnings(appearance, keys);
}, HEAVY_TIMEOUT);

function makeLive(): AdoptionDataSource {
  return createLiveDataSource({
    config,
    collectWarnings,
    seedProvider: {
      next: () => {
        throw new Error('seedProvider must not be called when litterSeed is given');
      },
    },
  });
}

describe('CORE-SIM 與 FIXTURE-CORE 等價（AC-1）', () => {
  it('夾具 20 個 seed：getLitter 除 dataSource 外全部欄位深度相等（含 kitten 與 placeholderWarnings）', () => {
    const live = makeLive();
    expect(fixture.entries).toHaveLength(20);
    let warningCount = 0;
    for (const entry of fixture.entries) {
      const expected = fixtureSource.getLitter(entry.fatherParentId, entry.motherParentId, entry.seed);
      const actual = live.getLitter(entry.fatherParentId, entry.motherParentId, entry.seed);
      expect(expected.ok, entry.seed).toBe(true);
      expect(actual.ok, entry.seed).toBe(true);
      if (!expected.ok || !actual.ok) continue;
      expect(actual.value.dataSource).toBe('CORE-SIM');
      expect(expected.value.dataSource).toBe('FIXTURE-CORE');
      expect(withoutDataSource(actual.value), entry.seed).toEqual(withoutDataSource(expected.value));
      warningCount += actual.value.kittens.reduce((n, k) => n + k.placeholderWarnings.length, 0);
    }
    // 夾具含暫代警告，確認比較的不是兩邊都空
    const fixtureWarningCount = fixture.entries.reduce(
      (n, e) => n + e.kittenWarnings.reduce((m, k) => m + k.warnings.length, 0),
      0,
    );
    expect(warningCount).toBe(fixtureWarningCount);
  });

  it('夾具配對：getPairingPreview 除 dataSource、topCoats 外深度相等；topCoats 另行斷言（D10-1）', () => {
    const live = makeLive();
    const seen = new Set<string>();
    for (const entry of fixture.entries) {
      const key = `${entry.fatherParentId}|${entry.motherParentId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const expected = fixtureSource.getPairingPreview(entry.fatherParentId, entry.motherParentId);
      const actual = live.getPairingPreview(entry.fatherParentId, entry.motherParentId);
      expect(expected.ok && actual.ok).toBe(true);
      if (!expected.ok || !actual.ok) continue;
      expect(actual.value.dataSource).toBe('CORE-SIM');
      expect(withoutTopCoats(actual.value)).toEqual(withoutTopCoats(expected.value));
      expect(expected.value.topCoats).toEqual([]);
      expect(Object.isFrozen(expected.value.topCoats)).toBe(true);
      const father = parentsById.get(entry.fatherParentId)!;
      const mother = parentsById.get(entry.motherParentId)!;
      expect(actual.value.topCoats).toEqual(calculatePairingTopCoats(father, mother));
    }
    expect(seen.size).toBeGreaterThan(0);
  });

  it('負向：不同 seed 不相等（確認比較具鑑別力）', () => {
    const live = makeLive();
    const a = fixture.entries[0]!;
    const b = fixture.entries[1]!;
    const expected = fixtureSource.getLitter(a.fatherParentId, a.motherParentId, a.seed);
    const actual = live.getLitter(a.fatherParentId, a.motherParentId, b.seed);
    expect(expected.ok && actual.ok).toBe(true);
    if (expected.ok && actual.ok) expect(withoutDataSource(actual.value)).not.toEqual(withoutDataSource(expected.value));
  });
});
