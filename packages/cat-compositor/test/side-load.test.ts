// SHINUAN-ART-SIDEWALK-03（#292）B1-b：手機與網頁共用的側面載入規則。
// 開發自測不等於獨立 QA 驗收。

import { describe, expect, it } from 'vitest';
import type { PetAppearance } from '../../contracts/src/index';
import { ALL_STAGE_SLOT_NAMES, SIDE_SLOT_NAMES } from '../src/constants';
import { SIDE_LAYER_NAMES } from '../src/side-assets';
import {
  DEFAULT_SIDE_LOAD_OPTIONS,
  SIDE_WALK_LOAD_OPTIONS,
  checkSideAssets,
  planSideLoad,
  resolveSideLoadOptions,
  resolveSideReady,
  runWithSideFallback,
  sideCacheId,
  type SideLoadOptions,
} from '../src/side-load';
import { listSideLayersToPreload } from '../src/side-preload';

const look = {
  head: 'standard_round',
  ears: 'pointed_medium',
  eyes: 'almond',
  pupilColor: 'amber',
  coatPattern: 'calico',
  tail: 'long_straight',
  body: 'normal',
  colorParams: { primaryHex: '#E89246', secondaryHex: '#2E2E2E', lightnessDelta: 0, saturationDelta: 0 },
} as unknown as PetAppearance;
const everyLayer = { has: () => true };
const on = resolveSideLoadOptions({ enabled: true });

describe('開關與尺寸', () => {
  it('預設關閉、512', () => {
    expect(DEFAULT_SIDE_LOAD_OPTIONS).toEqual({ enabled: false, resolution: 512 });
    expect(resolveSideLoadOptions()).toEqual({ enabled: false, resolution: 512 });
    expect(resolveSideLoadOptions({ enabled: true, resolution: 1024 })).toEqual({ enabled: true, resolution: 1024 });
  });

  it('只有明確的 true 才啟用；不支援的尺寸拋錯', () => {
    expect(resolveSideLoadOptions({ enabled: 'true' as unknown as boolean }).enabled).toBe(false);
    expect(() => resolveSideLoadOptions({ resolution: 256 as unknown as 512 })).toThrow(/256/);
  });

  it('快取識別：關閉沿用原值；啟用時依尺寸區分', () => {
    const ids = [
      sideCacheId('cat', resolveSideLoadOptions()),
      sideCacheId('cat', resolveSideLoadOptions({ resolution: 1024 })),
      sideCacheId('cat', on),
      sideCacheId('cat', resolveSideLoadOptions({ enabled: true, resolution: 1024 })),
    ];
    expect(ids.slice(0, 2)).toEqual(['cat', 'cat']);
    expect(new Set(ids).size).toBe(3);
    expect(sideCacheId('other', on)).not.toBe(ids[2]);
  });
});

describe('全缺／缺一張／齊全', () => {
  it('素材檢查；清單外的名稱不影響結果', () => {
    expect(checkSideAssets(['head__flat_face__fur_base'])).toEqual({ status: 'absent', missing: SIDE_LAYER_NAMES });
    expect(checkSideAssets(SIDE_LAYER_NAMES)).toEqual({ status: 'complete', missing: [] });
    const others = [...SIDE_LAYER_NAMES.slice(1), 'side_unknown__x__y'];
    expect(checkSideAssets(others)).toEqual({ status: 'incomplete', missing: [SIDE_LAYER_NAMES[0]] });
    expect(checkSideAssets(SIDE_LAYER_NAMES.slice(0, 1)).status).toBe('incomplete');
  });

  it('關閉：不載入，也不查詢可用檔案', () => {
    const availableNames: Iterable<string> = {
      [Symbol.iterator]() {
        throw new Error('關閉時不應讀取檔案清單');
      },
    };
    const plan = planSideLoad({ options: resolveSideLoadOptions(), availableNames, appearance: look, mainLayerKeys: everyLayer });
    expect(plan).toEqual({ layers: null, reason: 'disabled' });
  });

  it('全缺：不啟用；缺任何一張：拋錯並列出檔名，即使這隻貓用不到', () => {
    const plan = (availableNames: readonly string[]) => planSideLoad({ options: on, availableNames, appearance: look, mainLayerKeys: everyLayer });
    expect(plan([])).toEqual({ layers: null, reason: 'assets-absent' });
    const unused = 'side_tail__fluffy_plume__fur_base';
    expect(listSideLayersToPreload(look, everyLayer)).not.toContain(unused);
    expect(() => plan(SIDE_LAYER_NAMES.filter((n) => n !== unused))).toThrow(`缺 1／325 張：${unused}.png`);
  });

  it.each(['short', 'long'] as const)('齊全（%s）：清單等於 listSideLayersToPreload，並帶出尺寸', (coatLength) => {
    const plan = planSideLoad({
      options: resolveSideLoadOptions({ enabled: true, resolution: 512 }),
      availableNames: SIDE_LAYER_NAMES,
      appearance: look,
      mainLayerKeys: everyLayer,
      visualOptions: { coatLength },
    });
    expect(plan).toEqual({ layers: listSideLayersToPreload(look, everyLayer, { coatLength }), resolution: 512 });
    expect(plan.layers!.some((n) => n.startsWith('side_chest_ruff'))).toBe(coatLength === 'long');
    expect(plan.layers!.length).toBeLessThan(SIDE_LAYER_NAMES.length / 4);
  });
});

