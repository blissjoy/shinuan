/**
 * 共用小元件：顏色一律透過 ui-tokens 文字＋底色配對 class（`pairClass`），尺寸由 app.css 之 token 變數提供。
 */
import type { ReactNode } from 'react';
import { pairClass } from '../view-model/ui-tokens';

export type ButtonKind = 'primary' | 'secondary';

interface ButtonProps {
  readonly kind: ButtonKind;
  readonly onClick: () => void;
  readonly disabled?: boolean;
  /** 掛載時取得鍵盤焦點。 */
  readonly autoFocus?: boolean;
  readonly testId: string;
  readonly children: ReactNode;
}

export function Button({ kind, onClick, disabled = false, autoFocus = false, testId, children }: ButtonProps): React.JSX.Element {
  const pair = disabled ? 'button.disabled' : kind === 'primary' ? 'button.primary' : 'button.secondary';
  return (
    <button type="button" className={`btn btn-${kind} ${pairClass(pair)}`} onClick={onClick} disabled={disabled} autoFocus={autoFocus} data-testid={testId}>
      {children}
    </button>
  );
}

interface ChipProps {
  readonly pair: string;
  readonly testId?: string;
  readonly children: ReactNode;
}

export function Chip({ pair, testId, children }: ChipProps): React.JSX.Element {
  return (
    <span className={`chip ${pairClass(pair)}`} data-testid={testId}>
      {children}
    </span>
  );
}

interface PageActionsProps {
  /** 資料來源標籤；null 時不顯示（正式版，#408）。 */
  readonly dataSource: string | null;
}

interface TopBarProps extends PageActionsProps {
  readonly title: string;
  /** 領養流程只有配對頁顯示標題（D-UP-01）；為 false 時頁名只給螢幕報讀。 */
  readonly showTitle: boolean;
  readonly onBack: (() => void) | null;
  /** 存檔進行中停用返回（#212 AC-19）。 */
  readonly disabled?: boolean;
}

export function TopBar({ title, showTitle, onBack, dataSource, disabled = false }: TopBarProps): React.JSX.Element {
  const heading = <h1 className={showTitle ? `title ${pairClass('page.text')}` : 'visually-hidden'} data-testid="screen-title">{title}</h1>;
  if (!showTitle && onBack === null && dataSource === null) return heading;
  return (
    <header className="topbar">
      {showTitle ? null : heading}
      {showTitle || onBack !== null ? <div className="topbar-row">
        {onBack ? (
          <button type="button" className={`icon-btn ${pairClass('page.text')}`} onClick={onBack} disabled={disabled} aria-label="返回" data-testid="btn-back">
            ←
          </button>
        ) : (
          <span className="icon-btn-placeholder" />
        )}
        {showTitle ? heading : <span />}
        <span className="icon-btn-placeholder" />
      </div> : null}
      <PageActions dataSource={dataSource} />
    </header>
  );
}

/** 資料來源標籤：一般頁面在標題列裡，首頁放在頁面最下方（#380）。 */
export function PageActions({ dataSource }: PageActionsProps): React.JSX.Element | null {
  if (dataSource === null) return null;
  return (
    <div className="topbar-actions">
      <span className={`badge ${pairClass('chip.sage')}`} data-testid="data-source-badge" title="資料來源">
        資料來源：{dataSource}
      </span>
    </div>
  );
}

export function ErrorBanner({ message, testId }: { readonly message: string; readonly testId: string }): React.JSX.Element {
  return (
    <p className={`error-banner ${pairClass('chip.pinkStrong')}`} role="alert" data-testid={testId}>
      {message}
    </p>
  );
}
