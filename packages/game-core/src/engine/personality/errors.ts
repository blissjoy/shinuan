/**
 * 人格記憶與小怪癖修飾器錯誤類別（Fail-Closed 輸入守衛；SPEC-04 設計 §2.1、§2.2）。
 *
 * 非法輸入（非有限數、非法時區、非法記憶桶、非法 Quirk、非法互動類別等）一律拋出本錯誤，
 * 絕不靜默修正或以預設值繼續計算。
 */

export type PersonalityEngineErrorCode =
  | 'INVALID_TIMESTAMP'
  | 'INVALID_TIMEZONE_OFFSET'
  | 'INVALID_MEMORIES'
  | 'INVALID_INTERACTION'
  | 'INVALID_PET'
  | 'INVALID_PROBABILITY'
  | 'INVALID_QUIRK'
  | 'INVALID_QUIRK_TARGET';

export class PersonalityEngineError extends Error {
  readonly code: PersonalityEngineErrorCode;
  constructor(code: PersonalityEngineErrorCode, message: string) {
    super(message);
    this.name = 'PersonalityEngineError';
    this.code = code;
  }
}
