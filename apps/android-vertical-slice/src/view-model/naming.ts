// 來源：apps/web-vertical-slice/src/view-model/naming.ts（#124 commit，以 git log 查不到時寫 master 84eb8a9）；Android 副本，內容須與 Web 一致，由 test/view-model-drift.test.ts 守護
/**
 * 命名提示文字：長度上下限為純值最小複製（Android 不直接連結 packages/game-core；數值來源為
 * packages/game-core/src/engine/pet-name.ts 的 PET_NAME_MIN_LENGTH=1／PET_NAME_MAX_LENGTH=12，
 * 驗證本身由 `@shinuan/adoption-flow` 之 `CONFIRM_NAME` 執行）。與 Web 之一致性由 view-model-drift 測試守護。
 */
const PET_NAME_MIN_LENGTH = 1;
const PET_NAME_MAX_LENGTH = 12;

export const PET_NAME_MAX_LENGTH_HINT = `${PET_NAME_MIN_LENGTH}～${PET_NAME_MAX_LENGTH} 個字`;
