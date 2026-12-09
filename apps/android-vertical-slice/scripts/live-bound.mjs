// Rive 實例 live 計數的合法值域判定（fail-fast：負數、非整數、NaN、非數字一律拒絕）。
// 供 verify-s21.mjs 斷言與單元測試共用。
export function isValidRiveLive(value) {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 1;
}
