/**
 * S1-04 R1 每日免費繁育上限、本地日期與帳號名額純函式測試
 * （S1-04 設計 §4；SPEC-03 §2.2；PRD §8.C.1 時區公式；PO Q2 = A、Q3 = A）。
 */
import { describe, expect, it } from 'vitest';
import type { DailyLimits } from '@shinuan/contracts';
import type { LitterAdoptionState } from '../src/index';
import {
  DAILY_FREE_LITTER_LIMIT,
  GeneticsError,
  calculateAdoptionSlotPolicy,
  confirmLitterAdoption,
  createInitialDailyLimits,
  ensureAccountMeta,
  generateKittenFromParents,
  getDailyLitterStatus,
  requestDailyLitter,
  syncDailyLimitsForDate,
  toLocalDateString,
} from '../src/index';
import { V1_CONFIG } from './helpers';
import { parent } from './individual-helpers';

const TAIPEI = 480;
const HOUR = 3_600_000;
/** 2026-11-28T16:00:00Z = 台北 2026-11-29 00:00。 */
const TAIPEI_MIDNIGHT = Date.UTC(2026, 10, 28, 16, 0, 0);

const LEGACY_LIMITS: DailyLimits = {
  localDate: '2026-11-29',
  lastClaimedLocalDate: '2026-11-28',
  lastClaimedTimestamp: 1_700_000_000_000,
  lastActiveLocalDate: '2026-11-29',
  claimedRewardIds: ['daily_check_in'],
  exploredProductIds: ['free_basic_kibble'],
  shopOpenedToday: true,
  explorationCoinsEarned: 20,
  interactionCoinsEarned: 15,
  dailyHighHealthRewardClaimed: true,
};

describe('toLocalDateString（localMs = utcMs + offset × 60_000，只讀 UTC 欄位）', () => {
  it('台北 UTC+8 跨午夜邊界', () => {
    expect(toLocalDateString(TAIPEI_MIDNIGHT, TAIPEI)).toBe('2026-11-29');
    expect(toLocalDateString(TAIPEI_MIDNIGHT - 1, TAIPEI)).toBe('2026-11-28');
    expect(toLocalDateString(TAIPEI_MIDNIGHT, 0)).toBe('2026-11-28');
    expect(toLocalDateString(Date.UTC(2026, 0, 1, 3, 0, 0), -300)).toBe('2025-12-31');
    expect(toLocalDateString(Date.UTC(2028, 1, 29, 12), 0)).toBe('2028-02-29');
  });

  it('非法時間戳或時區偏移 fail-closed', () => {
    for (const ts of [Number.NaN, Number.POSITIVE_INFINITY, '1' as never]) {
      expect(() => toLocalDateString(ts, 0)).toThrow(GeneticsError);
    }
    for (const tz of [0.5, Number.NaN, 1441, -1441, '480' as never]) {
      expect(() => toLocalDateString(TAIPEI_MIDNIGHT, tz)).toThrow(/timezoneOffsetMinutes/);
    }
  });
});

