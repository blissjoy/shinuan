/**
 * `@shinuan/storage-json` 錯誤類別（SHINUAN-S3-02；SPEC-03 設計 §3.2；PO 決策 S3-02 §5 Q3-A）。
 *
 * `SaveMigrationError` 由 `@shinuan/game-core` 定義並於本套件重新匯出，呼叫端可統一自本套件匯入。
 */
export { SaveMigrationError, type SaveMigrationErrorCode } from '@shinuan/game-core';

/** `save.json` 與 `save.bak` 皆無法讀取／驗證：Fail-Closed，絕不覆寫原始壞檔。 */
export class SaveCorruptedError extends Error {
  readonly code = 'SAVE_CORRUPTED' as const;
  /** 各檔失敗原因（檔名 → 訊息；不存在之檔案不列入）。 */
  readonly failures: Readonly<Record<string, string>>;
  constructor(message: string, failures: Readonly<Record<string, string>>) {
    super(message);
    this.name = 'SaveCorruptedError';
    this.failures = failures;
  }
}

export type SaveWriteErrorCode = 'TEMP_VERIFY_FAILED' | 'BACKUP_FAILED' | 'ATOMIC_REPLACE_FAILED';

/** 防損寫檔失敗：原 `save.json` 保持不變。 */
export class SaveWriteError extends Error {
  readonly code: SaveWriteErrorCode;
  constructor(code: SaveWriteErrorCode, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'SaveWriteError';
    this.code = code;
  }
}
