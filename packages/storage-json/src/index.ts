/**
 * @shinuan/storage-json
 *
 * Phase A Windows 本機防損 JSON 存檔 Adapter（SHINUAN-S3-02；SPEC-03 設計 §3.2；ADR-003）。
 * 實作 `@shinuan/contracts` `GameRepository`；驗證／遷移／序列化純邏輯一律呼叫 `@shinuan/game-core`。
 * 僅使用 Node 內建 `node:fs/promises`、`node:path`，零外部 npm 依賴。
 */
export const STORAGE_JSON_PACKAGE_NAME = '@shinuan/storage-json' as const;

export * from './directory-lock';
export * from './errors';
export * from './file-ops';
export * from './json-game-repository';
