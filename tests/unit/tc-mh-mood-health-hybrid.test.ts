/**
 * TC-MH-01～TC-MH-10、TC-MH-12：Mood-Health 混合模式（MoodHealthPenalty、40 安全地板、10 保護下限、NATURAL_RECOVERY 分級）
 * （Master PRD v2.1.31 §8.E.3、§8.C.1 步驟 4／4.5／5；SPEC-02 設計 §3.3、§6；派工包 §2 第 2 點、AC3）。
 *
 * - 「Mood 持續 = X」以每小時一次照護指令（`setNeedsAt`：重設 Mood 與需求後即時重評）維持；
 *   照護數值僅為測試 Fixture，不新增遊戲規則。
 * - `TC-MH-11`（存檔續算）屬 `S3-02`，不在本檔。
 */
import { describe, expect, it } from 'vitest';
import type { PetState } from '../../packages/contracts/src/index';
import { advancePetStateTo } from '../../packages/game-core/src/index';
import { MS_PER_HOUR, localToUtcMs } from '../../packages/game-core/test/time-helpers';
import { advanceThrough, holdNeeds, makeHealthPet, setNeedsAt } from '../../packages/game-core/test/health-helpers';

const TZ = 480;
const EPS = 1e-9;
const DAY1_0800 = localToUtcMs(TZ, 2026, 3, 10, 8);
const TIMEZONES = [480, -300, 330] as const;

function close(actual: number, expected: number, eps = EPS): void {
  expect(Math.abs(actual - expected), `actual ${actual} vs expected ${expected}`).toBeLessThan(eps);
}

function expectStateClose(a: PetState, b: PetState): void {
  close(a.health, b.health);
  close(a.needs.hunger, b.needs.hunger);
  close(a.needs.hydration, b.needs.hydration);
  close(a.needs.mood, b.needs.mood);
  close(a.lowMoodDuration.below40Hours, b.lowMoodDuration.below40Hours);
  close(a.lowMoodDuration.below20Hours, b.lowMoodDuration.below20Hours);
  close(a.recoveryBoostAccumulatedHours, b.recoveryBoostAccumulatedHours);
  expect(a.recoveryState).toBe(b.recoveryState);
  expect(a.ageInDays).toBe(b.ageInDays);
  expect(a.lastSimulatedAt).toBe(b.lastSimulatedAt);
}

const FULL = { hunger: 100, hydration: 100 } as const;

describe('TC-MH-01：Mood 40+ 無扣血', () => {
  it('Mood = 50 持續 7 天：Health 維持 100，below40Hours／below20Hours 均為 0', () => {
    const pet = makeHealthPet({ lastSimulatedAt: DAY1_0800, needs: { ...FULL, mood: 50 } });
    const r = holdNeeds(pet, DAY1_0800, 7 * 24, 1, TZ, { ...FULL, mood: 50 });
    expect(r.health).toBe(100);
    expect(r.lowMoodDuration).toEqual({ below40Hours: 0, below20Hours: 0 });
    expect(r.recoveryState).toBe('NORMAL');
    expect(r.ageInDays).toBe(7);
  });
});

