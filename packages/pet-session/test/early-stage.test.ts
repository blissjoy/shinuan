import type { KittenView } from '@shinuan/adoption-flow';
import { describe, expect, it, vi } from 'vitest';
import { createEarlyStage, type EarlyStageFlow } from '../src/index';

/** 命名時提前製作貓家用圖的時機（TC-HOME-06）。開發自測不等於獨立 QA 驗收。 */
const cat = (kittenId: string): KittenView => ({ kitten: { kittenId } }) as unknown as KittenView;
const litter = { kittens: [cat('a'), cat('b')] } as unknown as EarlyStageFlow['litter'];
const at = (step: EarlyStageFlow['step'], id: string | null, adopted: string | null = null): EarlyStageFlow => ({
  step,
  litter,
  viewedKittenId: id,
  adopted: adopted === null ? null : ({ name: '小暖', kitten: cat(adopted) } as unknown as EarlyStageFlow['adopted']),
});

function setup(start: (k: KittenView) => Promise<unknown> = () => new Promise(() => undefined)) {
  const log: string[] = [];
  const onError = vi.fn();
  const stage = createEarlyStage({
    start: (k) => {
      log.push(`start ${k.kitten.kittenId}`);
      return start(k);
    },
    cancel: (k) => void log.push(`cancel ${k.kitten.kittenId}`),
    onError,
  });
  return { stage, log, onError };
}

describe('命名時提前製作貓家用圖', () => {
  it('進命名畫面才開始；同一隻不重複', () => {
    const { stage, log } = setup();
    stage.update(at('LITTER_RESULT', null));
    stage.update(at('VIEW_KITTEN', 'a'));
    expect(log).toEqual([]);
    stage.update(at('NAMING', 'a'));
    stage.update(at('NAMING', 'a'));
    expect(log).toEqual(['start a']);
  });

  it('領養同一隻：交給貓家，之後都不取消', () => {
    const { stage, log } = setup();
    stage.update(at('NAMING', 'a'));
    stage.update(at('ADOPTED', 'a', 'a'));
    stage.update(at('LITTER_RESULT', null));
    stage.dispose();
    expect(log).toEqual(['start a']);
  });

  it('返回上一步就取消；再進來重新製作', () => {
    const { stage, log } = setup();
    stage.update(at('NAMING', 'a'));
    stage.update(at('VIEW_KITTEN', 'a'));
    stage.update(at('NAMING', 'a'));
    expect(log).toEqual(['start a', 'cancel a', 'start a']);
  });

  it('改選別隻：先取消舊的再做新的；領養的不是製作中的那隻也取消', () => {
    const { stage, log } = setup();
    stage.update(at('NAMING', 'a'));
    stage.update(at('NAMING', 'b'));
    stage.update(at('ADOPTED', 'a', 'a'));
    expect(log).toEqual(['start a', 'cancel a', 'start b', 'cancel b']);
  });

  it('App 結束時取消一次', () => {
    const { stage, log } = setup();
    stage.update(at('NAMING', 'a'));
    stage.dispose();
    stage.dispose();
    expect(log).toEqual(['start a', 'cancel a']);
  });

  it.each([
    ['同步丟出', () => { throw new Error('壞了'); }],
    ['稍後失敗', () => Promise.reject(new Error('壞了'))],
  ])('製作失敗（%s）只通知一次，命名與領養照常，離開時仍釋放', async (_, start) => {
    const { stage, log, onError } = setup(start);
    stage.update(at('NAMING', 'a'));
    await Promise.resolve();
    await Promise.resolve();
    stage.update(at('NAMING', 'a'));
    expect(onError).toHaveBeenCalledTimes(1);
    stage.update(at('VIEW_KITTEN', 'a'));
    expect(log).toEqual(['start a', 'cancel a']);
  });

  it('取消後才到的失敗不通知', async () => {
    let fail = (_: Error): void => undefined;
    const { stage, onError } = setup(() => new Promise((_, reject) => (fail = reject)));
    stage.update(at('NAMING', 'a'));
    stage.dispose();
    fail(new Error('晚到'));
    await Promise.resolve();
    await Promise.resolve();
    expect(onError).not.toHaveBeenCalled();
  });
});
