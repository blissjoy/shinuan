/**
 * 寵物名稱規則葉節點模組（SHINUAN-BUG-PETNAME-01 D3；Master PRD v2.1.31 §8.A.1）。
 *
 * 名稱規則之唯一來源；本檔不得匯入 `game-engine.ts` 或 `save/**`，以避免循環匯入。
 * `game-engine.ts` 匯入並 re-export；`save/validate.ts` 由此匯入。
 */

/** 寵物名稱長度（PRD §8.A.1：1～12 字元）。 */
export const PET_NAME_MIN_LENGTH = 1;
export const PET_NAME_MAX_LENGTH = 12;

/** C0（U+0000～U+001F）、DEL（U+007F）與 C1（U+0080～U+009F）控制字元。 */
const PET_NAME_CONTROL_PATTERN = /[\u0000-\u001F\u007F-\u009F]/;
/** 雙向覆寫／隔離字元：U+202A～U+202E（LRE、RLE、PDF、LRO、RLO）與 U+2066～U+2069（LRI、RLI、FSI、PDI）；任何位置出現一律拒絕。 */
const PET_NAME_BIDI_PATTERN = /[\u202A-\u202E\u2066-\u2069]/;
/** 全部由空白與不可見格式字元（`\s`、`\p{Cf}`，含 ZWSP、ZWNJ、ZWJ 等）組成。 */
const PET_NAME_ALL_INVISIBLE_PATTERN = /^[\s\p{Cf}]*$/u;
/** 首或尾為空白（game-core 不 trim，直接拒絕）。 */
const PET_NAME_EDGE_WHITESPACE_PATTERN = /^\s|\s$/;

/**
 * 寵物名稱判定（SHINUAN-BUG-PETNAME-01 D1；規則同 SHINUAN-BUG-QA-P1-01 M7-03）；名稱規則之唯一來源。
 * 只判定、不修改輸入、不 trim：
 * 1. 非字串 ➔ 不合法；
 * 2. 任何位置含 C0／DEL／C1 控制字元 ➔ 不合法；
 * 3. 任何位置含雙向覆寫／隔離字元 U+202A～U+202E、U+2066～U+2069 ➔ 不合法；
 * 4. 全部由空白或 `\p{Cf}` 組成 ➔ 不合法；
 * 5. 首或尾有空白 ➔ 不合法；
 * 6. 長度（`Array.from` 碼點數）須為 `PET_NAME_MIN_LENGTH`～`PET_NAME_MAX_LENGTH`。
 * 字串中段之 ZWJ（如組合 emoji）允許，並計入碼點長度。
 */
export function isValidPetName(name: unknown): name is string {
  if (typeof name !== 'string') return false;
  if (PET_NAME_CONTROL_PATTERN.test(name)) return false;
  if (PET_NAME_BIDI_PATTERN.test(name)) return false;
  if (PET_NAME_ALL_INVISIBLE_PATTERN.test(name)) return false;
  if (PET_NAME_EDGE_WHITESPACE_PATTERN.test(name)) return false;
  const length = Array.from(name).length;
  return length >= PET_NAME_MIN_LENGTH && length <= PET_NAME_MAX_LENGTH;
}
