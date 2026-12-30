/** 放養說明卡與權限說明（PRD §8.D.2）：實際掛載 RoamCard，只把原生元件換成替身；App 接線以原始碼比對。開發自測不等於獨立 QA 驗收。 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { act, createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ROAM_CARDS } from '@shinuan/pet-session';

const ui = vi.hoisted(() => ({ buttons: {} as Record<string, { label: string; onPress: () => void }>, texts: [] as unknown[], back: () => {} }));
vi.mock('react-native', () => {
  const pass = (props: Record<string, any>) => props.children;
  return {
    Modal: (props: Record<string, any>) => { ui.back = props.onRequestClose; return props.children; },
    View: pass, ScrollView: pass,
    Text: (props: Record<string, any>) => { ui.texts.push(props.children); return null; },
    StyleSheet: { create: (s: unknown) => s },
  };
});
vi.mock('../src/screens/ui', () => ({ COLORS: {}, Button: (props: { testID: string; label: string; onPress: () => void }) => { ui.buttons[props.testID] = props; return null; } }));

const { RoamCard } = await import('../src/screens/roam-card');
const { createRoot } = createRequire(new URL('../../web-vertical-slice/package.json', import.meta.url))('react-dom/client');
let root: { render(node: ReactNode): void; unmount(): void };
const onOk = vi.fn();
const onLater = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(ui, { buttons: {}, texts: [] });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('window', { HTMLIFrameElement: class {}, document: {} });
  root = createRoot({ nodeType: 1, tagName: 'DIV', addEventListener() {}, ownerDocument: { addEventListener() {} } });
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

describe('放養說明卡', () => {
  it.each([['ASK', '好'], ['PERMISSION', '前往系統設定']] as const)('%s：兩個按鈕各自回報，返回鍵等同先不要', async (step, ok) => {
    await act(async () => root.render(createElement(RoamCard, { step, onOk, onLater })));
    expect(ui.texts).toEqual([ROAM_CARDS[step].title, ROAM_CARDS[step].text]);
    expect(ui.buttons['btn-roam-ok']!.label).toBe(ok);
    expect(ui.buttons['btn-roam-later']!.label).toBe('先不要');
    ui.buttons['btn-roam-ok']!.onPress();
    expect(onOk).toHaveBeenCalledOnce();
    expect(onLater).not.toHaveBeenCalled();
    ui.buttons['btn-roam-later']!.onPress();
    ui.back();
    expect(onLater).toHaveBeenCalledTimes(2);
  });

  it('App 接線：放養先經過說明，泡泡排在引導之後，回到前景與出門都會通知', () => {
    const app = readFileSync(join(import.meta.dirname, '..', 'src', 'App.tsx'), 'utf8');
    expect(app).toContain('onStart: () => void roam.press(),');
    expect(app).toContain('hint: roamIntro.bubble && guide === null && !adoptedCard,');
    expect(app).toContain("if (st === 'active') void roam.resumed();");
    expect(app).toContain("if (overlayState.phase === 'running') void roam.wentOut();");
  });
});
