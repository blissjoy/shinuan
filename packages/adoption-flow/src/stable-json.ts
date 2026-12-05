/**
 * 固定排序 JSON 序列化（物件鍵依 UTF-16 碼元排序、陣列保序、2 空格縮排、結尾單一換行、LF）。
 * 確保夾具逐位元可重現；零平台 API。
 */
function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (typeof value === 'object' && value !== null) {
    const source = value as Record<string, unknown>;
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) sorted[key] = sortValue(source[key]);
    return sorted;
  }
  return value;
}

export function stableStringify(value: unknown): string {
  return `${JSON.stringify(sortValue(value), null, 2)}\n`;
}
