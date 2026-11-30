/**
 * TC-03：時間步進、日夜邊界切割與分段一致性
 * （Master PRD v2.1.31 §8.E.2 TC-03、§8.C.1 步驟 1～3、§10.2 #2；SPEC-02 設計 §3、§6；派工包 §2.2 第 3 點、AC3）。
 *
 * - `22:50 ~ 23:05` 跨夜：10 分鐘 × 1.0 + 5 分鐘 × 0.3 精確對帳。
 * - `06:45 ~ 07:15` 跨日夜切換，以及跨本地 `00:00` 遞增 `ageInDays`（UTC+8、UTC-5、UTC+5:30、跨多日）。
 * - 未滿 15 分鐘零頭累計一致性。
 * - 24 小時單次補算 vs 4 × 6 小時分段補算（含跨 Hunger/Hydration = 20 額外心情懲罰），誤差 < 1e-9。
 * - 時鐘回撥不改 `lastSimulatedAt`、發 `ClockRollbackDetectedEvent`，恢復正常後正確補算。
 */
import { describe, expect, it } from 'vitest';
import type { PetNeeds, PetState } from '../../packages/contracts/src/index';
import { advancePetStateTo } from '../../packages/game-core/src/index';
import { MS_PER_DAY, MS_PER_HOUR, MS_PER_MINUTE, localToUtcMs, makePet } from '../../packages/game-core/test/time-helpers';

const EPS = 1e-9;
const TIMEZONES = [
  { label: 'UTC+8（台北）', offset: 480 },
  { label: 'UTC-5', offset: -300 },
  { label: 'UTC+5:30', offset: 330 },
] as const;

function expectNeedsClose(actual: PetNeeds, expected: PetNeeds): void {
  expect(Math.abs(actual.hunger - expected.hunger)).toBeLessThan(EPS);
  expect(Math.abs(actual.hydration - expected.hydration)).toBeLessThan(EPS);
  expect(Math.abs(actual.mood - expected.mood)).toBeLessThan(EPS);
}

/** 依序推進至各時間點，回傳最終狀態。 */
function advanceThrough(pet: PetState, timestamps: readonly number[], tz: number): PetState {
  let current = pet;
  for (const t of timestamps) current = advancePetStateTo(current, t, tz).pet;
  return current;
}

describe('TC-03-1：22:50 ~ 23:05 跨夜拆分為 10m × 1.0 + 5m × 0.3', () => {
  for (const { label, offset } of TIMEZONES) {
    it(label, () => {
      const start = localToUtcMs(offset, 2026, 3, 10, 22, 50);
      const target = localToUtcMs(offset, 2026, 3, 10, 23, 5);
      const pet = makePet({ lastSimulatedAt: start, needs: { hunger: 80, hydration: 70, mood: 60 } });
      const { pet: next, segments } = advancePetStateTo(pet, target, offset, { traceSegments: true });

      expect(segments).toHaveLength(2);
      expect(segments[0]).toMatchObject({ fromTimestamp: start, toTimestamp: localToUtcMs(offset, 2026, 3, 10, 23), periodFactor: 1.0 });
      expect(segments[1]).toMatchObject({ fromTimestamp: localToUtcMs(offset, 2026, 3, 10, 23), toTimestamp: target, periodFactor: 0.3 });
      expect(Math.abs(segments[0]!.durationHours - 10 / 60)).toBeLessThan(EPS);
      expect(Math.abs(segments[1]!.durationHours - 5 / 60)).toBeLessThan(EPS);

      const needDrop = 4.0 * 1.0 * (10 / 60) + 4.0 * 0.3 * (5 / 60);
      const moodDrop = 1.25 * 1.0 * (10 / 60) + 1.25 * 0.3 * (5 / 60);
      expectNeedsClose(next.needs, { hunger: 80 - needDrop, hydration: 70 - needDrop, mood: 60 - moodDrop });
      expect(next.lastSimulatedAt).toBe(target);
      expect(next.ageInDays).toBe(0);
    });
  }
});

