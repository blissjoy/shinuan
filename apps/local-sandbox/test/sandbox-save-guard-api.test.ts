/**
 * SHINUAN-S3-02 local-sandbox Tab 3 存檔區 PR #61 Code Review 回歸測試。
 *
 * - CR-01：模擬 server 程序重啟（同一存檔資料夾建立全新 handler）→ 未按「重新載入」→ 手動存檔：
 *   須 409 `EXISTING_SAVE_NOT_LOADED` 拒絕覆寫，save.json／save.bak 位元組不變；重新載入後才可存檔並保留舊進度。
 *   磁碟存檔損毀或為未支援版本時同樣 Fail-Closed 不覆寫；資料夾無存檔時首次存檔照常。
 * - CR-02：同一 handler 並行存檔／重載／模擬損毀，以及兩個 handler（各自建立 Repository 實例）指向同一資料夾並行存檔，
 *   全部請求成功、最終檔案合法且無殘留 save.tmp。
 */
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '@shinuan/config-loader';
import { JsonGameRepository, SAVE_FILE_NAMES } from '@shinuan/storage-json';
import { createSandboxHandler } from '../src/api';

const TZ = 480;
/** 2026-11-30 10:00（台北 UTC+8）。 */
const START = Date.UTC(2026, 10, 30, 2, 0, 0);

interface Running {
  readonly baseUrl: string;
  close(): Promise<void>;
}

const running: Running[] = [];
const dirs: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'shinuan-sandbox-save-guard-'));
  dirs.push(dir);
  return dir;
}

/** 以指定存檔資料夾啟動全新 handler（每次呼叫皆為全新記憶體狀態，模擬 server 程序重啟）。 */
async function start(dir: string): Promise<Running> {
  const server: Server = createServer(
    createSandboxHandler({
      config: BUILT_IN_DEFAULT_CONFIG,
      configSource: 'content',
      now: () => START,
      timezoneOffsetMinutes: () => TZ,
      logError: () => undefined,
      saveDirectory: dir,
    }),
  );
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  let closed = false;
  const instance: Running = {
    baseUrl: `http://127.0.0.1:${port}`,
    close: () =>
      closed
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            closed = true;
            server.close(() => resolve());
          }),
  };
  running.push(instance);
  return instance;
}

afterEach(async () => {
  while (running.length > 0) await running.pop()!.close();
  while (dirs.length > 0) await rm(dirs.pop()!, { recursive: true, force: true });
});

async function call(r: Running, method: 'GET' | 'POST', path: string, body?: unknown) {
  const init: RequestInit = { method };
  if (body !== undefined) {
    init.headers = { 'content-type': 'application/json' };
    init.body = JSON.stringify(body);
  }
  const response = await fetch(`${r.baseUrl}${path}`, init);
  const text = await response.text();
  return { status: response.status, json: JSON.parse(text) as Record<string, any> };
}

async function readOrNull(path: string): Promise<string | null> {
  return existsSync(path) ? readFile(path, 'utf8') : null;
}

async function snapshot(dir: string): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  for (const role of Object.keys(SAVE_FILE_NAMES) as (keyof typeof SAVE_FILE_NAMES)[]) {
    out[role] = await readOrNull(join(dir, SAVE_FILE_NAMES[role]));
  }
  return out;
}

/** 第一個程序：簽到（200 → 240）後存檔，接著開商店（245）再存檔（save.json=245、save.bak=240），然後關閉。 */
async function firstRunWithProgress(dir: string): Promise<void> {
  const first = await start(dir);
  await call(first, 'POST', '/api/shop/check-in', {});
  expect((await call(first, 'POST', '/api/save/write', {})).status).toBe(200);
  await call(first, 'POST', '/api/shop/open', {});
  const saved = await call(first, 'POST', '/api/save/write', {});
  expect(saved.status).toBe(200);
  expect(saved.json['saved']['coins']).toBe(245);
  await first.close();
}

