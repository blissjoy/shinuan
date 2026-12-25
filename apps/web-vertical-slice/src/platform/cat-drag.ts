/**
 * 首頁拖曳貓的指標手勢（#333）：滑鼠與觸控共用。按在貓身上移動超過門檻就拖曳，否則仍是一般點擊；
 * 指標取消、視窗失焦或指標離開視窗都視為放手。
 */
import { createHomeDrag, type HomeDrag, type HomeDragTarget } from '@shinuan/pet-session';

/** 毛線球在貓上層、貓碗面板的按鈕不是貓。 */
const NOT_CAT = '[data-testid="btn-toy_ball_yarn"], .home-bowl-panel';

interface GestureEvent {
  readonly pointerId: number;
  readonly clientX: number;
  readonly clientY: number;
  readonly button: number;
  readonly buttons: number;
  readonly isPrimary: boolean;
  readonly detail: number;
  readonly target: unknown;
  preventDefault(): void;
  stopPropagation(): void;
}
type Listener = (event: GestureEvent) => void;
interface EventSource {
  addEventListener(type: string, listener: Listener, options?: boolean | { passive: boolean }): void;
  removeEventListener(type: string, listener: Listener, options?: boolean): void;
}
export interface DragStage extends EventSource {
  getBoundingClientRect(): { readonly left: number; readonly top: number; readonly width: number; readonly height: number };
}
export interface DragWindow extends EventSource {
  readonly innerWidth: number;
  readonly innerHeight: number;
}
export interface CatDragOptions {
  /** 未提供時不能拖（存檔鎖住）。 */
  readonly drag: HomeDragTarget | undefined;
  /** 舞台內的相對位置（0..1）是否在貓身上。 */
  readonly onCat: (u: number, v: number) => boolean;
}

/** 回傳解除函式；解除時仍按著就視為放手。 */
export function attachCatDrag(stage: DragStage, win: DragWindow, options: () => CatDragOptions): () => void {
  let press: { id: number; x: number; y: number; width: number; drag: HomeDrag } | null = null;
  /** 拖曳放手後瀏覽器仍可能送出 click，不能算摸貓。 */
  let swallowClick = false;

  const finish = (): void => {
    if (press === null) return;
    swallowClick = press.drag.end();
    press = null;
    win.removeEventListener('pointermove', onMove);
    win.removeEventListener('pointerup', onEnd);
    win.removeEventListener('pointercancel', onEnd);
    win.removeEventListener('blur', finish);
  };
  const onEnd: Listener = (e) => {
    if (e.pointerId === press?.id) finish();
  };
  const onMove: Listener = (e) => {
    if (press === null || e.pointerId !== press.id) return;
    const outside = e.clientX < 0 || e.clientY < 0 || e.clientX > win.innerWidth || e.clientY > win.innerHeight;
    if (outside || e.buttons === 0) finish();
    else press.drag.move(e.clientX - press.x, e.clientY - press.y, press.width);
  };
  const onDown: Listener = (e) => {
    swallowClick = false;
    const { drag, onCat } = options();
    if (press !== null || !e.isPrimary || e.button !== 0 || drag?.canDrag() !== true) return;
    if ((e.target as { closest?: (selector: string) => unknown } | null)?.closest?.(NOT_CAT)) return;
    const rect = stage.getBoundingClientRect();
    if (!onCat((e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height)) return;
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, width: rect.width, drag: createHomeDrag(drag) };
    win.addEventListener('pointermove', onMove);
    win.addEventListener('pointerup', onEnd);
    win.addEventListener('pointercancel', onEnd);
    win.addEventListener('blur', finish);
  };
  const onClick: Listener = (e) => {
    // 鍵盤觸發的點擊（detail 為 0）不受影響。
    if (swallowClick && e.detail !== 0) {
      e.stopPropagation();
      e.preventDefault();
    }
    swallowClick = false;
  };
  /** 按住貓時擋掉頁面捲動與長按選單。 */
  const hold: Listener = (e) => {
    if (press !== null) e.preventDefault();
  };

  stage.addEventListener('pointerdown', onDown);
  stage.addEventListener('click', onClick, true);
  // 必須在觸控開始前就掛上非被動監聽，preventDefault 才擋得住捲動。
  stage.addEventListener('touchmove', hold, { passive: false });
  stage.addEventListener('contextmenu', hold);
  return () => {
    finish();
    stage.removeEventListener('pointerdown', onDown);
    stage.removeEventListener('click', onClick, true);
    stage.removeEventListener('touchmove', hold);
    stage.removeEventListener('contextmenu', hold);
  };
}
