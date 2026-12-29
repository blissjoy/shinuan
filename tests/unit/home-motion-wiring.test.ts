/** #333：首頁走路、跳躍、拖曳與摸貓反應的共用流程在手機、網頁兩端都要接上，任一端漏接即失敗。開發自測不等於獨立 QA 驗收。 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO = resolve(import.meta.dirname, '..', '..');
const read = (app: string, file: string): string => readFileSync(join(REPO, 'apps', app, 'src', file), 'utf8');
const ANDROID = 'android-vertical-slice';
const WEB = 'web-vertical-slice';
const SCREENS = 'screens/screens.tsx';

const RULES: ReadonlyArray<readonly [string, string, string, RegExp]> = [
  ['手機：可走可跳由首頁回報', ANDROID, 'App.tsx', /affordances: \(\) => homeRef\.current\?\.affordances\(\) \?\? NO_AFFORDANCES,/],
  ['手機：回報減少動態（只走路）', ANDROID, 'App.tsx', /reducedMotion: \(\) => reduceMotionRef\.current,/],
  ['網頁：可走可跳由首頁回報', WEB, 'App.tsx', /affordances: \(\) => homeRef\.current\?\.affordances\(\) \?\? NO_AFFORDANCES,/],
  ['網頁：回報減少動態（只走路）', WEB, 'App.tsx', /reducedMotion: \(\) => window\.matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches,/],
  ['手機：落地回報', ANDROID, 'App.tsx', /onLanded: petCare\.finishJump,/],
  ['網頁：落地回報', WEB, 'App.tsx', /onLanded: petCare\.finishJump,/],
  ['手機：減少動態改變時重新詢問', ANDROID, 'App.tsx', /useEffect\(\(\) => petCare\.refreshPose\(\), \[petCare, reduceMotion\]\)/],
  ['網頁：減少動態改變時重新詢問', WEB, 'App.tsx', /query\.addEventListener\('change', petCare\.refreshPose\)/],
  ['手機：點碗時點到貓算摸貓，否則開碗', ANDROID, SCREENS, /return catRegionAt\([\s\S]*const part = [^;]*catIn\(rect, x, y\);\s*if \(part\) props\.onPress\?\.\(part\);\s*else other\?\.\(\);[\s\S]*catFirst\(BOWL_TAP_RECTS\[id\], x, y, \(\) => props\.onBowl\?\.\(BOWL_KIND\[id\]\)\)/],
  ['網頁：點碗時點到貓算摸貓，否則開碗', WEB, SCREENS, /catRegionAt\([^;]*;\s*if \(region !== null\) return props\.onPet\(region\);\s*open\(\);[\s\S]*const openRoomBowl = \(bowl: BowlKind\) => \(\): void => \{\s*setBowlFromToolbar\(false\);\s*props\.onBowl\(bowl\);/],
  ['手機：空中不畫陰影', ANDROID, SCREENS, /<CatLayer [^>]*\bgrounded>\s*\{HOME_SHADOW_LAYERS/],
  ['手機：離地時隱藏陰影層', ANDROID, SCREENS, /if \(grounded === true\) opacity\.setValue\(airborne \? 0 : 1\);[\s\S]*?style=\{\[StyleSheet\.absoluteFill, \{ opacity, transform:/],
  ['網頁：離地時隱藏陰影層', WEB, SCREENS, /if \(grounded === true\) box\.current\.style\.opacity = airborne \? '0' : '1';/],
  ['網頁：空中不畫陰影', WEB, SCREENS, /<CatLayer [^>]*\bgrounded>\s*\{HOME_SHADOW_LAYERS/],
  // #333：拖曳
  ['手機：拖曳中切背景即放下', ANDROID, 'App.tsx', /if \(st !== 'active'\) homeRef\.current\?\.endDrag\(true\);/],
  ['手機：減少動態時放手直接落定', ANDROID, 'App.tsx', /homeDragTarget\(\(\) => homeRef\.current, \(\) => reduceMotionRef\.current\)/],
  ['手機：舞台鎖住時不接手勢', ANDROID, SCREENS, /const drag = onDragStart\(props\.drag, [\s\S]*drag=\{homeStageTapDisabled\(props\.futureLocked === true\) \? undefined : drag\}/],
  ['手機：按在貓身上且可拖才接管', ANDROID, SCREENS, /onStartShouldSetPanResponderCapture: [\s\S]*?canDrag\(\) === true && latest\.current\.onCat\(press\.x, press\.y\);/],
  ['手機：拖曳中不讓出手勢', ANDROID, SCREENS, /onPanResponderTerminationRequest: \(\) => false,/],
  ['手機：沒拖曳才算點擊', ANDROID, SCREENS, /onPanResponderRelease: \(\) => \{ if \(session\?\.end\(\) !== true\) latest\.current\.onTap\(/],
  ['手機：手勢取消視為放手', ANDROID, SCREENS, /onPanResponderTerminate: \(\) => \{ session\?\.end\(\); \},/],
  ['手機：貓、貓碗與家門都能抓貓', ANDROID, SCREENS, /<CatGrab style=\{at\(catRoomRect\(\)\)\} drag=\{props\.drag\}[\s\S]*<CatGrab key=\{id\}[^\n]*drag=\{props\.drag\}[\s\S]*<CatGrab style=\{at\(HOME_DOOR_RECT\)\} drag=\{props\.drag\}/],
  ['網頁：拖曳中切背景即放下', WEB, 'App.tsx', /createPageAppState\(document, window\)\.addEventListener\('change', \(st\) => \{\s*if \(st !== 'active'\) homeRef\.current\?\.endDrag\(true\);/],
  ['網頁：減少動態時放手直接落定', WEB, 'App.tsx', /homeDragTarget\(\(\) => homeRef\.current, \(\) => window\.matchMedia\('\(prefers-reduced-motion: reduce\)'\)\.matches\)/],
  ['網頁：房間掛上拖曳手勢', WEB, SCREENS, /attachCatDrag\(stageBox\.current, window, [\s\S]*<div ref=\{stageBox\} className="home-stage"/],
  ['網頁：舞台鎖住時不接手勢', WEB, SCREENS, /gesture\.current = \{ drag: homeStageTapDisabled\(props\.futureLocked\) \? undefined : onDragStart\(props\.drag, /],
  // #333：雙擊頭部翻肚與摸醒
  ['手機：點到的部位交給共用控制器', ANDROID, 'App.tsx', /onPet=\{region => void homeRef\.current\?\.pet\(region\)\}/],
  ['網頁：點到的部位交給共用控制器', WEB, 'App.tsx', /onPet=\{\(region\) => void homeRef\.current\?\.pet\(region\)\}/],
  ['手機：互動用共用結算（含雙擊判斷）', ANDROID, 'App.tsx', /interact: petCare\.interact,/],
  ['網頁：互動用共用結算（含雙擊判斷）', WEB, 'App.tsx', /interact: petCare\.interact,/],
  ['手機：螢幕報讀摸貓不帶部位，不算雙擊', ANDROID, SCREENS, /testID="btn-home-cat"\s+onPress=\{[^\n]*locationX === undefined \? props\.onPress\?\.\(\) : tapCat\(/],
  ['網頁：鍵盤與報讀摸貓不帶部位，不算雙擊', WEB, SCREENS, /onClick=\{\(\) => props\.onPet\(\)\} data-testid="btn-home-cat"/],
];

describe('首頁走路、跳躍、拖曳與摸貓反應的兩端接線', () => {
  it.each(RULES)('%s', (_, app, file, re) => {
    expect(read(app, file)).toMatch(re);
  });
});
