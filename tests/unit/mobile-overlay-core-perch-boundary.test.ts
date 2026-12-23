/**
 * #324 D-263-51(1)：findOneWayLandingPlatform 精確邊界測試
 * 平台邊線判定須與 #332 之前的像素比對版逐案一致（參考實作照抄 3e2d6fb 舊版運算式）。
 */
import { describe, expect, it } from 'vitest';
import {
  createDefaultPerchGridConfig,
  findOneWayLandingPlatform,
  type DesktopPerchPlatform,
  type PerchGridPresetId,
} from '../../packages/mobile-overlay-core/src/index';

/** 參考實作：#332 之前（3e2d6fb）的像素空間比對。 */
function reference(
  platforms: readonly DesktopPerchPlatform[],
  prevFootYPx: number,
  nextFootYPx: number,
  vy: number,
  centerXPx: number,
  W: number,
  H: number,
  targetPlatformId?: string,
): DesktopPerchPlatform | null {
  if (!(vy > 0)) return null;
  let best: DesktopPerchPlatform | null = null;
  let bestTop = Number.POSITIVE_INFINITY;
  for (const p of platforms) {
    if (!p.enabled) continue;
    if (targetPlatformId !== undefined && p.id !== targetPlatformId && p.kind !== 'dock') continue;
    const top = p.yNorm * H;
    if (!(prevFootYPx <= top && nextFootYPx >= top)) continue;
    if (!(centerXPx >= p.x1Norm * W && centerXPx <= p.x2Norm * W)) continue;
    if (top < bestTop) {
      best = p;
      bestTop = top;
    }
  }
  return best;
}

function query(
  platforms: readonly DesktopPerchPlatform[],
  prev: number,
  next: number,
  vy: number,
  cx: number,
  W: number,
  H: number,
) {
  return findOneWayLandingPlatform({
    platforms,
    prevFootYPx: prev,
    nextFootYPx: next,
    vy,
    centerXPx: cx,
    screenWidthPx: W,
    screenHeightPx: H,
  });
}

const PRESETS: readonly PerchGridPresetId[] = ['4x5', '4x6', '5x6'];
const RESOLUTIONS: readonly (readonly [number, number])[] = [
  [1080, 2400],
  [1080, 2340],
  [1080, 1920],
  [1440, 3120],
  [393, 851],
  [360, 800],
  [720, 1600],
  [1024, 2048],
];

function platformAt(preset: PerchGridPresetId, yNorm: number): DesktopPerchPlatform {
  const p = createDefaultPerchGridConfig(preset).platforms.find((q) => q.yNorm === yNorm);
  if (!p) throw new Error(`no platform yNorm=${yNorm} in ${preset}`);
  return p;
}

describe('mobile-overlay-core 精確邊界（D-263-51）', () => {
  const cases: readonly { name: string; preset: PerchGridPresetId; W: number; H: number; yNorm: number }[] = [
    { name: '1440x3120 4x5 第 1 列 yNorm 0.374', preset: '4x5', W: 1440, H: 3120, yNorm: 0.374 },
    { name: '1080x2340 4x6 第 2 列 yNorm 0.4567', preset: '4x6', W: 1080, H: 2340, yNorm: 0.4567 },
  ];
  for (const c of cases) {
    const cfg = createDefaultPerchGridConfig(c.preset);
    const target = platformAt(c.preset, c.yNorm);
    const top = target.yNorm * c.H;
    const cx = ((target.x1Norm + target.x2Norm) / 2) * c.W;
    it(`${c.name}：prev 恰在上緣 → 命中`, () => {
      expect(query(cfg.platforms, top, top + 8, 100, cx, c.W, c.H)?.yNorm).toBe(target.yNorm);
    });
    it(`${c.name}：next 恰等於上緣 → 命中`, () => {
      expect(query(cfg.platforms, top - 8, top, 100, cx, c.W, c.H)?.yNorm).toBe(target.yNorm);
    });
    it(`${c.name}：X 邊線 x1／x2 → 命中`, () => {
      expect(query(cfg.platforms, top - 8, top + 8, 100, target.x1Norm * c.W, c.W, c.H)?.id).toBe(target.id);
      expect(query(cfg.platforms, top - 8, top + 8, 100, target.x2Norm * c.W, c.W, c.H)?.id).toBe(target.id);
    });
  }

  it('全面掃描：8 解析度 x 3 格線 x 每平台 x 4 邊界，與參考實作差異為 0', () => {
    let total = 0;
    let diff = 0;
    for (const [W, H] of RESOLUTIONS) {
      for (const preset of PRESETS) {
        const { platforms } = createDefaultPerchGridConfig(preset);
        for (const p of platforms) {
          const top = p.yNorm * H;
          const midX = ((p.x1Norm + p.x2Norm) / 2) * W;
          const probes: readonly (readonly [number, number, number])[] = [
            [top, top + 8, midX],
            [top - 8, top, midX],
            [top - 8, top + 8, p.x1Norm * W],
            [top - 8, top + 8, p.x2Norm * W],
          ];
          for (const [prev, next, cx] of probes) {
            total += 1;
            const got = query(platforms, prev, next, 100, cx, W, H);
            const exp = reference(platforms, prev, next, 100, cx, W, H);
            if (got !== exp) diff += 1;
          }
        }
      }
    }
    expect(total).toBeGreaterThan(1000);
    expect(diff).toBe(0);
  });

  it('一般跨線下落抽樣 100 案以上，與參考實作一致', () => {
    let total = 0;
    let diff = 0;
    for (const [W, H] of RESOLUTIONS) {
      for (const preset of PRESETS) {
        const { platforms } = createDefaultPerchGridConfig(preset);
        for (const p of platforms) {
          const top = p.yNorm * H;
          const cx = ((p.x1Norm + p.x2Norm) / 2) * W;
          total += 1;
          if (query(platforms, top - 3, top + 3, 120, cx, W, H) !== reference(platforms, top - 3, top + 3, 120, cx, W, H)) diff += 1;
          total += 1;
          if (query(platforms, top + 3, top + 9, 120, cx, W, H) !== reference(platforms, top + 3, top + 9, 120, cx, W, H)) diff += 1;
        }
      }
    }
    expect(total).toBeGreaterThanOrEqual(100);
    expect(diff).toBe(0);
  });
});
