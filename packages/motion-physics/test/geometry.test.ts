import { describe, expect, it } from 'vitest';
import {
  canWalkOnPlatform,
  computeJumpArc,
  createMotionState,
  findDock,
  findOneWayLandingPlatform,
  GRAVITY_SCREENS_PER_SEC2,
  jumpTargets,
  PEAK_CLEARANCE_RATIO,
  platformById,
  queryAffordances,
  walkRange,
  type MotionState,
  type MotionWorld,
  type Platform,
  type ScreenBounds,
} from '../src/index';

// Kotlin DesktopBehaviorEngine.kt:96-98 之預設螢幕與貓寬
const SCREEN: ScreenBounds = { widthPx: 1080, heightPx: 2400, catWidthPx: 340 };
const CAT_W_NORM = 340 / 1080;

function plat(id: string, kind: Platform['kind'], x1Norm: number, x2Norm: number, yNorm: number, enabled = true): Platform {
  return { id, kind, x1Norm, x2Norm, yNorm, enabled };
}

const DOCK = plat('dock', 'DOCK', 0, 1, 0.95);
const WIDGET = plat('widget_top', 'WIDGET', 0.05, 0.95, 0.2);

function standingOn(platformId: string | null, centerXNorm: number, footYNorm: number): MotionState {
  return { ...createMotionState(centerXNorm, footYNorm), phase: 'grounded', platformId, airStartFootYNorm: null, airSource: null };
}

describe('findOneWayLandingPlatform（單向著陸，PerchGrid.kt:83-114）', () => {
  const tile = plat('t', 'APP_TILE', 0.3, 0.6, 0.5);

  it('由上往下跨越上緣才著陸；vy <= 0 一律不著陸', () => {
    expect(findOneWayLandingPlatform([tile], 0.49, 0.51, 1, 0.4)?.id).toBe('t');
    expect(findOneWayLandingPlatform([tile], 0.5, 0.5, 1, 0.4)?.id).toBe('t');
    expect(findOneWayLandingPlatform([tile], 0.49, 0.51, 0, 0.4)).toBeNull();
    expect(findOneWayLandingPlatform([tile], 0.51, 0.49, -1, 0.4)).toBeNull();
  });

  it('自平台下方往上穿過或已在上緣之下不著陸（單向穿過）', () => {
    expect(findOneWayLandingPlatform([tile], 0.51, 0.55, 1, 0.4)).toBeNull();
    expect(findOneWayLandingPlatform([tile], 0.4, 0.49, 1, 0.4)).toBeNull();
  });

  it('中心須在平台 X 範圍內（含端點）；停用平台略過', () => {
    expect(findOneWayLandingPlatform([tile], 0.49, 0.51, 1, 0.3)?.id).toBe('t');
    expect(findOneWayLandingPlatform([tile], 0.49, 0.51, 1, 0.6)?.id).toBe('t');
    expect(findOneWayLandingPlatform([tile], 0.49, 0.51, 1, 0.61)).toBeNull();
    expect(findOneWayLandingPlatform([{ ...tile, enabled: false }], 0.49, 0.51, 1, 0.4)).toBeNull();
  });

  it('同幀跨越多個平台時取上緣最高者', () => {
    const low = plat('low', 'APP_TILE', 0.3, 0.6, 0.6);
    expect(findOneWayLandingPlatform([low, tile, DOCK], 0.4, 0.99, 1, 0.4)?.id).toBe('t');
  });

  it('指定 targetId 時略過非目標且非 DOCK 之平台', () => {
    const other = plat('other', 'APP_TILE', 0.3, 0.6, 0.6);
    expect(findOneWayLandingPlatform([tile, other, DOCK], 0.4, 0.99, 1, 0.4, 'other')?.id).toBe('other');
    expect(findOneWayLandingPlatform([tile, DOCK], 0.4, 0.99, 1, 0.4, 'missing')?.id).toBe('dock');
  });

  it('非有限值安全回傳 null', () => {
    expect(findOneWayLandingPlatform([tile], Number.NaN, 0.51, 1, 0.4)).toBeNull();
    expect(findOneWayLandingPlatform([tile], 0.49, 0.51, Number.POSITIVE_INFINITY, 0.4)).toBeNull();
  });
});

