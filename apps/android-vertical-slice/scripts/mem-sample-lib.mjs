/**
 * #190 第 1 段 (c)：measure-stage-load.mjs `--mem` 用的純函式（無 I/O，Node 單元測試可載入）。
 * 解析 `dumpsys meminfo <pkg>`（參考 verify-s21.mjs meminfo()）、`pidof` 輸出，並彙總峰值。
 */

/** 解析 dumpsys meminfo 輸出；找不到的欄位為 null。單位 KB。 */
export function parseMeminfo(raw) {
  const text = typeof raw === 'string' ? raw : '';
  const num = (re) => {
    const m = re.exec(text);
    return m ? Number(m[1]) : null;
  };
  return {
    totalPssKb: num(/TOTAL PSS:\s+(\d+)/) ?? num(/^\s*TOTAL\s+(\d+)/m),
    javaHeapKb: num(/Java Heap:\s+(\d+)/),
    nativeHeapKb: num(/Native Heap:\s+(\d+)/),
  };
}

/** 解析 `pidof`／`ps` 輸出之第一個 PID；沒有則回傳 null。 */
export function parsePid(out) {
  const m = /(\d+)/.exec(typeof out === 'string' ? out : '');
  return m ? Number(m[1]) : null;
}

/** PID 是否在載入前後保持不變（任一側缺失視為變動；PIT-009）。 */
export function pidStable(before, after) {
  return before !== null && after !== null && before === after;
}

/** 偵測 logcat 是否出現 OutOfMemoryError。 */
export function hasOom(log) {
  return /OutOfMemoryError/.test(typeof log === 'string' ? log : '');
}

/** 取樣彙總器：記錄各欄位峰值、取樣數與實際平均間隔（毫秒時間戳由呼叫端提供）。 */
export function createMemTracker() {
  const peak = { totalPssKb: null, javaHeapKb: null, nativeHeapKb: null };
  let count = 0;
  let failed = 0;
  let firstAt = null;
  let lastAt = null;
  return {
    add(sample, atMs) {
      const values = [sample.totalPssKb, sample.javaHeapKb, sample.nativeHeapKb];
      if (values.every((v) => v === null)) {
        failed += 1;
        return;
      }
      count += 1;
      if (firstAt === null) firstAt = atMs;
      lastAt = atMs;
      for (const k of Object.keys(peak)) {
        const v = sample[k];
        if (v !== null && (peak[k] === null || v > peak[k])) peak[k] = v;
      }
    },
    summary(requestedIntervalMs) {
      return {
        samples: count,
        failedSamples: failed,
        requestedIntervalMs,
        actualAvgIntervalMs: count > 1 ? Math.round((lastAt - firstAt) / (count - 1)) : null,
        peak: { ...peak },
      };
    },
  };
}
