/**
 * SHINUAN-S3-01 local-sandbox Tab 3「原生廣告商店與背包」HTTP API 路由測試（派工包 §2 第 3 點、AC4）。
 *
 * 涵蓋：`GET /api/shop/state`（分類篩選、品牌合作／測試商品標示、軟下架隱藏）、每日簽到、OpenShop、InspectProduct 3 秒探索領分、
 * 購買入包、背包餵食／飲水、互動積分上限、虛擬時鐘快轉跨午夜（23:59 -> 00:01）與回撥測試；結果與直接呼叫 game-core 一致
 * （前端零規則計算）；Tab 3 與 Tab 1／Tab 2 狀態隔離；沿用本機安全護欄（403 Host／Origin、405、415、原型汙染、500 通用錯誤、
 * textContent 防 XSS 禁 innerHTML）。
 */
import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { createContext, runInContext } from 'node:vm';
import { afterEach, describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '@shinuan/config-loader';
import type { FoodCatalogItem, ValidatedGameConfig } from '@shinuan/contracts';
import { createInitialDailyLimits, executeEconomyCommand, type EconomyState } from '@shinuan/game-core';
import { createSandboxHandler, type SandboxHandlerOptions } from '../src/api';
import { createCarePet } from '../src/care';

const CONFIG = BUILT_IN_DEFAULT_CONFIG;
const TZ = 480;
const MIN = 60_000;
/** 2026-11-29 22:50（台北 UTC+8）。 */
const START = Date.UTC(2026, 10, 29, 14, 50, 0);

interface Running {
  readonly baseUrl: string;
  readonly clock: { now: number };
  close(): Promise<void>;
}

const running: Running[] = [];

async function start(overrides: Partial<SandboxHandlerOptions> = {}): Promise<Running> {
  const clock = { now: START };
  const server: Server = createServer(
    createSandboxHandler({
      config: CONFIG,
      configSource: 'content',
      now: () => clock.now,
      timezoneOffsetMinutes: () => TZ,
      ...overrides,
    }),
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const instance: Running = {
    baseUrl: `http://127.0.0.1:${port}`,
    clock,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
  running.push(instance);
  return instance;
}

afterEach(async () => {
  while (running.length > 0) await running.pop()!.close();
});

async function call(r: Running, method: 'GET' | 'POST', path: string, body?: unknown) {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { 'content-type': 'application/json' };
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  const response = await fetch(`${r.baseUrl}${path}`, init);
  const text = await response.text();
  return { status: response.status, text, json: JSON.parse(text) as Record<string, any> };
}

function rawRequest(
  baseUrl: string,
  path: string,
  options: { method?: string; headers?: Record<string, string>; body?: string },
): Promise<{ status: number; json: Record<string, unknown> }> {
  const url = new URL(path, baseUrl);
  return new Promise((resolve, reject) => {
    const req = httpRequest(
      { hostname: url.hostname, port: url.port, path: url.pathname, method: options.method ?? 'POST', headers: options.headers ?? {} },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          resolve({ status: res.statusCode ?? 0, json: text ? (JSON.parse(text) as Record<string, unknown>) : {} });
        });
      },
    );
    req.on('error', reject);
    if (options.body !== undefined) req.write(options.body);
    req.end();
  });
}

/** 直接以 game-core 建立與 Sandbox 相同之起始經濟狀態（參考實作）。 */
function referenceState(): EconomyState {
  return {
    pet: { ...createCarePet(CONFIG, START), id: 'sandbox-shop-pet', name: '商店測試貓', coins: 200 },
    dailyLimits: createInitialDailyLimits(START, TZ),
  };
}

