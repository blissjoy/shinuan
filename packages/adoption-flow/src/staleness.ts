/**
 * 夾具過期偵測（E5）：將已提交之夾具文字與即時重新產生之文字逐位元比對。
 * 不一致時回傳提示訊息，載明更新指令 `pnpm fixture:core`。
 */
export const FIXTURE_UPDATE_COMMAND = 'pnpm fixture:core' as const;

export type FixtureStalenessResult =
  | { readonly upToDate: true }
  | { readonly upToDate: false; readonly message: string; readonly firstDifferenceIndex: number };

/** 將 CRLF 正規化為 LF（`core.autocrlf=true` 之 Windows 檢出會把夾具變成 CRLF；其餘內容不得改動）。 */
export function normalizeLineEndings(text: string): string {
  return text.split('\r\n').join('\n');
}

export function checkFixtureStaleness(committedRawText: string, regeneratedText: string): FixtureStalenessResult {
  const committedText = normalizeLineEndings(committedRawText);
  if (committedText === regeneratedText) return { upToDate: true };
  const limit = Math.min(committedText.length, regeneratedText.length);
  let index = 0;
  while (index < limit && committedText.charCodeAt(index) === regeneratedText.charCodeAt(index)) index += 1;
  return {
    upToDate: false,
    firstDifferenceIndex: index,
    message: `測試資料已過期（首個差異位於第 ${index} 個字元），執行 \`${FIXTURE_UPDATE_COMMAND}\` 更新，並於 PR 說明差異後交 PO 核准。`,
  };
}
