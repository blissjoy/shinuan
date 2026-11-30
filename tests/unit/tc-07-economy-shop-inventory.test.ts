/**
 * TC-07（商品探索防重與跨日重置）— Master PRD v2.1.31 §8.E.2 TC-07、§8.C.3；SPEC-03 設計 §2；PO 決策 S3-01 §2、§3。
 *
 * 開局 200 積分；20h＋本地日期雙重防重簽到；同日／跨日回撥拒領；OpenShop 首開 +5 獨立計算；
 * InspectProduct <3s 不給分、>=3s 每款 +10、同日重複不給分、上限 30；跨午夜 23:59 -> 00:01 重置
 * （含 littersGeneratedToday 歸零並保留 lastClaimed* 與 lastLitterGeneratedAt）；互動上限 25 後續給 mood +3、冷卻中回 CommandExecuted；
 * 購買扣分不負數；免費品拒買且使用免扣庫存；軟下架 discontinued 隱藏商店但背包可用且歸 0 移除鍵；[0, 100] Clamp；P1-4 即時重評。
 */
import { describe, expect, it } from 'vitest';
import type { CoinsChangedEvent, CommandRejectedEvent, GameEvent } from '../../packages/contracts/src/index';
import {
  ECONOMY_CONSTANTS,
  advanceEconomyTimeTo,
  executeEconomyCommand,
  listShopItems,
  type EconomyCommand,
  type EconomyCommandContext,
  type EconomyState,
} from '../../packages/game-core/src/index';
import {
  DISCONTINUED_ITEM_ID,
  ECONOMY_TEST_CATALOG,
  PENDING_ITEM_ID,
  TZ_TAIPEI as TZ,
  makeEconomyState,
} from '../../packages/game-core/test/economy-helpers';
import { MS_PER_HOUR, MS_PER_MINUTE, localToUtcMs } from '../../packages/game-core/test/time-helpers';

const CATALOG = ECONOMY_TEST_CATALOG;
/** Day 1 = 2026-12-01（台北 UTC+8）。 */
const at = (day: number, hour: number, minute = 0) => localToUtcMs(TZ, 2026, 12, day, hour, minute);

function run(state: EconomyState, command: EconomyCommand, context?: EconomyCommandContext) {
  return executeEconomyCommand(state, CATALOG, command, TZ, context);
}

function types(events: readonly GameEvent[]): string[] {
  return events.map((e) => e.type);
}

function rejection(events: readonly GameEvent[]): string | undefined {
  return (events.find((e) => e.type === 'CommandRejected') as CommandRejectedEvent | undefined)?.reason;
}

function coinEvents(events: readonly GameEvent[]): CoinsChangedEvent[] {
  return events.filter((e): e is CoinsChangedEvent => e.type === 'CoinsChanged');
}

describe('TC-07 開局 200 積分', () => {
  it('ECONOMY_CONSTANTS.INITIAL_COINS = 200，且常數表與 SPEC-03 §2.1 一致', () => {
    expect(ECONOMY_CONSTANTS).toEqual({
      INITIAL_COINS: 200,
      DAILY_CHECK_IN_COINS: 40,
      DAILY_CHECK_IN_MIN_COOLDOWN_MS: 72_000_000,
      OPEN_SHOP_COINS: 5,
      INSPECT_PRODUCT_COINS: 10,
      INSPECT_PRODUCT_MIN_DWELL_MS: 3_000,
      DAILY_EXPLORATION_COIN_CAP: 30,
      INTERACTION_COINS: 5,
      INTERACTION_MOOD_GAIN: 3,
      DAILY_INTERACTION_COIN_CAP: 25,
      DAILY_HIGH_HEALTH_COINS: 25,
      DAILY_HIGH_HEALTH_MIN_HEALTH: 90,
      DAILY_HIGH_HEALTH_MIN_MOOD: 80,
      DEFAULT_DRINK_WATER_ITEM_ID: 'free_fresh_water',
    });
    expect(Object.isFrozen(ECONOMY_CONSTANTS)).toBe(true);
    expect(makeEconomyState({ lastSimulatedAt: at(1, 8) }).pet.coins).toBe(200);
  });
});

