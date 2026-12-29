/**
 * EconomyEngine 邊界與 Fail-Closed 單元測試（SHINUAN-S3-01；SPEC-03 設計 §2；PO 決策 S3-01 §3）。
 *
 * 必含：一次離線跨越 2～3 個本地午夜（advanceEconomyTimeTo 至多 +25 一次且不補發舊日）、CarePause 凍結不誤觸日結。
 */
import { describe, expect, it } from 'vitest';
import type { CoinsChangedEvent, CommandRejectedEvent, GameEvent, GameState } from '@shinuan/contracts';
import {
  ECONOMY_COIN_REASONS,
  ECONOMY_REJECTION_REASONS,
  EconomyEngineError,
  advanceEconomyTimeTo,
  evaluateDailyHighHealthReward,
  executeEconomyCommand,
  listShopItems,
  type EconomyCommand,
  type EconomyState,
} from '../src/index';
import { ECONOMY_TEST_CATALOG, TZ_TAIPEI as TZ, makeEconomyState, variantItem } from './economy-helpers';
import { MS_PER_HOUR, localToUtcMs, snapshot } from './time-helpers';

const CATALOG = ECONOMY_TEST_CATALOG;
const at = (day: number, hour: number, minute = 0) => localToUtcMs(TZ, 2026, 12, day, hour, minute);

function run(state: EconomyState, command: EconomyCommand, tz = TZ) {
  return executeEconomyCommand(state, CATALOG, command, tz);
}

function rejection(events: readonly GameEvent[]): string | undefined {
  return (events.find((e) => e.type === 'CommandRejected') as CommandRejectedEvent | undefined)?.reason;
}

function rewardEvents(events: readonly GameEvent[]): CoinsChangedEvent[] {
  return events.filter((e): e is CoinsChangedEvent => e.type === 'CoinsChanged' && e.reason === 'DAILY_HIGH_HEALTH_REWARD');
}

