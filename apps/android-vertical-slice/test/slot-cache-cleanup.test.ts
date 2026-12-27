/**
 * #395：啟動時清掉上次程序留下的槽位暫存圖。
 * App.tsx／parts-assets.ts 匯入 React Native，純 Node 無法載入；接線以原文比對。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createStartupSlotCleanup } from '../src/compose/slot-cache-cleanup';

const source = (...path: string[]): string => readFileSync(join(import.meta.dirname, '..', ...path), 'utf8').replaceAll('\r\n', '\n');

describe('啟動時清除槽位暫存圖（#395）', () => {
  it('清完才往下走', async () => {
    const log: string[] = [];
    let finish = (): void => undefined;
    const cleanup = createStartupSlotCleanup(
      () => new Promise<void>((resolve) => (finish = () => (log.push('cleared'), resolve()))),
      () => undefined,
    );
    const startup = cleanup().then(() => log.push('write'));
    await new Promise((r) => setTimeout(r, 0));
    expect(log).toEqual([]);
    finish();
    await startup;
    expect(log).toEqual(['cleared', 'write']);
  });

  it('只清一次：清理中與清完後再呼叫都不重刪', async () => {
    let calls = 0;
    const cleanup = createStartupSlotCleanup(async () => void calls++, () => undefined);
    await Promise.all([cleanup(), cleanup()]);
    await cleanup();
    expect(calls).toBe(1);
  });

  it.each([
    ['非同步失敗', () => Promise.reject(new Error('無法刪除'))],
    ['同步丟錯', (): Promise<unknown> => {
      throw new Error('無法刪除');
    }],
  ])('%s：只寫一次警告、不中斷、不重試', async (_name, clear) => {
    const warnings: string[] = [];
    let calls = 0;
    const cleanup = createStartupSlotCleanup(() => (calls++, clear()), (m) => warnings.push(m));
    await expect(cleanup()).resolves.toBeUndefined();
    await expect(cleanup()).resolves.toBeUndefined();
    expect(calls).toBe(1);
    expect(warnings).toEqual(['清除上次留下的槽位暫存圖失敗：無法刪除']);
  });

  it('App 啟動流程先等清理完成，才建立合成環境與畫面；接到原生 clear', () => {
    const app = source('src', 'App.tsx');
    const startup = app.slice(app.indexOf('async function startup()'), app.indexOf('export default function App()'));
    const at = startup.indexOf('await clearStaleSlotFiles();');
    expect(at).toBeGreaterThan(-1);
    expect(at).toBeLessThan(startup.indexOf('installRnComposeEnv();'));
    expect(at).toBeLessThan(startup.indexOf("phase: 'ready'"));
    expect(app.match(/clearStaleSlotFiles\(/g)).toHaveLength(1);
    const assets = source('src', 'compose', 'parts-assets.ts');
    expect(assets).toContain('export const clearStaleSlotFiles = createStartupSlotCleanup(');
    expect(assets).toContain('await m.clear();');
  });
});
