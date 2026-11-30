/**
 * SHINUAN-S3-02 `@shinuan/storage-json` 防損 JSON 存檔測試（SPEC-03 設計 §3.2；PRD §8.E.1；PO 決策 S3-02 §5 Q3-A）。
 *
 * 涵蓋：防損寫檔（save.tmp 讀回驗證、save.bak 備份、原子替換與 Windows EPERM／EBUSY 重試）、
 * save.json 損毀自 save.bak 救援（含 save.bak 為 v1）、v1 遷移前建立 save.v1.bak 且絕不覆寫既有 save.bak、
 * 遷移失敗回退與拋錯、雙檔損毀 Fail-Closed、未知版本拒絕與同實例並行寫入序列化。
 */
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { GameState } from '@shinuan/contracts';
import { GameStateValidationError, validateGameState } from '@shinuan/game-core';
import {
  JsonGameRepository,
  SAVE_FILE_NAMES,
  SaveCorruptedError,
  SaveMigrationError,
  SaveWriteError,
  nodeJsonStorageFileOps,
  type JsonStorageFileOps,
} from '../src/index';
import { makeGameState, makeV1Save, mutable } from '../../game-core/test/save-helpers';

const dirs: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'shinuan-storage-json-'));
  dirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (dirs.length > 0) await rm(dirs.pop()!, { recursive: true, force: true });
});

function file(dir: string, role: keyof typeof SAVE_FILE_NAMES): string {
  return join(dir, SAVE_FILE_NAMES[role]);
}

async function readOrNull(path: string): Promise<string | null> {
  return existsSync(path) ? readFile(path, 'utf8') : null;
}

async function snapshotFiles(dir: string): Promise<Record<string, string | null>> {
  const out: Record<string, string | null> = {};
  for (const role of Object.keys(SAVE_FILE_NAMES) as (keyof typeof SAVE_FILE_NAMES)[]) out[role] = await readOrNull(file(dir, role));
  return out;
}

function stateWithCoins(coins: number): GameState {
  const s = mutable(makeGameState());
  s['pet']['coins'] = coins;
  return s as GameState;
}

function errorWithCode(code: string): Error {
  return Object.assign(new Error(`${code}: simulated`), { code });
}