describe('syncDailyLimitsForDate（SPEC-03 §2.2 原文）', () => {
  it('同日：不變更，僅補齊 R1 選填預設值（舊存檔缺欄位）', () => {
    const r = syncDailyLimitsForDate(LEGACY_LIMITS, TAIPEI_MIDNIGHT + 10 * HOUR, TAIPEI);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.dayRolledOver).toBe(false);
    expect(r.dailyLimits).toEqual({ ...LEGACY_LIMITS, littersGeneratedToday: 0, lastLitterGeneratedAt: null });
  });

  it('跨本地午夜：重置全部當日欄位，保留 lastClaimed* 與 lastLitterGeneratedAt', () => {
    const limits: DailyLimits = { ...LEGACY_LIMITS, littersGeneratedToday: 3, lastLitterGeneratedAt: TAIPEI_MIDNIGHT + HOUR };
    const r = syncDailyLimitsForDate(limits, TAIPEI_MIDNIGHT + 25 * HOUR, TAIPEI);
    expect(r).toEqual({
      ok: true,
      dayRolledOver: true,
      dailyLimits: {
        localDate: '2026-11-30',
        lastClaimedLocalDate: '2026-11-28',
        lastClaimedTimestamp: 1_700_000_000_000,
        lastActiveLocalDate: '2026-11-30',
        claimedRewardIds: [],
        exploredProductIds: [],
        shopOpenedToday: false,
        explorationCoinsEarned: 0,
        interactionCoinsEarned: 0,
        dailyHighHealthRewardClaimed: false,
        littersGeneratedToday: 0,
        lastLitterGeneratedAt: TAIPEI_MIDNIGHT + HOUR,
      },
    });
  });

  it.each([
    ['currentLocalDate < localDate', { ...LEGACY_LIMITS }, TAIPEI_MIDNIGHT - HOUR],
    ['currentLocalDate < lastActiveLocalDate', { ...LEGACY_LIMITS, localDate: '2026-11-28', lastActiveLocalDate: '2026-11-29' }, TAIPEI_MIDNIGHT - HOUR],
    ['now < lastLitterGeneratedAt（同日）', { ...LEGACY_LIMITS, littersGeneratedToday: 2, lastLitterGeneratedAt: TAIPEI_MIDNIGHT + 5 * HOUR }, TAIPEI_MIDNIGHT + 4 * HOUR],
  ] as const)('時鐘／日期倒退（%s）→ CLOCK_OR_DATE_ROLLBACK，原樣保留', (_label, limits, now) => {
    const r = syncDailyLimitsForDate(limits, now, TAIPEI);
    expect(r).toEqual({ ok: false, reason: 'CLOCK_OR_DATE_ROLLBACK', dailyLimits: limits });
  });

  it('非法 dailyLimits fail-closed', () => {
    expect(() => syncDailyLimitsForDate({ ...LEGACY_LIMITS, localDate: '2026/11/29' }, TAIPEI_MIDNIGHT, TAIPEI)).toThrow(/localDate/);
    expect(() => syncDailyLimitsForDate({ ...LEGACY_LIMITS, littersGeneratedToday: -1 }, TAIPEI_MIDNIGHT, TAIPEI)).toThrow(GeneticsError);
    expect(() => syncDailyLimitsForDate(null as never, TAIPEI_MIDNIGHT, TAIPEI)).toThrow(GeneticsError);
  });
});