describe('TC-07 每日簽到：本地日期＋20 小時雙重防重', () => {
  it('首次 +40；同日再領拒絕；隔日未滿 20h 拒絕；滿 20h 且跨本地日可領', () => {
    let state = makeEconomyState({ lastSimulatedAt: at(1, 8) });
    const first = run(state, { type: 'ClaimDailyCheckIn', timestamp: at(1, 20) });
    expect(types(first.events)).toEqual(['DailyCheckInClaimed', 'CoinsChanged', 'CommandExecuted']);
    expect(first.state.pet.coins).toBe(240);
    expect(coinEvents(first.events)[0]).toMatchObject({ delta: 40, balance: 240, reason: 'DAILY_CHECK_IN' });
    expect(first.state.dailyLimits.lastClaimedLocalDate).toBe('2026-12-01');
    expect(first.state.dailyLimits.lastClaimedTimestamp).toBe(at(1, 20));
    state = first.state;

    const sameDay = run(state, { type: 'ClaimDailyCheckIn', timestamp: at(1, 23, 30) });
    expect(rejection(sameDay.events)).toBe('DAILY_CHECK_IN_ALREADY_CLAIMED');
    expect(sameDay.state.pet.coins).toBe(240);

    // 隔日 08:00 僅經過 12h：本地日期已前進但 20h 冷卻未滿
    const early = run(state, { type: 'ClaimDailyCheckIn', timestamp: at(2, 8) });
    expect(rejection(early.events)).toBe('DAILY_CHECK_IN_COOLDOWN');
    expect(early.state.pet.coins).toBe(240);

    // 隔日 16:00 恰滿 20h：可領
    const ok = run(early.state, { type: 'ClaimDailyCheckIn', timestamp: at(2, 16) });
    expect(rejection(ok.events)).toBeUndefined();
    expect(ok.state.pet.coins).toBe(280);
    expect(ok.state.dailyLimits.lastClaimedLocalDate).toBe('2026-12-02');
  });

  it('同日時鐘回撥（早於 lastSimulatedAt）：ClockRollbackDetected ＋ CommandRejected(CLOCK_OR_DATE_ROLLBACK)，狀態不變', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 12) });
    const res = run(state, { type: 'ClaimDailyCheckIn', timestamp: at(1, 11) });
    expect(types(res.events)).toEqual(['ClockRollbackDetected', 'CommandRejected']);
    expect(rejection(res.events)).toBe('CLOCK_OR_DATE_ROLLBACK');
    expect(res.state).toBe(state);
  });

  it('同日回撥（早於 lastClaimedTimestamp 但不早於 lastSimulatedAt）：拒領 CLOCK_OR_DATE_ROLLBACK', () => {
    const state = makeEconomyState({
      lastSimulatedAt: at(1, 8),
      dailyLimits: { lastClaimedLocalDate: '2026-11-30', lastClaimedTimestamp: at(1, 10) },
    });
    const res = run(state, { type: 'ClaimDailyCheckIn', timestamp: at(1, 9) });
    expect(types(res.events)).toEqual(['ClockRollbackDetected', 'CommandRejected']);
    expect(rejection(res.events)).toBe('CLOCK_OR_DATE_ROLLBACK');
    expect(res.state.pet.coins).toBe(200);
  });

  it('跨日回撥（本地日期倒退）：拒領且絕不重置任何當日上限', () => {
    const state = makeEconomyState({
      lastSimulatedAt: at(1, 8),
      dailyLimits: {
        localDate: '2026-12-02',
        lastActiveLocalDate: '2026-12-02',
        shopOpenedToday: true,
        explorationCoinsEarned: 30,
        interactionCoinsEarned: 25,
        littersGeneratedToday: 3,
      },
    });
    const res = run(state, { type: 'ClaimDailyCheckIn', timestamp: at(1, 9) });
    expect(types(res.events)).toEqual(['CommandRejected']);
    expect(rejection(res.events)).toBe('CLOCK_OR_DATE_ROLLBACK');
    expect(res.state.dailyLimits).toEqual(state.dailyLimits);
    expect(res.state.pet.coins).toBe(200);
  });

  it('往西跨時區致本地日期早於 lastClaimedLocalDate：拒領 CLOCK_OR_DATE_ROLLBACK', () => {
    const claimed = run(makeEconomyState({ lastSimulatedAt: at(2, 1) }), { type: 'ClaimDailyCheckIn', timestamp: at(2, 2) });
    // 1 小時後改用 UTC-10：本地日期回到 2026-12-01（早於 localDate／lastClaimedLocalDate 2026-12-02）
    const later = at(2, 3);
    const res = executeEconomyCommand(claimed.state, CATALOG, { type: 'ClaimDailyCheckIn', timestamp: later }, -600);
    expect(rejection(res.events)).toBe('CLOCK_OR_DATE_ROLLBACK');
    expect(res.state.pet.coins).toBe(240);
  });
});

