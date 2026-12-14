/**
 * 命名提示文字：長度上下限取自 game-core（名稱規則唯一來源；驗證本身由 `@shinuan/adoption-flow` 之 `CONFIRM_NAME` 執行）。
 * 另含「隨機取名 🎲」之共用溫馨貓名字庫（D1-Q4，不另建 content/ JSON）。
 */
import { validatePetName } from '@shinuan/adoption-flow';
import { PET_NAME_MAX_LENGTH, PET_NAME_MIN_LENGTH } from '../../../../packages/game-core/src/index';

export const PET_NAME_MAX_LENGTH_HINT = `${PET_NAME_MIN_LENGTH}～${PET_NAME_MAX_LENGTH} 個字`;

const NAME_CONTROL_RE = /[\u0000-\u001F\u007F-\u009F]/;
const NAME_BIDI_RE = /[‪-‮⁦-⁩]/;

/**
 * 命名錯誤友善提示：合法性唯一真相為 `validatePetName`（回傳 null 代表合法）；
 * 下列碼點分類只用於挑選中文訊息，不決定合法與否。
 */
export function getPetNameErrorMessage(name: string): string | null {
  if (validatePetName(name) === null) return null;
  const trimmed = name.trim();
  if (NAME_CONTROL_RE.test(trimmed)) return '名字不能包含控制字元喔';
  if (NAME_BIDI_RE.test(trimmed)) return '名字不能包含特殊方向字元喔';
  if (/^[\s\p{Cf}]*$/u.test(trimmed)) return '名字不能是空的喔';
  if (Array.from(trimmed).length > PET_NAME_MAX_LENGTH) return `名字最多 ${PET_NAME_MAX_LENGTH} 個字喔`;
  return '這個名字不能用喔，請換一個';
}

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
