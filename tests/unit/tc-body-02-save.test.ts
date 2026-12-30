/**
 * TC-BODY-02 體型存檔（SHINUAN-HOME-LIFE-01 §2）：缺欄位合法且不補寫、往返不變、不合法內容拒絕 — Issue #421。
 */
import { describe, expect, it } from 'vitest';
import type { GameState, PetState } from '../../packages/contracts/src/index';
import {
  advancePetStateTo,
  bodyOf,
  createInitialBody,
  deserializeAndMigrateGameState,
  isValidGameState,
  migrateGameState,
  serializeGameState,
} from '../../packages/game-core/src/index';
import { makeGameState, makeV1Save, mutable } from '../../packages/game-core/test/save-helpers';

const VALID = { fatKcal: 15000, level: 2, playDate: '2026-11-30', playCount: 5 };
const withBody = (body: unknown) => {
  const state = mutable(makeGameState());
  state['pet']['body'] = body;
  return state;
};

describe('相容', () => {
  it('v2 舊存檔缺少 body 仍合法，讀取後不補寫，視為初始值，schemaVersion 維持 2', () => {
    const old = makeGameState();
    expect(old.pet.body).toBeUndefined();
    expect(isValidGameState(old)).toBe(true);
    const migrated = migrateGameState(old);
    expect(migrated.pet.body).toBeUndefined();
    expect(bodyOf(migrated.pet)).toEqual(createInitialBody());
    expect(createInitialBody()).toEqual({ fatKcal: 0, level: 0, playDate: null, playCount: 0 });
    expect(migrated.schemaVersion).toBe(2);
  });

  it('v1 存檔同樣可讀', () => {
    expect(bodyOf(migrateGameState(makeV1Save()).pet)).toEqual(createInitialBody());
  });

  it('上限邊界值合法，存檔往返逐欄不變', () => {
    const state = withBody(VALID);
    expect(isValidGameState(state)).toBe(true);
    const text = serializeGameState(state as unknown as GameState);
    expect(deserializeAndMigrateGameState(text).state.pet.body).toEqual(VALID);
  });
});

const INVALID: readonly [string, unknown][] = [
  ['null', null],
  ['未知欄位', { ...VALID, extra: 1 }],
  ['缺 level', { ...VALID, level: undefined }],
  ['fatKcal 為負', { ...VALID, fatKcal: -1 }],
  ['fatKcal 超過 15000', { ...VALID, fatKcal: 15000.1 }],
  ['fatKcal 為 NaN', { ...VALID, fatKcal: NaN }],
  ['level 為 3', { ...VALID, level: 3 }],
  ['playCount 超過 5', { ...VALID, playCount: 6 }],
  ['playCount 非整數', { ...VALID, playCount: 1.5 }],
  ['playCount 為負', { ...VALID, playCount: -1 }],
  ['playDate 格式錯', { ...VALID, playDate: '2026/11/30' }],
  ['playDate 為 null 但有計次', { ...VALID, playDate: null }],
];

describe('不合法內容拒絕', () => {
  it.each(INVALID)('%s', (name, body) => {
    expect(isValidGameState(withBody(body))).toBe(false);
    const pet = { ...makeGameState().pet, body } as unknown as PetState;
    // 未知欄位只由存檔驗證拒絕，推進時的守衛不檢查（與貓砂盆一致）
    if (name !== '未知欄位') expect(() => advancePetStateTo(pet, pet.lastSimulatedAt + 1000, 480)).toThrow();
  });
});
