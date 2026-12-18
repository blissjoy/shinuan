// SHINUAN-ART-DEV3（#272）S4｜證據副本入庫前的機密掃描與內嵌圖片偵測（設計 §7.2、§7.3；PO 裁定 Q16 A：任何命中整批停止）。
// 只回報樣式名稱與命中次數，絕不回傳命中的內容。純函式。

/** @type {[string, RegExp][]} 機密樣式（設計 §7.2；與 schema safeText 的權杖樣式同源再加上關鍵字樣式）。 */
export const SECRET_PATTERNS = [
  ['github-token（ghp_／gho_／ghs_／github_pat_）', /(?:ghp_|gho_|ghs_|github_pat_)/g],
  ['slack-token（xoxb-／xoxp-）', /xox[bp]-/g],
  ['aws-access-key（AKIA）', /AKIA[0-9A-Z]{16}/g],
  ['pem-block（-----BEGIN）', /-----BEGIN/g],
  ['google-oauth-token（ya29.）', /ya29\./g],
  ['google-api-key（AIza）', /AIza[0-9A-Za-z_-]{35}/g],
  ['關鍵字 refresh_token', /refresh_token/g],
  ['關鍵字 client_secret', /client_secret/g],
  ['關鍵字 access_token', /access_token/g],
  ['環境變數指派（*_KEY=）', /^[A-Z0-9_]*_KEY=/gm],
];

/** @type {[string, RegExp][]} 內嵌圖片樣式（設計 §7.3）。 */
export const EMBEDDED_IMAGE_PATTERNS = [
  ['data:image/ URI', /data:image\//g],
  ['"inlineData"', /"inlineData"/g],
  ['"mimeType":"image/', /"mimeType"\s*:\s*"image\//g],
  ['base64 圖片檔頭＋至少 1000 個 base64 字元', /(?:\/9j\/|iVBORw0KGgo|UklGR)[A-Za-z0-9+/]{1000,}/g],
  ['連續 20000 個以上 base64 字元', /[A-Za-z0-9+/=]{20000,}/g],
];

/** 機密掃描方法名稱（寫進 evidence-index 的 secretScan.method）。 */
export const SECRET_SCAN_METHOD = `DEV-3 art-registry 樣式表 v1（${SECRET_PATTERNS.length} 種機密樣式＋${EMBEDDED_IMAGE_PATTERNS.length} 種內嵌圖片樣式）`;

/**
 * @param {Buffer} bytes
 * @returns {{ secrets: { pattern: string, count: number }[], embedded: { pattern: string, count: number }[] }}
 */
export function scanBuffer(bytes) {
  const texts = [bytes.toString('utf8')];
  // 含 NUL 者視為非文字檔：另以 latin1 再掃一次
  if (bytes.includes(0)) texts.push(bytes.toString('latin1'));
  /** @param {[string, RegExp][]} patterns */
  const run = (patterns) => {
    /** @type {{ pattern: string, count: number }[]} */
    const hits = [];
    for (const [name, re] of patterns) {
      let count = 0;
      for (const t of texts) count += (t.match(re) ?? []).length;
      if (count > 0) hits.push({ pattern: name, count });
    }
    return hits;
  };
  return { secrets: run(SECRET_PATTERNS), embedded: run(EMBEDDED_IMAGE_PATTERNS) };
}
