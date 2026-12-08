/**
 * 命名提示文字：長度上下限取自 game-core（名稱規則唯一來源；驗證本身由 `@shinuan/adoption-flow` 之 `CONFIRM_NAME` 執行）。
 */
import { PET_NAME_MAX_LENGTH, PET_NAME_MIN_LENGTH } from '../../../../packages/game-core/src/index';

export const PET_NAME_MAX_LENGTH_HINT = `${PET_NAME_MIN_LENGTH}～${PET_NAME_MAX_LENGTH} 個字`;
