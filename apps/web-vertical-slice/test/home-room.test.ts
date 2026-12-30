/// <reference types="vite/client" />
/** 網頁首頁引用的房間素材須與 @shinuan/pet-session 一致（#350），且樣式表不得另寫房間座標。 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { bowlStaleImages, staleImagePath, HOME_BOWLS, HOME_BACKGROUND_PATHS, HOME_FURNITURE, HOME_ICON_PATHS, HOME_PROPS, HOME_STATUS_COLORS, LITTER_BOX_PATHS, propImagePath, type HomeCareView } from '@shinuan/pet-session';
import { HomeStatusBar } from '../src/screens/home-status-bar';
import { TopBar } from '../src/components/ui';
import { SCREEN_TITLES } from '../src/view-model/flow';

const app = join(import.meta.dirname, '..');
const repoRoot = join(app, '..', '..');
const uiSource = readFileSync(join(app, 'src', 'screens', 'screens.tsx'), 'utf8');
const css = readFileSync(join(app, 'src', 'styles', 'app.css'), 'utf8');

describe('網頁首頁房間', () => {
  it('screens.tsx 引用的背景、家具與道具路徑與共用資料一致且檔案存在', () => {
    const expected: Record<string, string> = {
      homeBgDayUrl: HOME_BACKGROUND_PATHS.day,
      homeBgNightUrl: HOME_BACKGROUND_PATHS.night,
      ...Object.fromEntries(HOME_FURNITURE.map((f) => [f.id, f.path])),
      ...Object.fromEntries(HOME_PROPS.flatMap((p) => p.images.map((image) => [image, propImagePath(image)]))),
      ...Object.fromEntries(HOME_BOWLS.flatMap((p) => bowlStaleImages(p.id).map((image) => [image, staleImagePath(image)]))),
      ...Object.fromEntries(Object.entries(LITTER_BOX_PATHS).map(([level, path]) => [`litter_box__${level}`, path])),
      scoop: HOME_ICON_PATHS.scoop,
      feather_wand: HOME_ICON_PATHS.wand,
      kibble_pour: HOME_ICON_PATHS.pour_food,
      water_pour: HOME_ICON_PATHS.pour_water,
    };
    const imported = Object.fromEntries(
      [...uiSource.matchAll(/import (\w+) from '\.\.\/\.\.\/\.\.\/\.\.\/(assets\/scene\/(?:backgrounds|furniture|props)\/[^']+)\?url'/g)].map((m) => [m[1]!, m[2]!]),
    );
    expect(imported).toEqual(expected);
    for (const p of Object.values(expected)) expect(existsSync(join(repoRoot, p)), p).toBe(true);
    expect(uiSource).toContain('[homeBgDayUrl, homeBgNightUrl].map(');
  });

  it('貓砂盆畫在貓後面，四態都先載入，點擊沿用貓碗的判斷', () => {
    const order = ['data-testid="home-litter-box"', 'data-testid="home-cat"', 'data-testid="btn-litter-box"'].map((s) => uiSource.indexOf(s));
    expect(order).not.toContain(-1);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(uiSource).toContain('{LITTER_BOX_LEVELS.map((level) => (');
    expect(uiSource).toContain('{night && <NightTint rect={litterRect} url={LITTER_BOX_URLS[litterLevel]} />}');
    expect(uiSource).toContain('onClick={(event) => tapProp(event, props.onLitterBox)}');
  });

  it('房間圖層的樣式不含寫死的位置', () => {
    for (const selector of ['.home-layer', '.home-cat', '.home-cue']) {
      const body = css.split(`\n${selector} {`)[1]?.split('}')[0];
      expect(body, selector).toBeDefined();
      expect(body, selector).not.toMatch(/\b(?:left|right|top|bottom|inset|width|height)\s*:/);
    }
  });
});

describe('狀態列（#380）', () => {
  const bar = readFileSync(join(app, 'src', 'screens', 'home-status-bar.tsx'), 'utf8');

  it('放在房間外面的上方，並取代舊文字列；拖起貓時收合', () => {
    const at = uiSource.indexOf('<HomeStatusBar ');
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(uiSource.indexOf('<div ref={stageBox}'));
    expect(uiSource).not.toMatch(/home-needs|home-streak|歡迎回家/);
    expect(uiSource).toContain('onDragStart(props.drag, () => setStatusOpen(false))');
  });

  it('整列是一個有展開狀態的按鈕，與齒輪同一行且都至少 48；面板浮在房間上', () => {
    expect(bar.match(/<button /g)).toHaveLength(1);
    expect(bar).toContain('aria-label={homeStatusLabel(status)} aria-expanded={open}');
    const rule = (selector: string): string => css.split(`\n${selector} {`).at(-1)!.split('}')[0]!;
    expect(rule('.home-status-bar')).toContain('min-height: calc(var(--space-unit) * 12);');
    expect(rule('.home-status-top')).toContain('display: flex;');
    expect(rule('.home-settings-btn')).toMatch(/flex: none;[\s\S]*width: calc\(var\(--space-unit\) \* 12\);\s+height: calc\(var\(--space-unit\) \* 12\);/);
    expect(rule('.home-status')).toMatch(/position: relative;[\s\S]*z-index: 1;/);
    expect(rule('.home-status-panel')).toContain('position: absolute;');
  });

  it('長條放不下時換到圖示下方', () => {
    expect(css).toMatch(/\.home-status-item \{ flex-wrap: wrap;/);
    expect(css).toContain('.home-status-item .home-status-track { flex: 1 0 calc(var(--space-unit) * 6); }');
  });

  it('首頁不顯示標題列：名稱留給報讀，資料來源在最下方', () => {
    const page = readFileSync(join(app, 'src', 'App.tsx'), 'utf8');
    expect(page).toContain("const noTitleBar = screen === 'ADOPTED';");
    expect(page).toContain('{noTitleBar ? <h1 className="visually-hidden" data-testid="screen-title">{title}</h1> : <TopBar ');
    expect(page).toMatch(/<\/DiagnosticsPanel>\s+\) : null\}\s+\{noTitleBar && <PageActions dataSource=\{dataSource\} \/>\}/);
  });

  it('領養流程只有配對頁顯示標題，頂列沒有重置；沒有返回鍵與資料來源時只留報讀名稱（D-UP-01）', () => {
    const bar = (props: Partial<Parameters<typeof TopBar>[0]>): string => renderToStaticMarkup(createElement(TopBar, { title: '頁名', showTitle: false, onBack: null, dataSource: null, ...props }));
    expect(bar({})).toBe('<h1 class="visually-hidden" data-testid="screen-title">頁名</h1>');
    expect(bar({ showTitle: true })).toMatch(/<h1 class="title [^"]*" data-testid="screen-title">頁名/);
    expect(bar({ onBack: () => undefined })).toMatch(/visually-hidden[\s\S]*btn-back/);
    expect(bar({ dataSource: 'fixture' })).toContain('data-source-badge');
    expect(bar({ showTitle: true, onBack: () => undefined, dataSource: 'fixture' })).not.toContain('btn-reset');
    const page = readFileSync(join(app, 'src', 'App.tsx'), 'utf8');
    expect(page).toContain("const showTitle = route !== 'FLOW' || (screen === 'CONFIRM_PAIRING' && picking === null);");
    expect(SCREEN_TITLES.CONFIRM_PAIRING).toBe('拾起你我緣分');
  });

  it('重置在齒輪選單，不受測試工具旗標限制；進不了貓家的畫面也有（D-UP-10）', () => {
    const page = readFileSync(join(app, 'src', 'App.tsx'), 'utf8');
    expect(page).toContain("onReset={() => setConfirm('reset')}");
    expect(uiSource).toMatch(/settingsOpen && \([\s\S]*?testId="home-settings-panel"[\s\S]*?setSettingsOpen\(false\); props\.onReset\(\);[\s\S]*?testId="btn-reset"/);
    for (const id of ['no-parents', 'missing-preview', 'missing-litter', 'missing-kitten', 'missing-adopted']) expect(page, id).toMatch(new RegExp(`stuck\\('[^']+', '${id}'\\)`));
  });

  it('工具列的水與食物打開貓碗選單，錨在工具列按鈕（D-UP-11）', () => {
    expect(uiSource).toContain("water: toolbarBowl('water'), food: toolbarBowl('food'),");
    expect(uiSource).toContain('anchor={(bowlFromToolbar ? toolbarRefs : bowlRefs)[openBowl.bowl]}');
    expect(uiSource).toContain('noBowls: care === null');
  });

  it('領養完成畫面不透明、蓋滿視窗且沒有淡入（D-UP-09）', () => {
    const rule = css.split('\n.adopted-card {')[1]!.split('}')[0]!;
    expect(rule).toMatch(/position: fixed;\s+inset: 0;/);
    expect(rule).toContain('background-color: var(--color-bg-paper);');
    expect(rule).not.toMatch(/opacity|animation|transition/);
  });

  it('實際畫出的內容：收合只有積分文字，展開第一行是名字；長條與顏色依數值', () => {
    const render = (open: boolean): string =>
      renderToStaticMarkup(
        createElement(HomeStatusBar, {
          name: '小黑糖',
          needs: { hunger: 39, hydration: 80, mood: 94, health: 25, coins: 225 },
          care: { streak: { days: 1, fed: true, watered: false, interacted: true }, traits: { appetite: 'low', thirst: null }, revealed: ['affection'], quirks: [] } as unknown as HomeCareView,
          diary: createElement('i', { 'data-testid': 'diary-slot' }),
          open,
          onToggle: () => undefined,
          settings: null,
        }),
      );
    const text = (html: string): string => html.replace(/<[^>]*>/g, '');
    const closed = render(false);
    expect(text(closed)).toBe('225▼');
    expect(closed).toContain('aria-label="飽食 39（偏低）、水分 80、心情 94、健康 25（危急）、積分 225" aria-expanded="false"');
    for (const [width, level] of [['39%', 'low'], ['80%', 'ok'], ['94%', 'ok'], ['25%', 'critical']] as const) {
      expect(closed).toContain(`style="width:${width};background-color:${HOME_STATUS_COLORS[level]}"`);
    }
    const opened = render(true);
    expect(opened).toContain('aria-expanded="true"');
    expect(text(opened)).toMatch(/^225▲小黑糖飽食39水分80心情94健康25積分225連續照顧 1／3 天[^]*個性：黏人・？？？・？？？・？？？\n食慾：不愛吃　喝水：？？？　體質：？？？$/);
  });
});

describe('側走接線（#292）', () => {
  const page = readFileSync(join(app, 'src', 'App.tsx'), 'utf8');
  const screens = readFileSync(join(app, 'src', 'screens', 'screens.tsx'), 'utf8');

  it('控制器同時拿到 setSideWalk 與 motion.sideWalk；側面圖未確認或開啟減少動態時走正面', () => {
    expect(page).toContain('setSideWalk: (view) => stageRef.current?.setSideWalk(view) ?? Promise.resolve(null),');
    expect(page).toContain("sideWalk: () => sideReadyRef.current && !window.matchMedia('(prefers-reduced-motion: reduce)').matches");
    expect(page).toContain('const sideReadyRef = useRef(false);');
  });

  it('貓圖與提示圖沿用貓的高度位置', () => {
    expect(screens).toContain('${y * 100}%');
    expect(screens).toContain('<CatLayer position={props.catPosition} grounded>');
    // 提示圖另依耳型上移（#333），與手機共用 cueEarLift
    expect(screens).toContain('cueEarLift(cueEars, x) * 100');
    expect(screens).toContain('maxOffset={CUE_MAX_OFFSET} cueEars={kitten.kitten.genetics.appearance.ears}>');
  });
});
