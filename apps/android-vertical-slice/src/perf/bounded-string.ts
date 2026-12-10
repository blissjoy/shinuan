/**
 * 以「JSON 跳脫後之 UTF-8 bytes」為單位截斷字串（Issue #186、PR #189 修正 R2）。
 *
 * logcat 單行限制是 bytes，不是 JS 字元數：CJK 每字 3 bytes、emoji 4 bytes，
 * 引號／反斜線跳脫為 2 bytes、控制字元跳脫為 6 bytes（`\u0001`）。
 * 此函式依 code point 累計該字元在 `JSON.stringify` 輸出中的最壞 bytes，
 * 超過 `maxJsonBytes` 即停止，因此不會切開多位元組字元或 surrogate pair，
 * 也不會產生孤立 surrogate（孤立 surrogate 會被跳脫成 6 bytes 的 `\udXXX`）。
 * 純 TS，不依賴平台 API。
 */

/** 單一 code point 在 JSON 字串內之最壞 UTF-8 bytes。 */
function jsonBytesOfCodePoint(cp: number): number {
  if (cp === 0x22 || cp === 0x5c) return 2;
  if (cp < 0x20) return 6;
  if (cp < 0x80) return 1;
  if (cp < 0x800) return 2;
  if (cp < 0x10000) return 3;
  return 4;
}

/**
 * 截斷至「JSON 跳脫後 UTF-8 bytes ≤ maxJsonBytes」；孤立 surrogate 以最壞 6 bytes 計。
 * `maxChars` 為額外之 UTF-16 單元上限（選用，維持既有 ASCII 行為）。
 */
export function cutJsonBytes(s: string, maxJsonBytes: number, maxChars: number = Number.POSITIVE_INFINITY): string {
  let bytes = 0;
  let units = 0;
  let out = '';
  for (const ch of s) {
    // for...of 以 code point 迭代；孤立 surrogate 會單獨出現
    const cp = ch.codePointAt(0) ?? 0;
    const isLone = cp >= 0xd800 && cp <= 0xdfff;
    const b = isLone ? 6 : jsonBytesOfCodePoint(cp);
    if (bytes + b > maxJsonBytes || units + ch.length > maxChars) break;
    bytes += b;
    units += ch.length;
    out += ch;
  }
  return out;
}