describe('GET / 看板 Tab 3 標記與前端零規則計算', () => {
  it('Tab 3 已啟用並含商店、詳情倒數、背包與時間工具；保留 Tab 1／Tab 2；前端不含規則算式與 innerHTML', async () => {
    const r = await start();
    const html = await (await fetch(`${r.baseUrl}/`)).text();
    for (const marker of [
      'data-tab="tab-shop"',
      'id="tab-shop"',
      'Tab 3：原生廣告商店與背包',
      'id="shop-items"',
      'id="shop-category"',
      'id="shop-detail-countdown"',
      'id="shop-backpack"',
      'id="shop-checkin-btn"',
      'id="shop-open-btn"',
      'id="shop-midnight-btn"',
      'id="shop-rollback-btn"',
      'data-shop-minutes="2"',
      '/api/shop/inspect',
      '/api/shop/buy',
      'id="tab-genetics"',
      'id="tab-care"',
      'Tab 2：即時照護與時間模擬器（完整版）',
    ]) {
      expect(html, marker).toContain(marker);
    }
    for (const forbidden of [
      '1.25',
      '0.375',
      '73.6',
      '-0.05',
      '-0.1',
      'getTimezoneOffset',
      'getUTCHours',
      'Math.random',
      'Math.imul',
      '* 0.3',
      'innerHTML',
      '0.02',
      '0.35',
      '2 / 3',
      '3000',
      '3_000',
      '>= 30',
      '>= 25',
      '+ 40',
      'coins +',
    ]) {
      expect(html, forbidden).not.toContain(forbidden);
    }
  });
});

describe('GET /api/shop/state', () => {
  it('開局 200 積分；商品標示品牌合作／測試商品；分類篩選；非法分類 400', async () => {
    const r = await start();
    const s = await call(r, 'GET', '/api/shop/state');
    expect(s.status).toBe(200);
    expect(s.json['pet']['coins']).toBe(200);
    expect(s.json['economy']).toEqual({ inspectMinDwellMs: 3000, dailyExplorationCoinCap: 30, dailyInteractionCoinCap: 25 });
    const items = s.json['shopItems'] as any[];
    expect(items).toHaveLength(8);
    const ziwi = items.find((i) => i.itemId === 'brand_ziwi_venison');
    expect(ziwi.labels).toEqual(['品牌合作', '測試商品（模擬資料）']);
    expect(ziwi.nutrition).toBeDefined();
    expect(s.json['backpack']['freeItems'].map((i: any) => i.itemId)).toEqual(['free_basic_kibble', 'free_fresh_water']);
    expect(s.json['backpack']['ownedItems']).toEqual([]);

    const wet = await call(r, 'GET', '/api/shop/state?category=wet_food');
    expect((wet.json['shopItems'] as any[]).every((i) => i.category === 'wet_food')).toBe(true);
    expect(wet.json['shopItems']).toHaveLength(4);
    expect(wet.json['categoryFilter']).toBe('wet_food');

    const bad = await call(r, 'GET', '/api/shop/state?category=fish');
    expect(bad.status).toBe(400);
    expect(bad.json['code']).toBe('INVALID_CATEGORY');
  });
});

/** 以內建目錄為底，加入非 active（discontinued／pending_review）免費品之自訂目錄設定。 */
function configWithInactiveFreeItems(): ValidatedGameConfig {
  const base = CONFIG.foodCatalog.items.find((i) => i.itemId === 'free_basic_kibble')!;
  const inactive = (itemId: string, status: 'discontinued' | 'pending_review'): FoodCatalogItem => ({
    ...base,
    itemId,
    vendorInfo: { ...base.vendorInfo, name: `${base.vendorInfo.name}（${status}）` },
    gameBalance: { ...base.gameBalance, status },
  });
  return {
    ...CONFIG,
    foodCatalog: {
      ...CONFIG.foodCatalog,
      items: [...CONFIG.foodCatalog.items, inactive('free_retired_kibble', 'discontinued'), inactive('free_pending_kibble', 'pending_review')],
    },
  };
}

describe('背包免費基礎品僅列 active 免費品（PR #58 外部審查意見 2）', () => {
  it('自訂目錄含非 active 免費品時不列於 backpack.freeItems；分類篩選不影響免費品清單；非 active 免費品餵食由 game-core 拒絕', async () => {
    const r = await start({ config: configWithInactiveFreeItems() });
    const s = await call(r, 'GET', '/api/shop/state');
    expect(s.status).toBe(200);
    const freeIds = (s.json['backpack']['freeItems'] as any[]).map((i) => i.itemId);
    expect(freeIds).toEqual(['free_basic_kibble', 'free_fresh_water']);
    expect(freeIds).not.toContain('free_retired_kibble');
    expect(freeIds).not.toContain('free_pending_kibble');
    expect((s.json['backpack']['freeItems'] as any[]).every((i) => i.status === 'active' && i.productType === 'free' && i.count === null)).toBe(
      true,
    );
    expect((s.json['shopItems'] as any[]).map((i) => i.itemId)).not.toContain('free_retired_kibble');

    const filtered = await call(r, 'GET', '/api/shop/state?category=wet_food');
    expect((filtered.json['backpack']['freeItems'] as any[]).map((i) => i.itemId)).toEqual(['free_basic_kibble', 'free_fresh_water']);

    const retired = await call(r, 'POST', '/api/shop/feed', { itemId: 'free_retired_kibble' });
    expect(retired.json['lastOutcome']['status']).toBe('rejected');
    expect(retired.json['pet']['needs']).toEqual(s.json['pet']['needs']);
  });
});

