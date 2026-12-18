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
 * 產生要掃描的解碼文字。一律以 UTF-8 解碼；含 NUL 位元組者（可能是 UTF-16 文字或二進位檔），
 * 另以 latin1、UTF-16LE、UTF-16BE 各解碼一次，UTF-16 兩種位元組序再各從第 0、第 1 個位元組起算，
 * 有無 BOM、奇數位移都涵蓋（Codex R1 B1：UTF-16 文字不得繞過掃描）。
 * @param {Buffer} bytes
 * @returns {string[]}
 */
export function decodeCandidates(bytes) {
  const texts = [bytes.toString('utf8')];
  if (!bytes.includes(0)) return texts;
  texts.push(bytes.toString('latin1'));
  for (const start of [0, 1]) {
    const part = bytes.subarray(start, start + ((bytes.length - start) & ~1));
    texts.push(part.toString('utf16le'));
    const swapped = Buffer.from(part);
    swapped.swap16();
    texts.push(swapped.toString('utf16le'));
  }
  return texts;
}

/**
 * 掃描範圍與限制（Codex R1 NB1）：只偵測 SECRET_PATTERNS 與 EMBEDDED_IMAGE_PATTERNS 列出的樣式。
 * 內嵌圖片只認 data:image URI、inlineData／mimeType 欄位、帶圖片檔頭的 base64（JPEG「/9j/」、PNG「iVBORw0KGgo」、
 * WebP／RIFF「UklGR」，其後至少 1000 個 base64 字元；GIF、BMP、AVIF 等其他格式檔頭不在此列），
 * 以及連續至少 20000 個 base64 字元；低於門檻、其他編碼或壓縮後的嵌入資料不會命中。
 * 因此「無命中」只代表未見上述樣式，不證明檔案不含機密或嵌入影像。
 * @param {Buffer} bytes
 * @returns {{ secrets: { pattern: string, count: number }[], embedded: { pattern: string, count: number }[] }}
 */
export function scanBuffer(bytes) {
  const texts = decodeCandidates(bytes);
  /** @param {[string, RegExp][]} patterns */
  const run = (patterns) => {
    /** @type {{ pattern: string, count: number }[]} */
    const hits = [];
    for (const [name, re] of patterns) {
      // 同一份內容的多種解碼取最大命中數，避免重複計算
      let count = 0;
      for (const t of texts) count = Math.max(count, (t.match(re) ?? []).length);
      if (count > 0) hits.push({ pattern: name, count });
    }
    return hits;
  };
  return { secrets: run(SECRET_PATTERNS), embedded: run(EMBEDDED_IMAGE_PATTERNS) };
}