function expectEconomyError(fn: () => unknown, code: string): void {
  let caught: unknown;
  try {
    fn();
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(EconomyEngineError);
  expect((caught as EconomyEngineError).code).toBe(code);
}

describe('統一代碼常數', () => {
  it('CoinsChanged／CommandRejected reason 代碼與 PO 決策 §3 #2 完全一致', () => {
    expect(Object.values(ECONOMY_COIN_REASONS)).toEqual([
      'DAILY_CHECK_IN',
      'OPEN_SHOP',
      'INSPECT_PRODUCT',
      'INTERACTION',
      'BUY_ITEM',
      'DAILY_HIGH_HEALTH_REWARD',
      // v2.1.35 連續照顧新增（PRD §8.C.3 第 5 點）；以上代碼維持原樣
      'CARE_STREAK_REWARD',
    ]);
    expect(Object.values(ECONOMY_REJECTION_REASONS)).toEqual([
      'CLOCK_OR_DATE_ROLLBACK',
      'DAILY_CHECK_IN_ALREADY_CLAIMED',
      'DAILY_CHECK_IN_COOLDOWN',
      'FREE_ITEM_NO_PURCHASE_REQUIRED',
      'ITEM_NOT_FOUND',
      'ITEM_NOT_AVAILABLE',
      'INVALID_QUANTITY',
      'INSUFFICIENT_COINS',
      'INVALID_ITEM_CATEGORY',
      'INSUFFICIENT_INVENTORY',
      // v2.1.35 貓碗新增（PRD §8.C.4 第 1 點）；以上 10 個代碼維持 PO 決策原樣
      'BOWL_ALREADY_FULL',
      'BOWL_ALREADY_EMPTY',
      'LITTER_BOX_ALREADY_CLEAN',
    ]);
  });
});

describe('advanceEconomyTimeTo：跨日高健康日結（D-B01 單次結算）', () => {
  it('單一午夜（23:00 -> 01:00）且 health >= 90、mood >= 80：發放 +25 一次並標記已領取', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 23) });
    const res = advanceEconomyTimeTo(state, at(2, 1), TZ);
    const rewards = rewardEvents(res.events);
    expect(rewards).toHaveLength(1);
    expect(rewards[0]).toMatchObject({ timestamp: at(2, 1), delta: 25, balance: 225 });
    expect(res.state.pet.coins).toBe(225);
    expect(res.state.dailyLimits.dailyHighHealthRewardClaimed).toBe(true);
    expect(res.state.dailyLimits.localDate).toBe('2026-12-02');

    // 同日再推進：不重複發放
    const again = advanceEconomyTimeTo(res.state, at(2, 2), TZ);
    expect(rewardEvents(again.events)).toHaveLength(0);
    expect(again.state.pet.coins).toBe(225);
  });

  it('一次離線跨越 3 個本地午夜：DayRolledOver 3 筆，但只以最終狀態判定一次（第一個午夜時符合條件亦不補發舊日）', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 23) });
    const res = advanceEconomyTimeTo(state, at(4, 1), TZ);
    expect(res.events.filter((e) => e.type === 'DayRolledOver')).toHaveLength(3);
    // 離線 50 小時後 mood < 80：最終狀態不符，故 0 次；逐筆迴圈實作會於第一個午夜（mood ≈ 99.6）誤發
    expect(res.state.pet.needs.mood).toBeLessThan(80);
    expect(rewardEvents(res.events)).toHaveLength(0);
    expect(res.state.pet.coins).toBe(200);
    expect(res.state.dailyLimits.localDate).toBe('2026-12-04');
    expect(res.state.dailyLimits.dailyHighHealthRewardClaimed).toBe(false);
  });

  it('一次離線跨越 2 個本地午夜：最多發放一次；達標時恰 +25 一次', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 23, 50) });
    const res = advanceEconomyTimeTo(state, at(3, 0, 10), TZ);
    expect(res.events.filter((e) => e.type === 'DayRolledOver')).toHaveLength(2);
    const rewards = rewardEvents(res.events);
    expect(rewards.length).toBeLessThanOrEqual(1);
    expect(res.state.pet.coins - 200).toBe(rewards.length * 25);
    const qualifies = res.state.pet.health >= 90 && res.state.pet.needs.mood >= 80;
    expect(rewards.length).toBe(qualifies ? 1 : 0);
  });

  it('CarePause 凍結：跨越多個午夜亦不產生 DayRolledOver、不重置 dailyLimits、不誤觸日結', () => {
    const state = makeEconomyState({
      lastSimulatedAt: at(1, 23),
      isCarePaused: true,
      dailyLimits: { shopOpenedToday: true, explorationCoinsEarned: 20 },
    });
    const res = advanceEconomyTimeTo(state, at(4, 9), TZ);
    expect(res.events).toEqual([]);
    expect(res.state).toBe(state);
    expect(res.state.pet.coins).toBe(200);
    expect(res.state.dailyLimits.localDate).toBe('2026-12-01');
  });

  it('時鐘回撥：回傳 ClockRollbackDetected，狀態不變、不發放', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(2, 1) });
    const res = advanceEconomyTimeTo(state, at(1, 23), TZ);
    expect(res.events.map((e) => e.type)).toEqual(['ClockRollbackDetected']);
    expect(res.state).toBe(state);
  });

  it('未跨日：不呼叫 syncDailyLimitsForDate 亦不判定日結', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 9) });
    const res = advanceEconomyTimeTo(state, at(1, 12), TZ);
    expect(res.events.some((e) => e.type === 'DayRolledOver')).toBe(false);
    expect(rewardEvents(res.events)).toHaveLength(0);
    expect(res.state.dailyLimits).toBe(state.dailyLimits);
  });
});