describe('防損寫檔（save.tmp → 讀回驗證 → save.bak → 原子替換）', () => {
  it('全新資料夾：load 回傳 null；首次存檔建立 save.json、不留 save.tmp、不建立 save.bak', async () => {
    const dir = join(await tempDir(), 'nested', 'saves');
    const repo = new JsonGameRepository({ directory: dir });
    expect(await repo.loadWithDiagnostics()).toMatchObject({ state: null, source: 'none', recoveredFromBackup: false });
    const state = makeGameState();
    await repo.save(state);
    const files = await snapshotFiles(dir);
    expect(files['temp']).toBeNull();
    expect(files['backup']).toBeNull();
    expect(files['main']!.charCodeAt(0)).not.toBe(0xfeff);
    expect(JSON.parse(files['main']!)).toEqual(state);
    expect(await new JsonGameRepository({ directory: dir }).load()).toEqual(state);
  });

  it('第二次存檔前先將合法 save.json 備份為 save.bak', async () => {
    const dir = await tempDir();
    const repo = new JsonGameRepository({ directory: dir });
    await repo.save(stateWithCoins(100));
    await repo.save(stateWithCoins(200));
    expect(JSON.parse((await readOrNull(file(dir, 'backup')))!).pet.coins).toBe(100);
    expect(JSON.parse((await readOrNull(file(dir, 'main')))!).pet.coins).toBe(200);
    expect(await readOrNull(file(dir, 'temp'))).toBeNull();
  });

  it('非法記憶體狀態：拋 GameStateValidationError 且不觸碰任何檔案', async () => {
    const dir = await tempDir();
    const repo = new JsonGameRepository({ directory: dir });
    await repo.save(stateWithCoins(100));
    const before = await snapshotFiles(dir);
    const bad = mutable(makeGameState());
    bad['pet']['health'] = Number.NaN;
    await expect(repo.save(bad as GameState)).rejects.toBeInstanceOf(GameStateValidationError);
    expect(await snapshotFiles(dir)).toEqual(before);
  });

  it('save.tmp 寫入損毀（讀回驗證失敗）：拋 TEMP_VERIFY_FAILED、刪除 save.tmp，save.json 與 save.bak 完全不變', async () => {
    const dir = await tempDir();
    await new JsonGameRepository({ directory: dir }).save(stateWithCoins(100));
    await new JsonGameRepository({ directory: dir }).save(stateWithCoins(150));
    const before = await snapshotFiles(dir);
    const truncating: JsonStorageFileOps = {
      ...nodeJsonStorageFileOps,
      writeTextDurable: (path, text) => nodeJsonStorageFileOps.writeTextDurable(path, text.slice(0, Math.floor(text.length / 2))),
    };
    const repo = new JsonGameRepository({ directory: dir, fileOps: truncating });
    await expect(repo.save(stateWithCoins(999))).rejects.toMatchObject({ code: 'TEMP_VERIFY_FAILED' });
    expect(await snapshotFiles(dir)).toEqual(before);
    expect(await new JsonGameRepository({ directory: dir }).load()).toEqual(stateWithCoins(150));
  });

  it('殘留之損毀 save.tmp 於讀檔時一律忽略，下次存檔覆寫', async () => {
    const dir = await tempDir();
    const repo = new JsonGameRepository({ directory: dir });
    await repo.save(stateWithCoins(100));
    await writeFile(file(dir, 'temp'), '{"schemaVersion": 2, "pet": {', 'utf8');
    expect(await repo.loadWithDiagnostics()).toMatchObject({ source: 'main', recoveredFromBackup: false });
    await repo.save(stateWithCoins(120));
    expect(await readOrNull(file(dir, 'temp'))).toBeNull();
    expect((await repo.load())?.pet.coins).toBe(120);
  });

  it('Windows 原子替換：EPERM／EBUSY 有限次退避重試後成功', async () => {
    const dir = await tempDir();
    let failures = 2;
    const sleeps: number[] = [];
    const flaky: JsonStorageFileOps = {
      ...nodeJsonStorageFileOps,
      rename: async (from, to) => {
        if (failures > 0) {
          failures -= 1;
          throw errorWithCode(failures === 1 ? 'EPERM' : 'EBUSY');
        }
        await nodeJsonStorageFileOps.rename(from, to);
      },
    };
    const repo = new JsonGameRepository({ directory: dir, fileOps: flaky, sleep: async (ms) => void sleeps.push(ms) });
    await repo.save(stateWithCoins(77));
    expect(sleeps).toEqual([25, 50]);
    expect((await repo.load())?.pet.coins).toBe(77);
  });

  it('原子替換重試耗盡：拋 ATOMIC_REPLACE_FAILED、刪除 save.tmp，save.json 不變；非暫時性錯誤不重試', async () => {
    const dir = await tempDir();
    await new JsonGameRepository({ directory: dir }).save(stateWithCoins(100));
    const before = await snapshotFiles(dir);
    let attempts = 0;
    const locked: JsonStorageFileOps = {
      ...nodeJsonStorageFileOps,
      rename: async () => {
        attempts += 1;
        throw errorWithCode('EBUSY');
      },
    };
    const sleeps: number[] = [];
    const repo = new JsonGameRepository({ directory: dir, fileOps: locked, sleep: async (ms) => void sleeps.push(ms) });
    const error = await repo.save(stateWithCoins(5)).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SaveWriteError);
    expect((error as SaveWriteError).code).toBe('ATOMIC_REPLACE_FAILED');
    expect(attempts).toBe(5);
    expect(sleeps).toEqual([25, 50, 100, 200]);
    const after = await snapshotFiles(dir);
    expect(after['main']).toBe(before['main']);
    expect(after['temp']).toBeNull();

    attempts = 0;
    const crossDevice: JsonStorageFileOps = {
      ...nodeJsonStorageFileOps,
      rename: async () => {
        attempts += 1;
        throw errorWithCode('EXDEV');
      },
    };
    await expect(new JsonGameRepository({ directory: dir, fileOps: crossDevice }).save(stateWithCoins(6))).rejects.toMatchObject({
      code: 'ATOMIC_REPLACE_FAILED',
    });
    expect(attempts).toBe(1);
  });

  it('同一實例並行存檔依序執行，最終為最後一筆且無殘留 save.tmp', async () => {
    const dir = await tempDir();
    const repo = new JsonGameRepository({ directory: dir });
    await Promise.all([1, 2, 3, 4, 5].map((n) => repo.save(stateWithCoins(n * 10))));
    expect((await repo.load())?.pet.coins).toBe(50);
    expect(JSON.parse((await readOrNull(file(dir, 'backup')))!).pet.coins).toBe(40);
    expect(await readOrNull(file(dir, 'temp'))).toBeNull();
  });
});

