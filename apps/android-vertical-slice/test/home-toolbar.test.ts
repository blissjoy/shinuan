/**
 * 首頁圖示工具列、玩具與貓碗選單、放養中的房間（#395）：實際掛載 HomeScreen，只把原生元件與 Rive 舞台換成替身。
 * 開發自測不等於獨立 QA 驗收。
 */
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { act, createElement, useLayoutEffect, type ComponentProps, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANIM_PLAY, HOME_CAT, HOME_ICON_PATHS, HOME_ROOM_SIZE, HOME_WALK_RANGE, LITTER_BOX_TAP_RECT, TOY_AWAY_FEEDBACK, createCatPosition, createAudioController, toStageRect, type HomeCareView, type HomeState } from '@shinuan/pet-session';
import type { OverlayState } from '../src/overlay/overlay-bridge';

/** 目前掛載中、有 testID 的元件；`back` 為返回鍵的處理函式；`texts` 為畫面上的文字元件。 */
const ui = vi.hoisted(() => ({ byId: new Map<string, Record<string, any>>(), back: [] as (() => boolean)[], cats: 0, catMounts: 0, night: false, still: null as string | null, composeError: null as string | null, stage: {} as Record<string, unknown>, layouts: new Set<(e: unknown) => void>(), texts: new Set<Record<string, any>>() }));

vi.mock('react-native', () => {
  const host = (leaf: boolean) => function Host(props: Record<string, any>): ReactNode {
    useLayoutEffect(() => {
      if (props.testID === undefined) return undefined;
      ui.byId.set(props.testID, props);
      return () => { if (ui.byId.get(props.testID) === props) ui.byId.delete(props.testID); };
    });
    useLayoutEffect(() => {
      if (props.onLayout === undefined) return undefined;
      ui.layouts.add(props.onLayout);
      return () => void ui.layouts.delete(props.onLayout);
    });
    return leaf ? null : props.children;
  };
  function Text(props: Record<string, any>): ReactNode {
    useLayoutEffect(() => { ui.texts.add(props); return () => void ui.texts.delete(props); });
    return createElement(TextHost, props);
  }
  const TextHost = host(true);
  class Value {
    setValue(): void {}
    interpolate(): number { return 0; }
  }
  const run = () => ({ start() {}, stop() {} });
  const View = host(false);
  return {
    View, ScrollView: View, Pressable: View, Text, Image: host(true), TextInput: host(true), ActivityIndicator: host(true),
    Animated: { View, Image: host(true), Value, timing: run, sequence: run },
    Easing: { inOut: () => 0, quad: 0 },
    PanResponder: { create: () => ({ panHandlers: {} }) },
    AccessibilityInfo: { isReduceMotionEnabled: async () => true, addEventListener: () => ({ remove() {} }) },
    BackHandler: { addEventListener: (_: string, fn: () => boolean) => { ui.back.push(fn); return { remove: () => void ui.back.splice(ui.back.indexOf(fn), 1) }; } },
    Platform: { OS: 'android', select: () => undefined },
    StyleSheet: { create: (s: unknown) => s, absoluteFill: {}, flatten: (s: unknown) => s },
  };
});
vi.mock('../src/rive-stage/CatStage', () => ({
  CatStage: () => {
    useLayoutEffect(() => { ui.cats += 1; ui.catMounts += 1; return () => { ui.cats -= 1; }; }, []);
    return null;
  },
}));
vi.mock('../src/platform/local-night', () => ({ useLocalNight: () => ui.night }));
vi.mock('../src/screens/hooks', () => ({ useStageSlots: () => ({ slots: null, error: ui.composeError, ...ui.stage }), useStillCat: () => ui.still }));

// Metro 的圖檔 require 在 Node 讀不到，改成回傳檔案路徑。
const require = createRequire(import.meta.url);
(require('node:module') as { _extensions: Record<string, (m: { exports: unknown }, file: string) => void> })._extensions['.png'] = (m, file) => { m.exports = file; };

const { HomeScreen } = await import('../src/screens/screens');
const { HomeAudioSwitches } = await import('../src/screens/home-audio');
const { createRoot } = createRequire(new URL('../../web-vertical-slice/package.json', import.meta.url))('react-dom/client');
type Props = ComponentProps<typeof HomeScreen>;

