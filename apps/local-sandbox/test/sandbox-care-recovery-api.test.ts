/**
 * SHINUAN-S2-02 local-sandbox Tab 2「即時照護與時間模擬器（完整版）」HTTP API 路由測試（派工包 §2 第 3 點、AC5）。
 *
 * 涵蓋：`POST /api/care/drill`（一鍵演練 3 天未登入 → CRITICAL → 2h Boost → 滿血復活）、`POST /api/care/pause`
 * （CarePause 開關）、`POST /api/care/fill`（測試用需求補滿＋即時重評）、`GET /api/care/state` 之 RecoveryState／Boost／
 * lowMoodDuration 面板欄位；結果與直接呼叫 game-core 逐欄一致（前端零規則計算），以及沿用之本機安全護欄
 * （403 Host／Origin、405、415、原型汙染、500 通用錯誤、textContent 防 XSS）。
 */
import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '@shinuan/config-loader';
import type { PetState } from '@shinuan/contracts';
import { advancePetStateTo, evaluateRecoveryState, toggleCarePause } from '@shinuan/game-core';
import { createSandboxHandler, type SandboxHandlerOptions } from '../src/api';
import {
  CARE_DRILL_BOOST_HOURS,
  CARE_DRILL_CARE_INTERVAL_HOURS,
  CARE_DRILL_UNATTENDED_HOURS,
  CARE_FILL_NEEDS,
  createCarePet,
} from '../src/care';

const CONFIG = BUILT_IN_DEFAULT_CONFIG;
const TZ = 480;
const MIN = 60_000;
const HOUR = 3_600_000;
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

const json = (value: unknown) => JSON.parse(JSON.stringify(value));

/** 直接呼叫 game-core 之「需求補滿＋即時重評」參考實作。 */
function referenceFill(pet: PetState, t: number): PetState {
  const advanced = advancePetStateTo(pet, t, TZ).pet;
  return evaluateRecoveryState({ ...advanced, needs: CARE_FILL_NEEDS }, t).pet;
}

describe('GET / 看板 Tab 2 完整版標記與前端零規則計算', () => {
  it('含 RecoveryState 燈號、CarePause 開關、Boost 進度、lowMoodDuration 面板與一鍵演練；保留 Tab 1 與基礎版控制項', async () => {
    const r = await start();
    const html = await (await fetch(`${r.baseUrl}/`)).text();
    for (const marker of [
      'Tab 2：即時照護與時間模擬器（完整版）',
      'id="care-lamp"',
      'id="care-pause-toggle"',
      'id="care-boost"',
      'id="care-lowmood"',
      'id="care-drill-btn"',
      'id="care-drill"',
      'id="care-fill-btn"',
      '/api/care/drill',
      '/api/care/pause',
      '/api/care/fill',
      'data-care-minutes="1440"',
      'id="care-rollback-btn"',
      'id="tab-genetics"',
      'id="sub-litter"',
      'id="sub-breed"',
    ]) {
      expect(html, marker).toContain(marker);
    }
    // 前端不得自帶衰退／扣血／回血速率、門檻比較或時區換算；動態資料不得以 innerHTML 寫入
    for (const forbidden of [
      '1.25',
      '0.375',
      '73.6',
      '-0.05',
      '-0.1',
      'getTimezoneOffset',
      'getUTCHours',
      'Math.random',
      '* 0.3',
      'innerHTML',
    ]) {
      expect(html, forbidden).not.toContain(forbidden);
    }
  });
});

describe('GET /api/care/state 面板欄位', () => {
  it('回傳 recoveryBoost（累計／上限／百分比）、lowMoodDuration 與觸發門檻（由後端提供）', async () => {
    const r = await start();
    const { status, json: body } = await call(r, 'GET', '/api/care/state');
    expect(status).toBe(200);
    expect(body['pet']['recoveryState']).toBe('NORMAL');
    expect(body['pet']['recoveryBoost']).toEqual({ accumulatedHours: 0, maxHours: 2, percent: 0 });
    expect(body['pet']['lowMoodDuration']).toEqual({ below40Hours: 0, below20Hours: 0 });
    expect(body['pet']['lowMoodTriggerHours']).toEqual({ below40Hours: 72, below20Hours: 48 });
  });
});

