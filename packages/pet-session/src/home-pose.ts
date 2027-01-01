/**
 * 首頁沒有玩家互動時的姿勢（手機與網頁共用，#338；D-338-03 (7)(8)）：由 Game Core 決策換算，不自行決定動作。
 *
 * - `HomeController` 自己播放的玩家互動與負面反應，這裡一律回到站立待機，避免同一件事播兩次。
 * - 雙擊翻肚、被摸醒與醒來後才輪到的互動由 Game Core 決定何時播、播多久，照決策顯示並標記 `reaction`（#333）。
 * - 能移動時（#333）走路、追逐與跳躍照決策顯示，並以 `motion` 告訴首頁怎麼移動；站在窄平台上走不開時改為站立待機。
 *   減少動態效果時移動類動作都不做，只換靜止姿勢（PRD §8.B.5，#431）。Game Core 的決策、時長與存檔不變。
 */
import { NO_AFFORDANCES, type HomeAffordances, type HomeMoveMode } from './home-motion';
import { composeRive, type BehaviorDestination, type BehaviorSnapshot, type BridgeDecision, type RiveValues } from './behavior-rive';

export interface HomePose {
  /** 動作相同時不變（不含圖示）；播放端以此判斷是否需要重寫舞台。 */
  readonly key: string;
  readonly rive: RiveValues;
  readonly isSleeping: boolean;
  /** 顯示這個姿勢時貓怎麼移動。 */
  readonly motion: HomeMoveMode | 'jump';
  /** 換到這個姿勢時走路要立刻停住，不先減速：回應玩家，或目前不能走（例如剛開啟減少動態）。 */
  readonly stopNow: boolean;
  /** 貓上方的狀態圖示；沒有為 null。 */
  readonly iconId: BridgeDecision['iconIds'][number] | null;
  /** 正在回應玩家：剛被叫醒，或照決策播放的互動。 */
  readonly reaction?: 'waking' | 'interaction' | undefined;
  /**
   * 貓閒著（PRD §8.B.1 的待機巡邏 `IDLE_AND_PATROL`）：`calm` 是站、走、趴著；`lively` 是跳躍、追逐、打滾、打盹、理毛、撒嬌等其他待機動作，以及正要走去某處。
   * 不是閒著為 undefined：睡覺、吃喝、需求、回應玩家（含雙擊翻肚）。
   */
  readonly idle?: 'calm' | 'lively' | undefined;
  /** 正要走去某處；`at` 為決策開始時間，同一趟不變。`motion` 為 `hold` 時表示現在走不過去。 */
  readonly go?: { readonly to: BehaviorDestination; readonly at: number } | undefined;
  /** 自己玩毛線球：只有球會滾，不算玩家在陪玩。 */
  readonly selfPlay?: boolean | undefined;
}

export interface HomePoseResult {
  readonly pose: HomePose;
  /** 下一次一定要重新詢問的時間；null＝持續到條件改變。 */
  readonly nextAt: number | null;
}

type Category = 'CRITICAL_NEEDS' | 'NEGATIVE_REACTION' | 'SLEEP_MODE' | 'MODERATE_NEEDS' | 'PLAYER_INTERACTION' | 'IDLE_AND_PATROL';

const MOVING: ReadonlySet<BridgeDecision['animationId']> = new Set<BridgeDecision['animationId']>(['walk', 'run_chase', 'drag', 'drop', 'landing']);
/** 坐著不算：閒置時的 `sit` 都是撒嬌、看碗、看球，不可被去貓砂盆打斷（§8.D）。 */
const CALM: ReadonlySet<BridgeDecision['animationId']> = new Set<BridgeDecision['animationId']>(['idle', 'walk', 'cat_loaf']);
/** 吃喝與聞碗：白天也歸在閒置類（§8.B.1），但不算閒著。 */
const AT_BOWL: ReadonlySet<BridgeDecision['animationId']> = new Set<BridgeDecision['animationId']>(['eat', 'sniff_and_turn_away']);
const STANDING: BridgeDecision = { animationId: 'idle', tailState: 'neutral', iconIds: [], soundId: null, durationMs: 0 };

export function resolveHomePose(
  snapshot: BehaviorSnapshot,
  category: Category | null,
  now: number,
  previousCore: number,
  caps: Pick<HomeAffordances, 'canWalk' | 'canJump' | 'destinations'> = NO_AFFORDANCES,
  /** 已跳完的次數；時間沒有前進時，仍能分辨連續兩次跳躍。 */
  jumpsDone = 0,
  /** 目前的玩家互動由 `HomeController` 播放。 */
  playedByHome = true,
): HomePoseResult {
  const byController = category === 'NEGATIVE_REACTION' || (category === 'PLAYER_INTERACTION' && playedByHome);
  const reaction = snapshot.decision.animationId === 'waking' ? 'waking' : category === 'PLAYER_INTERACTION' && !playedByHome ? 'interaction' : undefined;
  const { destination } = snapshot.decision;
  // 在坐墊、窗台上不能漫步，但可以跳下來走去某處。
  const blocked = !caps.canWalk && (destination === undefined || caps.destinations?.includes(destination) !== true);
  const standing = byController || (blocked && MOVING.has(snapshot.decision.animationId));
  const decision = standing ? { ...STANDING, iconIds: byController ? [] : snapshot.decision.iconIds } : snapshot.decision;
  const shown: BehaviorSnapshot = { ...snapshot, decision };
  const { rive, riveFollowUp } = composeRive(shown, now, previousCore);
  const iconId = decision.iconIds[0] ?? null;
  const { motionIntent } = snapshot;
  let motion: HomePose['motion'] = 'hold';
  if (!standing && (motionIntent === 'walk' || motionIntent === 'run')) motion = motionIntent;
  else if (!byController && motionIntent === 'jump_to' && caps.canJump) motion = 'jump';
  const { animationId } = snapshot.decision;
  const idling = category === 'IDLE_AND_PATROL' && !AT_BOWL.has(animationId) && !snapshot.display.isSleeping;
  const idle = !idling ? undefined : CALM.has(animationId) && motionIntent !== 'jump_to' && destination === undefined ? 'calm' : 'lively';
  const go = destination && { to: destination, at: snapshot.startedAt };
  const selfPlay = category === 'IDLE_AND_PATROL' && animationId === 'play';
  const ends = [snapshot.endsAt, riveFollowUp?.atMs ?? null, snapshot.iconChangesAt ?? null].filter((t): t is number => t !== null && t > now);
  return {
    pose: {
      key: JSON.stringify([rive, motion, motion === 'jump' ? [snapshot.startedAt, jumpsDone] : null, reaction === undefined ? null : [reaction, snapshot.startedAt], go ?? null, selfPlay]),
      rive,
      isSleeping: rive.isSleeping,
      motion,
      stopNow: standing || reaction !== undefined,
      iconId,
      reaction,
      idle,
      go,
      selfPlay,
    },
    nextAt: ends.length > 0 ? Math.min(...ends) : null,
  };
}
