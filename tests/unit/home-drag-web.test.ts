/** #333：網頁指標手勢——點擊與拖曳的分辨、各種放手、捲動與點擊抑制。開發自測不等於獨立 QA 驗收。 */
import { describe, expect, it, vi } from 'vitest';
import { attachCatDrag, type DragStage, type DragWindow } from '../../apps/web-vertical-slice/src/platform/cat-drag';

type Listener = (event: unknown) => void;

function source() {
  const listeners = new Map<string, Set<Listener>>();
  return {
    addEventListener: (type: string, fn: Listener) => void (listeners.get(type) ?? listeners.set(type, new Set()).get(type)!).add(fn),
    removeEventListener: (type: string, fn: Listener) => void listeners.get(type)?.delete(fn),
    emit(type: string, init: Record<string, unknown> = {}) {
      const event = {
        pointerId: 1, clientX: 100, clientY: 100, button: 0, buttons: 1, isPrimary: true, detail: 1, target: null,
        preventDefault: vi.fn(), stopPropagation: vi.fn(), ...init,
      };
      for (const fn of [...(listeners.get(type) ?? [])]) fn(event);
      return event;
    },
    count: () => [...listeners.values()].reduce((n, set) => n + set.size, 0),
  };
}

function rig({ onCat = true, canDrag = true, locked = false } = {}) {
  const stage = { ...source(), getBoundingClientRect: () => ({ left: 0, top: 0, width: 768, height: 1071 }) };
  const win = { ...source(), innerWidth: 800, innerHeight: 1200 };
  const drag = { canDrag: vi.fn(() => canDrag), startDrag: vi.fn(() => true), dragBy: vi.fn(), endDrag: vi.fn() };
  const detach = attachCatDrag(stage as unknown as DragStage, win as unknown as DragWindow, () => ({ drag: locked ? undefined : drag, onCat: () => onCat }));
  const click = (detail = 1): boolean => stage.emit('click', { detail }).stopPropagation.mock.calls.length > 0;
  return { stage, win, drag, detach, click };
}

describe('首頁拖曳的網頁指標手勢', () => {
  it('移動 8 px 以內仍是點擊：不抓起、不攔 click', () => {
    const r = rig();
    r.stage.emit('pointerdown');
    r.win.emit('pointermove', { clientX: 108 });
    r.win.emit('pointerup');
    expect(r.drag.startDrag).not.toHaveBeenCalled();
    expect(r.drag.endDrag).not.toHaveBeenCalled();
    expect(r.click()).toBe(false);
  });

  it('超過 8 px 才拖曳，放手後攔下那一次 click；鍵盤點擊與下一次按下不受影響', () => {
    const r = rig();
    r.stage.emit('pointerdown');
    r.win.emit('pointermove', { clientX: 109 });
    expect(r.drag.dragBy).toHaveBeenLastCalledWith(9, 0);
    r.win.emit('pointerup');
    expect(r.drag.endDrag).toHaveBeenCalledTimes(1);
    expect(r.click(0)).toBe(false);
    r.stage.emit('pointerdown');
    r.win.emit('pointermove', { clientX: 130 });
    r.win.emit('pointerup');
    expect(r.click()).toBe(true);
    expect(r.click()).toBe(false);
  });

  it.each([
    ['指標取消', 'pointercancel', {}],
    ['視窗失焦', 'blur', {}],
    ['指標離開視窗', 'pointermove', { clientX: 801 }],
    ['滑鼠已放開', 'pointermove', { clientX: 140, buttons: 0 }],
  ])('%s視為放手，且不留下視窗監聽', (_, type, init) => {
    const r = rig();
    r.stage.emit('pointerdown');
    r.win.emit('pointermove', { clientX: 130 });
    r.win.emit(type, init);
    expect(r.drag.endDrag).toHaveBeenCalledTimes(1);
    expect(r.win.count()).toBe(0);
  });

  it('另一根手指不影響目前的拖曳', () => {
    const r = rig();
    r.stage.emit('pointerdown');
    r.stage.emit('pointerdown', { pointerId: 2, isPrimary: false });
    r.win.emit('pointermove', { pointerId: 2, clientX: 300 });
    r.win.emit('pointerup', { pointerId: 2 });
    expect(r.drag.startDrag).not.toHaveBeenCalled();
    expect(r.win.count()).toBeGreaterThan(0);
  });

  it('只有按住貓時擋頁面捲動', () => {
    const r = rig();
    expect(r.stage.emit('touchmove').preventDefault).not.toHaveBeenCalled();
    r.stage.emit('pointerdown');
    expect(r.stage.emit('touchmove').preventDefault).toHaveBeenCalled();
    r.win.emit('pointerup');
    expect(r.stage.emit('touchmove').preventDefault).not.toHaveBeenCalled();
  });

  it.each([
    ['沒按在貓身上', { onCat: false }, {}],
    ['當下不能拖', { canDrag: false }, {}],
    ['存檔鎖住', { locked: true }, {}],
    ['滑鼠右鍵', {}, { button: 2 }],
    ['按在毛線球或貓碗面板', {}, { target: { closest: () => ({}) } }],
  ])('%s：不接手勢', (_, setup, init) => {
    const r = rig(setup);
    r.stage.emit('pointerdown', init);
    r.win.emit('pointermove', { clientX: 200 });
    expect(r.drag.startDrag).not.toHaveBeenCalled();
    expect(r.win.count()).toBe(0);
  });

  it('解除時仍按著就放下，監聽全部移除', () => {
    const r = rig();
    r.stage.emit('pointerdown');
    r.win.emit('pointermove', { clientX: 130 });
    r.detach();
    expect(r.drag.endDrag).toHaveBeenCalledTimes(1);
    expect(r.stage.count() + r.win.count()).toBe(0);
  });
});