describe('CR-01：重啟 server → 未按重新載入 → 手動存檔，不得覆蓋既有進度', () => {
  it('首次存檔前先載入既有存檔：磁碟已有存檔時 409 EXISTING_SAVE_NOT_LOADED，save.json／save.bak 位元組不變', async () => {
    const dir = await tempDir();
    await firstRunWithProgress(dir);
    const before = await snapshot(dir);

    const restarted = await start(dir);
    const state = await call(restarted, 'GET', '/api/save/state');
    expect(state.json).toMatchObject({ ok: true, available: true, hasManualSave: false, sessionLinkedToSave: false });
    // 新程序之 Tab 3 工作階段為全新 200 積分（尚未載入存檔）
    expect((await call(restarted, 'GET', '/api/shop/state')).json['pet']['coins']).toBe(200);

    const res = await call(restarted, 'POST', '/api/save/write', {});
    expect(res.status).toBe(409);
    expect(res.json).toMatchObject({ ok: false, code: 'EXISTING_SAVE_NOT_LOADED' });
    expect(res.json['existing']['coins']).toBe(245);
    expect(res.json['diagnostics']).toMatchObject({ source: 'main', recoveredFromBackup: false });
    expect(await snapshot(dir)).toEqual(before);
    expect((await new JsonGameRepository({ directory: dir }).load())?.pet.coins).toBe(245);

    // 連續再按仍拒絕，工作階段亦未被改動
    expect((await call(restarted, 'POST', '/api/save/write', {})).json['code']).toBe('EXISTING_SAVE_NOT_LOADED');
    expect(await snapshot(dir)).toEqual(before);
    expect((await call(restarted, 'GET', '/api/shop/state')).json['pet']['coins']).toBe(200);
  });

  it('重新載入後即連結既有存檔：之後手動存檔以舊進度為基礎（245），舊 save.json 轉為 save.bak', async () => {
    const dir = await tempDir();
    await firstRunWithProgress(dir);
    const mainBefore = await readFile(join(dir, SAVE_FILE_NAMES.main), 'utf8');

    const restarted = await start(dir);
    expect((await call(restarted, 'POST', '/api/save/write', {})).status).toBe(409);
    const reloaded = await call(restarted, 'POST', '/api/save/reload', {});
    expect(reloaded.status).toBe(200);
    expect(reloaded.json['loaded']['coins']).toBe(245);
    expect((await call(restarted, 'GET', '/api/save/state')).json['sessionLinkedToSave']).toBe(true);

    const saved = await call(restarted, 'POST', '/api/save/write', {});
    expect(saved.status).toBe(200);
    expect(saved.json['saved']['coins']).toBe(245);
    expect(await readFile(join(dir, SAVE_FILE_NAMES.backup), 'utf8')).toBe(mainBefore);
    expect((await new JsonGameRepository({ directory: dir }).load())?.pet.coins).toBe(245);
  });

  it('既有 save.json 損毀但 save.bak 可用：仍屬既有存檔，拒絕覆寫且三檔位元組不變', async () => {
    const dir = await tempDir();
    await firstRunWithProgress(dir);
    await writeFile(join(dir, SAVE_FILE_NAMES.main), '{"schemaVersion":2,"pet":', 'utf8');
    const before = await snapshot(dir);

    const restarted = await start(dir);
    const res = await call(restarted, 'POST', '/api/save/write', {});
    expect(res.status).toBe(409);
    expect(res.json['code']).toBe('EXISTING_SAVE_NOT_LOADED');
    expect(res.json['diagnostics']).toMatchObject({ source: 'backup', recoveredFromBackup: true });
    expect(res.json['existing']['coins']).toBe(240);
    expect(await snapshot(dir)).toEqual(before);
  });

  it('既有 save.json 與 save.bak 皆損毀：409 SAVE_CORRUPTED Fail-Closed，壞檔不被覆寫', async () => {
    const dir = await tempDir();
    await firstRunWithProgress(dir);
    await writeFile(join(dir, SAVE_FILE_NAMES.main), 'broken-main', 'utf8');
    await writeFile(join(dir, SAVE_FILE_NAMES.backup), 'broken-backup', 'utf8');
    const before = await snapshot(dir);

    const restarted = await start(dir);
    const res = await call(restarted, 'POST', '/api/save/write', {});
    expect(res.status).toBe(409);
    expect(res.json['code']).toBe('SAVE_CORRUPTED');
    expect(await snapshot(dir)).toEqual(before);
  });

  it('既有 save.json 為未支援之更高版本：409 UNSUPPORTED_SCHEMA_VERSION，不覆寫', async () => {
    const dir = await tempDir();
    await firstRunWithProgress(dir);
    const v2 = JSON.parse(await readFile(join(dir, SAVE_FILE_NAMES.main), 'utf8'));
    await writeFile(join(dir, SAVE_FILE_NAMES.main), JSON.stringify({ ...v2, schemaVersion: 3 }), 'utf8');
    const before = await snapshot(dir);

    const restarted = await start(dir);
    const res = await call(restarted, 'POST', '/api/save/write', {});
    expect(res.status).toBe(409);
    expect(res.json['code']).toBe('UNSUPPORTED_SCHEMA_VERSION');
    expect(await snapshot(dir)).toEqual(before);
  });

  it('資料夾無既有存檔（僅殘留 save.tmp）：首次手動存檔照常成功並連結', async () => {
    const dir = await tempDir();
    await writeFile(join(dir, SAVE_FILE_NAMES.temp), 'stale partial write', 'utf8');
    const r = await start(dir);
    await call(r, 'POST', '/api/shop/check-in', {});
    const saved = await call(r, 'POST', '/api/save/write', {});
    expect(saved.status).toBe(200);
    expect(saved.json['saved']['coins']).toBe(240);
    expect(existsSync(join(dir, SAVE_FILE_NAMES.temp))).toBe(false);
    expect((await call(r, 'GET', '/api/save/state')).json['sessionLinkedToSave']).toBe(true);
  });
});

