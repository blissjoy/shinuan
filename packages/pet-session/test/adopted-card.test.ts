import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADOPTED_CARD, createAdoptedCardTimer } from '../src/index';

describe('領養完成畫面的關閉時機（#404）', () => {
  const onDone = vi.fn();
  const open = () =>
    createAdoptedCardTimer({ setTimer: (fn, ms) => setTimeout(fn, ms), clearTimer: (h) => clearTimeout(h as never), onDone });
  beforeEach(() => {
    vi.useFakeTimers();
    onDone.mockClear();
  });
  afterEach(() => vi.useRealTimers());

  it('貓先準備好：仍顯示滿最短時間才關', () => {
    open().settled(true);
    vi.advanceTimersByTime(ADOPTED_CARD.ms - 1);
    expect(onDone).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('貓還沒準備好：時間到或點擊都不關，準備好當下才關', () => {
    const card = open();
    card.tap();
    vi.advanceTimersByTime(ADOPTED_CARD.ms * 2);
    expect(onDone).not.toHaveBeenCalled();
    card.settled(true);
    expect(onDone).toHaveBeenCalledTimes(1);
    vi.runAllTimers();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('貓準備好後點一下立即關', () => {
    const card = open();
    card.settled(true);
    card.tap();
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('開啟當下還留著上一隻貓的就緒狀態：新貓開始載入後改為等待新貓', () => {
    const card = open();
    card.settled(true);
    card.settled(false);
    vi.advanceTimersByTime(ADOPTED_CARD.ms);
    expect(onDone).not.toHaveBeenCalled();
    card.settled(true);
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('一直沒準備好：最久時間到就關；中途離開則不再通知', () => {
    open();
    vi.advanceTimersByTime(ADOPTED_CARD.maxMs);
    expect(onDone).toHaveBeenCalledTimes(1);
    open().dispose();
    vi.runAllTimers();
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});
