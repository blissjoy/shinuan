/**
 * Node 本機防損 JSON `GameRepository`（SHINUAN-S3-02；SPEC-03 設計 §3.2；PRD §8.E.1 第 2、4 點；
 * PO 決策 S3-02 §1、§5 Q3-A）。
 *
 * 同一資料夾內檔案配對：
 * - `save.json`：主檔；`save.tmp`：暫存寫入檔；`save.bak`：上一次已驗證合法之 v2 備份；
 * - `save.v1.bak`：`v1 -> v2` 遷移前之原始未改動 v1 檔（僅於不存在時建立，絕不覆寫；Q3-A）。
 *
 * 防損寫檔：`validateGameState` → 寫入 `save.tmp`（fsync）→ 讀回 `JSON.parse` ＋ `validateGameState`
 * → 若原 `save.json` 為合法 v2 則複製為 `save.bak` → `rename(save.tmp, save.json)` 原子替換
 * （Windows `EPERM`／`EBUSY`／`EACCES` 有限次退避重試）。任一步失敗皆不覆寫原 `save.json`。
 *
 * 防損讀檔（`save.tmp` 一律不讀取，殘留暫存檔視為未完成寫入）：
 * 1. `save.json` 與 `save.bak` 皆不存在 → `null`（全新開局）；
 * 2. `save.json` 為 v1 → 先建立 `save.v1.bak` → `migrateGameState` → 成功即以防損寫檔升級為 v2；
 *    遷移失敗則依序嘗試 `save.bak`（v1 亦經遷移），皆失敗拋 `SaveMigrationError`，不覆寫任何檔案；
 * 3. `save.json` 為 v2 → 補齊遷移＋驗證；損毀／截斷／JSON 壞檔／驗證失敗 → 自 `save.bak` 救援（v1 亦經遷移，不寫檔）；
 * 4. `schemaVersion` 未知或 `> 2` → Fail-Closed 拋 `SaveMigrationError('UNSUPPORTED_SCHEMA_VERSION')`，不回退、不覆寫；
 * 5. 雙檔皆無法使用 → 拋 `SaveCorruptedError`，絕不覆寫原始壞檔。
 *
 * 讀寫與遷移一律經 `withSaveDirectoryLock` 以「存檔資料夾」為鍵序列化：同一程序內指向同一資料夾之
 * 所有 Repository 實例共用同一把互斥（PR #61 Code Review CR-02），避免並行競爭 `save.tmp`／`save.bak`／`save.json`。
 *
 * 首次存檔原子初始化（PR #61 Code Review CR-03）：`initializeIfAbsent()` 於同一把資料夾互斥區段內
 * 「確認無既有存檔＋建立第一份存檔」，避免多個未連結工作階段各自探測為空後先後寫入而互相覆蓋。
 */
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import type { GameRepository, GameState } from '@shinuan/contracts';
import {
  SaveMigrationError,
  migrateGameState,
  parseSaveText,
  readSaveSchemaVersion,
  serializeGameState,
  validateGameState,
} from '@shinuan/game-core';
import { withSaveDirectoryLock } from './directory-lock';
import { SaveCorruptedError, SaveWriteError } from './errors';
import { isRetryableReplaceError, nodeJsonStorageFileOps, type JsonStorageFileOps } from './file-ops';

export const SAVE_FILE_NAMES = Object.freeze({
  main: 'save.json',
  temp: 'save.tmp',
  backup: 'save.bak',
  v1Backup: 'save.v1.bak',
} as const);

export type SaveFileRole = keyof typeof SAVE_FILE_NAMES;

/** Windows 原子替換重試預設：最多 5 次嘗試，退避 25ms × 2^n。 */
export const DEFAULT_REPLACE_RETRY = Object.freeze({ attempts: 5, baseDelayMs: 25 });

