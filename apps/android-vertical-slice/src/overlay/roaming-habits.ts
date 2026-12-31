/** 桌面放養時的打盹、撒嬌計次：橋接安裝在模組層，日記在畫面啟動後才有，由這裡轉交。 */
import type { RoamingHabit } from './behavior-bridge-handler';

let count: ((petId: string, habit: RoamingHabit) => void) | null = null;

export const roamingHabits = {
  connect: (fn: (petId: string, habit: RoamingHabit) => void): void => {
    count = fn;
  },
  count: (petId: string, habit: RoamingHabit): void => count?.(petId, habit),
};
