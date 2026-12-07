/**
 * SHINUAN-S1-03 local-sandbox HTTP API 路由測試（S1-03 設計 §4.6；派工包 AC5）。
 *
 * 涵蓋：`GET /`、`GET /api/status`、`GET /api/breeds`、`POST /api/genetics/roll`、
 * `POST /api/genetics/simulate`，以及 400／403／404／405／415／500 錯誤路徑與 PR #53 Review B-01／NB-01～NB-03 回歸。
 * 以真實 node:http 伺服器承接 createSandboxHandler，經程序內傳輸層（test/support/in-process-http.ts；
 * SHINUAN-BUG-64 不建立真實 TCP 連線）以 fetch 相容介面呼叫，驗證 API 僅轉發 GeneticsEngine 結果。
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BREED_IDS } from '@shinuan/contracts';
import { BUILT_IN_DEFAULT_CONFIG } from '@shinuan/config-loader';
import { GENETICS_VERSION, GeneticsEngine, PRNG_ALGORITHM_VERSION } from '@shinuan/game-core';
import { INTERNAL_ERROR_MESSAGE, MAX_BODY_BYTES, PRD_VERSION, SIMULATE_MAX_COUNT, createSandboxHandler } from '../src/api';
import { inProcessFetch, inProcessHttpRequest, startInProcessServer, type InProcessServer } from './support/in-process-http';

const FIXED_NOW = 1_700_000_000_000;
const config = BUILT_IN_DEFAULT_CONFIG;

let server: InProcessServer;
let baseUrl: string;

beforeAll(() => {
  server = startInProcessServer(createSandboxHandler({ config, configSource: 'content', now: () => FIXED_NOW }));
  baseUrl = server.baseUrl;
});

afterAll(async () => {
  await server.close();
});

function postJson(path: string, body: unknown): Promise<Response> {
  return inProcessFetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}

async function expectError(response: Response, status: number, code: string): Promise<Record<string, unknown>> {
  expect(response.status).toBe(status);
  expect(response.headers.get('content-type')).toContain('application/json');
  const body = (await response.json()) as Record<string, unknown>;
  expect(body['ok']).toBe(false);
  expect(body['code']).toBe(code);
  expect(typeof body['message']).toBe('string');
  return body;
}

describe('GET /', () => {
  it('回傳 HTML 看板，並只透過 API 取得基因結果', async () => {
    const response = await inProcessFetch(`${baseUrl}/`);
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('text/html');
    const html = await response.text();
    expect(html.toLowerCase()).toContain('<!doctype html>');
    expect(html).toContain('id="tab-genetics"');
    expect(html).toContain('/api/genetics/roll');
    expect(html).toContain('/api/genetics/simulate');
    // 前端零遊戲規則計算：頁面不得自帶 PRNG 或亂數來源。
    expect(html).not.toContain('Math.random');
    expect(html).not.toContain('Math.imul');
    expect(html.toLowerCase()).not.toContain('0x6d2b79f5');
    expect(html.toLowerCase()).not.toContain('0x811c9dc5');
  });

  it('查詢字串不影響路由比對', async () => {
    const response = await inProcessFetch(`${baseUrl}/?tab=genetics`);
    expect(response.status).toBe(200);
  });
});

describe('GET /api/status', () => {
  it('回傳健康狀態、設定來源與版本三元組', async () => {
    const response = await inProcessFetch(`${baseUrl}/api/status`);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toBe('no-store');
    const body = (await response.json()) as Record<string, unknown>;
    expect(body).toMatchObject({
      ok: true,
      healthy: true,
      configSource: 'content',
      prdVersion: PRD_VERSION,
      versions: {
        prngAlgorithmVersion: PRNG_ALGORITHM_VERSION,
        geneticsVersion: GENETICS_VERSION,
        rulesVersion: config.breeds.version,
      },
      breedCount: config.breeds.breeds.length,
      foodCount: config.foodCatalog.items.length,
    });
  });
});

describe('GET /api/breeds', () => {
  it('回傳設定中的全部品種', async () => {
    const response = await inProcessFetch(`${baseUrl}/api/breeds`);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { ok: boolean; version: string; breeds: { id: string }[] };
    expect(body.ok).toBe(true);
    expect(body.version).toBe(config.breeds.version);
    expect(body.breeds).toEqual(JSON.parse(JSON.stringify(config.breeds.breeds)));
    expect(body.breeds.map((b) => b.id).sort()).toEqual([...BREED_IDS].sort());
  });
});

describe('POST /api/genetics/roll', () => {
  const engine = new GeneticsEngine(config);

  it('指定種子：結果與 GeneticsEngine 直接呼叫逐欄一致且可重現', async () => {
    const input = { fatherBreed: 'munchkin', motherBreed: 'exotic', seed: 'test-seed-001' } as const;
    const first = (await (await postJson('/api/genetics/roll', input)).json()) as Record<string, unknown>;
    const second = (await (await postJson('/api/genetics/roll', input)).json()) as Record<string, unknown>;
    const expected = JSON.parse(JSON.stringify(engine.generate(input))) as Record<string, unknown>;

    expect(first['ok']).toBe(true);
    expect(first['seedGenerated']).toBe(false);
    for (const key of ['genetics', 'basePersonality', 'quirks', 'trace'] as const) {
      expect(first[key]).toEqual(expected[key]);
    }
    expect(second).toEqual(first);
    expect(first['annotations']).toEqual({
      rareLayers: expect.any(Array),
      correctedLayers: expect.any(Array),
    });
  });

  it('省略種子或空白種子：由後端以注入時鐘產生並遞增序號', async () => {
    const a = (await (await postJson('/api/genetics/roll', { fatherBreed: 'domestic', motherBreed: 'domestic' })).json()) as {
      ok: boolean;
      seedGenerated: boolean;
      genetics: { seed: string };
    };
    const b = (await (await postJson('/api/genetics/roll', { fatherBreed: 'domestic', motherBreed: 'domestic', seed: '   ' })).json()) as {
      seedGenerated: boolean;
      genetics: { seed: string };
    };
    expect(a.ok).toBe(true);
    expect(a.seedGenerated).toBe(true);
    expect(b.seedGenerated).toBe(true);
    expect(a.genetics.seed).toMatch(new RegExp(`^blindbox-${FIXED_NOW}-\\d+$`));
    expect(b.genetics.seed).toMatch(new RegExp(`^blindbox-${FIXED_NOW}-\\d+$`));
    expect(a.genetics.seed).not.toBe(b.genetics.seed);
  });

  it('400：非法 JSON／非物件／非法品種／非法種子／超大請求體', async () => {
    await expectError(await postJson('/api/genetics/roll', '{not json'), 400, 'INVALID_JSON');
    await expectError(await postJson('/api/genetics/roll', [1, 2]), 400, 'INVALID_BODY');
    await expectError(await postJson('/api/genetics/roll', 'null'), 400, 'INVALID_BODY');
    await expectError(
      await postJson('/api/genetics/roll', { fatherBreed: 'tiger', motherBreed: 'domestic', seed: 'x' }),
      400,
      'INVALID_BREED',
    );
    await expectError(await postJson('/api/genetics/roll', { fatherBreed: 'domestic', seed: 'x' }), 400, 'INVALID_BREED');
    await expectError(
      await postJson('/api/genetics/roll', { fatherBreed: 'domestic', motherBreed: 'domestic', seed: 123 }),
      400,
      'INVALID_SEED',
    );
    await expectError(
      await postJson('/api/genetics/roll', { fatherBreed: 'domestic', motherBreed: 'domestic', seed: 'x'.repeat(257) }),
      400,
      'INVALID_SEED',
    );
    await expectError(
      await postJson('/api/genetics/roll', { fatherBreed: 'domestic', motherBreed: 'domestic', seed: 'x'.repeat(MAX_BODY_BYTES) }),
      400,
      'PAYLOAD_TOO_LARGE',
    );
  });
});

describe('POST /api/genetics/simulate', () => {
  it('預設 1,000 隻，種子 seed_0001 ~ seed_1000，各圖層計數總和等於樣本數', async () => {
    const response = await postJson('/api/genetics/simulate', { fatherBreed: 'munchkin', motherBreed: 'munchkin' });
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      count: number;
      firstSeed: string;
      lastSeed: string;
      layers: Record<string, { trait: string; count: number }[]>;
      quirkCountDistribution: Record<'0' | '1' | '2', { count: number }>;
    };
    expect(body.ok).toBe(true);
    expect(body.count).toBe(1000);
    expect(body.firstSeed).toBe('seed_0001');
    expect(body.lastSeed).toBe('seed_1000');
    for (const entries of Object.values(body.layers)) {
      expect(entries.reduce((sum, e) => sum + e.count, 0)).toBe(1000);
    }
    const q = body.quirkCountDistribution;
    expect(q['0'].count + q['1'].count + q['2'].count).toBe(1000);
  });

  it('自訂 count 與 seedPrefix：與 GeneticsEngine 逐筆生成結果一致', async () => {
    const engine = new GeneticsEngine(config);
    const body = (await (
      await postJson('/api/genetics/simulate', { fatherBreed: 'domestic', motherBreed: 'maine_coon', count: 20, seedPrefix: 'qa_' })
    ).json()) as { count: number; firstSeed: string; lastSeed: string; layers: Record<string, { trait: string; count: number }[]> };
    expect(body.count).toBe(20);
    expect(body.firstSeed).toBe('qa_0001');
    expect(body.lastSeed).toBe('qa_0020');

    const headCounts = new Map<string, number>();
    for (let i = 1; i <= 20; i += 1) {
      const r = engine.generate({ fatherBreed: 'domestic', motherBreed: 'maine_coon', seed: `qa_${String(i).padStart(4, '0')}` });
      headCounts.set(r.genetics.appearance.head, (headCounts.get(r.genetics.appearance.head) ?? 0) + 1);
    }
    for (const e of body.layers['head'] ?? []) {
      expect(e.count).toBe(headCounts.get(e.trait) ?? 0);
    }
  });

  it('400：非法 count／seedPrefix／品種', async () => {
    const base = { fatherBreed: 'domestic', motherBreed: 'domestic' };
    for (const count of [0, -1, 1.5, '10', SIMULATE_MAX_COUNT + 1]) {
      await expectError(await postJson('/api/genetics/simulate', { ...base, count }), 400, 'INVALID_COUNT');
    }
    await expectError(await postJson('/api/genetics/simulate', { ...base, seedPrefix: 7 }), 400, 'INVALID_SEED_PREFIX');
    await expectError(
      await postJson('/api/genetics/simulate', { ...base, seedPrefix: 'p'.repeat(65) }),
      400,
      'INVALID_SEED_PREFIX',
    );
    await expectError(await postJson('/api/genetics/simulate', { fatherBreed: 'domestic', motherBreed: 'lion' }), 400, 'INVALID_BREED');
    await expectError(await postJson('/api/genetics/simulate', 'oops'), 400, 'INVALID_JSON');
  });
});

describe('404 / 405', () => {
  it('404：未知路徑', async () => {
    await expectError(await inProcessFetch(`${baseUrl}/api/unknown`), 404, 'NOT_FOUND');
    await expectError(await postJson('/api/genetics', {}), 404, 'NOT_FOUND');
    await expectError(await inProcessFetch(`${baseUrl}/constructor`), 404, 'NOT_FOUND');
  });

  it('405：方法不符並回傳 Allow 標頭', async () => {
    const cases: [string, string, string][] = [
      ['/', 'POST', 'GET'],
      ['/api/status', 'DELETE', 'GET'],
      ['/api/breeds', 'PUT', 'GET'],
      ['/api/genetics/roll', 'GET', 'POST'],
      ['/api/genetics/simulate', 'GET', 'POST'],
    ];
    for (const [path, method, allow] of cases) {
      const response = await inProcessFetch(`${baseUrl}${path}`, { method });
      await expectError(response, 405, 'METHOD_NOT_ALLOWED');
      expect(response.headers.get('allow')).toBe(allow);
    }
  });
});

// ---------------------------------------------------------------------------
// PR #53 Review 回歸（B-01、NB-01、NB-02、NB-03）
// ---------------------------------------------------------------------------

/** 以 node:http 用戶端（經程序內傳輸層，不建立真實 TCP 連線）發送可自訂 Host／Origin／Content-Type 之原始請求。 */
function rawRequest(
  path: string,
  options: { method?: string; headers?: Record<string, string>; body?: string; base?: string } = {},
): Promise<{ status: number; json: Record<string, unknown> }> {
  const url = new URL(path, options.base ?? baseUrl);
  return new Promise((resolve, reject) => {
    const req = inProcessHttpRequest(
      { hostname: url.hostname, port: url.port, path: url.pathname, method: options.method ?? 'POST', headers: options.headers ?? {} },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode ?? 0, json: JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown> });
          } catch (error) {
            reject(error);
          }
        });
      },
    );
    req.on('error', reject);
    if (options.body !== undefined) req.write(options.body);
    req.end();
  });
}

