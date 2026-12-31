/** 特徵發掘常數（PRD v2.1.42 §3.3）。 */
import type { TraitDays, TraitId } from '@shinuan/contracts';

/** 在幾個不同本地日期看到相關行為即揭露；也是每項最多保留的日期數。 */
export const TRAIT_REVEAL_DAYS = 3;

/** 剛領養時可顯示的個性；順序即同分時的先後，與命名畫面的個性文字相同。 */
export const PERSONALITY_TRAIT_IDS = Object.freeze(['affection', 'curiosity', 'laziness', 'tsundere'] as const);

/** 是否已揭露。易胖體質升到 `level 1` 即直接揭露，其餘須滿 3 個日期。 */
export function isTraitRevealed(traitDays: TraitDays | undefined, trait: TraitId): boolean {
  return (traitDays?.[trait]?.length ?? 0) >= (trait === 'easy_gain' ? 1 : TRAIT_REVEAL_DAYS);
}
