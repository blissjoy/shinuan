/**
 * 同一存檔資料夾之程序內跨實例互斥（SHINUAN-S3-02；PR #61 Code Review CR-02）。
 *
 * `save.tmp`／`save.bak`／`save.json`／`save.v1.bak` 為同資料夾共用檔案；若僅以 Repository 實例欄位排隊，
 * 指向同一資料夾之多個實例仍可能並行寫入同一 `save.tmp`、競爭 `rename`，甚至讓成功請求實際提交另一請求之內容。
 * 因此改以「正規化後之絕對資料夾路徑」為鍵之模組層級佇列，讓同一程序內所有實例之讀檔、遷移與寫檔
 * 遵循同一把鎖依序執行（不涵蓋跨程序；本機 Phase A 為單一程序）。
 */
import { resolve } from 'node:path';

const tails = new Map<string, Promise<void>>();

/** 存檔資料夾互斥鍵：絕對路徑；Windows 檔案系統不分大小寫，一律轉小寫。 */
export function saveDirectoryLockKey(directory: string): string {
  const absolute = resolve(directory);
  return process.platform === 'win32' ? absolute.toLowerCase() : absolute;
}

/**
 * 於指定存檔資料夾之互斥區段內執行 `task`（FIFO；前一操作失敗不影響後續排程）。
 *
 * 注意：此鎖不可重入；`task` 內不得再對同一資料夾呼叫 `withSaveDirectoryLock`（含 `JsonGameRepository` 之公開
 * `load`／`save`／`loadWithDiagnostics`），否則將互相等待。
 */
export function withSaveDirectoryLock<T>(directory: string, task: () => Promise<T>): Promise<T> {
  const key = saveDirectoryLockKey(directory);
  const previous = tails.get(key) ?? Promise.resolve();
  const run = previous.then(task);
  const tail = run.then(
    () => undefined,
    () => undefined,
  );
  tails.set(key, tail);
  // 佇列清空後移除鍵，避免長期累積
  void tail.then(() => {
    if (tails.get(key) === tail) tails.delete(key);
  });
  return run;
}

/** 目前持有或等待互斥之資料夾數（僅供測試觀察是否正確釋放）。 */
export function activeSaveDirectoryLockCount(): number {
  return tails.size;
}
