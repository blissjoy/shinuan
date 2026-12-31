/**
 * TC-AUTO-05、11 長時間模擬（Master PRD v2.1.44 §8.B.5、§8.E.10）：
 * 14 天逐段推進，驗證頻率上限與次數關係，以及自主行為不影響需求、健康、心情與積分。
 */
import { describe, expect, it } from 'vitest';
import type { BehaviorAffordances, GameCommand, PetState } from '../../packages/contracts/src/index';
import {
  createBehaviorRuntimeState,
  createGameEngine,
  createSeededRandom,
  evaluateBehavior,
  isSleepPeriod,
  nextRandom,
  type BehaviorStimulus,
  type BehaviorVariant,
} from '../../packages/game-core/src/index';
import { BUILT_IN_DEFAULT_CONFIG as config } from '../../packages/config-loader/src/defaults';
import { TZ_TAIPEI, at, makeBehaviorPet } from '../../packages/game-core/test/behavior-helpers';
import { makeGameState } from '../../packages/game-core/test/save-helpers';

const START = at(1, 7);
const HOUR = 3_600_000;
const END = START + 14 * 24 * HOUR;
const HOME: BehaviorAffordances = { canWalk: true, canJump: false, onPlatform: false, destinations: ['toy', 'front', 'aside', 'favorite', 'bowl', 'tap'] };

const rngOf = (seed: string) => {
  const random = createSeededRandom(seed);
  return { next: () => nextRandom(random) };
};

interface Shown {
  readonly variant: BehaviorVariant;
  readonly at: number;
}

/** 逐個動作推進；走到目的地一律在 1 秒後通知。約每 10 分鐘摸一次。 */
function live(pet: PetState, seed: string): readonly Shown[] {
  const rng = rngOf(`${seed}:engine`);
  const player = rngOf(`${seed}:player`);
  const shown: Shown[] = [];
  let state = createBehaviorRuntimeState();
  let now = START;
  let nextPet = START;
  while (now < END) {
    const stimuli: BehaviorStimulus[] = [];
    if (state.activeDecision?.destination !== undefined) stimuli.push({ type: 'DestinationReached', timestamp: now, reached: true });
    if (now >= nextPet) {
      stimuli.push({ type: 'PetCat', timestamp: now });
      nextPet = now + player.next() * 20 * 60_000;
    }
    const result = evaluateBehavior({ state, pet, now, timezoneOffsetMinutes: TZ_TAIPEI, rng, affordances: HOME, stimuli, foregroundSince: START - HOUR });
    if (result.changed && result.variant !== null) shown.push({ variant: result.variant, at: result.startedAt ?? now });
    state = result.state;
    const until = result.decision.destination === undefined ? (result.endsAt ?? now + 60_000) : now + 1_000;
    now = Math.max(now + 1, Math.min(until, nextPet > now ? nextPet : until));
  }
  return shown;
}

const timesOf = (shown: readonly Shown[], ...variants: BehaviorVariant[]) => shown.filter((s) => variants.includes(s.variant)).map((s) => s.at);
const minGap = (times: readonly number[]) => Math.min(Infinity, ...times.slice(1).map((t, i) => t - times[i]!));

