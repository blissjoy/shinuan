/**
 * #382 M-382-11：手機版「重置」先確認（MR-1～MR-7）。開發自測不等於獨立 QA 驗收。
 * App.tsx 匯入 React Native，純 Node 無法載入；取出不依賴 RN 的 `createResetAsk` 原文執行，接線以原文比對。
 */
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { join } from 'node:path';
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';

/** 純函式呼叫元件時的 useState：保留寫入值，供下一次渲染使用。 */
const modalState = vi.hoisted(() => ({ full: undefined as unknown }));
vi.mock('react', async (load) => {
  const real = await load<typeof import('react')>();
  const useState = (initial: unknown) => [modalState.full ?? initial, (v: unknown) => (modalState.full = v)];
  return { ...real, useState, default: { ...real, useState } };
});
vi.mock('react-native', () => ({
  View: 'View', Text: 'Text', Modal: 'Modal', Pressable: 'Pressable', StyleSheet: { create: (s: unknown) => s },
}));
const r1 = await import('../src/screens/r1-ui');

const app = readFileSync(join(import.meta.dirname, '..', 'src', 'App.tsx'), 'utf8').replaceAll('\r\n', '\n');

interface ResetAsk {
  ask(): void;
  cancel(): void;
  confirm(reset: () => void): void;
}

function setup() {
  const source = /^function createResetAsk\([\s\S]*?\n\}$/m.exec(app)?.[0];
  if (source === undefined) throw new Error('App.tsx 沒有 createResetAsk');
  const create = new Function(`${stripTypeScriptTypes(source)}; return createResetAsk;`)() as (blocked: () => boolean, show: (v: boolean) => void) => ResetAsk;
  const state = { blocked: false, shown: false };
  const reset = vi.fn();
  return { state, reset, ask: create(() => state.blocked, (v) => (state.shown = v)) };
}

describe('重置確認的開關', () => {
  it('按重置只開視窗，不清除', () => {
    const { state, ask, reset } = setup();
    ask.ask();
    expect(state.shown).toBe(true);
    expect(reset).not.toHaveBeenCalled();
  });

  it('取消：關閉且不清除，之後的確認無效', () => {
    const { state, ask, reset } = setup();
    ask.ask();
    ask.cancel();
    ask.confirm(reset);
    expect(state.shown).toBe(false);
    expect(reset).not.toHaveBeenCalled();
  });

  it('確認：關閉並清除一次，連點不重複', () => {
    const { state, ask, reset } = setup();
    ask.ask();
    ask.confirm(reset);
    ask.confirm(reset);
    expect(state.shown).toBe(false);
    expect(reset).toHaveBeenCalledOnce();
  });

  it('忙碌中或存檔損壞時不開視窗', () => {
    const { state, ask, reset } = setup();
    state.blocked = true;
    ask.ask();
    ask.confirm(reset);
    expect(state.shown).toBe(false);
    expect(reset).not.toHaveBeenCalled();
  });
});

describe('重置確認視窗', () => {
  const render = (visible: boolean, safeSize = { width: 360, height: 780 }) => {
    const on = { onConfirm: vi.fn(), onCancel: vi.fn() };
    const found = new Map<string, Record<string, any>>();
    const walk = (node: ReactNode): void => {
      if (Array.isArray(node)) return node.forEach(walk);
      if (!isValidElement(node)) return;
      const el = node as ReactElement<Record<string, any>>;
      if (el.type === 'Modal') found.set('modal', el.props);
      if (el.props.onLayout !== undefined) found.set('backdrop', el.props);
      if (el.props.testID !== undefined && !found.has(el.props.testID)) found.set(el.props.testID, el.props);
      if (typeof el.type === 'function') walk((el.type as (p: unknown) => ReactNode)(el.props));
      else walk(el.props.children);
    };
    walk(r1.ResetConfirmModal({ visible, safeSize, ...on }));
    return { found, on };
  };

  it('蓋在整個畫面上，顯示手機版文字（M-292-67，與網頁版不同）', () => {
    const { found } = render(true);
    expect(found.get('modal')).toMatchObject({ visible: true, transparent: true });
    expect(found.get('reset-confirm-message')?.children).toBe('要重新開始嗎？目前的貓和牠的紀錄都會消失，無法復原。還沒領養的小貓和今天的領養次數會保留。');
    expect(found.get('reset-confirm-confirm')?.label).toBe('確認清除');
    expect(found.get('reset-confirm-cancel')?.label).toBe('取消');
  });

  it('按鈕接上確認與取消；Android 返回鍵等同取消', () => {
    const { found, on } = render(true);
    found.get('modal')?.onRequestClose();
    found.get('reset-confirm-cancel')?.onPress();
    expect(on.onCancel).toHaveBeenCalledTimes(2);
    expect(on.onConfirm).not.toHaveBeenCalled();
    found.get('reset-confirm-confirm')?.onPress();
    expect(on.onConfirm).toHaveBeenCalledOnce();
  });

  it('橫放時 Modal 比可用範圍寬：兩側都留出系統列的寬度（#404）', () => {
    const safe = { width: 740, height: 340 };
    render(true, safe).found.get('backdrop')?.onLayout({ nativeEvent: { layout: { width: 788, height: 364 } } });
    const style = render(true, safe).found.get('backdrop')?.style as readonly object[];
    modalState.full = undefined;
    expect(style[1]).toEqual({ paddingHorizontal: 24 + 48, paddingVertical: 24 });
  });

  it('未開啟時不渲染', () => {
    expect(render(false).found.size).toBe(0);
  });
});

describe('接到 App', () => {
  it('兩個重置入口只開視窗；確認才執行 doReset；換頁或鎖定時關閉', () => {
    // 貓家齒輪選單，以及進不了貓家的異常畫面（D-UP-10）；領養途中的頂列沒有重置。
    expect(app.match(/onReset=\{onReset\}/g)).toHaveLength(1);
    expect(app).toMatch(/testID="missing-data" \/>\s+\{busy \? null : <Button label=\{HOME_RESET_LABEL\} testID="btn-reset" variant="secondary" onPress=\{onReset\} \/>\}/);
    expect(app).not.toMatch(/<(?:TopBar|PageFooter)[^\n]*onReset/);
    expect(app).toMatch(/const onReset = \(\): void => \{\s+setConfirm\(null\);\s+resetAsk\.ask\(\);\s+\};/);
    expect(app).toContain('visible={resetAsking && !locked}');
    expect(app).toContain('onCancel={resetAsk.cancel}');
    expect(app).toContain('onConfirm={() => resetAsk.confirm(runReset)}');
    expect(app).toContain('useEffect(() => resetAsk.cancel(), [resetAsk, screen, locked]);');
  });

  it('deep link reset 維持直接執行', () => {
    expect(app).toMatch(/reset: async \(\) => \{\s+if \(busyRef\.current\) return \{ ok: false, error: 'BUSY' \};\s+return doReset\(\);/);
  });
});