describe('POST /api/care/drill 一鍵演練', () => {
  it('3 天未登入 → CRITICAL → 2h Boost → 滿血復活；各階段與直接呼叫 game-core 逐欄一致', async () => {
    const r = await start();
    const { status, json: body } = await call(r, 'POST', '/api/care/drill', {});
    expect(status).toBe(200);
    const drill = body['drill'];
    expect(drill['reachedFullRecovery']).toBe(true);
    const stages = drill['stages'] as Record<string, any>[];
    expect(stages.map((s) => s['id']).slice(0, 4)).toEqual(['start', 'unattended', 'rescue-care', 'boost']);
    expect(stages[stages.length - 1]!['id']).toBe('full-recovery');

    // 參考：直接呼叫 game-core
    let t = START;
    let pet = createCarePet(CONFIG, START);
    t += CARE_DRILL_UNATTENDED_HOURS * HOUR;
    pet = advancePetStateTo(pet, t, TZ).pet;
    expect(pet.recoveryState).toBe('CRITICAL');
    expect(stages[1]!['pet']).toMatchObject(json({ needs: pet.needs, health: pet.health, recoveryState: 'CRITICAL' }));
    expect(stages[1]!['events'].map((e: any) => `${e.from}->${e.to}`)).toContain('NORMAL->CRITICAL');

    pet = referenceFill(pet, t);
    expect(pet.recoveryState).toBe('RECOVERY_BOOST');
    expect(stages[2]!['pet']['recoveryState']).toBe('RECOVERY_BOOST');
    expect(stages[2]!['pet']['health']).toBe(pet.health);

    const beforeBoost = pet.health;
    t += CARE_DRILL_BOOST_HOURS * HOUR;
    pet = advancePetStateTo(pet, t, TZ).pet;
    expect(pet.recoveryState).toBe('NATURAL_RECOVERY');
    expect(stages[3]!['pet']).toMatchObject(json({ health: pet.health, recoveryState: 'NATURAL_RECOVERY' }));
    expect(stages[3]!['pet']['recoveryBoost']).toEqual({ accumulatedHours: 2, maxHours: 2, percent: 100 });
    expect(Math.abs(pet.health - (beforeBoost + 20))).toBeLessThan(1e-9);

    let rounds = 0;
    while (!(pet.recoveryState === 'NORMAL' && pet.health === 100)) {
      rounds += 1;
      pet = referenceFill(pet, t);
      t += CARE_DRILL_CARE_INTERVAL_HOURS * HOUR;
      pet = advancePetStateTo(pet, t, TZ).pet;
    }
    expect(drill['careRounds']).toBe(rounds);
    expect(body['clockMs']).toBe(t);
    expect(body['pet']['needs']).toEqual(json(pet.needs));
    expect(body['pet']['health']).toBe(100);
    expect(body['pet']['recoveryState']).toBe('NORMAL');
    expect(body['pet']['recoveryBoost']['accumulatedHours']).toBe(0);
    // 演練後工作階段即為最終狀態
    const state = await call(r, 'GET', '/api/care/state');
    expect(state.json['pet']).toEqual(body['pet']);
  });
});

