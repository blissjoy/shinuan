/**
 * Canonical JSON 序列化（PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §2.3 第 1 點）。
 *
 * 規則（JS／Kotlin／Swift 橋接層須逐條一致）：
 * 1. 物件鍵一律依 UTF-16 code unit 升冪排序（等同 `Array.prototype.sort()` 預設比較）。
 * 2. `undefined` 一律正規化為 `null`（物件欄位與陣列元素皆同；物件欄位不省略）。
 * 3. 無空白；字串與有限數值採 `JSON.stringify` 標準轉義與數值格式，`-0` 輸出為 `0`。
 * 4. 非有限數值（`NaN`／`Infinity`）、函式、`symbol`、`bigint` 一律拋錯，不得靜默產生歧義鍵。
 */

export function canonicalJson(value: unknown): string {
  if (value === undefined || value === null) return 'null';
  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number': {
      if (!Number.isFinite(value)) throw new TypeError(`canonicalJson：不支援非有限數值 ${String(value)}`);
      return Object.is(value, -0) ? '0' : JSON.stringify(value);
    }
    case 'string':
      return JSON.stringify(value);
    case 'object': {
      if (Array.isArray(value)) {
        return `[${value.map((item: unknown) => canonicalJson(item)).join(',')}]`;
      }
      const record = value as Record<string, unknown>;
      const keys = Object.keys(record).sort();
      return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(record[k])}`).join(',')}}`;
    }
    default:
      throw new TypeError(`canonicalJson：不支援之型別 ${typeof value}`);
  }
}
