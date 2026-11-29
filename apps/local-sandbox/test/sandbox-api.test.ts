/**
 * SHINUAN-S1-03 local-sandbox HTTP API 路由測試（S1-03 設計 §4.6；派工包 AC5）。
 *
 * 涵蓋：`GET /`、`GET /api/status`、`GET /api/breeds`、`POST /api/genetics/roll`、
 * `POST /api/genetics/simulate`，以及 400／404／405 錯誤路徑。
 * 以 127.0.0.1 隨機埠啟動真實 node:http 伺服器，經 fetch 呼叫，驗證 API 僅轉發 GeneticsEngine 結果。
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { BREED_IDS } from '@shinuan/contracts';
import { BUILT_IN_DEFAULT_CONFIG } from '@shinuan/config-loader';
import { GENETICS_VERSION, GeneticsEngine, PRNG_ALGORITHM_VERSION } from '@shinuan/game-core';
import { MAX_BODY_BYTES, PRD_VERSION, SIMULATE_MAX_COUNT, createSandboxHandler } from '../src/api';

const FIXED_NOW = 1_700_000_000_000;
const config = BUILT_IN_DEFAULT_CONFIG;

let server: Server;
let baseUrl: string;

beforeAll(async () => {
  server = createServer(createSandboxHandler({ config, configSource: 'content', now: () => FIXED_NOW }));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
});

function postJson(path: string, body: unknown): Promise<Response> {
  return fetch(`${baseUrl}${path}`, {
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
    const response = await fetch(`${baseUrl}/`);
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
    const response = await fetch(`${baseUrl}/?tab=genetics`);
    expect(response.status).toBe(200);
  });
});

describe('GET /api/status', () => {
  it('回傳健康狀態、設定來源與版本三元組', async () => {
    const response = await fetch(`${baseUrl}/api/status`);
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
    const response = await fetch(`${baseUrl}/api/breeds`);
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
    await expectError(await fetch(`${baseUrl}/api/unknown`), 404, 'NOT_FOUND');
    await expectError(await postJson('/api/genetics', {}), 404, 'NOT_FOUND');
    await expectError(await fetch(`${baseUrl}/constructor`), 404, 'NOT_FOUND');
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
      const response = await fetch(`${baseUrl}${path}`, { method });
      await expectError(response, 405, 'METHOD_NOT_ALLOWED');
      expect(response.headers.get('allow')).toBe(allow);
    }
  });
});
