/**
 * BehaviorEngine／PetViewModel 投影錯誤類別（Fail-Closed 輸入守衛；SPEC-04 設計 §2.3、§2.4）。
 *
 * 非法輸入（非有限時間戳、時鐘倒退、非法時區、非法刺激、非法亂數、非法寵物狀態或決策等）一律拋出本錯誤，
 * 絕不靜默修正或以預設值繼續仲裁。
 */

export type BehaviorEngineErrorCode =
  | 'INVALID_TIMESTAMP'
  | 'INVALID_TIMEZONE_OFFSET'
  | 'CLOCK_ROLLBACK'
  | 'INVALID_STATE'
  | 'INVALID_PET'
  | 'INVALID_STIMULUS'
  | 'INVALID_RANDOM'
  | 'INVALID_DECISION';

export class BehaviorEngineError extends Error {
  readonly code: BehaviorEngineErrorCode;
  constructor(code: BehaviorEngineErrorCode, message: string) {
    super(message);
    this.name = 'BehaviorEngineError';
    this.code = code;
  }
}
