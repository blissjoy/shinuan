import type { RandomGenerator } from '@shinuan/contracts';
import { BUILT_IN_DEFAULT_CONFIG } from '../../config-loader/src/defaults';
import type { GeneticsConfig } from '../src/index';

/** v1 已驗證設定（與 content/ 逐值一致，由 config-loader content-files.test.ts 強制斷言）。 */
export const V1_CONFIG: GeneticsConfig = BUILT_IN_DEFAULT_CONFIG;

export interface SequenceRng extends RandomGenerator {
  /** 已被消耗之亂數筆數。 */
  readonly consumed: number;
}

/**
 * 依序回傳指定數值之受控 RNG。
 * 未提供 `filler` 時超出長度即拋錯（用於精確驗證亂數消耗筆數與順序）；提供時超出部分固定回傳 `filler`。
 */
export function sequenceRng(values: readonly number[], filler?: number): SequenceRng {
  let index = 0;
  return {
    next(): number {
      const v = index < values.length ? values[index]! : filler;
      if (v === undefined) {
        throw new Error(`sequenceRng exhausted after ${values.length} values`);
      }
      index += 1;
      return v;
    },
    get consumed() {
      return index;
    },
  };
}
