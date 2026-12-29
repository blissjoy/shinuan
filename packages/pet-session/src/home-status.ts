/**
 * 首頁狀態列與放養通知共用的顯示換算（#380）：名稱、整數、長條比例、顏色等級只在這裡決定，手機與網頁只負責畫面。
 * 變色門檻引用 Game Core 常數；門檻都是整數，無條件捨去後判斷與原值判斷結果相同。
 */
import { BEHAVIOR_CONSTANTS } from '@shinuan/game-core';
import type { NeedsAndCoins } from './game-session';

export type HomeStatusLevel = 'ok' | 'low' | 'critical';

/** 等級 → 長條顏色；`track` 為長條底色。 */
export const HOME_STATUS_COLORS: Readonly<Record<HomeStatusLevel | 'track', string>> = {
  ok: '#7AAE6E',
  low: '#E58F3E',
  critical: '#D1453B',
  track: '#E6DAC8',
};

/** 需求圖示裁成圓形，去掉素材自帶的對話框外框：整張圖相對於圓框的位置與邊長，以圓框直徑為 1。 */
export const HOME_STATUS_ICON_RECT = { left: 0.5 - 0.5 / 0.7, top: 0.5 - 0.49 / 0.7, size: 1 / 0.7 } as const;

const C = BEHAVIOR_CONSTANTS;
/** `low`、`critical` 為嚴格小於才變色的門檻；沒有該門檻者為 null。 */
const ROWS = [
  { id: 'hunger', name: '飽食', icon: 'fish', emoji: '🐟', low: C.MODERATE_HUNGER_BELOW, critical: C.CRITICAL_HUNGER_BELOW },
  { id: 'hydration', name: '水分', icon: 'water', emoji: '💧', low: C.MODERATE_HYDRATION_BELOW, critical: C.CRITICAL_HYDRATION_BELOW },
  { id: 'mood', name: '心情', icon: 'heart', emoji: '❤️', low: C.MODERATE_MOOD_BELOW, critical: null },
  { id: 'health', name: '健康', icon: 'hospital', emoji: '🏥', low: null, critical: C.CRITICAL_HEALTH_BELOW },
] as const;

export interface HomeStatusItem {
  readonly id: (typeof ROWS)[number]['id'];
  readonly name: string;
  readonly icon: (typeof ROWS)[number]['icon'];
  readonly emoji: string;
  /** 顯示用整數（無條件捨去）。 */
  readonly value: number;
  /** 長條比例，0～1。 */
  readonly ratio: number;
  readonly level: HomeStatusLevel;
}

/** 展開面板裡積分列的名稱。 */
export const HOME_COINS_NAME = '積分';

export interface HomeStatus {
  readonly items: readonly HomeStatusItem[];
  readonly coins: number;
}

const LEVEL_LABEL: Readonly<Record<HomeStatusLevel, string>> = { ok: '', low: '（偏低）', critical: '（危急）' };

export function homeStatus(needs: NeedsAndCoins): HomeStatus {
  return {
    items: ROWS.map(({ low, critical, ...row }) => {
      const value = Math.floor(needs[row.id]);
      const under = (limit: number | null): boolean => limit !== null && value < limit;
      return {
        ...row,
        value,
        ratio: Math.min(1, Math.max(0, value / 100)),
        level: under(critical) ? 'critical' : under(low) ? 'low' : 'ok',
      };
    }),
    coins: Math.floor(needs.coins),
  };
}

/** 整列給螢幕報讀的一句話；展開狀態由各平台的無障礙屬性提供。 */
export function homeStatusLabel({ items, coins }: HomeStatus): string {
  return `${items.map((i) => `${i.name} ${i.value}${LEVEL_LABEL[i.level]}`).join('、')}、${HOME_COINS_NAME} ${coins}`;
}

/** 放養通知內文。 */
export function awayNotificationText(needs: NeedsAndCoins): string {
  return `${homeStatus(needs).items.map((i) => `${i.emoji} ${i.value}`).join('　')}\n點「叫牠回家」即可收回`;
}

/** 顯示內容沒變就沿用舊物件，避免放養時每秒整頁重繪。 */
export function keepShownNeeds(prev: NeedsAndCoins | null, next: NeedsAndCoins): NeedsAndCoins {
  if (prev === null || Math.floor(prev.coins) !== Math.floor(next.coins)) return next;
  return ROWS.every(({ id }) => Math.floor(prev[id]) === Math.floor(next[id])) ? prev : next;
}