describe('evaluateDailyHighHealthReward 邊界', () => {
  it('health = 90 且 mood = 80 恰達標發放；任一低於門檻不發放；已領取不重複', () => {
    const ok = evaluateDailyHighHealthReward(makeEconomyState({ lastSimulatedAt: at(1, 9), health: 90, needs: { mood: 80 } }), at(1, 9), TZ);
    expect(rewardEvents(ok.events)).toHaveLength(1);
    const lowHealth = evaluateDailyHighHealthReward(makeEconomyState({ lastSimulatedAt: at(1, 9), health: 89.99, needs: { mood: 100 } }), at(1, 9), TZ);
    expect(lowHealth.events).toEqual([]);
    const lowMood = evaluateDailyHighHealthReward(makeEconomyState({ lastSimulatedAt: at(1, 9), needs: { mood: 79.99 } }), at(1, 9), TZ);
    expect(lowMood.events).toEqual([]);
    const twice = evaluateDailyHighHealthReward(ok.state, at(1, 10), TZ);
    expect(twice.events).toEqual([]);
    expect(twice.state.pet.coins).toBe(225);
  });

  it('本地日期倒退：不發放、不改狀態', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 9), dailyLimits: { localDate: '2026-12-05', lastActiveLocalDate: '2026-12-05' } });
    const res = evaluateDailyHighHealthReward(state, at(1, 9), TZ);
    expect(res.events).toEqual([]);
    expect(res.state).toBe(state);
  });
});