describe('requestDailyLitter（R1 每日 3 胎、防重入、放棄確認、保底）', () => {
  const father = parent('male', { orange: ['O'] });
  const mother = parent('female', { whiteSpotting: ['S', 's'] });
  const base = (now: number): LitterAdoptionState => ({ dailyLimits: createInitialDailyLimits(now, TAIPEI), activePendingLitter: null });
  const req = (litterSeed: string, now: number, abandonCurrentLitter = false) => ({
    father,
    mother,
    litterSeed,
    nowTimestamp: now,
    timezoneOffsetMinutes: TAIPEI,
    abandonCurrentLitter,
  });

  it('連續 3 胎成功、第 4 胎拒絕並保留第 3 胎；同 seed 重複點擊不扣減', () => {
    const t0 = TAIPEI_MIDNIGHT + 9 * HOUR;
    let state = base(t0);
    const first = requestDailyLitter(V1_CONFIG, state, req('L1', t0));
    expect(first.ok && first.reused).toBe(false);
    if (!first.ok) return;
    state = first.state;
    expect(state.dailyLimits).toMatchObject({ littersGeneratedToday: 1, lastLitterGeneratedAt: t0 });

    const replay = requestDailyLitter(V1_CONFIG, state, req('L1', t0 + 1000));
    expect(replay.ok && replay.reused).toBe(true);
    if (replay.ok) expect(replay.state).toBe(state);

    const noConfirm = requestDailyLitter(V1_CONFIG, state, req('L2', t0 + 1000));
    expect(noConfirm).toMatchObject({ ok: false, reason: 'PENDING_LITTER_EXISTS' });
    if (!noConfirm.ok) expect(noConfirm.state).toBe(state);

    for (const [seed, count] of [['L2', 2], ['L3', 3]] as const) {
      const r = requestDailyLitter(V1_CONFIG, state, req(seed, t0 + count * 1000, true));
      expect(r.ok).toBe(true);
      if (!r.ok) return;
      state = r.state;
      expect(state.dailyLimits.littersGeneratedToday).toBe(count);
    }
    const fourth = requestDailyLitter(V1_CONFIG, state, req('L4', t0 + 9000, true));
    expect(fourth).toMatchObject({ ok: false, reason: 'DAILY_LITTER_LIMIT_REACHED' });
    if (!fourth.ok) expect(fourth.state.activePendingLitter?.litterSeed).toBe('L3');
    expect(getDailyLitterStatus(state, t0 + 9000, TAIPEI)).toMatchObject({
      limit: DAILY_FREE_LITTER_LIMIT,
      littersGeneratedToday: 3,
      remainingLitters: 0,
      hasPendingLitter: true,
      canGenerateLitter: false,
      canAbandonPendingLitter: false,
    });

    // 重啟還原：同一當胎同 seed 仍直接回傳，不重複扣減
    const restored = requestDailyLitter(V1_CONFIG, JSON.parse(JSON.stringify(state)), req('L3', t0 + 10_000));
    expect(restored.ok && restored.reused).toBe(true);

    // 隔日重置後可再繁育
    const nextDay = requestDailyLitter(V1_CONFIG, state, req('D2', t0 + 24 * HOUR, true));
    expect(nextDay.ok).toBe(true);
    if (nextDay.ok) expect(nextDay.state.dailyLimits).toMatchObject({ localDate: '2026-11-30', littersGeneratedToday: 1 });
  });

  it('時鐘回撥拒絕繁育且不重置；保留其他 GameState 欄位', () => {
    const t0 = TAIPEI_MIDNIGHT + 9 * HOUR;
    const r = requestDailyLitter(V1_CONFIG, { ...base(t0), extra: 'keep' }, req('A', t0));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.state.extra).toBe('keep');
    const rollback = requestDailyLitter(V1_CONFIG, r.state, req('B', t0 - HOUR, true));
    expect(rollback).toMatchObject({ ok: false, reason: 'CLOCK_OR_DATE_ROLLBACK' });
    if (!rollback.ok) expect(rollback.state).toBe(r.state);
  });

  it('B-01：同 seed 重播遇時鐘回撥（早於 lastLitterGeneratedAt）一律拒絕，state 不變', () => {
    const t0 = TAIPEI_MIDNIGHT + 9 * HOUR;
    const first = requestDailyLitter(V1_CONFIG, { ...base(t0), extra: 'keep' }, req('R1', t0));
    if (!first.ok) throw new Error('precondition');
    const state = first.state;
    const snapshot = JSON.stringify(state);
    // 同一本地日內回撥 1 分鐘
    const sameDay = requestDailyLitter(V1_CONFIG, state, req('R1', t0 - 60_000));
    expect(sameDay).toMatchObject({ ok: false, reason: 'CLOCK_OR_DATE_ROLLBACK' });
    if (!sameDay.ok) expect(sameDay.state).toBe(state);
    // 本地日期倒退至前一日
    const prevDay = requestDailyLitter(V1_CONFIG, state, req('R1', t0 - 24 * HOUR));
    expect(prevDay).toMatchObject({ ok: false, reason: 'CLOCK_OR_DATE_ROLLBACK' });
    if (!prevDay.ok) expect(prevDay.state).toBe(state);
    // 序列化還原後同 seed 回撥亦拒絕
    const restored = requestDailyLitter(V1_CONFIG, JSON.parse(snapshot), req('R1', t0 - 1));
    expect(restored).toMatchObject({ ok: false, reason: 'CLOCK_OR_DATE_ROLLBACK' });
    expect(JSON.stringify(state)).toBe(snapshot);
  });

  it('B-01：同 seed 跨本地日重播 ➔ reused、不扣減胎數、同步跨日後 dailyLimits', () => {
    const t0 = TAIPEI_MIDNIGHT + 9 * HOUR;
    const first = requestDailyLitter(V1_CONFIG, { ...base(t0), extra: 'keep' }, req('X1', t0));
    if (!first.ok) throw new Error('precondition');
    const state = first.state;
    const snapshot = JSON.stringify(state);
    const t1 = t0 + 24 * HOUR;
    const replay = requestDailyLitter(V1_CONFIG, state, req('X1', t1));
    expect(replay.ok && replay.reused).toBe(true);
    if (!replay.ok) return;
    expect(replay.litter).toBe(state.activePendingLitter);
    expect(replay.state.activePendingLitter).toBe(state.activePendingLitter);
    expect(replay.state.extra).toBe('keep');
    expect(replay.state.dailyLimits).toMatchObject({
      localDate: '2026-11-30',
      lastActiveLocalDate: '2026-11-30',
      littersGeneratedToday: 0,
      lastLitterGeneratedAt: t0,
    });
    expect(JSON.stringify(state)).toBe(snapshot);
    // 再次同 seed 重播（同日）➔ 原 state、胎數仍為 0
    const again = requestDailyLitter(V1_CONFIG, replay.state, req('X1', t1 + 1000));
    expect(again.ok && again.reused).toBe(true);
    if (again.ok) expect(again.state).toBe(replay.state);
    // 跨日重播後回到前一日 ➔ 拒絕
    const back = requestDailyLitter(V1_CONFIG, replay.state, req('X1', t0 + 1000));
    expect(back).toMatchObject({ ok: false, reason: 'CLOCK_OR_DATE_ROLLBACK' });
    if (!back.ok) expect(back.state).toBe(replay.state);
    // 跨日後放棄換新胎 ➔ 當日第 1 胎
    const next = requestDailyLitter(V1_CONFIG, replay.state, req('X2', t1 + 2000, true));
    expect(next.ok && next.reused).toBe(false);
    if (next.ok) expect(next.state.dailyLimits).toMatchObject({ littersGeneratedToday: 1, lastLitterGeneratedAt: t1 + 2000 });
  });

  it('B-01：同日達 3 胎同 seed 重播仍還原既有當胎；跨日重播重置胎數為 0', () => {
    const t0 = TAIPEI_MIDNIGHT + 9 * HOUR;
    let state = base(t0);
    for (const [i, seed] of ['F1', 'F2', 'F3'].entries()) {
      const r = requestDailyLitter(V1_CONFIG, state, req(seed, t0 + i * 1000, true));
      if (!r.ok) throw new Error('precondition');
      state = r.state;
    }
    expect(state.dailyLimits.littersGeneratedToday).toBe(DAILY_FREE_LITTER_LIMIT);
    const sameDay = requestDailyLitter(V1_CONFIG, state, req('F3', t0 + 5000));
    expect(sameDay.ok && sameDay.reused).toBe(true);
    if (sameDay.ok) {
      expect(sameDay.state).toBe(state);
      expect(sameDay.litter.litterSeed).toBe('F3');
    }
    const rollback = requestDailyLitter(V1_CONFIG, state, req('F3', t0 + 1000));
    expect(rollback).toMatchObject({ ok: false, reason: 'CLOCK_OR_DATE_ROLLBACK' });
    if (!rollback.ok) expect(rollback.state).toBe(state);
    const crossDay = requestDailyLitter(V1_CONFIG, state, req('F3', t0 + 24 * HOUR));
    expect(crossDay.ok && crossDay.reused).toBe(true);
    if (crossDay.ok) {
      expect(crossDay.litter).toBe(state.activePendingLitter);
      expect(crossDay.state.dailyLimits).toMatchObject({ localDate: '2026-11-30', littersGeneratedToday: 0, lastLitterGeneratedAt: t0 + 2000 });
    }
  });
});