describe('TC-03-2：06:45 ~ 07:15 跨日夜切換（15m × 0.3 + 15m × 1.0）', () => {
  for (const { label, offset } of TIMEZONES) {
    it(label, () => {
      const start = localToUtcMs(offset, 2026, 3, 10, 6, 45);
      const target = localToUtcMs(offset, 2026, 3, 10, 7, 15);
      const pet = makePet({ lastSimulatedAt: start, needs: { hunger: 80, hydration: 70, mood: 60 } });
      const { pet: next, segments } = advancePetStateTo(pet, target, offset, { traceSegments: true });

      expect(segments.map((s) => s.periodFactor)).toEqual([0.3, 1.0]);
      expect(segments[0]!.toTimestamp).toBe(localToUtcMs(offset, 2026, 3, 10, 7));
      const needDrop = 4.0 * 0.3 * 0.25 + 4.0 * 1.0 * 0.25;
      const moodDrop = 1.25 * 0.3 * 0.25 + 1.25 * 1.0 * 0.25;
      expectNeedsClose(next.needs, { hunger: 80 - needDrop, hydration: 70 - needDrop, mood: 60 - moodDrop });
    });
  }
});

describe('TC-03-3：跨本地 00:00 遞增 ageInDays 並發 DayRolledOverEvent', () => {
  for (const { label, offset } of TIMEZONES) {
    it(`${label}：23:50 ~ 00:10 跨日 1 次，事件時間戳為本地 00:00 對應 UTC ms`, () => {
      const start = localToUtcMs(offset, 2026, 2, 28, 23, 50);
      const target = localToUtcMs(offset, 2026, 3, 1, 0, 10);
      const pet = makePet({ lastSimulatedAt: start, ageInDays: 10 });
      const { pet: next, events } = advancePetStateTo(pet, target, offset);
      expect(next.ageInDays).toBe(11);
      expect(events.filter((e) => e.type === 'DayRolledOver')).toEqual([
        {
          type: 'DayRolledOver',
          timestamp: localToUtcMs(offset, 2026, 3, 1, 0),
          fromLocalDate: '2026-02-28',
          toLocalDate: '2026-03-01',
        },
      ]);
      // 跨 00:00 不影響夜間係數：20 分鐘全屬夜間
      expectNeedsClose(next.needs, { hunger: 100 - 1.2 / 3, hydration: 100 - 1.2 / 3, mood: 100 - 0.375 / 3 });
    });

    it(`${label}：跨多日（3 日 + 5 小時）逐日遞增並依序發 3 筆 DayRolledOver`, () => {
      const start = localToUtcMs(offset, 2024, 2, 27, 18); // 18:00 + 3 日 5 小時 = 03-01 23:00
      const target = start + 3 * MS_PER_DAY + 5 * MS_PER_HOUR;
      const pet = makePet({ lastSimulatedAt: start, ageInDays: 0 });
      const { pet: next, events } = advancePetStateTo(pet, target, offset);
      const days = events.filter((e) => e.type === 'DayRolledOver');
      expect(next.ageInDays).toBe(3);
      expect(days.map((e) => [e.fromLocalDate, e.toLocalDate])).toEqual([
        ['2024-02-27', '2024-02-28'],
        ['2024-02-28', '2024-02-29'],
        ['2024-02-29', '2024-03-01'],
      ]);
      expect(days.map((e) => e.timestamp)).toEqual([
        localToUtcMs(offset, 2024, 2, 28, 0),
        localToUtcMs(offset, 2024, 2, 29, 0),
        localToUtcMs(offset, 2024, 3, 1, 0),
      ]);
      expect(events.slice(-2).map((e) => e.type)).toEqual(['TimeSimulated', 'NeedsUpdated']);
    });
  }

  it('同一 UTC 區間於不同時區之本地日期與跨日時間點不同（以注入時區為準）', () => {
    const start = Date.UTC(2026, 2, 10, 12); // UTC 12:00
    const target = Date.UTC(2026, 2, 10, 20); // UTC 20:00
    const taipei = advancePetStateTo(makePet({ lastSimulatedAt: start }), target, 480); // 20:00 → 04:00 跨日
    const ny = advancePetStateTo(makePet({ lastSimulatedAt: start }), target, -300); // 07:00 → 15:00 不跨日
    expect(taipei.pet.ageInDays).toBe(1);
    expect(ny.pet.ageInDays).toBe(0);
  });
});

