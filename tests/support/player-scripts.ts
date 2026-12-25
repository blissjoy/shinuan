/**
 * #129 共用玩家劇本（純資料，無平台 I/O）：第 1 層核心快轉使用，之後瀏覽器與手機的全程測試沿用同一份。
 *
 * 時間以「第幾天（領養當天為 1）＋當地分鐘」表示，由執行端換成時間戳。同一玩家、同一種子的劇本恆定。
 * 玩家名單與參數依 PO 2026-12-25 授權開工的 #129 設計規劃第 4 節；要調整玩家行為只改本檔。
 */
import { createSeededRandom } from '../../packages/game-core/src/index';
import type { InteractionKind } from '../../packages/pet-session/src/index';

export const PLAYERS = ['diligent', 'busy', 'forgetful', 'absent', 'chaotic'] as const;
export type PlayerId = (typeof PLAYERS)[number];
export const PLAYER_NAMES: Readonly<Record<PlayerId, string>> = {
  diligent: '勤勞',
  busy: '忙碌',
  forgetful: '健忘',
  absent: '長期不上線',
  chaotic: '亂點',
};

export interface PlayerVisit {
  readonly day: number;
  /** 當地時間，自 00:00 起的分鐘數。 */
  readonly minute: number;
  readonly actions: readonly InteractionKind[];
  /** 本次操作的間隔（秒）。 */
  readonly gapSeconds: number;
  /** 注入的故障：第幾個操作存檔失敗；或最後一個操作寫入存檔前 App 被關掉。 */
  readonly fault?: { readonly saveFailsAt: number } | { readonly killedAtLastAction: true };
}

/** 長期不上線：照顧 3 天後消失 14 天。 */
export const ABSENT_FROM_DAY = 4;
export const ABSENT_DAYS = 14;

const CARE: readonly InteractionKind[] = ['eat', 'water', 'pet'];
const CHAOS: readonly InteractionKind[] = ['pet', 'poke', 'play', 'eat', 'water', 'empty_food', 'empty_water'];

export function playerScript(player: PlayerId, days: number, seed: string): readonly PlayerVisit[] {
  const rng = createSeededRandom(`player-script:${player}:${seed}`);
  const int = (min: number, max: number): number => min + Math.floor(rng.next() * (max - min + 1));
  const visits: PlayerVisit[] = [];
  const at = (day: number, minutes: readonly number[], actions: readonly InteractionKind[]): void => {
    for (const minute of minutes) visits.push({ day, minute, actions, gapSeconds: 5 });
  };
  switch (player) {
    case 'diligent':
      for (let d = 1; d <= days; d += 1) at(d, [8 * 60, 12 * 60 + 30, 19 * 60, 22 * 60], [...CARE, 'play']);
      break;
    case 'busy':
      for (let d = 1; d <= days; d += 1) at(d, [8 * 60, 21 * 60], CARE);
      break;
    case 'forgetful':
      for (let d = 1; d <= days; d += int(2, 4)) at(d, [int(8 * 60, 22 * 60)], [...CARE, 'pet']);
      break;
    case 'absent':
      for (let d = 1; d < ABSENT_FROM_DAY; d += 1) at(d, [8 * 60, 21 * 60], CARE);
      at(ABSENT_FROM_DAY + ABSENT_DAYS, [8 * 60], [...CARE, 'pet', 'pet']);
      for (let d = ABSENT_FROM_DAY + ABSENT_DAYS + 1; d <= days; d += 1) at(d, [8 * 60, 21 * 60], CARE);
      break;
    case 'chaotic':
      for (let d = 1; d <= days; d += 1) {
        const minutes = [...new Set(Array.from({ length: int(1, 6) }, () => int(7 * 60 + 1, 23 * 60 + 50)))].sort((a, b) => a - b);
        for (const minute of minutes) {
          const actions = Array.from({ length: int(1, 12) }, () => CHAOS[int(0, CHAOS.length - 1)]!);
          const roll = rng.next();
          visits.push({
            day: d,
            minute,
            actions,
            gapSeconds: rng.next() < 0.5 ? 0 : 1,
            ...(roll < 0.1 ? { fault: { saveFailsAt: int(0, actions.length - 1) } } : roll < 0.2 ? { fault: { killedAtLastAction: true as const } } : {}),
          });
        }
      }
      break;
  }
  return visits;
}
