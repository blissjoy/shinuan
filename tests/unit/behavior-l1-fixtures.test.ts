/**
 * L1 行為規則對照測試（#323；BEHAVIOR-LAYER-CONTRACT §6.3；Master PRD v2.1.34 §8.B.1）。
 * 逐案讀取 `tests/fixtures/behavior-layer/l1/*.json`，以 Game Core 實測並與 fixture 預期（含 `rngDraws`）精確比對；
 * 另直接斷言互動時長／連戳／哈氣／冷卻常數。
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BEHAVIOR_CONSTANTS, createBehaviorRuntimeState } from '../../packages/game-core/src/index';
import { runL1Fixture, type L1Fixture } from './behavior-l1-fixture-runner';

const DIR = join(__dirname, '..', 'fixtures', 'behavior-layer', 'l1');
const files = readdirSync(DIR).filter((f) => f.endsWith('.json')).sort();

describe('L1 fixtures（BEHAVIOR_CONSTANTS 單一來源）', () => {
  it('必備案例齊全', () => {
    for (const n of [
      'interaction-pet-1500ms', 'interaction-eat-2000ms', 'interaction-water-2000ms', 'interaction-play-2000ms',
      'poke-4-times-triggers-hiss', 'poke-during-hiss-and-cooldown-not-counted', 'poke-after-cooldown-can-trigger-again',
      'poke-window-boundary-exactly-10000ms-inside', 'poke-window-boundary-10001ms-outside',
      'poke-during-initial-cooldown-not-counted',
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
      const fx = JSON.parse(readFileSync(join(DIR, file), 'utf8')) as L1Fixture;
      expect(Object.keys(fx.initial.runtime).sort(), file).toEqual(expected);
    }
  });

  it('無效 stimulus／pet 欄位會被拒絕並指出 fixture 名稱', () => {
    const base = JSON.parse(readFileSync(join(DIR, 'interaction-pet-1500ms.json'), 'utf8')) as L1Fixture;
    const withStimulus = (stimulus: Record<string, unknown>): L1Fixture => ({
      ...base,
      steps: [{ ...base.steps[0]!, input: { stimuli: [stimulus] } }],
    });
    expect(() => runL1Fixture(withStimulus({ type: 'Bogus' }))).toThrow(/interaction-pet-1500ms.*Bogus/);
    expect(() => runL1Fixture(withStimulus({ type: 'PokePet', itemId: 'x' }))).toThrow(/itemId/);
    expect(() => runL1Fixture({ ...base, initial: { ...base.initial, pet: { ...base.initial.pet, ...JSON.parse('{"bogus":1}') } } })).toThrow(/bogus/);
  });

  for (const file of files) {
    it(`案例 ${file}`, () => {
      const fx = JSON.parse(readFileSync(join(DIR, file), 'utf8')) as L1Fixture;
      expect(fx.schemaVersion).toBe(1);
      expect(fx.layer).toBe('L1');
      expect(fx.constantsRef).toBe('behavior-constants@1');
      expect(`${fx.name}.json`).toBe(file);
      const actual = runL1Fixture(fx);
      expect(actual).toEqual(fx.steps.map((s) => s.expect));
    });
  }
});