// ---------------------------------------------------------------------------
// 首頁 Tab 3 腳本最小 DOM 執行（node:vm；不新增依賴）
// ---------------------------------------------------------------------------

interface FakeElement {
  tagName: string;
  className: string;
  textContent: string;
  value: string;
  hidden: boolean;
  style: Record<string, string>;
  children: FakeElement[];
  listeners: Record<string, ((ev: unknown) => void)[]>;
  readonly firstChild: FakeElement | null;
  appendChild(child: FakeElement): FakeElement;
  removeChild(child: FakeElement): FakeElement;
  addEventListener(type: string, fn: (ev: unknown) => void): void;
  getAttribute(name: string): string | null;
}

function fakeElement(tagName: string): FakeElement {
  const node: FakeElement = {
    tagName: tagName.toUpperCase(),
    className: '',
    textContent: '',
    value: '',
    hidden: false,
    style: {},
    children: [],
    listeners: {},
    get firstChild() {
      return node.children[0] ?? null;
    },
    appendChild(child) {
      node.children.push(child);
      return child;
    },
    removeChild(child) {
      node.children.splice(node.children.indexOf(child), 1);
      return child;
    },
    addEventListener(type, fn) {
      (node.listeners[type] ??= []).push(fn);
    },
    getAttribute: () => null,
  };
  return node;
}

function allText(node: FakeElement): string {
  return [node.textContent, ...node.children.map(allText)].join(' ');
}

function findAll(node: FakeElement, predicate: (n: FakeElement) => boolean): FakeElement[] {
  return [...(predicate(node) ? [node] : []), ...node.children.flatMap((c) => findAll(c, predicate))];
}

/** 從首頁 HTML 取出 Tab 3 腳本，以最小假 DOM 執行；fetch 轉送至真實 Sandbox 伺服器並記錄呼叫。 */
async function runShopScript(r: Running) {
  const html = await (await fetch(`${r.baseUrl}/`)).text();
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!);
  const shopScript = scripts.find((s) => s.includes("'/api/shop/state'"));
  expect(shopScript).toBeDefined();

  const elements = new Map<string, FakeElement>();
  const pending: Promise<unknown>[] = [];
  const fetchCalls: { url: string; method: string; body: unknown }[] = [];
  const document = {
    getElementById(id: string) {
      if (!elements.has(id)) elements.set(id, fakeElement('div'));
      return elements.get(id)!;
    },
    createElement: (tag: string) => fakeElement(tag),
    querySelectorAll: () => [],
  };
  const fakeFetch = (url: string, init: { method: string; body?: string }) => {
    fetchCalls.push({ url, method: init.method, body: init.body === undefined ? undefined : JSON.parse(init.body) });
    const p = fetch(`${r.baseUrl}${url}`, init as RequestInit)
      .then((res) => res.text())
      .then((text) => ({ json: () => Promise.resolve(JSON.parse(text) as unknown) }));
    pending.push(p);
    return p;
  };
  const context = createContext({
    document,
    fetch: fakeFetch,
    performance: { now: () => 0 },
    setInterval: () => 0,
    clearInterval: () => undefined,
  });
  const settle = async () => {
    for (let i = 0; i < 20; i += 1) {
      const count = pending.length;
      await Promise.allSettled(pending);
      await new Promise((resolve) => setImmediate(resolve));
      if (pending.length === count) {
        await new Promise((resolve) => setImmediate(resolve));
        if (pending.length === count) return;
      }
    }
  };
  runInContext(shopScript!, context);
  await settle();
  return { elements, fetchCalls, settle };
}

