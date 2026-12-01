/**
 * Sandbox Tab 3「存檔驗證」區塊（SHINUAN-S3-02；SPEC-03 設計 §1 Tab 3 欄、§3.2；派工包 §1 第 5 點）。
 *
 * - 存檔／讀檔／損毀回退一律呼叫 `@shinuan/storage-json` `JsonGameRepository`（驗證、遷移與序列化屬 `@shinuan/game-core`）；
 *   本檔只負責組裝 Tab 3 商店工作階段之 `GameState`、讀檔後還原工作階段、檔案狀態彙整與「模擬損毀」測試工具。
 * - 「模擬損毀」僅截斷 Sandbox 專用存檔資料夾內之 `save.json`（測試工具，非遊戲規則）。
 */
import { readFile, stat, writeFile } from 'node:fs/promises';
import type { AccountMeta, GameState } from '@shinuan/contracts';
import { GAME_CORE_PACKAGE_NAME, ensureAccountMeta } from '@shinuan/game-core';
import { JsonGameRepository, SAVE_FILE_NAMES, type SaveFileRole, type SaveLoadDiagnostics } from '@shinuan/storage-json';
import type { ShopSession } from './shop';

/** Sandbox 存檔之 `gameCoreVersion` 標記（僅識別寫入來源）。 */
export const SANDBOX_GAME_CORE_VERSION = `${GAME_CORE_PACKAGE_NAME}@0.0.0`;

export interface SaveFileStatus {
  readonly role: SaveFileRole;
  readonly name: string;
  readonly exists: boolean;
  readonly sizeBytes: number | null;
}

/** 以 Tab 3 商店工作階段組裝完整 `GameState`（帳戶層經 game-core `ensureAccountMeta` 去重回填 pet.id）。 */
export function buildShopGameState(session: ShopSession, accountMeta: AccountMeta | null): GameState {
  const { pet, dailyLimits } = session.state;
  return {
    schemaVersion: 2,
    gameCoreVersion: SANDBOX_GAME_CORE_VERSION,
    pet,
    dailyLimits,
    accountMeta: ensureAccountMeta({ accountMeta, pet }),
    activePendingLitter: null,
  };
}

/** 讀檔後還原 Tab 3 工作階段：虛擬時鐘回到存檔之 `lastSimulatedAt`。 */
export function restoreShopSession(state: GameState): ShopSession {
  return {
    clockMs: state.pet.lastSimulatedAt,
    state: { pet: state.pet, dailyLimits: state.dailyLimits },
    lastEvents: [],
    lastOutcome: null,
  };
}

/** 鍵排序後之 JSON（比較存檔前後內容是否一致，不受鍵順序影響）。 */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) =>
    v !== null && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.keys(v as Record<string, unknown>).sort().map((k) => [k, (v as Record<string, unknown>)[k]]))
      : v,
  );
}

export async function describeSaveFiles(repository: JsonGameRepository): Promise<readonly SaveFileStatus[]> {
  const roles = Object.keys(SAVE_FILE_NAMES) as SaveFileRole[];
  return Promise.all(
    roles.map(async (role) => {
      try {
        const info = await stat(repository.paths[role]);
        return { role, name: SAVE_FILE_NAMES[role], exists: true, sizeBytes: info.size };
      } catch {
        return { role, name: SAVE_FILE_NAMES[role], exists: false, sizeBytes: null };
      }
    }),
  );
}

/** 讀取文字檔；不存在回傳 `null`。 */
export async function readTextIfExists(filePath: string): Promise<string | null> {
  try {
    return await readFile(filePath, 'utf8');
  } catch (error) {
    if (typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'ENOENT') return null;
    throw error;
  }
}

/** 模擬損毀：將 `save.json` 截斷為前半段（測試工具）。回傳截斷後位元組數。 */
export async function truncateMainSaveFile(repository: JsonGameRepository, originalText: string): Promise<number> {
  const truncated = originalText.slice(0, Math.floor(originalText.length / 2));
  await writeFile(repository.paths.main, truncated, 'utf8');
  return Buffer.byteLength(truncated, 'utf8');
}

/** 讀檔診斷之看板摘要（不含完整狀態）。 */
export function summarizeDiagnostics(result: SaveLoadDiagnostics) {
  return {
    source: result.source,
    recoveredFromBackup: result.recoveredFromBackup,
    migratedFromVersion: result.migratedFromVersion,
    v1BackupCreated: result.v1BackupCreated,
    mainFailure: result.mainFailure,
  };
}

/** 存檔內容摘要（看板顯示用）。 */
export function summarizeState(state: GameState) {
  return {
    petId: state.pet.id,
    coins: state.pet.coins,
    needs: state.pet.needs,
    health: state.pet.health,
    lowMoodDuration: state.pet.lowMoodDuration,
    inventory: state.pet.inventory,
    lastSimulatedAt: state.pet.lastSimulatedAt,
    appearance: state.pet.genetics.appearance,
    seed: state.pet.genetics.seed,
  };
}
