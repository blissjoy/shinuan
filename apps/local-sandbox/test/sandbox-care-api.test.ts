/**
 * SHINUAN-S2-01 local-sandbox Tab 2「即時照護與時間模擬器（基礎版）」HTTP API 路由測試（派工包 §2.2 第 4 點、AC5）。
 *
 * 涵蓋：`GET /api/care/state`、`POST /api/care/advance`（+15m／+1h／+6h／+24h）、`POST /api/care/rollback`、
 * `POST /api/care/reset`，驗證 API 結果與直接呼叫 game-core `advancePetStateTo` 逐欄一致（前端零遊戲規則計算），
 * 以及沿用之本機安全護欄（403 Host／Origin、405、415、原型汙染、500 通用錯誤）。
 */
import { afterEach, describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '@shinuan/config-loader';
import { ECONOMY_CONSTANTS, SLEEP_MODE_DECISION, advancePetStateTo } from '@shinuan/game-core';
import { createSandboxHandler, type SandboxHandlerOptions } from '../src/api';
import { inProcessFetch, inProcessHttpRequest, startInProcessServer } from './support/in-process-http';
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
  const server = startInProcessServer(
    createSandboxHandler({
      config: CONFIG,
      configSource: 'content',
      now: () => clock.now,
      timezoneOffsetMinutes: () => TZ,
      ...overrides,
    }),
  );
  const instance: Running = {
    baseUrl: server.baseUrl,
    clock,
    close: () => server.close(),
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
  const response = await inProcessFetch(`${r.baseUrl}${path}`, init);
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
    const req = inProcessHttpRequest(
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

describe('GET / 看板含 Tab 2 且前端零遊戲規則計算', () => {
  it('Tab 2 已啟用並只透過 /api/care/* 取得結果；Tab 1 兩子分頁保留', async () => {
    const r = await start();
    const html = await (await inProcessFetch(`${r.baseUrl}/`)).text();
    for (const marker of [
      'data-tab="tab-care"',
      'id="tab-care"',
      'id="care-bars"',
      'data-care-minutes="15"',
      'data-care-minutes="60"',
      'data-care-minutes="360"',
      'data-care-minutes="1440"',
      'id="care-rollback-btn"',
      'id="care-reset-btn"',
      '/api/care/state',
      '/api/care/advance',
      '/api/care/rollback',
      '/api/care/reset',
      'id="tab-genetics"',
      'id="sub-litter"',
      'id="sub-breed"',
    ]) {
      expect(html, marker).toContain(marker);
    }
    // 前端不得自帶衰退速率、日夜係數或時區換算
    for (const forbidden of ['1.25', '0.375', '73.6', 'getTimezoneOffset', 'getUTCHours', 'Math.random', '* 0.3']) {
      expect(html, forbidden).not.toContain(forbidden);
    }
  });
});

describe('GET /api/care/state', () => {
  it('首次呼叫以注入時鐘建立測試貓，回傳本地時間與日夜旗標', async () => {
    const r = await start();
    const { status, json } = await call(r, 'GET', '/api/care/state');
    expect(status).toBe(200);
    expect(json['ok']).toBe(true);
    expect(json['clockMs']).toBe(START);
    expect(json['timezoneOffsetMinutes']).toBe(TZ);
    expect(json['clock']).toEqual({ date: '2026-11-29', time: '22:50:00', periodFactor: 1, isNight: false });
    expect(json['pet']['needs']).toEqual({ hunger: 100, hydration: 100, mood: 100 });
    expect(json['pet']['health']).toBe(100);
    expect(json['pet']['lastSimulatedAt']).toBe(START);
    expect(json['lastEvents']).toEqual([]);
    expect(json['fastForwardMinutes']).toEqual([15, 60, 360, 1440]);
  });
});

describe('POST /api/care/advance', () => {
  it('+15m（22:50 → 23:05）：結果與直接呼叫 advancePetStateTo 逐欄一致，背景切為夜間', async () => {
    const r = await start();
    const { status, json } = await call(r, 'POST', '/api/care/advance', { minutes: 15 });
    expect(status).toBe(200);
    const expected = advancePetStateTo(createCarePet(CONFIG, START), START + 15 * MIN, TZ);
    expect(json['pet']['needs']).toEqual(JSON.parse(JSON.stringify(expected.pet.needs)));
    // S4-02 Q4-A：時間推進改經 GameEngine，TimeEngine 事件後原樣透傳該 Tick 之行為切換（23:05 進入 Priority 80 睡眠）
    expect(json['lastEvents']).toEqual(
      JSON.parse(
        JSON.stringify([...expected.events, { type: 'BehaviorDecided', timestamp: START + 15 * MIN, decision: SLEEP_MODE_DECISION }]),
      ),
    );
    expect(json['clock']).toMatchObject({ time: '23:05:00', isNight: true, periodFactor: 0.3 });
    expect(json['lastSegmentCount']).toBe(2);
  });

  it('+1h／+6h／+24h 依序累計並跨日遞增 ageInDays', async () => {
    const r = await start();
    let pet = createCarePet(CONFIG, START);
    let t = START;
    for (const minutes of [60, 360, 1440, 15]) {
      const { status, json } = await call(r, 'POST', '/api/care/advance', { minutes });
      expect(status).toBe(200);
      t += minutes * MIN;
      pet = advancePetStateTo(pet, t, TZ).pet;
      expect(json['pet']['needs']).toEqual(JSON.parse(JSON.stringify(pet.needs)));
      expect(json['pet']['ageInDays']).toBe(pet.ageInDays);
      expect(json['clockMs']).toBe(t);
    }
    expect(pet.ageInDays).toBe(2);
  });

  it('非白名單分鐘數 → 400 INVALID_MINUTES', async () => {
    const r = await start();
    for (const bad of [{}, { minutes: 30 }, { minutes: '15' }, { minutes: -15 }, { minutes: 15.5 }, { minutes: null }]) {
      const res = await call(r, 'POST', '/api/care/advance', bad);
      expect(res.status).toBe(400);
      expect(res.json['code']).toBe('INVALID_MINUTES');
    }
  });
});

describe('POST /api/care/rollback 與恢復補算', () => {
  it('回撥：pet 不變、發 ClockRollbackDetected；時鐘追回後自 lastSimulatedAt 正確補算', async () => {
    const r = await start();
    await call(r, 'POST', '/api/care/advance', { minutes: 60 });
    const before = (await call(r, 'GET', '/api/care/state')).json;

    const back = await call(r, 'POST', '/api/care/rollback', {});
    expect(back.status).toBe(200);
    expect(back.json['pet']).toEqual(before['pet']);
    expect(back.json['clockMs']).toBe(START);
    expect(back.json['clockBehindLastSimulated']).toBe(true);
    expect(back.json['lastEvents']).toEqual([
      { type: 'ClockRollbackDetected', timestamp: START, lastKnownTimestamp: START + 60 * MIN, observedTimestamp: START },
    ]);

    // 仍落後：+15m 依然為回撥事件
    const stillBack = await call(r, 'POST', '/api/care/advance', { minutes: 15 });
    expect(stillBack.json['lastEvents'][0]['type']).toBe('ClockRollbackDetected');
    expect(stillBack.json['pet']).toEqual(before['pet']);

    // 追回並超過：+1h → START + 75m，自 START + 60m 補算 15 分鐘
    const recovered = await call(r, 'POST', '/api/care/advance', { minutes: 60 });
    const reference = advancePetStateTo(
      advancePetStateTo(createCarePet(CONFIG, START), START + 60 * MIN, TZ).pet,
      START + 75 * MIN,
      TZ,
    );
    expect(recovered.json['pet']['needs']).toEqual(JSON.parse(JSON.stringify(reference.pet.needs)));
    expect(recovered.json['pet']['lastSimulatedAt']).toBe(START + 75 * MIN);
    // S4-02 Q4-A：時間推進改經 GameEngine，跨本地午夜（00:05）後依 D-B01 單次判定高健康日結獎勵（health 100、mood >= 80）
    expect(recovered.json['lastEvents']).toEqual(
      JSON.parse(
        JSON.stringify([
          ...reference.events,
          {
            type: 'CoinsChanged',
            timestamp: START + 75 * MIN,
            delta: ECONOMY_CONSTANTS.DAILY_HIGH_HEALTH_COINS,
            balance: ECONOMY_CONSTANTS.DAILY_HIGH_HEALTH_COINS,
            reason: 'DAILY_HIGH_HEALTH_REWARD',
          },
        ]),
      ),
    );
  });

  it('回撥分鐘數非法 → 400 INVALID_MINUTES', async () => {
    const r = await start();
    for (const bad of [{ minutes: 0 }, { minutes: 1441 }, { minutes: 1.5 }, { minutes: '60' }]) {
      const res = await call(r, 'POST', '/api/care/rollback', bad);
      expect(res.status).toBe(400);
      expect(res.json['code']).toBe('INVALID_MINUTES');
    }
  });
});

describe('POST /api/care/reset', () => {
  it('重置測試貓於目前注入時鐘，可選擇指定初始需求', async () => {
    const r = await start();
    await call(r, 'POST', '/api/care/advance', { minutes: 1440 });
    r.clock.now = START + 2 * 86_400_000;
    const res = await call(r, 'POST', '/api/care/reset', { hunger: 21, hydration: 50, mood: 40 });
    expect(res.status).toBe(200);
    expect(res.json['clockMs']).toBe(START + 2 * 86_400_000);
    expect(res.json['pet']['needs']).toEqual({ hunger: 21, hydration: 50, mood: 40 });
    expect(res.json['pet']['ageInDays']).toBe(0);
    expect(res.json['lastEvents']).toEqual([]);

    const def = await call(r, 'POST', '/api/care/reset', {});
    expect(def.json['pet']['needs']).toEqual({ hunger: 100, hydration: 100, mood: 100 });
  });

  it('需求值非法 → 400 INVALID_NEED', async () => {
    const r = await start();
    for (const bad of [{ hunger: 101 }, { hydration: -1 }, { mood: '50' }, { hunger: null }]) {
      const res = await call(r, 'POST', '/api/care/reset', bad);
      expect(res.status).toBe(400);
      expect(res.json['code']).toBe('INVALID_NEED');
    }
  });
});

const CARE_POST_ROUTES = ['/api/care/advance', '/api/care/rollback', '/api/care/reset'] as const;

describe('Tab 2 路由沿用本機安全護欄', () => {
  it('415 非 JSON、403 跨來源 Origin、403 非 loopback Host', async () => {
    const r = await start();
    const body = JSON.stringify({ minutes: 15 });
    for (const path of CARE_POST_ROUTES) {
      expect((await rawRequest(r.baseUrl, path, { headers: { 'content-type': 'text/plain' }, body })).status).toBe(415);
      const cross = await rawRequest(r.baseUrl, path, {
        headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
        body,
      });
      expect(cross.status).toBe(403);
      expect(cross.json['code']).toBe('FORBIDDEN_ORIGIN');
      const badHost = await rawRequest(r.baseUrl, path, {
        headers: { host: 'evil.example', 'content-type': 'application/json' },
        body,
      });
      expect(badHost.status).toBe(403);
      expect(badHost.json['code']).toBe('INVALID_HOST');
    }
    const getBadHost = await rawRequest(r.baseUrl, '/api/care/state', { method: 'GET', headers: { host: 'evil.example' } });
    expect(getBadHost.status).toBe(403);
    expect(getBadHost.json['code']).toBe('INVALID_HOST');
    // 同源 Origin 允許
    const sameOrigin = await rawRequest(r.baseUrl, '/api/care/advance', {
      headers: { 'content-type': 'application/json', origin: r.baseUrl },
      body,
    });
    expect(sameOrigin.status).toBe(200);
  });

  it('405：方法不符並回傳 Allow 標頭', async () => {
    const r = await start();
    const cases: [string, string, string][] = [
      ['/api/care/state', 'POST', 'GET'],
      ['/api/care/advance', 'GET', 'POST'],
      ['/api/care/rollback', 'PUT', 'POST'],
      ['/api/care/reset', 'DELETE', 'POST'],
    ];
    for (const [path, method, allow] of cases) {
      const response = await inProcessFetch(`${r.baseUrl}${path}`, { method });
      expect(response.status).toBe(405);
      expect(response.headers.get('allow')).toBe(allow);
    }
  });

  it('請求欄位只讀自身屬性：Object.prototype 汙染不得冒充 minutes／hunger', async () => {
    const r = await start();
    const original = Object.getOwnPropertyDescriptor(Object.prototype, 'minutes');
    try {
      Object.defineProperty(Object.prototype, 'minutes', { value: 15, configurable: true, writable: true });
      const res = await call(r, 'POST', '/api/care/advance', {});
      expect(res.status).toBe(400);
      expect(res.json['code']).toBe('INVALID_MINUTES');
    } finally {
      if (original === undefined) delete (Object.prototype as Record<string, unknown>)['minutes'];
      else Object.defineProperty(Object.prototype, 'minutes', original);
    }
    expect(Object.hasOwn(Object.prototype, 'minutes')).toBe(false);
    const proto = await call(r, 'POST', '/api/care/advance', '{"__proto__":{"minutes":15}}');
    expect(proto.status).toBe(400);
    expect(proto.json['code']).toBe('INVALID_MINUTES');
    const resetProto = await call(r, 'POST', '/api/care/reset', '{"__proto__":{"hunger":5}}');
    expect(resetProto.status).toBe(200);
    expect(resetProto.json['pet']['needs']['hunger']).toBe(100);
  });

  it('請求體超過上限 → 400 PAYLOAD_TOO_LARGE；非物件 JSON → 400', async () => {
    const r = await start();
    const big = await call(r, 'POST', '/api/care/advance', JSON.stringify({ minutes: 15, pad: 'x'.repeat(20 * 1024) }));
    expect(big.status).toBe(400);
    expect(big.json['code']).toBe('PAYLOAD_TOO_LARGE');
    const arr = await call(r, 'POST', '/api/care/advance', '[15]');
    expect(arr.json['code']).toBe('INVALID_BODY');
  });

  it('500：未預期錯誤不外洩細節', async () => {
    const logged: unknown[] = [];
    const r = await start({
      timezoneOffsetMinutes: () => {
        throw new Error('secret-care-detail');
      },
      logError: (_m, e) => logged.push(e),
    });
    for (const [method, path, body] of [
      ['GET', '/api/care/state', undefined],
      ['POST', '/api/care/advance', { minutes: 15 }],
    ] as const) {
      const res = await call(r, method, path, body);
      expect(res.status).toBe(500);
      expect(res.json['code']).toBe('INTERNAL_ERROR');
      expect(res.text).not.toContain('secret-care-detail');
    }
    expect(logged).toHaveLength(2);
  });

  it('注入時區為非法值時由 game-core TimeEngineError 轉為 400（不外洩為 500）', async () => {
    const r = await start({ timezoneOffsetMinutes: () => 5000 });
    const res = await call(r, 'GET', '/api/care/state');
    expect(res.status).toBe(400);
    expect(res.json['code']).toBe('INVALID_TIMEZONE_OFFSET');
  });
});
