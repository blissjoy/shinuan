/**
 * 跨平台統一呈現契約 PetViewModel（Master PRD v2.1.29 §0、§5.2）。
 *
 * 平台端一律唯讀消費本契約；`interruptible` 與 `cooldownMs` 僅供 Game Core 內部仲裁，
 * 不得出現在 PetViewModel。
 */

import type { AnimationId, GroomPose, IconId, SoundId, TailState } from './behavior';
import type { ItemId } from './catalog';
import type { PetAppearance } from './genetics';
import type { BodyLevel, FeedingTraitLevel, RecoveryState, TraitId } from './pet';

export interface PetViewModelNeeds {
  readonly hunger: number;
  readonly hydration: number;
  readonly mood: number;
  readonly health: number;
}

export interface PetViewModelBehavior {
  readonly animationId: AnimationId;
  readonly tailState: TailState;
  readonly iconIds: readonly IconId[];
  readonly soundId: SoundId | null;
  readonly durationMs: number;
  /** 只在 `groom` 時有值。 */
  readonly groomPose?: GroomPose;
}

export interface PetViewModelDisplay {
  /** = (behavior.animationId === "sleep") */
  readonly isSleeping: boolean;
  /** = (pet.health < 40) */
  readonly isHealthCritical: boolean;
  /** = pet.recoveryState */
  readonly recoveryState: RecoveryState;
  /** = pet.isCarePaused */
  readonly isCarePaused: boolean;
}

/** 碗內存量呈現等級（PRD v2.1.35 §8.C.4）。 */
export type BowlFillLevel = 'empty' | 'half' | 'full';
/** 碗內新鮮度呈現等級（PRD v2.1.35 §8.C.4）。 */
export type BowlFreshnessLevel = 'fresh' | 'stale' | 'spoiled';

export interface PetViewModelBowl {
  readonly itemId: ItemId | null;
  readonly servings: number;
  readonly fill: BowlFillLevel;
  /** 空碗為 `null`。 */
  readonly freshness: BowlFreshnessLevel | null;
  /** 新鮮度 `< 50` 時為 `true`，其餘不輸出（SHINUAN-HOME-LIFE-01 補充規則 5）。 */
  readonly dull?: boolean;
}

export interface PetViewModelBowls {
  readonly food: PetViewModelBowl;
  readonly water: PetViewModelBowl;
}

/** 貓砂盆呈現狀態（PRD v2.1.41 §8.C.5）。 */
export type LitterBoxLevel = 'clean' | 'pee' | 'poop' | 'both';

export interface PetViewModelLitterBox {
  readonly pee: number;
  readonly poop: number;
  readonly level: LitterBoxLevel;
  /** 太久沒清。 */
  readonly overdue: boolean;
}

/** 已揭露之食性；未揭露為 `null`（PRD v2.1.35 §3.2）。 */
export interface RevealedFeedingTraits {
  readonly appetite: FeedingTraitLevel | null;
  readonly thirst: FeedingTraitLevel | null;
}

export interface PetViewModel {
  readonly petId: string;
  readonly name: string;
  readonly microchipId: string | null;
  readonly appearance: PetAppearance;
  readonly needs: PetViewModelNeeds;
  readonly behavior: PetViewModelBehavior;
  readonly display: PetViewModelDisplay;
  /** 兩碗狀態（v2.1.35 選填增量）。 */
  readonly bowls?: PetViewModelBowls;
  /** 已揭露食性（v2.1.35 選填增量）。 */
  readonly revealedFeedingTraits?: RevealedFeedingTraits;
  /** 家門是否上鎖（v2.1.37 選填增量）。 */
  readonly homeDoorLocked?: boolean;
  /** 貓砂盆（v2.1.41 選填增量）。 */
  readonly litterBox?: PetViewModelLitterBox;
  /** 體型等級（SHINUAN-HOME-LIFE-01 選填增量）。 */
  readonly bodyLevel?: BodyLevel;
  /** 可顯示的特徵，含一開始就知道的最高個性（SHINUAN-HOME-LIFE-01 選填增量）；未列出者顯示「？？？」。 */
  readonly revealedTraits?: readonly TraitId[];
  /** Unix timestamp (ms)。 */
  readonly updatedAt: number;
}
