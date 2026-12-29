/**
 * 貓要不要過來玩（PRD v2.1.41 §8.D「玩具」）：依天性、當下心情與機率決定。
 *
 * 純函式；亂數獨立產生、不消耗其他亂數序列，也不改任何狀態。
 */
import type { PetState } from '@shinuan/contracts';
import { createSeededRandom, nextRandom } from './prng';

/** 玩家拿出玩具時，貓過來玩的機率：越好奇越高、越慵懶越低，心情好壞再加減。 */
export function toyJoinProbability({ basePersonality: { curiosity, laziness }, needs: { mood } }: Pick<PetState, 'basePersonality' | 'needs'>): number {
  const moodAdj = mood >= 70 ? 0.15 : mood >= 40 ? 0 : -0.15;
  return Math.min(1, Math.max(0.2, 0.55 + 0.003 * (curiosity - laziness) + moodAdj));
}

/** 這一次會不會過來玩；同一 `seed` 與時間結果恆定。 */
export function rollToyJoin(pet: Pick<PetState, 'basePersonality' | 'needs' | 'genetics'>, now: number): boolean {
  return nextRandom(createSeededRandom(`${pet.genetics.seed}:toy:v1:${now}`)) < toyJoinProbability(pet);
}
