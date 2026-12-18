import { expect, it } from 'vitest';
import { LifeMotion, type MotionFrame } from '../src/rive-stage/life-motion';

it('三分鐘連播，每次眨眼相距 3–6 秒，視線與耳朵平滑往返', () => {
  let time = 0;
  const blinks: number[] = [];
  const frames: MotionFrame[] = [];
  const life = new LifeMotion(frame => frames.push(frame), () => blinks.push(time), () => 0.25);
  life.reset(true, false);
  for (time = 50; time <= 180000; time += 50) life.tick(50);
  expect(blinks).toHaveLength(48);
  expect(blinks.every((t, i) => t - (blinks[i - 1] ?? 0) === 3750)).toBe(true);
  expect(frames.some(f => f.lookX < -0.4 && f.turnDir < 0 && f.tailStateIndex === 3)).toBe(true);
  expect(frames.filter(f => f.tailStateIndex === 0).length).toBeGreaterThan(20);
  expect(frames.every((f, i) => Math.abs(f.lookX - (frames[i - 1]?.lookX ?? 0)) < 0.1)).toBe(true);
});

it('減少動態僅保留眨眼，暫停與無效時間不累積，卡頓不連發，恢復後重算冷卻', () => {
  let writes = 0;
  let blinks = 0;
  const life = new LifeMotion(() => writes++, () => blinks++, () => NaN);
  life.reset(true, true);
  for (let i = 0; i < 36; i++) life.tick(250);
  expect([writes, blinks]).toEqual([1, 2]);
  life.reset(false, false);
  for (let i = 0; i < 60; i++) life.tick(250);
  life.reset(true, false);
  for (const ms of [NaN, Infinity, -1, 3600000]) life.tick(ms);
  expect([writes, blinks]).toEqual([2, 3]); // one overdue blink, no burst
});

it('持續卡頓回中，恢復後可再次轉頭', () => {
  const frames: MotionFrame[] = [];
  const life = new LifeMotion(frame => frames.push(frame), () => {}, () => 0);
  life.reset(true, false);
  for (let i = 0; i < 40; i++) life.tick(50);
  expect(frames.at(-1)?.turnDir).toBeLessThan(0);
  for (let i = 0; i < 3; i++) life.tick(160);
  expect(frames.at(-1)?.turnDir).toBe(0);
  life.reset(true, false);
  for (let i = 0; i < 40; i++) life.tick(50);
  expect(frames.at(-1)?.turnDir).toBeLessThan(0);
});

for (const steps of [[50], [250], [117, 249, 83, 211], [251, 390, 173]]) {
  for (const rng of [0, 0.999999, 1, NaN]) {
    it(`blink bounds dt=${steps} rng=${rng}`, () => {
      let time = 0;
      let last = 0;
      const gaps: number[] = [];
      const life = new LifeMotion(() => {}, () => {
        gaps.push(time - last);
        last = time;
      }, () => rng);
      life.reset(true, steps[0] === 250);
      for (let i = 0; time < 180000; i++) {
        const dt = steps[i % steps.length]!;
        time += dt;
        life.tick(dt);
      }
      expect(gaps.length).toBeGreaterThanOrEqual(29);
      expect(Math.min(...gaps)).toBeGreaterThanOrEqual(3000);
      expect(Math.max(...gaps)).toBeLessThanOrEqual(5750 + Math.max(...steps));
      if (Math.max(...steps) <= 250) expect(Math.max(...gaps)).toBeLessThanOrEqual(6000);
    });
  }
}
