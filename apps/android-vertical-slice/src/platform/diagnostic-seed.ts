import { checkSpecifiedSeed } from '../view-model/r1';

/**
 * 診斷面板 seed 選擇的純邏輯（#212 PR-3 D27、D28；本檔不依賴 react-native，可於 Node 載入以利單元測試）。
 * 只有測試工具旗標開啟、且步驟為選父母／配對確認時，seed 按鈕才可按（與 Web 一致）。
 */
export function seedButtonsEnabled(testToolsAllowed: boolean, step: string): boolean {
  return testToolsAllowed && (step === 'SELECT_PARENTS' || step === 'CONFIRM_PAIRING');
}

export type SeedSelection = { readonly ok: true; readonly seed: string } | { readonly ok: false; readonly error: string };

/**
 * 診斷面板按下 seed 按鈕：只「記住」seed，不重建流程、不放棄待領養胎、不扣額度；
 * 放棄確認一律留到按「誕生」時由 `birthNeedsAbandonConfirm` 判斷（S1-04:228）。
 * 空字串代表「自動（live）」，永遠合格；其餘須通過 `checkSpecifiedSeed`。
 */
export function selectDiagnosticSeed(value: string, testToolsAllowed: boolean, step: string): SeedSelection {
  if (!seedButtonsEnabled(testToolsAllowed, step)) return { ok: false, error: 'SEED_BUTTONS_DISABLED' };
  if (value === '') return { ok: true, seed: '' };
  const bad = checkSpecifiedSeed(value);
  return bad === null ? { ok: true, seed: value } : { ok: false, error: bad };
}
