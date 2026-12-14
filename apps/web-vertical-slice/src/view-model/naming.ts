/**
 * 命名提示文字：長度上下限取自 game-core（名稱規則唯一來源；驗證本身由 `@shinuan/adoption-flow` 之 `CONFIRM_NAME` 執行）。
 * 另含「隨機取名 🎲」之共用溫馨貓名字庫（D1-Q4，不另建 content/ JSON）。
 */
import { PET_NAME_MAX_LENGTH, PET_NAME_MIN_LENGTH } from '../../../../packages/game-core/src/index';

export const PET_NAME_MAX_LENGTH_HINT = `${PET_NAME_MIN_LENGTH}～${PET_NAME_MAX_LENGTH} 個字`;

/** 雙端共用之溫馨中文貓名（皆須通過 `isValidPetName`：1～12 字元，且彼此不重複）。 */
export const RANDOM_PET_NAMES: readonly string[] = Object.freeze([
  '麻糬', '布丁', '奶酪', '橘子', '可可', '糰子', '小雪', '豆花', '芝麻', '湯圓',
  '年糕', '饅頭', '焦糖', '拿鐵', '抹茶', '紅豆', '栗子', '牛奶', '蜜糖', '棉花糖',
  '小米', '咪咪', '球球', '毛毛', '花捲', '小餅乾', '珍珠', '芋圓', '奶茶', '肉鬆',
  '小太陽', '暖暖', '糖糖', '包子', '蛋捲', '阿福', '招財', '小南瓜',
]);

/**
 * 點擊「隨機取名」時的下一個名字：由 `seedIndex` 決定起點，依序輪換，跳過與 `currentName`（trim 後）相同者；確定性、不用隨機數。
 */
export function pickNextRandomPetName(currentName: string, seedIndex: number): string {
  const total = RANDOM_PET_NAMES.length;
  const start = ((Math.floor(seedIndex) % total) + total) % total;
  const current = currentName.trim();
  for (let step = 0; step < total; step += 1) {
    const candidate = RANDOM_PET_NAMES[(start + step) % total]!;
    if (candidate !== current) return candidate;
  }
  return RANDOM_PET_NAMES[start]!;
}
