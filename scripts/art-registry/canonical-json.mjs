// SHINUAN-ART-DEV3（#272）｜登錄檔正規序列化（REG §3.3；DEV-2 `--check-format` 可共用）。
//
// 規則：UTF-8 無 BOM、LF、2 空白縮排、檔尾 1 個換行；`assets` 依 assetId、evidence-index 的 `files` 依 id
// 以 code point 遞增排序；物件鍵依 schema `properties` 宣告順序（未宣告的鍵依 code point 排在最後）；
// 不輸出值為預設的可選欄位（本工具從不產生未賦值的可選欄位，故以「不輸出 undefined」實現）。
// 同樣輸入必須產生位元組相同的輸出；輸出不含任何執行時間、PID 或絕對暫存路徑。

/** @typedef {Record<string, any>} SchemaNode */

/** code point 遞增比較（不受區域設定影響）。 */
export function compareCodePoint(a, b) {
  const ca = Array.from(String(a));
  const cb = Array.from(String(b));
  const n = Math.min(ca.length, cb.length);
  for (let i = 0; i < n; i += 1) {
    const d = /** @type {number} */ (ca[i].codePointAt(0)) - /** @type {number} */ (cb[i].codePointAt(0));
    if (d !== 0) return d;
  }
  return ca.length - cb.length;
}

/**
 * @param {SchemaNode} schema 完整 schema（含 $defs）
 */
export function createCanonicalizer(schema) {
  /** @param {SchemaNode | undefined} node */
  function resolve(node) {
    let cur = node;
    let guard = 0;
    while (cur && typeof cur === 'object' && typeof cur.$ref === 'string' && guard < 32) {
      const ref = cur.$ref;
      if (!ref.startsWith('#/')) return undefined;
      let target = schema;
      for (const part of ref.slice(2).split('/')) target = target?.[part];
      cur = target;
      guard += 1;
    }
    return cur;
  }

  /**
   * 展開 oneOf／anyOf／allOf 的分支（含 $ref），回傳所有可能的物件分支。
   * @param {SchemaNode | undefined} node
   * @param {number} depth
   * @returns {SchemaNode[]}
   */
  function branches(node, depth = 0) {
    const n = resolve(node);
    if (!n || typeof n !== 'object' || depth > 8) return [];
    const out = [n];
    for (const key of ['oneOf', 'anyOf', 'allOf']) {
      if (Array.isArray(n[key])) for (const b of n[key]) out.push(...branches(b, depth + 1));
    }
    return out;
  }

  /**
   * @param {SchemaNode | undefined} node
   * @param {any} value
   * @returns {SchemaNode | undefined} 與 value 最相符的物件分支
   */
  function pickObjectBranch(node, value) {
    const keys = Object.keys(value);
    const candidates = branches(node).filter((b) => b.properties && typeof b.properties === 'object');
    let best;
    let bestScore = -1;
    for (const b of candidates) {
      const props = Object.keys(b.properties);
      if (!keys.every((k) => props.includes(k))) continue;
      // const 值相符者優先（kind、type 等判別欄位）
      let score = 0;
      let consistent = true;
      for (const k of keys) {
        const p = resolve(b.properties[k]);
        if (p && 'const' in p) {
          if (p.const === value[k]) score += 100;
          else consistent = false;
        }
      }
      if (!consistent) continue;
      score += props.length === keys.length ? 1 : 0;
      if (score > bestScore) {
        best = b;
        bestScore = score;
      }
    }
    return best;
  }

  /**
   * @param {SchemaNode | undefined} node
   * @param {any} value
   * @returns {any}
   */
  function order(node, value) {
    if (Array.isArray(value)) {
      const itemNode = pickItems(node);
      return value.map((v) => order(itemNode, v));
    }
    if (value && typeof value === 'object') {
      const branch = pickObjectBranch(node, value);
      const declared = branch ? Object.keys(branch.properties) : [];
      const keys = Object.keys(value).filter((k) => value[k] !== undefined);
      const known = declared.filter((k) => keys.includes(k));
      const rest = keys.filter((k) => !declared.includes(k)).sort(compareCodePoint);
      /** @type {Record<string, any>} */
      const out = {};
      for (const k of [...known, ...rest]) {
        let childNode = branch?.properties?.[k];
        if (childNode === undefined && branch) {
          const ap = resolve(branch.additionalProperties);
          if (ap && typeof ap === 'object') childNode = ap;
        }
        if (childNode === undefined) {
          // `values` 這類自由物件：additionalProperties 位於同一節點內
          const self = resolve(node);
          const ap = resolve(self?.additionalProperties);
          if (ap && typeof ap === 'object') childNode = ap;
        }
        out[k] = order(childNode, value[k]);
      }
      return out;
    }
    return value;
  }

  /** @param {SchemaNode | undefined} node */
  function pickItems(node) {
    for (const b of branches(node)) {
      if (b.items) return b.items;
    }
    return undefined;
  }

  /**
   * 對文件做正規排序（assets／files 依 id 排序）並序列化。
   * @param {any} doc
   * @returns {string}
   */
  function serialize(doc) {
    const copy = structuredClone(doc);
    if (copy && typeof copy === 'object') {
      if (Array.isArray(copy.assets)) copy.assets.sort((a, b) => compareCodePoint(a.assetId, b.assetId));
      if (Array.isArray(copy.files) && copy.kind === 'evidence-index') {
        copy.files.sort((a, b) => compareCodePoint(a.id, b.id));
      }
    }
    const ordered = order(schema, copy);
    return `${JSON.stringify(ordered, null, 2)}\n`;
  }

  return { serialize, order };
}