describe('AccountMeta 遷移與 AdoptionSlotPolicy', () => {
  it('缺失 accountMeta → 確定性預設並回填既有 pet.id', () => {
    expect(ensureAccountMeta({})).toEqual({
      accountId: 'local-default-account',
      maxFreeOwnedPets: 1,
      purchasedExtraPetSlots: 0,
      ownedPetIds: [],
    });
    expect(ensureAccountMeta({ pet: { id: 'pet-legacy-1' } }).ownedPetIds).toEqual(['pet-legacy-1']);
    expect(ensureAccountMeta({ accountMeta: null, pet: { id: 'pet-legacy-1' } }).ownedPetIds).toEqual(['pet-legacy-1']);
  });

  it('既有 accountMeta：去重回填活躍 pet.id，不得憑空增加名額', () => {
    const meta = { accountId: 'acc', maxFreeOwnedPets: 1, purchasedExtraPetSlots: 0, ownedPetIds: ['p1', 'p1'] };
    expect(ensureAccountMeta({ accountMeta: meta, pet: { id: 'p1' } }).ownedPetIds).toEqual(['p1']);
    expect(ensureAccountMeta({ accountMeta: meta, pet: { id: 'p2' } }).ownedPetIds).toEqual(['p1', 'p2']);
    expect(calculateAdoptionSlotPolicy(ensureAccountMeta({ pet: { id: 'p1' } }))).toEqual({
      maxFreeOwnedPets: 1,
      purchasedExtraPetSlots: 0,
      totalAllowedPets: 1,
      ownedPetCount: 1,
      remainingSlots: 0,
    });
  });

  it('架構支援 n：maxFreeOwnedPets + purchasedExtraPetSlots', () => {
    const policy = calculateAdoptionSlotPolicy({ accountId: 'a', maxFreeOwnedPets: 2, purchasedExtraPetSlots: 3, ownedPetIds: ['x'] });
    expect(policy).toMatchObject({ totalAllowedPets: 5, ownedPetCount: 1, remainingSlots: 4 });
  });

  it('非法 accountMeta fail-closed', () => {
    expect(() => calculateAdoptionSlotPolicy({ accountId: '', maxFreeOwnedPets: 1, purchasedExtraPetSlots: 0, ownedPetIds: [] })).toThrow(
      GeneticsError,
    );
    expect(() =>
      ensureAccountMeta({ accountMeta: { accountId: 'a', maxFreeOwnedPets: -1, purchasedExtraPetSlots: 0, ownedPetIds: [] } }),
    ).toThrow(/maxFreeOwnedPets/);
  });
});