export interface JsonGameRepositoryOptions {
  /** 存檔資料夾（不存在時於首次寫入自動建立）。 */
  readonly directory: string;
  /** 檔案操作實作（預設 Node 內建；測試可注入故障）。 */
  readonly fileOps?: JsonStorageFileOps;
  /** 原子替換遇暫時性鎖定之重試設定。 */
  readonly replaceRetry?: { readonly attempts: number; readonly baseDelayMs: number };
  /** 退避等待函式（預設 `node:timers/promises` setTimeout；測試可注入）。 */
  readonly sleep?: (ms: number) => Promise<void>;
}

export type SaveLoadSource = 'none' | 'main' | 'backup';

/** `loadWithDiagnostics()` 可觀測診斷結果（供日誌與看板提示）。 */
export interface SaveLoadDiagnostics {
  readonly state: GameState | null;
  /** 實際採用之來源：`none`（全新開局）、`main`（`save.json`）、`backup`（`save.bak`）。 */
  readonly source: SaveLoadSource;
  /** 是否自 `save.bak` 自動救援還原。 */
  readonly recoveredFromBackup: boolean;
  /** 採用之存檔若經 `v1 -> v2` 遷移則為 `1`，否則 `null`。 */
  readonly migratedFromVersion: number | null;
  /** 本次是否新建立 `save.v1.bak`（既有者不覆寫，回傳 `false`）。 */
  readonly v1BackupCreated: boolean;
  /** `save.json` 無法採用之原因（正常載入或不存在時為 `null`）。 */
  readonly mainFailure: string | null;
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * `initializeIfAbsent()` 結果：`created: true` 表示本次於資料夾互斥區段內確認無既有存檔並完成首次寫入；
 * `created: false` 表示磁碟已有存檔（`existing` 為同一互斥區段內之讀檔診斷），本次未寫入新狀態。
 */
export type SaveInitializeResult =
  | { readonly created: true }
  | { readonly created: false; readonly existing: SaveLoadDiagnostics & { readonly state: GameState } };

interface UsableSave {
  readonly state: GameState;
  readonly fromVersion: number | null;
}

export class JsonGameRepository implements GameRepository {
  readonly directory: string;
  readonly paths: Readonly<Record<SaveFileRole, string>>;
  private readonly ops: JsonStorageFileOps;
  private readonly replaceRetry: { readonly attempts: number; readonly baseDelayMs: number };
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(options: JsonGameRepositoryOptions) {
    if (typeof options.directory !== 'string' || options.directory.length === 0) {
      throw new TypeError('JsonGameRepository directory must be a non-empty string.');
    }
    const retry = options.replaceRetry ?? DEFAULT_REPLACE_RETRY;
    if (!Number.isInteger(retry.attempts) || retry.attempts < 1 || !Number.isFinite(retry.baseDelayMs) || retry.baseDelayMs < 0) {
      throw new TypeError('JsonGameRepository replaceRetry must have attempts >= 1 and baseDelayMs >= 0.');
    }
    this.directory = options.directory;
    this.paths = Object.freeze({
      main: join(options.directory, SAVE_FILE_NAMES.main),
      temp: join(options.directory, SAVE_FILE_NAMES.temp),
      backup: join(options.directory, SAVE_FILE_NAMES.backup),
      v1Backup: join(options.directory, SAVE_FILE_NAMES.v1Backup),
    });
    this.ops = options.fileOps ?? nodeJsonStorageFileOps;
    this.replaceRetry = retry;
    this.sleep = options.sleep ?? ((ms: number) => delay(ms).then(() => undefined));
  }

  async load(): Promise<GameState | null> {
    return (await this.loadWithDiagnostics()).state;
  }

  async save(state: GameState): Promise<void> {
    await this.exclusive(() => this.saveUnlocked(state));
  }

  loadWithDiagnostics(): Promise<SaveLoadDiagnostics> {
    return this.exclusive(() => this.loadUnlocked());
  }

