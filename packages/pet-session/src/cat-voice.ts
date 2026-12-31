/**
 * 玩家操作後貓叫哪一聲（SHINUAN-AUDIO-01、Issue #418 §3；首頁與桌面放養共用）。
 *
 * 只看這次操作前的貓與 Game Core 的結算結果，不改數值也不取亂數。
 * 待機、自動巡邏與需求提醒不經過這裡，所以不會自己叫。
 */
import { BEHAVIOR_CONSTANTS, TIME_ENGINE_CONSTANTS, effectiveFeedingLevel, feedingThresholds, type GameEngine } from '@shinuan/game-core';
import type { CatCue } from './audio';
import type { GameSession, InteractionKind, SessionActionResult } from './game-session';
import { careOutcome } from './home-care';

type Pet = ReturnType<GameEngine['getState']>['pet'];
/** 操作前的貓。 */
export interface CatBefore {
  readonly pet: Pet;
  /** 正在醒來。 */
  readonly waking: boolean;
  /** 結算後再問：貓這次不想理人（§8.B.5）。 */
  readonly ignored: () => boolean;
}
/** 操作前先取，結算後交給 `catCueOf`。 */
export const catBefore = (session: GameSession): CatBefore => {
  const engine = session.getEngine();
  return { pet: engine.getState().pet, waking: engine.getBehaviorState().activeVariant === 'WAKING', ignored: () => engine.getBehaviorState().activeVariant === 'PET_IGNORED' };
};

/** 肚子餓到有飼料就會自己去吃。 */
const isHungry = (pet: Pet): boolean => pet.needs.hunger <= feedingThresholds(effectiveFeedingLevel(pet, 'food')).start;

/**
 * 摸、戳、倒飼料後的貓叫；沒有生效或不該叫時為 null。剛生過氣還在冷卻時，摸或戳都是抗議。
 * 玩具另由首頁控制器決定：吵到生氣、被叫醒、開始玩各有一聲。
 */
export function catCueOf(kind: InteractionKind, { pet, waking, ignored }: CatBefore, r: SessionActionResult): CatCue | null {
  if (!r.ok) return null;
  const { behavior, display } = r.result.viewModel;
  if (kind === 'eat') return careOutcome(r.result).bowl === 'filled' && isHungry(pet) && !display.isSleeping ? 'sfx_cat_food_anticipation' : null;
  if (kind !== 'pet' && kind !== 'poke') return null;
  if (kind === 'pet' && ignored()) return null;
  if (behavior.animationId === 'turn_back_angry') return 'sfx_cat_angry';
  if (r.outcome?.status !== 'executed' || display.isSleeping) return null;
  if (behavior.animationId === 'waking') return waking ? null : 'sfx_cat_wake_up'; // 還沒醒透又點，不重複
  const { mood } = pet.needs;
  if (mood < TIME_ENGINE_CONSTANTS.MOOD_LOW_20_THRESHOLD) return 'sfx_cat_angry';
  if (mood < BEHAVIOR_CONSTANTS.MODERATE_MOOD_BELOW || r.outcome.inNegativeCooldown) return 'sfx_cat_protest';
  return kind === 'pet' ? 'pleased' : 'sfx_cat_curious';
}
