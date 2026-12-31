/** 手機首頁引用的房間素材須與 @shinuan/pet-session 一致（#333、#350）；版面數值測試在 packages/pet-session/test/。 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { bowlStaleImages, staleImagePath, HOME_BOWLS, HOME_BACKGROUND_PATHS, HOME_DOOR_PATHS, HOME_FURNITURE, HOME_PROPS, LITTER_BOX_LEVELS, LITTER_BOX_PATHS, propImagePath } from '@shinuan/pet-session';
import { SCREEN_TITLES } from '../src/view-model/flow';

const repoRoot = join(import.meta.dirname, '..', '..', '..');
const uiSource = readFileSync(join(import.meta.dirname, '..', 'src', 'screens', 'screens.tsx'), 'utf8');

describe('首頁資產引用', () => {
  it('screens.tsx 引用的背景、家具與道具路徑與共用資料一致且檔案存在', () => {
    const propImages = HOME_PROPS.flatMap((p) => p.images);
    const paths = [...Object.values(HOME_BACKGROUND_PATHS), ...HOME_FURNITURE.map((f) => f.path), ...propImages.map(propImagePath), ...HOME_BOWLS.flatMap((p) => bowlStaleImages(p.id).map(staleImagePath)), ...Object.values(LITTER_BOX_PATHS)];
    const required = [...uiSource.matchAll(/require\('\.\.\/\.\.\/\.\.\/\.\.\/(assets\/scene\/(?:backgrounds|furniture)\/[^']+)'\)/g)].map((m) => m[1]!);
    expect([...required].sort()).toEqual([...paths].sort());
    for (const p of paths) expect(existsSync(join(repoRoot, p)), p).toBe(true);
    // 晚上用夜景、白天用日景，不可對調。
    const day = /, night && s\.hidden\][^\n]*require\('([^']+)'\)/.exec(uiSource)?.[1];
    const night = /, !night && s\.hidden\][^\n]*require\('([^']+)'\)/.exec(uiSource)?.[1];
    expect(night).toBe(`../../../../${HOME_BACKGROUND_PATHS.night}`);
    expect(day).toBe(`../../../../${HOME_BACKGROUND_PATHS.day}`);
    for (const f of HOME_FURNITURE) expect(uiSource).toContain(`${f.id}: require('../../../../${f.path}')`);
    for (const image of propImages) expect(uiSource).toContain(`${image}: require('../../../../${propImagePath(image)}')`);
    for (const level of LITTER_BOX_LEVELS) expect(uiSource).toContain(`${level}: require('../../../../${LITTER_BOX_PATHS[level]}')`);
  });

  it('不再引用舊的跳出碗圖', () => {
    expect(uiSource).not.toMatch(/prop_(?:kibble|water)_bowl/);
  });

  it('房間內的圖都關閉淡入並以 resize 載入', () => {
    const images = [...uiSource.matchAll(/<Image\b[\s\S]*?\/>/g)].map((m) => m[0]).filter((tag) => !tag.includes('source={cue}'));
    expect(images.length).toBeGreaterThanOrEqual(5);
    for (const tag of images) {
      expect(tag).toContain('fadeDuration={0}');
      expect(tag).toContain('resizeMethod="resize"');
    }
  });
});

describe('家門（#370）', () => {
  const web = readFileSync(join(repoRoot, 'apps', 'web-vertical-slice', 'src', 'screens', 'screens.tsx'), 'utf8');

  it('手機畫門、網頁沒有門', () => {
    expect(uiSource).toContain('<HomeDoorArt locked={door.locked}');
    expect(uiSource).toContain('testID="btn-room-door"');
    expect(web).not.toMatch(/HomeDoor|HOME_DOOR|btn-room-door/);
  });

  it('上鎖顯示關著的門、沒上鎖顯示打開的門；兩張都先掛載且關閉淡入', () => {
    const art = readFileSync(join(import.meta.dirname, '..', 'src', 'screens', 'home-door.tsx'), 'utf8');
    expect(art).toContain(`const CLOSED = require('../../../../${HOME_DOOR_PATHS.closed}');`);
    expect(art).toContain(`const OPEN = require('../../../../${HOME_DOOR_PATHS.open}');`);
    for (const p of Object.values(HOME_DOOR_PATHS)) expect(existsSync(join(repoRoot, p)), p).toBe(true);
    const images = [...art.matchAll(/<Image\b[\s\S]*?\/>/g)].map((m) => m[0]);
    expect(images).toHaveLength(3);
    for (const tag of images) {
      expect(tag).toContain('fadeDuration={0}');
      expect(tag).toContain('resizeMethod="resize"');
    }
    expect(images[0]).toMatch(/!props\.locked && s\.hidden\][\s\S]*source=\{CLOSED\}/);
    expect(images[1]).toMatch(/\[s\.art, props\.locked && s\.hidden\][\s\S]*source=\{OPEN\}/);
    expect(images[2]).toContain('source={props.locked ? CLOSED : OPEN}');
    expect(uiSource).toContain('style={at(furnitureImageRect(HOME_DOOR_SPRITE))}');
  });

  it('畫在家具之後、貓的後面；鎖住時不能切換', () => {
    const at = (text: string) => uiSource.indexOf(text);
    expect(at('<HomeDoorArt')).toBeGreaterThan(at('{HOME_FURNITURE.map('));
    expect(at('<HomeDoorArt')).toBeLessThan(at('<CatStage ref='));
    expect(uiSource).toMatch(/<CatGrab style=\{at\(HOME_DOOR_RECT\)\}[^\n]*\n\s*<Pressable disabled=\{!door\.onPress\} style=\{StyleSheet\.absoluteFill\}/);
    expect(uiSource).toContain('onPress: homeStageTapDisabled(props.futureLocked === true) ? undefined : () => props.onDoor?.(!doorLocked)');
  });
});

describe('狀態列（#380）', () => {
  const bar = readFileSync(join(import.meta.dirname, '..', 'src', 'screens', 'home-status-bar.tsx'), 'utf8');

  it('在家與放養中共用同一個首頁，狀態列包住內容並取代舊文字列', () => {
    expect(uiSource.match(/<HomeStatusFrame \{\.\.\.status\}>/g)).toHaveLength(1);
    expect(uiSource.match(/<\/HomeStatusFrame>/g)).toHaveLength(1);
    expect(uiSource).not.toMatch(/home-needs|home-streak|\} 的家/);
  });

  it('拖起貓、出門或回家時收合', () => {
    expect(uiSource).toContain('onDragStart(props.drag, () => setStatusOpen(false))');
    expect(uiSource).toContain('? undefined : drag}');
    expect(uiSource).toContain('React.useEffect(() => setStatusOpen(false), [away]);');
  });

  it('整列是一個有展開狀態的按鈕，高度至少 44；面板絕對定位且排在內容之後，蓋住底下的點擊', () => {
    expect(bar.match(/<Pressable /g)).toHaveLength(1);
    expect(bar).toMatch(/accessibilityRole="button" accessibilityLabel=\{homeStatusLabel\(status\)\} accessibilityState=\{\{ expanded: props\.open \}\}/);
    expect(Number(/BAR_HEIGHT = (\d+)/.exec(bar)?.[1])).toBeGreaterThanOrEqual(44);
    expect(bar.indexOf('testID="home-status-panel"')).toBeGreaterThan(bar.indexOf('{props.children}'));
    expect(bar).toMatch(/panel: \{[^}]*position: 'absolute'/);
    // D-UP-08：齒輪在同一行，窄畫面長條換到圖示下方。
    expect(bar).toMatch(/<\/Pressable>\s+\)\}\s+\{props\.settings\}\s+<\/View>\s+\{props\.children\}/);
    expect(bar).toMatch(/top: \{ flexDirection: 'row'/);
    expect(bar).toMatch(/item: \{[^}]*flexWrap: 'wrap'/);
    expect(bar).not.toContain('pointerEvents');
  });

  it('貓的名字在展開面板第一行', () => {
    expect(uiSource).toContain('const status = { name: props.name, ');
    expect(bar).toMatch(/style=\{s\.panel\}>\s*<CatSection name=\{props\.name\}/);
    expect(bar).toMatch(/style=\{s\.section\}>\s*<Text [^>]*testID="home-name"[^>]*>\{props\.name\}<\/Text>/);
  });

  it('首頁與配對以外的領養頁不顯示標題，名稱留給報讀；資料來源在最下方，頂列與頁尾都沒有重置（D-UP-01、D-UP-10）', () => {
    const app = readFileSync(join(import.meta.dirname, '..', 'src', 'App.tsx'), 'utf8');
    const ui = readFileSync(join(import.meta.dirname, '..', 'src', 'screens', 'ui.tsx'), 'utf8');
    expect(app).toContain("const noTitleBar = screen === 'ADOPTED';");
    expect(app).toContain('<StatusBar barStyle="dark-content" />');
    expect(app).toContain("const visibleTitle = screen === 'CONFIRM_PAIRING' && picking === null ? SCREEN_TITLES[screen] : null;");
    expect(app).toContain('{visibleTitle === null ? <HiddenTitle title={SCREEN_TITLES[screen]} /> : null}');
    expect(app).toMatch(/\{noTitleBar \? null : \([\s\S]*?<TopBar title=\{visibleTitle\} /);
    expect(SCREEN_TITLES.CONFIRM_PAIRING).toBe('拾起你我緣分');
    expect(app).toMatch(/<\/DiagnosticsPanel>\s+\) : null\}\s+\{noTitleBar \? <PageFooter dataSource=\{dataSourceLabel\} \/> : null\}/);
    expect(ui).toMatch(/style=\{styles\.hiddenTitle\} accessibilityRole="header"/);
    expect(ui).not.toMatch(/btn-reset|onReset/);
    expect(ui).toContain('if (props.title === null && props.dataSource === null && props.onBack === null) return null;');
  });

  it('避開系統列只在原生內容容器做一次，底色同頁面底色', () => {
    const src = join(import.meta.dirname, '..', 'src');
    const main = join(import.meta.dirname, '..', 'android', 'app', 'src', 'main');
    for (const file of readdirSync(src, { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f))) {
      expect(readFileSync(join(src, file), 'utf8'), file).not.toMatch(/StatusBar\.currentHeight|belowStatusBar/);
    }
    const activity = readFileSync(join(main, 'java', 'com', 'shinuan', 'vslice', 'MainActivity.kt'), 'utf8');
    expect(activity).toContain('WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()');
    expect(activity).toContain('view.setPadding(bars.left, bars.top, bars.right, bottom)');
    expect(activity, '鍵盤彈出時底部留白').toContain('maxOf(bars.bottom, insets.getInsets(WindowInsetsCompat.Type.ime()).bottom)');
    expect(readFileSync(join(src, 'App.tsx'), 'utf8'), '命名視窗隨鍵盤捲到看得見').toMatch(/<ScrollView ref=\{scrollRef\} onLayout=\{revealNaming\}/);
    expect(activity).toContain('.setInsets(types, Insets.NONE)');
    expect(activity).toContain('content.setBackgroundColor(ContextCompat.getColor(this, R.color.paper))');
    const tokens = JSON.parse(readFileSync(join(repoRoot, 'content', 'ui', 'ui-tokens.v1.json'), 'utf8')) as { colors: Record<string, string> };
    expect(readFileSync(join(main, 'res', 'values', 'colors.xml'), 'utf8')).toContain(`<color name="paper">${tokens.colors['color.bg.paper']}</color>`);
  });

  it('文字都限制放大倍率、圖示檔存在、不自行判斷門檻', () => {
    for (const tag of bar.match(/<Text\b[^>]*>/g)!) expect(tag).toContain('maxFontSizeMultiplier={MAX_FONT_SCALE}');
    const icons = [...bar.matchAll(/require\('\.\.\/\.\.\/\.\.\/\.\.\/([^']+)'\)/g)].map((m) => m[1]!);
    expect(icons).toHaveLength(5);
    for (const p of icons) expect(existsSync(join(repoRoot, p)), p).toBe(true);
    expect(bar).not.toMatch(/BEHAVIOR_CONSTANTS|\.value\s*[<>]/);
  });
});

describe('側走接線（#292）', () => {
  const app = readFileSync(join(import.meta.dirname, '..', 'src', 'App.tsx'), 'utf8');

  it('控制器同時拿到 setSideWalk 與 motion.sideWalk；側面圖未確認或開啟減少動態時走正面', () => {
    expect(app).toContain('setSideWalk: (view) => stageRef.current?.setSideWalk(view) ?? Promise.resolve(null),');
    expect(app).toContain('sideWalk: () => sideReadyRef.current && !reduceMotionRef.current');
    expect(app).toContain('const sideReadyRef = useRef(false);');
  });

  it('貓圖與提示圖沿用貓的高度位置', () => {
    expect(uiSource).toContain('translateY.setValue(y * height);');
    expect(uiSource).toContain('<CatLayer position={props.catPosition} stageWidth={stage.width} grounded>');
    // 提示圖另依耳型上移（#333），與網頁共用 cueEarLift
    expect(uiSource).toContain('-cueEarLift(cueEars, x) * height');
    expect(uiSource).toContain('maxOffset={CUE_MAX_OFFSET} cueEars={props.view.kitten.genetics.appearance.ears}>');
  });

  it('側走中點貓用點擊當下的側面姿勢', () => {
    expect(uiSource).toContain('const { side } = props.catPosition.get();');
    expect(uiSource).toContain('return side === null ? touchPose : { ...touchPose, coreAnimIndex: 0, ...side };');
    expect(uiSource).toContain('touchRegion(x, y, catSide, catSide, tapPose())');
    expect(uiSource).toContain('isOnCat(x / catSide, y / catSide, tapPose())');
  });
});