  /**
   * 原子首次初始化（CR-03）：於同一把存檔資料夾互斥區段內先以防損讀檔規則探測既有存檔，
   * 確認 `save.json` 與 `save.bak` 皆不存在才以防損寫檔建立第一份存檔；否則不寫入 `state` 並回傳既有存檔診斷。
   *
   * - 探測沿用 `loadWithDiagnostics()` 規則：v1 主檔仍依 Q3-A 先建立 `save.v1.bak` 並遷移升級（不寫入 `state`）；
   *   損毀或未支援版本照常拋 `SaveCorruptedError`／`SaveMigrationError`（Fail-Closed，不覆寫）。
   * - 互斥僅涵蓋同一 Node 程序（同 `withSaveDirectoryLock`）。
   */
  initializeIfAbsent(state: GameState): Promise<SaveInitializeResult> {
    return this.exclusive(async (): Promise<SaveInitializeResult> => {
      const existing = await this.loadUnlocked();
      if (existing.state !== null) return { created: false, existing: { ...existing, state: existing.state } };
      await this.saveUnlocked(state);
      return { created: true };
    });
  }

  /** 依存檔資料夾跨實例序列化讀寫與遷移（前一操作失敗不影響後續操作排程；CR-02）。 */
  private exclusive<T>(task: () => Promise<T>): Promise<T> {
    return withSaveDirectoryLock(this.directory, task);
  }

  // -------------------------------------------------------------------------
  // 防損寫檔
  // -------------------------------------------------------------------------

  private async saveUnlocked(state: GameState): Promise<void> {
    validateGameState(state);
    const text = serializeGameState(state);
    const { main, temp, backup } = this.paths;
    await this.ops.ensureDir(this.directory);

    try {
      await this.ops.writeTextDurable(temp, text);
      const readBack = await this.ops.readText(temp);
      if (readBack === null) throw new Error(`${SAVE_FILE_NAMES.temp} disappeared before verification.`);
      validateGameState(parseSaveText(readBack));
    } catch (error) {
      await this.discardTemp();
      throw new SaveWriteError('TEMP_VERIFY_FAILED', `Writing or verifying ${SAVE_FILE_NAMES.temp} failed: ${messageOf(error)}`, {
        cause: error,
      });
    }

    const existing = await this.ops.readText(main);
    if (existing !== null && isLegalV2SaveText(existing)) {
      try {
        await this.ops.copyFile(main, backup);
      } catch (error) {
        await this.discardTemp();
        throw new SaveWriteError('BACKUP_FAILED', `Backing up ${SAVE_FILE_NAMES.main} to ${SAVE_FILE_NAMES.backup} failed: ${messageOf(error)}`, {
          cause: error,
        });
      }
    }

    await this.replaceWithRetry(temp, main);
  }

  private async replaceWithRetry(source: string, destination: string): Promise<void> {
    const { attempts, baseDelayMs } = this.replaceRetry;
    let lastError: unknown;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
      try {
        await this.ops.rename(source, destination);
        return;
      } catch (error) {
        lastError = error;
        if (!isRetryableReplaceError(error) || attempt === attempts - 1) break;
        await this.sleep(baseDelayMs * 2 ** attempt);
      }
    }
    await this.discardTemp();
    throw new SaveWriteError(
      'ATOMIC_REPLACE_FAILED',
      `Replacing ${SAVE_FILE_NAMES.main} with ${SAVE_FILE_NAMES.temp} failed: ${messageOf(lastError)}`,
      { cause: lastError },
    );
  }

  private async discardTemp(): Promise<void> {
    try {
      await this.ops.removeIfExists(this.paths.temp);
    } catch {
      // 清理暫存檔失敗不影響主檔完整性；殘留 save.tmp 於讀檔時一律忽略。
    }
  }

  // -------------------------------------------------------------------------
  // 防損讀檔與遷移回退
  // -------------------------------------------------------------------------