describe('confirmLitterAdoption', () => {
  const father = parent('male', { orange: ['O'] }, 'domestic', 'dad-x');
  const mother = parent('female', {}, 'domestic', 'mom-x');
  const t0 = TAIPEI_MIDNIGHT + 9 * HOUR;
  const withLitter = (): LitterAdoptionState => {
    const initial: LitterAdoptionState = { dailyLimits: createInitialDailyLimits(t0, TAIPEI), activePendingLitter: null };
    const r = requestDailyLitter(
      V1_CONFIG,
      initial,
      { father, mother, litterSeed: 'adopt', nowTimestamp: t0, timezoneOffsetMinutes: TAIPEI },
    );
    if (!r.ok) throw new Error('precondition');
    return r.state;
  };

  it('檢查名額、重建完整小貓（含 quirks）、寫入 ownedPetIds 並清空當胎', () => {
    const state = withLitter();
    const ids = state.activePendingLitter!.kittens.map((k) => k.kittenId);
    expect(confirmLitterAdoption(V1_CONFIG, state, { kittenIds: ids.slice(0, 2), presetParents: [father, mother] })).toMatchObject({
      ok: false,
      reason: 'ADOPTION_SLOT_LIMIT_REACHED',
    });
    const r = confirmLitterAdoption(V1_CONFIG, state, { kittenIds: [ids[1]!], presetParents: [father, mother] });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.adoptedKittens[0]).toEqual(generateKittenFromParents(V1_CONFIG, { father, mother, seed: ids[1]! }));
    expect(r.unadoptedSiblingCount).toBe(ids.length - 1);
    expect(r.state.activePendingLitter).toBeNull();
    expect(r.state.accountMeta?.ownedPetIds).toEqual([ids[1]]);
    expect(r.slotPolicy.remainingSlots).toBe(0);
  });

  it('拒絕：無當胎、非法選擇、找不到父母', () => {
    const state = withLitter();
    const id = state.activePendingLitter!.kittens[0]!.kittenId;
    expect(confirmLitterAdoption(V1_CONFIG, { ...state, activePendingLitter: null }, { kittenIds: [id], presetParents: [] })).toMatchObject({
      reason: 'NO_PENDING_LITTER',
    });
    for (const kittenIds of [[], ['ghost'], [id, id]]) {
      expect(confirmLitterAdoption(V1_CONFIG, state, { kittenIds, presetParents: [father, mother] })).toMatchObject({
        reason: 'INVALID_KITTEN_SELECTION',
      });
    }
    expect(confirmLitterAdoption(V1_CONFIG, state, { kittenIds: [id], presetParents: [father] })).toMatchObject({
      reason: 'PRESET_PARENT_NOT_FOUND',
    });
  });
});
