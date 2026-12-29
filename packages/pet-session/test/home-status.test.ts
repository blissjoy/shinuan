import { BEHAVIOR_CONSTANTS as C } from '@shinuan/game-core';
import { describe, expect, it } from 'vitest';
import { HOME_COINS_NAME, HOME_STATUS_COLORS, awayNotificationText, homeStatus, homeStatusLabel, type HomeStatusItem } from '../src/index';

const FULL = { hunger: 100, hydration: 100, mood: 100, health: 100, coins: 0 };
type Need = HomeStatusItem['id'];
const item = (id: Need, value: number): HomeStatusItem => homeStatus({ ...FULL, [id]: value }).items.find((i) => i.id === id)!;

describe('首頁狀態列換算（#380）', () => {
  it('依序為飽食、水分、心情、健康，數值與積分無條件捨去', () => {
    const s = homeStatus({ hunger: 99.9, hydration: 50.2, mood: 100, health: 80.5, coins: 205.7 });
    expect(s.items.map((i) => [i.name, i.icon, i.value])).toEqual([
      ['飽食', 'fish', 99],
      ['水分', 'water', 50],
      ['心情', 'heart', 100],
      ['健康', 'hospital', 80],
    ]);
    expect(s.coins).toBe(205);
    expect(HOME_COINS_NAME).toBe('積分');
    expect(homeStatusLabel(s)).toMatch(/、積分 205$/);
  });

  it.each<[Need, number, 'low' | 'critical', 'ok' | 'low']>([
    ['hunger', C.MODERATE_HUNGER_BELOW, 'low', 'ok'],
    ['hunger', C.CRITICAL_HUNGER_BELOW, 'critical', 'low'],
    ['hydration', C.MODERATE_HYDRATION_BELOW, 'low', 'ok'],
    ['hydration', C.CRITICAL_HYDRATION_BELOW, 'critical', 'low'],
    ['mood', C.MODERATE_MOOD_BELOW, 'low', 'ok'],
    ['health', C.CRITICAL_HEALTH_BELOW, 'critical', 'ok'],
  ])('%s 在門檻 %d：低於為 %s，等於為 %s', (id, limit, below, at) => {
    expect(item(id, limit - 0.01).level).toBe(below);
    expect(item(id, limit).level).toBe(at);
    expect(item(id, limit + 0.01).level).toBe(at);
  });

  it('心情沒有危急、健康沒有一般提醒', () => {
    expect(item('mood', 0).level).toBe('low');
    expect(new Set(Array.from({ length: 101 }, (_, v) => item('health', v).level))).toEqual(new Set(['ok', 'critical']));
  });

  it('長條比例 0～1，與顯示的整數一致', () => {
    expect([0, 0.9, 32.7, 100].map((v) => item('hunger', v).ratio)).toEqual([0, 0, 0.32, 1]);
  });

  it('三個等級與底色各不相同', () => {
    expect(new Set(Object.values(HOME_STATUS_COLORS)).size).toBe(4);
  });

  it('報讀讀出各項名稱、數值、偏低或危急，以及積分', () => {
    expect(homeStatusLabel(homeStatus({ hunger: 32, hydration: 5, mood: 94, health: 100, coins: 225 }))).toBe(
      '飽食 32（偏低）、水分 5（危急）、心情 94、健康 100、積分 225',
    );
  });

  it('放養通知顯示四個整數與收回方式', () => {
    expect(awayNotificationText({ hunger: 80.9, hydration: 32, mood: 94, health: 100, coins: 225 })).toBe(
      '🐟 80　💧 32　❤️ 94　🏥 100\n點「叫牠回家」即可收回',
    );
  });
});
