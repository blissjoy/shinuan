/**
 * TC-HEART-01 心情愛心（Master PRD v2.1.39 §8.B.1、§8.E.7）核心層。
 * 圖示變化不使動作重播屬呈現層，不在本檔。時區固定 UTC+8。
 */
import { describe, expect, it } from 'vitest';
import {
  NEGATIVE_REACTION_DECISION,
  SLEEP_MODE_DECISION,
  idleBellyRollDecision,
  idleDecision,
  isMoodHeartVisible,
  moodHeartSlot,
  rollMoodHeart,
  type MoodHeartInput,
} from '../../packages/game-core/src/index';
import { TZ_TAIPEI, at, makeBehaviorPet } from '../../packages/game-core/test/behavior-helpers';

const SLOT = 30_000;
const withMood = (mood: number) => makeBehaviorPet({ needs: { mood } });
const pet = withMood(70);
const { seed } = pet.genetics;
/** `from` 起第一個抽中（或沒抽中）的段首時刻。 */
function slotStart(from: number, hit = true): number {
  let slot = moodHeartSlot(from);
  while (rollMoodHeart(seed, slot) !== hit) slot += 1;
  return slot * SLOT;
}
const shows = (now: number, extra: Partial<MoodHeartInput> = {}): boolean =>
  isMoodHeartVisible({ pet, category: 'IDLE_AND_PATROL', decision: idleDecision('walk', 4_000), now, timezoneOffsetMinutes: TZ_TAIPEI, ...extra });

describe('TC-HEART-01 心情愛心', () => {
  const start = slotStart(at(1, 12));

  it('只在抽中的段首 2,000 ms 內顯示', () => {
    expect([start - 1, start, start + 1_999, start + 2_000].map((t) => shows(t))).toEqual([false, true, true, false]);
    expect(shows(slotStart(at(1, 12), false))).toBe(false);
  });

  it('心情 70 為邊界', () => {
    expect(shows(start, { pet: withMood(69.999) })).toBe(false);
    expect(shows(start, { pet: withMood(100) })).toBe(true);
  });

  it('夜間、睡眠、非待機或已有其他圖示時不出現', () => {
    expect(shows(slotStart(at(1, 23)))).toBe(false);
    expect(shows(slotStart(at(2, 3)))).toBe(false);
    expect(shows(slotStart(at(2, 7)))).toBe(true);
    expect(shows(start, { category: 'SLEEP_MODE', decision: SLEEP_MODE_DECISION })).toBe(false);
    expect(shows(start, { category: 'SLEEP_MODE' })).toBe(false);
    expect(shows(start, { category: 'PLAYER_INTERACTION' })).toBe(false);
    expect(shows(start, { category: 'NEGATIVE_REACTION', decision: NEGATIVE_REACTION_DECISION })).toBe(false);
    expect(shows(start, { decision: idleBellyRollDecision(4_000) })).toBe(false);
  });

  it('同一 seed 與 slot 結果恆定；比例約 1/6', () => {
    let count = 0;
    for (let slot = 0; slot < 100_000; slot += 1) if (rollMoodHeart(seed, slot)) count += 1;
    expect(Math.abs(count / 100_000 - 1 / 6)).toBeLessThanOrEqual(0.01);
    const list = () => Array.from({ length: 100 }, (_, slot) => rollMoodHeart(seed, slot));
    expect(list()).toEqual(list());
    expect(list()).not.toEqual(Array.from({ length: 100 }, (_, slot) => rollMoodHeart('other', slot)));
  });
});
