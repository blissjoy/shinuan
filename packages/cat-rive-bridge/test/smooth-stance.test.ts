/** #291：轉身與歪頭的平滑。逐步數值與 Kotlin 版共用同一份 fixture。開發自測不等於獨立 QA 驗收。 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SmoothStance, SpringValue, TILT_SPRING, TURN_SPRING, turnsSmoothly } from '../src/index';

interface Fixture {
  tolerance: number;
  springs: Record<'turn' | 'tilt', { stiffness: number; damping: number }>;
  cases: { name: string; spring: 'turn' | 'tilt'; steps: { ms: number; target?: number; value: number }[] }[];
}
const fixture = JSON.parse(
  readFileSync(join(__dirname, '../../../tests/fixtures/behavior-layer/l3/smooth-stance.json'), 'utf8'),
) as Fixture;

describe('SpringValue 與共用 fixture 逐步相符', () => {
  it('彈簧常數相同', () => {
    expect(fixture.springs).toEqual({ turn: TURN_SPRING, tilt: TILT_SPRING });
  });

  it.each(fixture.cases)('$name', (c) => {
    const spring = new SpringValue(c.spring === 'turn' ? TURN_SPRING : TILT_SPRING);
    c.steps.forEach((step, i) => {
      if (step.target !== undefined) spring.setTarget(step.target);
      spring.update(step.ms);
      expect(Math.abs(spring.value - step.value), `第 ${i} 步`).toBeLessThanOrEqual(fixture.tolerance);
    });
  });

  it('不合法的輸入不改變目前值', () => {
    const spring = new SpringValue(TURN_SPRING);
    spring.setTarget(Number.NaN);
    for (const ms of [Number.NaN, -5, 0, Number.POSITIVE_INFINITY]) spring.update(ms);
    expect([spring.value, spring.target]).toEqual([0, 0]);
  });
});

describe('SmoothStance', () => {
  const ready = (): SmoothStance => {
    const s = new SmoothStance();
    s.setAnimated(true);
    return s;
  };

  it('走路轉向逐步轉過去，最後精確停在目標', () => {
    const s = ready();
    s.setPose(1, 0, 0);
    s.setTurn(0.8);
    expect(s.turn()).toBe(0);
    s.update(50);
    expect(s.turn()).toBeGreaterThan(0);
    expect(s.turn()).toBeLessThan(0.2);
    for (let i = 0; i < 60; i++) s.update(50);
    expect(s.turn()).toBe(0.8);
  });

  it('停下後回正也是平滑的；張望的轉身疊加在上面並限制在 -1～1', () => {
    const s = ready();
    s.setPose(1, 0, 0.8);
    for (let i = 0; i < 60; i++) s.update(50);
    s.setPose(0, 0, 0);
    expect(s.turn()).toBe(0.8);
    expect(s.turn(0.5)).toBe(1);
    s.update(50);
    expect(s.turn()).toBeLessThan(0.8);
    expect(s.turn()).toBeGreaterThan(0.5);
  });

  it('蓄力、空中與落地直接切換；跳完回到站立也直接切換', () => {
    const s = ready();
    for (const [local, turn] of [[2, -0.8], [3, -1], [4, -0.8]] as const) {
      s.setPose(0, local, 0);
      s.setTurn(turn);
      expect(s.turn()).toBe(turn);
    }
    s.setPose(0, 0, 0);
    expect(s.turn()).toBe(0);
    s.setTurn(0.8);
    expect(s.turn()).toBe(0);
  });

  it('歪頭平滑；背景或減少動態時轉身與歪頭立即到位', () => {
    const s = ready();
    s.setTilt(0.5);
    s.update(50);
    expect(s.tilt).toBeGreaterThan(0);
    expect(s.tilt).toBeLessThan(0.5);
    s.setPose(1, 0, 0.8);
    s.setAnimated(false);
    expect([s.turn(), s.tilt]).toEqual([0.8, 0.5]);
    s.setTilt(0);
    s.setTurn(-0.8);
    expect([s.turn(), s.tilt]).toEqual([-0.8, 0]);
  });

  it('只有正面站、坐、走、摸頭與玩耍的姿勢平滑轉身', () => {
    const smooth = Array.from({ length: 21 }, (_, core) => core).filter((core) => turnsSmoothly(core, 0));
    expect(smooth).toEqual([0, 1, 2, 5, 7]);
    expect([0, 1, 2, 3, 4, 5].filter((local) => turnsSmoothly(0, local))).toEqual([0, 1]);
  });
});