describe('TC-MH-02：Mood 20~39 緩慢扣血與 72h 門檻', () => {
  it('Mood = 30：前 72h 零扣血；其後 -0.05/hr（10h → -0.5）', () => {
    const pet = makeHealthPet({ lastSimulatedAt: DAY1_0800, needs: { ...FULL, mood: 30 } });
    const at72 = holdNeeds(pet, DAY1_0800, 72, 1, TZ, { ...FULL, mood: 30 });
    expect(at72.health).toBe(100);
    close(at72.lowMoodDuration.below40Hours, 72);
    expect(at72.lowMoodDuration.below20Hours).toBe(0);
    const t72 = DAY1_0800 + 72 * MS_PER_HOUR;
    const held = setNeedsAt(at72, t72, TZ, { ...FULL, mood: 30 });
    const r = advancePetStateTo(held, t72 + 10 * MS_PER_HOUR, TZ, { traceSegments: true });
    close(r.pet.health, 100 - 0.05 * 10);
    expect(r.segments[0]!.healthRates.rawMood).toBe(-0.05);
    expect(r.segments[0]!.fromTimestamp).toBe(t72);
  });

  it('72h 門檻於區段中精確切割：below40Hours 70 起推 4h → 前 2h 零扣血、後 2h -0.05/hr', () => {
    const pet = makeHealthPet({ lastSimulatedAt: DAY1_0800, needs: { ...FULL, mood: 35 }, lowMoodDuration: { below40Hours: 70, below20Hours: 0 } });
    const r = advancePetStateTo(pet, DAY1_0800 + 4 * MS_PER_HOUR, TZ, { traceSegments: true });
    close(r.pet.health, 100 - 0.05 * 2);
    const hit = r.segments.find((s) => s.thresholdHits.some((h) => h.field === 'below40Hours' && h.threshold === 72));
    expect(hit).toBeDefined();
    expect(hit!.toTimestamp).toBe(DAY1_0800 + 2 * MS_PER_HOUR);
  });
});

describe('TC-MH-03：Mood 0~19 扣血與 48h 門檻（不與 -0.05 疊加）', () => {
  it('Mood = 10：前 48h 零扣血；其後 -0.1/hr；跨越 below40Hours 72h 後仍 -0.1（非 -0.15）', () => {
    const pet = makeHealthPet({ lastSimulatedAt: DAY1_0800, needs: { ...FULL, mood: 10 } });
    const at48 = holdNeeds(pet, DAY1_0800, 48, 1, TZ, { ...FULL, mood: 10 });
    expect(at48.health).toBe(100);
    close(at48.lowMoodDuration.below40Hours, 48);
    close(at48.lowMoodDuration.below20Hours, 48);
    const t48 = DAY1_0800 + 48 * MS_PER_HOUR;
    const held = setNeedsAt(at48, t48, TZ, { ...FULL, mood: 10 });
    const at80 = holdNeeds(held, t48, 32, 1, TZ, { ...FULL, mood: 10 });
    close(at80.health, 100 - 0.1 * 32);
    close(at80.lowMoodDuration.below40Hours, 80);
    close(at80.lowMoodDuration.below20Hours, 80);
  });

  it('below20Hours <= 48 但 below40Hours > 72 → 承接 -0.05/hr', () => {
    const pet = makeHealthPet({
      lastSimulatedAt: DAY1_0800,
      needs: { ...FULL, mood: 10 },
      lowMoodDuration: { below40Hours: 80, below20Hours: 46 },
    });
    const r = advancePetStateTo(pet, DAY1_0800 + 4 * MS_PER_HOUR, TZ);
    // 前 2h：-0.05；below20Hours 精確跨越 48 後 2h：-0.1
    close(r.pet.health, 100 - 0.05 * 2 - 0.1 * 2);
  });
});

describe('TC-MH-04：Health 40 安全地板（隔離測試，需求維持 >= 60）', () => {
  it('Health 40.5、Mood = 10 持續 48h 後再推進 10h：40.0 交點扣減歸零，最終精確停在 40.0', () => {
    const pet = makeHealthPet({ lastSimulatedAt: DAY1_0800, health: 40.5, needs: { ...FULL, mood: 10 } });
    const at48 = holdNeeds(pet, DAY1_0800, 48, 1, TZ, { ...FULL, mood: 10 });
    expect(at48.health).toBe(40.5);
    const t48 = DAY1_0800 + 48 * MS_PER_HOUR;
    // 再推進 10h（08:00 → 18:00，需求 100 → 60 全程 >= 60，不觸發飢餓扣血）
    const held = setNeedsAt(at48, t48, TZ, { ...FULL, mood: 10 });
    const r = advancePetStateTo(held, t48 + 10 * MS_PER_HOUR, TZ, { traceSegments: true });
    expect(r.pet.health).toBe(40);
    expect(r.pet.recoveryState).toBe('NORMAL');
    expect(r.pet.needs.hunger).toBe(60);
    const floorHit = r.segments.find((s) => s.thresholdHits.some((h) => h.field === 'health' && h.threshold === 40));
    expect(floorHit).toBeDefined();
    expect(floorHit!.toTimestamp).toBe(t48 + 5 * MS_PER_HOUR);
    for (const s of r.segments) expect(s.healthAtEnd).toBeGreaterThanOrEqual(40);
    // 抵達 40 之後各區段實際扣減為 0
    for (const s of r.segments.filter((x) => x.fromTimestamp >= floorHit!.toTimestamp)) {
      expect(s.healthRates.rawMood).toBe(-0.1);
      expect(s.healthRates.effectiveMood).toBe(0);
      expect(s.healthRates.net).toBe(0);
    }
  });
});

