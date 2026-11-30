/**
 * TimeEngine 錯誤類別（SPEC-02 設計 §3.2 Fail-Closed；派工包 §2.1 #1）。
 *
 * 獨立成檔以避免 `local-time.ts` 與 `time-engine.ts` 循環匯入；由 `time-engine.ts` 對外重新匯出。
 */

export type TimeEngineErrorCode =
  | 'INVALID_TIMESTAMP'
  | 'TIMESTAMP_OUT_OF_RANGE'
  | 'INVALID_TIMEZONE_OFFSET'
  | 'INVALID_PET_STATE'
  | 'INVALID_OPTIONS'
  | 'SIMULATION_LOOP_LIMIT';

export class TimeEngineError extends Error {
  readonly code: TimeEngineErrorCode;
  constructor(code: TimeEngineErrorCode, message: string) {
    super(message);
    this.name = 'TimeEngineError';
    this.code = code;
  }
}
