/**
 * EconomyEngine 錯誤類別（Fail-Closed 輸入守衛；PO 決策 S3-01 §3 #2）。
 *
 * 非法輸入（非有限數、負積分、非法背包數量、非法時區、非法商品目錄、非法指令結構等）一律拋出本錯誤，
 * 絕不靜默修正或以預設值繼續結算。
 */

export type EconomyEngineErrorCode =
  | 'INVALID_STATE'
  | 'INVALID_CATALOG'
  | 'INVALID_COMMAND'
  | 'INVALID_CONTEXT'
  | 'INVALID_TIMESTAMP'
  | 'INVALID_TIMEZONE_OFFSET'
  | 'UNSUPPORTED_COMMAND';

export class EconomyEngineError extends Error {
  readonly code: EconomyEngineErrorCode;
  constructor(code: EconomyEngineErrorCode, message: string) {
    super(message);
    this.name = 'EconomyEngineError';
    this.code = code;
  }
}