const care: HomeCareView = {
  bowls: { food: { itemId: 'free_basic_kibble', servings: 2, fill: 'half', freshness: 'fresh' }, water: { itemId: null, servings: 0, fill: 'empty', freshness: null } },
  traits: { appetite: null, thirst: null },
  revealed: [],
  quirks: [],
  streak: { days: 0, fed: false, watered: false, interacted: false },
  valuable: { food: false, water: false },
  doorLocked: true,
  litterBox: { level: 'clean', overdue: false },
};
const idle: HomeState = { coreAnimIndex: 0, isSleeping: false, feedback: null };
const overlayState = (patch: Partial<OverlayState> = {}): OverlayState =>
  ({ phase: 'idle', kittenId: null, permissionRequired: false, notificationDenied: false, error: null, gridPreset: '4x6', ...patch }) as OverlayState;

let root: { render(node: ReactNode): void; unmount(): void };
const on = { onPet: vi.fn(), onPlay: vi.fn(), onGuide: vi.fn(), onReset: vi.fn(), onBowl: vi.fn(), onBowlButton: vi.fn(), onLitterBox: vi.fn(), onLitterBoxButton: vi.fn(), onDoor: vi.fn(), onStart: vi.fn(), onStop: vi.fn(), onGridPreset: vi.fn(), onPreviewGrid: vi.fn(), onOpenSettings: vi.fn() };

