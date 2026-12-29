/**
 * TC-LITTER-01 貓砂盆存檔（Master PRD v2.1.41 §8.C.5）：缺欄位補預設、往返不變、不合法內容拒絕。
 */
import { describe, expect, it } from 'vitest';
import {
  advancePetStateTo,
  createInitialLitterBox,
  deserializeAndMigrateGameState,
  isValidGameState,
  migrateGameState,
  serializeGameState,
} from '../../packages/game-core/src/index';
import type { GameState, PetState } from '../../packages/contracts/src/index';
import { makeGameState, makeV1Save, mutable, SAVE_T0 } from '../../packages/game-core/test/save-helpers';

const VALID = {
  pee: 99,
  poop: 1,
  dirtySince: SAVE_T0,
  bladder: 29.5,
  bowel: 74.5,
  pending: Array.from({ length: 64 }, (_, i) => ({ kind: i % 2 ? 'poop' : 'pee', dueAt: SAVE_T0 + i })),
};
const withBox = (litterBox: unknown) => {
  const state = mutable(makeGameState());
  state['pet']['litterBox'] = litterBox;
  return state;
};

describe('相容', () => {
  it('v2 舊存檔缺少欄位仍合法，讀取後補上乾淨的貓砂盆，schemaVersion 維持 2', () => {
    const old = mutable(makeGameState());
    delete old['pet']['litterBox'];
    expect(isValidGameState(old)).toBe(true);
    const migrated = migrateGameState(old);
    expect(migrated.pet.litterBox).toEqual(createInitialLitterBox());
    expect(migrated.schemaVersion).toBe(2);
  });

  it('v1 存檔同樣補上', () => {
    expect(migrateGameState(makeV1Save()).pet.litterBox).toEqual(createInitialLitterBox());
  });

  it('上限邊界值合法，存檔往返逐欄不變', () => {
    const state = withBox(VALID);
    expect(isValidGameState(state)).toBe(true);
    const text = serializeGameState(state as unknown as GameState);
    expect(deserializeAndMigrateGameState(text).state.pet.litterBox).toEqual(VALID);
  });
});

const INVALID: readonly [string, unknown][] = [
  ['null', null],
  ['未知欄位', { ...VALID, extra: 1 }],
  ['缺 pending', { ...VALID, pending: undefined }],
  ['pee 為負', { ...VALID, pee: -1 }],
  ['pee 非整數', { ...VALID, pee: 1.5 }],
  ['pee 超過 99', { ...VALID, pee: 100 }],
  ['poop 超過 99', { ...VALID, poop: 100 }],
  ['bladder 為負', { ...VALID, bladder: -0.1 }],
  ['bladder 等於 30', { ...VALID, bladder: 30 }],
  ['bladder 為 NaN', { ...VALID, bladder: NaN }],
  ['bowel 等於 75', { ...VALID, bowel: 75 }],
  ['bowel 為無限大', { ...VALID, bowel: Infinity }],
  ['髒但 dirtySince 為 null', { ...VALID, dirtySince: null }],
  ['乾淨但 dirtySince 有值', { ...VALID, pee: 0, poop: 0 }],
  ['dirtySince 為負', { ...VALID, dirtySince: -1 }],
  ['pending 超過 64 筆', { ...VALID, pending: [...VALID.pending, { kind: 'pee', dueAt: SAVE_T0 }] }],
  ['kind 不合法', { ...VALID, pending: [{ kind: 'vomit', dueAt: SAVE_T0 }] }],
  ['dueAt 不是有限數', { ...VALID, pending: [{ kind: 'pee', dueAt: NaN }] }],
  ['dueAt 為負', { ...VALID, pending: [{ kind: 'pee', dueAt: -1 }] }],
  ['pending 項目有未知欄位', { ...VALID, pending: [{ kind: 'pee', dueAt: SAVE_T0, x: 1 }] }],
];

describe('不合法內容拒絕', () => {
  it.each(INVALID)('%s', (_name, litterBox) => {
    // 直接設定，保留 NaN／Infinity（JSON 會轉成 null）
    expect(isValidGameState(withBox(litterBox))).toBe(false);
  });
});

describe('推進時同樣拒絕不合法內容', () => {
  const advance = (litterBox: unknown) => {
    const pet = { ...makeGameState().pet, litterBox } as unknown as PetState;
    return advancePetStateTo(pet, pet.lastSimulatedAt + 1000, 480);
  };

  it('上限邊界值合法', () => {
    expect(() => advance(VALID)).not.toThrow();
  });

  // 執行中的狀態不檢查未知欄位，與貓碗相同。
  it.each(INVALID.filter(([name]) => !name.includes('未知欄位')))('%s', (_name, litterBox) => {
    expect(() => advance(litterBox)).toThrowError(expect.objectContaining({ code: 'INVALID_PET_STATE' }));
  });
});
