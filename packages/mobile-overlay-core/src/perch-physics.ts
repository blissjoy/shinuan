/**
 * 桌面跳台單向穿過碰撞與窄方塊防走空判定
 * 規格：PHASE-B-NATIVE-BRIDGE-UI-CONTRACT.md §1.2；PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md §3.3
 */
import { DESKTOP_PERCH_KINDS, NARROW_TILE_MIN_WIDTH_RATIO, type DesktopPerchPlatform } from './perch-grid';

export interface OneWayLandingQuery {
  readonly platforms: readonly DesktopPerchPlatform[];
  /** 上一幀貓咪腳底 Y（px，向下為正） */
  readonly prevFootYPx: number;
  /** 本幀貓咪腳底 Y（px） */
  readonly nextFootYPx: number;
  /** 垂直速度（向下為正）；僅 vy > 0 檢查碰撞 */
  readonly vy: number;
  /** 貓咪水平中心點（px） */
  readonly centerXPx: number;
  readonly screenWidthPx: number;
  readonly screenHeightPx: number;
  /** 指定向下跨跳目標：僅目標平台與保底 dock 參與判定 */
  readonly targetPlatformId?: string;
}

function isFiniteNumber(v: number): boolean {
  return typeof v === 'number' && Number.isFinite(v);
}

/** 單向穿過：回傳著陸平台（最先跨越之上緣），否則 null。 */
export function findOneWayLandingPlatform(query: OneWayLandingQuery): DesktopPerchPlatform | null {
  const { platforms, prevFootYPx, nextFootYPx, vy, centerXPx, screenWidthPx, screenHeightPx, targetPlatformId } = query;
  if (![prevFootYPx, nextFootYPx, vy, centerXPx, screenWidthPx, screenHeightPx].every(isFiniteNumber)) return null;
  if (!(screenWidthPx > 0) || !(screenHeightPx > 0)) return null;
  if (!(vy > 0)) return null;

  let best: DesktopPerchPlatform | null = null;
  let bestTop = Number.POSITIVE_INFINITY;
  for (const p of platforms) {
    if (!p.enabled) continue;
    if (targetPlatformId !== undefined && p.id !== targetPlatformId && p.kind !== 'dock') continue;
    const top = p.yNorm * screenHeightPx;
    if (!(prevFootYPx <= top && nextFootYPx >= top)) continue;
    if (!(centerXPx >= p.x1Norm * screenWidthPx && centerXPx <= p.x2Norm * screenWidthPx)) continue;
    if (top < bestTop) {
      best = p;
      bestTop = top;
    }
  }
  return best;
}

/** 平台基本防護：kind 合法且 0 <= x1 < x2 <= 1（有限數）。 */
function isSanePlatform(p: DesktopPerchPlatform): boolean {
  if (typeof p !== 'object' || p === null) return false;
  if (!DESKTOP_PERCH_KINDS.includes(p.kind)) return false;
  if (!isFiniteNumber(p.x1Norm) || !isFiniteNumber(p.x2Norm)) return false;
  return p.x1Norm >= 0 && p.x2Norm <= 1 && p.x1Norm < p.x2Norm;
}

/** 窄 app_tile（寬 < 貓寬 * 1.35）禁止水平走步；非法平台或參數安全回傳 false。 */
export function canWalkOnPlatform(
  platform: DesktopPerchPlatform,
  screenWidthPx: number,
  catWidthPx: number,
): boolean {
  if (!isSanePlatform(platform)) return false;
  if (!isFiniteNumber(screenWidthPx) || !isFiniteNumber(catWidthPx)) return false;
  if (screenWidthPx <= 0 || catWidthPx <= 0) return false;
  const widthPx = (platform.x2Norm - platform.x1Norm) * screenWidthPx;
  if (!Number.isFinite(widthPx) || widthPx <= 0) return false;
  if (platform.kind === 'app_tile' && widthPx < catWidthPx * NARROW_TILE_MIN_WIDTH_RATIO) return false;
  return true;
}