describe('TC-03-4：未滿 15 分鐘零頭累計一致性', () => {
  for (const { label, offset } of TIMEZONES) {
    it(`${label}：7 + 8 分鐘、1 分鐘 × 60、不規則零頭 與單次推進結果一致`, () => {
      const start = localToUtcMs(offset, 2026, 3, 10, 22, 41);
      const pet = makePet({ lastSimulatedAt: start, needs: { hunger: 21, hydration: 60, mood: 50 } });

      const single15 = advancePetStateTo(pet, start + 15 * MS_PER_MINUTE, offset).pet;
      const split15 = advanceThrough(pet, [start + 7 * MS_PER_MINUTE, start + 15 * MS_PER_MINUTE], offset);
      expectNeedsClose(split15.needs, single15.needs);

      const single60 = advancePetStateTo(pet, start + MS_PER_HOUR, offset).pet;
      const minutes = Array.from({ length: 60 }, (_, i) => start + (i + 1) * MS_PER_MINUTE);
      expectNeedsClose(advanceThrough(pet, minutes, offset).needs, single60.needs);

      const irregular = [3.7, 11.2, 14.99, 22.5, 37.01, 44, 59.3, 60].map((m) => start + m * MS_PER_MINUTE);
      expectNeedsClose(advanceThrough(pet, irregular, offset).needs, single60.needs);

      // 零頭推進確實累計（非被忽略）：13 分鐘日間 + 夜間
      const thirteen = advancePetStateTo(pet, start + 13 * MS_PER_MINUTE, offset).pet;
      expect(thirteen.needs.hunger).toBeLessThan(21);
    });
  }
});

describe('TC-03-5：24 小時單次補算 vs 4 × 6 小時分段補算（誤差 < 1e-9）', () => {
  it('解析值對帳：08:00 起 hunger 30 跨 20（10:30）與 0（15:30），mood 額外懲罰精確起算', () => {
    const start = localToUtcMs(480, 2026, 3, 10, 8);
    const pet = makePet({ lastSimulatedAt: start, needs: { hunger: 30, hydration: 100, mood: 80 } });
    const single = advancePetStateTo(pet, start + 24 * MS_PER_HOUR, 480).pet;
    // mood：08:00-10:30 × 1.25 + 10:30-23:00 × 2.75 + 夜間 8h × 2.75 × 0.3 + 07:00-08:00 × 2.75
    const expectedMood = 80 - 2.5 * 1.25 - 12.5 * 2.75 - 8 * 2.75 * 0.3 - 1 * 2.75;
    expectNeedsClose(single.needs, { hunger: 0, hydration: 100 - 73.6, mood: expectedMood });
    expect(Math.abs(single.needs.mood - 33.15)).toBeLessThan(EPS);
    expect(single.ageInDays).toBe(1);
  });

  const scenarios: { readonly name: string; readonly hour: number; readonly minute: number; readonly needs: PetNeeds }[] = [
    { name: 'hunger 日間跨 20 觸發額外心情懲罰', hour: 8, minute: 0, needs: { hunger: 30, hydration: 100, mood: 80 } },
    { name: 'hydration 夜間跨 20、hunger 日間跨 20 與 0', hour: 19, minute: 17, needs: { hunger: 45.3, hydration: 24.1, mood: 66.6 } },
    { name: 'mood 抵達 0 停止、需求同時跨 20／0', hour: 0, minute: 0, needs: { hunger: 20.0000004, hydration: 35, mood: 30 } },
    { name: '非整點起點、全程高需求（僅基礎衰退）', hour: 13, minute: 33.3, needs: { hunger: 100, hydration: 100, mood: 100 } },
  ];

  for (const { label, offset } of TIMEZONES) {
    for (const scenario of scenarios) {
      it(`${label}：${scenario.name}`, () => {
        const start = localToUtcMs(offset, 2026, 3, 10, scenario.hour, scenario.minute);
        const pet = makePet({ lastSimulatedAt: start, needs: scenario.needs });
        const end = start + 24 * MS_PER_HOUR;
        const single = advancePetStateTo(pet, end, offset).pet;

        const split4x6 = advanceThrough(pet, [6, 12, 18, 24].map((h) => start + h * MS_PER_HOUR), offset);
        expectNeedsClose(split4x6.needs, single.needs);
        expect(split4x6.ageInDays).toBe(single.ageInDays);
        expect(split4x6.lastSimulatedAt).toBe(single.lastSimulatedAt);

        // 額外分割形態：24 × 1h、不規則切點
        const hourly = advanceThrough(pet, Array.from({ length: 24 }, (_, i) => start + (i + 1) * MS_PER_HOUR), offset);
        expectNeedsClose(hourly.needs, single.needs);
        const irregular = advanceThrough(pet, [0.1, 2.71828, 3.14159, 9.99, 16.0001, 23.5, 24].map((h) => start + h * MS_PER_HOUR), offset);
        expectNeedsClose(irregular.needs, single.needs);
        expect(irregular.ageInDays).toBe(single.ageInDays);
      });
    }
  }

  it('跨 20 門檻確實使 mood 多扣（相對於無低需求之對照組）', () => {
    const start = localToUtcMs(480, 2026, 3, 10, 8);
    const low = advancePetStateTo(makePet({ lastSimulatedAt: start, needs: { hunger: 30, hydration: 100, mood: 80 } }), start + 24 * MS_PER_HOUR, 480).pet;
    const high = advancePetStateTo(makePet({ lastSimulatedAt: start, needs: { hunger: 100, hydration: 100, mood: 80 } }), start + 24 * MS_PER_HOUR, 480).pet;
    expect(Math.abs(high.needs.mood - (80 - 23.0))).toBeLessThan(EPS); // PRD：每日基礎心情總衰退 23.0
    expect(Math.abs(high.needs.hunger - (100 - 73.6))).toBeLessThan(EPS); // PRD：每日基礎總衰退 73.6
    expect(low.needs.mood).toBeLessThan(high.needs.mood - 1);
  });
});