describe('首頁 Tab 3 免費基礎品渲染（PR #58 外部審查意見 1）', () => {
  it('商店免費品卡片不顯示「購買 1 份」，改顯示免購買提示與直接使用按鈕並保留查看詳情；付費品仍可購買', async () => {
    const r = await start();
    const { elements, fetchCalls, settle } = await runShopScript(r);
    expect(fetchCalls[0]).toMatchObject({ url: '/api/shop/state', method: 'GET' });
    const box = elements.get('shop-items')!;
    const cards = findAll(box, (n) => n.className === 'shop-item');
    expect(cards).toHaveLength(8);
    const cardOf = (name: string) => cards.find((c) => c.children[0]!.textContent === name)!;
    const buttonsOf = (card: FakeElement) => findAll(card, (n) => n.tagName === 'BUTTON');

    const freeItems = (await call(r, 'GET', '/api/shop/state')).json['shopItems'].filter((i: any) => i.productType === 'free') as any[];
    expect(freeItems.map((i) => i.itemId)).toEqual(['free_basic_kibble', 'free_fresh_water']);
    for (const item of freeItems) {
      const card = cardOf(item.name);
      expect(card, item.itemId).toBeDefined();
      const labels = buttonsOf(card).map((b) => b.textContent);
      expect(labels, item.itemId).not.toContain('購買 1 份');
      expect(labels).toContain('查看詳情（營養成分）');
      expect(allText(card)).toContain('免費無限供應，免購買可直接於商店／背包使用');
      const use = buttonsOf(card).find((b) => b.textContent.startsWith('直接'))!;
      expect(use.textContent).toBe(item.useAction === 'drink' ? '直接補水（DrinkWater）' : '直接餵食（FeedPet）');
      const before = fetchCalls.length;
      use.listeners['click']![0]!({});
      await settle();
      expect(fetchCalls[before]).toEqual({
        url: item.useAction === 'drink' ? '/api/shop/drink' : '/api/shop/feed',
        method: 'POST',
        body: { itemId: item.itemId },
      });
      expect(fetchCalls.some((c) => c.url === '/api/shop/buy')).toBe(false);
    }
    // 直接使用後由後端 game-core 執行，不扣積分
    expect(elements.get('shop-outcome')!.textContent).toContain('已執行');
    expect(elements.get('shop-coins')!.textContent).toBe('積分 coins：200');

    const paidCards = cards.filter((c) => !allText(c).includes('免費無限供應'));
    expect(paidCards).toHaveLength(6);
    for (const card of paidCards) expect(buttonsOf(card).map((b) => b.textContent)).toContain('購買 1 份');
  });
});

describe('每日簽到、商店探索與互動（結果與 game-core 一致）', () => {
  it('簽到 +40、同日重簽拒絕；OpenShop +5；InspectProduct <3s 不給分、>=3s +10 且與 game-core 參考結果一致', async () => {
    const r = await start();
    const checkIn = await call(r, 'POST', '/api/shop/check-in', {});
    expect(checkIn.status).toBe(200);
    expect(checkIn.json['pet']['coins']).toBe(240);
    expect(checkIn.json['lastOutcome']).toEqual({ commandType: 'ClaimDailyCheckIn', status: 'executed', reason: null });
    const again = await call(r, 'POST', '/api/shop/check-in', {});
    expect(again.json['lastOutcome']).toEqual({
      commandType: 'ClaimDailyCheckIn',
      status: 'rejected',
      reason: 'DAILY_CHECK_IN_ALREADY_CLAIMED',
    });

    const open = await call(r, 'POST', '/api/shop/open', {});
    expect(open.json['pet']['coins']).toBe(245);
    const short = await call(r, 'POST', '/api/shop/inspect', { itemId: 'shop_chicken_can', dwellMs: 2999 });
    expect(short.json['pet']['coins']).toBe(245);
    const full = await call(r, 'POST', '/api/shop/inspect', { itemId: 'shop_chicken_can', dwellMs: 3000 });
    expect(full.json['pet']['coins']).toBe(255);
    expect(full.json['shopItems'].find((i: any) => i.itemId === 'shop_chicken_can').exploredToday).toBe(true);

    let ref = referenceState();
    for (const command of [
      { type: 'ClaimDailyCheckIn', timestamp: START },
      { type: 'ClaimDailyCheckIn', timestamp: START },
      { type: 'OpenShop', timestamp: START },
      { type: 'InspectProduct', timestamp: START, itemId: 'shop_chicken_can', dwellMs: 2999 },
      { type: 'InspectProduct', timestamp: START, itemId: 'shop_chicken_can', dwellMs: 3000 },
    ] as const) {
      ref = executeEconomyCommand(ref, CONFIG.foodCatalog, command, TZ).state;
    }
    expect(full.json['pet']['coins']).toBe(ref.pet.coins);
    expect(full.json['dailyLimits']).toEqual(JSON.parse(JSON.stringify(ref.dailyLimits)));
  });

  it('互動：前 5 次 +5 積分，第 6 次起 +0 積分但 mood +3（以 game-core 判定）', async () => {
    const r = await start();
    let last: Record<string, any> = {};
    for (let i = 0; i < 6; i += 1) last = (await call(r, 'POST', '/api/shop/interact', { kind: i % 2 === 0 ? 'pet' : 'play' })).json;
    expect(last['pet']['coins']).toBe(225);
    expect(last['dailyLimits']['interactionCoinsEarned']).toBe(25);
    expect(last['pet']['needs']['mood']).toBe(100);
  });
});