describe('TC-AUTO 14 天模擬', () => {
  it.each([
    ['最傲嬌、最不親人', { tsundere: 100, affection: 0, laziness: 50, curiosity: 50 }],
    ['中間值', { tsundere: 50, affection: 50, laziness: 50, curiosity: 50 }],
    ['最懶、最好奇', { tsundere: 0, affection: 100, laziness: 100, curiosity: 100 }],
  ])('%s：不理你不多於撒嬌，各動作遵守間隔與時段', (name, basePersonality) => {
    const shown = live(makeBehaviorPet({ basePersonality }), name);
    const begs = timesOf(shown, 'IDLE_BEG');
    const ignored = timesOf(shown, 'PET_IGNORED');
    expect(begs.length).toBeGreaterThan(100);
    expect(ignored.length).toBeGreaterThan(0);
    expect(ignored.length).toBeLessThanOrEqual(begs.length);
    expect(minGap(ignored)).toBeGreaterThanOrEqual(10 * 60_000);
    // 每次不理你之前、上一次不理你之後，一定撒嬌過
    ignored.forEach((t, i) => expect(begs.some((b) => b < t && b > (ignored[i - 1] ?? 0))).toBe(true));

    expect(timesOf(shown, 'IDLE_NAP').length).toBeGreaterThan(0);
    expect(minGap(timesOf(shown, 'IDLE_NAP'))).toBeGreaterThanOrEqual(20 * 60_000);
    expect(timesOf(shown, 'IDLE_SELF_PLAY').length).toBeGreaterThan(0);
    expect(minGap(timesOf(shown, 'IDLE_GROOM', 'IDLE_WASH'))).toBeGreaterThanOrEqual(180_000);
    expect(minGap(timesOf(shown, 'IDLE_RUN_CHASE'))).toBeGreaterThanOrEqual(120_000);

    const night = shown.filter((s) => isSleepPeriod(s.at, TZ_TAIPEI)).map((s) => s.variant);
    expect(night.filter((v) => v.startsWith('IDLE_') || v === 'PET_IGNORED')).toEqual([]);
  }, 120_000);

  it.each([[['cursor_hunter', 'treat_lover']], [['shy_observer']]] as const)('需求、健康、心情、積分與照顧紀錄，和不含自主行為時完全相同（%j）', (quirks) => {
    const run = (autonomous: boolean) => {
      const base = makeGameState();
      let now = START;
      const engine = createGameEngine({
        clock: { now: () => now, getTimezoneOffsetMinutes: () => TZ_TAIPEI },
        rng: rngOf(autonomous ? 'with' : 'without'),
        config,
        initialState: { ...base, pet: { ...base.pet, quirks: [...quirks], basePersonality: { ...base.pet.basePersonality, tsundere: 100 }, lastSimulatedAt: START } },
      });
      if (autonomous) {
        engine.setAffordances(HOME);
        engine.setForeground(START);
      }
      const shown = new Set<BehaviorVariant | null>();
      for (let step = 1; now < START + 3 * 24 * HOUR; step += 1) {
        now = START + step * 15_000;
        const commands: GameCommand[] = [];
        if (step % 44 === 0) commands.push({ type: 'PetCat', timestamp: now });
        if (step % 1_440 === 0) {
          commands.push({ type: 'FillBowl', timestamp: now, bowl: 'food', itemId: 'free_basic_kibble' }, { type: 'FillBowl', timestamp: now, bowl: 'water', itemId: 'free_fresh_water' });
        }
        // 剛吃飽又倒：不吃，跑去看碗
        if (step % 1_440 === 20) commands.push({ type: 'FillBowl', timestamp: now, bowl: 'food', itemId: 'free_basic_kibble' });
        if (autonomous && step % 50 === 0) commands.push({ type: 'TapFloor', timestamp: now });
        if (autonomous && engine.getLastDecision().destination !== undefined) commands.push({ type: 'DestinationReached', timestamp: now, reached: true });
        if (commands.length > 0) engine.dispatchBatch(commands);
        else engine.advanceTo(now);
        shown.add(engine.getBehaviorState().activeVariant);
      }
      const { pet, ...rest } = engine.getState();
      const { discoveredQuirks, ...stats } = pet;
      return { result: { ...rest, stats }, discoveredQuirks, shown };
    };
    const on = run(true);
    const off = run(false);
    for (const v of ['PET_IGNORED', 'IDLE_BEG', 'IDLE_NAP', 'IDLE_SELF_PLAY', 'IDLE_GROOM', 'IDLE_GO_TAP'] as const) expect(on.shown).toContain(v);
    expect(off.shown).not.toContain('IDLE_SELF_PLAY');
    expect(on.discoveredQuirks).toHaveLength(quirks.length);
    expect(on.result).toEqual(off.result);
  }, 120_000);
});