describe('resolveSideReady', () => {
  it('齊全為 true；只有正面槽為 false', () => {
    expect(resolveSideReady([...ALL_STAGE_SLOT_NAMES, ...SIDE_SLOT_NAMES])).toBe(true);
    expect(resolveSideReady(ALL_STAGE_SLOT_NAMES)).toBe(false);
  });

  it('缺任何一個都拋錯；數量湊滿 20 但名稱不對也不算齊全', () => {
    for (const lost of SIDE_SLOT_NAMES) {
      const rest = SIDE_SLOT_NAMES.filter((n) => n !== lost);
      expect(() => resolveSideReady(rest), lost).toThrow(lost);
      expect(() => resolveSideReady([...rest, 'slot_side_unknown']), lost).toThrow(lost);
      expect(() => resolveSideReady([...rest, rest[0]!]), lost).toThrow(lost);
    }
  });
});

describe('SIDE_WALK_LOAD_OPTIONS', () => {
  it('首頁與放養共用同一個不可變物件，尺寸 512', () => {
    expect(SIDE_WALK_LOAD_OPTIONS.resolution).toBe(512);
    expect(Object.isFrozen(SIDE_WALK_LOAD_OPTIONS)).toBe(true);
  });

  it('已開啟；未指定選項時的預設仍為關閉', () => {
    expect(SIDE_WALK_LOAD_OPTIONS.enabled).toBe(true);
    expect(resolveSideLoadOptions().enabled).toBe(false);
  });
});

describe('runWithSideFallback', () => {
  const off = resolveSideLoadOptions({ resolution: 1024 });
  const wide = resolveSideLoadOptions({ enabled: true, resolution: 1024 });
  const cancelled = new Error('ERR_CANCELLED');
  /** 依序執行 results；Error 代表該次失敗。 */
  const run = async (options: Partial<SideLoadOptions>, results: unknown[]) => {
    const calls: SideLoadOptions[] = [];
    const warnings: unknown[] = [];
    const queue = [...results];
    const outcome = await runWithSideFallback(
      options,
      async (o) => {
        calls.push(o);
        const r = queue.shift();
        if (r instanceof Error) throw r;
        return r;
      },
      { isCancelled: (e) => e === cancelled, onFallback: (e) => warnings.push(e) },
    ).then(
      (value) => ({ value }),
      (error: unknown) => ({ error }),
    );
    return { outcome, calls, warnings };
  };

  it('成功（含素材全缺而只回正面圖）：只執行一次，不警告', async () => {
    expect(await run(wide, ['ok'])).toEqual({ outcome: { value: 'ok' }, calls: [wide], warnings: [] });
  });

  it.each(['缺一張', '合成失敗', '載入 44 槽失敗'])('%s：警告一次，改以正面圖再試一次', async (message) => {
    const e = new Error(message);
    expect(await run(wide, [e, 'front'])).toEqual({ outcome: { value: 'front' }, calls: [wide, off], warnings: [e] });
  });

  it('同步拋錯也會退回正面圖', async () => {
    const seen: boolean[] = [];
    const value = await runWithSideFallback(
      wide,
      (o) => {
        seen.push(o.enabled);
        if (o.enabled) throw new Error('mount');
        return Promise.resolve('front');
      },
      { isCancelled: () => false, onFallback: () => undefined },
    );
    expect([value, ...seen]).toEqual(['front', true, false]);
  });

  it('已取消：不重試、不警告，原樣拋出', async () => {
    expect(await run(wide, [cancelled, 'x'])).toEqual({ outcome: { error: cancelled }, calls: [wide], warnings: [] });
  });

  it('正面圖也失敗：拋出正面的錯誤，不再重試；重試時取消照取消處理', async () => {
    const [first, second] = [new Error('side'), new Error('front')];
    expect(await run(wide, [first, second, 'x'])).toEqual({ outcome: { error: second }, calls: [wide, off], warnings: [first] });
    expect((await run(wide, [first, cancelled, 'x'])).outcome).toEqual({ error: cancelled });
  });

  it('側面圖本來就關閉：失敗時不重試', async () => {
    const e = new Error('front');
    expect(await run({}, [e, 'x'])).toEqual({ outcome: { error: e }, calls: [resolveSideLoadOptions()], warnings: [] });
  });
});
