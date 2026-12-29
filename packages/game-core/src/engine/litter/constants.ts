/**
 * 貓砂盆固定數值與初始狀態（PRD v2.1.41 §8.C.5）。
 */
import type { LitterBoxState } from '@shinuan/contracts';
import { TIME_ENGINE_CONSTANTS } from '../time/constants';

const { MS_PER_HOUR } = TIME_ENGINE_CONSTANTS;

export const LITTER_BOX_CONSTANTS = Object.freeze({
  /** 水分累計達此值即排入一次小便。 */
  PEE_THRESHOLD: 30,
  /** 飽食累計達此值即排入一次大便。 */
  POOP_THRESHOLD: 75,
  PEE_DELAY_MS: 2 * MS_PER_HOUR,
  POOP_DELAY_MS: 8 * MS_PER_HOUR,
  /** 盆內單一種類的次數上限。 */
  MAX_COUNT: 99,
  /** `pending` 長度上限：已滿時不再排入，存檔驗證亦用此值。 */
  MAX_PENDING: 64,
  /** 變髒後超過（含）此時間未清即為太久沒清。 */
  OVERDUE_MS: 24 * MS_PER_HOUR,
} as const);

/** 乾淨且沒有任何累計的貓砂盆；存檔缺少 `litterBox` 時亦視為此值。 */
export function createInitialLitterBox(): LitterBoxState {
  return Object.freeze({ pee: 0, poop: 0, dirtySince: null, bladder: 0, bowel: 0, pending: Object.freeze([]) });
}