describe('TC-MH-05：低心情扣血與飢餓扣血獨立疊加、40 地板邊界與 10 下限', () => {
  for (const tz of TIMEZONES) {
    it(`時區 ${tz}：-2.1/hr 至 40.0（10/2.1h）→ -2.0/hr 至 10.0（+15h）→ 20h 停在 10.0；hydration 34.0`, () => {
      const start = localToUtcMs(tz, 2026, 3, 10, 8);
      const pet = makeHealthPet({
        lastSimulatedAt: start,
        health: 50,
        needs: { hunger: 10, hydration: 100, mood: 10 },
        lowMoodDuration: { below40Hours: 72, below20Hours: 48 },
      });
      const r = advancePetStateTo(pet, start + 20 * MS_PER_HOUR, tz, { traceSegments: true });
      const first = r.segments[0]!;
      expect(first.healthRates.starvation).toBe(-2);
      expect(first.healthRates.effectiveMood).toBe(-0.1);
      close(first.healthRates.net, -2.1);

      const t40 = start + (10 / 2.1) * MS_PER_HOUR;
      const hit40 = r.segments.find((s) => s.thresholdHits.some((h) => h.field === 'health' && h.threshold === 40))!;
      expect(Math.abs(hit40.toTimestamp - t40)).toBeLessThan(1e-3);
      expect(hit40.healthAtEnd).toBe(40);
      const t10 = t40 + 15 * MS_PER_HOUR;
      const hit10 = r.segments.find((s) => s.thresholdHits.some((h) => h.field === 'health' && h.threshold === 10))!;
      expect(Math.abs(hit10.toTimestamp - t10)).toBeLessThan(1e-3);
      // 40 → 10 期間：低心情扣血停止、僅飢餓 -2.0/hr
      for (const s of r.segments.filter((x) => x.fromTimestamp >= hit40.toTimestamp && x.toTimestamp <= hit10.toTimestamp)) {
        expect(s.healthRates.effectiveMood).toBe(0);
        expect(s.healthRates.net).toBe(-2);
      }
      expect(r.pet.health).toBe(10);
      close(r.pet.needs.hydration, 34);
      // 跌入 CRITICAL 於 40.0 交點
      const changed = r.events.find((e) => e.type === 'RecoveryStateChanged');
      expect(changed).toMatchObject({ from: 'NORMAL', to: 'CRITICAL' });
      expect(Math.abs(changed!.timestamp - t40)).toBeLessThan(1e-3);
      for (const s of r.segments) expect(s.healthAtEnd).toBeGreaterThanOrEqual(10);
    });
  }
});

