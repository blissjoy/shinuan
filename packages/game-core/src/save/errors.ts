/**
 * 存檔驗證／遷移錯誤類別（SHINUAN-S3-02；SPEC-03 設計 §3.1；PO 決策 S3-02 §5 Q3-A）。
 *
 * 純 TypeScript，零平台 API；由 `@shinuan/storage-json` 等平台 Adapter 依錯誤種類決定回退策略。
 */

/** `validateGameState` 驗證失敗（`path` 為違規欄位之 JSON 路徑，例如 `pet.needs.mood`）。 */
export class GameStateValidationError extends Error {
  readonly code = 'INVALID_GAME_STATE' as const;
  readonly path: string;
  constructor(path: string, detail: string) {
    super(`GameState ${path} ${detail}.`);
    this.name = 'GameStateValidationError';
    this.path = path;
  }
}

/** 存檔文字無法解析為 JSON（截斷、亂碼、空檔）。 */
export class SaveParseError extends Error {
  readonly code = 'INVALID_SAVE_JSON' as const;
  constructor(message: string) {
    super(message);
    this.name = 'SaveParseError';
  }
}

export type SaveMigrationErrorCode = 'UNSUPPORTED_SCHEMA_VERSION' | 'MIGRATION_FAILED';

/**
 * 存檔遷移失敗：
 * - `UNSUPPORTED_SCHEMA_VERSION`：`schemaVersion` 未知或高於支援版本（`> 2`），Fail-Closed 拒絕載入；
 * - `MIGRATION_FAILED`：遷移後仍無法通過 `validateGameState`（`cause` 保留原始驗證錯誤）。
 */
export class SaveMigrationError extends Error {
  readonly code: SaveMigrationErrorCode;
  /** 來源存檔之 `schemaVersion`（無法判讀時為 `null`）。 */
  readonly fromVersion: number | null;
  constructor(code: SaveMigrationErrorCode, fromVersion: number | null, message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'SaveMigrationError';
    this.code = code;
    this.fromVersion = fromVersion;
  }
}