describe('POST /api/care/pause（CarePause）', () => {
  it('開啟：先補算再凍結；暫停中快轉零補算；解除：lastSimulatedAt = 虛擬時鐘、不補算；與 game-core toggleCarePause 一致', async () => {
    const r = await start();
    await call(r, 'POST', '/api/care/advance', { minutes: 60 });
    const on = await call(r, 'POST', '/api/care/pause', { enabled: true });
    expect(on.status).toBe(200);
    const ref = toggleCarePause(advancePetStateTo(createCarePet(CONFIG, START), START, TZ).pet, true, START + 60 * MIN, TZ);
    expect(on.json['pet']['isCarePaused']).toBe(true);
    expect(on.json['pet']['needs']).toEqual(json(ref.pet.needs));
    expect(on.json['lastEvents'].at(-1)).toEqual({ type: 'CarePauseToggled', timestamp: START + 60 * MIN, enabled: true });

    const frozen = await call(r, 'POST', '/api/care/advance', { minutes: 1440 });
    expect(frozen.json['pet']['needs']).toEqual(on.json['pet']['needs']);
    expect(frozen.json['pet']['lastSimulatedAt']).toBe(START + 60 * MIN);
    expect(frozen.json['lastEvents']).toEqual([]);

    const off = await call(r, 'POST', '/api/care/pause', { enabled: false });
    expect(off.json['pet']['isCarePaused']).toBe(false);
    expect(off.json['pet']['lastSimulatedAt']).toBe(START + (60 + 1440) * MIN);
    expect(off.json['pet']['needs']).toEqual(on.json['pet']['needs']);
    expect(off.json['lastEvents'].at(-1)).toEqual({ type: 'CarePauseToggled', timestamp: START + (60 + 1440) * MIN, enabled: false });
  });

  it('同狀態重複呼叫：無事件、狀態不變；時鐘回撥中：發 ClockRollbackDetected 不改狀態', async () => {
    const r = await start();
    const same = await call(r, 'POST', '/api/care/pause', { enabled: false });
    expect(same.json['lastEvents']).toEqual([]);
    expect(same.json['pet']['isCarePaused']).toBe(false);
    await call(r, 'POST', '/api/care/advance', { minutes: 60 });
    await call(r, 'POST', '/api/care/rollback', { minutes: 120 });
    const back = await call(r, 'POST', '/api/care/pause', { enabled: true });
    expect(back.json['pet']['isCarePaused']).toBe(false);
    expect(back.json['lastEvents'][0]['type']).toBe('ClockRollbackDetected');
  });

  it('enabled 非布林 → 400 INVALID_FIELD', async () => {
    const r = await start();
    for (const bad of [{}, { enabled: 'true' }, { enabled: 1 }, { enabled: null }]) {
      const res = await call(r, 'POST', '/api/care/pause', bad);
      expect(res.status).toBe(400);
      expect(res.json['code']).toBe('INVALID_FIELD');
    }
  });
});

describe('POST /api/care/fill（測試用需求補滿＋即時重評）', () => {
  it('推進至虛擬時鐘後補滿並以 game-core evaluateRecoveryState 重評；時鐘回撥中 → 409 CLOCK_BEHIND', async () => {
    const r = await start();
    await call(r, 'POST', '/api/care/reset', { hunger: 10, hydration: 10, mood: 10 });
    await call(r, 'POST', '/api/care/advance', { minutes: 1440 });
    const filled = await call(r, 'POST', '/api/care/fill', {});
    expect(filled.status).toBe(200);
    const reference = referenceFill(createCarePet(CONFIG, START, { hunger: 10, hydration: 10, mood: 10 }), START + 1440 * MIN);
    expect(filled.json['pet']['needs']).toEqual({ hunger: 100, hydration: 100, mood: 100 });
    expect(filled.json['pet']['health']).toBe(reference.health);
    expect(filled.json['pet']['recoveryState']).toBe(reference.recoveryState);
    expect(filled.json['pet']['lowMoodDuration']).toEqual(json(reference.lowMoodDuration));

    await call(r, 'POST', '/api/care/rollback', { minutes: 60 });
    const behind = await call(r, 'POST', '/api/care/fill', {});
    expect(behind.status).toBe(409);
    expect(behind.json['code']).toBe('CLOCK_BEHIND');
  });
});