describe('TC-07 往西跨時區僅本地日期倒退之互動（PO 決策 S3-01 §4 #2 方案 (a)）', () => {
  it('PetCat／PlayWithPet 不發積分但照給 mood +3 並即時重評；冷卻中仍不給 mood；簽到仍拒領', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(2, 1), needs: { mood: 37 }, lowMoodDuration: { below40Hours: 3, below20Hours: 0 } });
    const t = at(2, 3);
    const pet = executeEconomyCommand(state, CATALOG, { type: 'PetCat', timestamp: t }, -600);
    expect(types(pet.events)).toEqual(['NeedsUpdated', 'CommandExecuted']);
    expect(pet.state.pet.needs.mood).toBe(40);
    expect(pet.state.pet.lowMoodDuration).toEqual({ below40Hours: 0, below20Hours: 0 });
    expect(pet.state.pet.coins).toBe(200);
    const play = executeEconomyCommand(pet.state, CATALOG, { type: 'PlayWithPet', timestamp: t }, -600);
    expect(play.state.pet.needs.mood).toBe(43);
    expect(play.state.pet.coins).toBe(200);
    expect(play.state.dailyLimits).toEqual(state.dailyLimits);
    const cooled = executeEconomyCommand(state, CATALOG, { type: 'PlayWithPet', timestamp: t }, -600, { inNegativeCooldown: true });
    expect(types(cooled.events)).toEqual(['CommandExecuted']);
    expect(cooled.state.pet.needs.mood).toBe(37);
    expect(rejection(executeEconomyCommand(state, CATALOG, { type: 'ClaimDailyCheckIn', timestamp: t }, -600).events)).toBe(
      'CLOCK_OR_DATE_ROLLBACK',
    );
  });
});