async function show(patch: Partial<Props> = {}, state: Partial<OverlayState> | null = {}): Promise<void> {
  const props = {
    name: 'Qa3',
    kitten: { kitten: { kittenId: 'k-1', genetics: { appearance: { ears: 'NORMAL', tail: 'NORMAL', legs: 'NORMAL' } } } },
    home: idle, care, toy: 'yarn', needs: null, notice: null, futureLocked: false, snapshot: null,
    stageRef: { current: null }, catPosition: createCatPosition(),
    drag: { canDrag: () => false }, onState() {}, onStageRect() {}, onSideReady() {}, ...on,
    overlay: state === null ? undefined : { state: overlayState(state), ...on },
    ...patch,
  } as unknown as Props;
  await act(async () => root.render(createElement(HomeScreen, props)));
}
const get = (id: string): Record<string, any> => {
  const found = ui.byId.get(id);
  if (found === undefined) throw new Error(`畫面上沒有 ${id}`);
  return found;
};
const has = (id: string): boolean => ui.byId.has(id);
/** 打開選單後畫面上多出來的文字。 */
async function menuTexts(patch: Partial<Props>): Promise<unknown[]> {
  await show({ ...patch, home: idle });
  const before = [...ui.texts].map(({ children }) => children);
  await show(patch);
  return [...ui.texts].map(({ children }) => children).filter((text) => !before.includes(text));
}
const press = async (id: string): Promise<void> => act(async () => void get(id).onPress({ nativeEvent: {} }));
const toolbar = () => ['water', 'food', 'toy', 'door'].filter((id) => has(`btn-home-${id}`)).map((id) => [get(`btn-home-${id}`).accessibilityLabel, get(`btn-home-${id}`).disabled]);

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('window', { HTMLIFrameElement: class {}, document: {} });
  root = createRoot({ nodeType: 1, tagName: 'DIV', addEventListener() {}, ownerDocument: { addEventListener() {} } });
});
afterEach(async () => {
  ui.night = false;
  ui.still = null;
  ui.composeError = null;
  ui.stage = {};
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

describe('動畫就緒前的畫面（SHINUAN-HOME-LIFE-01 B-2）', () => {
  const snapshot = (status: string, error: unknown = null) => ({ snapshot: { kittenKey: 'k-1', status, coreAnimIndex: 0, isSleeping: false, error } as unknown as Props['snapshot'] });
  const stageHidden = (): boolean => [get('home-cat-stage').style].flat(3).some((x) => x?.opacity === 0);
  const texts = (): string => JSON.stringify([...ui.texts].map(({ children }) => children));

  it('還沒有靜態圖時留空，不顯示載入文字', async () => {
    for (const patch of [{}, snapshot('idle'), snapshot('loading')]) {
      await show(patch);
      expect(has('home-cat-still')).toBe(false);
      expect(stageHidden()).toBe(true);
      expect(texts()).not.toContain('載入');
    }
  });

  it('先顯示靜態圖，就緒時換成動畫；兩者不同時可見，舞台不重新掛載', async () => {
    ui.still = 'file:///cache/card/still.png';
    await show(snapshot('loading'));
    expect(get('home-cat-still').source).toEqual({ uri: ui.still });
    expect(stageHidden()).toBe(true);
    await show(snapshot('ready'));
    expect(has('home-cat-still')).toBe(false);
    expect(stageHidden()).toBe(false);
    expect(ui.cats).toBe(1);
  });

  it('在家時體型等級改變：不重新掛載舞台，也不顯示靜態圖；出門與回家會通知換圖', async () => {
    ui.still = 'file:///cache/card/still.png';
    const swap = { setLevel: vi.fn(), setAway: vi.fn() };
    ui.stage = { swap, level: 0, nextLevel: 0 };
    await show({ ...snapshot('ready'), bodyLevel: 0 });
    const mounts = ui.catMounts;
    ui.stage = { swap, level: 0, nextLevel: 1 };
    await show({ ...snapshot('ready'), bodyLevel: 1 });
    expect(swap.setLevel).toHaveBeenLastCalledWith(1);
    expect(has('home-cat-still')).toBe(false);
    expect(stageHidden()).toBe(false);
    expect(ui.catMounts).toBe(mounts);
    await show({ ...snapshot('ready'), bodyLevel: 1 }, { phase: 'running' });
    expect(ui.cats).toBe(0);
    expect(swap.setAway).toHaveBeenLastCalledWith(true);
    await show({ ...snapshot('ready'), bodyLevel: 1 });
    expect(swap.setAway).toHaveBeenLastCalledWith(false);
    expect(ui.catMounts).toBe(mounts + 1);
  });

  it('載入失敗仍顯示既有錯誤，不留靜態圖', async () => {
    ui.still = 'file:///cache/card/still.png';
    await show(snapshot('error', { phase: 'mount', message: '壞了' }));
    expect(has('home-cat-still')).toBe(false);
    expect(has('stage-error')).toBe(true);
    await show();
    expect(has('stage-error')).toBe(false);
    ui.composeError = '合成壞了';
    await show();
    expect(has('stage-error')).toBe(true);
    expect(has('home-cat-still')).toBe(false);
  });
});

describe('圖示工具列', () => {
  it('由左到右為水、飼料、玩具、貓門，只有圖示與無障礙名稱；舊的文字按鈕都不見', async () => {
    await show();
    expect(toolbar()).toEqual([['換水', false], ['放食物', false], ['玩具', false], ['出門玩', false]]);
    for (const id of ['btn-pet', 'btn-play', 'btn-eat', 'btn-sleep', 'btn-water', 'btn-overlay-start', 'overlay-grid-controls']) expect(has(id), id).toBe(false);
    await press('btn-home-water');
    await press('btn-home-food');
    await press('btn-home-door');
    expect(on.onBowl.mock.calls).toEqual([['water'], ['food']]);
    expect(on.onStart).toHaveBeenCalledOnce();
  });

  it('不能放養時沒有貓門，齒輪仍在；正在出門時貓門停用；存檔版本較新時照護停用', async () => {
    await show({}, null);
    expect(toolbar().map(([label]) => label)).toEqual(['換水', '放食物', '玩具']);
    expect(has('btn-home-settings')).toBe(true);
    await show({}, { phase: 'starting' });
    expect(get('btn-home-door')).toMatchObject({ disabled: true, accessibilityState: { disabled: true } });
    await show({ futureLocked: true });
    expect(toolbar().slice(0, 3).map(([, disabled]) => disabled)).toEqual([true, true, true]);
    expect(get('btn-home-cat').disabled).toBe(true);
  });

  it('圖示素材與共用定義一致，檔案存在', () => {
    const src = readFileSync(join(import.meta.dirname, '..', 'src', 'screens', 'home-toolbar.tsx'), 'utf8');
    for (const [id, path] of Object.entries(HOME_ICON_PATHS)) {
      expect(src).toContain(`  ${id}: require('../../../../${path}'),`);
      expect(existsSync(join(import.meta.dirname, '..', '..', '..', path)), path).toBe(true);
    }
    for (const [tag] of src.matchAll(/<(?:Animated\.)?Image\b[\s\S]*?\/>/g)) {
      expect(tag).toContain('fadeDuration={0}');
      expect(tag).toContain('resizeMethod="resize"');
    }
  });
});

describe('摸貓', () => {
  it('螢幕報讀點貓沒有座標，直接摸貓', async () => {
    await show();
    expect(get('btn-home-cat')).toMatchObject({ accessibilityRole: 'button', accessibilityLabel: '摸貓', disabled: false });
    await press('btn-home-cat');
    expect(on.onPet.mock.calls).toEqual([[]]);
  });
});

describe('玩具選單', () => {
  it('選了就用它玩並關閉；目前的玩具標示為已選；開啟時底下內容不報讀', async () => {
    await show({ toy: 'wand' });
    await press('btn-home-toy');
    expect(get('btn-toy-yarn')).toMatchObject({ accessibilityLabel: '毛線球', accessibilityState: { selected: false } });
    expect(get('btn-toy-wand')).toMatchObject({ accessibilityLabel: '逗貓棒', accessibilityState: { selected: true } });
    expect(get('btn-home-toy').accessibilityState.expanded).toBe(true);
    await press('btn-toy-yarn');
    expect(on.onPlay.mock.calls).toEqual([['yarn']]);
    expect(has('toy-menu')).toBe(false);
  });

  it('開關選單時，包住貓的那一層固定存在（否則實機上貓會閃一下）', () => {
    const source = readFileSync(new URL('../src/screens/screens.tsx', import.meta.url), 'utf8');
    for (const [tag] of source.matchAll(/<View[^>]*importantForAccessibility=[^>]*>/g)) expect(tag).toContain('collapsable={false}');
    expect(source).toContain('collapsable={false} importantForAccessibility={menuOpen');
  });

  it('點旁邊或按返回鍵關閉，不會玩；沒有選單時不攔返回鍵', async () => {
    await show();
    expect(ui.back).toHaveLength(0);
    await press('btn-home-toy');
    await press('menu-backdrop');
    expect(has('toy-menu')).toBe(false);
    await press('btn-home-toy');
    await act(async () => expect(ui.back[0]!()).toBe(true));
    expect(has('toy-menu')).toBe(false);
    expect(ui.back).toHaveLength(0);
    expect(on.onPlay).not.toHaveBeenCalled();
  });

  it('點房間的毛線球就玩毛線球；用逗貓棒玩時畫面出現逗貓棒', async () => {
    await show({ toy: 'wand' });
    await press('btn-toy_ball_yarn');
    expect(on.onPlay.mock.calls).toEqual([['yarn']]);
    expect(has('home-wand')).toBe(false);
    await show({ home: { ...idle, coreAnimIndex: ANIM_PLAY, toy: 'yarn' } });
    expect(has('home-wand')).toBe(false);
    await show({ home: { ...idle, coreAnimIndex: ANIM_PLAY, toy: 'wand' } });
    expect(has('home-wand')).toBe(true);
  });
});

describe('貓碗選單', () => {
  it('有內容的碗有補滿與倒掉換新，空碗只有補滿；畫面上不寫字，新鮮度只給螢幕報讀', async () => {
    await show({ home: { ...idle, bowlPanel: { bowl: 'food', confirm: null } } });
    expect([get('btn-bowl-fill').accessibilityLabel, get('btn-bowl-empty').accessibilityLabel]).toEqual(['補滿', '倒掉換新']);
    expect(get('bowl-panel').accessibilityLabel).toBe('飼料・還很新鮮');
    expect(await menuTexts({ home: { ...idle, bowlPanel: { bowl: 'food', confirm: null } } })).toEqual([]);
    await press('btn-bowl-fill');
    await press('btn-bowl-empty');
    await press('menu-backdrop');
    expect(on.onBowlButton.mock.calls).toEqual([['fill'], ['empty'], ['close']]);
    await show({ home: { ...idle, bowlPanel: { bowl: 'water', confirm: null } } });
    expect([has('btn-bowl-fill'), has('btn-bowl-empty')]).toEqual([true, false]);
  });

  it('需要確認時改為文字確認', async () => {
    await show({ home: { ...idle, bowlPanel: { bowl: 'food', confirm: 'empty' } } });
    expect([has('btn-bowl-confirm'), has('btn-bowl-close'), has('btn-bowl-empty')]).toEqual([true, true, false]);
    await press('btn-bowl-confirm');
    expect(on.onBowlButton.mock.calls).toEqual([['confirm']]);
  });
});

describe('空碗的驚嘆號', () => {
  it('只在空碗上方出現、不擋點擊；選單只有補滿', async () => {
    await show();
    expect([has('alert-cue-water_bowl'), has('alert-cue-food_bowl')]).toEqual([true, false]);
    expect(get('alert-cue-water_bowl').pointerEvents).toBe('none');
    expect(get('btn-water_bowl').accessibilityLabel).toBe('水碗，空的');
    await show({ home: { ...idle, bowlPanel: { bowl: 'water', confirm: null } } });
    expect([has('btn-bowl-fill'), has('btn-bowl-empty'), has('alert-cue-water_bowl')]).toEqual([true, false, false]);
    await show({ care: null });
    expect(has('alert-cue-water_bowl')).toBe(false);
  });
});

describe('貓砂盆（#416）', () => {
  const box = (level: HomeCareView['litterBox']['level'], overdue = false): HomeCareView => ({ ...care, litterBox: { level, overdue } });
  const opened: HomeState = { ...idle, litterBoxOpen: true };
  const levels = ['clean', 'pee', 'poop', 'both'] as const;
  const shown = () => levels.filter((level) => ![get(`litter-box-${level}`).style].flat(3).some((s) => s && s.opacity === 0));

  it('四張圖都先掛載，只顯示目前那張；晚上套夜色，與貓睡醒無關', async () => {
    for (const level of levels) {
      await show({ care: box(level) });
      expect(shown()).toEqual([level]);
      expect(has('litter-box-night')).toBe(false);
    }
    await show({ care: box('poop'), home: { ...idle, isSleeping: true } });
    expect(has('litter-box-night')).toBe(false);
    ui.night = true;
    await show({ care: box('poop') });
    expect(get('litter-box-night').source).toContain('furn_litter_box__poop');
    await show({ care: null });
    expect(shown()).toEqual(['clean']);
  });

  it('有尿或便便時盆上方出現驚嘆號；太久沒清換成生氣符號；乾淨時都沒有', async () => {
    const cues = () => [has('alert-cue-litter_box'), has('litter-box-cue')];
    for (const level of ['pee', 'poop', 'both'] as const) {
      await show({ care: box(level) });
      expect(cues()).toEqual([true, false]);
      expect(get('btn-litter-box').accessibilityLabel).toMatch(/^貓砂盆，有/);
      await show({ care: box(level, true) });
      expect(cues()).toEqual([false, true]);
      await show({ care: box(level, true), home: opened });
      expect(cues()).toEqual([false, false]);
    }
    await show({ care: box('clean') });
    expect(cues()).toEqual([false, false]);
  });

  it('太久沒清時盆上方出現提示，不擋點擊', async () => {
    await show({ care: box('pee') });
    expect(has('litter-box-cue')).toBe(false);
    await show({ care: box('pee', true) });
    expect(get('litter-box-cue').pointerEvents).toBe('none');
  });

  it('點貓砂盆開選單；貓在桌面時也能點', async () => {
    await show();
    expect(get('btn-litter-box')).toMatchObject({ accessibilityRole: 'button', accessibilityLabel: '貓砂盆' });
    await press('btn-litter-box');
    await show({}, { phase: 'running' });
    await press('btn-litter-box');
    expect(on.onLitterBox).toHaveBeenCalledTimes(2);
    expect(on.onPet).not.toHaveBeenCalled();
  });

  it('貓擋住盆：點到貓算摸貓，點露出來的地方開選單；貓拖走後整個盆都點得到', async () => {
    const catPosition = createCatPosition();
    catPosition.set({ x: (HOME_WALK_RANGE.right - HOME_CAT.roomCenterX) / HOME_ROOM_SIZE.width, y: 0, airborne: false, side: null });
    await show({ catPosition });
    await act(async () => ui.layouts.forEach((fn) => fn({ nativeEvent: { layout: { x: 0, y: 0, width: 360, height: 640 } } })));
    const { width, height } = toStageRect(LITTER_BOX_TAP_RECT, 360);
    const tap = (x: number, y: number) => get('btn-litter-box').onPress({ nativeEvent: { locationX: width * x, locationY: height * y } });
    const calls = () => [on.onLitterBox, on.onPet].map((f) => f.mock.calls.length);
    tap(0.95, 0.3);
    expect(calls()).toEqual([1, 0]);
    tap(0.3, 0.8);
    expect(calls()).toEqual([1, 1]);
    catPosition.set({ x: 0, y: 0, airborne: false, side: null });
    tap(0.3, 0.8);
    expect(calls()).toEqual([2, 1]);
  });

  it('沒有照護資料或存檔版本較新時不能點', async () => {
    await show({ care: null, home: opened });
    expect([has('btn-litter-box'), has('litter-box-panel')]).toEqual([false, false]);
    expect(ui.back).toHaveLength(0);
    await show({ futureLocked: true });
    expect(has('btn-litter-box')).toBe(false);
  });

  it('髒了或乾淨都只有貓砂鏟圖示，不寫字；鏟的時候維持髒的圖', async () => {
    for (const level of ['both', 'clean'] as const) {
      expect(await menuTexts({ care: box(level), home: opened })).toEqual([]);
      expect(get('btn-litter-box-clean')).toMatchObject({ accessibilityRole: 'button', accessibilityLabel: '清理' });
      await press('btn-litter-box-clean');
    }
    expect(on.onLitterBoxButton.mock.calls).toEqual([['clean'], ['clean']]);
    await show({ care: box('clean'), home: { ...opened, scooping: { level: 'both', overdue: true } } });
    expect(shown()).toEqual(['both']);
  });

  it('點旁邊、按返回鍵或開設定都會關閉，不會清理', async () => {
    await show({ care: box('pee'), home: opened });
    await press('menu-backdrop');
    await act(async () => expect(ui.back[0]!()).toBe(true));
    await press('btn-home-settings');
    expect(on.onLitterBoxButton.mock.calls).toEqual([['close'], ['close'], ['close']]);
    expect(on.onBowlButton).not.toHaveBeenCalled();
    await show({ care: box('pee') });
    expect(has('litter-box-panel')).toBe(false);
  });
});

describe('放養中的房間', () => {
  it('同一個房間但沒有貓；貓門變小房子叫貓回家；碗與玩具仍可用', async () => {
    await show();
    expect(ui.cats).toBe(1);
    await show({}, { phase: 'running' });
    expect(ui.cats).toBe(0);
    expect([has('stage'), has('btn-home-cat'), has('btn-toy_ball_yarn'), has('home-ball')]).toEqual([true, false, true, true]);
    expect(toolbar()).toEqual([['換水', false], ['放食物', false], ['玩具', false], ['叫牠回家', false]]);
    await press('btn-home-door');
    await press('btn-food_bowl');
    await press('btn-home-water');
    expect([on.onStop, on.onStart].map((f) => f.mock.calls.length)).toEqual([1, 0]);
    expect(on.onBowl.mock.calls).toEqual([['food'], ['water']]);
    await show({}, { phase: 'stopping' });
    expect([ui.cats, get('btn-home-door').disabled]).toEqual([0, true]);
  });

  it('點毛線球或從選單選玩具都會丟出；不答應的文字蓋過「牠在手機桌面玩」；唯讀時不能丟（#421）', async () => {
    await show({}, { phase: 'running' });
    await press('btn-toy_ball_yarn');
    await press('btn-home-toy');
    await press('btn-toy-wand');
    expect(on.onPlay.mock.calls).toEqual([['yarn'], ['wand']]);
    await show({ home: { ...idle, feedback: TOY_AWAY_FEEDBACK } }, { phase: 'running' });
    expect(get('home-feedback').children).toBe(TOY_AWAY_FEEDBACK);
    await show({ futureLocked: true }, { phase: 'running' });
    expect([has('btn-toy_ball_yarn'), get('btn-home-toy').disabled]).toEqual([false, true]);
  });

  it('顯示「牠在手機桌面玩」；貓門仍可點，標籤跟著改（#421）', async () => {
    await show({}, { phase: 'running' });
    expect(get('home-feedback').children).toBe('牠在手機桌面玩');
    const locked = get('btn-room-door').accessibilityLabel;
    await press('btn-room-door');
    await show({ care: { ...care, doorLocked: false } }, { phase: 'running' });
    expect(get('btn-room-door').accessibilityLabel).not.toBe(locked);
    await press('btn-room-door');
    expect(on.onDoor.mock.calls).toEqual([[false], [true]]);
    await show({ futureLocked: true }, { phase: 'running' });
    expect(get('btn-room-door').disabled).toBe(true);
  });

  it('回饋、通知被拒、錯誤與唯讀提示都保留；確認仍可用', async () => {
    await show({ notice: '儲存失敗', home: { ...idle, feedback: '水裝滿了', bowlPanel: { bowl: 'food', confirm: 'fill' } } }, { phase: 'running', notificationDenied: true, error: '叫回失敗：x' });
    expect(get('home-feedback').children).toBe('水裝滿了');
    for (const id of ['overlay-notification-denied', 'overlay-error', 'home-notice', 'btn-bowl-confirm']) expect(has(id), id).toBe(true);
  });

  it('在家時的權限提示保留', async () => {
    await show({}, { permissionRequired: true });
    await press('btn-overlay-settings');
    expect(on.onOpenSettings).toHaveBeenCalledOnce();
  });
});

describe('設定', () => {
  it('格線收在齒輪裡；選格線不關閉，預覽會先收合', async () => {
    await show();
    expect(get('btn-home-settings').accessibilityLabel).toBe('設定');
    await press('btn-home-settings');
    await press('btn-grid-4x5');
    expect(on.onGridPreset.mock.calls).toEqual([['4x5']]);
    expect(has('home-settings-panel')).toBe(true);
    await press('btn-grid-preview');
    expect(on.onPreviewGrid).toHaveBeenCalledOnce();
    expect(has('home-settings-panel')).toBe(false);
  });

  it('「重置」在選單裡，按了先收選單再交給 App 確認；不能放養、尚無需求資料或存檔版本較新時也能用（D-UP-10）', async () => {
    await show();
    expect(has('btn-reset')).toBe(false);
    for (const [patch, state] of [[{}, {}], [{}, null], [{ futureLocked: true }, {}], [{ needs: null, care: null }, null]] as const) {
      on.onReset.mockClear();
      await show(patch, state);
      await press('btn-home-settings');
      expect(has('overlay-grid-controls')).toBe(state !== null);
      expect(get('btn-reset').accessibilityLabel ?? '重置').toBe('重置');
      await press('btn-reset');
      expect(on.onReset).toHaveBeenCalledOnce();
      expect(has('home-settings-panel')).toBe(false);
    }
  });

  it('「新手引導」在選單裡，按了先收選單再交給 App 打開（TC-HOME-04）', async () => {
    await show();
    expect(has('btn-guide')).toBe(false);
    await press('btn-home-settings');
    await press('btn-guide');
    expect(on.onGuide).toHaveBeenCalledOnce();
    expect(has('home-settings-panel')).toBe(false);
  });

  it('狀態面板展開時，點面板外只收合，不觸發別的（TC-AUTO-12）', async () => {
    await show({ needs: { hunger: 50, hydration: 50, mood: 50, health: 50, coins: 225 } });
    expect(has('home-status-backdrop')).toBe(false);
    await press('home-status');
    await act(async () => get('home-status-backdrop').onResponderRelease());
    expect([has('home-status-panel'), has('home-status-backdrop'), has('home-settings-panel')]).toEqual([false, false, false]);
  });

  it('齒輪再按一次就關閉；與狀態面板、貓碗選單不會同時打開（D-UP-08）', async () => {
    const needs = { hunger: 50, hydration: 50, mood: 50, health: 50, coins: 225.9 };
    await show({ needs });
    await press('home-status');
    expect([has('home-status-panel'), has('home-coins')]).toEqual([true, true]);
    await press('btn-home-settings');
    expect([has('home-status-panel'), has('home-settings-panel'), get('btn-home-settings').accessibilityState.expanded]).toEqual([false, true, true]);
    await press('home-status');
    expect([has('home-status-panel'), has('home-settings-panel')]).toEqual([true, false]);
    await press('btn-home-settings');
    await press('btn-home-settings');
    expect(has('home-settings-panel')).toBe(false);
    await show({ needs, home: { ...idle, bowlPanel: { bowl: 'water', confirm: null } } });
    await press('btn-home-settings');
    expect(on.onBowlButton).toHaveBeenLastCalledWith('close');
  });
});

describe('工具列的水與食物（D-UP-11）', () => {
  const opened = (bowl: 'water' | 'food'): Partial<Props> => ({ home: { ...idle, bowlPanel: { bowl, confirm: null } } });

  it('打開和點房間的碗一樣的選單，指向工具列的按鈕；點碗時不算工具列打開', async () => {
    await show();
    await press('btn-home-food');
    expect(on.onBowl.mock.calls).toEqual([['food']]);
    await show(opened('food'));
    expect([has('bowl-panel'), has('btn-bowl-fill'), has('btn-bowl-empty')]).toEqual([true, true, true]);
    expect(['water', 'food', 'toy'].map((id) => get(`btn-home-${id}`).accessibilityState.expanded)).toEqual([false, true, false]);
    expect(get('btn-home-door').accessibilityState).not.toHaveProperty('expanded');
    await press('btn-bowl-fill');
    expect(on.onBowlButton).toHaveBeenLastCalledWith('fill');
    await show();
    await press('btn-food_bowl');
    await show(opened('food'));
    expect(get('btn-home-food').accessibilityState.expanded).toBe(false);
  });

  it('還沒有貓碗資料時停用，不會按了沒反應', async () => {
    await show({ care: null });
    expect(toolbar().slice(0, 3)).toEqual([['換水', true], ['放食物', true], ['玩具', false]]);
  });
});

describe('第一次放養的泡泡（PRD §8.D.2）', () => {
  const withHint = async (patch: Partial<Props> = {}, state: Partial<OverlayState> = {}, hint = true): Promise<void> => {
    const next = { overlay: { state: overlayState(state), ...on, hint } as unknown as NonNullable<Props['overlay']>, ...patch };
    await show(next);
    await act(async () => ui.layouts.forEach((fn) => fn({ nativeEvent: { layout: { x: 0, y: 400, width: 360, height: 60 } } })));
  };

  it('在家時指向放養圖示，點它等同點圖示', async () => {
    await withHint();
    expect(get('roam-bubble').accessibilityLabel).toBe('讓牠去手機桌面玩');
    await press('roam-bubble');
    expect(on.onStart).toHaveBeenCalledOnce();
    await withHint({}, {}, false);
    expect(has('roam-bubble')).toBe(false);
  });

  it('放養中、正在出門、有回饋文字、開門提醒或打開選單時不顯示', async () => {
    const doorPrompt = { step: 'ASK', onOpen() {}, onLater() {}, onOpenSettings() {} } as unknown as Props['doorPrompt'];
    for (const [patch, state] of [[{}, { phase: 'running' }], [{}, { phase: 'starting' }], [{ home: { ...idle, feedback: '好開心' } }, {}], [{ doorPrompt }, {}]] as [Partial<Props>, Partial<OverlayState>][]) {
      await withHint(patch, state);
      expect(has('roam-bubble')).toBe(false);
    }
    await withHint();
    await press('btn-home-toy');
    expect(has('roam-bubble')).toBe(false);
  });
});

describe('聲音開關（D-HL-23）', () => {
  /** 實際的共用控制器；播放器與儲存用替身。 */
  const controller = () => createAudioController({
    bgm: { play() {}, setVolume() {}, pause() {} }, sfx: { play() {}, stop() {} },
    kv: { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} },
    appState: { currentState: 'active', addEventListener: () => ({ remove() {} }) },
    readNow: () => ({ epochMs: 0, offsetMinutes: 0, timeZone: 'Asia/Taipei' }),
    setTimer: () => 0, clearTimer() {},
  });

  it('在齒輪選單最上方，背景音樂在前、預設開，有開關角色與狀態，切換立即更新', async () => {
    const audio = controller();
    const audioSwitches = createElement(HomeAudioSwitches, { audio });
    await show({ audioSwitches });
    await press('btn-home-settings');
    expect(get('home-settings-panel').children.props.children[0]).toBe(audioSwitches);
    const labels = (): unknown[] => [...ui.texts].map(({ children }) => children).filter((text) => /^(背景音樂|音效)：/.test(String(text)));
    expect(labels()).toEqual(['背景音樂：開', '音效：開']);
    expect(get('switch-audio-bgm')).toMatchObject({ accessibilityRole: 'switch', accessibilityLabel: '背景音樂', accessibilityState: { checked: true } });
    await press('switch-audio-bgm');
    expect(audio.getSettings()).toEqual({ bgm: false, sfx: true });
    expect(get('switch-audio-bgm').accessibilityState).toEqual({ checked: false });
    expect(get('switch-audio-sfx').accessibilityState).toEqual({ checked: true });
    expect(labels().sort()).toEqual(['背景音樂：關', '音效：開'].sort());
    await press('switch-audio-sfx');
    expect(audio.getSettings()).toEqual({ bgm: false, sfx: false });
  });
});
