/**
 * 存檔純邏輯模組（SHINUAN-S3-02；SPEC-03 設計 §3.1）：值域驗證、`v1 -> v2` 遷移與序列化。
 * 零 I/O；磁碟防損讀寫由 `@shinuan/storage-json` 實作 `GameRepository`。
 */
export * from './errors';
export { isValidGameState, validateGameState } from './validate';
export {
  SUPPORTED_SAVE_SCHEMA_VERSIONS,
  migrateGameState,
  readSaveSchemaVersion,
  type SupportedSaveSchemaVersion,
} from './migrate';
export { deserializeAndMigrateGameState, parseSaveText, serializeGameState, type DeserializedGameState } from './serialize';
