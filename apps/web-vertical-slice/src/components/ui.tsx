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
  readonly testId: string;
  readonly children: ReactNode;
}

export function Button({ kind, onClick, disabled = false, testId, children }: ButtonProps): React.JSX.Element {
  const pair = disabled ? 'button.disabled' : kind === 'primary' ? 'button.primary' : 'button.secondary';
  return (
    <button type="button" className={`btn btn-${kind} ${pairClass(pair)}`} onClick={onClick} disabled={disabled} data-testid={testId}>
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

interface TopBarProps {
  readonly title: string;
  readonly onBack: (() => void) | null;
  readonly dataSource: string;
  /** 「清除資料重來」（測試／診斷列，一鍵清掉全部存檔）；未提供則不顯示。 */
  readonly onReset?: (() => void) | undefined;
  /** 存檔進行中停用（#212 AC-19）。 */
  readonly disabled?: boolean;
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
      <div className="topbar-actions">
        <span className={`badge ${pairClass('chip.sage')}`} data-testid="data-source-badge" title="資料來源">
          資料來源：{dataSource}
        </span>
        {onReset ? (
          <button type="button" className={`link-btn ${pairClass('page.textSecondary')}`} onClick={onReset} disabled={disabled} data-testid="btn-reset">
            ↺ 清除資料重來
          </button>
        ) : null}
      </div>
    </header>
  );
}

export function ErrorBanner({ message, testId }: { readonly message: string; readonly testId: string }): React.JSX.Element {
  return (
    <p className={`error-banner ${pairClass('chip.pinkStrong')}`} role="alert" data-testid={testId}>
      {message}
    </p>
  );
}
