/**
 * #395：程序被結束時，舞台槽位暫存圖（`cache/rive-slots`）沒有機會刪除，下次啟動時清掉。
 * 目前這隻貓可重用的一組由 `stage-cache-store.ts` 留下；沒有可用清單時整個資料夾清空。
 *
 * 會刪檔，所以只能在本次程序寫入第一個槽位檔之前做，且只做一次：之後的呼叫（啟動重試、Activity 重建）
 * 拿回同一個結果，不再刪檔。清理失敗只寫警告，不擋啟動。
 * 懸浮窗服務讀的是 `filesDir/overlay-active` 的副本，不受影響。
 */
export function createStartupSlotCleanup(
  clear: () => Promise<unknown>,
  warn: (message: string) => void,
): () => Promise<void> {
  let done: Promise<void> | null = null;
  return () =>
    (done ??= (async () => {
      try {
        await clear();
      } catch (e) {
        warn(`清除上次留下的槽位暫存圖失敗：${e instanceof Error ? e.message : String(e)}`);
      }
    })());
}
