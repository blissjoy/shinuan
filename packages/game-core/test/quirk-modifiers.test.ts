/**
 * SHINUAN-S4-01 小怪癖修飾器單元測試（Master PRD v2.1.31 §3.2 第二層、§8.B.2；SPEC-04 設計 §2.2；PO 決策 Q4-A）。
 */
import { describe, expect, it } from 'vitest';
import { MVP_QUIRK_IDS } from '@shinuan/contracts';
import {
  MVP_QUIRK_DEFINITIONS,
  PersonalityEngineError,
  QUIRK_MODIFIER_CONSTANTS,
  applyQuirkModifiers,
  combineQuirkModifiers,
  discoverQuirks,
} from '../src/index';
import { makeBehaviorPet } from './behavior-helpers';

describe('4 款 MVP 白名單定義（PRD §8.B.2 表格原文）', () => {
  it('ID、修飾型別與數值', () => {
    expect(Object.keys(MVP_QUIRK_DEFINITIONS).sort()).toEqual([...MVP_QUIRK_IDS].sort());
    expect(MVP_QUIRK_DEFINITIONS.cursor_hunter).toMatchObject({ modifierType: 'additiveProbabilityModifier', value: 0.3 });
    expect(MVP_QUIRK_DEFINITIONS.sun_bather).toMatchObject({ modifierType: 'multiplicativeWeightModifier', value: 1.3 });
    expect(MVP_QUIRK_DEFINITIONS.treat_lover).toMatchObject({ modifierType: 'multiplicativeWeightModifier', value: 1.25 });
    expect(MVP_QUIRK_DEFINITIONS.shy_observer).toMatchObject({ modifierType: 'additiveProbabilityModifier', value: -0.15 });
    expect(QUIRK_MODIFIER_CONSTANTS).toEqual({ PROBABILITY_MIN: 0.05, PROBABILITY_MAX: 0.95, CURSOR_APPROACH_BASE_PROBABILITY: 0.2 });
  });
});

describe('applyQuirkModifiers', () => {
  it('只有目標行為相符之 Quirk 參與；無適用 Quirk 時原樣回傳', () => {
    const r = applyQuirkModifiers(0.4, ['cursor_hunter', 'treat_lover'], 'idle_rest_pose');
    expect(r).toEqual({ baseProbability: 0.4, probability: 0.4, appliedQuirks: [] });
  });

  it('重複 Quirk 只套用一次', () => {
    expect(applyQuirkModifiers(0.2, ['cursor_hunter', 'cursor_hunter'], 'cursor_approach').probability).toBeCloseTo(0.5, 12);
  });

  it('Fail-Closed：非法機率、Quirk 與目標', () => {
    expect(() => applyQuirkModifiers(1.2, [], 'idle_rest_pose')).toThrow(PersonalityEngineError);
    expect(() => applyQuirkModifiers(Number.NaN, [], 'idle_rest_pose')).toThrow(PersonalityEngineError);
    expect(() => applyQuirkModifiers(0.5, ['unknown' as never], 'idle_rest_pose')).toThrow(PersonalityEngineError);
    expect(() => applyQuirkModifiers(0.5, [], 'unknown' as never)).toThrow(PersonalityEngineError);
    expect(() => combineQuirkModifiers(0.5, [])).toThrow(PersonalityEngineError);
  });
});

describe('discoverQuirks', () => {
  it('只揭露寵物實際持有之 Quirk，不重複並保留既有順序；無新揭露時回傳原參考', () => {
    const pet = makeBehaviorPet({ quirks: ['sun_bather', 'cursor_hunter'], discoveredQuirks: ['cursor_hunter'] });
    const next = discoverQuirks(pet, ['sun_bather', 'treat_lover', 'cursor_hunter']);
    expect(next.discoveredQuirks).toEqual(['cursor_hunter', 'sun_bather']);
    expect(discoverQuirks(next, ['sun_bather'])).toBe(next);
    expect(pet.discoveredQuirks).toEqual(['cursor_hunter']);
  });

  it('discoveredQuirks 缺省（舊存檔）視為空陣列', () => {
    const pet = makeBehaviorPet({ quirks: ['sun_bather'] });
    expect(pet.discoveredQuirks).toBeUndefined();
    expect(discoverQuirks(pet, ['sun_bather']).discoveredQuirks).toEqual(['sun_bather']);
    expect(discoverQuirks(pet, [])).toBe(pet);
  });
});
