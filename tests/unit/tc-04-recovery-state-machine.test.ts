/**
 * TC-04：健康救援狀態機完整邊界＋CarePause＋指令後即時重評（P1-4）＋TC-09 B-2／C 關鍵分段對帳
 * （Master PRD v2.1.31 §8.E.2 TC-04、TC-09 B-2／C、§8.C.1 步驟 5、P1-4、§4.2；SPEC-02 設計 §3.3、§4；
 *  PO 決策 S2-02 §2 #2～#4；派工包 §2 第 2 點、AC3）。
 *
 * TC-09 劇本中之「照護後」需求值一律直接取自 PRD 原文（以 `setNeedsAt` 設定後即時重評），本測試不實作商品或經濟規則。
 */
import { describe, expect, it } from 'vitest';
import type { GameEvent, PetState, RecoveryStateChangedEvent } from '../../packages/contracts/src/index';
import {
  TimeEngineError,
  advancePetStateTo,
  evaluateRecoveryState,
  toggleCarePause,
} from '../../packages/game-core/src/index';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE, localToUtcMs } from '../../packages/game-core/test/time-helpers';
import { advanceThrough, makeHealthPet, setNeedsAt } from '../../packages/game-core/test/health-helpers';

const TZ = 480;
const EPS = 1e-9;
const DAY1_0800 = localToUtcMs(TZ, 2026, 3, 10, 8);

function at(day: number, hour: number, minute = 0): number {
  return localToUtcMs(TZ, 2026, 3, 9 + day, hour, minute);
}

function recoveryEvents(events: readonly GameEvent[]): RecoveryStateChangedEvent[] {
  return events.filter((e): e is RecoveryStateChangedEvent => e.type === 'RecoveryStateChanged');
}

function segAt<T extends { readonly toTimestamp: number }>(segments: readonly T[], t: number): T {
  const found = segments.find((s) => Math.abs(s.toTimestamp - t) <= 1e-3);
  expect(found, `segment ending at ${t}`).toBeDefined();
  return found!;
}

function close(actual: number, expected: number, eps = EPS): void {
  expect(Math.abs(actual - expected), `actual ${actual} vs expected ${expected}`).toBeLessThan(eps);
}

