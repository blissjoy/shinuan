/**
 * SHINUAN-S3-02 local-sandbox Tab 3「存檔驗證」區塊 HTTP API 路由測試（派工包 §1 第 5 點、AC4）。
 *
 * 涵蓋：`GET /api/save/state`、`POST /api/save/write`（手動存檔）、`POST /api/save/reload`（全新 Repository 重載驗證）、
 * `POST /api/save/simulate-corruption`（截斷 save.json 後自 save.bak 回退；雙檔不可用時 409 Fail-Closed）、
 * v1 存檔重載自動遷移並建立 save.v1.bak；結果與直接呼叫 `@shinuan/storage-json` 一致；未設定存檔資料夾時 503；
 * 沿用本機安全護欄（405、415）；首頁存檔按鈕經後端 API 執行、前端零 innerHTML，並保留 Tab 1／Tab 2／Tab 3 商店。
 */
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createContext, runInContext } from 'node:vm';
import { afterEach, describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '@shinuan/config-loader';
import { JsonGameRepository, SAVE_FILE_NAMES } from '@shinuan/storage-json';
import { createSandboxHandler, type SandboxHandlerOptions } from '../src/api';

const TZ = 480;
/** 2026-11-30 10:00（台北 UTC+8）。 */
const START = Date.UTC(2026, 10, 30, 2, 0, 0);

interface Running {
  readonly baseUrl: string;
  readonly dir: string;
  close(): Promise<void>;
}

const running: Running[] = [];
const dirs: string[] = [];

async function start(overrides: Partial<SandboxHandlerOptions> = {}, withSaveDir = true): Promise<Running> {
  const dir = await mkdtemp(join(tmpdir(), 'shinuan-sandbox-save-'));
  dirs.push(dir);
  const server: Server = createServer(
    createSandboxHandler({
      config: BUILT_IN_DEFAULT_CONFIG,
      configSource: 'content',
      now: () => START,
      timezoneOffsetMinutes: () => TZ,
      logError: () => undefined,
      ...(withSaveDir ? { saveDirectory: dir } : {}),
      ...overrides,
    }),
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  const instance: Running = {
    baseUrl: `http://127.0.0.1:${port}`,
    dir,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
  running.push(instance);
  return instance;
}

afterEach(async () => {
  while (running.length > 0) await running.pop()!.close();
  while (dirs.length > 0) await rm(dirs.pop()!, { recursive: true, force: true });
});

async function call(r: Running, method: 'GET' | 'POST', path: string, body?: unknown, headers?: Record<string, string>) {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = headers ?? { 'content-type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  const response = await fetch(`${r.baseUrl}${path}`, init);
  const text = await response.text();
  return { status: response.status, json: JSON.parse(text) as Record<string, any> };
}

function fileStatus(json: Record<string, any>, name: string): { exists: boolean; sizeBytes: number | null } {
  return (json['files'] as any[]).find((f) => f.name === name);
}

describe('存檔區未設定資料夾', () => {
  it('GET /api/save/state 回報 available=false；存檔／重載路由 503 SAVE_UNAVAILABLE', async () => {
    const r = await start({}, false);
    expect((await call(r, 'GET', '/api/save/state')).json).toEqual({ ok: true, available: false, hasManualSave: false });
    for (const path of ['/api/save/write', '/api/save/reload', '/api/save/simulate-corruption']) {
      const res = await call(r, 'POST', path, {});
      expect(res.status, path).toBe(503);
      expect(res.json['code']).toBe('SAVE_UNAVAILABLE');
    }
  });
});

describe('手動存檔與重新載入驗證', () => {
  it('尚無存檔時重載回 409 NO_SAVE_FOUND；存檔後檔案狀態正確', async () => {
    const r = await start();
    const initial = await call(r, 'GET', '/api/save/state');
    expect(initial.json).toMatchObject({ ok: true, available: true, hasManualSave: false, directory: r.dir });
    expect(fileStatus(initial.json, SAVE_FILE_NAMES.main).exists).toBe(false);
    const none = await call(r, 'POST', '/api/save/reload', {});
    expect(none.status).toBe(409);
    expect(none.json['code']).toBe('NO_SAVE_FOUND');

    await call(r, 'POST', '/api/shop/check-in', {});
    const saved = await call(r, 'POST', '/api/save/write', {});
    expect(saved.status).toBe(200);
    expect(saved.json['saved']['coins']).toBe(240);
    expect(saved.json['shop']['pet']['coins']).toBe(240);
    expect(fileStatus(saved.json, SAVE_FILE_NAMES.main).exists).toBe(true);
    expect(fileStatus(saved.json, SAVE_FILE_NAMES.temp).exists).toBe(false);
    expect(fileStatus(saved.json, SAVE_FILE_NAMES.backup).exists).toBe(false);
    expect((await call(r, 'GET', '/api/save/state')).json['hasManualSave']).toBe(true);
  });

  it('存檔後繼續操作，重新載入還原至存檔內容（matchesLastSave=true），且與直接呼叫 JsonGameRepository 一致', async () => {
    const r = await start();
    await call(r, 'POST', '/api/shop/check-in', {});
    await call(r, 'POST', '/api/save/write', {});
    await call(r, 'POST', '/api/shop/buy', { itemId: 'shop_chicken_can', quantity: 1 });
    const changed = await call(r, 'GET', '/api/shop/state');
    expect(changed.json['pet']['coins']).not.toBe(240);

    const reloaded = await call(r, 'POST', '/api/save/reload', {});
    expect(reloaded.status).toBe(200);
    expect(reloaded.json['diagnostics']).toEqual({
      source: 'main',
      recoveredFromBackup: false,
      migratedFromVersion: null,
      v1BackupCreated: false,
      mainFailure: null,
    });
    expect(reloaded.json['matchesLastSave']).toBe(true);
    expect(reloaded.json['loaded']['coins']).toBe(240);
    expect(reloaded.json['shop']['pet']['coins']).toBe(240);
    expect(reloaded.json['shop']['backpack']['ownedItems']).toEqual([]);
    expect((await call(r, 'GET', '/api/shop/state')).json['pet']['coins']).toBe(240);

    const direct = await new JsonGameRepository({ directory: r.dir }).load();
    expect(direct?.pet.coins).toBe(240);
    expect(reloaded.json['loaded']['lowMoodDuration']).toEqual(direct?.pet.lowMoodDuration);
    expect(reloaded.json['loaded']['appearance']).toEqual(direct?.pet.genetics.appearance);
    expect(direct?.accountMeta?.ownedPetIds).toContain(direct?.pet.id);
  });
});

describe('模擬損毀回退', () => {
  it('截斷 save.json 後自 save.bak 自動救援（回到上一份存檔），壞檔不被覆寫；之後可再正常存檔且 save.bak 保持', async () => {
    const r = await start();
    await call(r, 'POST', '/api/shop/check-in', {});
    await call(r, 'POST', '/api/save/write', {}); // 240 → save.json
    await call(r, 'POST', '/api/shop/open', {});
    const second = await call(r, 'POST', '/api/save/write', {}); // 245 → save.json；240 → save.bak
    expect(second.json['saved']['coins']).toBe(245);
    expect(fileStatus(second.json, SAVE_FILE_NAMES.backup).exists).toBe(true);

    const res = await call(r, 'POST', '/api/save/simulate-corruption', {});
    expect(res.status).toBe(200);
    expect(res.json['corruption']['file']).toBe('save.json');
    expect(res.json['diagnostics']).toMatchObject({ source: 'backup', recoveredFromBackup: true });
    expect(res.json['diagnostics']['mainFailure']).toEqual(expect.any(String));
    expect(res.json['loaded']['coins']).toBe(240);
    expect(res.json['matchesLastSave']).toBe(false);
    expect(res.json['shop']['pet']['coins']).toBe(240);
    const corrupted = await readFile(join(r.dir, SAVE_FILE_NAMES.main), 'utf8');
    expect(Buffer.byteLength(corrupted, 'utf8')).toBe(res.json['corruption']['truncatedBytes']);
    expect(() => JSON.parse(corrupted)).toThrow();

    const backupBefore = await readFile(join(r.dir, SAVE_FILE_NAMES.backup), 'utf8');
    const third = await call(r, 'POST', '/api/save/write', {});
    expect(third.status).toBe(200);
    expect(await readFile(join(r.dir, SAVE_FILE_NAMES.backup), 'utf8')).toBe(backupBefore);
    expect((await call(r, 'POST', '/api/save/reload', {})).json['diagnostics']['source']).toBe('main');
  });

  it('僅有單一存檔（無 save.bak）時模擬損毀：409 SAVE_CORRUPTED，壞檔保留不覆寫', async () => {
    const r = await start();
    await call(r, 'POST', '/api/save/write', {});
    const res = await call(r, 'POST', '/api/save/simulate-corruption', {});
    expect(res.status).toBe(409);
    expect(res.json['code']).toBe('SAVE_CORRUPTED');
    expect(existsSync(join(r.dir, SAVE_FILE_NAMES.backup))).toBe(false);
    const leftOnDisk = await readFile(join(r.dir, SAVE_FILE_NAMES.main), 'utf8');
    expect(() => JSON.parse(leftOnDisk)).toThrow();
    // 再次重載仍 Fail-Closed，壞檔位元組不變
    expect((await call(r, 'POST', '/api/save/reload', {})).json['code']).toBe('SAVE_CORRUPTED');
    expect(await readFile(join(r.dir, SAVE_FILE_NAMES.main), 'utf8')).toBe(leftOnDisk);
  });

  it('尚未存檔時模擬損毀：409 NO_SAVE_FOUND', async () => {
    const r = await start();
    const res = await call(r, 'POST', '/api/save/simulate-corruption', {});
    expect(res.status).toBe(409);
    expect(res.json['code']).toBe('NO_SAVE_FOUND');
  });
});

describe('v1 舊存檔重載', () => {
  it('v1 save.json 重載自動遷移為 v2（migratedFromVersion=1）、建立 save.v1.bak，外觀與積分零更動', async () => {
    const r = await start();
    await call(r, 'POST', '/api/shop/check-in', {});
    await call(r, 'POST', '/api/save/write', {});
    const v2 = JSON.parse(await readFile(join(r.dir, SAVE_FILE_NAMES.main), 'utf8'));
    const v1 = { schemaVersion: 1, gameCoreVersion: v2.gameCoreVersion, pet: { ...v2.pet }, dailyLimits: v2.dailyLimits };
    for (const key of ['microchipId', 'recoveryBoostAccumulatedHours', 'lowMoodDuration', 'isCarePaused', 'discoveredQuirks']) {
      delete (v1.pet as Record<string, unknown>)[key];
    }
    await writeFile(join(r.dir, SAVE_FILE_NAMES.main), JSON.stringify(v1), 'utf8');

    const res = await call(r, 'POST', '/api/save/reload', {});
    expect(res.status).toBe(200);
    expect(res.json['diagnostics']).toMatchObject({ source: 'main', migratedFromVersion: 1, v1BackupCreated: true });
    expect(res.json['loaded']['coins']).toBe(240);
    expect(res.json['loaded']['appearance']).toEqual(v2.pet.genetics.appearance);
    expect(res.json['loaded']['seed']).toBe(v2.pet.genetics.seed);
    expect(fileStatus(res.json, SAVE_FILE_NAMES.v1Backup).exists).toBe(true);
    expect(JSON.parse(await readFile(join(r.dir, SAVE_FILE_NAMES.main), 'utf8')).schemaVersion).toBe(2);
  });

  it('save.json 為未支援之更高版本：409 UNSUPPORTED_SCHEMA_VERSION', async () => {
    const r = await start();
    await call(r, 'POST', '/api/save/write', {});
    const v2 = JSON.parse(await readFile(join(r.dir, SAVE_FILE_NAMES.main), 'utf8'));
    await writeFile(join(r.dir, SAVE_FILE_NAMES.main), JSON.stringify({ ...v2, schemaVersion: 3 }), 'utf8');
    const res = await call(r, 'POST', '/api/save/reload', {});
    expect(res.status).toBe(409);
    expect(res.json['code']).toBe('UNSUPPORTED_SCHEMA_VERSION');
  });
});

describe('本機安全護欄', () => {
  it('Method 不符 405；POST 非 JSON 415', async () => {
    const r = await start();
    expect((await call(r, 'GET', '/api/save/write')).status).toBe(405);
    expect((await call(r, 'POST', '/api/save/state', {})).status).toBe(405);
    expect((await call(r, 'POST', '/api/save/write', {}, { 'content-type': 'text/plain' })).status).toBe(415);
  });
});

// ---------------------------------------------------------------------------
// 首頁存檔區塊：標記與前端按鈕經後端 API
// ---------------------------------------------------------------------------

interface FakeElement {
  tagName: string;
  className: string;
  textContent: string;
  value: string;
  hidden: boolean;
  style: Record<string, string>;
  children: FakeElement[];
  listeners: Record<string, ((ev?: unknown) => void)[]>;
  readonly firstChild: FakeElement | null;
  appendChild(child: FakeElement): FakeElement;
  removeChild(child: FakeElement): FakeElement;
  addEventListener(type: string, fn: (ev?: unknown) => void): void;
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

describe('GET / 看板 Tab 3 存檔驗證區塊', () => {
  it('含存檔／重載／模擬損毀按鈕與路由；保留 Tab 1／Tab 2／Tab 3 商店；前端不含 innerHTML', async () => {
    const r = await start();
    const html = await (await fetch(`${r.baseUrl}/`)).text();
    for (const marker of [
      'id="save-card"',
      'id="save-write-btn"',
      'id="save-reload-btn"',
      'id="save-corrupt-btn"',
      'id="save-files"',
      'id="save-result"',
      '/api/save/write',
      '/api/save/reload',
      '/api/save/simulate-corruption',
      '/api/save/state',
      'id="tab-genetics"',
      'id="tab-care"',
      'id="tab-shop"',
      'id="shop-items"',
    ]) {
      expect(html, marker).toContain(marker);
    }
    expect(html).not.toContain('innerHTML');
  });

  it('前端按鈕：手動存檔 → 重新載入驗證 → 模擬損毀，皆經後端 API 並以 textContent 顯示診斷', async () => {
    const r = await start();
    const html = await (await fetch(`${r.baseUrl}/`)).text();
    const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!).find((s) => s.includes("'/api/save/write'"));
    expect(script).toBeDefined();
    const elements = new Map<string, FakeElement>();
    const pending: Promise<unknown>[] = [];
    const calls: string[] = [];
    const document = {
      getElementById(id: string) {
        if (!elements.has(id)) elements.set(id, fakeElement('div'));
        return elements.get(id)!;
      },
      createElement: (tag: string) => fakeElement(tag),
      querySelectorAll: () => [],
    };
    const fakeFetch = (url: string, init: { method: string; body?: string }) => {
      calls.push(`${init.method} ${url}`);
      const p = fetch(`${r.baseUrl}${url}`, init as RequestInit)
        .then((res) => res.text())
        .then((text) => ({ json: () => Promise.resolve(JSON.parse(text) as unknown) }));
      pending.push(p);
      return p;
    };
    const settle = async () => {
      for (let i = 0; i < 20; i += 1) {
        const count = pending.length;
        await Promise.allSettled(pending);
        await new Promise((resolve) => setImmediate(resolve));
        if (pending.length === count) return;
      }
    };
    runInContext(script!, createContext({ document, fetch: fakeFetch, performance: { now: () => 0 }, setInterval: () => 0, clearInterval: () => undefined }));
    await settle();
    expect(calls.slice(0, 2)).toEqual(['GET /api/shop/state', 'GET /api/save/state']);
    expect(elements.get('save-files')!.textContent).toContain(SAVE_FILE_NAMES.main);

    const click = async (id: string) => {
      for (const fn of elements.get(id)!.listeners['click'] ?? []) fn();
      await settle();
    };
    await click('save-write-btn');
    expect(calls).toContain('POST /api/save/write');
    expect(elements.get('save-result')!.textContent).toContain('已存檔');
    await click('save-write-btn');
    await click('save-reload-btn');
    expect(calls).toContain('POST /api/save/reload');
    expect(elements.get('save-result')!.textContent).toContain('與最後一次手動存檔內容一致');
    await click('save-corrupt-btn');
    expect(calls).toContain('POST /api/save/simulate-corruption');
    expect(elements.get('save-result')!.textContent).toContain('已自 save.bak 自動救援還原');
    expect(elements.get('save-error')!.textContent).toBe('');
  });
});
