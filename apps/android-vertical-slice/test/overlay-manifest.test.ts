import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HOME_DOOR_SLOT_MS } from '@shinuan/game-core';
import { HOME_CAT, catRoomRect, cueRoomRect } from '@shinuan/pet-session';
import { describe, expect, it } from 'vitest';
import { OUTING_SLOT_EVENT, OUT_AGAIN_EVENT, RETURN_REASONS } from '../src/overlay/overlay-bridge';

const manifest = readFileSync(join(import.meta.dirname, '..', 'android', 'app', 'src', 'main', 'AndroidManifest.xml'), 'utf8');
const overlayDir = join(import.meta.dirname, '..', 'android', 'app', 'src', 'main', 'java', 'com', 'shinuan', 'vslice', 'overlay');
const service = readFileSync(join(overlayDir, 'CatOverlayService.kt'), 'utf8');

describe('行為橋接原生接線（#325 PR-2c 批 6）', () => {
  const moduleSrc = readFileSync(join(overlayDir, 'OverlayModule.kt'), 'utf8');

  it('事件名稱與回覆方法對齊 JS 端', () => {
    const js = readFileSync(join(import.meta.dirname, '..', 'src', 'overlay', 'overlay-bridge.ts'), 'utf8');
    expect(js).toContain("BEHAVIOR_REQUEST_EVENT = 'ShinuanBehaviorRequest'");
    expect(moduleSrc).toContain('EVENT_BEHAVIOR_REQUEST = "ShinuanBehaviorRequest"');
    expect(moduleSrc).toMatch(/@ReactMethod\s+fun submitBehaviorDecision\(replyJson: String\)/);
  });

  it('出門時段：事件名稱與時段長度對齊 JS 端與 Game Core（#370）', () => {
    expect(moduleSrc).toContain(`EVENT_OUTING_SLOT = "${OUTING_SLOT_EVENT}"`);
    const slot = readFileSync(join(overlayDir, 'OutingSlot.kt'), 'utf8');
    expect(Number(/SLOT_MS = ([\d_]+)L/.exec(slot)![1]!.replaceAll('_', ''))).toBe(HOME_DOOR_SLOT_MS);
    for (const reason of Object.keys(RETURN_REASONS)) expect(service).toContain(`pendingStopReason = "${reason}"`);
  });

  it('TC-DOOR-07 吃完再出門：事件名稱，由 JS 指定停留時間排程與取消的接線（#405）', () => {
    expect(moduleSrc).toContain(`EVENT_OUT_AGAIN = "${OUT_AGAIN_EVENT}"`);
    expect(moduleSrc).toMatch(/@ReactMethod\s+fun scheduleOutAgain\(delayMs: Double\)/);
    // 時間只由 JS 傳入，原生沒有自己的固定秒數。
    expect(moduleSrc.match(/outAgainHandler\.postDelayed\(.*/g)).toEqual(['outAgainHandler.postDelayed(outAgain, delayMs.toLong().coerceAtLeast(0L))']);
    // 停止事件可能晚到，只有開始放養才取消。
    expect(moduleSrc).toContain('if (running) outAgainHandler.removeCallbacks(outAgain)');
    // 重新排定、開始放養、Activity 銷毀、模組銷毀各取消一次。
    expect(moduleSrc.match(/outAgainHandler\.removeCallbacks\(outAgain\)/g)).toHaveLength(4);
  });

  it('Service 以 send 接上 React 端，鎖屏期間不送也不收觸碰', () => {
    expect(service).toContain('send = { screenPaused || OverlayModule.emitBehaviorRequest(it) }');
    expect(service).toContain('if (engineActive && !screenPaused) engine?.onTap(x, y)');
    expect(service).toContain('if (activeService === this) activeService = null');
  });
});

describe('AndroidManifest 紅線靜態斷言（#248 AC-1）', () => {
  it.each(['SYSTEM_ALERT_WINDOW', 'FOREGROUND_SERVICE', 'FOREGROUND_SERVICE_SPECIAL_USE', 'POST_NOTIFICATIONS'])('宣告 android.permission.%s', (p) => {
    expect(manifest).toMatch(new RegExp(`<uses-permission[^>]*android:name="android\\.permission\\.${p}"`));
  });

  it('宣告 CatOverlayService（specialUse 前景服務、不匯出）', () => {
    const m = /<service\b[^>]*CatOverlayService[^>]*>/s.exec(manifest);
    expect(m).not.toBeNull();
    expect(m![0]).toContain('foregroundServiceType="specialUse"');
    expect(m![0]).toContain('android:exported="false"');
  });

  it.each(['BIND_ACCESSIBILITY_SERVICE', 'AccessibilityService', 'RECEIVE_BOOT_COMPLETED', 'largeHeap'])('不得出現 %s', (word) => {
    expect(manifest).not.toContain(word);
  });
});

describe('懸浮窗 WindowManager 紅線（AC-6）', () => {
  it('含 FLAG_NOT_FOCUSABLE、不含 FLAG_NOT_TOUCHABLE（不含註解外使用）', () => {
    expect(service).toContain('FLAG_NOT_FOCUSABLE');
    const code = service.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(code).not.toContain('FLAG_NOT_TOUCHABLE');
  });
});

describe('拖進小房子回家（#370）', () => {
  const house = readFileSync(join(overlayDir, 'HomeHouseOverlay.kt'), 'utf8');

  it('只有放手且顯示「放手就回家」才回家；取消、關螢幕、旋轉、服務結束只移除', () => {
    expect(service).toMatch(/onDragEnd = \{\s+if \(homeHouse\?\.release\(\) == true\) goHomeByDrag\(\)/);
    expect(service).toMatch(/onDragCancel = \{\s+homeHouse\?\.hide\(\)\s+if/);
    expect(service).toMatch(/ACTION_SCREEN_OFF -> \{[\s\S]*?homeHouse\?\.hide\(\)[\s\S]*?ACTION_USER_PRESENT/);
    expect(/private fun handleScreenChange\(\) \{[\s\S]*?\n {2}\}/.exec(service)![0]).toContain('homeHouse?.hide()');
    expect(/override fun onDestroy\(\) \{[\s\S]*?\n {2}\}/.exec(service)![0]).toContain('homeHouse?.detach()');
  });

  it('小房子不接收觸控、不取得焦點，且先於貓的視窗加入', () => {
    expect(house).toContain('FLAG_NOT_TOUCHABLE');
    expect(house).toContain('FLAG_NOT_FOCUSABLE');
    expect(service.indexOf('it.attach()')).toBeGreaterThan(0);
    expect(service.indexOf('it.attach()')).toBeLessThan(service.indexOf('wm.addView(view, params)'));
  });

  it('「放手就回家」是獨立視窗：靠近時才加入而疊在貓上面，收起小房子時一併移除', () => {
    expect(house).toContain('private val params = overlayParams()');
    expect(house).toContain('val p = overlayParams().apply {');
    expect(house).toMatch(/if \(target\.near\) showLabel\(\) else hideLabel\(\)/);
    expect(house).toMatch(/windowManager\.addView\(view, p\) \}\s+\.onSuccess \{ label = view \}\s+\.onFailure \{[^}]*\}"\)\s+hide\(\)/);
    expect(house).toContain('windowManager.removeViewImmediate(v)');
    expect(/\n  fun hide\(\) \{[\s\S]*?\n {2}\}/.exec(house)![0]).toMatch(/hideLabel\(\)[\s\S]*?return/);
    expect(/private inner class HouseView[\s\S]*?private inner class LabelView/.exec(house)![0]).not.toContain('drawText');
    expect(house).not.toMatch(/\balpha\s*=/);
  });

  it('圖片由場景素材於建置時複製', () => {
    const gradle = readFileSync(join(import.meta.dirname, '..', 'android', 'app', 'build.gradle'), 'utf8');
    expect(gradle).toContain('file("../../../../assets/scene/props/prop_home_house.png")');
    expect(house).toContain('IMAGE_ASSET = "prop_home_house.png"');
  });
});

describe('按住貓時停在原地（#382）', () => {
  it('每幀先告知引擎是否按住再推進；關螢幕在暫停前取消手勢', () => {
    expect(service).toMatch(/e\.setPressed\(touchController\?\.isPressed == true\)\s+e\.tick\(dt, rawDt\)/);
    expect(service).toMatch(/ACTION_SCREEN_OFF -> \{\s+restoreForegroundIfLost\(\)\s+touchController\?\.cancelGesture\(\)[^\n]*\s+screenPaused = true/);
  });
});

describe('電池改回後恢復前景服務（#361）', () => {
  it('關螢幕、解鎖與開啟 App 時都會檢查', () => {
    expect(service).toMatch(/ACTION_SCREEN_OFF -> \{\s+restoreForegroundIfLost\(\)/);
    expect(service).toMatch(/ACTION_USER_PRESENT -> \{\s+restoreForegroundIfLost\(\)/);
    const activity = readFileSync(join(overlayDir, '..', 'MainActivity.kt'), 'utf8');
    expect(activity).toMatch(/super\.onResume\(\)\s+CatOverlayService\.restoreForeground\(\)/);
  });

  it('仍為「受限制」或仍是前景服務時不重新申請；通知還在不代表仍是前景服務', () => {
    const fn = /private fun restoreForegroundIfLost\(\) \{[\s\S]*?\n {2}\}/.exec(service)![0];
    expect(fn).toMatch(/isBackgroundRestricted\s+\) return[\s\S]*if \(isForeground\(\)\) \{[^}]*return\s+\}\s+startForegroundCompat/);
    expect(fn).not.toContain('activeNotifications');
    const check = /private fun isForeground\(\): Boolean \{[\s\S]*?\n {2}\}/.exec(service)![0];
    expect(check).toContain('return foregroundServiceType != 0');
    expect(check).toContain('Notification.FLAG_FOREGROUND_SERVICE != 0');
  });
});

describe('螢幕亮著時每秒檢查限制是否解除（#361）', () => {
  const fn = (name: string): string => new RegExp(`private fun ${name}\\(\\) \\{[\\s\\S]*?\\n {2}\\}`).exec(service)![0];

  it('看門狗只在引擎啟用、已解鎖且螢幕亮著時檢查', () => {
    const tick = fn('checkTickAlive');
    expect(tick).toMatch(/\{\s+if \(!engineActive\) return[\s\S]*if \(screenPaused\) \{[\s\S]*return\s+\}\s+if \(!interactive\) return\s+restoreForegroundIfLost\(\)/);
    expect(tick.match(/restoreForegroundIfLost\(\)/g)).toHaveLength(1);
  });

  it('同一次失去前景期間失敗警告只記一次，恢復後重新計算', () => {
    const restore = fn('restoreForegroundIfLost');
    expect(restore).toMatch(/if \(isForeground\(\)\) \{\s+restoreFailureLogged = false\s+return\s+\}/);
    expect(restore).toMatch(/startForegroundCompat\(buildNotification\(kittenName\)\)\s+restoreFailureLogged = false/);
    expect(restore).toMatch(/if \(!restoreFailureLogged\) Log\.w\([^\n]*\n\s+restoreFailureLogged = true/);
    expect(restore.match(/Log\.w/g)).toHaveLength(1);
  });
});

describe('放養通知顯示四個數值（#380）', () => {
  it('內容相同不更新；玩家滑掉後不再出現；不發聲、不重複跳出', () => {
    const fn = /private fun onStatusText\(text: String\) \{[\s\S]*?\n {2}\}/.exec(service)![0];
    expect(fn).toMatch(
      /if \(text == statusText\) return\s+statusText = text[\s\S]*activeNotifications\.none \{ it\.id == NOTIFICATION_ID \}\) return\s+nm\.notify\(NOTIFICATION_ID, buildNotification\(kittenName\)\)/,
    );
    const build = /private fun buildNotification\([\s\S]*?\n {2}\}/.exec(service)![0];
    expect(build).toContain('.setContentText(statusText)');
    expect(build).toContain('BigTextStyle().bigText(statusText)');
    expect(build).toContain('.setSilent(true)');
    expect(build).toContain('.setOnlyAlertOnce(true)');
  });

  it('第一則通知就帶數值；沒有數值時沿用原本文字', () => {
    expect(service).toContain('private var statusText = "點「叫牠回家」即可收回"');
    expect(service).toMatch(/optString\("statusText"\)[^\n]*statusText = it \}[\s\S]*startForegroundCompat\(buildNotification\(name\)\)/);
  });

  it('App 收到新數值就直接更新，不等畫面重繪', () => {
    const app = readFileSync(join(import.meta.dirname, '..', 'src', 'App.tsx'), 'utf8');
    expect(app).toMatch(/onNeeds: \(n\) => \{\s+setNeeds\(n\);[\s\S]*?awayNotificationText\(bridgeTestControls\.displayNeeds\(n\)\);\s+overlayRef\.current\?\.setStatusText\(awayTextRef\.current\);/);
    expect(app).toMatch(/overlayRef\.current = ctrl;\s+ctrl\.setStatusText\(awayTextRef\.current\);/);
  });
});

describe('旋轉／尺寸變更處理（PR #251 R1）', () => {
  const engineSrc = readFileSync(join(overlayDir, 'DesktopBehaviorEngine.kt'), 'utf8');
  // #324 PR-2：可走判定（canWalkOnPlatform）已移至 L2 子套件 overlay/motion/MotionGeometry.kt
  const motionGeometrySrc = readFileSync(join(overlayDir, 'motion', 'MotionGeometry.kt'), 'utf8');

  it('Service 覆寫 onConfigurationChanged 並更新引擎尺寸、視窗座標與格線預覽', () => {
    expect(service).toMatch(/override fun onConfigurationChanged\(newConfig: Configuration\)/);
    expect(service).toContain('import android.content.res.Configuration');
    expect(service).toMatch(/e\.setScreen\(w\.toFloat\(\), h\.toFloat\(\), sizePx \* CAT_WIDTH_FRACTION\)/);
    expect(service).toMatch(/touchController\?\.moveTo\(/);
    expect(service).toMatch(/calibration\?\.dismiss\(\)/);
  });

  it('引擎於尺寸變更時重對齊，且 setScreen 拒絕非正數／非有限值（防除以零）', () => {
    expect(engineSrc).toMatch(/private fun onScreenResized\(/);
    expect(engineSrc).toMatch(/widthPx\.isFinite\(\) && widthPx > 0f/);
    expect(engineSrc).toMatch(/heightPx\.isFinite\(\) && heightPx > 0f/);
    expect(engineSrc).toMatch(/coerceIn\(0f, screenW\)/);
    expect(engineSrc).toMatch(/coerceIn\(0f, screenH\)/);
  });

  it('L2 幾何對非正尺寸安全回傳（橫向／直向皆無除以零；#324 PR-2 自 PerchGrid 移至 MotionGeometry）', () => {
    expect(motionGeometrySrc).toMatch(/private fun isPositiveFinite\(n: Double\): Boolean = n\.isFinite\(\) && n > 0/);
    expect(motionGeometrySrc).toMatch(/!isPositiveFinite\(screen\.widthPx\) \|\| !isPositiveFinite\(screen\.catWidthPx\)/);
    // 著陸判定改以正規化座標比較、不除以螢幕尺寸；需除以寬度的 walkRange 先經 canWalkOnPlatform 擋下非正尺寸
    expect(motionGeometrySrc).toMatch(/fun walkRange\([^)]*\): WalkRange\? \{\s*if \(!canWalkOnPlatform\(p, screen\)\) return null/);
  });
});

describe('放養中切換「移除動畫」即時生效（#292）', () => {
  const body = (sig: string): string => service.slice(service.indexOf(sig)).split(/\n {2}\}/)[0]!;

  it('服務啟動時開始監聽，解鎖時補讀，結束時取消註冊', () => {
    expect(service).toMatch(/registerStateReceiver\(\)\s+reducedMotionWatch\.start\(\)/);
    expect(body('private fun resumeAfterUnlock()')).toContain('reducedMotionWatch.refresh()');
    expect(body('override fun onDestroy()')).toContain('reducedMotionWatch.stop()');
    expect(service.match(/reducedMotionWatch\.start\(\)/g)).toHaveLength(1);
  });

  it('監聽與讀取同一項設定；改變時交給引擎並立即更新視窗位置', () => {
    const watch = body('private val reducedMotionWatch').split('private val engineOutput')[0]!;
    expect(watch).toContain('Settings.Global.getUriFor(Settings.Global.ANIMATOR_DURATION_SCALE)');
    expect(watch).toContain('contentResolver.registerContentObserver(uri, false, observer)');
    expect(watch).toContain('contentResolver.unregisterContentObserver(observer)');
    expect(watch).toContain('override fun onChange(selfChange: Boolean) = onChange()');
    expect(watch).toContain('apply = ::applyReducedMotion');
    expect(body('private fun isReducedMotion()')).toContain('Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f');
    expect(body('private fun applyReducedMotion(')).toMatch(/e\.setReducedMotion\(reduced\)[\s\S]*applyEnginePosition\(e\)/);
  });

  it('小房子每次縮放前重讀設定，不沿用拖曳開始時的值', () => {
    const house = readFileSync(join(overlayDir, 'HomeHouseOverlay.kt'), 'utf8');
    expect(service).toContain('HomeHouseOverlay(this, wm, ::isReducedMotion)');
    expect(house).toMatch(/fun setNear\(value: Boolean\) \{[^}]*if \(isReducedMotion\(\)\) \{/);
  });
});

describe('背景中出門（#370）', () => {
  it('直接啟動被拒時，先顯示不接收觸控的 1 px 懸浮窗再啟動一次；每條路徑都有回覆且會移除', () => {
    const kt = readFileSync(join(overlayDir, 'OverlayModule.kt'), 'utf8');
    const start = kt.slice(kt.indexOf('fun startOverlay('), kt.indexOf('fun stopOverlay('));
    expect(start).toMatch(/catch \(e: IllegalStateException\) \{[\s\S]*?startWithVisibleWindow\(intent, promise\)/);
    const retry = start.slice(start.indexOf('private fun startWithVisibleWindow'));
    expect(retry.indexOf('wm.addView(anchor')).toBeLessThan(retry.indexOf('mainHandler.postDelayed(start, ANCHOR_SHOW_MS)'));
    expect(retry).toContain('FLAG_NOT_TOUCHABLE');
    expect(retry.match(/promise\.(resolve|reject)\(/g)).toHaveLength(3);
    expect(retry).toContain('mainHandler.postDelayed(remove, ANCHOR_KEEP_MS)');
  });
});

describe('桌面狀態圖示（#405）', () => {
  const cue = readFileSync(join(overlayDir, 'OverlayCueIcon.kt'), 'utf8');
  const constant = (name: string): number => Number(new RegExp(`const val ${name} = (-?[\\d.]+)f`).exec(cue)![1]);

  it('位置與大小與貓家首頁的提示圖一致', () => {
    const cat = catRoomRect();
    const at = cueRoomRect(true);
    const k = cat.width / HOME_CAT.canvas;
    expect(constant('CUE_LEFT')).toBeCloseTo((at.left - cat.left) / k, 0);
    expect(constant('CUE_TOP')).toBeCloseTo((at.top - cat.top) / k, 0);
    expect(constant('CUE_SIDE')).toBeCloseTo(at.width / k, 0);
  });

  it('不接收觸控、不擋下層點擊；收回、結束、關螢幕時移除', () => {
    expect(cue).toContain('FLAG_NOT_TOUCHABLE');
    expect(cue).toContain('FLAG_NOT_FOCUSABLE');
    expect(cue).toContain('maximumObscuringOpacityForTouch');
    expect(service).toMatch(/ACTION_SCREEN_OFF -> \{[\s\S]*?cueIcon\?\.hide\(\)\s+engine\?\.clearCue\(\)[\s\S]*?ACTION_USER_PRESENT/);
    expect(/private fun goHomeByDrag\(\) \{[\s\S]*?\n {2}\}/.exec(service)![0]).toContain('cueIcon?.hide()');
    expect(/override fun onDestroy\(\) \{[\s\S]*?\n {2}\}/.exec(service)![0]).toContain('cueIcon?.hide()');
  });
});

describe('App 在前景時收起桌面的貓（#421）', () => {
  const activity = readFileSync(join(overlayDir, '..', 'MainActivity.kt'), 'utf8');
  const body = (name: string): string => new RegExp(`private fun ${name}\\(\\) \\{[\\s\\S]*?\\n {2}\\}`).exec(service)![0];

  it('App 看得到時收起、看不到時恢復', () => {
    expect(activity).toMatch(/onStart\(\) \{\s+super\.onStart\(\)\s+CatOverlayService\.setAppInForeground\(true\)/);
    expect(activity).toMatch(/onStop\(\) \{\s+CatOverlayService\.setAppInForeground\(false\)\s+super\.onStop\(\)/);
  });

  it('收起只藏畫面，不結束放養；螢幕關閉或 App 在前景時不恢復', () => {
    const hide = body('onAppForegroundChanged');
    expect(hide).toContain('rootView?.visibility = View.GONE');
    expect(hide).toContain('touchController?.cancelGesture()');
    expect(hide).not.toMatch(/stopSelf|pendingStopReason|emitState|engineActive/);
    expect(body('resumeMotion')).toMatch(/if \(screenPaused \|\| appInForeground\) return\s+rootView\?\.visibility = View\.VISIBLE/);
    expect(body('resumeAfterUnlock')).toContain('resumeMotion()');
    expect(body('scheduleTick')).toContain('|| appInForeground) return');
  });

  it('收起期間看門狗改為詢問 App，自己吃喝仍會回家', () => {
    expect(body('checkTickAlive')).toMatch(/if \(appInForeground\) return pollWhileHidden\(\)\s+val stalled/);
    expect(body('pollWhileHidden')).toContain('if (e.shouldGoHome(pressed = false)) goHome(e.goesHomeForToy)');
  });
});

describe('回家通知（PRD §8.B.4 第 10 點）', () => {
  const notice = readFileSync(join(overlayDir, 'HomeNotice.kt'), 'utf8');

  it('服務結束時依原因與前景狀態決定；沒有通知權限就不顯示，也不另外詢問', () => {
    expect(service).toMatch(/if \(HomeNotice\.isNeeded\(reason, appInForeground\)\) \{\s+runCatching \{ HomeNotice\.show\(this, kittenName\) \}/);
    expect(notice).toContain('stopReason == "self-feeding" && !appInForeground');
    expect(notice).toContain('areNotificationsEnabled()) return');
    expect(notice).not.toContain('requestPermissions');
  });

  it('文案與夜間靜音', () => {
    expect(notice).toContain('"$kittenName 回家吃喝了"');
    expect(notice).toContain('.setSilent(isQuiet(');
    expect(notice).toContain('hourOfDay >= QUIET_FROM_HOUR || hourOfDay < QUIET_UNTIL_HOUR');
  });
});

describe('App 沒收到的回家紀錄（PRD §8.D.1）', () => {
  const pending = readFileSync(join(overlayDir, 'PendingReturns.kt'), 'utf8');

  it('服務結束時暫存；原因清單與 JS 一致，模組可讀取與清除', () => {
    expect(service).toContain('PendingReturns.record(this, id, reason, System.currentTimeMillis())');
    for (const reason of Object.keys(RETURN_REASONS)) expect(pending).toContain(`"${reason}"`);
    expect(readFileSync(join(overlayDir, 'OverlayModule.kt'), 'utf8')).toMatch(/@ReactMethod\s+fun getPendingReturns\(promise: Promise\)[\s\S]+@ReactMethod\s+fun clearPendingReturns\(through: Double, promise: Promise\)/);
  });

  it('App 只把它補進日記，重置、換貓時丟棄', () => {
    const app = readFileSync(join(import.meta.dirname, '..', 'src', 'App.tsx'), 'utf8');
    expect(app).toMatch(/if \(previousId !== null\) \{\s+void takePendingReturns\(getRnOverlayNative\(\), async \(\) => true\)\.catch\(pendingFailed\);/);
    expect(app).toContain('takePendingReturns(getRnOverlayNative(), (returns) => diary.recordReturns(adoptedId, returns))');
  });
});
