/** #395：首頁圖示工具列的共用定義與玩具選擇。開發自測不等於獨立 QA 驗收。 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  HOME_ICON_PATHS,
  HOME_ROOM_SIZE,
  HOME_TOYS,
  createHomeController,
  homeCueIcon,
  homeToolbarItems,
  homeWandPlacement,
  isBallRolling,
  menuPlacement,
  playingToy,
  type HomePose,
  type InteractOutcome,
} from '../src/index';

describe('工具列', () => {
  it('圖示素材都存在', () => {
    for (const path of Object.values(HOME_ICON_PATHS)) expect(existsSync(join(import.meta.dirname, '..', '..', '..', path)), path).toBe(true);
  });

  it('沒有放養的平台：水碗、飼料碗、玩具，沒有貓門；玩具圖示跟著選擇換', () => {
    const items = homeToolbarItems({ toy: 'wand', futureLocked: false });
    expect(items.map((i) => [i.id, i.icon, i.label, i.disabled])).toEqual([
      ['water', 'water', '換水', false],
      ['food', 'food', '放食物', false],
      ['toy', 'wand', '玩具', false],
    ]);
    expect(HOME_TOYS.map((t) => t.label)).toEqual(['毛線球', '逗貓棒']);
  });

  it('在家是貓門；出門後換成小房子並停用玩具，碗仍可用', () => {
    const of = (away: boolean, disabled = false) => homeToolbarItems({ toy: 'yarn', futureLocked: false, roam: { away, disabled } });
    expect(of(false)[3]).toEqual({ id: 'door', icon: 'door', label: '出門玩', disabled: false });
    expect(of(true)[3]).toEqual({ id: 'door', icon: 'house', label: '叫牠回家', disabled: false });
    expect(of(true).map((i) => i.disabled)).toEqual([false, false, true, false]);
    expect(of(false, true)[3]!.disabled).toBe(true);
  });

  it('存檔版本較新：照護圖示全部停用', () => {
    expect(homeToolbarItems({ toy: 'yarn', futureLocked: true }).every((i) => i.disabled)).toBe(true);
    expect(homeToolbarItems({ toy: 'yarn', futureLocked: false, noBowls: true }).map((i) => i.disabled), '沒有貓碗資料').toEqual([true, true, false]);
  });

  it('選單對準圖示但不超出容器', () => {
    expect(menuPlacement(200, 120, 400)).toEqual({ left: 140, width: 120, arrowX: 60 });
    expect(menuPlacement(10, 120, 400)).toEqual({ left: 8, width: 120, arrowX: 24 });
    expect(menuPlacement(380, 120, 400)).toEqual({ left: 272, width: 120, arrowX: 96 });
    expect(menuPlacement(100, 900, 320)).toEqual({ left: 8, width: 304, arrowX: 92 });
  });

  it('逗貓棒不超出房間：貓靠左時改到右側', () => {
    for (const x of [-0.35, -0.2, -0.1, 0, 0.2, 0.35]) {
      const { rect, mirrored } = homeWandPlacement(x);
      const left = rect.left + x * HOME_ROOM_SIZE.width;
      expect(left).toBeGreaterThanOrEqual(0);
      expect(left + rect.width).toBeLessThanOrEqual(HOME_ROOM_SIZE.width);
      expect(mirrored).toBe(x <= -0.2);
    }
  });
});

describe('用選到的玩具玩', () => {
  function setup(interact: () => Promise<InteractOutcome> = async () => ({ ok: true, hiss: false })) {
    const calls: string[] = [];
    const timers: (() => void)[] = [];
    const c = createHomeController({
      apply: async () => undefined,
      setSleeping: async () => undefined,
      applyPose: async () => undefined,
      interact: (kind) => (calls.push(kind), interact()),
      setTimer: (fn) => timers.push(fn),
      clearTimer: () => undefined,
      onChange: () => undefined,
    });
    return { c, calls, timers };
  }

  it('兩種玩具同一個互動與動作；玩的時候冒愛心，逗貓棒時毛線球不滾', async () => {
    const { c, calls, timers } = setup();
    expect(playingToy(c.getState())).toBeNull();
    await c.play('wand');
    expect(playingToy(c.getState())).toBe('wand');
    expect(isBallRolling(c.getState())).toBe(false);
    expect(homeCueIcon(c.getState())).toBe('heart');
    const anim = c.getState().coreAnimIndex;
    await c.play('yarn'); // 玩到一半不換玩具
    expect(playingToy(c.getState())).toBe('wand');
    timers.at(-1)!();
    expect(playingToy(c.getState())).toBeNull();
    await c.play();
    expect(playingToy(c.getState())).toBe('yarn');
    expect(homeCueIcon(c.getState())).toBe('heart');
    expect(c.getState().coreAnimIndex).toBe(anim);
    expect(calls).toEqual(['play', 'play']);
  });

  it('結算途中再按不換玩具；由決策播放時沿用選到的玩具', async () => {
    let finish!: (r: InteractOutcome) => void;
    const { c, calls } = setup(() => new Promise((resolve) => (finish = resolve)));
    const first = c.play('wand');
    await c.play('yarn');
    c.setBasePose({
      key: 'play', isSleeping: false, iconId: 'ball', reaction: 'interaction',
      rive: { isSleeping: false, coreAnimIndex: 7, localMotionIndex: 0, tailStateIndex: 0, eyelidExprIndex: 0, mouthExprIndex: 0 },
    } as unknown as HomePose);
    expect(playingToy(c.getState())).toBe('wand');
    expect(homeCueIcon(c.getState())).toBe('heart');
    finish({ ok: true, hiss: false, shown: true });
    await first;
    expect(calls).toEqual(['play']);
    expect(playingToy(c.getState())).toBe('wand');
  });
});
