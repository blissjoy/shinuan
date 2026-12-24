/** 首頁畫面狀態的共用推導（手機與網頁顯示一致，#338）。 */
import { ANIM_EAT, ANIM_PET, WATER_FEEDBACK, type HomeState } from './home-controller';
import type { HomePose } from './home-pose';
import { homeBowlLevels, type HomeBowlLevels } from './home-room';

/** 首頁照護按鈕文字。 */
export const HOME_ACTION_LABELS = { pet: '摸頭', eat: '餵食', water: '喝水', sleep: '睡覺', wake: '醒來' } as const;
export const SLEEPING_FEEDBACK = '😴 呼嚕呼嚕…';

/** 正在睡（玩家按的趴睡，或 Game Core 決定的睡眠）：夜間背景與 Zzz。 */
export function isHomeSleeping(home: HomeState): boolean {
  return home.isSleeping || home.pose?.isSleeping === true;
}

/** 貓上方的圖示。 */
export function homeCueIcon(home: HomeState): HomePose['iconId'] {
  if (isHomeSleeping(home)) return 'sleep_zzz';
  if (home.coreAnimIndex === ANIM_PET) return home.region === 'tail' ? 'ball' : 'heart';
  return home.pose?.iconId ?? null;
}

export function homeBowls(home: HomeState): HomeBowlLevels {
  return homeBowlLevels({ sleeping: isHomeSleeping(home), eating: home.coreAnimIndex === ANIM_EAT, drinking: home.feedback === WATER_FEEDBACK });
}

export function homeFeedbackText(home: HomeState): string | null {
  return home.feedback ?? (isHomeSleeping(home) ? SLEEPING_FEEDBACK : null);
}
