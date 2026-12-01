/**
 * 存檔序列化／反序列化（SHINUAN-S3-02；SPEC-03 設計 §3.1、§3.2）。
 *
 * 純字串轉換，零 I/O：磁碟讀寫、`save.tmp`／`save.bak` 與原子替換屬平台 Adapter（`@shinuan/storage-json`）。
 * JSON 數值採 ECMAScript 最短往返表示法，`lowMoodDuration` 等浮點數序列化後再解析可完全還原（TC-MH-11）。
 */
import type { GameState } from '@shinuan/contracts';
import { SaveParseError } from './errors';
import { migrateGameState, readSaveSchemaVersion } from './migrate';
import { validateGameState } from './validate';

const UTF8_BOM = '﻿';

/** 驗證後序列化為格式化 JSON（2 空白縮排、結尾換行；不含 BOM）。驗證失敗拋 `GameStateValidationError`。 */
export function serializeGameState(state: GameState): string {
  validateGameState(state);
  return `${JSON.stringify(state, null, 2)}\n`;
}

/** 解析存檔文字為未驗證之 JSON 值（容忍開頭 UTF-8 BOM）；失敗拋 `SaveParseError`。 */
export function parseSaveText(text: string): unknown {
  const body = text.startsWith(UTF8_BOM) ? text.slice(UTF8_BOM.length) : text;
  try {
    return JSON.parse(body) as unknown;
  } catch (error) {
    throw new SaveParseError(`Save text is not valid JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
}

export interface DeserializedGameState {
  readonly state: GameState;
  /** 來源存檔之 `schemaVersion`（`1` 表示本次執行了 `v1 -> v2` 遷移）。 */
  readonly fromVersion: number;
}

/**
 * 解析存檔文字並遷移為合法 `GameState`：
 * JSON 壞檔拋 `SaveParseError`；版本不支援或遷移後驗證失敗拋 `SaveMigrationError`。
 */
export function deserializeAndMigrateGameState(text: string): DeserializedGameState {
  const raw = parseSaveText(text);
  const state = migrateGameState(raw);
  return { state, fromVersion: readSaveSchemaVersion(raw) ?? state.schemaVersion };
}