describe('購買與背包', () => {
  it('購買入包並扣分；背包餵食消耗；最後 1 份歸 0 移除；免費品拒買且飲水免扣；餘額不足拒絕', async () => {
    const r = await start();
    const buy = await call(r, 'POST', '/api/shop/buy', { itemId: 'shop_chicken_can', quantity: 2 });
    expect(buy.json['pet']['coins']).toBe(80);
    expect(buy.json['backpack']['ownedItems']).toMatchObject([{ itemId: 'shop_chicken_can', count: 2, useAction: 'feed' }]);
    await call(r, 'POST', '/api/shop/feed', { itemId: 'shop_chicken_can' });
    const last = await call(r, 'POST', '/api/shop/feed', { itemId: 'shop_chicken_can' });
    expect(last.json['backpack']['ownedItems']).toEqual([]);
    expect(last.json['pet']['needs']['hunger']).toBe(100);

    const free = await call(r, 'POST', '/api/shop/buy', { itemId: 'free_basic_kibble' });
    expect(free.json['lastOutcome']['reason']).toBe('FREE_ITEM_NO_PURCHASE_REQUIRED');
    const drink = await call(r, 'POST', '/api/shop/drink', {});
    expect(drink.json['lastOutcome']).toEqual({ commandType: 'DrinkWater', status: 'executed', reason: null });
    expect(drink.json['backpack']['ownedItems']).toEqual([]);

    const broke = await call(r, 'POST', '/api/shop/buy', { itemId: 'brand_ziwi_venison' });
    expect(broke.json['lastOutcome']['reason']).toBe('INSUFFICIENT_COINS');
    expect(broke.json['pet']['coins']).toBe(80);
    const empty = await call(r, 'POST', '/api/shop/feed', { itemId: 'shop_salmon_mousse' });
    expect(empty.json['lastOutcome']['reason']).toBe('INSUFFICIENT_INVENTORY');
    const negative = await call(r, 'POST', '/api/shop/buy', { itemId: 'shop_chicken_can', quantity: -1 });
    expect(negative.json['lastOutcome']['reason']).toBe('INVALID_QUANTITY');
  });
});

