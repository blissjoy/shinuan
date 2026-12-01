/**
 * SHINUAN-S3-02 `@shinuan/storage-json` 存檔資料夾程序內跨實例互斥回歸測試（PR #61 Code Review CR-02）。
 *
 * 涵蓋：兩個不同 `JsonGameRepository` 實例指向同一資料夾之並行存檔、並行 v1 遷移讀檔與存檔，
 * 各自之檔案操作不交錯（每次操作為連續區段）、最終檔案一致且無殘留 save.tmp；路徑正規化（相對／絕對、
 * Windows 大小寫）視為同一把鎖；不同資料夾互不阻塞；失敗不阻塞後續、佇列清空後釋放。
 */
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { setImmediate as tick } from 'node:timers/promises';
import { afterEach, describe, expect, it } from 'vitest';
import type { GameState } from '@shinuan/contracts';
import {
  JsonGameRepository,
  SAVE_FILE_NAMES,
  activeSaveDirectoryLockCount,
  nodeJsonStorageFileOps,
  saveDirectoryLockKey,
  withSaveDirectoryLock,
  type JsonStorageFileOps,
} from '../src/index';
import { makeGameState, makeV1Save, mutable } from '../../game-core/test/save-helpers';

const dirs: string[] = [];

async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'shinuan-storage-lock-'));
  dirs.push(dir);
  return dir;
}

afterEach(async () => {
  while (dirs.length > 0) await rm(dirs.pop()!, { recursive: true, force: true });
});

function file(dir: string, role: keyof typeof SAVE_FILE_NAMES): string {
  return join(dir, SAVE_FILE_NAMES[role]);
}

function stateWithCoins(coins: number): GameState {
  const s = mutable(makeGameState());
  s['pet']['coins'] = coins;
  return s as GameState;
}

interface LogEntry {
  readonly tag: string;
  readonly op: string;
}

/**
 * 記錄每個檔案操作之開始與結束（以實例標籤區分），並於每個操作中讓出事件迴圈數次，
 * 盡量製造交錯機會；若無跨實例互斥，兩實例之操作必然穿插。
 */
function tracingOps(tag: string, log: LogEntry[]): JsonStorageFileOps {
  const wrap =
    <A extends unknown[], R>(op: string, fn: (...args: A) => Promise<R>) =>
    async (...args: A): Promise<R> => {
      log.push({ tag, op: `${op}:start` });
      for (let i = 0; i < 3; i += 1) await tick();
      try {
        return await fn(...args);
      } finally {
        log.push({ tag, op: `${op}:end` });
      }
    };
  const base = nodeJsonStorageFileOps;
  return {
    readText: wrap('readText', base.readText),
    writeTextDurable: wrap('writeTextDurable', base.writeTextDurable),
    copyFile: wrap('copyFile', base.copyFile),
    copyFileIfAbsent: wrap('copyFileIfAbsent', base.copyFileIfAbsent),
    rename: wrap('rename', base.rename),
    removeIfExists: wrap('removeIfExists', base.removeIfExists),
    ensureDir: wrap('ensureDir', base.ensureDir),
  };
}

