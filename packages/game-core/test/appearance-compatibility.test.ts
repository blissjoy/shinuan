import { describe, expect, it } from 'vitest';
import {
  SAFE_DEFAULT_APPEARANCE_LAYERS,
  type AppearanceCompatibilityConfig,
  type AppearanceLayers,
} from '@shinuan/contracts';
import { applyCompatibilityRules, isLegalAppearanceLayers, type RawAppearanceLayers } from '../src/index';
import { V1_CONFIG } from './helpers';

const COMPAT = V1_CONFIG.appearanceCompatibility;

const BASE: AppearanceLayers = {
  head: 'standard_round',
  ears: 'pointed_medium',
  eyes: 'almond',
  pupilColor: 'emerald',
  coatPattern: 'solid',
  tail: 'long_straight',
  body: 'normal',
};

function layers(overrides: Partial<RawAppearanceLayers>): RawAppearanceLayers {
  return { ...BASE, ...overrides };
}

describe('相容修正規則 1～3（v1 content）', () => {
  it('passes through a compatible appearance unchanged', () => {
    const result = applyCompatibilityRules(BASE, COMPAT);
    expect(result.appearance).toEqual(BASE);
    expect(result.appliedRuleIds).toEqual([]);
    expect(result.fallbackTriggered).toBe(false);
  });

  it('rule 1: flat_face + giant_fluffy -> body chubby', () => {
    const result = applyCompatibilityRules(layers({ head: 'flat_face', body: 'giant_fluffy' }), COMPAT);
    expect(result.appearance.body).toBe('chubby');
    expect(result.appliedRuleIds).toEqual(['flat_face_giant_body']);
    expect(result.fallbackTriggered).toBe(false);
  });

  it('rule 2: colorpoint + amber -> pupilColor sapphire', () => {
    const result = applyCompatibilityRules(layers({ coatPattern: 'colorpoint', pupilColor: 'amber' }), COMPAT);
    expect(result.appearance.pupilColor).toBe('sapphire');
    expect(result.appliedRuleIds).toEqual(['colorpoint_amber_pupil']);
  });

  it('rule 3: folded_tip + giant_fluffy -> ears tufted_large', () => {
    const result = applyCompatibilityRules(layers({ ears: 'folded_tip', body: 'giant_fluffy' }), COMPAT);
    expect(result.appearance.ears).toBe('tufted_large');
    expect(result.appearance.body).toBe('giant_fluffy');
    expect(result.appliedRuleIds).toEqual(['folded_ear_giant_body']);
  });

  it('rule 1 suppresses rule 3 (single sequential pass, PRD §8.A.3 example)', () => {
    const result = applyCompatibilityRules(
      layers({ head: 'flat_face', body: 'giant_fluffy', ears: 'folded_tip' }),
      COMPAT,
    );
    expect(result.appearance.body).toBe('chubby');
    expect(result.appearance.ears).toBe('folded_tip');
    expect(result.appliedRuleIds).toEqual(['flat_face_giant_body']);
    expect(result.fallbackTriggered).toBe(false);
  });

  it('applies rules 1 and 2 together in order', () => {
    const result = applyCompatibilityRules(
      layers({ head: 'flat_face', body: 'giant_fluffy', coatPattern: 'colorpoint', pupilColor: 'amber' }),
      COMPAT,
    );
    expect(result.appliedRuleIds).toEqual(['flat_face_giant_body', 'colorpoint_amber_pupil']);
    expect(result.appearance).toMatchObject({ body: 'chubby', pupilColor: 'sapphire' });
  });

  it('applies rules 2 and 3 together in order', () => {
    const result = applyCompatibilityRules(
      layers({ ears: 'folded_tip', body: 'giant_fluffy', coatPattern: 'colorpoint', pupilColor: 'amber' }),
      COMPAT,
    );
    expect(result.appliedRuleIds).toEqual(['colorpoint_amber_pupil', 'folded_ear_giant_body']);
  });

  it('sorts rules by order even if supplied out of order', () => {
    const shuffled: AppearanceCompatibilityConfig = { ...COMPAT, rules: [...COMPAT.rules].reverse() };
    const result = applyCompatibilityRules(
      layers({ head: 'flat_face', body: 'giant_fluffy', ears: 'folded_tip' }),
      shuffled,
    );
    expect(result.appliedRuleIds).toEqual(['flat_face_giant_body']);
  });

  it('does not mutate its input', () => {
    const input = Object.freeze(layers({ head: 'flat_face', body: 'giant_fluffy' }));
    applyCompatibilityRules(input, COMPAT);
    expect(input.body).toBe('giant_fluffy');
  });
});

describe('規則 4 終極回退 SAFE_DEFAULT_APPEARANCE', () => {
  it('falls back when a layer value is not a legal enum', () => {
    const result = applyCompatibilityRules(layers({ tail: 'dragon_tail' }), COMPAT);
    expect(result.fallbackTriggered).toBe(true);
    expect(result.appearance).toEqual(SAFE_DEFAULT_APPEARANCE_LAYERS);
  });

  it('falls back when a rule set creates a chained new conflict', () => {
    const chained: AppearanceCompatibilityConfig = {
      version: 'v1',
      rules: [
        { id: 'a', order: 1, when: { head: 'flat_face' }, set: { body: 'giant_fluffy' } },
        { id: 'b', order: 2, when: { eyes: 'almond' }, set: { head: 'flat_face' } },
      ],
      safeDefaultAppearance: SAFE_DEFAULT_APPEARANCE_LAYERS,
    };
    const result = applyCompatibilityRules(layers({ head: 'standard_round', eyes: 'almond' }), chained);
    expect(result.appliedRuleIds).toEqual(['b']);
    expect(result.fallbackTriggered).toBe(true);
    expect(result.appearance).toEqual(SAFE_DEFAULT_APPEARANCE_LAYERS);
  });

  it('uses the config-provided safeDefaultAppearance', () => {
    const custom: AppearanceCompatibilityConfig = {
      ...COMPAT,
      safeDefaultAppearance: { ...SAFE_DEFAULT_APPEARANCE_LAYERS, eyes: 'big_round' },
    };
    const result = applyCompatibilityRules(layers({ head: 'not_a_head' }), custom);
    expect(result.appearance.eyes).toBe('big_round');
  });

  it('v1 rules cannot produce a remaining violation for any legal combination of rule-relevant layers', () => {
    for (const head of ['standard_round', 'flat_face'])
      for (const body of ['normal', 'giant_fluffy'])
        for (const ears of ['pointed_medium', 'folded_tip'])
          for (const coatPattern of ['solid', 'colorpoint'])
            for (const pupilColor of ['emerald', 'amber']) {
              const result = applyCompatibilityRules(layers({ head, body, ears, coatPattern, pupilColor }), COMPAT);
              expect(result.fallbackTriggered).toBe(false);
              expect(isLegalAppearanceLayers(result.appearance)).toBe(true);
            }
  });
});
