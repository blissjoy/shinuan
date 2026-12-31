/**
 * 領養完成畫面（D-UP-09）：實際掛載 AdoptedCard，只把原生元件換成替身。
 * 開發自測不等於獨立 QA 驗收。
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { act, createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADOPTED_CARD } from '@shinuan/pet-session';

const ui = vi.hoisted(() => ({ cover: undefined as Record<string, any> | undefined, card: undefined as Record<string, any> | undefined, back: [] as (() => boolean)[], fades: [] as { to: number; end: () => void }[] }));
vi.mock('react-native', () => ({
  Animated: {
    View: (props: Record<string, any>) => { ui.cover = props; return props.children; },
    Value: class { constructor(readonly initial: number) {} },
    timing: (_: unknown, { toValue }: { toValue: number }) => ({ start: (end: () => void) => void ui.fades.push({ to: toValue, end }) }),
  },
  Pressable: (props: Record<string, any>) => { ui.card = props; return props.children; },
  Image: () => null,
  BackHandler: { addEventListener: (_: string, fn: () => boolean) => { ui.back.push(fn); return { remove: () => void ui.back.splice(ui.back.indexOf(fn), 1) }; } },
  StyleSheet: { create: (s: unknown) => s },
}));
vi.mock('../src/screens/ui', () => ({ COLORS: { paper: '#FFF7EC' } }));
const require = createRequire(import.meta.url);
(require('node:module') as { _extensions: Record<string, (m: { exports: unknown }, file: string) => void> })._extensions['.png'] = (m, file) => { m.exports = file; };

const { AdoptedCard } = await import('../src/screens/adopted-card');
const { createRoot } = createRequire(new URL('../../web-vertical-slice/package.json', import.meta.url))('react-dom/client');

let root: { render(node: ReactNode): void; unmount(): void };
const onDone = vi.fn();
const show = async (reduceMotion: boolean, catSettled: boolean): Promise<void> => act(async () => root.render(createElement(AdoptedCard, { reduceMotion, catSettled, onDone })));

beforeEach(() => {
  vi.useFakeTimers();
  onDone.mockClear();
  Object.assign(ui, { cover: undefined, card: undefined, back: [], fades: [] });
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('window', { HTMLIFrameElement: class {}, document: {} });
  root = createRoot({ nodeType: 1, tagName: 'DIV', addEventListener() {}, ownerDocument: { addEventListener() {} } });
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('領養完成畫面', () => {
  it('第一次繪製就不透明、蓋滿整頁，不用另開視窗或淡入', async () => {
    await show(false, false);
    const [cover, { opacity }] = ui.cover!.style;
    expect(cover).toMatchObject({ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#FFF7EC' });
    expect(opacity.initial).toBe(1);
    expect(ui.fades).toEqual([]);
    const src = readFileSync(join(import.meta.dirname, '..', 'src', 'screens', 'adopted-card.tsx'), 'utf8');
    expect(src).not.toMatch(/<Modal/);
  });

  it('時間到且貓準備好才淡出，淡出結束才進貓家', async () => {
    await show(false, false);
    vi.advanceTimersByTime(ADOPTED_CARD.ms);
    expect(ui.fades).toEqual([]);
    await show(false, true);
    expect(ui.fades.map((f) => f.to)).toEqual([0]);
    expect(onDone).not.toHaveBeenCalled();
    ui.fades[0]!.end();
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('點擊與返回鍵相同；減少動態時直接結束', async () => {
    await show(true, true);
    expect(ui.back.map((fn) => fn())).toEqual([true]);
    expect([onDone.mock.calls.length, ui.fades.length]).toEqual([1, 0]);
  });

  it('淡出途中被移除（重置）時不再回報完成', async () => {
    await show(false, true);
    ui.card!.onPress();
    await act(async () => root.render(null));
    ui.fades[0]!.end();
    expect(onDone).not.toHaveBeenCalled();
    expect(ui.back).toEqual([]);
  });

  it('App：命名成功與貓家同一次更新才蓋上，失敗不出現；放在內容之後，重置時清掉', () => {
    const app = readFileSync(join(import.meta.dirname, '..', 'src', 'App.tsx'), 'utf8');
    expect(app).toContain("onConfirm={() => run([{ type: 'CONFIRM_NAME', name }], onNamed)}");
    expect(app).toMatch(/const onNamed = \(\): void => \{\s+setAdoptedCard\(true\);/);
    expect(app.indexOf('{adoptedCard ? <AdoptedCard')).toBeGreaterThan(app.lastIndexOf('</ScrollView>'));
    expect(app).toMatch(/const clearUiState = [\s\S]*?setAdoptedCard\(false\);\s+setGuide\(null\);\s+\};/);
  });
});