describe('canWalkOnPlatform（窄方塊防呆，PerchGrid.kt:73-80）', () => {
  it('APP_TILE 寬 < 貓寬 × 1.35 禁走；達門檻可走', () => {
    const thresholdNorm = (340 * 1.35) / 1080;
    expect(canWalkOnPlatform(plat('n', 'APP_TILE', 0.05, 0.275, 0.5), SCREEN)).toBe(false); // 預設 4x6 方塊寬 243 px
    expect(canWalkOnPlatform(plat('n', 'APP_TILE', 0.1, 0.1 + thresholdNorm * 0.99, 0.5), SCREEN)).toBe(false);
    expect(canWalkOnPlatform(plat('w', 'APP_TILE', 0.1, 0.1 + thresholdNorm * 1.01, 0.5), SCREEN)).toBe(true);
  });

  it('窄寬規則只套用 APP_TILE（WIDGET／DOCK／SCENE 不套用）', () => {
    for (const kind of ['WIDGET', 'DOCK', 'SCENE'] as const) {
      expect(canWalkOnPlatform(plat('k', kind, 0.05, 0.275, 0.5), SCREEN)).toBe(true);
    }
  });

  it('非法平台與非法螢幕參數回傳 false', () => {
    expect(canWalkOnPlatform(plat('x', 'DOCK', 0.6, 0.4, 0.5), SCREEN)).toBe(false);
    expect(canWalkOnPlatform(plat('x', 'DOCK', -0.1, 0.4, 0.5), SCREEN)).toBe(false);
    expect(canWalkOnPlatform(plat('x', 'DOCK', 0.1, 1.1, 0.5), SCREEN)).toBe(false);
    expect(canWalkOnPlatform(plat('x', 'DOCK', Number.NaN, 0.4, 0.5), SCREEN)).toBe(false);
    expect(canWalkOnPlatform(DOCK, { ...SCREEN, widthPx: 0 })).toBe(false);
    expect(canWalkOnPlatform(DOCK, { ...SCREEN, catWidthPx: Number.NaN })).toBe(false);
  });
});

describe('walkRange（DesktopBehaviorEngine.kt:679-684）', () => {
  it('中心可走範圍為 [x1 + 貓寬/2, x2 − 貓寬/2]（X norm）', () => {
    const r = walkRange(DOCK, SCREEN);
    expect(r).not.toBeNull();
    expect(r!.lo).toBeCloseTo(CAT_W_NORM / 2, 12);
    expect(r!.hi).toBeCloseTo(1 - CAT_W_NORM / 2, 12);
  });

  it('窄方塊回 null；可走但寬不足一隻貓（hi <= lo）亦回 null', () => {
    expect(walkRange(plat('n', 'APP_TILE', 0.05, 0.275, 0.5), SCREEN)).toBeNull();
    expect(walkRange(plat('s', 'WIDGET', 0.4, 0.4 + CAT_W_NORM * 0.9, 0.5), SCREEN)).toBeNull();
    expect(walkRange(plat('s', 'WIDGET', 0.4, 0.4 + CAT_W_NORM, 0.5), SCREEN)).toBeNull();
  });
});

describe('computeJumpArc（拋物線，PerchGrid.kt:120-137）', () => {
  const g = GRAVITY_SCREENS_PER_SEC2;
  const c = PEAK_CLEARANCE_RATIO;

  it('往上跳：頂點高於較高端 clearance，vx 使總時長內抵達目標 X', () => {
    const arc = computeJumpArc(0.2, 0.95, 0.5, 0.7, g, c);
    expect(arc.apexY).toBeCloseTo(0.64, 12);
    expect(arc.vy).toBeCloseTo(-Math.sqrt(2 * g * 0.31), 12);
    expect(arc.tUp).toBeCloseTo(Math.sqrt(2 * g * 0.31) / g, 12);
    expect(arc.tDown).toBeCloseTo(Math.sqrt((2 * 0.06) / g), 12);
    expect(arc.vx).toBeCloseTo(0.3 / (arc.tUp + arc.tDown), 12);
    // 依 vy、g 積分至 tUp 恰達頂點
    expect(0.95 + arc.vy * arc.tUp + 0.5 * g * arc.tUp ** 2).toBeCloseTo(arc.apexY, 12);
  });

  it('往下跳：頂點以起點為較高端', () => {
    const arc = computeJumpArc(0.5, 0.5, 0.3, 0.95, g, c);
    expect(arc.apexY).toBeCloseTo(0.44, 12);
    expect(arc.tDown).toBeCloseTo(Math.sqrt((2 * 0.51) / g), 12);
    expect(arc.vx).toBeLessThan(0);
  });

  it('clearance 為 0 且同高時總時長取下限 1e-3', () => {
    const arc = computeJumpArc(0.1, 0.5, 0.2, 0.5, g, 0);
    expect(arc.vy === 0).toBe(true);
    expect(arc.tUp === 0).toBe(true);
    expect(arc.tDown).toBe(0);
    expect(arc.vx).toBeCloseTo(0.1 / 1e-3, 9);
  });
});