describe('虛擬時鐘：跨午夜與回撥', () => {
  it('快轉至 23:59 後 +2m 跨至 00:01：當日上限重置、保留 lastClaimed*', async () => {
    const r = await start();
    await call(r, 'POST', '/api/shop/check-in', {});
    await call(r, 'POST', '/api/shop/open', {});
    const before = await call(r, 'POST', '/api/shop/jump-before-midnight', {});
    expect(before.json['clock']).toEqual({ date: '2026-11-29', time: '23:59:00' });
    expect(before.json['dailyLimits']['shopOpenedToday']).toBe(true);
    const after = await call(r, 'POST', '/api/shop/advance', { minutes: 2 });
    expect(after.json['clock']).toEqual({ date: '2026-11-30', time: '00:01:00' });
    expect(after.json['dailyLimits']['localDate']).toBe('2026-11-30');
    expect(after.json['dailyLimits']['shopOpenedToday']).toBe(false);
    expect(after.json['dailyLimits']['lastClaimedLocalDate']).toBe('2026-11-29');
    expect(after.json['lastEvents'].some((e: any) => e.type === 'DayRolledOver')).toBe(true);
    // 簽到 20h 冷卻未滿：跨日仍拒領
    const cooldown = await call(r, 'POST', '/api/shop/check-in', {});
    expect(cooldown.json['lastOutcome']['reason']).toBe('DAILY_CHECK_IN_COOLDOWN');
  });

  it('時鐘回撥：虛擬時鐘落後時領獎與購買一律 CLOCK_OR_DATE_ROLLBACK', async () => {
    const r = await start();
    const back = await call(r, 'POST', '/api/shop/rollback', { minutes: 60 });
    expect(back.json['clockBehindLastSimulated']).toBe(true);
    expect(back.json['lastEvents'].map((e: any) => e.type)).toEqual(['ClockRollbackDetected']);
    for (const [path, body] of [
      ['/api/shop/check-in', {}],
      ['/api/shop/open', {}],
      ['/api/shop/buy', { itemId: 'shop_chicken_can' }],
    ] as const) {
      const res = await call(r, 'POST', path, body);
      expect(res.json['lastOutcome']['reason'], path).toBe('CLOCK_OR_DATE_ROLLBACK');
      expect(res.json['pet']['coins']).toBe(200);
    }
  });
});

describe('Tab 3 與 Tab 1／Tab 2 狀態隔離', () => {
  it('Tab 3 操作不影響 Tab 2 照護貓與 Tab 1 領養工作階段；Tab 2 快轉不影響 Tab 3 時鐘', async () => {
    const r = await start();
    const careBefore = await call(r, 'GET', '/api/care/state');
    const litterBefore = await call(r, 'GET', '/api/litter/state');
    await call(r, 'POST', '/api/shop/buy', { itemId: 'shop_chicken_can' });
    await call(r, 'POST', '/api/shop/advance', { minutes: 1440 });
    const careAfter = await call(r, 'GET', '/api/care/state');
    const litterAfter = await call(r, 'GET', '/api/litter/state');
    expect(careAfter.json).toEqual(careBefore.json);
    expect(litterAfter.json).toEqual(litterBefore.json);

    await call(r, 'POST', '/api/care/advance', { minutes: 360 });
    const shop = await call(r, 'GET', '/api/shop/state');
    expect(shop.json['clockMs']).toBe(START + 1440 * MIN);
  });
});

describe('輸入驗證', () => {
  it('非法 minutes／itemId／dwellMs／quantity／kind 一律 400', async () => {
    const r = await start();
    const cases: [string, unknown, string][] = [
      ['/api/shop/advance', { minutes: 7 }, 'INVALID_MINUTES'],
      ['/api/shop/rollback', { minutes: 0 }, 'INVALID_MINUTES'],
      ['/api/shop/inspect', { dwellMs: 3000 }, 'INVALID_ITEM_ID'],
      ['/api/shop/inspect', { itemId: 'shop_chicken_can', dwellMs: -1 }, 'INVALID_DWELL_MS'],
      ['/api/shop/inspect', { itemId: 'shop_chicken_can', dwellMs: '3000' }, 'INVALID_DWELL_MS'],
      ['/api/shop/buy', { itemId: 'x'.repeat(129) }, 'INVALID_ITEM_ID'],
      ['/api/shop/buy', { itemId: 'shop_chicken_can', quantity: '2' }, 'INVALID_QUANTITY'],
      ['/api/shop/feed', {}, 'INVALID_ITEM_ID'],
      ['/api/shop/drink', { itemId: 5 }, 'INVALID_ITEM_ID'],
      ['/api/shop/interact', { kind: 'poke' }, 'INVALID_FIELD'],
    ];
    for (const [path, body, code] of cases) {
      const res = await call(r, 'POST', path, body);
      expect(res.status, `${path} ${JSON.stringify(body)}`).toBe(400);
      expect(res.json['code']).toBe(code);
    }
  });
});

const SHOP_POST_ROUTES = [
  '/api/shop/advance',
  '/api/shop/rollback',
  '/api/shop/jump-before-midnight',
  '/api/shop/reset',
  '/api/shop/check-in',
  '/api/shop/open',
  '/api/shop/inspect',
  '/api/shop/buy',
  '/api/shop/feed',
  '/api/shop/drink',
  '/api/shop/interact',
] as const;