  private async loadUnlocked(): Promise<SaveLoadDiagnostics> {
    const mainText = await this.ops.readText(this.paths.main);
    const backupText = await this.ops.readText(this.paths.backup);
    if (mainText === null && backupText === null) {
      return { state: null, source: 'none', recoveredFromBackup: false, migratedFromVersion: null, v1BackupCreated: false, mainFailure: null };
    }

    const failures: Record<string, string> = {};
    if (mainText !== null) {
      let raw: unknown;
      let parsed = false;
      try {
        raw = parseSaveText(mainText);
        parsed = true;
      } catch (error) {
        failures[SAVE_FILE_NAMES.main] = messageOf(error);
      }
      if (parsed) {
        if (readSaveSchemaVersion(raw) === 1) return this.loadV1Main(raw, backupText);
        try {
          const state = migrateGameState(raw);
          return { state, source: 'main', recoveredFromBackup: false, migratedFromVersion: null, v1BackupCreated: false, mainFailure: null };
        } catch (error) {
          // 未知或更高版本：Fail-Closed，不回退舊備份以免後續寫檔靜默降級覆寫
          if (error instanceof SaveMigrationError && error.code === 'UNSUPPORTED_SCHEMA_VERSION') throw error;
          failures[SAVE_FILE_NAMES.main] = messageOf(error);
        }
      }
    }

    const mainFailure = failures[SAVE_FILE_NAMES.main] ?? `${SAVE_FILE_NAMES.main} does not exist.`;
    const recovered = tryUseBackup(backupText, failures);
    if (recovered !== null) {
      return {
        state: recovered.state,
        source: 'backup',
        recoveredFromBackup: true,
        migratedFromVersion: recovered.fromVersion === 1 ? 1 : null,
        v1BackupCreated: false,
        mainFailure,
      };
    }
    throw new SaveCorruptedError(
      `Both ${SAVE_FILE_NAMES.main} and ${SAVE_FILE_NAMES.backup} are unusable; refusing to overwrite them.`,
      Object.freeze({ ...failures }),
    );
  }

  /** Q3-A：v1 主檔遷移（先建立 save.v1.bak，絕不覆寫既有 save.bak）。 */
  private async loadV1Main(raw: unknown, backupText: string | null): Promise<SaveLoadDiagnostics> {
    const v1BackupCreated = await this.ops.copyFileIfAbsent(this.paths.main, this.paths.v1Backup);
    let state: GameState;
    try {
      state = migrateGameState(raw);
    } catch (error) {
      const failures: Record<string, string> = { [SAVE_FILE_NAMES.main]: messageOf(error) };
      const recovered = tryUseBackup(backupText, failures);
      if (recovered !== null) {
        return {
          state: recovered.state,
          source: 'backup',
          recoveredFromBackup: true,
          migratedFromVersion: recovered.fromVersion === 1 ? 1 : null,
          v1BackupCreated,
          mainFailure: failures[SAVE_FILE_NAMES.main] ?? null,
        };
      }
      throw new SaveMigrationError(
        'MIGRATION_FAILED',
        1,
        `Migrating ${SAVE_FILE_NAMES.main} from schemaVersion 1 failed and no usable ${SAVE_FILE_NAMES.backup} exists; no files were overwritten.`,
        { cause: error },
      );
    }
    await this.saveUnlocked(state);
    return { state, source: 'main', recoveredFromBackup: false, migratedFromVersion: 1, v1BackupCreated, mainFailure: null };
  }
}

/** 合法 v2 主檔判定（供寫檔前決定是否複製為 save.bak；v1 或其他版本一律不覆寫 save.bak）。 */
function isLegalV2SaveText(text: string): boolean {
  try {
    const raw = parseSaveText(text);
    if (readSaveSchemaVersion(raw) !== 2) return false;
    migrateGameState(raw);
    return true;
  } catch {
    return false;
  }
}

/** 嘗試採用 save.bak（v1 亦經 migrateGameState；不寫任何檔案）。失敗時記錄原因並回傳 `null`。 */
function tryUseBackup(backupText: string | null, failures: Record<string, string>): UsableSave | null {
  if (backupText === null) return null;
  try {
    const raw = parseSaveText(backupText);
    return { state: migrateGameState(raw), fromVersion: readSaveSchemaVersion(raw) };
  } catch (error) {
    failures[SAVE_FILE_NAMES.backup] = messageOf(error);
    return null;
  }
}
