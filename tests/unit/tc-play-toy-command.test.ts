/**
 * `PlayToy` 登錄與「在家醒著」的判定（SHINUAN-HOME-LIFE-01 §3 既有規則；在外與睡著的規則不在本檔）。
 */
import { describe, expect, it } from 'vitest';
import type { GameCommand, GameEvent } from '../../packages/contracts/src/index';
import { createGameEngine, createSeededRandom, rollToyJoin, type GameEngine } from '../../packages/game-core/src/index';
import { BUILT_IN_DEFAULT_CONFIG as config } from '../../packages/config-loader/src/defaults';
import { SAVE_TZ, makeGameState } from '../../packages/game-core/test/save-helpers';

const TZ = SAVE_TZ;
const NOON = Date.UTC(2026, 11, 1, 12) - TZ * 60_000;

function engineOf(): GameEngine {
  const base = makeGameState();
  return createGameEngine({
    clock: { now: () => NOON, getTimezoneOffsetMinutes: () => TZ },
    rng: createSeededRandom('toy'),
    config,
    initialState: { ...base, pet: { ...base.pet, lastSimulatedAt: NOON, needs: { hunger: 90, hydration: 90, mood: 60 } } },
  });
}
/** 自正午起，第一個判定結果為 `joined` 的時間點。 */
function timeOf(joined: boolean): number {
  for (let t = NOON; t < NOON + 10_000; t += 1) {
    const engine = engineOf();
    engine.advanceTo(t);
    if (rollToyJoin(engine.getState().pet, t) === joined) return t;
  }
  throw new Error('not found');
}
const toy = (timestamp: number): GameCommand => ({ type: 'PlayToy', timestamp, location: 'home' });
const without = (events: readonly GameEvent[], ...types: readonly string[]) => events.filter((e) => !types.includes(e.type));

describe('PlayToy', () => {
  it('答應：結果與 PlayWithPet 相同，另有 1 筆 ToyThrown', () => {
    const t = timeOf(true);
    const a = engineOf();
    const b = engineOf();
    const thrown = a.dispatch(toy(t));
    const played = b.dispatch({ type: 'PlayWithPet', timestamp: t });
    expect(thrown.events.filter((e) => e.type === 'ToyThrown')).toEqual([
      { type: 'ToyThrown', timestamp: t, situation: 'awake', joined: true },
    ]);
    expect(a.getState()).toEqual(b.getState());
    expect(a.getState().pet.needs.mood).toBeGreaterThan(60);
    expect(a.getLastDecision()).toEqual(b.getLastDecision());
    expect(without(thrown.events, 'ToyThrown')).toEqual(played.events);
    expect(thrown.outcomes[0]).toMatchObject({ status: 'executed', recordedToMemory: true });
  });

  it('不答應：只有 ToyThrown，數值、金幣與紀錄不變；特徵只多記慵懶 1 天', () => {
    const t = timeOf(false);
    const a = engineOf();
    const b = engineOf();
    const { events, outcomes } = a.dispatch(toy(t));
    b.advanceTo(t);
    expect(without(events, 'BehaviorDecided', 'TimeSimulated', 'NeedsUpdated')).toEqual([
      { type: 'ToyThrown', timestamp: t, situation: 'awake', joined: false },
    ]);
    const { traitDays: after, ...pet } = a.getState().pet;
    const { traitDays: before, ...expected } = b.getState().pet;
    expect({ ...a.getState(), pet }).toEqual({ ...b.getState(), pet: expected });
    expect(after?.laziness).toContain('2026-12-01');
    expect({ ...after, laziness: [] }).toEqual({ ...before, laziness: [] });
    expect(outcomes[0]).toMatchObject({ recordedToMemory: false });
  });

  it('時鐘回撥：拒絕，不判定', () => {
    const engine = engineOf();
    const before = engine.getState().pet.needs;
    const { events, outcomes } = engine.dispatch(toy(NOON - 1));
    expect(outcomes[0]).toMatchObject({ status: 'rejected', reason: 'CLOCK_OR_DATE_ROLLBACK' });
    expect(events.some((e) => e.type === 'ToyThrown')).toBe(false);
    expect(engine.getState().pet.needs).toEqual(before);
  });

  it('location 不合法時拋錯', () => {
    for (const location of [undefined, 'garden', 1]) {
      expect(() => engineOf().dispatch({ type: 'PlayToy', timestamp: NOON, location } as never)).toThrow();
    }
  });

  it('同批順序：PlayWithPet 之後、PetCat 之前', () => {
    const { outcomes } = engineOf().dispatchBatch([
      { type: 'PetCat', timestamp: NOON },
      toy(NOON),
      { type: 'PlayWithPet', timestamp: NOON },
    ]);
    expect(outcomes.map((o) => o.command.type)).toEqual(['PlayWithPet', 'PlayToy', 'PetCat']);
  });
});
