/**
 * SHINUAN-S4-01 local-sandbox Tab 4「行為互動與冷卻驗證」HTTP API 路由測試（派工包 §2 第 4 點、AC4）。
 *
 * 沿用 `support/in-process-http.ts` 程序內傳輸層（不監聽真實埠；與 Tab 1～3 API 測試一致）。
 * 涵蓋：`GET /api/behavior/state`（唯讀 PetViewModel 嚴格不含 interruptible／cooldownMs、四維度人格面板）、
 * 連戳 4 下觸發背對生氣＋15 秒冷卻倒數、冷卻中摸頭不給心情／積分且不寫入記憶、冷卻結束恢復獎勵、
 * eat 跨 23:00 不中斷後回歸睡眠、Priority 100／60 情境、Landing、結果與直接呼叫 game-core（經 behavior.ts）一致、
 * Tab 4 與 Tab 3 狀態隔離、輸入驗證與本機安全護欄（400／403／405／415），以及前端零規則計算與禁 innerHTML。
 */
import { afterEach, describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '@shinuan/config-loader';
import { createSandboxHandler, type SandboxHandlerOptions } from '../src/api';
import { createBehaviorSession, describeBehaviorSession, stimulateBehavior } from '../src/behavior';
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

async function pokeTimes(r: Running, n: number) {
  let last = await call(r, 'POST', '/api/behavior/poke', {});
  for (let i = 1; i < n; i += 1) last = await call(r, 'POST', '/api/behavior/poke', {});
  return last;
}

describe('GET / 看板 Tab 4 標記與前端零規則計算', () => {
  it('Tab 4 已啟用並含互動、冷卻倒數條、人格面板與 PetViewModel 檢視；保留 Tab 1～3；前端不含規則算式與 innerHTML', async () => {
    const r = await start();
    const html = await (await inProcessFetch(`${r.baseUrl}/`)).text();
    for (const marker of [
      'data-tab="tab-behavior"',
      'id="tab-behavior"',
      'Tab 4：行為互動與冷卻驗證',
      'id="bh-poke4-btn"',
      'id="bh-cooldown"',
      'id="bh-personality"',
      'id="bh-vm"',
      '/api/behavior/poke',
      '/api/behavior/interact',
      'id="tab-genetics"',
      'id="tab-care"',
      'id="tab-shop"',
    ]) {
      expect(html, marker).toContain(marker);
    }
    for (const forbidden of ['innerHTML', 'Math.random', '0.45', '>= 70', '0.005', '* 0.6', '* 0.4', '> 3', '< 15', '< 40', '< 45', '* 1.3', 'coins +']) {
      expect(html, forbidden).not.toContain(forbidden);
    }
  });
});

describe('GET /api/behavior/state', () => {
  it('唯讀 PetViewModel 嚴格不含 interruptible／cooldownMs；四維度人格面板；開局日間待機', async () => {
    const r = await start();
    const s = await call(r, 'GET', '/api/behavior/state');
    expect(s.status).toBe(200);
    expect(s.json['ok']).toBe(true);
    const vm = s.json['viewModel'];
    expect(Object.keys(vm.behavior).sort()).toEqual(['animationId', 'durationMs', 'iconIds', 'soundId', 'tailState']);
    expect(JSON.stringify(vm)).not.toMatch(/interruptible|cooldownMs/);
    expect(s.json['arbitration']['priority']).toBe(10);
    expect(s.json['isSleepPeriod']).toBe(false);
    expect(s.json['clock']).toEqual({ date: '2026-12-01', time: '12:00:00' });
    const p = s.json['personality'];
    expect(Object.keys(p.current).sort()).toEqual(['affection', 'curiosity', 'laziness', 'tsundere']);
    expect(p.current).toEqual(p.breedBase);
    expect(p.fallbackToBreedBase).toEqual({ affection: true, curiosity: true, laziness: true, tsundere: true });
    expect(s.json['negativeCooldown']).toMatchObject({ active: false, remainingMs: 0, cooldownMs: 15000 });
    expect(s.json['pokes']).toMatchObject({ inWindow: 0, windowMs: 10000, triggerCount: 4 });
  });
});

describe('連戳 4 下背對生氣＋15 秒冷卻倒數', () => {
  it('第 3 下不觸發、第 4 下觸發 Priority 90；冷卻倒數隨虛擬時鐘遞減', async () => {
    const r = await start();
    const three = await pokeTimes(r, 3);
    expect(three.json['arbitration']['priority']).not.toBe(90);
    expect(three.json['pokes']['inWindow']).toBe(3);
    const fourth = await call(r, 'POST', '/api/behavior/poke', {});
    expect(fourth.json['arbitration']).toMatchObject({ priority: 90, category: 'NEGATIVE_REACTION', variant: 'POKE', remainingMs: 4000 });
    expect(fourth.json['viewModel']['behavior']).toEqual({
      animationId: 'turn_back_angry',
      tailState: 'fast_whip',
      iconIds: ['angry'],
      soundId: 'hiss',
      durationMs: 4000,
    });
    expect(fourth.json['negativeCooldown']).toMatchObject({ active: true, remainingMs: 19000, cooldownPhaseRemainingMs: 15000 });
    expect(fourth.json['pokes']['inWindow']).toBe(0);

    const later = await call(r, 'POST', '/api/behavior/advance', { ms: 5000 });
    expect(later.json['arbitration']['priority']).not.toBe(90);
    expect(later.json['negativeCooldown']).toMatchObject({ active: true, remainingMs: 14000, cooldownPhaseRemainingMs: 14000 });
  });

  it('冷卻中摸頭播放 pet 動畫但不給 Mood／積分、不寫入記憶；冷卻結束後恢復正常獎勵並寫入記憶', async () => {
    const r = await start();
    await call(r, 'POST', '/api/behavior/needs', { preset: 'moderate' });
    await pokeTimes(r, 4);
    const before = await call(r, 'POST', '/api/behavior/advance', { ms: 5000 });
    const petted = await call(r, 'POST', '/api/behavior/interact', { kind: 'pet' });
    expect(petted.json['lastOutcome']).toMatchObject({ action: 'PetCat', status: 'executed', inNegativeCooldown: true, recordedToMemory: false });
    expect(petted.json['viewModel']['behavior']['animationId']).toBe('pet');
    expect(petted.json['pet']['needs']['mood']).toBe(before.json['pet']['needs']['mood']);
    expect(petted.json['pet']['coins']).toBe(before.json['pet']['coins']);
    expect(petted.json['personality']['memoryWindow']['recent7Days']['pets']).toBe(0);

    const fed = await call(r, 'POST', '/api/behavior/interact', { kind: 'feed', itemId: 'shop_chicken_can' });
    expect(fed.json['lastOutcome']).toMatchObject({ action: 'FeedPet', inNegativeCooldown: true, recordedToMemory: true });
    expect(fed.json['pet']['needs']['hunger']).toBeGreaterThan(before.json['pet']['needs']['hunger']);
    expect(fed.json['pet']['inventory']['shop_chicken_can']).toBe(29);
    expect(fed.json['personality']['memoryWindow']['recent7Days']).toMatchObject({ wetFoods: 1, premiumFoods: 1, feeds: 1 });

    await call(r, 'POST', '/api/behavior/advance', { ms: 15000 });
    const ready = await call(r, 'GET', '/api/behavior/state');
    expect(ready.json['negativeCooldown']['active']).toBe(false);
    const rewarded = await call(r, 'POST', '/api/behavior/interact', { kind: 'play' });
    expect(rewarded.json['lastOutcome']).toMatchObject({ action: 'PlayWithPet', inNegativeCooldown: false, recordedToMemory: true });
    expect(rewarded.json['pet']['needs']['mood']).toBeCloseTo(ready.json['pet']['needs']['mood'] + 3, 9);
    expect(rewarded.json['pet']['coins']).toBe(ready.json['pet']['coins'] + 5);
    expect(rewarded.json['personality']['memoryWindow']['recent7Days']['plays']).toBe(1);
    expect(rewarded.json['personality']['fallbackToBreedBase']['curiosity']).toBe(false);
  });

  it('API 結果與直接呼叫 game-core（經 behavior.ts）一致', async () => {
    const r = await start();
    const api = await pokeTimes(r, 4);
    let session = createBehaviorSession(CONFIG, START, TZ);
    for (let i = 0; i < 4; i += 1) session = stimulateBehavior(session, CONFIG, { type: 'PokePet' }, TZ);
    const direct = JSON.parse(JSON.stringify(describeBehaviorSession(session, CONFIG, TZ)));
    expect(api.json['viewModel']).toEqual(direct.viewModel);
    expect(api.json['arbitration']).toEqual(direct.arbitration);
    expect(api.json['negativeCooldown']).toEqual(direct.negativeCooldown);
  });
});

describe('時段與優先級情境', () => {
  it('eat 跨 23:00 不被睡眠中斷，結束後回歸睡眠', async () => {
    const r = await start();
    const jumped = await call(r, 'POST', '/api/behavior/jump', { to: 'before-night' });
    expect(jumped.json['clock']['time']).toBe('22:59:58');
    const eat = await call(r, 'POST', '/api/behavior/interact', { kind: 'feed', itemId: 'free_basic_kibble' });
    expect(eat.json['viewModel']['behavior']['animationId']).toBe('eat');
    const crossing = await call(r, 'POST', '/api/behavior/advance', { ms: 1000 });
    expect(crossing.json['viewModel']['behavior']['animationId']).toBe('eat');
    const asleep = await call(r, 'POST', '/api/behavior/advance', { ms: 5000 });
    expect(asleep.json['isSleepPeriod']).toBe(true);
    expect(asleep.json['viewModel']['behavior']['animationId']).toBe('sleep');
    expect(asleep.json['viewModel']['display']['isSleeping']).toBe(true);
  });

  it('緊急求救 Priority 100 合併圖示；一般需求 Priority 60；Landing 0.5 觸發、0.1 不觸發', async () => {
    const r = await start();
    const critical = await call(r, 'POST', '/api/behavior/needs', { preset: 'critical' });
    expect(critical.json['arbitration']['priority']).toBe(100);
    expect(critical.json['viewModel']['behavior']).toMatchObject({ animationId: 'crouch_alert', iconIds: ['water', 'fish'] });
    const moderate = await call(r, 'POST', '/api/behavior/needs', { preset: 'moderate' });
    expect(moderate.json['arbitration']['priority']).toBe(60);
    expect(moderate.json['viewModel']['behavior']['iconIds']).toEqual(['water', 'fish', 'ball']);
    const full = await call(r, 'POST', '/api/behavior/needs', { preset: 'full' });
    const soft = await call(r, 'POST', '/api/behavior/landing', { dropHeightRatio: 0.1 });
    expect(soft.json['arbitration']['priority']).toBe(full.json['arbitration']['priority']);
    const hard = await call(r, 'POST', '/api/behavior/landing', { dropHeightRatio: 0.5 });
    expect(hard.json['arbitration']).toMatchObject({ priority: 90, variant: 'LANDING' });
  });

  it('重置後回到開局狀態', async () => {
    const r = await start();
    await pokeTimes(r, 4);
    const reset = await call(r, 'POST', '/api/behavior/reset', {});
    expect(reset.json['negativeCooldown']['active']).toBe(false);
    expect(reset.json['clock']['time']).toBe('12:00:00');
  });
});

describe('Tab 4 與 Tab 3 狀態隔離', () => {
  it('Tab 4 互動不影響 Tab 3 商店測試貓', async () => {
    const r = await start();
    const shopBefore = await call(r, 'GET', '/api/shop/state');
    await call(r, 'POST', '/api/behavior/interact', { kind: 'pet' });
    await call(r, 'POST', '/api/behavior/advance', { ms: 3600000 });
    const shopAfter = await call(r, 'GET', '/api/shop/state');
    expect(shopAfter.json['pet']).toEqual(shopBefore.json['pet']);
  });
});

describe('輸入驗證與本機安全護欄', () => {
  it('非法欄位 400；GET 打 POST 路由 405；非 JSON 415；跨來源 403', async () => {
    const r = await start();
    const cases: [string, unknown, string][] = [
      ['/api/behavior/advance', { ms: 1234 }, 'INVALID_MS'],
      ['/api/behavior/jump', { to: 'noon' }, 'INVALID_FIELD'],
      ['/api/behavior/interact', { kind: 'hug' }, 'INVALID_FIELD'],
      ['/api/behavior/interact', { kind: 'pet', itemId: 'free_basic_kibble' }, 'INVALID_ITEM_ID'],
      ['/api/behavior/interact', { kind: 'feed', itemId: 'brand_ziwi_venison' }, 'INVALID_ITEM_ID'],
      ['/api/behavior/landing', { dropHeightRatio: 2 }, 'INVALID_DROP_HEIGHT_RATIO'],
      ['/api/behavior/needs', { preset: 'dead' }, 'INVALID_FIELD'],
    ];
    for (const [path, body, code] of cases) {
      const res = await call(r, 'POST', path, body);
      expect(res.status, path).toBe(400);
      expect(res.json['code'], path).toBe(code);
    }
    const proto = await call(r, 'POST', '/api/behavior/advance', '{"__proto__":{"ms":1000}}');
    expect(proto.status).toBe(400);
    const wrongMethod = await call(r, 'GET', '/api/behavior/poke');
    expect(wrongMethod.status).toBe(405);
    const text = await rawRequest(r.baseUrl, '/api/behavior/poke', { headers: { host: '127.0.0.1', 'content-type': 'text/plain' }, body: '{}' });
    expect(text.status).toBe(415);
    const cross = await rawRequest(r.baseUrl, '/api/behavior/poke', {
      headers: { host: '127.0.0.1', origin: 'http://evil.example', 'content-type': 'application/json' },
      body: '{}',
    });
    expect(cross.status).toBe(403);
  });
});