describe('executeEconomyCommand：回撥與日期倒退', () => {
  it('任何指令早於 lastSimulatedAt 一律 ClockRollbackDetected ＋ CLOCK_OR_DATE_ROLLBACK', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 12), inventory: { shop_chicken_can: 1 } });
    const commands: EconomyCommand[] = [
      { type: 'OpenShop', timestamp: at(1, 11) },
      { type: 'InspectProduct', timestamp: at(1, 11), itemId: 'shop_chicken_can', dwellMs: 5_000 },
      { type: 'PetCat', timestamp: at(1, 11) },
      { type: 'PlayWithPet', timestamp: at(1, 11) },
      { type: 'BuyItem', timestamp: at(1, 11), itemId: 'shop_chicken_can' },
      { type: 'FeedPet', timestamp: at(1, 11), itemId: 'shop_chicken_can' },
      { type: 'DrinkWater', timestamp: at(1, 11) },
    ];
    for (const command of commands) {
      const res = run(state, command);
      expect(res.events.map((e) => e.type), command.type).toEqual(['ClockRollbackDetected', 'CommandRejected']);
      expect(rejection(res.events)).toBe('CLOCK_OR_DATE_ROLLBACK');
      expect(res.state).toBe(state);
    }
  });

  it('本地日期倒退（時間未早於 lastSimulatedAt）：簽到／開店／探索拒絕、當日上限不重置；購買／餵食／補水照常但 dailyLimits 不變', () => {
    const state = makeEconomyState({
      lastSimulatedAt: at(1, 9),
      needs: { hunger: 50, hydration: 50 },
      dailyLimits: { localDate: '2026-12-03', lastActiveLocalDate: '2026-12-03', shopOpenedToday: true, interactionCoinsEarned: 25 },
    });
    for (const command of [
      { type: 'ClaimDailyCheckIn', timestamp: at(1, 10) },
      { type: 'OpenShop', timestamp: at(1, 10) },
      { type: 'InspectProduct', timestamp: at(1, 10), itemId: 'shop_chicken_can', dwellMs: 5_000 },
    ] as EconomyCommand[]) {
      const res = run(state, command);
      expect(res.events.map((e) => e.type), command.type).toEqual(['CommandRejected']);
      expect(rejection(res.events)).toBe('CLOCK_OR_DATE_ROLLBACK');
      expect(res.state.dailyLimits).toEqual(state.dailyLimits);
      expect(res.state.pet.coins).toBe(200);
    }
    const buy = run(state, { type: 'BuyItem', timestamp: at(1, 10), itemId: 'shop_chicken_can' });
    expect(rejection(buy.events)).toBeUndefined();
    expect(buy.state.dailyLimits).toEqual(state.dailyLimits);
    const feed = run(state, { type: 'FeedPet', timestamp: at(1, 10), itemId: 'free_basic_kibble' });
    expect(rejection(feed.events)).toBeUndefined();
    expect(feed.state.pet.needs.hunger).toBe(75);
    expect(feed.state.dailyLimits).toEqual(state.dailyLimits);
    const drink = run(state, { type: 'DrinkWater', timestamp: at(1, 10) });
    expect(rejection(drink.events)).toBeUndefined();
    expect(drink.state.pet.needs.hydration).toBe(82);
    expect(drink.state.dailyLimits).toEqual(state.dailyLimits);
  });

  it('往西改時區僅本地日期倒退（PO 決策 §4 #2 方案 (a)）：PetCat／PlayWithPet 照給 mood +3 與 P1-4 重評、不發積分、dailyLimits 不累計', () => {
    // 台北時間 2026-12-02 01:00 建立狀態（localDate = 2026-12-02），2 小時後改用 UTC-10：本地日期回到 2026-12-01
    const state = makeEconomyState({
      lastSimulatedAt: at(2, 1),
      needs: { mood: 38 },
      lowMoodDuration: { below40Hours: 6.5, below20Hours: 0 },
    });
    expect(state.dailyLimits.localDate).toBe('2026-12-02');
    expect(state.dailyLimits.interactionCoinsEarned).toBe(0);
    const t = at(2, 3);
    const WEST_TZ = -600;
    for (const type of ['PetCat', 'PlayWithPet'] as const) {
      const res = run(state, { type, timestamp: t }, WEST_TZ);
      expect(res.events.map((e) => e.type), type).toEqual(['NeedsUpdated', 'CommandExecuted']);
      expect(rejection(res.events)).toBeUndefined();
      expect(res.events.some((e) => e.type === 'CoinsChanged')).toBe(false);
      expect(res.state.pet.coins).toBe(200);
      expect(res.state.pet.needs.mood).toBe(41);
      expect(res.state.pet.lowMoodDuration).toEqual({ below40Hours: 0, below20Hours: 0 });
      expect(res.state.dailyLimits).toEqual(state.dailyLimits);
      expect(res.state.dailyLimits.interactionCoinsEarned).toBe(0);
    }
    // 同一情境下簽到／開店仍拒絕
    expect(rejection(run(state, { type: 'OpenShop', timestamp: t }, WEST_TZ).events)).toBe('CLOCK_OR_DATE_ROLLBACK');
    expect(rejection(run(state, { type: 'ClaimDailyCheckIn', timestamp: t }, WEST_TZ).events)).toBe('CLOCK_OR_DATE_ROLLBACK');
  });

  it('往西改時區僅本地日期倒退且 inNegativeCooldown = true：仍只回 CommandExecuted，不增 mood、不發積分、不重評', () => {
    const state = makeEconomyState({
      lastSimulatedAt: at(2, 1),
      needs: { mood: 38 },
      lowMoodDuration: { below40Hours: 6.5, below20Hours: 0 },
    });
    for (const type of ['PetCat', 'PlayWithPet'] as const) {
      const res = executeEconomyCommand(state, CATALOG, { type, timestamp: at(2, 3) }, -600, { inNegativeCooldown: true });
      expect(res.events.map((e) => e.type)).toEqual(['CommandExecuted']);
      expect(res.state.pet).toBe(state.pet);
      expect(res.state.dailyLimits).toEqual(state.dailyLimits);
    }
  });

  it('PRD 對照：同時間點本地日期未倒退時互動照常發分（確認僅日期倒退才暫停發分）', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(2, 1), needs: { mood: 38 } });
    const res = run(state, { type: 'PetCat', timestamp: at(2, 3) });
    expect(res.state.pet.coins).toBe(205);
    expect(res.state.dailyLimits.interactionCoinsEarned).toBe(5);
  });
});

