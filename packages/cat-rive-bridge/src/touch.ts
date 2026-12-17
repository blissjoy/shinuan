/** Local visual feedback only. Fit.Contain places the square artboard in the centre. */
export type TouchRegion = 'head' | 'back' | 'tail';

export function touchRegion(x: number, y: number, width: number, height: number): TouchRegion | null {
  const size = Math.min(width, height);
  if (!(size > 0)) return null;
  const u = (x - width / 2) / size + 0.5;
  const v = (y - height / 2) / size + 0.5;
  const inside = (cx: number, cy: number, rx: number, ry: number) =>
    ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2 <= 1;
  if (inside(0.5, 0.36, 0.29, 0.24)) return 'head';
  if (inside(0.5, 0.66, 0.29, 0.23)) return 'back';
  if (inside(0.83, 0.68, 0.12, 0.2)) return 'tail';
  return null;
}

export const TOUCH_REACTIONS = {
  head: { lookX: 0, lookY: 0, petTilt: 0.5, tailStateIndex: 1 },
  back: { lookX: -0.35, lookY: 0.15, petTilt: -0.35, tailStateIndex: 3 },
  tail: { lookX: 0.9, lookY: 0.35, petTilt: 0, tailStateIndex: 2 },
} as const;
