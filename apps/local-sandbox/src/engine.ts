/**
 * Sandbox 共用 GameEngine 建構工具（SHINUAN-S4-02；SPEC-04 設計 §3 第 3 點；PO 決策 S4-02 §1 決策 3、§4 Q4-A）。
 *
 * Tab 2～4 之 11 種 `GameCommand` 與時間推進一律經由 `@shinuan/game-core` `createGameEngine`（與 `apps/local-cli` 共驅同一引擎）；
 * 本檔只組裝 Sandbox 測試貓之 `GameState` 與注入固定時區之時鐘，不含任何遊戲規則。
 */
import type { AccountMeta, Clock, DailyLimits, GameState, PetState, ValidatedGameConfig } from '@shinuan/contracts';
import { GAME_CORE_PACKAGE_NAME, createGameEngine, createSeededRandom, ensureAccountMeta, type GameEngine } from '@shinuan/game-core';

/** Sandbox 存檔之 `gameCoreVersion` 標記（僅識別寫入來源）。 */
export const SANDBOX_GAME_CORE_VERSION = `${GAME_CORE_PACKAGE_NAME}@0.0.0`;

/** 以 Sandbox 測試貓組裝完整 `GameState`（帳戶層經 game-core `ensureAccountMeta` 去重回填 pet.id）。 */
export function buildSandboxGameState(pet: PetState, dailyLimits: DailyLimits, accountMeta: AccountMeta | null = null): GameState {
  return {
    schemaVersion: 2,
    gameCoreVersion: SANDBOX_GAME_CORE_VERSION,
    pet,
    dailyLimits,
    accountMeta: ensureAccountMeta({ accountMeta, pet }),
    activePendingLitter: null,
  };
}

/**
 * 建立 Sandbox 工作階段專屬 GameEngine：固定種子確定性亂數、固定時區；`clock.now()` 不被使用
 * （Sandbox 虛擬時鐘一律以 `advanceTo(clockMs)` 與指令 `timestamp` 明確指定時間點）。
 */
export function createSandboxEngine(
  config: ValidatedGameConfig,
  state: GameState,
  clockMs: number,
  timezoneOffsetMinutes: number,
  rngSeed: string,
): GameEngine {
  const clock: Clock = { now: () => clockMs, getTimezoneOffsetMinutes: () => timezoneOffsetMinutes };
  return createGameEngine({ clock, rng: createSeededRandom(rngSeed), config, initialState: state });
}
