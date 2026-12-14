/** 系統「減少動態」偏好 hook（RN AccessibilityInfo；邏輯見 reduce-motion-core.ts）。 */
import { createContext, useContext, useEffect, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { watchReduceMotion } from './reduce-motion-core';

/** 訂閱系統減少動態偏好（初值 false，讀取後更新，並監聽 reduceMotionChanged）。 */
export function useSystemReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => watchReduceMotion(AccessibilityInfo, setReduce), []);
  return reduce;
}

/** 由 App 提供，育兒房動畫元件取用；預設 false。 */
export const ReduceMotionContext = createContext(false);
export function useReduceMotion(): boolean {
  return useContext(ReduceMotionContext);
}