describe('TC-07 商店探索：OpenShop 首開 +5 獨立計算、InspectProduct 3 秒與上限 30', () => {
  it('OpenShop 每日首次 +5，重複開啟 CommandExecuted 但 +0，且不計入探索上限', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 9) });
    const first = run(state, { type: 'OpenShop', timestamp: at(1, 9) });
    expect(types(first.events)).toEqual(['CoinsChanged', 'CommandExecuted']);
    expect(coinEvents(first.events)[0]).toMatchObject({ delta: 5, balance: 205, reason: 'OPEN_SHOP' });
    expect(first.state.dailyLimits.shopOpenedToday).toBe(true);
    expect(first.state.dailyLimits.explorationCoinsEarned).toBe(0);
    const again = run(first.state, { type: 'OpenShop', timestamp: at(1, 10) });
    expect(types(again.events)).toEqual(['CommandExecuted']);
    expect(again.state.pet.coins).toBe(205);
  });

  it('<3s 不給分且不記錄；>=3s 每款 +10；同日重複同商品不給分；3 款達上限 30 後第 4 款 +0；合計最高 35', () => {
    let state = run(makeEconomyState({ lastSimulatedAt: at(1, 9) }), { type: 'OpenShop', timestamp: at(1, 9) }).state;
    const t = at(1, 9, 5);

    const short = run(state, { type: 'InspectProduct', timestamp: t, itemId: 'shop_chicken_can', dwellMs: 2_999 });
    expect(types(short.events)).toEqual(['ProductInspected', 'CommandExecuted']);
    expect(short.state.pet.coins).toBe(205);
    expect(short.state.dailyLimits.exploredProductIds).toEqual([]);
    state = short.state;

    const full = run(state, { type: 'InspectProduct', timestamp: t, itemId: 'shop_chicken_can', dwellMs: 3_000 });
    expect(types(full.events)).toEqual(['ProductInspected', 'CoinsChanged', 'CommandExecuted']);
    expect(coinEvents(full.events)[0]).toMatchObject({ delta: 10, balance: 215, reason: 'INSPECT_PRODUCT' });
    expect(full.state.dailyLimits.exploredProductIds).toEqual(['shop_chicken_can']);
    state = full.state;

    const repeat = run(state, { type: 'InspectProduct', timestamp: t, itemId: 'shop_chicken_can', dwellMs: 60_000 });
    expect(types(repeat.events)).toEqual(['ProductInspected', 'CommandExecuted']);
    expect(repeat.state.pet.coins).toBe(215);
    state = repeat.state;

    for (const itemId of ['brand_ziwi_venison', 'shop_freeze_dried']) {
      state = run(state, { type: 'InspectProduct', timestamp: t, itemId, dwellMs: 5_000 }).state;
    }
    expect(state.dailyLimits.explorationCoinsEarned).toBe(30);
    expect(state.pet.coins).toBe(235);

    const fourth = run(state, { type: 'InspectProduct', timestamp: t, itemId: 'brand_rc_hairball', dwellMs: 5_000 });
    expect(coinEvents(fourth.events)).toEqual([]);
    expect(fourth.state.pet.coins).toBe(235);
    expect(fourth.state.dailyLimits.exploredProductIds).toEqual(['shop_chicken_can', 'brand_ziwi_venison', 'shop_freeze_dried']);
    expect(fourth.state.pet.coins - 200).toBe(35);
  });

  it('軟下架與待審商品不得作為有效探索對象（ITEM_NOT_AVAILABLE）；不存在商品 ITEM_NOT_FOUND', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 9) });
    for (const itemId of [DISCONTINUED_ITEM_ID, PENDING_ITEM_ID]) {
      const res = run(state, { type: 'InspectProduct', timestamp: at(1, 9), itemId, dwellMs: 5_000 });
      expect(rejection(res.events)).toBe('ITEM_NOT_AVAILABLE');
      expect(res.state.pet.coins).toBe(200);
    }
    expect(rejection(run(state, { type: 'InspectProduct', timestamp: at(1, 9), itemId: 'nope', dwellMs: 5_000 }).events)).toBe(
      'ITEM_NOT_FOUND',
    );
  });
});

