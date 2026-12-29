/**
 * TC-MH-11：存檔與讀檔持久化（Master PRD v2.1.31 §8.E.3 第 11 點、§8.E.1；SPEC-03 設計 §6；派工包 §1 第 4 點、AC3）。
 *
 * Phase A 以 JSON Adapter（`@shinuan/storage-json` `JsonGameRepository`）執行：
 * (1) Day 1 08:00 建立 Fixture（health 100、mood 10、hunger 80、hydration 80、lowMoodDuration {55.5, 23.5}）；
 * (2) 寫入存檔；(3) 以全新 Repository 實例重新載入；(4) 斷言 {55.5, 23.5}（誤差 < 1e-9）；
 * (5) `TimeEngine` 推進 1.0 小時；(6) 斷言 {56.5, 24.5}（由原累積值續算而非歸零，誤差 < 1e-9）。
 * Fixture 數值取自 PRD 原文，不新增遊戲規則或調整門檻。
 */
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { GameState } from '../../packages/contracts/src/index';
import { advancePetStateTo, createInitialDailyLimits, ensureAccountMeta } from '../../packages/game-core/src/index';
import { MS_PER_HOUR, localToUtcMs } from '../../packages/game-core/test/time-helpers';
import { makeHealthPet } from '../../packages/game-core/test/health-helpers';
import { JsonGameRepository, SAVE_FILE_NAMES } from '../../packages/storage-json/src/index';

const EPS = 1e-9;
const TIMEZONES = [480, -300, 330] as const;
const dirs: string[] = [];

afterEach(async () => {
  while (dirs.length > 0) await rm(dirs.pop()!, { recursive: true, force: true });
});

function close(actual: number, expected: number): void {
  expect(Math.abs(actual - expected), `actual ${actual} vs expected ${expected}`).toBeLessThan(EPS);
}

function fixtureState(tz: number): GameState {
  const day1At0800 = localToUtcMs(tz, 2026, 3, 10, 8);
  // 完整 v2.1.31 存檔外形（`discoveredQuirks` 取契約預設 `[]`，與讀檔補齊遷移結果一致）
  const pet = {
    ...makeHealthPet({
      lastSimulatedAt: day1At0800,
      health: 100,
      needs: { mood: 10, hunger: 80, hydration: 80 },
      lowMoodDuration: { below40Hours: 55.5, below20Hours: 23.5 },
    }),
    discoveredQuirks: [],
    // v2.1.35 選填增量取契約預設值，與讀檔補齊遷移結果一致（PO 2026-12-24 核准，D-RP-13）
    foodBowl: null,
    waterBowl: null,
    selfFeedingStats: { meals: 0, drinks: 0 },
    // v2.1.37 選填增量，同上
    homeDoor: { locked: true, lastCheckedSlot: null },
    litterBox: { pee: 0, poop: 0, dirtySince: null, bladder: 0, bowel: 0, pending: [] },
  };
  return {
    schemaVersion: 2,
    gameCoreVersion: '0.0.0',
    pet,
    dailyLimits: {
      ...createInitialDailyLimits(day1At0800, tz),
      careStreak: { days: 0, completedDate: null, bridgedDate: null, lastRewardAt: null, today: null },
    },
    accountMeta: ensureAccountMeta({ pet }),
    activePendingLitter: null,
  };
}

describe('TC-MH-11：lowMoodDuration 跨存檔與重啟生命週期完整保留並正確續算', () => {
  for (const tz of TIMEZONES) {
    it(`時區偏移 ${tz}：存檔 → 全新 Repository 重載 {55.5, 23.5} → 推進 1.0h → {56.5, 24.5}`, async () => {
      const dir = await mkdtemp(join(tmpdir(), 'shinuan-tc-mh-11-'));
      dirs.push(dir);

      // (1)(2) 建立初始狀態並寫入存檔
      const initial = fixtureState(tz);
      await new JsonGameRepository({ directory: dir }).save(initial);
      const onDisk = JSON.parse(await readFile(join(dir, SAVE_FILE_NAMES.main), 'utf8')) as GameState;
      expect(onDisk.pet.lowMoodDuration).toEqual({ below40Hours: 55.5, below20Hours: 23.5 });

      // (3) 關閉並以全新 Repository 實例重新載入
      const reloaded = await new JsonGameRepository({ directory: dir }).loadWithDiagnostics();
      expect(reloaded).toMatchObject({ source: 'main', recoveredFromBackup: false, migratedFromVersion: null });
      const loaded = reloaded.state!;

      // (4) 讀檔後完整保留
      close(loaded.pet.lowMoodDuration.below40Hours, 55.5);
      close(loaded.pet.lowMoodDuration.below20Hours, 23.5);
      expect(loaded).toEqual(initial);

      // (5) 推進模擬時間 1.0 小時（TimeEngine）
      const advanced = advancePetStateTo(loaded.pet, loaded.pet.lastSimulatedAt + 1.0 * MS_PER_HOUR, tz).pet;

      // (6) 由原累積值續算而非歸零
      expect(advanced.needs.mood).toBeLessThan(20);
      close(advanced.lowMoodDuration.below40Hours, 56.5);
      close(advanced.lowMoodDuration.below20Hours, 24.5);
    });
  }

  it('續算結果與「未經存檔直接推進」完全一致（序列化不造成任何數值漂移）', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'shinuan-tc-mh-11-'));
    dirs.push(dir);
    const tz = 480;
    const initial = fixtureState(tz);
    const target = initial.pet.lastSimulatedAt + 1.0 * MS_PER_HOUR;
    await new JsonGameRepository({ directory: dir }).save(initial);
    const loaded = (await new JsonGameRepository({ directory: dir }).load())!;
    const viaSave = advancePetStateTo(loaded.pet, target, tz).pet;
    const direct = advancePetStateTo(initial.pet, target, tz).pet;
    expect(viaSave).toEqual(direct);

    // 續算後再存檔／重載仍一致
    await new JsonGameRepository({ directory: dir }).save({ ...loaded, pet: viaSave });
    const again = (await new JsonGameRepository({ directory: dir }).load())!;
    close(again.pet.lowMoodDuration.below40Hours, 56.5);
    close(again.pet.lowMoodDuration.below20Hours, 24.5);
  });
});
