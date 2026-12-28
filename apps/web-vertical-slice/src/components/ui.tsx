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
  /** 「清除資料重來」（測試／診斷列，一鍵清掉全部存檔）；未提供則不顯示。 */
  readonly onReset?: (() => void) | undefined;
  /** 存檔進行中停用（#212 AC-19）。 */
  readonly disabled?: boolean;
}

interface TopBarProps extends PageActionsProps {
  readonly title: string;
  readonly onBack: (() => void) | null;
}

export function TopBar({ title, onBack, dataSource, onReset, disabled = false }: TopBarProps): React.JSX.Element {
  return (
    <header className="topbar">
      <div className="topbar-row">
        {onBack ? (
          <button type="button" className={`icon-btn ${pairClass('page.text')}`} onClick={onBack} disabled={disabled} aria-label="返回" data-testid="btn-back">
            ←
          </button>
        ) : (
          <span className="icon-btn-placeholder" />
        )}
        <h1 className={`title ${pairClass('page.text')}`} data-testid="screen-title">
          {title}
        </h1>
        <span className="icon-btn-placeholder" />
      </div>
      <PageActions dataSource={dataSource} onReset={onReset} disabled={disabled} />
    </header>
  );
}

/** 資料來源與「清除資料重來」：一般頁面在標題列裡，首頁放在頁面最下方（#380）。 */
export function PageActions({ dataSource, onReset, disabled = false }: PageActionsProps): React.JSX.Element | null {
  if (dataSource === null && !onReset) return null;
  return (
    <div className="topbar-actions">
      {dataSource !== null ? (
        <span className={`badge ${pairClass('chip.sage')}`} data-testid="data-source-badge" title="資料來源">
          資料來源：{dataSource}
        </span>
      ) : null}
      {onReset ? (
        <button type="button" className={`link-btn ${pairClass('page.textSecondary')}`} onClick={onReset} disabled={disabled} data-testid="btn-reset">
          ↺ 清除資料重來
        </button>
      ) : null}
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
