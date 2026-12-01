/**
 * SHINUAN-S4-02 GameEngine 總組裝單元測試（SPEC-04 設計 §3；PO 決策 S4-02 §1、§4 Q1-A～Q5-A）。
 *
 * 涵蓋：依賴注入與 Fail-Closed、建構時安全初始仲裁、`advanceToNow` 使用注入時鐘、`replaceState`、
 * `adoptNewPet`（S1-03 純品種／S1-04 一胎選領、名額與名稱檢核）、`requestLitter`（R1 委派）與 PetViewModel 白名單。
 * D-B01／D-B02 與 CLI 端對端情境另見 `tests/integration/game-engine-cli.test.ts`。
 */
import { describe, expect, it } from 'vitest';
import type { GameState, ValidatedGameConfig } from '@shinuan/contracts';
import {
  ECONOMY_CONSTANTS,
  GameEngineError,
  NEW_PET_INITIAL_HEALTH,
  NEW_PET_INITIAL_NEEDS,
  adoptNewPet,
  createGameEngine,
  createInitialDailyLimits,
  createSeededRandom,
  derivePetUuid,
  type GameEngineDependencies,
} from '../src/index';
import { BUILT_IN_DEFAULT_CONFIG } from '../../config-loader/src/defaults';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from '../../config-loader/src/defaults-preset-parents';

const TZ = 480;
const NOON = Date.UTC(2026, 11, 1, 4, 0, 0);
const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const UNIT_PET_ID = derivePetUuid('unit-seed');

async function loadConfig(): Promise<ValidatedGameConfig> {
  return { ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS };
}

function clockAt(t: number) {
  const clock = { t, now: () => clock.t, getTimezoneOffsetMinutes: () => TZ };
  return clock;
}

function purebredState(config: ValidatedGameConfig, at = NOON): GameState {
  const adopted = adoptNewPet(
    config,
    { dailyLimits: createInitialDailyLimits(at, TZ) },
    { mode: 'purebred', fatherBreed: 'domestic', motherBreed: 'munchkin', seed: 'unit-seed', name: '咪咪' },
    at,
  );
  if (!adopted.ok) throw new Error(adopted.reason);
  return adopted.state;
}

describe('adoptNewPet（純函式）', () => {
  it('derivePetUuid（C-2）：依 seed 確定性產生標準 UUID v4 格式字串；不同 seed 不同；空 seed Fail-Closed', () => {
    const ids = ['unit-seed', 'a', 'b', '小橘', 'x'.repeat(256)].map(derivePetUuid);
    for (const id of ids) expect(id).toMatch(UUID_V4);
    expect(new Set(ids).size).toBe(ids.length);
    expect(derivePetUuid('unit-seed')).toBe(UNIT_PET_ID);
    expect(() => derivePetUuid('')).toThrow(GameEngineError);
  });

  it('純品種模式：C-1 初始數值、PRD §8.A.1 預設欄位、開局 200 積分、確定性 UUID pet.id 並登錄帳號名額', async () => {
    const config = await loadConfig();
    const state = purebredState(config);
    expect(state.pet).toMatchObject({
      id: UNIT_PET_ID,
      name: '咪咪',
      microchipId: null,
      ageInDays: 0,
      growthStage: 'adult',
      discoveredQuirks: [],
      needs: NEW_PET_INITIAL_NEEDS,
      health: NEW_PET_INITIAL_HEALTH,
      recoveryState: 'NORMAL',
      isCarePaused: false,
      coins: ECONOMY_CONSTANTS.INITIAL_COINS,
      inventory: {},
      lastSimulatedAt: NOON,
    });
    expect(state.pet.id).toMatch(UUID_V4);
    expect(state.accountMeta?.ownedPetIds).toEqual([UNIT_PET_ID]);
    expect(purebredState(config)).toEqual(state);
  });

  it('帳號免費名額用罄 ➔ ADOPTION_SLOT_LIMIT_REACHED；名稱須 1～12 字元', async () => {
    const config = await loadConfig();
    const state = purebredState(config);
    const again = adoptNewPet(config, state, { mode: 'purebred', fatherBreed: 'domestic', motherBreed: 'domestic', seed: 'x', name: '二號' }, NOON);
    expect(again).toEqual({ ok: false, reason: 'ADOPTION_SLOT_LIMIT_REACHED' });
    const base = { dailyLimits: createInitialDailyLimits(NOON, TZ) };
    for (const name of ['', '一二三四五六七八九十一二三']) {
      expect(() => adoptNewPet(config, base, { mode: 'purebred', fatherBreed: 'domestic', motherBreed: 'domestic', seed: 's', name }, NOON)).toThrow(
        GameEngineError,
      );
    }
    expect(adoptNewPet(config, base, { mode: 'purebred', fatherBreed: 'domestic', motherBreed: 'domestic', seed: 's', name: '一二三四五六七八九十一二' }, NOON).ok).toBe(
      true,
    );
  });

  it('一胎選領模式：無當胎 ➔ NO_PENDING_LITTER；無父母池 ➔ PRESET_PARENTS_UNAVAILABLE', async () => {
    const config = await loadConfig();
    const base = { dailyLimits: createInitialDailyLimits(NOON, TZ) };
    expect(adoptNewPet(config, base, { mode: 'litter', kittenId: 'k', name: '貓' }, NOON)).toEqual({ ok: false, reason: 'NO_PENDING_LITTER' });
    const { presetParents: _omit, ...noPresets } = config;
    expect(adoptNewPet(noPresets, base, { mode: 'litter', kittenId: 'k', name: '貓' }, NOON)).toEqual({
      ok: false,
      reason: 'PRESET_PARENTS_UNAVAILABLE',
    });
  });
});