const VALID_ROLL = JSON.stringify({ fatherBreed: 'domestic', motherBreed: 'munchkin', seed: 'review-seed' });

describe('B-01：請求欄位只讀自身屬性', () => {
  async function withPollution<T>(key: string, value: unknown, run: () => Promise<T>): Promise<T> {
    const original = Object.getOwnPropertyDescriptor(Object.prototype, key);
    try {
      Object.defineProperty(Object.prototype, key, { value, enumerable: true, configurable: true, writable: true });
      return await run();
    } finally {
      if (original === undefined) delete (Object.prototype as Record<string, unknown>)[key];
      else Object.defineProperty(Object.prototype, key, original);
      expect(Object.getOwnPropertyDescriptor(Object.prototype, key)).toEqual(original);
    }
  }

  it.each([
    ['/api/genetics/roll', 'fatherBreed', 'domestic', { motherBreed: 'domestic', seed: 'x' }],
    ['/api/genetics/roll', 'motherBreed', 'domestic', { fatherBreed: 'domestic', seed: 'x' }],
    ['/api/genetics/simulate', 'motherBreed', 'munchkin', { fatherBreed: 'munchkin', count: 5 }],
  ] as const)('%s：缺 own %s，Object.prototype 汙染下仍回 400 INVALID_BREED', async (path, key, value, body) => {
    const response = await withPollution(key, value, () => postJson(path, body));
    await expectError(response, 400, 'INVALID_BREED');
  });

  it('Object.prototype.seed／count 汙染不影響省略欄位之預設行為', async () => {
    const roll = await withPollution('seed', 'polluted-seed', async () => {
      const r = await postJson('/api/genetics/roll', { fatherBreed: 'domestic', motherBreed: 'domestic' });
      return (await r.json()) as { seedGenerated: boolean; genetics: { seed: string } };
    });
    expect(roll.seedGenerated).toBe(true);
    expect(roll.genetics.seed).not.toBe('polluted-seed');
    const sim = await withPollution('count', 3, async () => {
      const r = await postJson('/api/genetics/simulate', { fatherBreed: 'domestic', motherBreed: 'domestic', seedPrefix: 'own_' });
      return (await r.json()) as { count: number };
    });
    expect(sim.count).toBe(1000);
  });

  it('JSON 內 "__proto__" 鍵不得汙染原型，亦不得冒充必填欄位', async () => {
    const response = await postJson('/api/genetics/roll', '{"__proto__":{"fatherBreed":"domestic"},"motherBreed":"domestic","seed":"x"}');
    await expectError(response, 400, 'INVALID_BREED');
    expect(Object.hasOwn(Object.prototype, 'fatherBreed')).toBe(false);
  });
});

