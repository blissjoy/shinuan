/**
 * SHINUAN-S1-04 local-sandbox Tab 1「皮克敏式選爸媽 → 一胎 3～5 隻領養」HTTP API 路由測試
 * （S1-04 設計 §5；派工包 §2.2 第 4 點、AC5）。
 *
 * 涵蓋：`GET /api/preset-parents`、`POST /api/pairing/preview`、`GET /api/litter/state`、`POST /api/litter/generate`、
 * `POST /api/litter/adopt`、`POST /api/litter/reset`，R1 每日 3 胎／防重入／放棄確認／跨日／回撥、帳號名額、
 * 預覽遮罩，以及沿用 PR #53 之本機安全護欄（403／415／405／原型汙染）。
 * 每組測試以注入時鐘與時區啟動獨立 127.0.0.1 伺服器，驗證 API 只轉發 game-core 結果（前端零遊戲規則計算）。
 */
import { createServer, request as httpRequest, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import type { ValidatedGameConfig } from '@shinuan/contracts';
import { BUILT_IN_DEFAULT_CONFIG, BUILT_IN_DEFAULT_PRESET_PARENTS } from '@shinuan/config-loader';
import {
  DAILY_FREE_LITTER_LIMIT,
  calculatePairingPreviewProbability,
  generateKittenFromParents,
  generateLitterFromParents,
  resolveCoatPhenotype,
} from '@shinuan/game-core';
import { createSandboxHandler, type SandboxHandlerOptions } from '../src/api';

const CONFIG: ValidatedGameConfig = { ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS };
const PARENTS = BUILT_IN_DEFAULT_PRESET_PARENTS.parents;
const FATHER = PARENTS.find((p) => p.gender === 'male')!;
const MOTHER = PARENTS.find((p) => p.gender === 'female')!;
const DAY_MS = 86_400_000;
/** 2026-11-29 12:00（台北 UTC+8）。 */
const START = Date.UTC(2026, 10, 29, 4, 0, 0);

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
      timezoneOffsetMinutes: () => 480,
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

const pair = { fatherParentId: FATHER.parentId, motherParentId: MOTHER.parentId };

describe('GET / 看板含 S1-04 子分頁且前端零遊戲規則', () => {
  it('同時保留品種級子分頁並新增皮克敏式選爸媽子分頁', async () => {
    const r = await start();
    const html = await (await fetch(`${r.baseUrl}/`)).text();
    for (const marker of [
      'id="tab-genetics"',
      'id="sub-litter"',
      'id="sub-breed"',
      '/api/genetics/roll',
      '/api/genetics/simulate',
      '/api/preset-parents',
      '/api/pairing/preview',
      '/api/litter/generate',
      '/api/litter/adopt',
      '測試無上限開關',
      '此胎貓咪將由其他玩家領養，確定要放棄這一胎嗎？',
      '若此次放棄多領養，其餘兄弟姊妹將被其他玩家領養',
      '✨ 似乎藏著隱藏小怪癖',
    ]) {
      expect(html, marker).toContain(marker);
    }
    expect(html).not.toContain('Math.random');
    expect(html).not.toContain('Math.imul');
    // 前端不含遺傳機率門檻常數
    for (const forbidden of ['0.02', '0.35', '2 / 3', 'irisPigment +']) expect(html).not.toContain(forbidden);
  });
});

describe('GET /api/preset-parents', () => {
  it('回傳設定檔全部父母，毛色由 game-core 自基因型推導', async () => {
    const r = await start();
    const { status, json } = await call(r, 'GET', '/api/preset-parents');
    expect(status).toBe(200);
    expect(json['ok']).toBe(true);
    expect(json['parents']).toHaveLength(PARENTS.length);
    for (const [i, p] of (json['parents'] as Record<string, any>[]).entries()) {
      const source = PARENTS[i]!;
      const phenotype = resolveCoatPhenotype(source.coatGenotype);
      expect(p['parentId']).toBe(source.parentId);
      expect(p['colors']).toEqual({ primaryHex: phenotype.primaryHex, secondaryHex: phenotype.secondaryHex });
      expect(p['coatColorKey']).toBe(phenotype.coatColorKey);
      expect(p['appearanceLayers']).toEqual(source.appearanceLayers);
      expect(Array.isArray(p['geneticsSummaryTags'])).toBe(true);
    }
  });

  it('未載入 presetParents 時新路由一律 503 PRESET_PARENTS_UNAVAILABLE', async () => {
    const r = await start({ config: BUILT_IN_DEFAULT_CONFIG });
    expect((await call(r, 'GET', '/api/preset-parents')).json).toMatchObject({ ok: false, code: 'PRESET_PARENTS_UNAVAILABLE' });
    expect((await call(r, 'GET', '/api/litter/state')).status).toBe(503);
    expect((await call(r, 'POST', '/api/pairing/preview', pair)).status).toBe(503);
    expect((await call(r, 'POST', '/api/litter/generate', pair)).status).toBe(503);
  });
});

describe('POST /api/pairing/preview', () => {
  it('結果與 calculatePairingPreviewProbability 直接呼叫一致（全部合法配對）', async () => {
    const r = await start();
    for (const father of PARENTS.filter((p) => p.gender === 'male')) {
      for (const mother of PARENTS.filter((p) => p.gender === 'female')) {
        const { status, json } = await call(r, 'POST', '/api/pairing/preview', {
          fatherParentId: father.parentId,
          motherParentId: mother.parentId,
        });
        expect(status).toBe(200);
        expect(json['probability']).toEqual(calculatePairingPreviewProbability(father, mother));
      }
    }
  });

  it('400：未知 parentId／性別不符／非字串', async () => {
    const r = await start();
    expect((await call(r, 'POST', '/api/pairing/preview', { ...pair, fatherParentId: 'nope' })).json['code']).toBe('INVALID_PARENT_ID');
    expect((await call(r, 'POST', '/api/pairing/preview', { ...pair, fatherParentId: MOTHER.parentId })).json['code']).toBe(
      'INVALID_PARENT_GENDER',
    );
    expect((await call(r, 'POST', '/api/pairing/preview', { ...pair, motherParentId: 7 })).json['code']).toBe('INVALID_PARENT_ID');
  });
});

describe('一胎 3～5 隻與 R1 每日 3 胎', () => {
  it('完整流程：產胎、防重入、放棄確認、達上限保留第 3 胎、測試無上限開關', async () => {
    const r = await start();
    const initial = await call(r, 'GET', '/api/litter/state');
    expect(initial.json['dailyLitter']).toMatchObject({ limit: DAILY_FREE_LITTER_LIMIT, littersGeneratedToday: 0, localDate: '2026-11-29' });
    expect(initial.json['activePendingLitter']).toBeNull();

    const first = await call(r, 'POST', '/api/litter/generate', { ...pair, litterSeed: 'sandbox-litter-1' });
    expect(first.status).toBe(200);
    expect(first.json['reused']).toBe(false);
    expect(first.json['litter']).toEqual(
      JSON.parse(JSON.stringify(generateLitterFromParents(CONFIG, { father: FATHER, mother: MOTHER, litterSeed: 'sandbox-litter-1' }))),
    );
    expect(first.json['dailyLitter']['littersGeneratedToday']).toBe(1);
    // 預覽遮罩：回應中不得出現 quirks 欄位
    expect(first.text).not.toContain('"quirks"');

    const again = await call(r, 'POST', '/api/litter/generate', { ...pair, litterSeed: 'sandbox-litter-1' });
    expect(again.json['reused']).toBe(true);
    expect(again.json['dailyLitter']['littersGeneratedToday']).toBe(1);

    const blocked = await call(r, 'POST', '/api/litter/generate', { ...pair, litterSeed: 'sandbox-litter-2' });
    expect(blocked.status).toBe(409);
    expect(blocked.json['code']).toBe('PENDING_LITTER_EXISTS');
    expect(blocked.json['activePendingLitter']['litterSeed']).toBe('sandbox-litter-1');

    for (const [seed, expected] of [['sandbox-litter-2', 2], ['sandbox-litter-3', 3]] as const) {
      const ok = await call(r, 'POST', '/api/litter/generate', { ...pair, litterSeed: seed, abandonCurrentLitter: true });
      expect(ok.status).toBe(200);
      expect(ok.json['dailyLitter']['littersGeneratedToday']).toBe(expected);
    }
    const limit = await call(r, 'POST', '/api/litter/generate', { ...pair, litterSeed: 'sandbox-litter-4', abandonCurrentLitter: true });
    expect(limit.status).toBe(409);
    expect(limit.json['code']).toBe('DAILY_LITTER_LIMIT_REACHED');
    expect(limit.json['activePendingLitter']['litterSeed']).toBe('sandbox-litter-3');
    expect(limit.json['dailyLitter']).toMatchObject({ remainingLitters: 0, canGenerateLitter: false, canAbandonPendingLitter: false });

    const unlimited = await call(r, 'POST', '/api/litter/generate', {
      ...pair,
      litterSeed: 'sandbox-litter-5',
      abandonCurrentLitter: true,
      unlimited: true,
    });
    expect(unlimited.status).toBe(200);
    expect(unlimited.json['litter']['litterSeed']).toBe('sandbox-litter-5');
  });

  it('省略 litterSeed 時以注入時鐘產生；非法欄位 400', async () => {
    const r = await start();
    const generated = await call(r, 'POST', '/api/litter/generate', pair);
    expect(generated.json['litter']['litterSeed']).toBe(`litter-${START}-1`);
    expect((await call(r, 'POST', '/api/litter/generate', { ...pair, litterSeed: 5 })).json['code']).toBe('INVALID_SEED');
    expect((await call(r, 'POST', '/api/litter/generate', { ...pair, litterSeed: 'x'.repeat(257) })).json['code']).toBe('INVALID_SEED');
    expect((await call(r, 'POST', '/api/litter/generate', { ...pair, abandonCurrentLitter: 'yes' })).json['code']).toBe('INVALID_FIELD');
    expect((await call(r, 'POST', '/api/litter/generate', { ...pair, unlimited: 1 })).json['code']).toBe('INVALID_FIELD');
  });

  it('跨本地午夜重置胎數；時鐘回撥 409 CLOCK_OR_DATE_ROLLBACK 且不重置', async () => {
    const r = await start();
    await call(r, 'POST', '/api/litter/generate', { ...pair, litterSeed: 'day1-a' });
    r.clock.now = START + DAY_MS;
    const nextDay = await call(r, 'GET', '/api/litter/state');
    expect(nextDay.json['dailyLitter']).toMatchObject({ localDate: '2026-11-30', littersGeneratedToday: 0 });
    const day2 = await call(r, 'POST', '/api/litter/generate', { ...pair, litterSeed: 'day2-a', abandonCurrentLitter: true });
    expect(day2.json['dailyLitter']['littersGeneratedToday']).toBe(1);

    r.clock.now = START; // 回撥一天
    const rollback = await call(r, 'POST', '/api/litter/generate', { ...pair, litterSeed: 'rollback', abandonCurrentLitter: true });
    expect(rollback.status).toBe(409);
    expect(rollback.json['code']).toBe('CLOCK_OR_DATE_ROLLBACK');
    expect(rollback.json['dailyLitter']['rollbackDetected']).toBe(true);
    expect(rollback.json['activePendingLitter']['litterSeed']).toBe('day2-a');
  });
});

describe('POST /api/litter/adopt 與帳號名額', () => {
  it('名額不足 409、成功領養揭露 quirks、清空當胎、重置工作階段', async () => {
    const r = await start();
    const litter = (await call(r, 'POST', '/api/litter/generate', { ...pair, litterSeed: 'adopt-litter' })).json['litter'];
    const ids = (litter['kittens'] as { kittenId: string }[]).map((k) => k.kittenId);

    const tooMany = await call(r, 'POST', '/api/litter/adopt', { kittenIds: ids.slice(0, 2) });
    expect(tooMany.status).toBe(409);
    expect(tooMany.json['code']).toBe('ADOPTION_SLOT_LIMIT_REACHED');

    expect((await call(r, 'POST', '/api/litter/adopt', { kittenIds: ['ghost'] })).json['code']).toBe('INVALID_KITTEN_SELECTION');
    expect((await call(r, 'POST', '/api/litter/adopt', { kittenIds: [] })).json['code']).toBe('INVALID_KITTEN_IDS');
    expect((await call(r, 'POST', '/api/litter/adopt', { kittenIds: 'x' })).json['code']).toBe('INVALID_KITTEN_IDS');

    const adopted = await call(r, 'POST', '/api/litter/adopt', { kittenIds: [ids[0]] });
    expect(adopted.status).toBe(200);
    const expected = generateKittenFromParents(CONFIG, { father: FATHER, mother: MOTHER, seed: ids[0]! });
    expect(adopted.json['adoptedKittens'][0]['quirks']).toEqual(expected.quirks);
    expect(adopted.json['unadoptedSiblingCount']).toBe(ids.length - 1);
    expect(adopted.json['activePendingLitter']).toBeNull();
    expect(adopted.json['accountMeta']['ownedPetIds']).toEqual([ids[0]]);
    expect(adopted.json['slotPolicy']).toMatchObject({ totalAllowedPets: 1, ownedPetCount: 1, remainingSlots: 0 });

    expect((await call(r, 'POST', '/api/litter/adopt', { kittenIds: [ids[1]] })).json['code']).toBe('NO_PENDING_LITTER');

    const reset = await call(r, 'POST', '/api/litter/reset', {});
    expect(reset.json['slotPolicy']).toMatchObject({ ownedPetCount: 0, remainingSlots: 1 });
    expect(reset.json['dailyLitter']['littersGeneratedToday']).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// PR #53 安全護欄沿用於 S1-04 新路由
// ---------------------------------------------------------------------------

function rawRequest(
  base: string,
  path: string,
  options: { method?: string; headers?: Record<string, string>; body?: string } = {},
): Promise<{ status: number; json: Record<string, unknown> }> {
  const url = new URL(path, base);
  return new Promise((resolve, reject) => {
    const req = httpRequest(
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

const NEW_POST_ROUTES = ['/api/pairing/preview', '/api/litter/generate', '/api/litter/adopt', '/api/litter/reset'] as const;

describe('S1-04 新路由沿用本機安全護欄', () => {
  it('415 非 JSON、403 跨來源 Origin、403 非 loopback Host', async () => {
    const r = await start();
    const body = JSON.stringify(pair);
    for (const path of NEW_POST_ROUTES) {
      expect((await rawRequest(r.baseUrl, path, { headers: { 'content-type': 'text/plain' }, body })).status).toBe(415);
      const cross = await rawRequest(r.baseUrl, path, {
        headers: { 'content-type': 'application/json', origin: 'https://evil.example' },
        body,
      });
      expect(cross.status).toBe(403);
      expect(cross.json['code']).toBe('FORBIDDEN_ORIGIN');
    }
    for (const [path, method] of [['/api/preset-parents', 'GET'], ['/api/litter/state', 'GET'], ['/api/litter/generate', 'POST']] as const) {
      const res = await rawRequest(r.baseUrl, path, {
        method,
        headers: { host: 'evil.example', 'content-type': 'application/json' },
        ...(method === 'POST' ? { body } : {}),
      });
      expect(res.status).toBe(403);
      expect(res.json['code']).toBe('INVALID_HOST');
    }
  });

  it('405：方法不符並回傳 Allow 標頭', async () => {
    const r = await start();
    const cases: [string, string, string][] = [
      ['/api/preset-parents', 'POST', 'GET'],
      ['/api/litter/state', 'DELETE', 'GET'],
      ['/api/pairing/preview', 'GET', 'POST'],
      ['/api/litter/generate', 'GET', 'POST'],
      ['/api/litter/adopt', 'PUT', 'POST'],
      ['/api/litter/reset', 'GET', 'POST'],
    ];
    for (const [path, method, allow] of cases) {
      const response = await fetch(`${r.baseUrl}${path}`, { method });
      expect(response.status).toBe(405);
      expect(response.headers.get('allow')).toBe(allow);
    }
  });

  it('請求欄位只讀自身屬性：Object.prototype 汙染不得冒充 fatherParentId／kittenIds', async () => {
    const r = await start();
    const original = Object.getOwnPropertyDescriptor(Object.prototype, 'fatherParentId');
    try {
      Object.defineProperty(Object.prototype, 'fatherParentId', { value: FATHER.parentId, configurable: true, writable: true });
      const res = await call(r, 'POST', '/api/pairing/preview', { motherParentId: MOTHER.parentId });
      expect(res.status).toBe(400);
      expect(res.json['code']).toBe('INVALID_PARENT_ID');
    } finally {
      if (original === undefined) delete (Object.prototype as Record<string, unknown>)['fatherParentId'];
      else Object.defineProperty(Object.prototype, 'fatherParentId', original);
    }
    expect(Object.hasOwn(Object.prototype, 'fatherParentId')).toBe(false);
    const proto = await call(r, 'POST', '/api/litter/adopt', '{"__proto__":{"kittenIds":["x"]}}');
    expect(proto.json['code']).toBe('INVALID_KITTEN_IDS');
  });

  it('500：未預期錯誤不外洩細節', async () => {
    const logged: unknown[] = [];
    const r = await start({
      timezoneOffsetMinutes: () => {
        throw new Error('secret-tz-detail');
      },
      logError: (_m, e) => logged.push(e),
    });
    const res = await call(r, 'GET', '/api/litter/state');
    expect(res.status).toBe(500);
    expect(res.text).not.toContain('secret-tz-detail');
    expect(logged).toHaveLength(1);
  });
});
