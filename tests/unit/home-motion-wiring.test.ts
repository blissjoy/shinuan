/** #333：首頁走路與跳躍的共用流程在手機、網頁兩端都要接上，任一端漏接即失敗。開發自測不等於獨立 QA 驗收。 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const REPO = resolve(import.meta.dirname, '..', '..');
const read = (app: string, file: string): string => readFileSync(join(REPO, 'apps', app, 'src', file), 'utf8');
const ANDROID = 'android-vertical-slice';
const WEB = 'web-vertical-slice';
const SCREENS = 'screens/screens.tsx';

const RULES: ReadonlyArray<readonly [string, string, string, RegExp]> = [
  ['手機：可走可跳由首頁回報，減少動態時都不行', ANDROID, 'App.tsx', /affordances: \(\) => \(reduceMotionRef\.current \? NO_AFFORDANCES : \(homeRef\.current\?\.affordances\(\)/],
  ['網頁：可走可跳由首頁回報，減少動態時都不行', WEB, 'App.tsx', /affordances: \(\) => \([^?]*prefers-reduced-motion: reduce[^?]*\? NO_AFFORDANCES : \(homeRef\.current\?\.affordances\(\)/],
  ['手機：落地回報', ANDROID, 'App.tsx', /onLanded: petCare\.finishJump,/],
  ['網頁：落地回報', WEB, 'App.tsx', /onLanded: petCare\.finishJump,/],
  ['手機：減少動態改變時重新詢問', ANDROID, 'App.tsx', /useEffect\(\(\) => petCare\.refreshPose\(\), \[petCare, reduceMotion\]\)/],
  ['網頁：減少動態改變時重新詢問', WEB, 'App.tsx', /query\.addEventListener\('change', petCare\.refreshPose\)/],
  ['手機：點碗時點到貓算摸貓，否則開碗', ANDROID, SCREENS, /const part = [^;]*catRegionAt\([^;]*;\s*if \(part\) props\.onPress\?\.\(part\);\s*else props\.onBowl\?\.\(BOWL_KIND\[id\]\);/],
  ['網頁：點碗時點到貓算摸貓，否則開碗', WEB, SCREENS, /catRegionAt\([^;]*;\s*if \(region === null\) props\.onBowl\(bowl\);\s*else props\.onPet\(region\);/],
  ['手機：空中不畫陰影', ANDROID, SCREENS, /<CatLayer [^>]*\bgrounded>\s*\{HOME_SHADOW_LAYERS/],
  ['手機：離地時隱藏陰影層', ANDROID, SCREENS, /if \(grounded === true\) opacity\.setValue\(airborne \? 0 : 1\);[\s\S]*?style=\{\[StyleSheet\.absoluteFill, \{ opacity, transform:/],
  ['網頁：離地時隱藏陰影層', WEB, SCREENS, /if \(grounded === true\) box\.current\.style\.opacity = airborne \? '0' : '1';/],
  ['網頁：空中不畫陰影', WEB, SCREENS, /<CatLayer [^>]*\bgrounded>\s*\{HOME_SHADOW_LAYERS/],
];

describe('首頁走路與跳躍的兩端接線', () => {
  it.each(RULES)('%s', (_, app, file, re) => {
    expect(read(app, file)).toMatch(re);
  });
});