describe('executeEconomyCommand：商品與數量邊界', () => {
  it('BuyItem quantity 非正安全整數一律 INVALID_QUANTITY；背包數量溢位亦拒絕', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 9) });
    for (const quantity of [0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, Number.MAX_SAFE_INTEGER + 1]) {
      const res = run(state, { type: 'BuyItem', timestamp: at(1, 9), itemId: 'shop_chicken_can', quantity });
      expect(rejection(res.events), String(quantity)).toBe('INVALID_QUANTITY');
      expect(res.state.pet.coins).toBe(200);
    }
    const full = makeEconomyState({ lastSimulatedAt: at(1, 9), coins: 1e9, inventory: { shop_chicken_can: Number.MAX_SAFE_INTEGER } });
    expect(rejection(run(full, { type: 'BuyItem', timestamp: at(1, 9), itemId: 'shop_chicken_can' }).events)).toBe('INVALID_QUANTITY');
  });

  it('BuyItem 未提供 quantity 預設 1；不存在商品 ITEM_NOT_FOUND；待審 ITEM_NOT_AVAILABLE', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 9) });
    const res = run(state, { type: 'BuyItem', timestamp: at(1, 9), itemId: 'shop_freeze_dried' });
    expect(res.events).toContainEqual({ type: 'ItemPurchased', timestamp: at(1, 9), itemId: 'shop_freeze_dried', quantity: 1, totalPrice: 50 });
    expect(res.state.pet.coins).toBe(150);
    expect(rejection(run(state, { type: 'BuyItem', timestamp: at(1, 9), itemId: 'ghost' }).events)).toBe('ITEM_NOT_FOUND');
    expect(rejection(run(state, { type: 'BuyItem', timestamp: at(1, 9), itemId: 'test_pending_treat' }).events)).toBe('ITEM_NOT_AVAILABLE');
  });

  it('類別檢核：DrinkWater 須為 water、FeedPet 須為 kibble／wet_food／treat', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 9) });
    expect(rejection(run(state, { type: 'DrinkWater', timestamp: at(1, 9), itemId: 'free_basic_kibble' }).events)).toBe('INVALID_ITEM_CATEGORY');
    expect(rejection(run(state, { type: 'FeedPet', timestamp: at(1, 9), itemId: 'free_fresh_water' }).events)).toBe('INVALID_ITEM_CATEGORY');
    const drink = run(state, { type: 'DrinkWater', timestamp: at(1, 9) });
    expect(drink.events).toContainEqual({ type: 'ItemConsumed', timestamp: at(1, 9), itemId: 'free_fresh_water', category: 'water' });
  });

  it('免費品非 active：不可使用（ITEM_NOT_AVAILABLE）', () => {
    const catalog = [variantItem('free_basic_kibble', 'free_basic_kibble', 'discontinued')];
    const state = makeEconomyState({ lastSimulatedAt: at(1, 9) });
    const res = executeEconomyCommand(state, catalog, { type: 'FeedPet', timestamp: at(1, 9), itemId: 'free_basic_kibble' }, TZ);
    expect(rejection(res.events)).toBe('ITEM_NOT_AVAILABLE');
  });

  it('原型鏈鍵（constructor／__proto__）不視為背包庫存或商品', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 9) });
    for (const itemId of ['constructor', '__proto__', 'toString']) {
      expect(rejection(run(state, { type: 'FeedPet', timestamp: at(1, 9), itemId }).events)).toBe('ITEM_NOT_FOUND');
    }
  });

  it('listShopItems：只列 active；可依類別篩選；非法類別拋錯', () => {
    const wet = listShopItems(CATALOG, 'wet_food').map((i) => i.itemId);
    expect(wet).toEqual(['shop_chicken_can', 'shop_salmon_mousse', 'brand_nu4pet_kitten', 'brand_ziwi_venison']);
    expect(listShopItems(CATALOG.items)).toHaveLength(8);
    expectEconomyError(() => listShopItems(CATALOG, 'fish' as never), 'INVALID_COMMAND');
  });
});

