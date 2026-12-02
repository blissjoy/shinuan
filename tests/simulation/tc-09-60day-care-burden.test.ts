/**
 * TC-09（每日照護負擔量化驗收；Master PRD v2.1.31 §8.E.2 第 9 項）— SHINUAN-S4-03 / Issue #19。
 *
 * 依 PO 2026-12-02 TC-09 勘誤裁示（SHINUAN-S4-03 po-decisions.md §4；SPEC-04 設計 §4 第 2 點，SHINUAN-DOC-24 / #79）：
 * - 情境 A：`A-2` 雙點皆驗（08:00 照護前穩態 `74.4 / 74.4 / Mood >= 90`；照護後 `100 / 100 / Mood >= 99`）。
 * - 子情境 B-1：與 PRD 原文一致。
 * - 子情境 B-2：`B2-2`（Day 1 08:00 照護後依 P1-4 立即為 `RECOVERY_BOOST`），其餘數值與 PRD 一致。
 * - 子情境 B-3：前 10 日與 PRD 一致，並沿用同一照護模式延長至 Day 60 驗證 Day 34 `20:48` 觸及 40 安全地板。
 * - 情境 C：`C-1`（維持引擎逐筆 Clamp `[0, 100]`；照護後 `91 / 96 / 70 / 10 / RECOVERY_BOOST`；
 *   Day 1 `15:45 ~ 20:00` 暫停 `4.25h`、Day 2 `18:00 ~ 20:00` 暫停 `2.0h`、Day 3 `12:17:30` 滿血重置 `NORMAL`）。
 *
 * 執行方式：一律以正式 `GameEngine.dispatchBatch`（同 Tick D-B02 第 3 層固定序 `FeedPet ➔ DrinkWater ➔ PlayWithPet ➔ PetCat`）
 * 執行照護指令、以 `GameEngine.advanceTo` 推進時間；逐段明細以同一 `TimeEngine.advancePetStateTo(..., { traceSegments: true })`
 * 自照護後狀態重放取得，並斷言其終點與 `GameEngine` 推進結果逐欄一致。不直接注入任何照護後數值。
 * 數值比對容差 `< 1e-9`（零放寬；任何偏差即依派工包 §1 停工）。
 */
import { describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '../../packages/config-loader/src/index';
import type { GameCommand, GameEvent, GameState, PetState, RecoveryState, ValidatedGameConfig } from '../../packages/contracts/src/index';
import {
  adoptNewPet,
  advancePetStateTo,
  createGameEngine,
  createInitialDailyLimits,
  createSeededRandom,
  type GameEngine,
  type TimeSegmentTrace,
} from '../../packages/game-core/src/index';

const CONFIG: ValidatedGameConfig = BUILT_IN_DEFAULT_CONFIG;
const TZ = 480;
const HOUR = 3_600_000;
const EPS = 1e-9;
const KIBBLE = 'free_basic_kibble';
const TREAT = 'shop_freeze_dried';

/** 台北本地 Day d 之 h:m:s（Day 1 = 2027-01-01；Date.UTC 自動進位跨月）。 */
const local = (d: number, h: number, m = 0, s = 0): number => Date.UTC(2027, 0, d, h, m, s) - TZ * 60_000;
const START = local(1, 8);

// ---------------------------------------------------------------------------
// 共用夾具與工具
// ---------------------------------------------------------------------------

interface Fixture {
  readonly needs: { readonly hunger: number; readonly hydration: number; readonly mood: number };
  readonly health: number;
  readonly recoveryState: RecoveryState;
  readonly inventory?: Readonly<Record<string, number>>;
}

function makeEngine(fixture: Fixture): GameEngine {
  const adopted = adoptNewPet(
    CONFIG,
    { dailyLimits: createInitialDailyLimits(START, TZ) },
    { mode: 'purebred', fatherBreed: 'domestic', motherBreed: 'domestic', seed: 'tc-09-fixture', name: '拾暖' },
    START,
  );
  if (!adopted.ok) throw new Error(`adoption failed: ${adopted.reason}`);
  const pet: PetState = {
    ...adopted.state.pet,
    needs: { ...fixture.needs },
    health: fixture.health,
    recoveryState: fixture.recoveryState,
    recoveryBoostAccumulatedHours: 0,
    lowMoodDuration: { below40Hours: 0, below20Hours: 0 },
    isCarePaused: false,
    inventory: { ...adopted.state.pet.inventory, ...(fixture.inventory ?? {}) },
    lastSimulatedAt: START,
  };
  const initialState: GameState = { ...adopted.state, pet };
  const clock = { now: () => START, getTimezoneOffsetMinutes: () => TZ };
  return createGameEngine({ clock, rng: createSeededRandom('tc-09-engine'), config: CONFIG, initialState });
}

interface CarePlan {
  readonly kibble: number;
  readonly water: number;
  readonly interactions: number;
  readonly treats?: number;
}

/** 同一時間點之一次登入照護（GameEngine 同 Tick 依 D-B02 第 3 層固定序執行）。 */
function careCommands(ts: number, plan: CarePlan): GameCommand[] {
  const commands: GameCommand[] = [];
  for (let i = 0; i < plan.kibble; i += 1) commands.push({ type: 'FeedPet', timestamp: ts, itemId: KIBBLE });
  for (let i = 0; i < (plan.treats ?? 0); i += 1) commands.push({ type: 'FeedPet', timestamp: ts, itemId: TREAT });
  for (let i = 0; i < plan.water; i += 1) commands.push({ type: 'DrinkWater', timestamp: ts });
  for (let i = 0; i < plan.interactions; i += 1) {
    commands.push(i % 2 === 0 ? { type: 'PetCat', timestamp: ts } : { type: 'PlayWithPet', timestamp: ts });
  }
  return commands;
}

interface Snapshot {
  readonly hunger: number;
  readonly hydration: number;
  readonly mood: number;
  readonly health: number;
  readonly recoveryState: RecoveryState;
  readonly below40Hours: number;
  readonly below20Hours: number;
  readonly recoveryBoostAccumulatedHours: number;
}

const snap = (pet: PetState): Snapshot => ({
  hunger: pet.needs.hunger,
  hydration: pet.needs.hydration,
  mood: pet.needs.mood,
  health: pet.health,
  recoveryState: pet.recoveryState,
  below40Hours: pet.lowMoodDuration.below40Hours,
  below20Hours: pet.lowMoodDuration.below20Hours,
  recoveryBoostAccumulatedHours: pet.recoveryBoostAccumulatedHours,
});

function expectNear(actual: number, expected: number, label: string): void {
  if (!(Math.abs(actual - expected) < EPS)) {
    throw new Error(`${label}: expected ${expected} but got ${actual} (|diff| = ${Math.abs(actual - expected)} >= ${EPS})`);
  }
}

function expectSnapshot(actual: Snapshot, expected: Partial<Snapshot>, label: string): void {
  for (const [key, value] of Object.entries(expected) as [keyof Snapshot, Snapshot[keyof Snapshot]][]) {
    if (typeof value === 'number') expectNear(actual[key] as number, value, `${label}.${key}`);
    else expect(actual[key], `${label}.${key}`).toBe(value);
  }
}

/** 時間點比對（以小時計之容差 `< 1e-9`）。 */
function expectTime(actualMs: number, expectedMs: number, label: string): void {
  expectNear(actualMs / HOUR, expectedMs / HOUR, label);
}

/** 合併後之逐段紀錄（同一 `RecoveryState`／回血速率／淨速率／日夜係數之連續子區段合併）。 */
interface MergedSegment {
  readonly from: number;
  readonly to: number;
  readonly hours: number;
  readonly periodFactor: number;
  readonly recoveryState: RecoveryState;
  readonly recoveryRate: number;
  readonly netRate: number;
  readonly rawMoodRate: number;
  readonly healthStart: number;
  readonly healthEnd: number;
  readonly healthDelta: number;
  readonly end: { readonly hunger: number; readonly hydration: number; readonly mood: number };
  readonly endLowMood: { readonly below40Hours: number; readonly below20Hours: number };
  readonly thresholdHits: readonly { readonly at: number; readonly field: string; readonly threshold: number }[];
}

function mergeSegments(segments: readonly TimeSegmentTrace[]): MergedSegment[] {
  const merged: MergedSegment[] = [];
  for (const s of segments) {
    const hits = s.thresholdHits.map((h) => ({ at: s.toTimestamp, field: h.field, threshold: h.threshold }));
    const last = merged[merged.length - 1];
    if (
      last !== undefined &&
      last.recoveryState === s.recoveryState &&
      last.recoveryRate === s.healthRates.recovery &&
      last.netRate === s.healthRates.net &&
      last.rawMoodRate === s.healthRates.rawMood &&
      last.periodFactor === s.periodFactor
    ) {
      merged[merged.length - 1] = {
        ...last,
        to: s.toTimestamp,
        hours: (s.toTimestamp - last.from) / HOUR,
        healthEnd: s.healthAtEnd,
        healthDelta: s.healthAtEnd - last.healthStart,
        end: { ...s.needsAtEnd },
        endLowMood: { ...s.lowMoodDurationAtEnd },
        thresholdHits: [...last.thresholdHits, ...hits],
      };
    } else {
      merged.push({
        from: s.fromTimestamp,
        to: s.toTimestamp,
        hours: (s.toTimestamp - s.fromTimestamp) / HOUR,
        periodFactor: s.periodFactor,
        recoveryState: s.recoveryState,
        recoveryRate: s.healthRates.recovery,
        netRate: s.healthRates.net,
        rawMoodRate: s.healthRates.rawMood,
        healthStart: s.healthAtStart,
        healthEnd: s.healthAtEnd,
        healthDelta: s.healthAtEnd - s.healthAtStart,
        end: { ...s.needsAtEnd },
        endLowMood: { ...s.lowMoodDurationAtEnd },
        thresholdHits: hits,
      });
    }
  }
  return merged;
}

interface ExpectedSegment {
  readonly from: number;
  readonly to: number;
  readonly periodFactor: number;
  readonly recoveryState: RecoveryState;
  readonly recoveryRate: number;
  readonly healthEnd: number;
  readonly end?: { readonly hunger?: number; readonly hydration?: number; readonly mood?: number };
}

function expectSegments(actual: readonly MergedSegment[], expected: readonly ExpectedSegment[], label: string): void {
  expect(actual.length, `${label}: merged segment count`).toBe(expected.length);
  expected.forEach((e, i) => {
    const a = actual[i]!;
    const l = `${label}[${i}]`;
    expectTime(a.from, e.from, `${l}.from`);
    expectTime(a.to, e.to, `${l}.to`);
    expect(a.periodFactor, `${l}.periodFactor`).toBe(e.periodFactor);
    expect(a.recoveryState, `${l}.recoveryState`).toBe(e.recoveryState);
    expect(a.recoveryRate, `${l}.recoveryRate`).toBe(e.recoveryRate);
    expectNear(a.healthEnd, e.healthEnd, `${l}.healthEnd`);
    if (e.end?.hunger !== undefined) expectNear(a.end.hunger, e.end.hunger, `${l}.end.hunger`);
    if (e.end?.hydration !== undefined) expectNear(a.end.hydration, e.end.hydration, `${l}.end.hydration`);
    if (e.end?.mood !== undefined) expectNear(a.end.mood, e.end.mood, `${l}.end.mood`);
  });
}

/** 以 `midpoint` 判定子區段內欄位是否低於門檻（交點已切割，區段內斜率恆定）；回傳合併後之起訖區間。 */
function belowIntervals(
  segments: readonly TimeSegmentTrace[],
  predicate: (mid: { hunger: number; hydration: number; mood: number }) => boolean,
): { from: number; to: number }[] {
  const out: { from: number; to: number }[] = [];
  for (const s of segments) {
    const mid = {
      hunger: (s.needsAtStart.hunger + s.needsAtEnd.hunger) / 2,
      hydration: (s.needsAtStart.hydration + s.needsAtEnd.hydration) / 2,
      mood: (s.needsAtStart.mood + s.needsAtEnd.mood) / 2,
    };
    if (!predicate(mid)) continue;
    const last = out[out.length - 1];
    if (last !== undefined && last.to === s.fromTimestamp) last.to = s.toTimestamp;
    else out.push({ from: s.fromTimestamp, to: s.toTimestamp });
  }
  return out;
}

const totalHours = (intervals: readonly { from: number; to: number }[]): number =>
  intervals.reduce((sum, i) => sum + (i.to - i.from) / HOUR, 0);

function expectIntervals(actual: readonly { from: number; to: number }[], expected: readonly [number, number][], label: string): void {
  expect(actual.length, `${label}: interval count`).toBe(expected.length);
  expected.forEach(([from, to], i) => {
    expectTime(actual[i]!.from, from, `${label}[${i}].from`);
    expectTime(actual[i]!.to, to, `${label}[${i}].to`);
  });
}

/** 每日健康扣減／回血總量（依逐段速率拆分）。 */
function healthTotals(segments: readonly TimeSegmentTrace[]): { recovered: number; deducted: number } {
  let recovered = 0;
  let deducted = 0;
  for (const s of segments) {
    const delta = s.healthAtEnd - s.healthAtStart;
    if (delta > 0) recovered += delta;
    if (delta < 0) deducted += -delta;
  }
  return { recovered, deducted };
}

interface Interval {
  readonly pet: PetState;
  readonly segments: readonly TimeSegmentTrace[];
  readonly merged: readonly MergedSegment[];
  readonly events: readonly GameEvent[];
}

/**
 * 自 `engine` 目前狀態推進至 `to`：以 `TimeEngine traceSegments` 重放取得逐段明細，再以 `GameEngine.advanceTo` 正式推進，
 * 並斷言兩者終點逐欄一致（零誤差）。
 */
function advanceWithTrace(engine: GameEngine, to: number, label: string): Interval {
  const before = engine.getState().pet;
  const traced = advancePetStateTo(before, to, TZ, { traceSegments: true });
  const result = engine.advanceTo(to);
  const pet = result.state.pet;
  expect(pet.lastSimulatedAt, `${label}: lastSimulatedAt`).toBe(to);
  expect(snap(pet), `${label}: GameEngine 推進結果須與 TimeEngine trace 終點逐欄一致`).toEqual(snap(traced.pet));
  return { pet, segments: traced.segments, merged: mergeSegments(traced.segments), events: result.events };
}

function care(engine: GameEngine, ts: number, plan: CarePlan): { pet: PetState; events: readonly GameEvent[] } {
  const commands = careCommands(ts, plan);
  const result = engine.dispatchBatch(commands);
  expect(result.outcomes.map((o) => o.status), `care @${ts}`).toEqual(commands.map(() => 'executed'));
  return { pet: result.state.pet, events: result.events };
}

const recoveryTransitions = (events: readonly GameEvent[]) =>
  events.flatMap((e) => (e.type === 'RecoveryStateChanged' ? [{ at: e.timestamp, from: e.from, to: e.to }] : []));

function expectAllFinite(pet: PetState, label: string): void {
  for (const v of [pet.needs.hunger, pet.needs.hydration, pet.needs.mood, pet.health, pet.recoveryBoostAccumulatedHours]) {
    expect(Number.isFinite(v), label).toBe(true);
  }
}

// ---------------------------------------------------------------------------
// 夾具常數（PRD §8.E.2 第 9 項）
// ---------------------------------------------------------------------------

const NORMAL_START: Fixture = { needs: { hunger: 80, hydration: 80, mood: 85 }, health: 100, recoveryState: 'NORMAL' };
const PLAN_A: CarePlan = { kibble: 2, water: 2, interactions: 2 };
const PLAN_B: CarePlan = { kibble: 3, water: 4, interactions: 3 };
const PLAN_B3: CarePlan = { kibble: 3, water: 3, interactions: 0 };

function itemEffect(itemId: string) {
  const item = CONFIG.foodCatalog.items.find((i) => i.itemId === itemId);
  if (item === undefined) throw new Error(`missing catalog item ${itemId}`);
  return item.gameBalance.gameEffect;
}

describe('TC-09 夾具前提：免費糧水效果與每日補充量（PRD §8.E.2 第 9 項）', () => {
  it('免費乾糧 +25/-2/+2、免費飲水 0/+32/+2、凍乾零食 +8/-1/+14；方案 A 每日 +100/+120/+28、方案 B 每日 +75/+122/+23', () => {
    expect(itemEffect(KIBBLE)).toEqual({ hunger: 25, hydration: -2, mood: 2 });
    expect(itemEffect('free_fresh_water')).toEqual({ hunger: 0, hydration: 32, mood: 2 });
    expect(itemEffect(TREAT)).toEqual({ hunger: 8, hydration: -1, mood: 14 });
    const daily = (plan: CarePlan, times: number) => ({
      hunger: times * plan.kibble * 25,
      hydration: times * (plan.kibble * -2 + plan.water * 32),
      mood: times * (plan.kibble * 2 + plan.water * 2 + plan.interactions * 3),
    });
    expect(daily(PLAN_A, 2)).toEqual({ hunger: 100, hydration: 120, mood: 28 });
    expect(daily(PLAN_B, 1)).toEqual({ hunger: 75, hydration: 122, mood: 23 });
  });
});

// ---------------------------------------------------------------------------
// 情境 A（PO A-2 雙點皆驗）
// ---------------------------------------------------------------------------

describe('TC-09 情境 A：每日 08:00／20:00 各 2 糧 + 2 水 + 2 互動，連續 60 日（PO A-2 勘誤）', () => {
  it('Day 2～61 08:00 照護前精確 74.4 / 74.4 / Mood >= 90 / Health 100；照護後 100 / 100 / Mood >= 99；全程零扣血', () => {
    const engine = makeEngine(NORMAL_START);
    const records: { day: number; pre: Snapshot; post: Snapshot }[] = [];
    for (let day = 1; day <= 60; day += 1) {
      for (const hour of [8, 20]) {
        const ts = local(day, hour);
        const interval = day === 1 && hour === 8 ? null : advanceWithTrace(engine, ts, `A D${day} ${hour}:00`);
        if (interval !== null) {
          for (const s of interval.segments) {
            expect(s.healthAtEnd, `A D${day} ${hour}:00 segment health`).toBe(100);
            expect(s.recoveryState).toBe('NORMAL');
          }
        }
        const pre = snap(engine.getState().pet);
        const post = snap(care(engine, ts, PLAN_A).pet);
        if (hour === 8) records.push({ day, pre, post });
        expectSnapshot(post, { hunger: 100, hydration: 100, health: 100, recoveryState: 'NORMAL', below40Hours: 0, below20Hours: 0 }, `A D${day} ${hour}:00 post`);
      }
    }
    const day61 = advanceWithTrace(engine, local(61, 8), 'A D61 08:00');
    records.push({ day: 61, pre: snap(day61.pet), post: snap(day61.pet) });

    expect(records[0]!.pre).toMatchObject({ hunger: 80, hydration: 80, mood: 85, health: 100 });
    expect(records[0]!.post.mood).toBeGreaterThanOrEqual(99);
    for (const r of records.slice(1)) {
      expectSnapshot(r.pre, { hunger: 74.4, hydration: 74.4, health: 100, recoveryState: 'NORMAL', below40Hours: 0, below20Hours: 0 }, `A D${r.day} 08:00 pre`);
      expect(r.pre.mood, `A D${r.day} 08:00 pre mood`).toBeGreaterThanOrEqual(90);
      if (r.day <= 60) expect(r.post.mood, `A D${r.day} 08:00 post mood`).toBeGreaterThanOrEqual(99);
    }
  });
});

// ---------------------------------------------------------------------------
// 子情境 B-1
// ---------------------------------------------------------------------------

describe('TC-09 子情境 B-1：每日 08:00 3 糧 + 4 水 + 3 互動，正常起始，連續 60 日', () => {
  it('Day 1 照護後 100/100/100/100；Day 2～60 照護前精確 26.4 / 26.4 / 77.0 / 100.0 NORMAL；每日 H/W 跌破 40 共 9.0h（23:00～08:00）、跌破 20 共 0h、零扣血零回血', () => {
    const engine = makeEngine(NORMAL_START);
    expectSnapshot(snap(care(engine, local(1, 8), PLAN_B).pet), { hunger: 100, hydration: 100, mood: 100, health: 100, recoveryState: 'NORMAL' }, 'B-1 D1 post');
    for (let day = 1; day <= 60; day += 1) {
      const interval = advanceWithTrace(engine, local(day + 1, 8), `B-1 D${day + 1}`);
      const hungerBelow40 = belowIntervals(interval.segments, (m) => m.hunger < 40);
      const hydrationBelow40 = belowIntervals(interval.segments, (m) => m.hydration < 40);
      expectIntervals(hungerBelow40, [[local(day, 23), local(day + 1, 8)]], `B-1 Day ${day} hunger<40`);
      expectIntervals(hydrationBelow40, [[local(day, 23), local(day + 1, 8)]], `B-1 Day ${day} hydration<40`);
      expectNear(totalHours(hungerBelow40), 9.0, `B-1 Day ${day} hunger<40 hours`);
      expect(belowIntervals(interval.segments, (m) => m.hunger < 20 || m.hydration < 20)).toEqual([]);
      expect(belowIntervals(interval.segments, (m) => m.mood < 40)).toEqual([]);
      expect(healthTotals(interval.segments)).toEqual({ recovered: 0, deducted: 0 });
      expect(recoveryTransitions(interval.events)).toEqual([]);
      expectSnapshot(
        snap(interval.pet),
        { hunger: 26.4, hydration: 26.4, mood: 77.0, health: 100, recoveryState: 'NORMAL', below40Hours: 0, below20Hours: 0 },
        `B-1 D${day + 1} 08:00 pre`,
      );
      if (day < 60) {
        expectSnapshot(snap(care(engine, local(day + 1, 8), PLAN_B).pet), { hunger: 100, hydration: 100, mood: 100, health: 100 }, `B-1 D${day + 1} post`);
      }
    }
    // 第 60 日結束（Day 61 08:00 照護前）
    expectSnapshot(snap(engine.getState().pet), { health: 100, recoveryState: 'NORMAL' }, 'B-1 D61 08:00 pre');
  });
});

// ---------------------------------------------------------------------------
// 子情境 B-2（PO B2-2 勘誤）
// ---------------------------------------------------------------------------

describe('TC-09 子情境 B-2：Health 10 CRITICAL 起手，每日 08:00 3 糧 + 4 水 + 3 互動，連續 60 日（PO B2-2 勘誤）', () => {
  it('逐段對帳：Day 1 +30.5 → Day 2 40.5 → Day 3 56.0 → Day 4 71.5 → Day 5 87.0 → Day 5 16:00 滿血 NORMAL → Day 6～61 維持 100', () => {
    const engine = makeEngine({ needs: { hunger: 30, hydration: 30, mood: 50 }, health: 10, recoveryState: 'CRITICAL' });
    expectSnapshot(snap(engine.getState().pet), { hunger: 30, hydration: 30, mood: 50, health: 10, recoveryState: 'CRITICAL' }, 'B-2 D1 pre');

    const day1 = care(engine, local(1, 8), PLAN_B);
    // B2-2：照護後 Hunger/Hydration 100/100 >= 50，依 P1-4 於指令時間戳立即轉 RECOVERY_BOOST
    expectSnapshot(snap(day1.pet), { hunger: 100, hydration: 100, mood: 73, health: 10, recoveryState: 'RECOVERY_BOOST', recoveryBoostAccumulatedHours: 0 }, 'B-2 D1 post');
    expect(recoveryTransitions(day1.events)).toEqual([{ at: local(1, 8), from: 'CRITICAL', to: 'RECOVERY_BOOST' }]);

    const d1 = advanceWithTrace(engine, local(2, 8), 'B-2 D2');
    expectSegments(
      d1.merged,
      [
        { from: local(1, 8), to: local(1, 10), periodFactor: 1, recoveryState: 'RECOVERY_BOOST', recoveryRate: 10, healthEnd: 30, end: { mood: 70.5 } },
        { from: local(1, 10), to: local(1, 10, 24), periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 2.5, healthEnd: 31, end: { mood: 70 } },
        { from: local(1, 10, 24), to: local(1, 18), periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 1.25, healthEnd: 40.5, end: { hunger: 60, hydration: 60 } },
        { from: local(1, 18), to: local(1, 23), periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 0, healthEnd: 40.5 },
        { from: local(1, 23), to: local(2, 7), periodFactor: 0.3, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 0, healthEnd: 40.5 },
        { from: local(2, 7), to: local(2, 8), periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 0, healthEnd: 40.5 },
      ],
      'B-2 Day 1',
    );
    expect(recoveryTransitions(d1.events)).toEqual([{ at: local(1, 10), from: 'RECOVERY_BOOST', to: 'NATURAL_RECOVERY' }]);
    const t1 = healthTotals(d1.segments);
    expectNear(t1.recovered, 30.5, 'B-2 Day 1 recovered');
    expect(t1.deducted).toBe(0);
    expect(belowIntervals(d1.segments, (m) => m.hunger < 20 || m.hydration < 20)).toEqual([]);
    expectSnapshot(snap(d1.pet), { hunger: 26.4, hydration: 26.4, mood: 50, health: 40.5, recoveryState: 'NATURAL_RECOVERY' }, 'B-2 D2 08:00 pre');

    const expectedPre = [56.0, 71.5, 87.0];
    for (let day = 2; day <= 4; day += 1) {
      expectSnapshot(snap(care(engine, local(day, 8), PLAN_B).pet), { hunger: 100, hydration: 100, mood: 73 }, `B-2 D${day} post`);
      const iv = advanceWithTrace(engine, local(day + 1, 8), `B-2 D${day + 1}`);
      const start = expectedPre[day - 2]! - 15.5;
      expectSegments(
        iv.merged.slice(0, 2),
        [
          { from: local(day, 8), to: local(day, 10, 24), periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 2.5, healthEnd: start + 6.0 },
          { from: local(day, 10, 24), to: local(day, 18), periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 1.25, healthEnd: start + 15.5 },
        ],
        `B-2 Day ${day}`,
      );
      const totals = healthTotals(iv.segments);
      expectNear(totals.recovered, 15.5, `B-2 Day ${day} recovered`);
      expect(totals.deducted).toBe(0);
      expectSnapshot(snap(iv.pet), { hunger: 26.4, hydration: 26.4, mood: 50, health: expectedPre[day - 2]!, recoveryState: 'NATURAL_RECOVERY' }, `B-2 D${day + 1} 08:00 pre`);
    }

    // Day 5 滿血重置
    care(engine, local(5, 8), PLAN_B);
    const d5 = advanceWithTrace(engine, local(6, 8), 'B-2 D6');
    expectSegments(
      d5.merged.slice(0, 2),
      [
        { from: local(5, 8), to: local(5, 10, 24), periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 2.5, healthEnd: 93.0 },
        { from: local(5, 10, 24), to: local(5, 16), periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 1.25, healthEnd: 100.0 },
      ],
      'B-2 Day 5',
    );
    expect(d5.merged[2]!.recoveryState).toBe('NORMAL');
    expect(recoveryTransitions(d5.events)).toEqual([{ at: local(5, 16), from: 'NATURAL_RECOVERY', to: 'NORMAL' }]);
    expectSnapshot(snap(d5.pet), { health: 100, recoveryState: 'NORMAL', recoveryBoostAccumulatedHours: 0 }, 'B-2 D6 08:00 pre');

    for (let day = 6; day <= 60; day += 1) {
      care(engine, local(day, 8), PLAN_B);
      const iv = advanceWithTrace(engine, local(day + 1, 8), `B-2 D${day + 1}`);
      expect(healthTotals(iv.segments)).toEqual({ recovered: 0, deducted: 0 });
      expectSnapshot(
        snap(iv.pet),
        { hunger: 26.4, hydration: 26.4, mood: 50, health: 100, recoveryState: 'NORMAL', below40Hours: 0, below20Hours: 0 },
        `B-2 D${day + 1} 08:00 pre`,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// 子情境 B-3（前 10 日與 PRD 一致；PO 核准延長至 Day 60 驗證 40 地板）
// ---------------------------------------------------------------------------

describe('TC-09 子情境 B-3：每日 08:00 只餵 3 糧 + 3 水不互動（PO 核准延長至 Day 60）', () => {
  it('Mood 序列、Day 6 09:36 起累計、Day 9 09:36～Day 10 08:00 扣 1.12、Day 10 08:00 切換 -0.1/hr、Day 34 20:48 觸及 40 地板並維持至 Day 61', () => {
    const engine = makeEngine(NORMAL_START);
    const expectedPostMood = [97, 86, 75, 64, 53, 42, 31, 20, 12, 12];
    let floorHitAt: number | null = null;

    for (let day = 1; day <= 60; day += 1) {
      const preCare = snap(engine.getState().pet);
      const post = snap(care(engine, local(day, 8), PLAN_B3).pet);
      expectSnapshot(post, { hunger: 100, hydration: 100 }, `B-3 D${day} post`);
      expect(post.recoveryState, `B-3 D${day} post state`).toBe('NORMAL');
      expectNear(post.mood, expectedPostMood[Math.min(day, 10) - 1]!, `B-3 D${day} post mood`);
      if (day >= 2) expectSnapshot(preCare, { hunger: 26.4, hydration: 26.4 }, `B-3 D${day} pre`);

      // 照護脈衝對低心情計時之重置
      if (day === 6) {
        expectNear(preCare.below40Hours, 13.6, 'B-3 D6 pre below40Hours（Day 5 晚間 18:24 起短暫跌破 40）');
        expect(post.below40Hours, 'B-3 D6 post Mood 42 重置 below40Hours').toBe(0);
      }
      if (day === 7) {
        expectNear(preCare.below20Hours, 0.8, 'B-3 D7 pre below20Hours（Day 7 07:12 跌破 20）');
        expect(post.below20Hours, 'B-3 D7 post Mood 31 重置 below20Hours').toBe(0);
        expectNear(post.below40Hours, 22.4, 'B-3 D7 post below40Hours 持續累計');
      }
      if (day === 8) expect(post.below20Hours, 'B-3 D8 post Mood 20 重置 below20Hours').toBe(0);

      const iv = advanceWithTrace(engine, local(day + 1, 8), `B-3 D${day + 1}`);
      for (const s of iv.segments) {
        expect(s.healthAtEnd, `B-3 Day ${day} 40 安全地板`).toBeGreaterThanOrEqual(40);
        expect(s.recoveryState, `B-3 Day ${day} 不進 CRITICAL`).toBe('NORMAL');
        expect(s.healthRates.starvation, `B-3 Day ${day} 零飢餓缺水扣血`).toBe(0);
        for (const h of s.thresholdHits) if (h.field === 'health' && h.threshold === 40 && floorHitAt === null) floorHitAt = s.toTimestamp;
      }

      if (day <= 8) expect(healthTotals(iv.segments).deducted, `B-3 Day ${day} 零扣血`).toBe(0);
      if (day === 5) expectIntervals(belowIntervals(iv.segments, (m) => m.mood < 40), [[local(5, 18, 24), local(6, 8)]], 'B-3 Day 5 mood<40');
      if (day === 6) {
        const crossing = iv.merged.flatMap((m) => m.thresholdHits).find((h) => h.field === 'mood' && h.threshold === 40);
        expect(crossing).toBeDefined();
        expectTime(crossing!.at, local(6, 9, 36), 'B-3 Day 6 09:36 Mood 再次跌破 40');
      }
      if (day === 9) {
        expectSegments(
          iv.merged.slice(0, 1),
          [{ from: local(9, 8), to: local(9, 9, 36), periodFactor: 1, recoveryState: 'NORMAL', recoveryRate: 0, healthEnd: 100 }],
          'B-3 Day 9 無扣血段',
        );
        const hit72 = iv.merged[0]!.thresholdHits.find((h) => h.field === 'below40Hours' && h.threshold === 72);
        expect(hit72, 'B-3 Day 9 09:36 below40Hours 精確跨越 72').toBeDefined();
        const penalty = iv.merged.slice(1);
        expect(penalty.every((m) => m.rawMoodRate === -0.05)).toBe(true);
        expectTime(penalty[0]!.from, local(9, 9, 36), 'B-3 -0.05/hr 起點');
        expectTime(penalty[penalty.length - 1]!.to, local(10, 8), 'B-3 -0.05/hr 終點');
        expectNear((local(10, 8) - local(9, 9, 36)) / HOUR, 22.4, 'B-3 階段 2 時長');
        expectNear(healthTotals(iv.segments).deducted, 1.12, 'B-3 階段 2 扣血');
        expectNear(iv.pet.health, 98.88, 'B-3 D10 08:00 health');
        const hit48 = penalty[penalty.length - 1]!.thresholdHits.find((h) => h.field === 'below20Hours' && h.threshold === 48);
        expect(hit48, 'B-3 Day 10 08:00 below20Hours 精確抵達 48').toBeDefined();
        expectNear(iv.pet.lowMoodDuration.below20Hours, 48, 'B-3 D10 08:00 below20Hours');
      }
      if (day >= 10 && day <= 32) {
        expect(iv.merged.every((m) => m.rawMoodRate === -0.1), `B-3 Day ${day} -0.1/hr（不疊加 -0.05）`).toBe(true);
        expectNear(healthTotals(iv.segments).deducted, 2.4, `B-3 Day ${day} 每日 -2.4`);
        expectNear(iv.pet.health, 98.88 - 2.4 * (day - 9), `B-3 D${day + 1} 08:00 health`);
      }
      if (day >= 34) expectNear(iv.pet.health, 40, `B-3 D${day + 1} 08:00 health 維持 40 地板`);
    }

    expect(floorHitAt).not.toBeNull();
    expectTime(floorHitAt!, local(34, 20, 48), 'B-3 Day 34 20:48 觸及 40 安全地板');
    expectSnapshot(snap(engine.getState().pet), { health: 40, recoveryState: 'NORMAL' }, 'B-3 D61 08:00 pre');
  });
});

// ---------------------------------------------------------------------------
// 情境 C（PO C-1 勘誤）
// ---------------------------------------------------------------------------

describe('TC-09 情境 C：3 日未登入救援 ➔ 每日早晚 2 糧 + 2 水 + 2 互動（PO C-1 勘誤：逐筆 Clamp）', () => {
  it('完整 (a)～(e) 結構化對帳：照護後 91/96/70/10 BOOST、兩段暫停 4.25h／2.0h、夜間持續回血、Day 3 12:17:30 滿血 NORMAL', () => {
    const engine = makeEngine({
      needs: { hunger: 0, hydration: 0, mood: 0 },
      health: 10,
      recoveryState: 'CRITICAL',
      inventory: { [TREAT]: 2 },
    });

    // (a) 每次照護前後數值；(d) RecoveryState 轉換；(b) 逐段；(c) 暫停
    const careLog: { at: number; pre: Snapshot; post: Snapshot }[] = [];
    const transitions: { at: number; from: RecoveryState; to: RecoveryState }[] = [];
    const segments: MergedSegment[] = [];
    const rawSegments: TimeSegmentTrace[] = [];

    // Day 1 08:00 初始救援照護：3 免費乾糧 + 2 凍乾零食（同屬 FeedPet）➔ 3 免費飲水 ➔ 10 次互動（同 Tick dispatchBatch）
    const rescuePre = snap(engine.getState().pet);
    const rescue = care(engine, local(1, 8), { kibble: 3, treats: 2, water: 3, interactions: 10 });
    careLog.push({ at: local(1, 8), pre: rescuePre, post: snap(rescue.pet) });
    transitions.push(...recoveryTransitions(rescue.events));
    expect(rescue.pet.inventory[TREAT] ?? 0, '凍乾零食自背包扣減').toBe(0);

    const schedule: [number, number][] = [
      [1, 20],
      [2, 8],
      [2, 20],
      [3, 8],
      [3, 20],
    ];
    for (const [day, hour] of schedule) {
      const interval = advanceWithTrace(engine, local(day, hour), `C D${day} ${hour}:00`);
      segments.push(...interval.merged);
      rawSegments.push(...interval.segments);
      transitions.push(...recoveryTransitions(interval.events));
      const pre = snap(interval.pet);
      const result = care(engine, local(day, hour), PLAN_A);
      transitions.push(...recoveryTransitions(result.events));
      careLog.push({ at: local(day, hour), pre, post: snap(result.pet) });
      expectAllFinite(interval.pet, `C D${day} ${hour}`);
      for (const s of interval.segments) expect(Number.isFinite(s.healthAtEnd)).toBe(true);
    }

    // (a) 照護前後
    const expectedCare: [number, Partial<Snapshot>, Partial<Snapshot>][] = [
      [local(1, 8), { hunger: 0, hydration: 0, mood: 0, health: 10, recoveryState: 'CRITICAL' }, { hunger: 91, hydration: 96, mood: 70, health: 10, recoveryState: 'RECOVERY_BOOST', recoveryBoostAccumulatedHours: 0 }],
      [local(1, 20), { hunger: 43, hydration: 48, mood: 55, health: 37.1875, recoveryState: 'NATURAL_RECOVERY' }, { hunger: 93, hydration: 100, mood: 69, health: 37.1875 }],
      [local(2, 8), { hunger: 67.4, hydration: 74.4, mood: 61, health: 52.1875 }, { hunger: 100, hydration: 100, mood: 75, health: 52.1875 }],
      [local(2, 20), { hunger: 52, hydration: 52, mood: 60, health: 69.6875 }, { hunger: 100, hydration: 100, mood: 74, health: 69.6875 }],
      [local(3, 8), { hunger: 74.4, hydration: 74.4, mood: 66, health: 89.27083333333333 }, { hunger: 100, hydration: 100, mood: 80, health: 89.27083333333333, recoveryState: 'NATURAL_RECOVERY' }],
      [local(3, 20), { hunger: 52, hydration: 52, mood: 65, health: 100, recoveryState: 'NORMAL', recoveryBoostAccumulatedHours: 0 }, { hunger: 100, hydration: 100, mood: 79, health: 100, recoveryState: 'NORMAL' }],
    ];
    expect(careLog.length).toBe(expectedCare.length);
    expectedCare.forEach(([at, pre, post], i) => {
      expect(careLog[i]!.at).toBe(at);
      expectSnapshot(careLog[i]!.pre, pre, `C care[${i}] pre`);
      expectSnapshot(careLog[i]!.post, post, `C care[${i}] post`);
    });

    // (b) 每個日夜區段起訖、RecoveryState、回血速率、回血後 Health 與終點數值
    const fullAt = local(3, 12, 17, 30); // 89.2708333… + 2.5 × 103/24 h = 100
    const fullHours = (fullAt - local(3, 8)) / HOUR;
    expectNear(fullHours, 103 / 24, 'C Day 3 滿血所需時數');
    expectSegments(
      segments,
      [
        { from: local(1, 8), to: local(1, 10), periodFactor: 1, recoveryState: 'RECOVERY_BOOST', recoveryRate: 10, healthEnd: 30, end: { hunger: 83, hydration: 88, mood: 67.5 } },
        { from: local(1, 10), to: local(1, 15, 45), periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 1.25, healthEnd: 37.1875, end: { hunger: 60, hydration: 65, mood: 60.3125 } },
        { from: local(1, 15, 45), to: local(1, 20), periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 0, healthEnd: 37.1875, end: { hunger: 43, hydration: 48, mood: 55 } },
        { from: local(1, 20), to: local(1, 23), periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 1.25, healthEnd: 40.9375, end: { hunger: 81, hydration: 88, mood: 65.25 } },
        { from: local(1, 23), to: local(2, 7), periodFactor: 0.3, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 1.25, healthEnd: 50.9375, end: { hunger: 71.4, hydration: 78.4, mood: 62.25 } },
        { from: local(2, 7), to: local(2, 8), periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 1.25, healthEnd: 52.1875, end: { hunger: 67.4, hydration: 74.4, mood: 61 } },
        { from: local(2, 8), to: local(2, 12), periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 2.5, healthEnd: 62.1875, end: { hunger: 84, hydration: 84, mood: 70 } },
        { from: local(2, 12), to: local(2, 18), periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 1.25, healthEnd: 69.6875, end: { hunger: 60, hydration: 60, mood: 62.5 } },
        { from: local(2, 18), to: local(2, 20), periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 0, healthEnd: 69.6875, end: { hunger: 52, hydration: 52, mood: 60 } },
        { from: local(2, 20), to: local(2, 23), periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 2.5, healthEnd: 77.1875, end: { hunger: 88, hydration: 88, mood: 70.25 } },
        { from: local(2, 23), to: local(2, 23, 40), periodFactor: 0.3, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 2.5, healthEnd: 77.1875 + 2.5 * (2 / 3), end: { hunger: 87.2, hydration: 87.2, mood: 70 } },
        { from: local(2, 23, 40), to: local(3, 7), periodFactor: 0.3, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 1.25, healthEnd: 77.1875 + 2.5 * (2 / 3) + 1.25 * (22 / 3), end: { hunger: 78.4, hydration: 78.4, mood: 67.25 } },
        { from: local(3, 7), to: local(3, 8), periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 1.25, healthEnd: 89.27083333333333, end: { hunger: 74.4, hydration: 74.4, mood: 66 } },
        { from: local(3, 8), to: fullAt, periodFactor: 1, recoveryState: 'NATURAL_RECOVERY', recoveryRate: 2.5, healthEnd: 100, end: { hunger: 100 - 4 * (103 / 24), hydration: 100 - 4 * (103 / 24), mood: 80 - 1.25 * (103 / 24) } },
        { from: fullAt, to: local(3, 20), periodFactor: 1, recoveryState: 'NORMAL', recoveryRate: 0, healthEnd: 100, end: { hunger: 52, hydration: 52, mood: 65 } },
      ],
      'C 逐段',
    );
    // 夜間 23:00～07:00 不因夜間自動暫停回血（完整 24 小時 Recovery 計算要求第 3 點）
    for (const s of segments) if (s.periodFactor === 0.3) expect(s.recoveryRate, 'C 夜間持續回血').toBeGreaterThan(0);
    // 回血量 = 速率 × 實際時數
    for (const s of segments) expectNear(s.healthDelta, s.recoveryRate * s.hours, `C 回血量 ${s.from}`);

    // (c) 每日 Hunger < 60 或 Hydration < 60 起訖與暫停時數（僅計 NATURAL_RECOVERY 中因需求不足之暫停）
    const day1 = rawSegments.filter((s) => s.fromTimestamp < local(2, 8));
    const day2 = rawSegments.filter((s) => s.fromTimestamp >= local(2, 8) && s.fromTimestamp < local(3, 8));
    const day3 = rawSegments.filter((s) => s.fromTimestamp >= local(3, 8));
    expectIntervals(belowIntervals(day1, (m) => m.hunger < 60), [[local(1, 15, 45), local(1, 20)]], 'C Day 1 hunger<60');
    expectIntervals(belowIntervals(day1, (m) => m.hydration < 60), [[local(1, 17), local(1, 20)]], 'C Day 1 hydration<60');
    const day1Low = belowIntervals(day1, (m) => m.hunger < 60 || m.hydration < 60);
    expectIntervals(day1Low, [[local(1, 15, 45), local(1, 20)]], 'C Day 1 暫停（先觸發者 Hunger）');
    expectNear(totalHours(day1Low), 4.25, 'C Day 1 累積暫停');
    const day2Low = belowIntervals(day2, (m) => m.hunger < 60 || m.hydration < 60);
    expectIntervals(day2Low, [[local(2, 18), local(2, 20)]], 'C Day 2 暫停');
    expectNear(totalHours(day2Low), 2.0, 'C Day 2 累積暫停');
    const suspended = (list: readonly TimeSegmentTrace[]) =>
      totalHours(belowIntervals(list.filter((s) => s.recoveryState === 'NATURAL_RECOVERY' && s.healthRates.recovery === 0), () => true));
    expectNear(suspended(day1), 4.25, 'C Day 1 NATURAL_RECOVERY 暫停時數');
    expectNear(suspended(day2), 2.0, 'C Day 2 NATURAL_RECOVERY 暫停時數');
    expect(suspended(day3), 'C Day 3 滿血前零暫停').toBe(0);
    expectIntervals(belowIntervals(day3, (m) => m.hunger < 60 || m.hydration < 60), [[local(3, 18), local(3, 20)]], 'C Day 3 需求 < 60（已 NORMAL）');

    // (d) RecoveryState 每次轉換之精確時間
    expect(transitions.map((t) => [t.from, t.to])).toEqual([
      ['CRITICAL', 'RECOVERY_BOOST'],
      ['RECOVERY_BOOST', 'NATURAL_RECOVERY'],
      ['NATURAL_RECOVERY', 'NORMAL'],
    ]);
    expectTime(transitions[0]!.at, local(1, 8), 'C CRITICAL ➔ RECOVERY_BOOST');
    expectTime(transitions[1]!.at, local(1, 10), 'C RECOVERY_BOOST ➔ NATURAL_RECOVERY');
    expectTime(transitions[2]!.at, fullAt, 'C NATURAL_RECOVERY ➔ NORMAL');

    // (e) Health 首次達到 100 之精確日期與時間
    const firstFull = rawSegments.find((s) => s.healthAtEnd === 100);
    expect(firstFull).toBeDefined();
    expectTime(firstFull!.toTimestamp, fullAt, 'C Health 首次達 100（Day 3 12:17:30）');
    expect(firstFull!.recoveryBoostAccumulatedHoursAtEnd, 'C 滿血重置 boost 歸零').toBe(0);
  });
});