describe('防損讀檔：save.json 損毀自 save.bak 救援', () => {
  it('save.json 截斷：自 save.bak 還原並回報 recoveredFromBackup，且不覆寫壞檔', async () => {
    const dir = await tempDir();
    const repo = new JsonGameRepository({ directory: dir });
    await repo.save(stateWithCoins(100));
    await repo.save(stateWithCoins(200));
    const main = (await readOrNull(file(dir, 'main')))!;
    await writeFile(file(dir, 'main'), main.slice(0, 40), 'utf8');
    const before = await snapshotFiles(dir);
    const result = await new JsonGameRepository({ directory: dir }).loadWithDiagnostics();
    expect(result).toMatchObject({ source: 'backup', recoveredFromBackup: true, migratedFromVersion: null });
    expect(result.mainFailure).toMatch(/not valid JSON/);
    expect(result.state?.pet.coins).toBe(100);
    expect(await snapshotFiles(dir)).toEqual(before);
  });

  it('save.json Schema 驗證失敗（health 越界）同樣回退 save.bak', async () => {
    const dir = await tempDir();
    const repo = new JsonGameRepository({ directory: dir });
    await repo.save(stateWithCoins(100));
    await repo.save(stateWithCoins(200));
    const broken = mutable(stateWithCoins(200));
    broken['pet']['health'] = 5;
    await writeFile(file(dir, 'main'), JSON.stringify(broken), 'utf8');
    const result = await repo.loadWithDiagnostics();
    expect(result).toMatchObject({ source: 'backup', recoveredFromBackup: true });
    expect(result.state?.pet.coins).toBe(100);
  });

  it('save.json 損毀且 save.bak 為 v1：救援時一併遷移（回報 migratedFromVersion = 1，不寫任何檔案）', async () => {
    const dir = await tempDir();
    const v1 = makeV1Save(stateWithCoins(321));
    await writeFile(file(dir, 'main'), '{ broken', 'utf8');
    await writeFile(file(dir, 'backup'), JSON.stringify(v1), 'utf8');
    const before = await snapshotFiles(dir);
    const result = await new JsonGameRepository({ directory: dir }).loadWithDiagnostics();
    expect(result).toMatchObject({ source: 'backup', recoveredFromBackup: true, migratedFromVersion: 1 });
    expect(result.state?.schemaVersion).toBe(2);
    expect(result.state?.pet.coins).toBe(321);
    expect(result.state?.pet.genetics.appearance).toEqual(v1['pet']['genetics']['appearance']);
    expect(await snapshotFiles(dir)).toEqual(before);
  });

  it('save.json 不存在但 save.bak 存在：自 save.bak 還原', async () => {
    const dir = await tempDir();
    await writeFile(file(dir, 'backup'), JSON.stringify(stateWithCoins(42)), 'utf8');
    const result = await new JsonGameRepository({ directory: dir }).loadWithDiagnostics();
    expect(result).toMatchObject({ source: 'backup', recoveredFromBackup: true });
    expect(result.state?.pet.coins).toBe(42);
  });

  it('雙檔皆損毀：拋 SaveCorruptedError（列出兩檔原因），絕不覆寫原始壞檔', async () => {
    const dir = await tempDir();
    await writeFile(file(dir, 'main'), '{ "schemaVersion": 2', 'utf8');
    await writeFile(file(dir, 'backup'), 'not json at all', 'utf8');
    const before = await snapshotFiles(dir);
    const error = await new JsonGameRepository({ directory: dir }).load().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SaveCorruptedError);
    expect(Object.keys((error as SaveCorruptedError).failures).sort()).toEqual([SAVE_FILE_NAMES.backup, SAVE_FILE_NAMES.main].sort());
    expect(await snapshotFiles(dir)).toEqual(before);
  });

  it('救援後下次存檔：損毀之 save.json 不得覆寫 save.bak', async () => {
    const dir = await tempDir();
    const repo = new JsonGameRepository({ directory: dir });
    await repo.save(stateWithCoins(100));
    await repo.save(stateWithCoins(200));
    await writeFile(file(dir, 'main'), 'garbage', 'utf8');
    const recovered = await repo.load();
    await repo.save({ ...recovered!, pet: { ...recovered!.pet, coins: 101 } });
    expect(JSON.parse((await readOrNull(file(dir, 'backup')))!).pet.coins).toBe(100);
    expect(JSON.parse((await readOrNull(file(dir, 'main')))!).pet.coins).toBe(101);
  });

  it('容忍 save.json 開頭 UTF-8 BOM', async () => {
    const dir = await tempDir();
    await writeFile(file(dir, 'main'), `﻿${JSON.stringify(stateWithCoins(9))}`, 'utf8');
    expect((await new JsonGameRepository({ directory: dir }).load())?.pet.coins).toBe(9);
  });

  it('save.json 為未知更高版本（schemaVersion 3）：Fail-Closed 拒絕，不回退 save.bak、不寫任何檔案', async () => {
    const dir = await tempDir();
    const future = mutable(stateWithCoins(1));
    future['schemaVersion'] = 3;
    await writeFile(file(dir, 'main'), JSON.stringify(future), 'utf8');
    await writeFile(file(dir, 'backup'), JSON.stringify(stateWithCoins(2)), 'utf8');
    const before = await snapshotFiles(dir);
    const error = await new JsonGameRepository({ directory: dir }).load().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SaveMigrationError);
    expect((error as SaveMigrationError).code).toBe('UNSUPPORTED_SCHEMA_VERSION');
    expect(await snapshotFiles(dir)).toEqual(before);
  });
});

