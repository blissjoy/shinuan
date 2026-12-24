/**
 * L1 行為規則對照測試（#323；BEHAVIOR-LAYER-CONTRACT §6.3；Master PRD v2.1.34 §8.B.1）。
 * 逐案讀取 `tests/fixtures/behavior-layer/l1/*.json`，以 Game Core 實測並與 fixture 預期（含 `rngDraws`）精確比對；
 * 另直接斷言互動時長／連戳／哈氣／冷卻常數。fixture 一律經 `parseL1Fixture` 完整執行期驗證，不使用型別斷言。
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BEHAVIOR_CONSTANTS, createBehaviorRuntimeState } from '../../packages/game-core/src/index';
import { parseL1Fixture, runL1Fixture } from './behavior-l1-fixture-runner';

const DIR = join(__dirname, '..', 'fixtures', 'behavior-layer', 'l1');
const files = readdirSync(DIR).filter((f) => f.endsWith('.json')).sort();
const readRaw = (file: string): unknown => JSON.parse(readFileSync(join(DIR, file), 'utf8'));
const toObj = (v: unknown, where: string): Record<string, unknown> => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error(`${where} 不是物件`);
  return { ...v };
};
const readRawObj = (file: string): Record<string, unknown> => toObj(readRaw(file), file);

describe('L1 fixtures（BEHAVIOR_CONSTANTS 單一來源）', () => {
  it('必備案例齊全', () => {
    for (const n of [
      'interaction-pet-1500ms', 'interaction-eat-2000ms', 'interaction-water-2000ms', 'interaction-play-2000ms',
      'poke-4-times-triggers-hiss', 'poke-during-hiss-and-cooldown-not-counted', 'poke-after-cooldown-can-trigger-again',
      'poke-window-boundary-exactly-10000ms-inside', 'poke-window-boundary-10001ms-outside',
      'poke-during-initial-cooldown-not-counted',
      'interaction-double-tap-replaces-pet', 'drowsy-idle-crossing-2300', 'waking-night-interactions-queued', 'waking-natural-0700',
    ]) {
      expect(files).toContain(`${n}.json`);
    }
  });

  it('constantsRef 對應之常數值（PRD v2.1.34 §8.B.1）', () => {
    expect(BEHAVIOR_CONSTANTS).toMatchObject({
      INTERACTION_DURATION_PET_MS: 1_500,
      INTERACTION_DURATION_EAT_MS: 2_000,
      INTERACTION_DURATION_WATER_MS: 2_000,
      INTERACTION_DURATION_PLAY_MS: 2_000,
      POKE_WINDOW_MS: 10_000,
      POKE_TRIGGER_MIN_EXCLUSIVE: 3,
      NEGATIVE_REACTION_DURATION_MS: 4_000,
      NEGATIVE_COOLDOWN_MS: 15_000,
    });
  });

  it('每案 initial.runtime 鍵集合與 createBehaviorRuntimeState() 完全相同', () => {
    const expected = Object.keys(createBehaviorRuntimeState()).sort();
    for (const file of files) {
      expect(Object.keys(parseL1Fixture(readRaw(file)).runtime).sort(), file).toEqual(expected);
    }
  });

  it('無效 stimulus／pet／runtime（欄位名稱與值型別）會被拒絕並指出 fixture 名稱', () => {
    const base = readRawObj('interaction-pet-1500ms.json');
    const steps = Array.isArray(base['steps']) ? base['steps'] : [];
    const initial = toObj(base['initial'], 'initial');
    const withStimulus = (stimulus: unknown): unknown => ({ ...base, steps: [{ ...steps[0], input: { stimuli: [stimulus] } }] });
    const withInitial = (patch: Record<string, unknown>): unknown => ({ ...base, initial: { ...initial, ...patch } });
    const pet = toObj(initial['pet'], 'initial.pet');
    const runtime = toObj(initial['runtime'], 'initial.runtime');
    expect(() => parseL1Fixture(withStimulus({ type: 'Bogus' }))).toThrow(/interaction-pet-1500ms.*Bogus/);
    expect(() => parseL1Fixture(withStimulus({ type: 'PokePet', itemId: 'x' }))).toThrow(/itemId/);
    expect(() => parseL1Fixture(withStimulus({ type: 'FeedPet', itemId: 42 }))).toThrow(/FeedPet\.itemId 必須是字串/);
    expect(() => parseL1Fixture(withStimulus({ type: 'PetCat', gesture: 'triple_tap' }))).toThrow(/interaction-pet-1500ms.*PetCat\.gesture/);
    expect(() => parseL1Fixture(withStimulus({ type: 'TriggerLanding', dropHeightRatio: '0.5' }))).toThrow(/dropHeightRatio 必須是有限數值/);
    expect(() => parseL1Fixture(withInitial({ pet: { ...pet, bogus: 1 } }))).toThrow(/bogus/);
    expect(() => parseL1Fixture(withInitial({ pet: { ...pet, health: '100' } }))).toThrow(/health 必須是有限數值/);
    expect(() => parseL1Fixture(withInitial({ pet: { needs: { hunger: 'full' } } }))).toThrow(/needs\.hunger/);
    expect(() => parseL1Fixture(withInitial({ runtime: { ...runtime, negativeCooldownEndsAt: 'soon' } }))).toThrow(/negativeCooldownEndsAt/);
    expect(() => parseL1Fixture(withInitial({ runtime: { ...runtime, extra: null } }))).toThrow(/extra/);
  });

  for (const file of files) {
    it(`案例 ${file}`, () => {
      const fx = parseL1Fixture(readRaw(file));
      expect(`${fx.name}.json`).toBe(file);
      expect(runL1Fixture(fx)).toEqual(fx.steps.map((s) => s.expect));
    });
  }
});