describe('TC-07 跨午夜 23:59 -> 00:01 正確重置', () => {
  const fullDay = {
    localDate: '2026-12-01',
    lastActiveLocalDate: '2026-12-01',
    lastClaimedLocalDate: '2026-12-01',
    lastClaimedTimestamp: at(1, 7),
    claimedRewardIds: ['x'],
    exploredProductIds: ['shop_chicken_can', 'brand_ziwi_venison', 'shop_freeze_dried'],
    shopOpenedToday: true,
    explorationCoinsEarned: 30,
    interactionCoinsEarned: 25,
    dailyHighHealthRewardClaimed: true,
    littersGeneratedToday: 3,
    lastLitterGeneratedAt: at(1, 22),
  } as const;

  it('指令於 00:01 觸發 syncDailyLimitsForDate：重置當日計數（含 littersGeneratedToday = 0），保留 lastClaimed* 與 lastLitterGeneratedAt', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 23, 59), dailyLimits: fullDay });
    // 23:59 當日已達上限：不給分
    const before = run(state, { type: 'InspectProduct', timestamp: at(1, 23, 59), itemId: 'brand_rc_hairball', dwellMs: 5_000 });
    expect(coinEvents(before.events)).toEqual([]);

    const after = run(before.state, { type: 'OpenShop', timestamp: at(2, 0, 1) });
    expect(after.state.pet.coins).toBe(205);
    expect(after.state.dailyLimits).toEqual({
      localDate: '2026-12-02',
      lastActiveLocalDate: '2026-12-02',
      lastClaimedLocalDate: '2026-12-01',
      lastClaimedTimestamp: at(1, 7),
      claimedRewardIds: [],
      exploredProductIds: [],
      shopOpenedToday: true,
      explorationCoinsEarned: 0,
      interactionCoinsEarned: 0,
      dailyHighHealthRewardClaimed: false,
      littersGeneratedToday: 0,
      lastLitterGeneratedAt: at(1, 22),
    });
    const inspect = run(after.state, { type: 'InspectProduct', timestamp: at(2, 0, 1), itemId: 'shop_chicken_can', dwellMs: 3_000 });
    expect(inspect.state.pet.coins).toBe(215);
    const pet = run(inspect.state, { type: 'PetCat', timestamp: at(2, 0, 1) });
    expect(pet.state.pet.coins).toBe(220);
  });

  it('advanceEconomyTimeTo 23:59 -> 00:01：DayRolledOver 後重置當日上限並保留 lastClaimed*／lastLitterGeneratedAt', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 23, 59), dailyLimits: fullDay });
    const res = advanceEconomyTimeTo(state, at(2, 0, 1), TZ);
    expect(types(res.events)).toContain('DayRolledOver');
    expect(res.state.dailyLimits.localDate).toBe('2026-12-02');
    expect(res.state.dailyLimits.exploredProductIds).toEqual([]);
    expect(res.state.dailyLimits.shopOpenedToday).toBe(false);
    expect(res.state.dailyLimits.explorationCoinsEarned).toBe(0);
    expect(res.state.dailyLimits.interactionCoinsEarned).toBe(0);
    expect(res.state.dailyLimits.littersGeneratedToday).toBe(0);
    expect(res.state.dailyLimits.lastClaimedLocalDate).toBe('2026-12-01');
    expect(res.state.dailyLimits.lastClaimedTimestamp).toBe(at(1, 7));
    expect(res.state.dailyLimits.lastLitterGeneratedAt).toBe(at(1, 22));
    expect(res.state.pet.lastSimulatedAt).toBe(at(2, 0, 1));
  });
});

describe('TC-07 互動積分上限 25 與冷卻', () => {
  it('前 5 次 +5 積分＋mood +3；第 6 次起 +0 積分但 mood +3 照常生效', () => {
    let state = makeEconomyState({ lastSimulatedAt: at(1, 9), needs: { mood: 50 } });
    for (let i = 1; i <= 5; i += 1) {
      const res = run(state, { type: i % 2 === 0 ? 'PlayWithPet' : 'PetCat', timestamp: at(1, 9) });
      expect(coinEvents(res.events)[0]).toMatchObject({ delta: 5, reason: 'INTERACTION' });
      state = res.state;
    }
    expect(state.pet.coins).toBe(225);
    expect(state.dailyLimits.interactionCoinsEarned).toBe(25);
    expect(state.pet.needs.mood).toBe(65);
    const sixth = run(state, { type: 'PetCat', timestamp: at(1, 9) });
    expect(types(sixth.events)).toEqual(['NeedsUpdated', 'CommandExecuted']);
    expect(sixth.state.pet.coins).toBe(225);
    expect(sixth.state.pet.needs.mood).toBe(68);
  });

  it('inNegativeCooldown = true：回 CommandExecuted（非 CommandRejected），不增 mood、不發積分', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 9), needs: { mood: 50 } });
    for (const type of ['PetCat', 'PlayWithPet'] as const) {
      const res = run(state, { type, timestamp: at(1, 9) }, { inNegativeCooldown: true });
      expect(types(res.events)).toEqual(['CommandExecuted']);
      expect(res.state.pet.needs.mood).toBe(50);
      expect(res.state.pet.coins).toBe(200);
      expect(res.state.dailyLimits.interactionCoinsEarned).toBe(0);
    }
  });
});

