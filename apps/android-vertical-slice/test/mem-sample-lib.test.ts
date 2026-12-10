import { describe, expect, it } from 'vitest';
import { createMemTracker, hasOom, parseMeminfo, parsePid, pidStable } from '../scripts/mem-sample-lib.mjs';

const RAW = `Applications Memory Usage (in Kilobytes):
 ** MEMINFO in pid 1234 [com.shinuan.vslice] **
                   Pss  Private
                Total   Dirty
  Native Heap    51234    51000
  Dalvik Heap    9000     8000
        Java Heap:    20456
      Native Heap:    51234
     Graphics:    1000
       TOTAL PSS:   250000            TOTAL RSS:   300000
`;

describe('mem-sample-lib', () => {
  it('parseMeminfo 解析三個欄位；缺失為 null', () => {
    expect(parseMeminfo(RAW)).toEqual({ totalPssKb: 250000, javaHeapKb: 20456, nativeHeapKb: 51234 });
    expect(parseMeminfo('')).toEqual({ totalPssKb: null, javaHeapKb: null, nativeHeapKb: null });
  });
  it('parsePid／pidStable', () => {
    expect(parsePid('1234\n')).toBe(1234);
    expect(parsePid('')).toBeNull();
    expect(pidStable(1234, 1234)).toBe(true);
    expect(pidStable(1234, 4321)).toBe(false);
    expect(pidStable(null, null)).toBe(false);
  });
  it('hasOom', () => {
    expect(hasOom('E AndroidRuntime: java.lang.OutOfMemoryError: x')).toBe(true);
    expect(hasOom('ok')).toBe(false);
  });
  it('tracker 取峰值、間隔，並忽略全空取樣', () => {
    const t = createMemTracker();
    t.add({ totalPssKb: 100, javaHeapKb: 10, nativeHeapKb: 50 }, 1000);
    t.add({ totalPssKb: null, javaHeapKb: null, nativeHeapKb: null }, 2000);
    t.add({ totalPssKb: 300, javaHeapKb: 5, nativeHeapKb: 70 }, 3000);
    t.add({ totalPssKb: 200, javaHeapKb: 30, nativeHeapKb: null }, 5000);
    expect(t.summary(2000)).toEqual({
      samples: 3,
      failedSamples: 1,
      requestedIntervalMs: 2000,
      actualAvgIntervalMs: 2000,
      peak: { totalPssKb: 300, javaHeapKb: 30, nativeHeapKb: 70 },
    });
  });
});
