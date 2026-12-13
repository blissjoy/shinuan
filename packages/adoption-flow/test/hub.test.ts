/**
 * SHINUAN-ADOPT-HUB-01（#232）PR-1：中控台進場能力與前 3 代表花色預覽整合測試（PO 裁定 D2～D4、D8、D9）。
 */
import { beforeAll, describe, expect, it } from 'vitest';
import type { PresetParentCat, ValidatedGameConfig } from '../../contracts/src/index';
import { calculatePairingTopCoats, resolveCoatColorFamily } from '../../game-core/src/index';
import {
  createFixtureDataSource,
  createInitialFlowState,
  createLiveDataSource,
  dispatchFlowAction,
  parseSessionRecord,
  resolveHubEntryState,
  selectDefaultRecommendedPair,
  serializeSessionRecord,
  type AdoptionDataSource,
  type ClockSample,
  type FlowAction,
  type FlowResult,
  type FlowState,
  type ParentPairView,
} from '../src/index';
import { loadGeneticsConfig } from '../src/node/generate';
import { readFixtureJson } from './support';

const HEAVY_TIMEOUT = 120_000;
/** 2026-12-12T04:00:00Z（台北 12:00）。 */
const T0 = 1_797_048_000_000;
const E0 = 5_000_000;
const DAY = 86_400_000;

function clock(wallMs: number, elapsedMs = E0 + (wallMs - T0)): ClockSample {
  return { wallMs, timezoneOffsetMinutes: 480, monotonic: { bootId: 'boot-1', elapsedMs } };
}

let config: ValidatedGameConfig;
let parents: PresetParentCat[];
let fatherA: string;
let motherA: string;

beforeAll(async () => {
  config = await loadGeneticsConfig();
  parents = [...(config.presetParents?.parents ?? [])] as PresetParentCat[];
  fatherA = parents.find((p) => p.gender === 'male')!.parentId;
  motherA = parents.find((p) => p.gender === 'female')!.parentId;
}, HEAVY_TIMEOUT);

function makeSource(): AdoptionDataSource {
  let calls = 0;
  return createLiveDataSource({
    config,
    collectWarnings: () => [],
    seedProvider: {
      next(): string {
        calls += 1;
        return `hub-seed-${calls}`;
      },
    },
  });
}

function ok(result: FlowResult): FlowState {
  if (!result.ok) throw new Error(`expected ok, got ${result.error.code}: ${result.error.message}`);
  return result.state;
}

function act(source: AdoptionDataSource, state: FlowState, action: Record<string, unknown>): FlowResult {
  return dispatchFlowAction(source, state, action as unknown as FlowAction);
}

function startR1(source: AdoptionDataSource, sample = clock(T0)): FlowState {
  return createInitialFlowState(source, { record: null, clock: sample, testToolsAllowed: true });
}

/** 同日生出 n 胎（1～3），停在 LITTER_RESULT。 */
function litters(source: AdoptionDataSource, n: number, base: FlowState = startR1(source)): FlowState {
  const selected = ok(act(source, base, { type: 'SELECT_PARENTS', fatherParentId: fatherA, motherParentId: motherA }));
  let state = ok(act(source, selected, { type: 'CONFIRM_PAIRING', clock: clock(T0 + 1000) }));
  for (let i = 2; i <= n; i += 1) {
    state = ok(act(source, state, { type: 'REDRAW', clock: clock(T0 + i * 1000), confirmAbandon: true }));
  }
  return state;
}

/** 模擬重開 App：序列化 → 解析 → 以新來源建立初始狀態（停在 SELECT_PARENTS）。 */
function reopen(state: FlowState, sample: ClockSample): { source: AdoptionDataSource; state: FlowState } {
  const parsed = parseSessionRecord(serializeSessionRecord(state.session!.record), { testToolsAllowed: true });
  if (!parsed.ok) throw new Error('parse failed');
  const source = makeSource();
  return { source, state: createInitialFlowState(source, { record: parsed.record, clock: sample, testToolsAllowed: true }) };
}

