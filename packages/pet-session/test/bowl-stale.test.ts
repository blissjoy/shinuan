import { describe, expect, it } from 'vitest';
import {
  ALERT_CUE_RECTS,
  bowlAlertRect,
  bowlStaleImage,
  bowlStaleImages,
  foodSmell,
  HOME_PROPS,
  homeAlerts,
  SMELL_LINES,
  SMELL_RECT,
  SMELL_RISE,
  SMELL_STROKES,
  smellFrame,
  smellStrength,
  type HomeCareView,
  type HomeState,
} from '../src';

type Bowl = HomeCareView['bowls']['food'];
const FRESH: Bowl = { itemId: 'free_basic_kibble', servings: 2, fill: 'half', freshness: 'fresh' };
const DULL: Bowl = { ...FRESH, freshness: 'stale', dull: true };
const SPOILED: Bowl = { ...FRESH, freshness: 'spoiled', dull: true };
const EMPTY: Bowl = { itemId: null, servings: 0, fill: 'empty', freshness: null };
const care = (food: Bowl, water: Bowl = FRESH): HomeCareView =>
  ({ bowls: { food, water }, litterBox: { level: 'clean', overdue: false } }) as HomeCareView;

describe('不新鮮的碗（PRD §8.D 貓碗）', () => {
  it('變色疊圖只看 dull 與 spoiled，半碗與滿碗各有兩張；空碗沒有', () => {
    for (const id of ['food_bowl', 'water_bowl'] as const) {
      expect(bowlStaleImages(id)).toHaveLength(4);
      for (const level of ['half', 'full'] as const) {
        expect(bowlStaleImage(id, level, FRESH)).toBeNull();
        // 效果分段為 stale 但未達 dull（50～70）時維持原色
        expect(bowlStaleImage(id, level, { freshness: 'stale' })).toBeNull();
        expect(bowlStaleImage(id, level, DULL)).toBe(`${id}__${level}_dull`);
        expect(bowlStaleImage(id, level, SPOILED)).toBe(`${id}__${level}_spoiled`);
      }
      expect(bowlStaleImage(id, 'empty', EMPTY)).toBeNull();
      expect(bowlStaleImage(id, 'half', undefined)).toBeNull();
    }
  });

  it('臭味線只有非空的食物碗，spoiled 加深', () => {
    expect(foodSmell(null)).toBeNull();
    expect(foodSmell(care(FRESH, SPOILED))).toBeNull();
    expect(foodSmell(care(EMPTY))).toBeNull();
    expect(foodSmell(care(DULL))).toEqual({ heavy: false });
    expect(foodSmell(care(SPOILED))).toEqual({ heavy: true });
    expect(smellStrength(true)).toBeGreaterThan(smellStrength(false));
  });

  it('三條直立波浪線整個週期都在範圍內，往上飄並淡出', () => {
    expect(SMELL_LINES).toHaveLength(3);
    const edge = SMELL_STROKES[0]!.width / 2;
    for (const { points } of SMELL_LINES) {
      for (const p of points) {
        expect(p.x - edge).toBeGreaterThanOrEqual(0);
        expect(p.x + edge).toBeLessThanOrEqual(SMELL_RECT.width);
        expect(p.y - SMELL_RISE - edge).toBeGreaterThanOrEqual(0);
        expect(p.y + edge).toBeLessThanOrEqual(SMELL_RECT.height);
      }
    }
    expect(smellFrame(0.75).rise).toBeGreaterThan(smellFrame(0.25).rise);
    expect(smellFrame(0).opacity).toBe(0);
    expect(smellFrame(1).opacity).toBeCloseTo(0);
    expect(smellFrame(0.5).opacity).toBe(1);
  });

  it('spoiled 時兩碗顯示驚嘆號、換新後消失；開著該碗選單時收起', () => {
    expect(homeAlerts(care(DULL, DULL), undefined)).toMatchObject({ food: false, water: false });
    expect(homeAlerts(care(SPOILED, SPOILED), undefined)).toMatchObject({ food: true, water: true });
    expect(homeAlerts(care(SPOILED, SPOILED), { bowlPanel: { bowl: 'food' } } as HomeState)).toMatchObject({ food: false, water: true });
    expect(homeAlerts(care(FRESH, FRESH), undefined)).toMatchObject({ food: false, water: false });
  });

  it('食物碗的驚嘆號與臭味線不重疊；沒有臭味線時維持原位', () => {
    const raised = bowlAlertRect('food_bowl', care(SPOILED));
    expect(raised.top + raised.height).toBeLessThanOrEqual(SMELL_RECT.top);
    expect(raised.left).toBe(ALERT_CUE_RECTS.food_bowl.left);
    expect(bowlAlertRect('food_bowl', care(EMPTY))).toEqual(ALERT_CUE_RECTS.food_bowl);
    expect(bowlAlertRect('water_bowl', care(SPOILED, SPOILED))).toEqual(ALERT_CUE_RECTS.water_bowl);
    const food = HOME_PROPS.find((p) => p.id === 'food_bowl')!.target;
    expect(SMELL_RECT.left).toBeGreaterThan(food.left);
    expect(SMELL_RECT.left + SMELL_RECT.width).toBeLessThan(food.right);
  });
});