describe('CR-02：存檔操作序列化與跨實例互斥', () => {
  it('同一 handler 並行 6 筆手動存檔：全部 200，最終 save.json 合法、無殘留 save.tmp', async () => {
    const dir = await tempDir();
    const r = await start(dir);
    await call(r, 'POST', '/api/shop/check-in', {});
    const results = await Promise.all(Array.from({ length: 6 }, () => call(r, 'POST', '/api/save/write', {})));
    for (const res of results) expect(res.status).toBe(200);
    expect(existsSync(join(dir, SAVE_FILE_NAMES.temp))).toBe(false);
    const loaded = await new JsonGameRepository({ directory: dir }).loadWithDiagnostics();
    expect(loaded).toMatchObject({ source: 'main', recoveredFromBackup: false });
    expect(loaded.state?.pet.coins).toBe(240);
    expect((await call(r, 'POST', '/api/save/reload', {})).json['matchesLastSave']).toBe(true);
  });

  it('同一 handler 並行存檔／重新載入／模擬損毀：依序執行，皆不回 500，最終可正常存讀', async () => {
    const dir = await tempDir();
    const r = await start(dir);
    await call(r, 'POST', '/api/shop/check-in', {});
    expect((await call(r, 'POST', '/api/save/write', {})).status).toBe(200);
    const results = await Promise.all([
      call(r, 'POST', '/api/save/write', {}),
      call(r, 'POST', '/api/save/reload', {}),
      call(r, 'POST', '/api/save/simulate-corruption', {}),
      call(r, 'POST', '/api/save/write', {}),
      call(r, 'GET', '/api/save/state'),
    ]);
    for (const res of results) expect(res.status).toBe(200);
    // 不論請求抵達順序，模擬損毀皆於互斥區段內截斷後自合法 save.bak 救援
    expect(results[2]!.json['diagnostics']).toMatchObject({ source: 'backup', recoveredFromBackup: true });
    expect(existsSync(join(dir, SAVE_FILE_NAMES.temp))).toBe(false);
    expect((await call(r, 'POST', '/api/save/write', {})).status).toBe(200);
    expect((await new JsonGameRepository({ directory: dir }).loadWithDiagnostics()).source).toBe('main');
  });

  it('兩個 handler（各自建立 Repository 實例）指向同一資料夾並行存檔：全部 200，最終為其中一筆完整內容、save.bak 為另一筆', async () => {
    const dir = await tempDir();
    const a = await start(dir);
    const b = await start(dir);
    // a：240（簽到）先建立存檔；b：重新載入後連結，再開商店至 245
    await call(a, 'POST', '/api/shop/check-in', {});
    expect((await call(a, 'POST', '/api/save/write', {})).status).toBe(200);
    expect((await call(b, 'POST', '/api/save/reload', {})).status).toBe(200);
    await call(b, 'POST', '/api/shop/open', {});

    const results = await Promise.all([
      call(a, 'POST', '/api/save/write', {}),
      call(b, 'POST', '/api/save/write', {}),
      call(a, 'POST', '/api/save/write', {}),
      call(b, 'POST', '/api/save/write', {}),
    ]);
    for (const res of results) expect(res.status).toBe(200);
    expect(existsSync(join(dir, SAVE_FILE_NAMES.temp))).toBe(false);
    const main = await new JsonGameRepository({ directory: dir }).loadWithDiagnostics();
    expect(main).toMatchObject({ source: 'main', recoveredFromBackup: false });
    expect([240, 245]).toContain(main.state?.pet.coins);
    const backup = JSON.parse(await readFile(join(dir, SAVE_FILE_NAMES.backup), 'utf8')) as { pet: { coins: number } };
    expect([240, 245]).toContain(backup.pet.coins);
  });
});
