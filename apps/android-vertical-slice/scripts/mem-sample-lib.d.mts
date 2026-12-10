export interface MemSample {
  totalPssKb: number | null;
  javaHeapKb: number | null;
  nativeHeapKb: number | null;
}
export interface MemSummary {
  samples: number;
  failedSamples: number;
  requestedIntervalMs: number;
  actualAvgIntervalMs: number | null;
  peak: MemSample;
}
export function parseMeminfo(raw: string): MemSample;
export function parsePid(out: string): number | null;
export function pidStable(before: number | null, after: number | null): boolean;
export function hasOom(log: string): boolean;
export function createMemTracker(): {
  add(sample: MemSample, atMs: number): void;
  summary(requestedIntervalMs: number): MemSummary;
};
