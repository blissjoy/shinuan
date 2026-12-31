/** 首頁畫面狀態的共用推導（手機與網頁顯示一致，#338）。 */
import { CORE_ANIM_INDEX_MAP, touchRegion, type TouchBodyPose, type TouchRegion } from '@shinuan/cat-rive-bridge';
import { isOnFluffyTail } from './cat-fluffy-tail';
import { isOnCat, isOnFatBody } from './cat-silhouette';
import { isBowlEmpty, type BowlKind, type HomeCareView, type LitterBoxView } from './home-care';
import { ANIM_PET, ANIM_PLAY, type HomeState } from './home-controller';
import type { HomePose } from './home-pose';
import type { CatOffset } from './home-motion';
import { DEFAULT_HOME_TOY, type HomeToyId } from './home-toolbar';
import { catRoomRect, HOME_ROOM_SIZE, HOME_ROOM_VIEW, type HomeBowlId, type HomeBowlLevels } from './home-room';

export const SLEEPING_FEEDBACK = '😴 呼嚕呼嚕…';

/** 正在睡（玩家按的趴睡，或 Game Core 決定的睡眠）：顯示 Zzz；窗外日夜另看當地時間（D-HL-06）。 */
export function isHomeSleeping(home: HomeState): boolean {
  return home.isSleeping || home.pose?.isSleeping === true;
}

/** 貓上方的圖示。 */
export function homeCueIcon(home: HomeState): HomePose['iconId'] {
  if (isHomeSleeping(home)) return 'sleep_zzz';
  if (home.hissing === true) return 'angry'; // 哈氣中的姿勢不帶圖示，與放養一致（#395）
  if (playingToy(home) !== null) return 'heart'; // 肯過來玩就是開心；玩具本身已在畫面上
  if (home.coreAnimIndex === ANIM_PET) return home.region === 'tail' ? 'ball' : 'heart';
  return home.pose?.iconId ?? null;
}

/**
 * 房間裡的提示：空碗、`spoiled` 的碗與髒了的貓砂盆上方顯示驚嘆號，太久沒清改為生氣符號（`overdue`）。
 * 開著它自己的選單時先收起來，不和按鈕疊在一起。
 */
export function homeAlerts(care: HomeCareView | null, home: HomeState | undefined): { readonly food: boolean; readonly water: boolean; readonly litterBox: 'alert' | 'overdue' | null } {
  if (care === null) return { food: false, water: false, litterBox: null };
  const bowl = (kind: BowlKind): boolean => (isBowlEmpty(care, kind) || care.bowls[kind].freshness === 'spoiled') && home?.bowlPanel?.bowl !== kind;
  const { level, overdue } = care.litterBox;
  return { food: bowl('food'), water: bowl('water'), litterBox: home?.litterBoxOpen === true || level === 'clean' ? null : overdue ? 'overdue' : 'alert' };
}

/** 畫面上的貓砂盆：還在鏟時維持清理前的樣子。 */
export function shownLitterBox(care: HomeCareView | null, home: HomeState | undefined): LitterBoxView {
  return home?.scooping ?? care?.litterBox ?? { level: 'clean', overdue: false };
}

/** 玩家正在用哪個玩具跟貓玩（含把貓叫醒後才開始玩）；沒在玩為 null。 */
export function playingToy(home: HomeState): HomeToyId | null {
  const playing = home.coreAnimIndex === ANIM_PLAY || (home.pose?.reaction === 'interaction' && home.pose.rive.coreAnimIndex === ANIM_PLAY);
  return playing ? (home.toy ?? DEFAULT_HOME_TOY) : null;
}

/** 正在動的玩具：貓在玩，或玩具自己動；沒有為 null。變動時會出聲，貓自己玩球不算。 */
export function movingToy(home: HomeState): HomeToyId | null {
  return playingToy(home) ?? home.toyMoving ?? null;
}

/** 玩具正在用，這時不能換：貓在玩，或答應了正要過來。 */
export function isToyInUse(home: HomeState): boolean {
  return playingToy(home) !== null || home.toyCall !== undefined;
}

/** 毛線球正在滾動，含貓自己在玩。 */
export function isBallRolling(home: HomeState): boolean {
  return movingToy(home) === 'yarn' || home.pose?.selfPlay === true;
}

/** 貓自己在玩球：球要一直滾到牠玩完；玩家陪玩時只滾一次。 */
export function isBallLooping(home: HomeState): boolean {
  return movingToy(home) !== 'yarn' && home.pose?.selfPlay === true;
}

/**
 * 房間裡的一點落在貓身上的哪個部位；貓走到碗前面時，點到貓就算摸貓。睡著或趴下時貓變矮，露出的地方不算（以實際輪廓判斷）。
 * 側走中以 `catOffset.side` 的動作與朝向取代畫面姿勢。
 */
export function catRegionAt(point: { readonly x: number; readonly y: number }, catOffset: CatOffset, pose: TouchBodyPose): TouchRegion | null {
  const cat = catRoomRect();
  const x = point.x - cat.left - catOffset.x * HOME_ROOM_SIZE.width;
  const y = point.y - cat.top - catOffset.y * (HOME_ROOM_VIEW.bottom - HOME_ROOM_VIEW.top);
  const { side } = catOffset;
  const shown: TouchBodyPose = side
    ? { ...pose, coreAnimIndex: CORE_ANIM_INDEX_MAP.idle, localMotionIndex: side.localMotionIndex, facing: side.facing }
    : pose;
  if (!isOnCat(x / cat.width, y / cat.height, shown)) return null;
  const onTail = isOnFluffyTail(x / cat.width, y / cat.height, shown);
  if (!onTail && isOnFatBody(x / cat.width, y / cat.height, shown)) return 'back'; // 變胖才多出來的身體；先於粗略的頭、尾範圍
  const region = touchRegion(x, y, cat.width, cat.height, shown);
  if (region !== null) return region;
  return onTail ? 'tail' : 'head'; // 其餘為耳朵尖等在輪廓內、但不在頭背尾範圍的地方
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