describe('PairingPreviewView.topCoats（D2、D9）', () => {
  it('CORE-SIM：與 calculatePairingTopCoats 深層相等、1～3 筆，同配對重查回傳同一快取物件', () => {
    const source = makeSource();
    const pair = source.listParentPairs()[0]!;
    const first = source.getPairingPreview(pair.fatherParentId, pair.motherParentId);
    const again = source.getPairingPreview(pair.fatherParentId, pair.motherParentId);
    if (!first.ok || !again.ok) throw new Error('preview failed');
    const father = parents.find((p) => p.parentId === pair.fatherParentId)!;
    const mother = parents.find((p) => p.parentId === pair.motherParentId)!;
    expect(first.value.topCoats).toEqual(calculatePairingTopCoats(father, mother));
    expect(first.value.topCoats.length).toBeGreaterThanOrEqual(1);
    expect(first.value.topCoats.length).toBeLessThanOrEqual(3);
    expect(again.value.topCoats).toBe(first.value.topCoats);
  }, HEAVY_TIMEOUT);

  it('FIXTURE：topCoats 為凍結空陣列', () => {
    const source = createFixtureDataSource(readFixtureJson());
    const pair = source.listParentPairs()[0]!;
    const preview = source.getPairingPreview(pair.fatherParentId, pair.motherParentId);
    if (!preview.ok) throw new Error('preview failed');
    expect(preview.value.topCoats).toEqual([]);
    expect(Object.isFrozen(preview.value.topCoats)).toBe(true);
  });
});

describe('selectDefaultRecommendedPair（D3）', () => {
  function pairView(fatherParentId: string, motherParentId: string): ParentPairView {
    return { fatherParentId, motherParentId } as unknown as ParentPairView;
  }

  it('空清單 → null；未提供父母資料 → pairs[0]', () => {
    expect(selectDefaultRecommendedPair([])).toBeNull();
    const pairs = [pairView('a', 'b'), pairView('c', 'd')];
    expect(selectDefaultRecommendedPair(pairs)).toBe(pairs[0]);
  });

  it('優先「奶油加菲 × 玳瑁加菲」，否則第一組雙方皆加菲，否則 pairs[0]', () => {
    const exotic = parents.filter((p) => p.breedId === 'exotic');
    const creamF = exotic.find((p) => p.gender === 'male' && resolveCoatColorFamily(p.coatGenotype) === 'cream');
    const tortM = exotic.find((p) => p.gender === 'female' && resolveCoatColorFamily(p.coatGenotype) === 'tortoiseshell');
    const otherExoticF = exotic.find((p) => p.gender === 'male' && p !== creamF);
    const nonExoticF = parents.find((p) => p.gender === 'male' && p.breedId !== 'exotic')!;
    const nonExoticM = parents.find((p) => p.gender === 'female' && p.breedId !== 'exotic')!;
    expect(creamF).toBeDefined();
    expect(tortM).toBeDefined();
    expect(otherExoticF).toBeDefined();

    const plain = pairView(nonExoticF.parentId, nonExoticM.parentId);
    const exoticOnly = pairView(otherExoticF!.parentId, tortM!.parentId);
    const target = pairView(creamF!.parentId, tortM!.parentId);
    expect(selectDefaultRecommendedPair([plain, exoticOnly, target], parents)).toBe(target);
    expect(selectDefaultRecommendedPair([plain, exoticOnly], parents)).toBe(exoticOnly);
    expect(selectDefaultRecommendedPair([plain], parents)).toBe(plain);
    const missing = pairView('missing-f', 'missing-m');
    expect(selectDefaultRecommendedPair([missing, plain], parents)).toBe(missing);
    expect(selectDefaultRecommendedPair([missing, exoticOnly], parents)).toBe(exoticOnly);
  });

  it('真實 config 配對清單 → 選出奶油加菲 × 玳瑁加菲', () => {
    const source = makeSource();
    const pair = selectDefaultRecommendedPair(source.listParentPairs(), parents)!;
    const father = parents.find((p) => p.parentId === pair.fatherParentId)!;
    const mother = parents.find((p) => p.parentId === pair.motherParentId)!;
    expect([father.breedId, mother.breedId]).toEqual(['exotic', 'exotic']);
    expect(resolveCoatColorFamily(father.coatGenotype)).toBe('cream');
    expect(resolveCoatColorFamily(mother.coatGenotype)).toBe('tortoiseshell');
  }, HEAVY_TIMEOUT);
});