describe('jumpTargets（DesktopBehaviorEngine.kt:686-700）', () => {
  const H = SCREEN.heightPx;

  it('未站在平台上回空陣列；排除自身與停用平台', () => {
    expect(jumpTargets(null, 0.5, [DOCK, WIDGET], SCREEN)).toEqual([]);
    const t = plat('t', 'APP_TILE', 0.4, 0.6, 0.8);
    expect(jumpTargets(DOCK, 0.5, [DOCK, t, { ...t, id: 'off', enabled: false }], SCREEN).map(p => p.id)).toEqual(['t']);
  });

  it('上升上限 0.32H：超過排除；往下跳不受此限', () => {
    const tooHigh = plat('hi', 'APP_TILE', 0.4, 0.6, 0.95 - 0.33);
    const ok = plat('ok', 'APP_TILE', 0.4, 0.6, 0.95 - 0.31);
    const below = plat('below', 'APP_TILE', 0.4, 0.6, 0.98);
    expect(jumpTargets(DOCK, 0.5, [tooHigh, ok, below], SCREEN).map(p => p.id)).toEqual(['ok', 'below']);
  });

  it('同高（|rise| < 1 px）不跳；2 px 可跳', () => {
    const same = plat('same', 'APP_TILE', 0.4, 0.6, 0.95 - 0.5 / H);
    const two = plat('two', 'APP_TILE', 0.4, 0.6, 0.95 - 2 / H);
    expect(jumpTargets(DOCK, 0.5, [same, two], SCREEN).map(p => p.id)).toEqual(['two']);
  });

  it('水平距離：中心或最近點 ≤ 0.55W 才可跳', () => {
    const far = plat('far', 'APP_TILE', 0.7, 0.9, 0.8);
    expect(jumpTargets(DOCK, 0.1, [far], SCREEN)).toEqual([]);
    expect(jumpTargets(DOCK, 0.2, [far], SCREEN).map(p => p.id)).toEqual(['far']);
  });
});

describe('platformById／findDock', () => {
  it('只認 enabled 平台', () => {
    expect(platformById([DOCK], 'dock')?.id).toBe('dock');
    expect(platformById([{ ...DOCK, enabled: false }], 'dock')).toBeNull();
    expect(platformById([DOCK], null)).toBeNull();
    expect(findDock([WIDGET, { ...DOCK, enabled: false }])).toBeNull();
    expect(findDock([WIDGET, DOCK])?.id).toBe('dock');
  });
});

describe('queryAffordances（DesktopBehaviorEngine.kt:504-515；D-263-45）', () => {
  const tile = plat('grid_r1_c1', 'APP_TILE', 0.05, 0.275, 0.7);
  const world: MotionWorld = { screen: SCREEN, platforms: [WIDGET, tile, DOCK] };

  it('站在 dock：可走、有跳台、在平台上', () => {
    expect(queryAffordances(standingOn('dock', 0.3, 0.95), world)).toEqual({ canWalk: true, canJump: true, onPlatform: true });
  });

  it('站在窄方塊：不可走、在平台上', () => {
    expect(queryAffordances(standingOn('grid_r1_c1', 0.16, 0.7), world)).toEqual({ canWalk: false, canJump: true, onPlatform: true });
  });

  it('無合格跳台時 canJump 為 false', () => {
    const only: MotionWorld = { screen: SCREEN, platforms: [DOCK] };
    expect(queryAffordances(standingOn('dock', 0.5, 0.95), only)).toEqual({ canWalk: true, canJump: false, onPlatform: true });
  });

  it('不在平台上（空中／落下，或平台已停用）三者皆 false', () => {
    expect(queryAffordances(createMotionState(0.5, 0.1), world)).toEqual({ canWalk: false, canJump: false, onPlatform: false });
    const off: MotionWorld = { screen: SCREEN, platforms: [WIDGET, tile, { ...DOCK, enabled: false }] };
    expect(queryAffordances(standingOn('dock', 0.5, 0.95), off)).toEqual({ canWalk: false, canJump: false, onPlatform: false });
  });

  it('純查詢不改 state', () => {
    const s = standingOn('dock', 0.3, 0.95);
    const snapshot = JSON.stringify(s);
    queryAffordances(s, world);
    expect(JSON.stringify(s)).toBe(snapshot);
  });
});
