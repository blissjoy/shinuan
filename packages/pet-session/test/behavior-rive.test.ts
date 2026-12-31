/** #431：引擎決策換成畫面內容時，保留目的地與理毛姿勢。開發自測不等於獨立 QA 驗收。 */
import { rollMoodHeart } from '@shinuan/game-core';
import { describe, expect, it } from 'vitest';
import { composeRive, readSnapshot } from '../src/index';
import type { GameSession } from '../src/game-session';

/** 只提供 `readSnapshot` 讀取的部分；心情愛心固定落在抽中的時段開頭。 */
const SEED = 'behavior-rive';
const NOON = Date.UTC(2026, 11, 1, 4, 0, 0);
let slot = NOON / 30_000;
while (!rollMoodHeart(SEED, slot)) slot++;
const NOW = slot * 30_000;

function sessionOf(animationId: string, extra: { groomPose?: string; destination?: string } = {}): GameSession {
  const { destination, ...shown } = extra;
  const behavior = { animationId, tailState: 'neutral', iconIds: [], soundId: null, durationMs: 1000, ...shown };
  const engine = {
    getViewModel: () => ({ behavior, display: { isSleeping: false, isHealthCritical: false } }),
    getBehaviorState: () => ({ activeCategory: 'IDLE_AND_PATROL', activeStartedAt: NOW, activeEndsAt: NOW + 1000 }),
    getLastDecision: () => ({ ...behavior, locomotion: animationId === 'walk' ? 'walk' : 'none', ...(destination && { destination }) }),
    getState: () => ({ pet: { needs: { mood: 100 }, genetics: { seed: SEED } } }),
  };
  return { getEngine: () => engine, getTimezoneOffsetMinutes: () => 480 } as unknown as GameSession;
}

describe('readSnapshot', () => {
  it('走去某處時帶目的地，其他時候沒有這個欄位', () => {
    expect(readSnapshot(sessionOf('walk', { destination: 'favorite' }), NOW)).toMatchObject({ decision: { destination: 'favorite' }, motionIntent: 'walk' });
    expect(Object.keys(readSnapshot(sessionOf('walk'), NOW).decision).sort()).toEqual(['animationId', 'durationMs', 'iconIds', 'soundId', 'tailState']);
  });

  it.each([['face', 23], ['chest', 24], ['leg', 25]] as const)('理毛姿勢 %s 一路帶到畫面編號 %d', (groomPose, core) => {
    const s = readSnapshot(sessionOf('groom', { groomPose }), NOW);
    expect(s.decision.groomPose).toBe(groomPose);
    expect(composeRive(s, NOW, 0).rive.coreAnimIndex).toBe(core);
  });

  it('打盹不冒心情愛心；同一時刻坐著會冒', () => {
    expect(readSnapshot(sessionOf('sit'), NOW).decision.iconIds).toEqual(['heart']);
    expect(readSnapshot(sessionOf('nap'), NOW).decision.iconIds).toEqual([]);
  });
});