describe('resolveHubEntryState（D4、D8）', () => {
  it('未啟用 R1：以預設推薦配對預載並停在 CONFIRM_PAIRING（含 topCoats）', () => {
    const source = makeSource();
    const state = createInitialFlowState(source);
    const entered = resolveHubEntryState(source, state);
    const expected = selectDefaultRecommendedPair(source.listParentPairs(), parents)!;
    expect(entered.step).toBe('CONFIRM_PAIRING');
    expect(entered.parents).toEqual({ fatherParentId: expected.fatherParentId, motherParentId: expected.motherParentId });
    expect(entered.pairingPreview?.topCoats.length).toBeGreaterThanOrEqual(1);
    expect(state.step).toBe('SELECT_PARENTS');
  }, HEAVY_TIMEOUT);

  it('R1 第 1／2／3 胎未領養後重開 → 皆直導 LITTER_RESULT，且為原待領養胎（不重抽、不扣次數）', () => {
    for (const n of [1, 2, 3]) {
      const last = litters(makeSource(), n);
      const { source, state } = reopen(last, clock(T0 + 60_000));
      const entered = resolveHubEntryState(source, state, clock(T0 + 60_000));
      expect(entered.step, `第 ${n} 胎`).toBe('LITTER_RESULT');
      expect(entered.parents).toEqual({ fatherParentId: fatherA, motherParentId: motherA });
      expect(entered.viewedKittenId).toBeNull();
      expect(entered.litter?.kittens.map((k) => k.kitten.kittenId)).toEqual(last.litter?.kittens.map((k) => k.kitten.kittenId));
      expect(entered.session?.record).toEqual(state.session?.record);
    }
  }, HEAVY_TIMEOUT);

  it('由 CONFIRM_PAIRING 步驟進入、有待領養胎 → 同樣直導 LITTER_RESULT', () => {
    const { source, state } = reopen(litters(makeSource(), 1), clock(T0 + 60_000));
    const confirm: FlowState = { ...state, step: 'CONFIRM_PAIRING' };
    expect(resolveHubEntryState(source, confirm, clock(T0 + 60_000)).step).toBe('LITTER_RESULT');
  }, HEAVY_TIMEOUT);

  it('跨日重開且有未領養胎（第 1／2／3 胎）→ 仍直導 LITTER_RESULT（D8-rev）', () => {
    for (const n of [1, 2, 3]) {
      const { source, state } = reopen(litters(makeSource(), n), clock(T0 + DAY));
      const entered = resolveHubEntryState(source, state, clock(T0 + DAY));
      expect(entered.step, `第 ${n} 胎`).toBe('LITTER_RESULT');
      expect(entered.session?.record).toEqual(state.session?.record);
    }
  }, HEAVY_TIMEOUT);

  it('跨日且無待領養胎 → 不直導，預載推薦配對停在 CONFIRM_PAIRING', () => {
    const source = makeSource();
    const state = startR1(source);
    expect(state.session?.record.activePendingLitter).toBeNull();
    const entered = resolveHubEntryState(source, state, clock(T0 + DAY));
    const expected = selectDefaultRecommendedPair(source.listParentPairs(), parents)!;
    expect(entered.step).toBe('CONFIRM_PAIRING');
    expect(entered.parents).toEqual({ fatherParentId: expected.fatherParentId, motherParentId: expected.motherParentId });
  }, HEAVY_TIMEOUT);

  it('測試模式下有待領養胎重開 → 不直導', () => {
    const source0 = makeSource();
    const testOn = ok(act(source0, startR1(source0), { type: 'SET_TEST_MODE', enabled: true, clock: clock(T0 + 500) }));
    const { source, state } = reopen(litters(source0, 3, testOn), clock(T0 + 60_000));
    expect(state.session?.record.testMode).toBe(true);
    expect(resolveHubEntryState(source, state, clock(T0 + 60_000)).step).toBe('CONFIRM_PAIRING');
  }, HEAVY_TIMEOUT);

  it('R1 啟用但 clock 缺失／無效／回撥 → 回傳原 state，不丟例外', () => {
    for (const n of [1, 3]) {
      const { source, state } = reopen(litters(makeSource(), n), clock(T0 + 60_000));
      expect(resolveHubEntryState(source, state)).toBe(state);
      expect(resolveHubEntryState(source, state, { wallMs: Number.NaN, timezoneOffsetMinutes: 480, monotonic: null })).toBe(state);
      expect(resolveHubEntryState(source, state, clock(T0 - DAY))).toBe(state);
    }
  }, HEAVY_TIMEOUT);

  it('後段步驟（LITTER_RESULT／VIEW_KITTEN／NAMING／ADOPTED）→ 原樣回傳，不重建、不預載', () => {
    const source = makeSource();
    const third = litters(source, 3);
    expect(resolveHubEntryState(source, third, clock(T0 + 60_000))).toBe(third);
    for (const step of ['VIEW_KITTEN', 'NAMING', 'ADOPTED'] as const) {
      const later: FlowState = { ...third, step };
      expect(resolveHubEntryState(source, later, clock(T0 + 60_000)), step).toBe(later);
      expect(resolveHubEntryState(source, later), step).toBe(later);
    }
  }, HEAVY_TIMEOUT);
});
