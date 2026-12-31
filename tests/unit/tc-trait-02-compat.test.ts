/**
 * TC-TRAIT-02 特徵發掘的存檔相容（Master PRD v2.1.42 §3.3）。時鐘固定 UTC+8。
 */
import { describe, expect, it } from 'vitest';
import type { GameState, PetState } from '../../packages/contracts/src/index';
import {
  backfillTraitDays,
  createGameEngine,
  createSeededRandom,
  deriveFeedingTraits,
  deserializeAndMigrateGameState,
  isValidGameState,
  serializeGameState,
} from '../../packages/game-core/src/index';
import { BUILT_IN_DEFAULT_CONFIG as config } from '../../packages/config-loader/src/defaults';
import { SAVE_T0, SAVE_TZ, makeGameState } from '../../packages/game-core/test/save-helpers';

/** SAVE_T0 的本地日期與前 2 日。 */
const DATES = ['2026-11-28', '2026-11-29', '2026-11-30'];

function saveOf(pet: Partial<PetState> = {}): GameState {
  const base = makeGameState();
  return { ...base, pet: { ...base.pet, quirks: [], ...pet } };
}
const engineOf = (initialState: GameState) =>
  createGameEngine({
    clock: { now: () => SAVE_T0, getTimezoneOffsetMinutes: () => SAVE_TZ },
    rng: createSeededRandom('compat'),
    config,
    initialState,
  });

describe('沒有 traitDays 的既有存檔', () => {
  const personality = { affection: 60, curiosity: 80, laziness: 80, tsundere: 10 };

  it('可載入；食性與原命名畫面的前 2 項個性補成 3 個日期，其餘從零開始', () => {
    const { pet } = saveOf({ selfFeedingStats: { meals: 3, drinks: 2 } });
    expect(pet.traitDays).toBeUndefined();
    expect(backfillTraitDays(pet, personality, SAVE_TZ).traitDays).toEqual({ curiosity: DATES, laziness: DATES, appetite: DATES });
  });

  it('第 2 項個性為 0 時不補（原命名畫面不顯示）', () => {
    const only = { affection: 60, curiosity: 0, laziness: 0, tsundere: 0 };
    expect(backfillTraitDays(saveOf().pet, only, SAVE_TZ).traitDays).toEqual({ affection: DATES });
  });

  it('已揭露的食性與小怪癖載入後維持，且不發揭露事件；存讀檔後一致', () => {
    const { state } = deserializeAndMigrateGameState(
      JSON.stringify(saveOf({ selfFeedingStats: { meals: 3, drinks: 4 }, quirks: ['sun_bather'], discoveredQuirks: ['sun_bather'] })),
    );
    const engine = engineOf(state);
    const vm = engine.getViewModel();
    expect(vm.revealedFeedingTraits).toEqual(deriveFeedingTraits(state.pet.genetics.seed));
    expect(vm.revealedTraits).toEqual(expect.arrayContaining(['appetite', 'thirst']));
    expect(vm.revealedTraits).toHaveLength(4);
    expect(engine.getState().pet.discoveredQuirks).toEqual(['sun_bather']);
    expect(engine.advanceTo(SAVE_T0 + 1).events.some((e) => e.type === 'TraitRevealed')).toBe(false);
    const saved = engine.getState();
    expect(saved.schemaVersion).toBe(2);
    expect(deserializeAndMigrateGameState(serializeGameState(saved)).state).toEqual(saved);
  });

  it('只補記 1 次：已有 traitDays（含空物件）不再補', () => {
    const { pet } = saveOf({ traitDays: {}, selfFeedingStats: { meals: 9, drinks: 9 } });
    expect(backfillTraitDays(pet, personality, SAVE_TZ)).toBe(pet);
    expect(engineOf(saveOf({ traitDays: {} })).getViewModel().revealedTraits).toHaveLength(1);
  });

  it('replaceState 同樣補記', () => {
    for (const keepBehaviorRuntime of [false, true]) {
      const engine = engineOf(saveOf({ traitDays: {} }));
      engine.replaceState(saveOf({ selfFeedingStats: { meals: 3, drinks: 0 } }), { keepBehaviorRuntime });
      expect(engine.getViewModel().revealedTraits).toContain('appetite');
    }
  });
});

it.each(['cursor_hunter', 'treat_lover', 'shy_observer'] as const)('%s 沒有對應行為，不揭露', (quirk) => {
  const engine = engineOf(saveOf({ quirks: [quirk], discoveredQuirks: [] }));
  for (let hour = 1; hour <= 48; hour += 1) {
    const at = SAVE_T0 + hour * 3_600_000;
    const { events } = engine.dispatch({ type: 'PetCat', timestamp: at });
    const revealed = events.flatMap((e) => (e.type === 'TraitRevealed' ? [e.trait] : []));
    expect(revealed).not.toContain(quirk);
  }
  expect(engine.getState().pet.discoveredQuirks).toEqual([]);
});

it.each([
  ['未知特徵', { brave: ['2026-12-01'] }],
  ['超過 3 個日期', { laziness: ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'] }],
  ['日期重複', { laziness: ['2026-12-01', '2026-12-01'] }],
  ['日期格式錯誤', { laziness: ['12/01'] }],
])('traitDays 不合法：%s', (_, traitDays) => {
  expect(isValidGameState(saveOf({ traitDays: traitDays as never }))).toBe(false);
});
