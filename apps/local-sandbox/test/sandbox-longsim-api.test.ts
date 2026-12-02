/**
 * SHINUAN-S4-03 local-sandbox Tab 4「長時模擬趨勢曲線」HTTP API 路由測試（派工包 §2 第 3 點、AC4）。
 *
 * 沿用 `support/in-process-http.ts` 程序內傳輸層（不監聽真實埠；與既有 Tab 1～4 API 測試一致）。
 * 涵蓋：看板 Tab 4 曲線區塊標記與純原生 SVG（零外部圖表套件、前端零規則計算、禁 innerHTML）、
 * `GET /api/longsim/scenarios`、`POST /api/longsim/run` 60 天 TC-09 五情境與 365 天隨機玩家之取樣序列
 * （照護前後關鍵點與 TC-09 PO 2026-12-02 勘誤基準一致、全程有限值與值域、確定性重跑）、
 * 與 Tab 4 行為工作階段隔離，以及輸入驗證與本機安全護欄（400／403／405／415）。
 */
import { afterEach, describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '@shinuan/config-loader';
import { createSandboxHandler, type SandboxHandlerOptions } from '../src/api';
import { LONG_SIM_SCENARIOS, runLongSimulation } from '../src/long-sim';
import { inProcessFetch, inProcessHttpRequest, startInProcessServer } from './support/in-process-http';

const CONFIG = BUILT_IN_DEFAULT_CONFIG;
const TZ = 480;
/** 2026-12-01 12:00（台北 UTC+8）。 */
const START = Date.UTC(2026, 11, 1, 4, 0, 0);

interface Running {
  readonly baseUrl: string;
  close(): Promise<void>;
}

const running: Running[] = [];

async function start(overrides: Partial<SandboxHandlerOptions> = {}): Promise<Running> {
  const server = startInProcessServer(
    createSandboxHandler({
      config: CONFIG,
      configSource: 'content',
      now: () => START,
      timezoneOffsetMinutes: () => TZ,
      logError: () => undefined,
      ...overrides,
    }),
  );
  const instance: Running = { baseUrl: server.baseUrl, close: () => server.close() };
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
  return { status: response.status, json: JSON.parse(text) as Record<string, any> };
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

interface Sample {
  hour: number;
  hunger: number;
  hydration: number;
  mood: number;
  health: number;
  recoveryState: string;
  isCarePaused: boolean;
  kind: 'tick' | 'care-pre' | 'care-post';
}

function expectWellFormed(samples: readonly Sample[], totalHours: number): void {
  expect(samples.length).toBeGreaterThan(0);
  expect(samples[0]!.hour).toBe(0);
  expect(samples[samples.length - 1]!.hour).toBe(totalHours);
  for (let i = 0; i < samples.length; i += 1) {
    const s = samples[i]!;
    for (const v of [s.hunger, s.hydration, s.mood, s.health]) expect(Number.isFinite(v)).toBe(true);
    for (const v of [s.hunger, s.hydration, s.mood]) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(100);
    }
    expect(s.health).toBeGreaterThanOrEqual(10);
    expect(s.health).toBeLessThanOrEqual(100);
    if (i > 0) expect(s.hour).toBeGreaterThanOrEqual(samples[i - 1]!.hour);
  }
}

const at = (samples: readonly Sample[], hour: number, kind: Sample['kind']) => samples.find((s) => s.hour === hour && s.kind === kind);

function expectNoLegacySummaryFields(d: Record<string, any>): void {
  expect(d['summary']).not.toHaveProperty('firstFullHealthHour');
  expect(d['summary']).not.toHaveProperty('careLogins');
}

describe('GET / 看板 Tab 4 長時模擬趨勢曲線區塊', () => {
  it('含 6 個一鍵模擬按鈕、純原生 SVG 畫布與 /api/longsim/run；保留 Tab 1～4 既有分頁；零外部圖表套件、前端零規則計算、禁 innerHTML', async () => {
    const r = await start();
    const html = await (await inProcessFetch(`${r.baseUrl}/`)).text();
    for (const marker of [
      'id="tab-behavior"',
      'id="ls-chart"',
      '<svg id="ls-chart"',
      'id="ls-summary"',
      '/api/longsim/run',
      'createElementNS',
      'polyline',
      ...LONG_SIM_SCENARIOS.map((id) => `data-ls-scenario="${id}"`),
      'id="tab-genetics"',
      'id="tab-care"',
      'id="tab-shop"',
      'id="bh-poke4-btn"',
      'id="tab-status"',
    ]) {
      expect(html, marker).toContain(marker);
    }
    for (const forbidden of [
      'innerHTML',
      'Math.random',
      '<script src',
      'cdn.',
      'chart.js',
      'Chart(',
      'd3.',
      '1.25',
      '0.375',
      '73.6',
      '-0.05',
      '-0.1',
      '* 0.3',
      'getTimezoneOffset',
      'getUTCHours',
    ]) {
      expect(html, forbidden).not.toContain(forbidden);
    }
  });
});

describe('GET /api/longsim/scenarios', () => {
  it('列出 5 個 60 天 TC-09 情境與 1 個 365 天隨機玩家情境', async () => {
    const r = await start();
    const res = await call(r, 'GET', '/api/longsim/scenarios');
    expect(res.status).toBe(200);
    expect(res.json['ok']).toBe(true);
    const list = res.json['scenarios'] as { id: string; days: number }[];
    expect(list.map((s) => s.id)).toEqual(['A', 'B-1', 'B-2', 'B-3', 'C', 'RANDOM-365']);
    expect(list.map((s) => s.days)).toEqual([60, 60, 60, 60, 60, 365]);
  });
});

describe('POST /api/longsim/run：60 天 TC-09 情境（經 GameEngine；關鍵點對齊 PO 2026-12-02 勘誤基準）', () => {
  it('情境 A：Day 2 起每日 08:00 照護前 74.4 / 74.4 / Mood >= 90、照護後 100 / 100，健康全程 100', async () => {
    const r = await start();
    const res = await call(r, 'POST', '/api/longsim/run', { scenario: 'A' });
    expect(res.status).toBe(200);
    const d = res.json;
    expect(d['ok']).toBe(true);
    expect(d['days']).toBe(60);
    expect(d['totalHours']).toBe(1440);
    const samples = d['samples'] as Sample[];
    expectWellFormed(samples, 1440);
    for (let day = 2; day <= 60; day += 1) {
      const pre = at(samples, (day - 1) * 24, 'care-pre')!;
      expect(pre.hunger).toBeCloseTo(74.4, 9);
      expect(pre.hydration).toBeCloseTo(74.4, 9);
      expect(pre.mood).toBeGreaterThanOrEqual(90);
      const post = at(samples, (day - 1) * 24, 'care-post')!;
      expect([post.hunger, post.hydration]).toEqual([100, 100]);
    }
    expect(samples.every((s) => s.health === 100)).toBe(true);
    expect(d['summary']['scheduledCareEvents']).toBe(120);
    expectNoLegacySummaryFields(d);
    expect(d['summary']['commandsRejected']).toBe(0);
    expect(d['summary']['allFinite']).toBe(true);
  });

  it('子情境 B-1：Day 2～60 08:00 照護前 26.4 / 26.4 / 77.0 / 100', async () => {
    const r = await start();
    const samples = (await call(r, 'POST', '/api/longsim/run', { scenario: 'B-1' })).json['samples'] as Sample[];
    expectWellFormed(samples, 1440);
    for (let day = 2; day <= 60; day += 1) {
      const pre = at(samples, (day - 1) * 24, 'care-pre')!;
      expect(pre.hunger).toBeCloseTo(26.4, 9);
      expect(pre.hydration).toBeCloseTo(26.4, 9);
      expect(pre.mood).toBeCloseTo(77, 9);
      expect(pre.health).toBe(100);
    }
  });

  it('子情境 B-2：Day 1 照護後 RECOVERY_BOOST；Day 2～5 照護前 40.5 / 56.0 / 71.5 / 87.0；Day 5 16:00 滿血（第 104 小時）', async () => {
    const r = await start();
    const d = (await call(r, 'POST', '/api/longsim/run', { scenario: 'B-2' })).json;
    const samples = d['samples'] as Sample[];
    expectWellFormed(samples, 1440);
    expect(at(samples, 0, 'care-post')).toMatchObject({ hunger: 100, hydration: 100, mood: 73, health: 10, recoveryState: 'RECOVERY_BOOST' });
    [40.5, 56.0, 71.5, 87.0].forEach((health, i) => expect(at(samples, (i + 1) * 24, 'care-pre')!.health).toBeCloseTo(health, 9));
    expect(d['summary']['firstObservedFullHealthHour']).toBe(104);
    expectNoLegacySummaryFields(d);
    expect(at(samples, 104, 'tick')).toMatchObject({ health: 100, recoveryState: 'NORMAL' });
    expect(d['summary']['final']['health']).toBe(100);
  });

  it('子情境 B-3：Day 10 08:00 health 98.88；Day 35 起維持 40 安全地板且不進 CRITICAL', async () => {
    const r = await start();
    const d = (await call(r, 'POST', '/api/longsim/run', { scenario: 'B-3' })).json;
    const samples = d['samples'] as Sample[];
    expectWellFormed(samples, 1440);
    expect(at(samples, 9 * 24, 'care-pre')!.health).toBeCloseTo(98.88, 9);
    for (const s of samples.filter((x) => x.hour >= 34 * 24)) expect(s.health).toBeCloseTo(40, 9);
    expect(samples.every((s) => s.recoveryState === 'NORMAL')).toBe(true);
    expect(d['summary']['minHealth']).toBeCloseTo(40, 9);
  });

  it('情境 C：照護後 91 / 96 / 70 / 10 RECOVERY_BOOST（逐筆 Clamp）；Day 3 08:00 照護前 89.2708333…；Day 3 12:00 前未滿血、14:00 已 NORMAL 滿血', async () => {
    const r = await start();
    const d = (await call(r, 'POST', '/api/longsim/run', { scenario: 'C' })).json;
    const samples = d['samples'] as Sample[];
    expectWellFormed(samples, 1440);
    expect(at(samples, 0, 'care-post')).toMatchObject({ hunger: 91, hydration: 96, mood: 70, health: 10, recoveryState: 'RECOVERY_BOOST' });
    expect(at(samples, 12, 'care-pre')!.health).toBeCloseTo(37.1875, 9);
    expect(at(samples, 48, 'care-pre')!.health).toBeCloseTo(89.27083333333333, 9);
    expect(at(samples, 52, 'tick')!.health).toBeLessThan(100);
    expect(at(samples, 54, 'tick')).toMatchObject({ health: 100, recoveryState: 'NORMAL' });
    expect(d['summary']['firstObservedFullHealthHour']).toBe(54);
    expectNoLegacySummaryFields(d);
  });

  it('API 回應與直接呼叫 long-sim 模組（同一 GameEngine 流程）逐欄一致', async () => {
    const r = await start();
    const d = (await call(r, 'POST', '/api/longsim/run', { scenario: 'B-2' })).json;
    const direct = runLongSimulation(CONFIG, 'B-2', TZ);
    expect(d).toEqual(JSON.parse(JSON.stringify({ ok: true, ...direct })));
  });
});

describe('POST /api/longsim/run：365 天固定種子隨機玩家', () => {
  it('365 天全程有限值與值域、含 CarePause 開關，且同種子重跑結果一致', async () => {
    const r = await start();
    const first = (await call(r, 'POST', '/api/longsim/run', { scenario: 'RANDOM-365' })).json;
    expect(first['ok']).toBe(true);
    expect(first['days']).toBe(365);
    const samples = first['samples'] as Sample[];
    expectWellFormed(samples, 365 * 24);
    expect(first['summary']['allFinite']).toBe(true);
    expect(first['summary']['carePauseToggles']).toBeGreaterThan(0);
    expect(first['summary']['scheduledCareEvents']).toBeGreaterThan(0);
    expectNoLegacySummaryFields(first);
    expect(samples.some((s) => s.isCarePaused)).toBe(true);
    expect(first['summary']['final']['coins']).toBeGreaterThanOrEqual(0);
    const second = (await call(r, 'POST', '/api/longsim/run', { scenario: 'RANDOM-365' })).json;
    expect(second).toEqual(first);
  });
});

describe('Tab 4 狀態隔離、輸入驗證與本機安全護欄', () => {
  it('執行長時模擬不改變 Tab 4 行為工作階段狀態', async () => {
    const r = await start();
    const before = await call(r, 'GET', '/api/behavior/state');
    await call(r, 'POST', '/api/longsim/run', { scenario: 'C' });
    const after = await call(r, 'GET', '/api/behavior/state');
    expect(after.json).toEqual(before.json);
  });

  it('非法 scenario 400；GET 打 POST 路由 405；非 JSON 415；跨來源 403；非 loopback Host 403', async () => {
    const r = await start();
    for (const body of [{}, { scenario: 'D' }, { scenario: 365 }, { scenario: 'a' }]) {
      const res = await call(r, 'POST', '/api/longsim/run', body);
      expect(res.status).toBe(400);
      expect(res.json['code']).toBe('INVALID_SCENARIO');
    }
    const proto = await call(r, 'POST', '/api/longsim/run', '{"__proto__":{"scenario":"A"}}');
    expect(proto.status).toBe(400);
    expect((await call(r, 'GET', '/api/longsim/run')).status).toBe(405);
    const text = await rawRequest(r.baseUrl, '/api/longsim/run', { headers: { host: '127.0.0.1', 'content-type': 'text/plain' }, body: '{"scenario":"A"}' });
    expect(text.status).toBe(415);
    const cross = await rawRequest(r.baseUrl, '/api/longsim/run', {
      headers: { host: '127.0.0.1', origin: 'http://evil.example', 'content-type': 'application/json' },
      body: '{"scenario":"A"}',
    });
    expect(cross.status).toBe(403);
    const badHost = await rawRequest(r.baseUrl, '/api/longsim/scenarios', { method: 'GET', headers: { host: 'evil.example' } });
    expect(badHost.status).toBe(403);
  });
});