/** 將記錄依實例切成連續區段；互斥正確時每個實例的每次公開操作只會形成一個連續區段。 */
function segments(log: readonly LogEntry[]): string[] {
  const out: string[] = [];
  for (const entry of log) if (out[out.length - 1] !== entry.tag) out.push(entry.tag);
  return out;
}

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve!: () => void;
  const promise = new Promise<void>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe('CR-02：同一資料夾之不同 Repository 實例跨實例互斥', () => {
  it('兩個不同實例並行存檔：檔案操作不交錯，最終 save.json／save.bak 為依序提交之結果，無殘留 save.tmp', async () => {
    const dir = await tempDir();
    const log: LogEntry[] = [];
    const a = new JsonGameRepository({ directory: dir, fileOps: tracingOps('A', log) });
    const b = new JsonGameRepository({ directory: dir, fileOps: tracingOps('B', log) });
    await Promise.all([a.save(stateWithCoins(111)), b.save(stateWithCoins(222))]);

    expect(segments(log)).toEqual(['A', 'B']);
    const main = JSON.parse(await readFile(file(dir, 'main'), 'utf8')) as GameState;
    const backup = JSON.parse(await readFile(file(dir, 'backup'), 'utf8')) as GameState;
    expect(main.pet.coins).toBe(222);
    expect(backup.pet.coins).toBe(111);
    expect(existsSync(file(dir, 'temp'))).toBe(false);
    expect(activeSaveDirectoryLockCount()).toBe(0);
  });

  it('多個不同實例並行存檔 5 筆：依呼叫順序逐筆提交、每筆區段連續，最終為最後一筆', async () => {
    const dir = await tempDir();
    const log: LogEntry[] = [];
    const tags = ['A', 'B', 'C', 'D', 'E'];
    const repos = tags.map((tag) => new JsonGameRepository({ directory: dir, fileOps: tracingOps(tag, log) }));
    await Promise.all(repos.map((repo, i) => repo.save(stateWithCoins(100 + i))));
    expect(segments(log)).toEqual(tags);
    expect((JSON.parse(await readFile(file(dir, 'main'), 'utf8')) as GameState).pet.coins).toBe(104);
    expect((JSON.parse(await readFile(file(dir, 'backup'), 'utf8')) as GameState).pet.coins).toBe(103);
    expect(existsSync(file(dir, 'temp'))).toBe(false);
  });

  it('v1 遷移讀檔（A）與另一實例存檔（B）並行：遷移寫檔與存檔不交錯；save.v1.bak 保留原始 v1，最終為 B 之內容', async () => {
    const dir = await tempDir();
    const v1Text = JSON.stringify(makeV1Save(stateWithCoins(55)));
    await writeFile(file(dir, 'main'), v1Text, 'utf8');
    const log: LogEntry[] = [];
    const a = new JsonGameRepository({ directory: dir, fileOps: tracingOps('A', log) });
    const b = new JsonGameRepository({ directory: dir, fileOps: tracingOps('B', log) });
    const [loaded] = await Promise.all([a.loadWithDiagnostics(), b.save(stateWithCoins(66))]);

    expect(segments(log)).toEqual(['A', 'B']);
    expect(loaded).toMatchObject({ source: 'main', migratedFromVersion: 1, v1BackupCreated: true });
    expect(loaded.state?.pet.coins).toBe(55);
    expect(await readFile(file(dir, 'v1Backup'), 'utf8')).toBe(v1Text);
    // A 之遷移寫檔已將 v2(55) 寫入 save.json；B 再存檔時將其備份為 save.bak
    expect((JSON.parse(await readFile(file(dir, 'backup'), 'utf8')) as GameState).pet.coins).toBe(55);
    expect((JSON.parse(await readFile(file(dir, 'main'), 'utf8')) as GameState).pet.coins).toBe(66);
    expect(existsSync(file(dir, 'temp'))).toBe(false);
  });

  it('存檔（A）與另一實例讀檔（B）並行：B 讀到的是 A 完整提交後之內容，而非半途狀態', async () => {
    const dir = await tempDir();
    await new JsonGameRepository({ directory: dir }).save(stateWithCoins(10));
    const log: LogEntry[] = [];
    const a = new JsonGameRepository({ directory: dir, fileOps: tracingOps('A', log) });
    const b = new JsonGameRepository({ directory: dir, fileOps: tracingOps('B', log) });
    const [, loaded] = await Promise.all([a.save(stateWithCoins(20)), b.loadWithDiagnostics()]);
    expect(segments(log)).toEqual(['A', 'B']);
    expect(loaded).toMatchObject({ source: 'main', recoveredFromBackup: false });
    expect(loaded.state?.pet.coins).toBe(20);
  });

  it('前一操作失敗（驗證不通過）不阻塞同資料夾其他實例之後續存檔', async () => {
    const dir = await tempDir();
    const bad = mutable(makeGameState());
    bad['pet']['needs']['mood'] = 999;
    const results = await Promise.allSettled([
      new JsonGameRepository({ directory: dir }).save(bad as GameState),
      new JsonGameRepository({ directory: dir }).save(stateWithCoins(77)),
    ]);
    expect(results[0]!.status).toBe('rejected');
    expect(results[1]!.status).toBe('fulfilled');
    expect((await new JsonGameRepository({ directory: dir }).load())?.pet.coins).toBe(77);
    expect(activeSaveDirectoryLockCount()).toBe(0);
  });
});

describe('withSaveDirectoryLock 鍵正規化與釋放', () => {
  it('相對路徑與絕對路徑視為同一資料夾；Windows 不分大小寫', async () => {
    const dir = await tempDir();
    expect(saveDirectoryLockKey(relative(process.cwd(), dir))).toBe(saveDirectoryLockKey(dir));
    expect(saveDirectoryLockKey(join(dir, 'x', '..'))).toBe(saveDirectoryLockKey(dir));
    if (process.platform === 'win32') {
      expect(saveDirectoryLockKey(dir.toUpperCase())).toBe(saveDirectoryLockKey(dir.toLowerCase()));
    }
  });

  it('同資料夾（不同寫法）依序執行；不同資料夾互不阻塞；佇列清空後釋放', async () => {
    const dirA = await tempDir();
    const dirB = await tempDir();
    const gate = deferred();
    const order: string[] = [];
    const first = withSaveDirectoryLock(dirA, async () => {
      order.push('A1:start');
      await gate.promise;
      order.push('A1:end');
    });
    const second = withSaveDirectoryLock(join(dirA, '.'), async () => {
      order.push('A2');
    });
    // 不同資料夾：A1 仍被閘門卡住時即可完成
    await withSaveDirectoryLock(dirB, async () => {
      order.push('B');
    });
    expect(order).toEqual(['A1:start', 'B']);
    gate.resolve();
    await Promise.all([first, second]);
    expect(order).toEqual(['A1:start', 'B', 'A1:end', 'A2']);
    await tick();
    expect(activeSaveDirectoryLockCount()).toBe(0);
  });

  it('互斥區段內拋錯會傳回呼叫端，且不阻塞後續', async () => {
    const dir = await tempDir();
    const failing = withSaveDirectoryLock(dir, async () => {
      throw new Error('boom');
    });
    const after = withSaveDirectoryLock(dir, async () => 'ok');
    await expect(failing).rejects.toThrow('boom');
    await expect(after).resolves.toBe('ok');
  });
});
