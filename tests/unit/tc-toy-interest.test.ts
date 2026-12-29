/** 貓要不要過來玩（Master PRD v2.1.41 §8.D「玩具」）核心層：機率公式與獨立亂數。 */
import { describe, expect, it } from 'vitest';
import { rollToyJoin, toyJoinProbability } from '../../packages/game-core/src/index';
import { at, makeBehaviorPet } from '../../packages/game-core/test/behavior-helpers';

const cat = (curiosity: number, laziness: number, mood: number) => {
  const pet = makeBehaviorPet({ needs: { mood } });
  return { ...pet, basePersonality: { ...pet.basePersonality, curiosity, laziness } };
};
const chance = (...args: Parameters<typeof cat>) => toyJoinProbability(cat(...args));

describe('貓要不要過來玩', () => {
  it('越好奇越高、越慵懶越低，心情再加減', () => {
    expect(chance(50, 50, 60)).toBeCloseTo(0.55, 9);
    expect(chance(90, 20, 60)).toBeCloseTo(0.76, 9);
    expect(chance(20, 90, 60)).toBeCloseTo(0.34, 9);
    expect(chance(50, 50, 85)).toBeCloseTo(0.7, 9);
    expect(chance(50, 50, 20)).toBeCloseTo(0.4, 9);
  });

  it('心情 70、40 為邊界；最低 20%，最高 100%', () => {
    expect([69.999, 70, 40, 39.999].map((mood) => Number(chance(50, 50, mood).toFixed(9)))).toEqual([0.55, 0.7, 0.55, 0.4]);
    expect([chance(0, 100, 0), chance(100, 0, 100)]).toEqual([0.2, 1]);
  });

  it('同一時間結果恆定，長期比例接近機率', () => {
    const pet = cat(50, 50, 60);
    const start = at(1, 12);
    const rolls = Array.from({ length: 10_000 }, (_, i) => rollToyJoin(pet, start + i * 997));
    expect(rolls).toEqual(rolls.map((_, i) => rollToyJoin(pet, start + i * 997)));
    expect(Math.abs(rolls.filter(Boolean).length / rolls.length - 0.55)).toBeLessThan(0.02);
  });
});
