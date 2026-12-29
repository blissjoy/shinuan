/** 首頁的圖示按鈕與跳出選單（#395）：點旁邊或按 Esc 關閉；位置依按鈕計算，不超出畫面，放不下時選單內可捲動。 */
import { useEffect, useLayoutEffect, useRef, type ReactNode, type Ref, type RefObject } from 'react';
import { HOME_A11Y_LABELS, menuPlacement } from '@shinuan/pet-session';
import { pairClass } from '../view-model/ui-tokens';

interface HomeIconButtonProps {
  readonly label: string;
  readonly icon: string | undefined;
  readonly onClick: (() => void) | undefined;
  readonly testId: string;
  readonly ref?: Ref<HTMLButtonElement> | undefined;
  readonly disabled?: boolean;
  /** 珊瑚粉圓底。 */
  readonly accent?: boolean;
  readonly pressed?: boolean;
  /** 會開啟選單的按鈕才提供。 */
  readonly expanded?: boolean | undefined;
  readonly imageRef?: Ref<HTMLImageElement> | undefined;
}

export function HomeIconButton({ label, icon, onClick, testId, ref, disabled, accent, pressed, expanded, imageRef }: HomeIconButtonProps): React.JSX.Element {
  return (
    <button ref={ref} type="button" className={`home-icon-btn${accent === true ? ' accent' : ''}`} aria-label={label} aria-pressed={pressed}
      aria-haspopup={expanded === undefined ? undefined : 'dialog'} aria-expanded={expanded} disabled={disabled} onClick={onClick} data-testid={testId}>
      <img ref={imageRef} src={icon} alt="" draggable={false} />
    </button>
  );
}

/** 狀態列右邊的齒輪；沒有現成圖檔，用向量圖畫。 */
export function HomeSettingsButton({ ref, expanded, onClick }: { readonly ref: Ref<HTMLButtonElement>; readonly expanded: boolean; readonly onClick: () => void }): React.JSX.Element {
  return (
    <button ref={ref} type="button" className={`home-settings-btn ${pairClass('card.textSecondary')}`} aria-label={HOME_A11Y_LABELS.settings} aria-haspopup="dialog" aria-expanded={expanded} onClick={onClick} data-testid="btn-home-settings">
      <svg viewBox="-12 -12 24 24" aria-hidden="true">
        {[0, 45, 90, 135].map((deg) => <rect key={deg} x="-11" y="-2.5" width="22" height="5" rx="1.5" transform={`rotate(${deg})`} fill="currentColor" />)}
        <circle r="8" fill="currentColor" />
        <circle className="home-settings-hole" r="3" />
      </svg>
    </button>
  );
}

/** 選單與按鈕、選單與畫面邊緣的距離。 */
const ARROW_GAP = 12;
const EDGE = 8;

interface HomeMenuProps {
  readonly label: string;
  /** 選單箭頭指向的按鈕。 */
  readonly anchor: RefObject<HTMLElement | null>;
  readonly onClose: () => void;
  readonly testId: string;
  /** 只有內容，沒有底框與箭頭。 */
  readonly bare?: boolean;
  /** 選單直接放在 `anchor` 上（下緣對齊），不在上方留間距。 */
  readonly inPlace?: boolean;
  readonly children: ReactNode;
}

export function HomeMenu({ label, anchor, onClose, testId, bare = false, inPlace = false, children }: HomeMenuProps): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const arrow = useRef<HTMLSpanElement>(null);
  const backdrop = useRef<HTMLButtonElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useLayoutEffect(() => {
    const menu = box.current;
    const target = anchor.current;
    const host = menu?.offsetParent;
    if (menu === null || target === null || !host) return undefined;
    const place = (): void => {
      const from = target.getBoundingClientRect();
      const within = host.getBoundingClientRect();
      Object.assign(menu.style, { left: '0', width: '', maxHeight: '' });
      const x = menuPlacement(from.left + from.width / 2 - within.left, menu.offsetWidth, within.width, inPlace ? 0 : EDGE);
      Object.assign(menu.style, { left: `${x.left}px`, width: `${x.width}px` });
      if (arrow.current !== null) arrow.current.style.left = `${x.arrowX}px`;
      if (inPlace) {
        menu.style.top = `${from.bottom - within.top - menu.offsetHeight}px`;
        return;
      }
      // 按鈕上方放得下就放上方；放不下時改放空間較大的一側。
      const view = window.innerHeight - EDGE * 2;
      const above = Math.min(view, from.top - ARROW_GAP - EDGE);
      const below = Math.min(view, window.innerHeight - from.bottom - ARROW_GAP - EDGE);
      const under = menu.offsetHeight > above && below > above;
      menu.classList.toggle('below', under);
      menu.style.maxHeight = `${under ? below : above}px`;
      menu.style.top = `${under ? from.bottom - within.top + ARROW_GAP : from.top - within.top - ARROW_GAP - menu.offsetHeight}px`;
    };
    // 從工具列開啟時，貓碗可能已捲到畫面外（橫式）。
    target.scrollIntoView({ block: 'nearest' });
    place();
    const watch = new ResizeObserver(place);
    watch.observe(host);
    window.addEventListener('resize', place);
    return () => {
      watch.disconnect();
      window.removeEventListener('resize', place);
    };
  }, [anchor, inPlace]);

  // 開啟時把焦點移進選單，關閉後還給原本的按鈕。
  useLayoutEffect(() => {
    const menu = box.current;
    const outside = backdrop.current;
    const before = document.activeElement;
    menu?.focus({ preventScroll: true });
    return () => {
      const now = document.activeElement;
      if (before instanceof HTMLElement && (now === null || now === document.body || now === outside || menu?.contains(now) === true)) before.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') close.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <>
      <div ref={box} className={bare ? `home-menu bare${inPlace ? ' in-place' : ''}` : `home-menu ${pairClass('card.text')}`} role="dialog" tabIndex={-1} aria-label={label} data-testid={testId}>
        <div className="home-menu-body">{children}</div>
        {!bare && <span ref={arrow} className="home-menu-arrow" aria-hidden="true" />}
      </div>
      <button ref={backdrop} type="button" className="home-menu-backdrop" aria-label={HOME_A11Y_LABELS.closeMenu} onClick={onClose} data-testid="menu-backdrop" />
    </>
  );
}