function expectTimeEngineError(fn: () => unknown, code: string): void {
  let caught: unknown;
  try {
    fn();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(TimeEngineError);
  expect((caught as TimeEngineError).code).toBe(code);
}

describe('TC-04-1：health = 40 不進 CRITICAL、health = 39 進入 CRITICAL（僅此轉換歸零 Boost 累計）', () => {
  it('evaluateRecoveryState：health = 40 維持 NORMAL、無事件、回傳原 pet', () => {
    const pet = makeHealthPet({ lastSimulatedAt: DAY1_0800, health: 40, needs: { hunger: 30, hydration: 30, mood: 60 } });
    const r = evaluateRecoveryState(pet, DAY1_0800);
    expect(r.pet).toBe(pet);
    expect(r.events).toEqual([]);
  });

  it('evaluateRecoveryState：health = 39 → CRITICAL，事件時間戳為指令時間，Boost 累計歸零', () => {
    const pet = makeHealthPet({
      lastSimulatedAt: DAY1_0800,
      health: 39,
      needs: { hunger: 30, hydration: 30, mood: 60 },
      recoveryBoostAccumulatedHours: 0.75,
    });
    const r = evaluateRecoveryState(pet, DAY1_0800 + 5);
    expect(r.pet.recoveryState).toBe('CRITICAL');
    expect(r.pet.recoveryBoostAccumulatedHours).toBe(0);
    expect(r.events).toEqual([{ type: 'RecoveryStateChanged', timestamp: DAY1_0800 + 5, from: 'NORMAL', to: 'CRITICAL' }]);
  });

  it('advancePetStateTo：health = 40 且無扣血（需求充足）推進 6h 仍為 NORMAL', () => {
    const pet = makeHealthPet({ lastSimulatedAt: DAY1_0800, health: 40, needs: { hunger: 100, hydration: 100, mood: 100 } });
    const r = advancePetStateTo(pet, DAY1_0800 + 6 * MS_PER_HOUR, TZ);
    expect(r.pet.health).toBe(40);
    expect(r.pet.recoveryState).toBe('NORMAL');
    expect(recoveryEvents(r.events)).toEqual([]);
  });

  it('advancePetStateTo：飢餓扣血自 41 跨越 40 → 於 40.0 精確交點轉 CRITICAL，分段推進事件時間戳一致', () => {
    const pet = makeHealthPet({ lastSimulatedAt: DAY1_0800, health: 41, needs: { hunger: 10, hydration: 100, mood: 100 } });
    const r = advancePetStateTo(pet, DAY1_0800 + 2 * MS_PER_HOUR, TZ);
    const crossing = DAY1_0800 + 0.5 * MS_PER_HOUR;
    expect(recoveryEvents(r.events)).toEqual([{ type: 'RecoveryStateChanged', timestamp: crossing, from: 'NORMAL', to: 'CRITICAL' }]);
    close(r.pet.health, 37);
    // 分段（於 40.0 交點正好切開）事件時間戳與數值一致
    const a = advancePetStateTo(pet, crossing, TZ);
    expect(a.pet.health).toBe(40);
    expect(a.pet.recoveryState).toBe('NORMAL');
    const b = advancePetStateTo(a.pet, DAY1_0800 + 2 * MS_PER_HOUR, TZ);
    expect(recoveryEvents(b.events)).toEqual([{ type: 'RecoveryStateChanged', timestamp: crossing, from: 'NORMAL', to: 'CRITICAL' }]);
    close(b.pet.health, r.pet.health);
  });

  it('BOOST 中斷退回 CRITICAL 不歸零（僅 NORMAL → CRITICAL 歸零）', () => {
    const pet = makeHealthPet({
      lastSimulatedAt: DAY1_0800,
      health: 20,
      recoveryState: 'RECOVERY_BOOST',
      recoveryBoostAccumulatedHours: 0.5,
      needs: { hunger: 45, hydration: 80, mood: 60 },
    });
    const r = evaluateRecoveryState(pet, DAY1_0800);
    expect(r.pet.recoveryState).toBe('CRITICAL');
    expect(r.pet.recoveryBoostAccumulatedHours).toBe(0.5);
  });
});

describe('TC-04-2：餵食補水達 50/50 進入 RECOVERY_BOOST（按 actualHours 計算）', () => {
  it('CRITICAL 照護至 70/70 → BOOST；1.5h 回血 +15、累計 1.5h', () => {
    const critical = makeHealthPet({
      lastSimulatedAt: DAY1_0800,
      health: 15,
      recoveryState: 'CRITICAL',
      needs: { hunger: 10, hydration: 10, mood: 50 },
    });
    const cared = evaluateRecoveryState({ ...critical, needs: { hunger: 70, hydration: 70, mood: 50 } }, DAY1_0800);
    expect(cared.events).toEqual([{ type: 'RecoveryStateChanged', timestamp: DAY1_0800, from: 'CRITICAL', to: 'RECOVERY_BOOST' }]);
    const r = advancePetStateTo(cared.pet, DAY1_0800 + 1.5 * MS_PER_HOUR, TZ);
    close(r.pet.health, 30);
    close(r.pet.recoveryBoostAccumulatedHours, 1.5);
    expect(r.pet.recoveryState).toBe('RECOVERY_BOOST');
    // 夜間不減免回血速率
    const night = localToUtcMs(TZ, 2026, 3, 10, 23, 30);
    const nightPet = makeHealthPet({
      lastSimulatedAt: night,
      health: 15,
      recoveryState: 'RECOVERY_BOOST',
      needs: { hunger: 70, hydration: 70, mood: 50 },
    });
    close(advancePetStateTo(nightPet, night + MS_PER_HOUR, TZ).pet.health, 25);
  });

  it('外部快照正好 50/50 → 依 >= 50 - ε 轉 BOOST；模擬區段起點需求 50.0 衰退中 → 於 t_start 乾淨退回 CRITICAL（PO §2 #3）', () => {
    const critical = makeHealthPet({
      lastSimulatedAt: DAY1_0800,
      health: 15,
      recoveryState: 'CRITICAL',
      recoveryBoostAccumulatedHours: 0.4,
      needs: { hunger: 50, hydration: 50, mood: 50 },
    });
    const snap = evaluateRecoveryState(critical, DAY1_0800);
    expect(snap.pet.recoveryState).toBe('RECOVERY_BOOST');
    const r = advancePetStateTo(snap.pet, DAY1_0800 + MS_PER_HOUR, TZ, { traceSegments: true });
    expect(recoveryEvents(r.events)).toEqual([
      { type: 'RecoveryStateChanged', timestamp: DAY1_0800, from: 'RECOVERY_BOOST', to: 'CRITICAL' },
    ]);
    expect(r.pet.health).toBe(15);
    expect(r.pet.recoveryBoostAccumulatedHours).toBe(0.4);
    expect(r.segments.every((s) => s.recoveryState === 'CRITICAL')).toBe(true);
  });

  it('模擬區段起點 CRITICAL 且需求正好 50.0 衰退中：不得同一 t_start 轉入又退回（零 RecoveryStateChanged）', () => {
    const critical = makeHealthPet({
      lastSimulatedAt: DAY1_0800,
      health: 15,
      recoveryState: 'CRITICAL',
      needs: { hunger: 50, hydration: 80, mood: 50 },
    });
    const r = advancePetStateTo(critical, DAY1_0800 + MS_PER_HOUR, TZ);
    expect(recoveryEvents(r.events)).toEqual([]);
    expect(r.pet.recoveryState).toBe('CRITICAL');
    expect(r.pet.health).toBe(15);
  });
});

describe('TC-04-3：中途飢餓跌至 49 暫停並保留已累計時數，重新餵食後繼續累計', () => {
  it('BOOST：hunger 54 → 50（1h）退回 CRITICAL 保留 1.0h；跌至 49 仍保留；重新餵食後再 1h 用滿 2.0h 轉 NATURAL', () => {
    const boost = makeHealthPet({
      lastSimulatedAt: DAY1_0800,
      health: 12,
      recoveryState: 'RECOVERY_BOOST',
      needs: { hunger: 54, hydration: 100, mood: 60 },
    });
    const r1 = advancePetStateTo(boost, DAY1_0800 + 1.25 * MS_PER_HOUR, TZ);
    expect(recoveryEvents(r1.events)).toEqual([
      { type: 'RecoveryStateChanged', timestamp: DAY1_0800 + MS_PER_HOUR, from: 'RECOVERY_BOOST', to: 'CRITICAL' },
    ]);
    close(r1.pet.needs.hunger, 49);
    close(r1.pet.health, 22);
    close(r1.pet.recoveryBoostAccumulatedHours, 1.0);
    expect(r1.pet.recoveryState).toBe('CRITICAL');

    const t2 = DAY1_0800 + 1.25 * MS_PER_HOUR;
    const refed = setNeedsAt(r1.pet, t2, TZ, { hunger: 90 });
    expect(refed.recoveryState).toBe('RECOVERY_BOOST');
    close(refed.recoveryBoostAccumulatedHours, 1.0);
    const r2 = advancePetStateTo(refed, t2 + 3 * MS_PER_HOUR, TZ);
    expect(recoveryEvents(r2.events)).toEqual([
      { type: 'RecoveryStateChanged', timestamp: t2 + MS_PER_HOUR, from: 'RECOVERY_BOOST', to: 'NATURAL_RECOVERY' },
    ]);
    expect(r2.pet.recoveryBoostAccumulatedHours).toBe(2);
    expect(r2.pet.recoveryState).toBe('NATURAL_RECOVERY');
  });
});

describe('TC-04-4：用滿 2.0h 後即使 health = 30 且未達 60/60/70 亦轉 NATURAL_RECOVERY，絕不卡死或重置', () => {
  it('夜間 BOOST 2h：10 → 30 轉 NATURAL（需求 52.6 < 60 暫停回血），續推 24h 不退回 CRITICAL、累計維持 2.0', () => {
    const night = localToUtcMs(TZ, 2026, 3, 10, 0);
    const critical = makeHealthPet({
      lastSimulatedAt: night,
      health: 10,
      recoveryState: 'CRITICAL',
      needs: { hunger: 55, hydration: 55, mood: 30 },
    });
    const start = evaluateRecoveryState(critical, night).pet;
    expect(start.recoveryState).toBe('RECOVERY_BOOST');
    const r = advancePetStateTo(start, night + 2 * MS_PER_HOUR, TZ);
    expect(r.pet.health).toBe(30);
    expect(r.pet.recoveryState).toBe('NATURAL_RECOVERY');
    expect(r.pet.recoveryBoostAccumulatedHours).toBe(2);
    close(r.pet.needs.hunger, 52.6);
    const later = advancePetStateTo(r.pet, night + 2 * MS_PER_HOUR + MS_PER_DAY, TZ);
    expect(later.pet.recoveryState).toBe('NATURAL_RECOVERY');
    expect(later.pet.recoveryBoostAccumulatedHours).toBe(2);
    expect(recoveryEvents(later.events)).toEqual([]);
    // 需求跌破 20 後飢餓扣血仍至保護下限 10 停住，但維持 NATURAL_RECOVERY（不回 CRITICAL）
    expect(later.pet.health).toBe(10);
    // 重新餵食至 60/60 且 Mood >= 70 → +2.5/hr 自然回血
    const t = night + 2 * MS_PER_HOUR + MS_PER_DAY;
    const cared = setNeedsAt(later.pet, t, TZ, { hunger: 100, hydration: 100, mood: 100 });
    expect(cared.recoveryState).toBe('NATURAL_RECOVERY');
    close(advancePetStateTo(cared, t + MS_PER_HOUR, TZ).pet.health, 12.5);
  });

  it('外部快照：BOOST 且累計 >= 2.0 → 立即 NATURAL_RECOVERY', () => {
    const pet = makeHealthPet({
      lastSimulatedAt: DAY1_0800,
      health: 30,
      recoveryState: 'RECOVERY_BOOST',
      recoveryBoostAccumulatedHours: 2,
      needs: { hunger: 30, hydration: 30, mood: 30 },
    });
    const r = evaluateRecoveryState(pet, DAY1_0800);
    expect(r.pet.recoveryState).toBe('NATURAL_RECOVERY');
    expect(r.pet.recoveryBoostAccumulatedHours).toBe(2);
  });
});

describe('TC-04-5：單步跨越 40 與上限 100 Clamp', () => {
  it('BOOST 單步自 35 上升跨越 40 至 45（無低心情扣血）', () => {
    const pet = makeHealthPet({
      lastSimulatedAt: DAY1_0800,
      health: 35,
      recoveryState: 'RECOVERY_BOOST',
      needs: { hunger: 100, hydration: 100, mood: 100 },
    });
    const r = advancePetStateTo(pet, DAY1_0800 + MS_PER_HOUR, TZ, { traceSegments: true });
    close(r.pet.health, 45);
    expect(r.segments.some((s) => s.thresholdHits.some((h) => h.field === 'health' && h.threshold === 40))).toBe(true);
    expect(r.pet.recoveryState).toBe('RECOVERY_BOOST');
  });

  it('BOOST 95 → 100 於 0.5h 精確 Clamp、轉 NORMAL 並歸零累計；續推不超過 100', () => {
    const pet = makeHealthPet({
      lastSimulatedAt: DAY1_0800,
      health: 95,
      recoveryState: 'RECOVERY_BOOST',
      recoveryBoostAccumulatedHours: 0.3,
      needs: { hunger: 100, hydration: 100, mood: 100 },
    });
    const r = advancePetStateTo(pet, DAY1_0800 + 2 * MS_PER_HOUR, TZ);
    expect(r.pet.health).toBe(100);
    expect(r.pet.recoveryState).toBe('NORMAL');
    expect(r.pet.recoveryBoostAccumulatedHours).toBe(0);
    expect(recoveryEvents(r.events)).toEqual([
      { type: 'RecoveryStateChanged', timestamp: DAY1_0800 + 0.5 * MS_PER_HOUR, from: 'RECOVERY_BOOST', to: 'NORMAL' },
    ]);
  });

  it('NATURAL 99 → 100（+2.5/hr，0.4h）Clamp 並轉 NORMAL', () => {
    const pet = makeHealthPet({
      lastSimulatedAt: DAY1_0800,
      health: 99,
      recoveryState: 'NATURAL_RECOVERY',
      recoveryBoostAccumulatedHours: 2,
      needs: { hunger: 100, hydration: 100, mood: 100 },
    });
    const r = advancePetStateTo(pet, DAY1_0800 + MS_PER_HOUR, TZ);
    expect(r.pet.health).toBe(100);
    expect(r.pet.recoveryState).toBe('NORMAL');
    expect(r.pet.recoveryBoostAccumulatedHours).toBe(0);
    expect(recoveryEvents(r.events)[0]!.timestamp).toBe(DAY1_0800 + 0.4 * MS_PER_HOUR);
  });

  it('外部快照：任一非 NORMAL 狀態 health >= 100 → NORMAL 並歸零累計', () => {
    for (const state of ['CRITICAL', 'RECOVERY_BOOST', 'NATURAL_RECOVERY'] as const) {
      const pet = makeHealthPet({ lastSimulatedAt: DAY1_0800, health: 100, recoveryState: state, recoveryBoostAccumulatedHours: 1 });
      const r = evaluateRecoveryState(pet, DAY1_0800);
      expect(r.pet.recoveryState).toBe('NORMAL');
      expect(r.pet.recoveryBoostAccumulatedHours).toBe(0);
    }
  });
});

describe('evaluateRecoveryState（P1-4）：低心情計時即時重置與 Fail-Closed', () => {
  it('mood >= 40 → 兩計時歸零；20 <= mood < 40 → 僅 below20Hours 歸零；mood < 20 → 不變', () => {
    const base = { lastSimulatedAt: DAY1_0800, lowMoodDuration: { below40Hours: 50, below20Hours: 30 } };
    const r45 = evaluateRecoveryState(makeHealthPet({ ...base, needs: { mood: 45 } }), DAY1_0800);
    expect(r45.pet.lowMoodDuration).toEqual({ below40Hours: 0, below20Hours: 0 });
    const r40 = evaluateRecoveryState(makeHealthPet({ ...base, needs: { mood: 40 } }), DAY1_0800);
    expect(r40.pet.lowMoodDuration).toEqual({ below40Hours: 0, below20Hours: 0 });
    const r30 = evaluateRecoveryState(makeHealthPet({ ...base, needs: { mood: 30 } }), DAY1_0800);
    expect(r30.pet.lowMoodDuration).toEqual({ below40Hours: 50, below20Hours: 0 });
    const p10 = makeHealthPet({ ...base, needs: { mood: 10 } });
    const r10 = evaluateRecoveryState(p10, DAY1_0800);
    expect(r10.pet).toBe(p10);
    expect(r10.events).toEqual([]);
  });

  it('NORMAL 39 → CRITICAL → 需求 >= 50 立即 BOOST（同一時間戳兩筆事件依序）', () => {
    const pet = makeHealthPet({ lastSimulatedAt: DAY1_0800, health: 39, needs: { hunger: 80, hydration: 80, mood: 80 } });
    const r = evaluateRecoveryState(pet, DAY1_0800);
    expect(r.events.map((e) => (e as RecoveryStateChangedEvent).to)).toEqual(['CRITICAL', 'RECOVERY_BOOST']);
    expect(r.pet.recoveryState).toBe('RECOVERY_BOOST');
  });

  it('非法輸入拋 TimeEngineError', () => {
    const pet = makeHealthPet({ lastSimulatedAt: DAY1_0800 });
    expectTimeEngineError(() => evaluateRecoveryState(pet, Number.NaN), 'INVALID_TIMESTAMP');
    const bads: unknown[] = [
      { ...pet, recoveryState: 'DEAD' },
      { ...pet, recoveryBoostAccumulatedHours: 2.5 },
      { ...pet, recoveryBoostAccumulatedHours: -0.1 },
      { ...pet, lowMoodDuration: { below40Hours: -1, below20Hours: 0 } },
      { ...pet, lowMoodDuration: { below40Hours: 0, below20Hours: Number.NaN } },
      { ...pet, lowMoodDuration: null },
    ];
    for (const bad of bads) {
      expectTimeEngineError(() => evaluateRecoveryState(bad as PetState, DAY1_0800), 'INVALID_PET_STATE');
      expectTimeEngineError(() => advancePetStateTo(bad as PetState, DAY1_0800 + 1000, TZ), 'INVALID_PET_STATE');
    }
  });
});

describe('CarePause：toggleCarePause（PO 決策 §2 #4）', () => {
  const needs = { hunger: 40, hydration: 40, mood: 30 };

  it('非法輸入拋 TimeEngineError', () => {
    const pet = makeHealthPet({ lastSimulatedAt: DAY1_0800, needs });
    expectTimeEngineError(() => toggleCarePause(pet, 'yes' as unknown as boolean, DAY1_0800, TZ), 'INVALID_OPTIONS');
    expectTimeEngineError(() => toggleCarePause(pet, true, Number.POSITIVE_INFINITY, TZ), 'INVALID_TIMESTAMP');
    expectTimeEngineError(() => toggleCarePause(pet, true, DAY1_0800, 0.5), 'INVALID_TIMEZONE_OFFSET');
    expectTimeEngineError(() => toggleCarePause({ ...pet, health: 5 }, true, DAY1_0800, TZ), 'INVALID_PET_STATE');
  });

  it('時鐘回撥：發 ClockRollbackDetected、不改狀態（開啟與解除皆同）', () => {
    for (const paused of [false, true]) {
      const pet = makeHealthPet({ lastSimulatedAt: DAY1_0800, needs, isCarePaused: paused });
      const r = toggleCarePause(pet, !paused, DAY1_0800 - MS_PER_MINUTE, TZ);
      expect(r.pet).toBe(pet);
      expect(r.events).toEqual([
        {
          type: 'ClockRollbackDetected',
          timestamp: DAY1_0800 - MS_PER_MINUTE,
          lastKnownTimestamp: DAY1_0800,
          observedTimestamp: DAY1_0800 - MS_PER_MINUTE,
        },
      ]);
    }
  });

  it('同狀態重複呼叫：原樣回傳 { pet, events: [] }', () => {
    for (const paused of [false, true]) {
      const pet = makeHealthPet({ lastSimulatedAt: DAY1_0800, needs, isCarePaused: paused });
      const r = toggleCarePause(pet, paused, DAY1_0800 + MS_PER_HOUR, TZ);
      expect(r.pet).toBe(pet);
      expect(r.events).toEqual([]);
    }
  });

  it('開啟：先補算至開啟時間點再凍結；暫停 3 日完全零補算；解除不補算、lastSimulatedAt = 解除時間並重評', () => {
    const pet = makeHealthPet({ lastSimulatedAt: DAY1_0800, needs });
    const pauseAt = DAY1_0800 + 6 * MS_PER_HOUR;
    const on = toggleCarePause(pet, true, pauseAt, TZ);
    const reference = advancePetStateTo(pet, pauseAt, TZ);
    expect(on.pet).toEqual({ ...reference.pet, isCarePaused: true });
    expect(on.events).toEqual([...reference.events, { type: 'CarePauseToggled', timestamp: pauseAt, enabled: true }]);
    expect(on.events.slice(-3).map((e) => e.type)).toEqual(['TimeSimulated', 'NeedsUpdated', 'CarePauseToggled']);

    const frozen = advancePetStateTo(on.pet, pauseAt + 3 * MS_PER_DAY, TZ);
    expect(frozen.pet).toBe(on.pet);
    expect(frozen.events).toEqual([]);

    const resumeAt = pauseAt + 3 * MS_PER_DAY;
    const off = toggleCarePause(frozen.pet, false, resumeAt, TZ);
    expect(off.pet.isCarePaused).toBe(false);
    expect(off.pet.lastSimulatedAt).toBe(resumeAt);
    expect(off.pet.needs).toEqual(on.pet.needs);
    expect(off.pet.health).toBe(on.pet.health);
    expect(off.pet.lowMoodDuration).toEqual(on.pet.lowMoodDuration);
    expect(off.pet.ageInDays).toBe(on.pet.ageInDays);
    expect(off.events).toEqual([{ type: 'CarePauseToggled', timestamp: resumeAt, enabled: false }]);
  });

  it('解除時呼叫 evaluateRecoveryState：狀態轉換事件在 CarePauseToggled 之前', () => {
    const pet = makeHealthPet({
      lastSimulatedAt: DAY1_0800,
      health: 39,
      isCarePaused: true,
      needs: { hunger: 30, hydration: 30, mood: 50 },
      lowMoodDuration: { below40Hours: 10, below20Hours: 0 },
    });
    const resumeAt = DAY1_0800 + MS_PER_DAY;
    const off = toggleCarePause(pet, false, resumeAt, TZ);
    expect(off.events).toEqual([
      { type: 'RecoveryStateChanged', timestamp: resumeAt, from: 'NORMAL', to: 'CRITICAL' },
      { type: 'CarePauseToggled', timestamp: resumeAt, enabled: false },
    ]);
    expect(off.pet.lowMoodDuration).toEqual({ below40Hours: 0, below20Hours: 0 });
  });

  it('暫停期間 RecoveryState 累計時數凍結（BOOST 不累計）', () => {
    const pet = makeHealthPet({
      lastSimulatedAt: DAY1_0800,
      health: 20,
      recoveryState: 'RECOVERY_BOOST',
      recoveryBoostAccumulatedHours: 0.5,
      needs: { hunger: 100, hydration: 100, mood: 100 },
    });
    const on = toggleCarePause(pet, true, DAY1_0800 + 0.5 * MS_PER_HOUR, TZ);
    close(on.pet.recoveryBoostAccumulatedHours, 1.0);
    close(on.pet.health, 25);
    const off = toggleCarePause(on.pet, false, DAY1_0800 + 10 * MS_PER_HOUR, TZ);
    close(off.pet.recoveryBoostAccumulatedHours, 1.0);
    close(off.pet.health, 25);
    expect(off.pet.recoveryState).toBe('RECOVERY_BOOST');
  });
});

describe('TC-09 B-2 關鍵分段對帳（低健康起始、每日 08:00 一次免費照護）', () => {
  // 照護前 Day 1 08:00：Hunger 30、Hydration 30、Mood 50、Health 10、CRITICAL；照護後（PRD 原文）100／100／73
  const initial = makeHealthPet({
    lastSimulatedAt: DAY1_0800,
    health: 10,
    recoveryState: 'CRITICAL',
    needs: { hunger: 30, hydration: 30, mood: 50 },
  });

  it('Day 1：08:00 BOOST → 10:00 30.0 轉 NATURAL → 10:24 31.0 → 18:00 40.5 → Day 2 08:00 照護前 40.5', () => {
    const day1 = setNeedsAt(initial, DAY1_0800, TZ, { hunger: 100, hydration: 100, mood: 73 });
    expect(day1.recoveryState).toBe('RECOVERY_BOOST');
    const r = advancePetStateTo(day1, at(2, 8), TZ, { traceSegments: true });
    expect(recoveryEvents(r.events)).toEqual([
      { type: 'RecoveryStateChanged', timestamp: at(1, 10), from: 'RECOVERY_BOOST', to: 'NATURAL_RECOVERY' },
    ]);
    const healthAt = (t: number) => segAt(r.segments, t).healthAtEnd;
    close(healthAt(at(1, 10)), 30);
    close(healthAt(at(1, 10, 24)), 31);
    close(healthAt(at(1, 18)), 40.5);
    close(r.pet.health, 40.5);
    expect(r.pet.recoveryState).toBe('NATURAL_RECOVERY');
    close(r.pet.needs.hunger, 26.4);
    close(r.pet.needs.hydration, 26.4);
    close(r.pet.needs.mood, 50);
    // 分段推進（每小時）結果一致
    const hourly = advanceThrough(day1, Array.from({ length: 24 }, (_, i) => DAY1_0800 + (i + 1) * MS_PER_HOUR), TZ);
    close(hourly.health, r.pet.health);
    close(hourly.needs.mood, r.pet.needs.mood);
    expect(hourly.recoveryState).toBe(r.pet.recoveryState);
  });

  it('Day 2～Day 5：每日 +15.5（56.0／71.5／87.0），Day 5 16:00 精確 100.0 重置 NORMAL；Day 6 08:00 照護前 26.4／26.4／50.0', () => {
    let pet = setNeedsAt(initial, DAY1_0800, TZ, { hunger: 100, hydration: 100, mood: 73 });
    const expectedPreCare: Record<number, number> = { 2: 40.5, 3: 56, 4: 71.5, 5: 87 };
    for (let day = 2; day <= 5; day += 1) {
      pet = advancePetStateTo(pet, at(day, 8), TZ).pet;
      close(pet.health, expectedPreCare[day]!);
      expect(pet.recoveryState).toBe('NATURAL_RECOVERY');
      pet = setNeedsAt(pet, at(day, 8), TZ, { hunger: 100, hydration: 100, mood: 73 });
    }
    const r = advancePetStateTo(pet, at(6, 8), TZ);
    expect(recoveryEvents(r.events)).toEqual([
      { type: 'RecoveryStateChanged', timestamp: at(5, 16), from: 'NATURAL_RECOVERY', to: 'NORMAL' },
    ]);
    expect(r.pet.health).toBe(100);
    expect(r.pet.recoveryBoostAccumulatedHours).toBe(0);
    close(r.pet.needs.hunger, 26.4);
    close(r.pet.needs.hydration, 26.4);
    close(r.pet.needs.mood, 50);
    expect(r.pet.lowMoodDuration).toEqual({ below40Hours: 0, below20Hours: 0 });
  });
});

describe('TC-09 C 關鍵分段對帳（3 日未登入後初始救援＋每日早晚照護）', () => {
  it('Day 1 08:00 → Day 3 12:40 逐段數值與 RecoveryState 轉換時間吻合 PRD 參考時間表', () => {
    const initial = makeHealthPet({
      lastSimulatedAt: DAY1_0800,
      health: 10,
      recoveryState: 'CRITICAL',
      needs: { hunger: 0, hydration: 0, mood: 0 },
    });
    // Day 1 08:00 初始救援照護後（PRD 原文）：91／88／70
    let pet = setNeedsAt(initial, DAY1_0800, TZ, { hunger: 91, hydration: 88, mood: 70 });
    expect(pet.recoveryState).toBe('RECOVERY_BOOST');

    const d1 = advancePetStateTo(pet, at(1, 20), TZ, { traceSegments: true });
    expect(recoveryEvents(d1.events)).toEqual([
      { type: 'RecoveryStateChanged', timestamp: at(1, 10), from: 'RECOVERY_BOOST', to: 'NATURAL_RECOVERY' },
    ]);
    const seg = (r: typeof d1, t: number) => segAt(r.segments, t);
    close(seg(d1, at(1, 10)).healthAtEnd, 30);
    expect(seg(d1, at(1, 10)).needsAtEnd.hunger).toBeCloseTo(83, 9);
    expect(seg(d1, at(1, 10)).needsAtEnd.hydration).toBeCloseTo(80, 9);
    expect(seg(d1, at(1, 10)).needsAtEnd.mood).toBeCloseTo(67.5, 9);
    close(seg(d1, at(1, 15)).healthAtEnd, 36.25);
    expect(seg(d1, at(1, 15)).needsAtEnd.hydration).toBe(60);
    close(seg(d1, at(1, 15, 45)).healthAtEnd, 36.25);
    close(seg(d1, at(1, 15, 45)).needsAtEnd.mood, 60.3125);
    close(d1.pet.health, 36.25);
    close(d1.pet.needs.hunger, 43);
    close(d1.pet.needs.hydration, 40);
    close(d1.pet.needs.mood, 55);

    // Day 1 20:00 照護後：93／100／69
    pet = setNeedsAt(d1.pet, at(1, 20), TZ, { hunger: 93, hydration: 100, mood: 69 });
    const d1n = advancePetStateTo(pet, at(2, 8), TZ, { traceSegments: true });
    close(seg(d1n, at(1, 23)).healthAtEnd, 40);
    close(seg(d1n, at(1, 23)).needsAtEnd.mood, 65.25);
    close(seg(d1n, at(2, 7)).healthAtEnd, 50);
    close(seg(d1n, at(2, 7)).needsAtEnd.hunger, 71.4);
    close(seg(d1n, at(2, 7)).needsAtEnd.hydration, 78.4);
    close(seg(d1n, at(2, 7)).needsAtEnd.mood, 62.25);
    close(d1n.pet.health, 51.25);
    close(d1n.pet.needs.hunger, 67.4);
    close(d1n.pet.needs.hydration, 74.4);
    close(d1n.pet.needs.mood, 61);

    // Day 2 08:00 照護後：100／100／75
    pet = setNeedsAt(d1n.pet, at(2, 8), TZ, { hunger: 100, hydration: 100, mood: 75 });
    const d2 = advancePetStateTo(pet, at(2, 20), TZ, { traceSegments: true });
    close(seg(d2, at(2, 12)).healthAtEnd, 61.25);
    close(seg(d2, at(2, 18)).healthAtEnd, 68.75);
    close(d2.pet.health, 68.75);
    close(d2.pet.needs.hunger, 52);
    close(d2.pet.needs.hydration, 52);
    close(d2.pet.needs.mood, 60);

    // Day 2 20:00 照護後：100／100／74
    pet = setNeedsAt(d2.pet, at(2, 20), TZ, { hunger: 100, hydration: 100, mood: 74 });
    const d2n = advancePetStateTo(pet, at(3, 8), TZ, { traceSegments: true });
    close(seg(d2n, at(2, 23)).healthAtEnd, 76.25);
    close(seg(d2n, at(2, 23, 40)).healthAtEnd, 76.25 + 2.5 * (2 / 3));
    close(seg(d2n, at(3, 7)).healthAtEnd, 76.25 + 2.5 * (2 / 3) + 1.25 * (22 / 3));
    close(d2n.pet.health, 76.25 + 2.5 * (2 / 3) + 1.25 * (22 / 3) + 1.25);
    close(d2n.pet.needs.mood, 66);

    // Day 3 08:00 照護後：100／100／80 → 12:40 精確達成 100.0 並重置 NORMAL
    pet = setNeedsAt(d2n.pet, at(3, 8), TZ, { hunger: 100, hydration: 100, mood: 80 });
    const d3 = advancePetStateTo(pet, at(3, 14), TZ);
    const toNormal = recoveryEvents(d3.events);
    expect(toNormal).toHaveLength(1);
    expect(toNormal[0]!.to).toBe('NORMAL');
    expect(Math.abs(toNormal[0]!.timestamp - at(3, 12, 40))).toBeLessThan(1e-3);
    expect(d3.pet.health).toBe(100);
    expect(d3.pet.recoveryState).toBe('NORMAL');
    expect(d3.pet.recoveryBoostAccumulatedHours).toBe(0);
  });
});