describe('NB-01：本機邊界（Content-Type／Origin／Host）', () => {
  it.each([
    ['text/plain', 'text/plain'],
    ['form', 'application/x-www-form-urlencoded'],
    ['multipart', 'multipart/form-data; boundary=x'],
    ['charset latin1', 'application/json; charset=latin1'],
    ['look-alike', 'application/jsonp'],
  ])('POST Content-Type %s → 415 UNSUPPORTED_MEDIA_TYPE', async (_n, contentType) => {
    for (const path of ['/api/genetics/roll', '/api/genetics/simulate']) {
      const r = await rawRequest(path, { headers: { 'content-type': contentType }, body: VALID_ROLL });
      expect(r.status).toBe(415);
      expect(r.json).toMatchObject({ ok: false, code: 'UNSUPPORTED_MEDIA_TYPE' });
    }
  });

  it('POST 未帶 Content-Type → 415', async () => {
    const r = await rawRequest('/api/genetics/roll', { body: VALID_ROLL });
    expect(r.status).toBe(415);
  });

  it('POST application/json; charset=UTF-8（大小寫不拘）→ 200', async () => {
    const r = await rawRequest('/api/genetics/roll', { headers: { 'content-type': 'Application/JSON; charset=UTF-8' }, body: VALID_ROLL });
    expect(r.status).toBe(200);
    expect(r.json['ok']).toBe(true);
  });

  it.each([
    ['charset 等號前後空白', 'application/json; charset = latin1'],
    ['charset 等號前空白', 'application/json; charset =latin1'],
    ['CHARSET 大寫名稱', 'application/json; CHARSET=latin1'],
    ['重複 charset（合法在前）', 'application/json; charset=utf-8; charset=latin1'],
    ['重複 charset（合法在後）', 'application/json; charset=latin1; charset=utf-8'],
    ['charset 空值', 'application/json; charset='],
    ['charset 空引號', 'application/json; charset=""'],
  ])('POST Content-Type charset 繞過變形 %s → 415 UNSUPPORTED_MEDIA_TYPE（Issue #153）', async (_n, contentType) => {
    const r = await rawRequest('/api/genetics/roll', { headers: { 'content-type': contentType }, body: VALID_ROLL });
    expect(r.status).toBe(415);
    expect(r.json).toMatchObject({ ok: false, code: 'UNSUPPORTED_MEDIA_TYPE' });
  });

  it.each([
    ['charset 空白變形但值合法', 'application/json; charset = utf-8'],
    ['重複但都合法', 'application/json; charset=utf-8; charset=UTF-8'],
    ['引號包覆', 'application/json; charset="utf-8"'],
  ])('POST Content-Type charset 合法變形 %s → 200（Issue #153）', async (_n, contentType) => {
    const r = await rawRequest('/api/genetics/roll', { headers: { 'content-type': contentType }, body: VALID_ROLL });
    expect(r.status).toBe(200);
    expect(r.json['ok']).toBe(true);
  });

  it.each([
    ['前引號未成對', 'application/json; charset="utf-8'],
    ['後引號未成對', 'application/json; charset=utf-8"'],
    ['charset 無等號', 'application/json; charset'],
    ['合法 charset 後接無等號 charset', 'application/json; charset=utf-8; charset'],
  ])('POST Content-Type charset 第 2 輪邊界 %s → 415 UNSUPPORTED_MEDIA_TYPE（Issue #153）', async (_n, contentType) => {
    const r = await rawRequest('/api/genetics/roll', { headers: { 'content-type': contentType }, body: VALID_ROLL });
    expect(r.status).toBe(415);
    expect(r.json).toMatchObject({ ok: false, code: 'UNSUPPORTED_MEDIA_TYPE' });
  });

  it.each([
    ['引號內前後空白', 'application/json; charset=" utf-8 "'],
    ['引號內尾端空白', 'application/json; charset="utf-8 "'],
    ['大寫無等號加尾端空白', 'application/json; CHARSET '],
  ])('POST Content-Type charset 第 3 輪邊界 %s → 415 UNSUPPORTED_MEDIA_TYPE（Issue #153）', async (_n, contentType) => {
    const r = await rawRequest('/api/genetics/roll', { headers: { 'content-type': contentType }, body: VALID_ROLL });
    expect(r.status).toBe(415);
    expect(r.json).toMatchObject({ ok: false, code: 'UNSUPPORTED_MEDIA_TYPE' });
  });

  it('POST 跨來源 Origin → 403 FORBIDDEN_ORIGIN；同源 Origin → 200', async () => {
    const headers = { 'content-type': 'application/json' };
    for (const origin of ['https://evil.example', 'http://localhost.evil.example', 'null', baseUrl.replace('http:', 'https:')]) {
      const r = await rawRequest('/api/genetics/simulate', { headers: { ...headers, origin }, body: VALID_ROLL });
      expect(r.status).toBe(403);
      expect(r.json).toMatchObject({ ok: false, code: 'FORBIDDEN_ORIGIN' });
    }
    const same = await rawRequest('/api/genetics/roll', { headers: { ...headers, origin: baseUrl }, body: VALID_ROLL });
    expect(same.status).toBe(200);
  });

  it('非 loopback Host（DNS rebinding）→ 各路由 403 INVALID_HOST', async () => {
    for (const [path, method] of [['/', 'GET'], ['/api/status', 'GET'], ['/api/genetics/roll', 'POST']] as const) {
      const r = await rawRequest(path, {
        method,
        headers: { host: 'evil.example:5174', 'content-type': 'application/json' },
        ...(method === 'POST' ? { body: VALID_ROLL } : {}),
      });
      expect(r.status).toBe(403);
      expect(r.json).toMatchObject({ ok: false, code: 'INVALID_HOST' });
    }
  });

  it('localhost Host 與同源 Origin → 允許', async () => {
    const port = new URL(baseUrl).port;
    const r = await rawRequest('/api/genetics/roll', {
      headers: { host: `localhost:${port}`, origin: `http://localhost:${port}`, 'content-type': 'application/json' },
      body: VALID_ROLL,
    });
    expect(r.status).toBe(200);
  });
});