describe('Tab 3 路由沿用本機安全護欄', () => {
  it('415 非 JSON、403 跨來源 Origin、403 非 loopback Host；同源 Origin 允許', async () => {
    const r = await start();
    const body = JSON.stringify({});
    for (const path of SHOP_POST_ROUTES) {
      const ct = await rawRequest(r.baseUrl, path, { headers: { 'content-type': 'text/plain' }, body });
      expect(ct.status, path).toBe(415);
      expect(ct.json['code']).toBe('UNSUPPORTED_MEDIA_TYPE');
      const cross = await rawRequest(r.baseUrl, path, {
        headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
        body,
      });
      expect(cross.status, path).toBe(403);
      expect(cross.json['code']).toBe('FORBIDDEN_ORIGIN');
      const badHost = await rawRequest(r.baseUrl, path, { headers: { host: 'evil.example', 'content-type': 'application/json' }, body });
      expect(badHost.status, path).toBe(403);
      expect(badHost.json['code']).toBe('INVALID_HOST');
    }
    const same = await rawRequest(r.baseUrl, '/api/shop/open', { headers: { 'content-type': 'application/json', origin: r.baseUrl }, body });
    expect(same.status).toBe(200);
    const getHost = await rawRequest(r.baseUrl, '/api/shop/state', { method: 'GET', headers: { host: 'evil.example' } });
    expect(getHost.status).toBe(403);
  });

  it('405：GET 打 POST 路由回傳 Allow: POST；POST 打 /api/shop/state 回傳 Allow: GET', async () => {
    const r = await start();
    for (const path of SHOP_POST_ROUTES) {
      const response = await fetch(`${r.baseUrl}${path}`, { method: 'GET' });
      expect(response.status, path).toBe(405);
      expect(response.headers.get('allow')).toBe('POST');
    }
    const post = await fetch(`${r.baseUrl}/api/shop/state`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
    expect(post.status).toBe(405);
    expect(post.headers.get('allow')).toBe('GET');
  });

  it('請求欄位只讀自身屬性：Object.prototype／__proto__ 汙染不得冒充 itemId', async () => {
    const r = await start();
    const original = Object.getOwnPropertyDescriptor(Object.prototype, 'itemId');
    try {
      Object.defineProperty(Object.prototype, 'itemId', { value: 'shop_chicken_can', configurable: true, writable: true });
      const res = await call(r, 'POST', '/api/shop/buy', {});
      expect(res.status).toBe(400);
      expect(res.json['code']).toBe('INVALID_ITEM_ID');
    } finally {
      if (original === undefined) delete (Object.prototype as Record<string, unknown>)['itemId'];
      else Object.defineProperty(Object.prototype, 'itemId', original);
    }
    expect(Object.hasOwn(Object.prototype, 'itemId')).toBe(false);
    const proto = await call(r, 'POST', '/api/shop/buy', '{"__proto__":{"itemId":"shop_chicken_can"}}');
    expect(proto.status).toBe(400);
    expect(proto.json['code']).toBe('INVALID_ITEM_ID');
  });

  it('500：未預期錯誤不外洩細節', async () => {
    const logged: unknown[] = [];
    const r = await start({
      timezoneOffsetMinutes: () => {
        throw new Error('secret-shop-detail');
      },
      logError: (_m, e) => logged.push(e),
    });
    for (const [path, body] of [
      ['/api/shop/check-in', {}],
      ['/api/shop/buy', { itemId: 'shop_chicken_can' }],
    ] as const) {
      const res = await call(r, 'POST', path, body);
      expect(res.status).toBe(500);
      expect(res.json['code']).toBe('INTERNAL_ERROR');
      expect(res.text).not.toContain('secret-shop-detail');
    }
    expect(logged).toHaveLength(2);
  });

  it('注入時區非法時由 game-core 錯誤轉為 400（不外洩為 500）', async () => {
    const r = await start({ timezoneOffsetMinutes: () => 5000 });
    const res = await call(r, 'POST', '/api/shop/open', {});
    expect(res.status).toBe(400);
    expect(res.json['code']).toBe('INVALID_TIMEZONE_OFFSET');
  });
});
