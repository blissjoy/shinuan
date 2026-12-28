/** 首頁畫面狀態的共用推導（手機與網頁顯示一致，#338）。 */
import { CORE_ANIM_INDEX_MAP, touchRegion, type TouchBodyPose, type TouchRegion } from '@shinuan/cat-rive-bridge';
import { isOnFluffyTail } from './cat-fluffy-tail';
import { isOnCat } from './cat-silhouette';
import type { BowlKind, HomeCareView } from './home-care';
import { ANIM_PET, ANIM_PLAY, type HomeState } from './home-controller';
import type { HomePose } from './home-pose';
import type { CatOffset } from './home-motion';
import { DEFAULT_HOME_TOY, type HomeToyId } from './home-toolbar';
import { catRoomRect, HOME_ROOM_SIZE, HOME_ROOM_VIEW, type HomeBowlId, type HomeBowlLevels } from './home-room';

/** 首頁照護按鈕文字。 */
export const HOME_ACTION_LABELS = { pet: '摸頭', play: '玩耍', eat: '餵食', water: '喝水', sleep: '睡覺', wake: '醒來' } as const;
export const SLEEPING_FEEDBACK = '😴 呼嚕呼嚕…';

/** 正在睡（玩家按的趴睡，或 Game Core 決定的睡眠）：夜間背景與 Zzz。 */
export function isHomeSleeping(home: HomeState): boolean {
  return home.isSleeping || home.pose?.isSleeping === true;
}

/** 貓上方的圖示。 */
export function homeCueIcon(home: HomeState): HomePose['iconId'] {
  if (isHomeSleeping(home)) return 'sleep_zzz';
  if (home.hissing === true) return 'angry'; // 哈氣中的姿勢不帶圖示，與放養一致（#395）
  if (playingToy(home) === 'wand') return null; // 畫面上已有逗貓棒，不再顯示毛線球圖示
  if (home.coreAnimIndex === ANIM_PET) return home.region === 'tail' ? 'ball' : 'heart';
  if (home.coreAnimIndex === ANIM_PLAY) return 'ball';
  return home.pose?.iconId ?? null;
}

/** 玩家正在用哪個玩具跟貓玩（含把貓叫醒後才開始玩）；沒在玩為 null。 */
export function playingToy(home: HomeState): HomeToyId | null {
  const playing = home.coreAnimIndex === ANIM_PLAY || (home.pose?.reaction === 'interaction' && home.pose.rive.coreAnimIndex === ANIM_PLAY);
  return playing ? (home.toy ?? DEFAULT_HOME_TOY) : null;
}

/** 毛線球正在滾動。 */
export function isBallRolling(home: HomeState): boolean {
  return playingToy(home) === 'yarn';
}

/**
 * 房間裡的一點落在貓身上的哪個部位；貓走到碗前面時，點到貓就算摸貓。睡著或趴下時貓變矮，露出的地方不算（以實際輪廓判斷）。
 * 側走中以 `catOffset.side` 的動作與朝向取代畫面姿勢；小跳的外加高度（`lift`，貓圖邊長比例）一併扣回。
 */
export function catRegionAt(point: { readonly x: number; readonly y: number }, catOffset: CatOffset, pose: TouchBodyPose): TouchRegion | null {
  const cat = catRoomRect();
  const x = point.x - cat.left - catOffset.x * HOME_ROOM_SIZE.width;
  const y = point.y - cat.top - catOffset.y * (HOME_ROOM_VIEW.bottom - HOME_ROOM_VIEW.top) + catOffset.lift * cat.height;
  const { side } = catOffset;
  const shown: TouchBodyPose = side
    ? { ...pose, coreAnimIndex: CORE_ANIM_INDEX_MAP.idle, localMotionIndex: side.localMotionIndex, facing: side.facing }
    : pose;
  if (!isOnCat(x / cat.width, y / cat.height, shown)) return null;
  return touchRegion(x, y, cat.width, cat.height, shown)
    ?? (isOnFluffyTail(x / cat.width, y / cat.height, shown) ? 'tail' : 'head'); // 其餘為耳朵尖等在輪廓內、但不在頭背尾範圍的地方
}

export const BOWL_KIND: Readonly<Record<HomeBowlId, BowlKind>> = { food_bowl: 'food', water_bowl: 'water' };

/** 兩個碗目前要顯示的存量；尚無資料時為空碗。 */
export function homeBowls(care: HomeCareView | null): HomeBowlLevels {
  return { food_bowl: care?.bowls.food.fill ?? 'empty', water_bowl: care?.bowls.water.fill ?? 'empty' };
}

export function homeFeedbackText(home: HomeState, care: HomeCareView | null): string | null {
  if (home.feedback !== null) return home.feedback;
  if (isHomeSleeping(home)) return SLEEPING_FEEDBACK;
  if (home.pose?.iconId !== 'sweat') return null;
  // 💦 只出現在聞碗撇頭：碗裡壞了是不吃，否則是傲嬌貓先嫌一下再吃。
  const spoiled = care !== null && (care.bowls.food.freshness === 'spoiled' || care.bowls.water.freshness === 'spoiled');
  return spoiled ? '聞一聞，不想吃 💦' : '聞一聞… 💦';
}
