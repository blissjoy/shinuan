/** 新手引導視窗（PRD §8.D.2、TC-HOME-04）：實際掛載 HomeGuide，只把原生元件換成替身。開發自測不等於獨立 QA 驗收。 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { act, createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { homeGuideSteps } from '@shinuan/pet-session';

const ui = vi.hoisted(() => ({ buttons: {} as Record<string, { label: string; onPress: () => void }>, texts: [] as unknown[], images: [] as unknown[], back: () => {} }));
vi.mock('react-native', () => {
  const pass = (props: Record<string, any>) => props.children;
  return {
    Modal: (props: Record<string, any>) => { ui.back = props.onRequestClose; return props.children; },
    View: pass, ScrollView: pass,
    Text: (props: Record<string, any>) => { ui.texts.push(props.children); return null; },
    Image: (props: Record<string, any>) => { ui.images.push(props.source); return null; },
    StyleSheet: { create: (s: unknown) => s },
  };
});
vi.mock('../src/screens/home-toolbar', () => ({ HOME_ICONS: { food: 'food', water: 'water', yarn: 'yarn', scoop: 'scoop', door: 'door' } }));
vi.mock('../src/screens/ui', () => ({ COLORS: {}, Button: (props: { testID: string; label: string; onPress: () => void }) => { ui.buttons[props.testID] = props; return null; } }));

const { HomeGuide } = await import('../src/screens/home-guide');
const { createRoot } = createRequire(new URL('../../web-vertical-slice/package.json', import.meta.url))('react-dom/client');
let root: { render(node: ReactNode): void; unmount(): void };
const onClose = vi.fn();
const show = async (roam: boolean): Promise<void> => act(async () => root.render(createElement(HomeGuide, { roam, onClose })));
const next = async (): Promise<void> => {
  Object.assign(ui, { texts: [], images: [] });
  await act(async () => ui.buttons['home-guide-next']!.onPress());
};

beforeEach(() => {
  onClose.mockClear();
  Object.assign(ui, { buttons: {}, texts: [], images: [] });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('window', { HTMLIFrameElement: class {}, document: {} });
  root = createRoot({ nodeType: 1, tagName: 'DIV', addEventListener() {}, ownerDocument: { addEventListener() {} } });
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
});

describe('新手引導視窗', () => {
  it.each([true, false])('依序走完每一步，每步都能跳過，最後一步關閉（能放養：%s）', async (roam) => {
    await show(roam);
    const steps = homeGuideSteps({ roam });
    for (const [i, step] of steps.entries()) {
      expect(ui.texts).toEqual([step.title, step.text]);
      expect(ui.images).toEqual(step.icon === null ? [] : [step.icon]);
      expect(ui.buttons['home-guide-skip']!.label).toBe('跳過');
      expect(ui.buttons['home-guide-next']!.label).toBe(i === steps.length - 1 ? '知道了' : '下一步');
      expect(onClose).not.toHaveBeenCalled();
      await next();
    }
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('跳過與返回鍵都關閉引導', async () => {
    await show(true);
    ui.buttons['home-guide-skip']!.onPress();
    ui.back();
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('開門提醒排在引導之後', () => {
    const app = readFileSync(join(import.meta.dirname, '..', 'src', 'App.tsx'), 'utf8');
    expect(app).toContain('doorPrompt={doorPrompt === null || guide !== null ? undefined : {');
  });
});
