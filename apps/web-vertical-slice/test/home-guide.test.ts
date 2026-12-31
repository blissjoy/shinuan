/** PRD §8.D.2、TC-HOME-04：兩端何時出現引導、如何叫出，文案用同一份。開發自測不等於獨立 QA 驗收。 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

describe.each(['web-vertical-slice', 'android-vertical-slice'])('新手引導：%s', (app) => {
  const read = (file: string): string => readFileSync(join(import.meta.dirname, '..', '..', app, 'src', file), 'utf8');
  const page = read('App.tsx');

  it('只有命名完成會自動出現，且等領養完成畫面結束', () => {
    expect(page).toMatch(/\[\{ type: 'CONFIRM_NAME', name \}\], onNamed\)/);
    expect(page.match(/claimFirst\(\)/g)).toHaveLength(1);
    expect(page).toMatch(/guide === 'OPEN' && !adoptedCard && screen === 'ADOPTED'/);
  });

  it('啟動時已有領養存檔就不再自動出現', () => expect(page).toMatch(/save\.kind !== 'none'\) void guideSeen\.markSeen\(\)/));

  it('從齒輪選單叫出，先收選單', () => {
    expect(page).toContain("onGuide={() => setGuide('OPEN')}");
    expect(read('screens/screens.tsx')).toMatch(/(setSettingsOpen\(false\)|setMenu\(null\)); props\.onGuide\(\);/);
  });

  it('文字都取自共用套件', () => {
    const src = read('screens/home-guide.tsx');
    expect(src).toContain('homeGuideSteps({ roam');
    expect(src.replace(/\/\*[\s\S]*?\*\/|\/\/.*/g, '')).not.toMatch(/[\u4e00-\u9fff]/);
  });
});
