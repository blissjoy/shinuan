import { expect, it } from 'vitest';
import { touchRegion, TOUCH_REACTIONS } from '../../packages/cat-rive-bridge/src/touch';

it.each([[320, 320], [390, 320], [160, 260], [1024, 1024]])('maps a contained cat at %i x %i', (w, h) => {
  const size = Math.min(w, h);
  const at = (x: number, y: number) => touchRegion(w / 2 + (x - 0.5) * size, h / 2 + (y - 0.5) * size, w, h);
  expect(at(0.5, 0.35)).toBe('head');
  expect(at(0.5, 0.68)).toBe('back');
  expect(at(0.84, 0.7)).toBe('tail');
  expect(at(0.02, 0.1)).toBeNull();
  expect(at(0.5, 1.1)).toBeNull();
});

it('rejects a missing layout and distinguishes the three responses', () => {
  expect(touchRegion(0, 0, 0, 0)).toBeNull();
  expect(new Set(Object.values(TOUCH_REACTIONS).map(r => r.tailStateIndex)).size).toBe(3);
});