describe('Q3-A：v1 遷移前建立 save.v1.bak，絕不覆寫既有 save.bak', () => {
  it('v1 save.json：建立原始未改動之 save.v1.bak、升級寫回 v2，既有 save.bak 位元組不變且外觀／個性零重置', async () => {
    const dir = await tempDir();
    const original = stateWithCoins(555);
    const v1 = makeV1Save(original);
    const v1Text = JSON.stringify(v1, null, 1);
    await writeFile(file(dir, 'main'), v1Text, 'utf8');
    const existingBackup = JSON.stringify(stateWithCoins(444));
    await writeFile(file(dir, 'backup'), existingBackup, 'utf8');

    const repo = new JsonGameRepository({ directory: dir });
    const result = await repo.loadWithDiagnostics();
    expect(result).toMatchObject({ source: 'main', recoveredFromBackup: false, migratedFromVersion: 1, v1BackupCreated: true });
    expect(await readOrNull(file(dir, 'v1Backup'))).toBe(v1Text);
    expect(await readOrNull(file(dir, 'backup'))).toBe(existingBackup);
    expect(await readOrNull(file(dir, 'temp'))).toBeNull();

    const upgraded = JSON.parse((await readOrNull(file(dir, 'main')))!);
    expect(upgraded.schemaVersion).toBe(2);
    expect(validateGameState(upgraded)).toBeDefined();
    expect(upgraded).toEqual(result.state);
    for (const s of [result.state!, upgraded as GameState]) {
      expect(s.pet.genetics.seed).toBe(original.pet.genetics.seed);
      expect(s.pet.genetics.appearance).toEqual(original.pet.genetics.appearance);
      expect(s.pet.basePersonality).toEqual(original.pet.basePersonality);
      expect(s.pet.quirks).toEqual(original.pet.quirks);
      expect(s.pet.coins).toBe(555);
      expect(s.pet.inventory).toEqual(original.pet.inventory);
      expect(s.pet.lastSimulatedAt).toBe(original.pet.lastSimulatedAt);
    }

    const second = await new JsonGameRepository({ directory: dir }).loadWithDiagnostics();
    expect(second).toMatchObject({ source: 'main', migratedFromVersion: null, v1BackupCreated: false });
    expect(second.state).toEqual(result.state);
  });

  it('save.v1.bak 已存在時絕不覆寫', async () => {
    const dir = await tempDir();
    await writeFile(file(dir, 'v1Backup'), 'earlier original v1', 'utf8');
    await writeFile(file(dir, 'main'), JSON.stringify(makeV1Save()), 'utf8');
    const result = await new JsonGameRepository({ directory: dir }).loadWithDiagnostics();
    expect(result).toMatchObject({ migratedFromVersion: 1, v1BackupCreated: false });
    expect(await readOrNull(file(dir, 'v1Backup'))).toBe('earlier original v1');
  });

  it('v1 遷移失敗：回退 save.bak（v2），save.json 與 save.bak 均不被覆寫', async () => {
    const dir = await tempDir();
    const v1 = makeV1Save();
    v1['pet']['health'] = 5;
    await writeFile(file(dir, 'main'), JSON.stringify(v1), 'utf8');
    await writeFile(file(dir, 'backup'), JSON.stringify(stateWithCoins(808)), 'utf8');
    const before = await snapshotFiles(dir);
    const result = await new JsonGameRepository({ directory: dir }).loadWithDiagnostics();
    expect(result).toMatchObject({ source: 'backup', recoveredFromBackup: true, migratedFromVersion: null, v1BackupCreated: true });
    expect(result.state?.pet.coins).toBe(808);
    const after = await snapshotFiles(dir);
    expect(after['main']).toBe(before['main']);
    expect(after['backup']).toBe(before['backup']);
    expect(after['v1Backup']).toBe(before['main']);
    expect(after['temp']).toBeNull();
  });

  it('v1 遷移失敗且 save.bak 亦為 v1：save.bak 經遷移後採用', async () => {
    const dir = await tempDir();
    const broken = makeV1Save();
    broken['pet']['needs']['mood'] = 150;
    await writeFile(file(dir, 'main'), JSON.stringify(broken), 'utf8');
    await writeFile(file(dir, 'backup'), JSON.stringify(makeV1Save(stateWithCoins(77))), 'utf8');
    const result = await new JsonGameRepository({ directory: dir }).loadWithDiagnostics();
    expect(result).toMatchObject({ source: 'backup', recoveredFromBackup: true, migratedFromVersion: 1 });
    expect(result.state?.pet.coins).toBe(77);
  });

  it('v1 遷移失敗且無可用 save.bak：拋 SaveMigrationError，不覆寫任何檔案（零外觀重置）', async () => {
    const dir = await tempDir();
    const v1 = makeV1Save();
    delete v1['pet']['genetics']['appearance']['ears'];
    const text = JSON.stringify(v1);
    await writeFile(file(dir, 'main'), text, 'utf8');
    await writeFile(file(dir, 'backup'), 'corrupted', 'utf8');
    const error = await new JsonGameRepository({ directory: dir }).load().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(SaveMigrationError);
    expect((error as SaveMigrationError).code).toBe('MIGRATION_FAILED');
    expect((error as SaveMigrationError).fromVersion).toBe(1);
    const after = await snapshotFiles(dir);
    expect(after['main']).toBe(text);
    expect(after['backup']).toBe('corrupted');
    expect(after['v1Backup']).toBe(text);
    expect(after['temp']).toBeNull();
  });
});