describe('TC-MH-06：Mood 恢復時立即重置計時器', () => {
  it('below40Hours 累計 50h 後撫摸使 Mood = 45 → 立即歸零；再降至 30 需重新累計 72h 才扣血', () => {
    const pet = makeHealthPet({ lastSimulatedAt: DAY1_0800, needs: { ...FULL, mood: 30 } });
    const at50 = holdNeeds(pet, DAY1_0800, 50, 1, TZ, { ...FULL, mood: 30 });
    close(at50.lowMoodDuration.below40Hours, 50);
    const t50 = DAY1_0800 + 50 * MS_PER_HOUR;
    const petted = setNeedsAt(at50, t50, TZ, { mood: 45 });
    expect(petted.lowMoodDuration).toEqual({ below40Hours: 0, below20Hours: 0 });
    // 再降至 30（照護指令設定），重新累計
    const lowered = setNeedsAt(petted, t50, TZ, { ...FULL, mood: 30 });
    expect(lowered.lowMoodDuration.below40Hours).toBe(0);
    const at72 = holdNeeds(lowered, t50, 72, 1, TZ, { ...FULL, mood: 30 });
    expect(at72.health).toBe(100);
    close(at72.lowMoodDuration.below40Hours, 72);
    const t122 = t50 + 72 * MS_PER_HOUR;
    const held = setNeedsAt(at72, t122, TZ, { ...FULL, mood: 30 });
    close(advancePetStateTo(held, t122 + 4 * MS_PER_HOUR, TZ).pet.health, 100 - 0.05 * 4);
  });

  it('模擬中 Mood 自然維持 >= 40 時計時即為 0（右極限重置）', () => {
    const pet = makeHealthPet({ lastSimulatedAt: DAY1_0800, needs: { ...FULL, mood: 80 }, lowMoodDuration: { below40Hours: 30, below20Hours: 10 } });
    const r = advancePetStateTo(pet, DAY1_0800 + MS_PER_HOUR, TZ);
    expect(r.pet.lowMoodDuration).toEqual({ below40Hours: 0, below20Hours: 0 });
  });
});

describe('TC-MH-07～09：NATURAL_RECOVERY 分級速度', () => {
  const cases = [
    { name: 'TC-MH-07 Mood = 75 → +2.5/hr', mood: 75, rate: 2.5 },
    { name: 'TC-MH-08 Mood = 50 → +1.25/hr', mood: 50, rate: 1.25 },
    { name: 'TC-MH-09 Mood = 30 → 暫停 +0/hr', mood: 30, rate: 0 },
  ] as const;
  for (const c of cases) {
    it(`${c.name}（日間與夜間皆同，不受 periodFactor 減免）`, () => {
      for (const hour of [9, 23]) {
        const start = localToUtcMs(TZ, 2026, 3, 10, hour);
        const pet = makeHealthPet({
          lastSimulatedAt: start,
          health: 50,
          recoveryState: 'NATURAL_RECOVERY',
          recoveryBoostAccumulatedHours: 2,
          needs: { ...FULL, mood: c.mood },
        });
        const r = advancePetStateTo(pet, start + MS_PER_HOUR, TZ, { traceSegments: true });
        close(r.pet.health, 50 + c.rate);
        for (const s of r.segments) expect(s.healthRates.recovery).toBe(c.rate);
        expect(r.pet.recoveryState).toBe('NATURAL_RECOVERY');
      }
    });
  }

  it('需求 < 60 時暫停回血並維持 NATURAL_RECOVERY', () => {
    const pet = makeHealthPet({
      lastSimulatedAt: DAY1_0800,
      health: 50,
      recoveryState: 'NATURAL_RECOVERY',
      recoveryBoostAccumulatedHours: 2,
      needs: { hunger: 62, hydration: 100, mood: 80 },
    });
    const r = advancePetStateTo(pet, DAY1_0800 + 2 * MS_PER_HOUR, TZ);
    // 0.5h +2.5 後 hunger 跌破 60 暫停
    close(r.pet.health, 51.25);
    expect(r.pet.recoveryState).toBe('NATURAL_RECOVERY');
  });
});