describe('TC-03-6：時鐘回撥保護與恢復後補算（PRD §10.2 #2）', () => {
  for (const { label, offset } of TIMEZONES) {
    it(label, () => {
      const t0 = localToUtcMs(offset, 2026, 3, 10, 21);
      const pet = makePet({ lastSimulatedAt: t0, needs: { hunger: 50, hydration: 50, mood: 50 } });

      // 1) 回撥 2 小時：不改 lastSimulatedAt 與任何數值，發 ClockRollbackDetected
      const rolledBack = advancePetStateTo(pet, t0 - 2 * MS_PER_HOUR, offset);
      expect(rolledBack.pet).toBe(pet);
      expect(rolledBack.pet.lastSimulatedAt).toBe(t0);
      expect(rolledBack.events).toEqual([
        {
          type: 'ClockRollbackDetected',
          timestamp: t0 - 2 * MS_PER_HOUR,
          lastKnownTimestamp: t0,
          observedTimestamp: t0 - 2 * MS_PER_HOUR,
        },
      ]);

      // 2) 回撥期間的時間點（仍早於 t0）持續被拒絕
      const stillBack = advancePetStateTo(rolledBack.pet, t0 - 1, offset);
      expect(stillBack.pet.lastSimulatedAt).toBe(t0);
      expect(stillBack.events[0]!.type).toBe('ClockRollbackDetected');

      // 3) 時間恢復正常：自 t0 正確補算，結果與從未回撥者一致
      const recovered = advancePetStateTo(stillBack.pet, t0 + 5 * MS_PER_HOUR, offset);
      const reference = advancePetStateTo(pet, t0 + 5 * MS_PER_HOUR, offset);
      expect(recovered.pet).toEqual(reference.pet);
      expect(recovered.events).toEqual(reference.events);
      expect(recovered.events.find((e) => e.type === 'TimeSimulated')).toMatchObject({ fromTimestamp: t0, toTimestamp: t0 + 5 * MS_PER_HOUR });
      expect(recovered.pet.ageInDays).toBe(1); // 21:00 + 5h 跨本地 00:00
    });
  }
});
