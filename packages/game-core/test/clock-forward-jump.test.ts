/**
 * #212 R1 時間調快偵測純函式測試（設計草案 §5.5 判定規則 1～5；§5.10 T-1～T-7、T-9、T-12）。
 * 一律使用固定數值，不讀主機時鐘。
 */
import { describe, expect, it } from 'vitest';
import { CLOCK_FORWARD_JUMP_THRESHOLD_MS, assessClockForwardJump } from '../src/index';

const T = 3_600_000;
const HOUR = 3_600_000;
const A = Object.freeze({ bootId: '7', elapsedMs: 1_000_000, wallMs: 1_765_500_000_000 });

function sample(wallDelta: number, elapsedDelta: number, bootId: string | null = '7') {
  return { wallMs: A.wallMs + wallDelta, monotonic: { bootId, elapsedMs: A.elapsedMs + elapsedDelta } };
}

describe('assessClockForwardJump（§5.10）', () => {
  it('門檻常數為 1 小時（Q20）', () => {
    expect(CLOCK_FORWARD_JUMP_THRESHOLD_MS).toBe(T);
  });

  it('T-1 monotonic 為 null → UNAVAILABLE（錨點為 null 時亦先判 UNAVAILABLE）', () => {
    expect(assessClockForwardJump(A, { wallMs: A.wallMs, monotonic: null })).toEqual({ kind: 'UNAVAILABLE' });
    expect(assessClockForwardJump(null, { wallMs: A.wallMs, monotonic: null })).toEqual({ kind: 'UNAVAILABLE' });
  });

  it('T-2 錨點為 null → NO_ANCHOR', () => {
    expect(assessClockForwardJump(null, sample(0, 0))).toEqual({ kind: 'NO_ANCHOR' });
  });

  it("T-3 bootId 由 '7' 變 '8' → REBOOTED", () => {
    expect(assessClockForwardJump(A, sample(5 * HOUR, 0, '8'))).toEqual({ kind: 'REBOOTED' });
  });

  it('T-4 bootId 為 null 且 elapsedMs 小於錨點 → REBOOTED', () => {
    expect(assessClockForwardJump(A, sample(0, -1, null))).toEqual({ kind: 'REBOOTED' });
    expect(assessClockForwardJump({ ...A, bootId: null }, sample(0, -500_000, null))).toEqual({ kind: 'REBOOTED' });
  });

  it('bootId 一方為 null 且單調時鐘未倒退 → 照常比對 drift', () => {
    expect(assessClockForwardJump(A, sample(2 * HOUR, 2 * HOUR, null))).toEqual({ kind: 'CONSISTENT', driftMs: 0 });
  });

  it('T-5 牆上時鐘與單調時鐘都 +2 小時 → CONSISTENT，drift 0', () => {
    expect(assessClockForwardJump(A, sample(2 * HOUR, 2 * HOUR))).toEqual({ kind: 'CONSISTENT', driftMs: 0 });
  });

  it('T-6 牆上時鐘 +T、單調時鐘 +0（剛好等於門檻）→ CONSISTENT', () => {
    expect(assessClockForwardJump(A, sample(T, 0))).toEqual({ kind: 'CONSISTENT', driftMs: T });
  });

  it('T-7 牆上時鐘 +T+1、單調時鐘 +0 → FORWARD_JUMP', () => {
    expect(assessClockForwardJump(A, sample(T + 1, 0))).toEqual({ kind: 'FORWARD_JUMP', driftMs: T + 1 });
  });

  it('T-9 牆上時鐘 −3 小時、單調時鐘 +0 → CONSISTENT（負 drift）；調回 +0 → drift 0', () => {
    expect(assessClockForwardJump(A, sample(-3 * HOUR, 0))).toEqual({ kind: 'CONSISTENT', driftMs: -3 * HOUR });
    expect(assessClockForwardJump(A, sample(0, 0))).toEqual({ kind: 'CONSISTENT', driftMs: 0 });
  });

  it('T-12 時區由 +480 改為 −300、UTC 不變 → CONSISTENT（時區不參與判定）', () => {
    const taipei = { ...sample(10 * 60_000, 10 * 60_000), timezoneOffsetMinutes: 480 };
    const newYork = { ...sample(10 * 60_000, 10 * 60_000), timezoneOffsetMinutes: -300 };
    expect(assessClockForwardJump(A, taipei)).toEqual({ kind: 'CONSISTENT', driftMs: 0 });
    expect(assessClockForwardJump(A, newYork)).toEqual({ kind: 'CONSISTENT', driftMs: 0 });
  });

  it('可注入門檻；結果凍結且不修改輸入', () => {
    const anchor = { ...A };
    const s = sample(10_001, 0);
    const result = assessClockForwardJump(anchor, s, 10_000);
    expect(result).toEqual({ kind: 'FORWARD_JUMP', driftMs: 10_001 });
    expect(Object.isFrozen(result)).toBe(true);
    expect(anchor).toEqual(A);
    expect(s).toEqual(sample(10_001, 0));
  });
});