describe('TC-MH-10：離線模擬分段一致性（120h 單次 vs 10 × 12h，跨越 72h 門檻與 40 安全地板）', () => {
  const scenarios = [
    {
      name: '低心情跨 72h 扣血 → 40 地板 → 飢餓扣血至 10',
      hour: 8,
      health: 45,
      needs: { hunger: 100, hydration: 100, mood: 35 },
      lowMoodDuration: { below40Hours: 60, below20Hours: 0 },
    },
    {
      name: 'below20Hours 跨 48h 之 -0.1 與 40 地板（夜間起點）',
      hour: 23,
      health: 41,
      needs: { hunger: 100, hydration: 100, mood: 15 },
      lowMoodDuration: { below40Hours: 80, below20Hours: 47 },
    },
    {
      name: 'Mood 70 起經 40／20 門檻自然累計',
      hour: 13,
      health: 80,
      needs: { hunger: 90, hydration: 70, mood: 70 },
      lowMoodDuration: { below40Hours: 0, below20Hours: 0 },
    },
  ];
  for (const tz of TIMEZONES) {
    for (const sc of scenarios) {
      it(`時區 ${tz}：${sc.name}`, () => {
        const start = localToUtcMs(tz, 2026, 3, 10, sc.hour);
        const pet = makeHealthPet({ lastSimulatedAt: start, health: sc.health, needs: sc.needs, lowMoodDuration: sc.lowMoodDuration });
        const single = advancePetStateTo(pet, start + 120 * MS_PER_HOUR, tz, { traceSegments: true });
        const split = advanceThrough(pet, Array.from({ length: 10 }, (_, i) => start + (i + 1) * 12 * MS_PER_HOUR), tz);
        expectStateClose(split, single.pet);
        const irregular = advanceThrough(pet, [0.3, 7.77, 13.1, 40.5, 71.99, 72.01, 99.9, 120].map((h) => start + h * MS_PER_HOUR), tz);
        expectStateClose(irregular, single.pet);
        if (sc.name.startsWith('低心情跨 72h')) {
          expect(single.segments.some((s) => s.thresholdHits.some((h) => h.field === 'below40Hours'))).toBe(true);
          expect(single.segments.some((s) => s.thresholdHits.some((h) => h.field === 'health' && h.threshold === 40))).toBe(true);
          expect(single.pet.health).toBe(10);
        }
      });
    }
  }
});

describe('TC-MH-12：夜間係數不影響低心情扣血', () => {
  it('夜間 23:00～07:00：Mood 20~39（below40Hours > 72）-0.05/hr；Mood 0~19（below20Hours > 48）-0.1/hr', () => {
    const night = localToUtcMs(TZ, 2026, 3, 10, 23);
    const p1 = makeHealthPet({ lastSimulatedAt: night, needs: { ...FULL, mood: 30 }, lowMoodDuration: { below40Hours: 80, below20Hours: 0 } });
    const r1 = advancePetStateTo(p1, night + 8 * MS_PER_HOUR, TZ, { traceSegments: true });
    close(r1.pet.health, 100 - 0.05 * 8);
    expect(r1.segments.every((s) => s.periodFactor === 0.3)).toBe(true);
    close(r1.pet.needs.mood, 30 - 0.375 * 8);
    close(r1.pet.lowMoodDuration.below40Hours, 88);

    const p2 = makeHealthPet({ lastSimulatedAt: night, needs: { ...FULL, mood: 10 }, lowMoodDuration: { below40Hours: 80, below20Hours: 60 } });
    const r2 = advancePetStateTo(p2, night + 8 * MS_PER_HOUR, TZ);
    close(r2.pet.health, 100 - 0.1 * 8);
    close(r2.pet.lowMoodDuration.below20Hours, 68);
  });

  it('夜間飢餓扣血亦不減免（-2.0/hr）', () => {
    const night = localToUtcMs(TZ, 2026, 3, 10, 23);
    const pet = makeHealthPet({ lastSimulatedAt: night, health: 60, needs: { hunger: 10, hydration: 100, mood: 100 } });
    close(advancePetStateTo(pet, night + 4 * MS_PER_HOUR, TZ).pet.health, 52);
  });
});