describe('TC-07 購買與背包', () => {
  it('購買扣分入包；餘額不足拒絕且積分永不為負', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 9), coins: 120 });
    const buy = run(state, { type: 'BuyItem', timestamp: at(1, 9), itemId: 'shop_chicken_can', quantity: 2 });
    expect(types(buy.events)).toEqual(['CoinsChanged', 'ItemPurchased', 'CommandExecuted']);
    expect(coinEvents(buy.events)[0]).toMatchObject({ delta: -120, balance: 0, reason: 'BUY_ITEM' });
    expect(buy.state.pet.coins).toBe(0);
    expect(buy.state.pet.inventory).toEqual({ shop_chicken_can: 2 });

    const broke = run(buy.state, { type: 'BuyItem', timestamp: at(1, 9), itemId: 'shop_freeze_dried' });
    expect(rejection(broke.events)).toBe('INSUFFICIENT_COINS');
    expect(broke.state.pet.coins).toBe(0);
    expect(broke.state.pet.inventory).toEqual({ shop_chicken_can: 2 });
  });

  it('背包使用扣減 1 份；最後 1 份歸 0 時自 inventory 移除鍵；無庫存拒絕', () => {
    let state = makeEconomyState({ lastSimulatedAt: at(1, 9), needs: { hunger: 10, hydration: 10, mood: 50 }, inventory: { shop_chicken_can: 2 } });
    state = run(state, { type: 'FeedPet', timestamp: at(1, 9), itemId: 'shop_chicken_can' }).state;
    expect(state.pet.inventory).toEqual({ shop_chicken_can: 1 });
    const last = run(state, { type: 'FeedPet', timestamp: at(1, 9), itemId: 'shop_chicken_can' });
    expect(types(last.events)).toEqual(['ItemConsumed', 'NeedsUpdated', 'CommandExecuted']);
    expect(last.state.pet.inventory).toEqual({});
    expect(Object.hasOwn(last.state.pet.inventory, 'shop_chicken_can')).toBe(false);
    const none = run(last.state, { type: 'FeedPet', timestamp: at(1, 9), itemId: 'shop_chicken_can' });
    expect(rejection(none.events)).toBe('INSUFFICIENT_INVENTORY');
  });

  it('免費基礎品：BuyItem 拒絕 FREE_ITEM_NO_PURCHASE_REQUIRED；FeedPet／DrinkWater 無限使用且不扣、不寫入背包', () => {
    let state = makeEconomyState({ lastSimulatedAt: at(1, 9), needs: { hunger: 0, hydration: 0, mood: 0 } });
    for (const itemId of ['free_basic_kibble', 'free_fresh_water']) {
      const res = run(state, { type: 'BuyItem', timestamp: at(1, 9), itemId });
      expect(rejection(res.events)).toBe('FREE_ITEM_NO_PURCHASE_REQUIRED');
      expect(res.state.pet.coins).toBe(200);
      expect(res.state.pet.inventory).toEqual({});
    }
    for (let i = 0; i < 3; i += 1) state = run(state, { type: 'FeedPet', timestamp: at(1, 9), itemId: 'free_basic_kibble' }).state;
    for (let i = 0; i < 4; i += 1) state = run(state, { type: 'DrinkWater', timestamp: at(1, 9) }).state;
    expect(state.pet.inventory).toEqual({});
    expect(state.pet.coins).toBe(200);
    // 3 份乾糧（+25/-2/+2）＋ 4 份飲水（+32/+2）：hunger 75、hydration max(0, -6)=0 → 0+128 → 100、mood 14
    expect(state.pet.needs).toEqual({ hunger: 75, hydration: 100, mood: 14 });
  });

  it('軟下架 discontinued：商店隱藏、不可購買，但背包內可正常使用；pending_review 背包亦不可用', () => {
    const shopIds = listShopItems(CATALOG).map((i) => i.itemId);
    expect(shopIds).not.toContain(DISCONTINUED_ITEM_ID);
    expect(shopIds).not.toContain(PENDING_ITEM_ID);
    expect(shopIds).toContain('shop_chicken_can');

    const state = makeEconomyState({
      lastSimulatedAt: at(1, 9),
      needs: { hunger: 10, hydration: 10, mood: 10 },
      inventory: { [DISCONTINUED_ITEM_ID]: 1, [PENDING_ITEM_ID]: 1 },
    });
    expect(rejection(run(state, { type: 'BuyItem', timestamp: at(1, 9), itemId: DISCONTINUED_ITEM_ID }).events)).toBe('ITEM_NOT_AVAILABLE');
    const used = run(state, { type: 'FeedPet', timestamp: at(1, 9), itemId: DISCONTINUED_ITEM_ID });
    expect(rejection(used.events)).toBeUndefined();
    expect(used.state.pet.needs).toEqual({ hunger: 35, hydration: 30, mood: 15 });
    expect(used.state.pet.inventory).toEqual({ [PENDING_ITEM_ID]: 1 });
    expect(rejection(run(state, { type: 'FeedPet', timestamp: at(1, 9), itemId: PENDING_ITEM_ID }).events)).toBe('ITEM_NOT_AVAILABLE');
  });
});

