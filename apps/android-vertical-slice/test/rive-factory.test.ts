import { beforeEach, describe, expect, it, vi } from 'vitest';

const fromBytes = vi.hoisted(() => vi.fn());
vi.mock('@rive-app/react-native', () => ({ RiveFileFactory: { fromBytes } }));

import { riveFactory } from '../src/rive-stage/rive-factory';

beforeEach(() => {
  fromBytes.mockReset();
});

describe('riveFactory（真實工廠轉交套件的參數）', () => {
  it('M-395-7：預檢不帶任何圖片，回傳檔案供呼叫端釋放', async () => {
    const file = { dispose: vi.fn() };
    fromBytes.mockResolvedValue(file);
    const bytes = new ArrayBuffer(8);
    expect(await riveFactory.preflight(bytes)).toBe(file);
    expect(fromBytes.mock.calls).toEqual([[bytes, undefined, false]]);
  });

  it('M-395-7：套件解析失敗時，預檢把錯誤往外傳', async () => {
    fromBytes.mockRejectedValue(new Error('Failed to load Rive file'));
    await expect(riveFactory.preflight(new ArrayBuffer(8))).rejects.toThrow('Failed to load Rive file');
  });

  it('正式載入仍以 sourceUrl 帶入圖片', async () => {
    fromBytes.mockResolvedValue({});
    const bytes = new ArrayBuffer(8);
    await riveFactory.fromBytes(bytes, { 'a-1': { sourceUrl: 'file:///a.png', fileName: 'a.png', dispose: () => undefined } });
    expect(fromBytes.mock.calls).toEqual([[bytes, { 'a-1': { sourceUrl: 'file:///a.png', type: 'image' } }, false]]);
  });
});
