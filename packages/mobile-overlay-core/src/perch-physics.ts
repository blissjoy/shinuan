/**
 * 桌面跳台單向穿過碰撞與窄方塊防走空判定
 * 規格：PHASE-B-NATIVE-BRIDGE-UI-CONTRACT.md §1.2；PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md §3.3
 * #324（D-263-44）：物理演算改呼叫 @shinuan/motion-physics，本檔只負責 px↔正規化換算、
 * 小寫 kind ↔ 契約大寫 PlatformKind 轉換與輸入防護，不留重複實作。
 * D-263-51：著陸判定以像素為單位呼叫 motion-physics（其比較與單位無關，只要求同一單位），
 * 平台邊線在此乘上螢幕寬高後與像素輸入直接比較，避免先除後比造成的 1-ULP 捨入誤差。
 */
import {
  canWalkOnPlatform as motionCanWalkOnPlatform,
  findOneWayLandingPlatform as motionFindOneWayLandingPlatform,
  type Platform,
  type PlatformKind,
} from '@shinuan/motion-physics';
import { DESKTOP_PERCH_KINDS, type DesktopPerchKind, type DesktopPerchPlatform } from './perch-grid';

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

const KIND_TO_PLATFORM_KIND: Readonly<Record<DesktopPerchKind, PlatformKind>> = {
  widget: 'WIDGET',
  app_tile: 'APP_TILE',
  dock: 'DOCK',
};

function isFiniteNumber(v: number): boolean {
  return typeof v === 'number' && Number.isFinite(v);
}

/** 小寫 DesktopPerchKind → 契約大寫 PlatformKind；非法 kind 回 null。 */
export function toPlatformKind(kind: DesktopPerchKind): PlatformKind | null {
  return DESKTOP_PERCH_KINDS.includes(kind) ? KIND_TO_PLATFORM_KIND[kind] : null;
}

/** DesktopPerchPlatform（正規化座標、小寫 kind）→ motion-physics Platform；非物件或非法 kind 回 null。 */
export function toMotionPlatform(p: DesktopPerchPlatform): Platform | null {
  if (typeof p !== 'object' || p === null) return null;
  const kind = toPlatformKind(p.kind);
  if (kind === null) return null;
  return { id: p.id, kind, x1Norm: p.x1Norm, x2Norm: p.x2Norm, yNorm: p.yNorm, enabled: p.enabled };
}

/** 內部用：平台正規化座標乘上螢幕寬高換成像素單位（運算式與 #332 之前的像素比對版相同）。 */
function toPixelPlatform(p: DesktopPerchPlatform, widthPx: number, heightPx: number): Platform | null {
  const mp = toMotionPlatform(p);
  if (mp === null) return null;
  return { ...mp, x1Norm: p.x1Norm * widthPx, x2Norm: p.x2Norm * widthPx, yNorm: p.yNorm * heightPx };
}

/**
 * 單向穿過：回傳著陸平台（最先跨越之上緣），否則 null。
 * 平台與輸入皆以像素單位交由 motion-physics 判定（欄位名稱雖為 Norm，單位由呼叫端一致決定）。
 */
export function findOneWayLandingPlatform(query: OneWayLandingQuery): DesktopPerchPlatform | null {
  const { platforms, prevFootYPx, nextFootYPx, vy, centerXPx, screenWidthPx, screenHeightPx, targetPlatformId } = query;
  if (![prevFootYPx, nextFootYPx, vy, centerXPx, screenWidthPx, screenHeightPx].every(isFiniteNumber)) return null;
  if (!(screenWidthPx > 0) || !(screenHeightPx > 0)) return null;
  if (!(vy > 0)) return null;

  const originals = new Map<Platform, DesktopPerchPlatform>();
  const converted: Platform[] = [];
  for (const p of platforms) {
    const mp = toPixelPlatform(p, screenWidthPx, screenHeightPx);
    if (mp === null) continue;
    originals.set(mp, p);
    converted.push(mp);
  }
  const hit = motionFindOneWayLandingPlatform(
    converted,
    prevFootYPx,
    nextFootYPx,
    vy,
    centerXPx,
    targetPlatformId ?? null,
  );
  return hit === null ? null : (originals.get(hit) ?? null);
}

/** 窄 app_tile（寬 < 貓寬 * 1.35）禁止水平走步；非法平台或參數安全回傳 false。 */
export function canWalkOnPlatform(
  platform: DesktopPerchPlatform,
  screenWidthPx: number,
  catWidthPx: number,
): boolean {
  const mp = toMotionPlatform(platform);
  if (mp === null) return false;
  // canWalkOnPlatform 只用寬度與貓寬；heightPx 不參與判定，傳 1 僅為滿足 ScreenBounds 型別。
  return motionCanWalkOnPlatform(mp, { widthPx: screenWidthPx, heightPx: 1, catWidthPx });
}
