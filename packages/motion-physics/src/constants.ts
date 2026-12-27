/**
 * L2 移動物理常數。#324 的值照搬當時的 Kotlin 懸浮窗；加速度與折返停頓由 #291 新增。
 * Kotlin 路徑前綴 K ＝ apps/android-vertical-slice/android/app/src/main/java/com/shinuan/vslice/overlay/
 * 座標正規化（契約 §4 說明 1）：X 除以螢幕寬、Y 除以螢幕高；兩軸不得混算長度。
 */

/** tick 上限 50 ms。出處：K/DesktopBehaviorEngine.kt:29 `MAX_DT = 0.05f`（秒）。 */
export const MAX_DT_MS = 50;

/** 起跳蓄力 220 ms。出處：K/PerchGrid.kt:45 `JUMP_PREP_MS = 220L`；K/DesktopBehaviorEngine.kt:31。 */
export const JUMP_PREP_MS = 220;

/** 落地擠壓 420 ms。出處：K/PerchGrid.kt:46 `LAND_SQUASH_MS = 420L`；K/DesktopBehaviorEngine.kt:32。 */
export const LAND_SQUASH_MS = 420;

/** 重力（螢幕高/s²），正規化 Y 後 g = 3.0 /s²。出處：K/DesktopBehaviorEngine.kt:65 `GRAVITY_SCREENS_PER_SEC2 = 3.0f`。 */
export const GRAVITY_SCREENS_PER_SEC2 = 3.0;

/** 拋物線頂點高於較高端之螢幕高比例。出處：K/DesktopBehaviorEngine.kt:66 `PEAK_CLEARANCE_RATIO = 0.06f`。 */
export const PEAK_CLEARANCE_RATIO = 0.06;

/** 可跳上升上限（螢幕高比例，Y 軸 norm）。出處：K/DesktopBehaviorEngine.kt:67 `MAX_JUMP_RISE_RATIO = 0.32f`。 */
export const MAX_JUMP_RISE_RATIO = 0.32;

/** 可跳水平距離上限（螢幕寬比例，X 軸 norm）。出處：K/DesktopBehaviorEngine.kt:68 `MAX_JUMP_DX_RATIO = 0.55f`。 */
export const MAX_JUMP_DX_RATIO = 0.55;

/** 走速（貓寬/s）。出處：K/DesktopBehaviorEngine.kt:69 `WALK_SPEED_CATS_PER_SEC = 0.7f`。 */
export const WALK_SPEED_CATS_PER_SEC = 0.7;

/** 奔跑速度（貓寬/s；D-263-41，Kotlin 名 PLAY_SPEED）。出處：K/DesktopBehaviorEngine.kt:70 `PLAY_SPEED_CATS_PER_SEC = 1.6f`。 */
export const RUN_SPEED_CATS_PER_SEC = 1.6;

/** 走路起步與停步的加速度（貓寬/s²）；約 0.35 秒到全速（#291）。 */
export const WALK_ACCEL_CATS_PER_SEC2 = 2;

/** 奔跑起步與停步的加速度（貓寬/s²）；約 0.35 秒到全速（#291）。 */
export const RUN_ACCEL_CATS_PER_SEC2 = 4.6;

/** 走到平台邊停下後，轉身再出發的停頓（秒，#291）。 */
export const EDGE_TURN_PAUSE_S = 0.38;

/** 奔跑中途折返的停頓（秒，#291）。 */
export const RUN_REVERSE_PAUSE_S = 0.18;

/** 奔跑折返間隔下限（秒）。出處：K/DesktopBehaviorEngine.kt:487、:589 `0.8f + rng.nextFloat() * 0.8f`。 */
export const RUN_REVERSE_MIN_S = 0.8;

/** 奔跑折返間隔隨機幅度（秒）。出處：K/DesktopBehaviorEngine.kt:487、:589 `0.8f + rng.nextFloat() * 0.8f`。 */
export const RUN_REVERSE_SPAN_S = 0.8;

/** 窄 APP_TILE 禁走：平台寬 < 貓寬 × 1.35。出處：K/PerchGrid.kt:44 `NARROW_TILE_MIN_WIDTH_RATIO = 1.35f`（判定 :78）。 */
export const NARROW_TILE_MIN_WIDTH_RATIO = 1.35;

/** 拋物線總時長下限（秒）。出處：K/PerchGrid.kt:134 `(tUp + tDown).coerceAtLeast(1e-3f)`。 */
export const JUMP_ARC_MIN_TOTAL_S = 1e-3;

/** 空中保險著陸：airTime > arcTotal + 0.3 s。出處：K/DesktopBehaviorEngine.kt:642 `arcTotal + 0.3f`。 */
export const JUMP_AIR_SAFETY_S = 0.3;

/**
 * 同高不跳門檻（px）：|rise| < 1 px。出處：K/DesktopBehaviorEngine.kt:695 `abs(rise) < 1f`。
 * 唯一與解析度相關的常數；正規化後門檻為 1 / heightPx。
 */
export const SAME_HEIGHT_EPSILON_PX = 1;

/**
 * 螢幕底線（Y norm）：缺 dock 時之保底落點（D-263-45 第 3 點）。
 * 對應 Kotlin 保險條件 `footY >= screenH`：K/DesktopBehaviorEngine.kt:642、:663。
 */
export const SCREEN_FLOOR_Y_NORM = 1;

/** 側走起身（毫秒，#292）。 */
export const SIDE_RISE_MS = 350;

/** 側走轉側面（毫秒，#292）。 */
export const SIDE_TURN_MS = 450;

/** 側走落地（毫秒，#292）。 */
export const SIDE_CROUCH_MS = 350;

/** 側走站穩（毫秒，#292）。 */
export const SIDE_SETTLE_MS = 350;

/** 側走轉回正面（毫秒，#292）。 */
export const SIDE_RETURN_MS = 450;

/** 與邊界的距離（X norm）在此以內視為沒有可走距離；只用於側走（#292）。 */
export const SIDE_NO_ROOM_NORM = 1e-9;
