/**
 * L2 幾何（#324）：移植自 Kotlin PerchGrid.kt 與 DesktopBehaviorEngine.kt 輔助函式，純函式、不抽 rng。
 * Kotlin 以 px 計算者，本檔於需要處以 ScreenBounds 換算後依原式比較，再回傳正規化結果；兩軸不混算。
 */
import {
  JUMP_ARC_MIN_TOTAL_S,
  MAX_JUMP_DX_RATIO,
  MAX_JUMP_RISE_RATIO,
  NARROW_TILE_MIN_WIDTH_RATIO,
  SAME_HEIGHT_EPSILON_PX,
} from './constants';
import type { JumpArc, Platform, ScreenBounds, WalkRange } from './types';

function isSane(p: Platform): boolean {
  // PerchGrid.kt:69-70
  return Number.isFinite(p.x1Norm) && Number.isFinite(p.x2Norm) && p.x1Norm >= 0 && p.x2Norm <= 1 && p.x1Norm < p.x2Norm;
}

function isPositiveFinite(n: number): boolean {
  return Number.isFinite(n) && n > 0;
}

/** 只認 enabled 之平台（DesktopBehaviorEngine.kt:675-676）。 */
export function platformById(platforms: readonly Platform[], id: string | null): Platform | null {
  if (id === null) return null;
  return platforms.find(p => p.enabled && p.id === id) ?? null;
}

/** 第一個 enabled 之 DOCK（DesktopBehaviorEngine.kt:551、:643、:664）。 */
export function findDock(platforms: readonly Platform[]): Platform | null {
  return platforms.find(p => p.enabled && p.kind === 'DOCK') ?? null;
}

/** 窄 APP_TILE（寬 < 貓寬 × 1.35）禁止水平走步；非法平台或參數安全回傳 false（PerchGrid.kt:73-80）。 */
export function canWalkOnPlatform(p: Platform, screen: ScreenBounds): boolean {
  if (!isSane(p)) return false;
  if (!isPositiveFinite(screen.widthPx) || !isPositiveFinite(screen.catWidthPx)) return false;
  const widthPx = (p.x2Norm - p.x1Norm) * screen.widthPx;
  if (!isPositiveFinite(widthPx)) return false;
  if (p.kind === 'APP_TILE' && widthPx < screen.catWidthPx * NARROW_TILE_MIN_WIDTH_RATIO) return false;
  return true;
}

/** 貓中心可走範圍（X norm）；平台太窄或不可走回 null（DesktopBehaviorEngine.kt:679-684）。 */
export function walkRange(p: Platform, screen: ScreenBounds): WalkRange | null {
  if (!canWalkOnPlatform(p, screen)) return null;
  const loPx = p.x1Norm * screen.widthPx + screen.catWidthPx / 2;
  const hiPx = p.x2Norm * screen.widthPx - screen.catWidthPx / 2;
  return hiPx > loPx ? { lo: loPx / screen.widthPx, hi: hiPx / screen.widthPx } : null;
}

/**
 * 單向穿過（PerchGrid.kt:83-114）：僅 vy > 0 生效；回傳最先跨越（上緣最高）之平台，否則 null。
 * 指定 targetId 時略過非目標且非 DOCK 之平台。座標皆為正規化（X 除以寬、Y 除以高）。
 * 呼叫端可用任一單一單位（正規化或像素）呼叫：本函式只做比較，不限制數值範圍，但所有座標與 vy 必須同一單位（D-263-51）。
 */
export function findOneWayLandingPlatform(
  platforms: readonly Platform[],
  prevFootYNorm: number,
  nextFootYNorm: number,
  vyNormPerSec: number,
  centerXNorm: number,
  targetId: string | null = null,
): Platform | null {
  if (
    !(Number.isFinite(prevFootYNorm) && Number.isFinite(nextFootYNorm) && Number.isFinite(vyNormPerSec) && Number.isFinite(centerXNorm))
  ) {
    return null;
  }
  if (!(vyNormPerSec > 0)) return null;
  let best: Platform | null = null;
  let bestTop = Number.POSITIVE_INFINITY;
  for (const p of platforms) {
    if (!p.enabled) continue;
    if (targetId !== null && p.id !== targetId && p.kind !== 'DOCK') continue;
    const top = p.yNorm;
    if (!(prevFootYNorm <= top && nextFootYNorm >= top)) continue;
    if (!(centerXNorm >= p.x1Norm && centerXNorm <= p.x2Norm)) continue;
    if (top < bestTop) {
      best = p;
      bestTop = top;
    }
  }
  return best;
}

/**
 * 拋物線（PerchGrid.kt:120-137）：apexY = min(startY, targetY) − peakClearance；vy = −sqrt(2 g riseH)；
 * vx = (targetX − startX) / max(tUp + tDown, 1e-3)。單位由呼叫端一致決定（正規化時 X、Y 各自為 norm，g 為 Y norm/s²）。
 */
export function computeJumpArc(
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
  gravity: number,
  peakClearance: number,
): JumpArc {
  const apexY = Math.min(startY, targetY) - peakClearance;
  const riseH = Math.max(startY - apexY, 0);
  const vy = -Math.sqrt(2 * gravity * riseH);
  const tUp = -vy / gravity;
  const fallH = Math.max(targetY - apexY, 0);
  const tDown = Math.sqrt((2 * fallH) / gravity);
  const total = Math.max(tUp + tDown, JUMP_ARC_MIN_TOTAL_S);
  const vx = (targetX - startX) / total;
  return { vx, vy, tUp, tDown, apexY };
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.min(Math.max(n, lo), hi);
}

/**
 * 可跳目標（DesktopBehaviorEngine.kt:686-700）：排除自身與停用平台；上升 ≤ 0.32H；|rise| < 1 px 不跳；
 * 中心或最近點水平距離 ≤ 0.55W。依 Kotlin 以 px 比較，保持平台原順序。
 */
export function jumpTargets(
  cur: Platform | null,
  centerXNorm: number,
  platforms: readonly Platform[],
  screen: ScreenBounds,
): Platform[] {
  if (cur === null) return [];
  const screenW = screen.widthPx;
  const screenH = screen.heightPx;
  const maxRise = screenH * MAX_JUMP_RISE_RATIO;
  const maxDx = screenW * MAX_JUMP_DX_RATIO;
  const curY = cur.yNorm * screenH;
  const centerX = centerXNorm * screenW;
  return platforms.filter(p => {
    if (!p.enabled || p.id === cur.id) return false;
    const rise = curY - p.yNorm * screenH;
    if (rise > maxRise) return false;
    if (Math.abs(rise) < SAME_HEIGHT_EPSILON_PX) return false;
    const cx = ((p.x1Norm + p.x2Norm) / 2) * screenW;
    const nearestX = clamp(centerX, p.x1Norm * screenW, p.x2Norm * screenW);
    return Math.abs(cx - centerX) <= maxDx || Math.abs(nearestX - centerX) <= maxDx;
  });
}
