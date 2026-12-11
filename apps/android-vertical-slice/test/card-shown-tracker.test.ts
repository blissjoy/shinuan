import { describe, expect, it } from 'vitest';
import { createCardShownTracker } from '../src/perf/card-shown-tracker';

describe('#194 卡牌已顯示張數紀錄', () => {
  it('初始為 0；onLoad 才增加', () => {
    const t = createCardShownTracker();
    expect(t.count()).toBe(0);
    t.markLoaded('k1');
    expect(t.count()).toBe(1);
    t.markLoaded('k2');
    expect(t.count()).toBe(2);
  });

  it('onError 不計入', () => {
    const t = createCardShownTracker();
    t.markError('k1');
    expect(t.count()).toBe(0);
    t.markLoaded('k2');
    t.markError('k3');
    expect(t.count()).toBe(1);
  });

  it('同 kittenId 重複 onLoad 不重算', () => {
    const t = createCardShownTracker();
    t.markLoaded('k1');
    t.markLoaded('k1');
    t.markLoaded('k1');
    expect(t.count()).toBe(1);
  });

  it('同一隻先 onError 後 onLoad 仍計 1', () => {
    const t = createCardShownTracker();
    t.markError('k1');
    t.markLoaded('k1');
    expect(t.count()).toBe(1);
  });

  it('reset 歸零，之後同一隻可再計', () => {
    const t = createCardShownTracker();
    t.markLoaded('k1');
    t.markLoaded('k2');
    t.reset();
    expect(t.count()).toBe(0);
    t.markLoaded('k1');
    expect(t.count()).toBe(1);
  });
});
