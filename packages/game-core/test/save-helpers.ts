/**
 * S3-02 存檔驗證／遷移測試共用 Fixture（SHINUAN-S3-02）。
 *
 * 以既有 S2-01 `makePet`（真實 GeneticsEngine 產生之 genetics／basePersonality／quirks）組裝完整 v2 `GameState`，
 * 並提供將 v2 存檔「降級」為 v1 舊存檔外形之工具（移除 PRD §8.E.1 第 4 點 v2 新增欄位）。
 */
import type { GameState } from '@shinuan/contracts';
import { createInitialDailyLimits } from '../src/index';
import { makePet } from './time-helpers';

export const SAVE_TZ = 480;
/** 2026-11-30 08:00（台北 UTC+8）。 */
export const SAVE_T0 = Date.UTC(2026, 10, 30, 0, 0, 0);

/** 完整 v2 存檔（JSON 純資料，可自由 structuredClone）。 */
export function makeGameState(): GameState {
  const pet = makePet({ lastSimulatedAt: SAVE_T0, needs: { hunger: 80, hydration: 70, mood: 60 } });
  return JSON.parse(
    JSON.stringify({
      schemaVersion: 2,
      gameCoreVersion: '0.0.0-test',
      pet: {
        ...pet,
        coins: 235,
        inventory: { shop_chicken_can: 2 },
        discoveredQuirks: [],
        // v2.1.35 選填增量取契約預設值，與讀檔補齊遷移結果一致
        foodBowl: null,
        waterBowl: null,
        selfFeedingStats: { meals: 0, drinks: 0 },
        homeDoor: { locked: true, lastCheckedSlot: null },
        litterBox: { pee: 0, poop: 0, dirtySince: null, bladder: 0, bowel: 0, pending: [] },
      },
      dailyLimits: {
        ...createInitialDailyLimits(SAVE_T0, SAVE_TZ),
        careStreak: { days: 0, completedDate: null, bridgedDate: null, lastRewardAt: null, today: null },
      },
      accountMeta: { accountId: 'local-default-account', maxFreeOwnedPets: 1, purchasedExtraPetSlots: 0, ownedPetIds: [pet.id] },
      activePendingLitter: null,
    }),
  ) as GameState;
}

/** 可變更之深拷貝（測試以字串鍵改寫欄位）。 */
export function mutable(value: unknown): Record<string, any> {
  return JSON.parse(JSON.stringify(value)) as Record<string, any>;
}

/** 由 v2 存檔產生 v1 舊存檔外形：移除 v2 新增欄位與 v2.1.30+ 增量欄位。 */
export function makeV1Save(state: GameState = makeGameState()): Record<string, any> {
  const v1 = mutable(state);
  v1['schemaVersion'] = 1;
  delete v1['accountMeta'];
  delete v1['activePendingLitter'];
  const pet = v1['pet'];
  for (const key of ['microchipId', 'recoveryBoostAccumulatedHours', 'lowMoodDuration', 'isCarePaused', 'discoveredQuirks']) {
    delete pet[key];
  }
  for (const key of ['foodBowl', 'waterBowl', 'selfFeedingStats', 'homeDoor', 'litterBox']) delete pet[key];
  delete pet['genetics']['fatherPetId'];
  delete pet['genetics']['motherPetId'];
  delete v1['dailyLimits']['littersGeneratedToday'];
  delete v1['dailyLimits']['lastLitterGeneratedAt'];
  delete v1['dailyLimits']['careStreak'];
  return v1;
}