const NEW_POST_ROUTES = ['/api/care/drill', '/api/care/pause', '/api/care/fill'] as const;

describe('Tab 2 完整版路由沿用本機安全護欄', () => {
  it('415 非 JSON、403 跨來源 Origin、403 非 loopback Host；同源 Origin 允許', async () => {
    const r = await start();
    const body = JSON.stringify({ enabled: true });
    for (const path of NEW_POST_ROUTES) {
      const ct = await rawRequest(r.baseUrl, path, { headers: { 'content-type': 'text/plain' }, body });
      expect(ct.status).toBe(415);
      expect(ct.json['code']).toBe('UNSUPPORTED_MEDIA_TYPE');
      const cross = await rawRequest(r.baseUrl, path, {
        headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
        body,
      });
      expect(cross.status).toBe(403);
      expect(cross.json['code']).toBe('FORBIDDEN_ORIGIN');
      const badHost = await rawRequest(r.baseUrl, path, { headers: { host: 'evil.example', 'content-type': 'application/json' }, body });
      expect(badHost.status).toBe(403);
      expect(badHost.json['code']).toBe('INVALID_HOST');
      const same = await rawRequest(r.baseUrl, path, { headers: { 'content-type': 'application/json', origin: r.baseUrl }, body });
      expect(same.status).toBe(200);
    }
  });

  it('405：GET 打 POST 路由回傳 Allow: POST', async () => {
    const r = await start();
    for (const path of NEW_POST_ROUTES) {
      const response = await fetch(`${r.baseUrl}${path}`, { method: 'GET' });
      expect(response.status).toBe(405);
      expect(response.headers.get('allow')).toBe('POST');
    }
  });

  it('請求欄位只讀自身屬性：Object.prototype／__proto__ 汙染不得冒充 enabled', async () => {
    const r = await start();
    const original = Object.getOwnPropertyDescriptor(Object.prototype, 'enabled');
    try {
      Object.defineProperty(Object.prototype, 'enabled', { value: true, configurable: true, writable: true });
      const res = await call(r, 'POST', '/api/care/pause', {});
      expect(res.status).toBe(400);
      expect(res.json['code']).toBe('INVALID_FIELD');
    } finally {
      if (original === undefined) delete (Object.prototype as Record<string, unknown>)['enabled'];
      else Object.defineProperty(Object.prototype, 'enabled', original);
    }
    expect(Object.hasOwn(Object.prototype, 'enabled')).toBe(false);
    const proto = await call(r, 'POST', '/api/care/pause', '{"__proto__":{"enabled":true}}');
    expect(proto.status).toBe(400);
    expect(proto.json['code']).toBe('INVALID_FIELD');
  });

  it('500：未預期錯誤不外洩細節（drill／pause／fill）', async () => {
    const logged: unknown[] = [];
    const r = await start({
      timezoneOffsetMinutes: () => {
        throw new Error('secret-recovery-detail');
      },
      logError: (_m, e) => logged.push(e),
    });
    const cases: [string, unknown][] = [
      ['/api/care/drill', {}],
      ['/api/care/pause', { enabled: true }],
      ['/api/care/fill', {}],
    ];
    for (const [path, body] of cases) {
      const res = await call(r, 'POST', path, body);
      expect(res.status).toBe(500);
      expect(res.json['code']).toBe('INTERNAL_ERROR');
      expect(res.text).not.toContain('secret-recovery-detail');
    }
    expect(logged).toHaveLength(3);
  });

  it('注入時區非法時由 game-core TimeEngineError 轉為 400（不外洩為 500）', async () => {
    const r = await start({ timezoneOffsetMinutes: () => 5000 });
    const res = await call(r, 'POST', '/api/care/drill', {});
    expect(res.status).toBe(400);
    expect(res.json['code']).toBe('INVALID_TIMEZONE_OFFSET');
  });
});