describe('Fail-Closed 輸入守衛', () => {
  const base = () => makeEconomyState({ lastSimulatedAt: at(1, 9) });
  const open: EconomyCommand = { type: 'OpenShop', timestamp: at(1, 9) };

  it('pet.coins 非有限非負、inventory 非非負安全整數：INVALID_STATE', () => {
    for (const coins of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      const state = { ...base(), pet: { ...base().pet, coins } };
      expectEconomyError(() => run(state, open), 'INVALID_STATE');
    }
    for (const count of [-1, 1.5, Number.NaN]) {
      const state = { ...base(), pet: { ...base().pet, inventory: { shop_chicken_can: count } } };
      expectEconomyError(() => run(state, open), 'INVALID_STATE');
    }
    const badLimits = { ...base(), dailyLimits: { ...base().dailyLimits, explorationCoinsEarned: -1 } };
    expectEconomyError(() => run(badLimits, open), 'INVALID_STATE');
    expectEconomyError(() => run({ ...base(), pet: { ...base().pet, health: 5 } }, open), 'INVALID_STATE');
  });

  it('時區偏移須為整數且 |x| <= 1440；command.timestamp 須為有限數', () => {
    for (const tz of [1441, -1441, 1.5, Number.NaN]) {
      expectEconomyError(() => run(base(), open, tz), 'INVALID_TIMEZONE_OFFSET');
      expectEconomyError(() => advanceEconomyTimeTo(base(), at(1, 10), tz), 'INVALID_TIMEZONE_OFFSET');
    }
    expectEconomyError(() => run(base(), { type: 'OpenShop', timestamp: Number.NaN }), 'INVALID_TIMESTAMP');
    expectEconomyError(() => advanceEconomyTimeTo(base(), Number.POSITIVE_INFINITY, TZ), 'INVALID_TIMESTAMP');
  });

  it('InspectProduct.dwellMs 須有限非負；不支援之指令類型與非法 context 拋錯', () => {
    for (const dwellMs of [-1, Number.NaN, Number.POSITIVE_INFINITY]) {
      expectEconomyError(
        () => run(base(), { type: 'InspectProduct', timestamp: at(1, 9), itemId: 'shop_chicken_can', dwellMs }),
        'INVALID_COMMAND',
      );
    }
    expectEconomyError(() => run(base(), { type: 'PokePet', timestamp: at(1, 9) } as unknown as EconomyCommand), 'UNSUPPORTED_COMMAND');
    expectEconomyError(
      () => executeEconomyCommand(base(), CATALOG, { type: 'PetCat', timestamp: at(1, 9) }, TZ, { inNegativeCooldown: 'yes' as unknown as boolean }),
      'INVALID_CONTEXT',
    );
  });

  it('非法商品目錄（null、重複 itemId、非法 status）：INVALID_CATALOG', () => {
    expectEconomyError(() => executeEconomyCommand(base(), null as never, open, TZ), 'INVALID_CATALOG');
    const dup = [...CATALOG.items, CATALOG.items[0]!];
    expectEconomyError(() => executeEconomyCommand(base(), dup, open, TZ), 'INVALID_CATALOG');
    const badStatus = [{ ...CATALOG.items[0]!, gameBalance: { ...CATALOG.items[0]!.gameBalance, status: 'gone' } }] as never;
    expectEconomyError(() => executeEconomyCommand(base(), badStatus, open, TZ), 'INVALID_CATALOG');
  });
});

describe('純函式與 GameState 相容', () => {
  it('不修改輸入、回傳凍結狀態，並保留 GameState 其他欄位（...state）', () => {
    const econ = makeEconomyState({ lastSimulatedAt: at(1, 9) });
    const gameState = { schemaVersion: 2, gameCoreVersion: 'test', ...econ, activePendingLitter: null } as GameState;
    const before = snapshot(gameState);
    const res = executeEconomyCommand(gameState, CATALOG, { type: 'BuyItem', timestamp: at(1, 9), itemId: 'shop_chicken_can' }, TZ);
    expect(snapshot(gameState)).toBe(before);
    expect(res.state.schemaVersion).toBe(2);
    expect(res.state.gameCoreVersion).toBe('test');
    expect(res.state.activePendingLitter).toBeNull();
    expect(Object.isFrozen(res.state)).toBe(true);
    expect(Object.isFrozen(res.state.pet)).toBe(true);
    expect(Object.isFrozen(res.events)).toBe(true);
    const advanced = advanceEconomyTimeTo(res.state, at(2, 9), TZ);
    expect(advanced.state.schemaVersion).toBe(2);
    expect(advanced.state.pet.lastSimulatedAt).toBe(at(2, 9));
    expect(MS_PER_HOUR).toBe(3_600_000);
  });
});
