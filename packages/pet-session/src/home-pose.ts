/**
 * 首頁沒有玩家互動時的姿勢（手機與網頁共用，#338；D-338-03 (7)(8)）：由 Game Core 決策換算，不自行決定動作。
 *
 * - 玩家互動與負面反應由 `HomeController` 播放，這裡一律回到站立待機，避免同一件事播兩次。
 * - 能移動時（#333）走路與追逐照決策顯示，並以 `motion` 告訴首頁怎麼移動；減少動態效果時改為站立待機，
 *   Game Core 的決策、時長與存檔不變。
 */
import type { HomeMoveMode } from './home-motion';
import { composeRive, type BehaviorSnapshot, type BridgeDecision, type RiveValues } from './behavior-rive';

export interface HomePose {
  /** 畫面內容相同時不變；播放端以此判斷是否需要重寫舞台。 */
  readonly key: string;
  readonly rive: RiveValues;
  readonly isSleeping: boolean;
  /** 顯示這個姿勢時貓怎麼移動。 */
  readonly motion: HomeMoveMode;
  /** 貓上方的狀態圖示；沒有為 null。 */
  readonly iconId: BridgeDecision['iconIds'][number] | null;
}

export interface HomePoseResult {
  readonly pose: HomePose;
  /** 下一次一定要重新詢問的時間；null＝持續到條件改變。 */
  readonly nextAt: number | null;
}

type Category = 'CRITICAL_NEEDS' | 'NEGATIVE_REACTION' | 'SLEEP_MODE' | 'MODERATE_NEEDS' | 'PLAYER_INTERACTION' | 'IDLE_AND_PATROL';

const MOVING: ReadonlySet<BridgeDecision['animationId']> = new Set<BridgeDecision['animationId']>(['walk', 'run_chase', 'drag', 'drop', 'landing']);
const STANDING: BridgeDecision = { animationId: 'idle', tailState: 'neutral', iconIds: [], soundId: null, durationMs: 0 };

export function resolveHomePose(
  snapshot: BehaviorSnapshot,
  category: Category | null,
  now: number,
  previousCore: number,
  caps: { readonly canMove: boolean } = { canMove: false },
): HomePoseResult {
  const byController = category === 'PLAYER_INTERACTION' || category === 'NEGATIVE_REACTION';
  const standing = byController || (!caps.canMove && MOVING.has(snapshot.decision.animationId));
  const decision = standing ? { ...STANDING, iconIds: byController ? [] : snapshot.decision.iconIds } : snapshot.decision;
  const shown: BehaviorSnapshot = { ...snapshot, decision };
  const { rive, riveFollowUp } = composeRive(shown, now, previousCore);
  const iconId = decision.iconIds[0] ?? null;
  const motion: HomeMoveMode = !standing && (snapshot.motionIntent === 'walk' || snapshot.motionIntent === 'run') ? snapshot.motionIntent : 'hold';
  const ends = [snapshot.endsAt, riveFollowUp?.atMs ?? null].filter((t): t is number => t !== null && t > now);
  return {
    pose: { key: JSON.stringify([rive, motion, iconId]), rive, isSleeping: rive.isSleeping, motion, iconId },
    nextAt: ends.length > 0 ? Math.min(...ends) : null,
  };
}