describe('CR-03：initializeIfAbsent 於資料夾互斥區段內原子首次初始化', () => {
  it('空資料夾：建立第一份存檔（無 save.bak、無殘留 save.tmp）', async () => {
    const dir = join(await tempDir(), 'fresh');
    const repo = new JsonGameRepository({ directory: dir });
    expect(await repo.initializeIfAbsent(stateWithCoins(111))).toEqual({ created: true });
    const files = await snapshotFiles(dir);
    expect(files['backup']).toBeNull();
    expect(files['temp']).toBeNull();
    expect((await repo.load())?.pet.coins).toBe(111);
  });

  it('既有存檔：不寫入新狀態，回傳既有診斷且三檔位元組不變', async () => {
    const dir = await tempDir();
    const repo = new JsonGameRepository({ directory: dir });
    await repo.save(stateWithCoins(100));
    await repo.save(stateWithCoins(200));
    const before = await snapshotFiles(dir);
    const result = await new JsonGameRepository({ directory: dir }).initializeIfAbsent(stateWithCoins(999));
    expect(result.created).toBe(false);
    if (result.created) throw new Error('unreachable');
    expect(result.existing).toMatchObject({ source: 'main', recoveredFromBackup: false });
    expect(result.existing.state.pet.coins).toBe(200);
    expect(await snapshotFiles(dir)).toEqual(before);
  });

  it('僅 save.bak 可用（save.json 損毀）：視為既有存檔，不覆寫', async () => {
    const dir = await tempDir();
    const repo = new JsonGameRepository({ directory: dir });
    await repo.save(stateWithCoins(100));
    await repo.save(stateWithCoins(200));
    await writeFile(file(dir, 'main'), '{"schemaVersion":2,', 'utf8');
    const before = await snapshotFiles(dir);
    const result = await repo.initializeIfAbsent(stateWithCoins(999));
    expect(result).toMatchObject({ created: false, existing: { source: 'backup', recoveredFromBackup: true } });
    expect(await snapshotFiles(dir)).toEqual(before);
  });

  it('雙檔損毀／未支援版本：Fail-Closed 拋錯，不覆寫', async () => {
    const dir = await tempDir();
    await writeFile(file(dir, 'main'), 'broken-main', 'utf8');
    await writeFile(file(dir, 'backup'), 'broken-backup', 'utf8');
    const before = await snapshotFiles(dir);
    await expect(new JsonGameRepository({ directory: dir }).initializeIfAbsent(stateWithCoins(1))).rejects.toBeInstanceOf(SaveCorruptedError);
    expect(await snapshotFiles(dir)).toEqual(before);

    const dir2 = await tempDir();
    await writeFile(file(dir2, 'main'), JSON.stringify({ ...mutable(makeGameState()), schemaVersion: 3 }), 'utf8');
    const before2 = await snapshotFiles(dir2);
    await expect(new JsonGameRepository({ directory: dir2 }).initializeIfAbsent(stateWithCoins(1))).rejects.toBeInstanceOf(SaveMigrationError);
    expect(await snapshotFiles(dir2)).toEqual(before2);
  });

  it('v1 主檔：依 Q3-A 建立 save.v1.bak 並遷移，回傳既有存檔且不寫入新狀態', async () => {
    const dir = await tempDir();
    await writeFile(file(dir, 'main'), JSON.stringify(makeV1Save(stateWithCoins(321))), 'utf8');
    const result = await new JsonGameRepository({ directory: dir }).initializeIfAbsent(stateWithCoins(999));
    expect(result).toMatchObject({ created: false, existing: { migratedFromVersion: 1, v1BackupCreated: true } });
    expect((await new JsonGameRepository({ directory: dir }).load())?.pet.coins).toBe(321);
  });

  it('多個 Repository 實例並行對同一空資料夾初始化：恰一個 created，其餘回傳勝出者狀態，最終主檔為勝出者', async () => {
    const dir = await tempDir();
    const coins = [11, 22, 33, 44];
    const results = await Promise.all(
      coins.map((c) => new JsonGameRepository({ directory: dir }).initializeIfAbsent(stateWithCoins(c))),
    );
    const winners = results.map((r, i) => (r.created ? coins[i] : null)).filter((c) => c !== null);
    expect(winners).toHaveLength(1);
    for (const r of results) {
      if (!r.created) expect(r.existing.state.pet.coins).toBe(winners[0]);
    }
    const files = await snapshotFiles(dir);
    expect(files['backup']).toBeNull();
    expect(files['temp']).toBeNull();
    expect((await new JsonGameRepository({ directory: dir }).load())?.pet.coins).toBe(winners[0]);
  });
});