describe('NB-02：500 不外洩內部例外訊息', () => {
  it('未預期錯誤回傳通用訊息，細節只寫入本機 log', async () => {
    const logged: unknown[] = [];
    const secret = 'secret-detail C:\\internal\\path';
    const failing = startInProcessServer(
      createSandboxHandler({
        config,
        configSource: 'content',
        now: () => {
          throw new Error(secret);
        },
        logError: (_message, error) => logged.push(error),
      }),
    );
    try {
      const r = await rawRequest('/api/genetics/roll', {
        base: failing.baseUrl,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ fatherBreed: 'domestic', motherBreed: 'domestic' }),
      });
      expect(r.status).toBe(500);
      expect(r.json).toEqual({ ok: false, code: 'INTERNAL_ERROR', message: INTERNAL_ERROR_MESSAGE });
      expect(JSON.stringify(r.json)).not.toContain('secret-detail');
      expect(logged).toHaveLength(1);
      expect((logged[0] as Error).message).toBe(secret);
    } finally {
      await failing.close();
    }
  });
});

describe('NB-03：現行 PRD 版本', () => {
  it('/api/status 與看板顯示現行 Master PRD v2.1.31', async () => {
    expect(PRD_VERSION).toBe('v2.1.31');
    const status = (await (await inProcessFetch(`${baseUrl}/api/status`)).json()) as { prdVersion: string };
    expect(status.prdVersion).toBe('v2.1.31');
    expect(await (await inProcessFetch(`${baseUrl}/`)).text()).toContain('PRD v2.1.31');
  });
});