describe('TC-07 需求嚴格 [0, 100] Clamp', () => {
  it('上限 100 與下限 0 均 Clamp（含互動 mood +3）', () => {
    const state = makeEconomyState({ lastSimulatedAt: at(1, 9), needs: { hunger: 95, hydration: 1, mood: 99 } });
    const fed = run(state, { type: 'FeedPet', timestamp: at(1, 9), itemId: 'free_basic_kibble' });
    expect(fed.state.pet.needs).toEqual({ hunger: 100, hydration: 0, mood: 100 });
    const patted = run(fed.state, { type: 'PetCat', timestamp: at(1, 9) });
    expect(patted.state.pet.needs.mood).toBe(100);
  });
});

describe('TC-07 P1-4 指令後即時重評', () => {
  it('PetCat 使 mood 升回 >= 40：立即歸零 lowMoodDuration', () => {
    const state = makeEconomyState({
      lastSimulatedAt: at(1, 9),
      needs: { mood: 38 },
      lowMoodDuration: { below40Hours: 12.5, below20Hours: 0 },
    });
    const res = run(state, { type: 'PetCat', timestamp: at(1, 9) });
    expect(res.state.pet.needs.mood).toBe(41);
    expect(res.state.pet.lowMoodDuration).toEqual({ below40Hours: 0, below20Hours: 0 });
  });

  it('FeedPet 使 hunger／hydration >= 50：CRITICAL 於指令時間戳立即轉 RECOVERY_BOOST', () => {
    const state = makeEconomyState({
      lastSimulatedAt: at(1, 9),
      needs: { hunger: 40, hydration: 60, mood: 50 },
      health: 20,
      recoveryState: 'CRITICAL',
      inventory: { shop_chicken_can: 1 },
    });
    const t = at(1, 9) + 30 * MS_PER_MINUTE;
    const res = run(state, { type: 'FeedPet', timestamp: t, itemId: 'shop_chicken_can' });
    expect(res.state.pet.recoveryState).toBe('RECOVERY_BOOST');
    expect(res.events).toContainEqual({ type: 'RecoveryStateChanged', timestamp: t, from: 'CRITICAL', to: 'RECOVERY_BOOST' });
    expect(types(res.events)).toEqual(['ItemConsumed', 'NeedsUpdated', 'RecoveryStateChanged', 'CommandExecuted']);
    expect(res.state.pet.lastSimulatedAt).toBe(at(1, 9));
    expect(MS_PER_HOUR).toBe(3_600_000);
  });
});
