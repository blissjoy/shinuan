/**
 * 系統「減少動態」偏好的純邏輯（可於 Node 單元測試；不引入 react-native）。
 * 對照 Web：prefers-reduced-motion 時誕生過場縮短且循環動畫停用。
 */

/** 減少動態時的誕生過場時長（毫秒，僅靜態呈現後即結束）。 */
export const REDUCED_INTRO_MS = 250;

/** 誕生過場時長：測試模式或減少動態皆縮短；其餘用正常時長。 */
export function resolveIntroMs(normalMs: number, testMs: number, testMode: boolean, reduceMotion: boolean): number {
  if (reduceMotion) return Math.min(REDUCED_INTRO_MS, testMs);
  return testMode ? testMs : normalMs;
}

/** 訂閱用最小介面（對應 RN AccessibilityInfo）。 */
export interface ReduceMotionSource {
  isReduceMotionEnabled(): Promise<boolean>;
  addEventListener(name: 'reduceMotionChanged', handler: (enabled: boolean) => void): { remove: () => void };
}

/** 讀取初值並監聽變更；回傳取消訂閱函式。 */
export function watchReduceMotion(source: ReduceMotionSource, onChange: (enabled: boolean) => void): () => void {
  let active = true;
  let eventReceived = false; // 事件先於初值到達時，初值已過期，不得覆蓋
  source.isReduceMotionEnabled().then(
    (v) => { if (active && !eventReceived) onChange(v === true); },
    () => { /* 讀取失敗視為未開啟 */ },
  );
  const sub = source.addEventListener('reduceMotionChanged', (v) => {
    if (!active) return;
    eventReceived = true;
    onChange(v === true);
  });
  return () => { active = false; sub.remove(); };
}