describe('createGameEngine', () => {
  it('依賴與初始狀態 Fail-Closed', async () => {
    const config = await loadConfig();
    const state = purebredState(config);
    const rng = createSeededRandom('unit');
    const bad: unknown[] = [
      { clock: {}, rng, config, initialState: state },
      { clock: clockAt(NOON), rng: {}, config, initialState: state },
      { clock: clockAt(NOON), rng, config: {}, initialState: state },
    ];
    for (const deps of bad) expect(() => createGameEngine(deps as GameEngineDependencies)).toThrow(GameEngineError);
    expect(() => createGameEngine({ clock: clockAt(NOON), rng, config, initialState: { ...state, accountMeta: undefined } as unknown as GameState })).toThrow(
      /accountMeta/,
    );
  });

  it('建構時於 lastSimulatedAt 以安全初始態仲裁（不推進時間）；PetViewModel 不含 interruptible／cooldownMs', async () => {
    const config = await loadConfig();
    const state = purebredState(config);
    const engine = createGameEngine({ clock: clockAt(NOON + 3_600_000), rng: createSeededRandom('unit'), config, initialState: state });
    expect(engine.getState().pet.lastSimulatedAt).toBe(NOON);
    expect(engine.getBehaviorState().lastEvaluatedAt).toBe(NOON);
    expect(engine.getViewModel().updatedAt).toBe(NOON);
    expect(Object.keys(engine.getViewModel().behavior).sort()).toEqual(['animationId', 'durationMs', 'iconIds', 'soundId', 'tailState']);
    expect(engine.getLastDecision()).toHaveProperty('interruptible');
  });

  it('advanceToNow 使用注入時鐘；replaceState 預設重設仲裁狀態、keepBehaviorRuntime 保留', async () => {
    const config = await loadConfig();
    const clock = clockAt(NOON);
    const engine = createGameEngine({ clock, rng: createSeededRandom('unit'), config, initialState: purebredState(config) });
    clock.t = NOON + 2 * 3_600_000;
    const advanced = engine.advanceToNow();
    expect(advanced.state.pet.lastSimulatedAt).toBe(NOON + 2 * 3_600_000);
    expect(advanced.events.map((e) => e.type)).toContain('TimeSimulated');

    engine.dispatchBatch(Array.from({ length: 4 }, () => ({ type: 'PokePet' as const, timestamp: clock.t })));
    const runtime = engine.getBehaviorState();
    expect(runtime.activePriority).toBe(90);
    engine.replaceState(engine.getState(), { keepBehaviorRuntime: true });
    expect(engine.getBehaviorState()).toBe(runtime);
    engine.replaceState(engine.getState());
    expect(engine.getBehaviorState().negativeCooldownEndsAt).toBeNull();
    expect(() => engine.replaceState({} as GameState)).toThrow();
  });

  it('requestLitter 委派 R1；adoptNewPet 於引擎內受名額限制，選領成功後替換寵物並重設仲裁', async () => {
    const config = await loadConfig();
    const clock = clockAt(NOON);
    const base: GameState = {
      ...purebredState(config),
      accountMeta: { accountId: 'local-default-account', maxFreeOwnedPets: 1, purchasedExtraPetSlots: 1, ownedPetIds: [UNIT_PET_ID] },
    };
    const engine = createGameEngine({ clock, rng: createSeededRandom('unit'), config, initialState: base });
    expect(engine.requestLitter({ fatherParentId: 'nope', motherParentId: 'sys-domestic-f-calico', litterSeed: 'L' })).toMatchObject({
      ok: false,
      reason: 'PRESET_PARENT_NOT_FOUND',
    });
    const litter = engine.requestLitter({ fatherParentId: 'sys-domestic-m-ginger-tabby', motherParentId: 'sys-domestic-f-calico', litterSeed: 'L' });
    if (!litter.ok) throw new Error(litter.reason);
    expect(engine.getState().dailyLimits.littersGeneratedToday).toBe(1);
    const kitten = litter.litter.kittens[0]!;
    const adopted = engine.adoptNewPet({ mode: 'litter', kittenId: kitten.kittenId, name: '小三花' });
    if (!adopted.ok) throw new Error(adopted.reason);
    expect(engine.getState().pet).toMatchObject({ id: kitten.kittenId, name: '小三花', genetics: kitten.genetics });
    expect(engine.getState().activePendingLitter).toBeNull();
    expect(engine.getState().accountMeta?.ownedPetIds).toEqual([UNIT_PET_ID, kitten.kittenId]);
    expect(engine.adoptNewPet({ mode: 'purebred', fatherBreed: 'domestic', motherBreed: 'domestic', seed: 'z', name: '三號' })).toEqual({
      ok: false,
      reason: 'ADOPTION_SLOT_LIMIT_REACHED',
    });
  });
});
