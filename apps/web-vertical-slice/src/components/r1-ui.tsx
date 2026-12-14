/**
 * R1 專用元件（#212 PR-3 段 A）：測試模式橫幅、剩餘胎數、確認框、測試工具區、開機提示。
 * 顏色一律透過 ui-tokens 已宣告之文字＋底色配對（`pairClass`）。新文字為 developer 擬稿，待 PO 裁定（見交付摘要）。
 */
import { ABANDON_CONFIRM_TEXT, SIBLING_NOTICE_TEXT, TEST_MODE_BANNER_TEXT } from '../view-model/r1';
import { pairClass } from '../view-model/ui-tokens';
import { Button } from './ui';

/** 測試模式橫幅：全畫面常駐（TopBar 正下方）；只有測試工具旗標開啟且紀錄 testMode 為真時才渲染。 */
export function TestModeBanner(): React.JSX.Element {
  return (
    <p className={`error-banner ${pairClass('chip.butter')}`} role="status" data-testid="test-mode-banner" style={{ textAlign: 'center' }}>
      {TEST_MODE_BANNER_TEXT}
    </p>
  );
}

export function RemainingLitters({ text }: { readonly text: string }): React.JSX.Element {
  return (
    <p className={`caption ${pairClass('page.textSecondary')}`} data-testid="r1-remaining">
      {text}
    </p>
  );
}

interface ConfirmDialogProps {
  readonly testId: string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

export function ConfirmDialog({ testId, message, confirmLabel, cancelLabel, onConfirm, onCancel }: ConfirmDialogProps): React.JSX.Element {
  return (
    <div role="alertdialog" aria-modal="true" className={`card ${pairClass('sheet.text')}`} data-testid={testId}>
      <p data-testid={`${testId}-message`}>{message}</p>
      <div className="nav-row">
        <Button kind="primary" testId={`${testId}-confirm`} onClick={onConfirm}>
          {confirmLabel}
        </Button>
        <Button kind="secondary" testId={`${testId}-cancel`} onClick={onCancel}>
          {cancelLabel}
        </Button>
      </div>
    </div>
  );
}

/** 尋找下一段緣分（放棄這一胎）的確認框（文字依 SPEC-ADOPT-01 §2.2.3）。 */
export function AbandonConfirm({ onConfirm, onCancel }: { readonly onConfirm: () => void; readonly onCancel: () => void }): React.JSX.Element {
  return <ConfirmDialog testId="abandon-confirm" message={ABANDON_CONFIRM_TEXT} confirmLabel="確定尋找下一段緣分" cancelLabel="先留著這胎" onConfirm={onConfirm} onCancel={onCancel} />;
}

/** 確認後之雙選項：同對爸媽再生一胎／返回拾起你我緣分換爸媽。 */
export function NextLitterOptions({ onRedraw, onBackToHub, onCancel }: { readonly onRedraw: (() => void) | null; readonly onBackToHub: () => void; readonly onCancel: () => void }): React.JSX.Element {
  return (
    <div role="alertdialog" aria-modal="true" className={`card ${pairClass('sheet.text')}`} data-testid="next-options">
      <p>要怎麼尋找下一段緣分呢？</p>
      <div className="nav-row">
        {onRedraw !== null ? (
          <Button kind="primary" testId="next-option-redraw" onClick={onRedraw}>
            同對爸媽再生一胎
          </Button>
        ) : null}
        <Button kind="secondary" testId="next-option-hub" onClick={onBackToHub}>
          返回拾起你我緣分換爸媽
        </Button>
        <Button kind="secondary" testId="next-option-cancel" onClick={onCancel}>
          先留著這胎
        </Button>
      </div>
    </div>
  );
}

/** 兄弟姊妹提示（S1-04:229 原文；只是告知，不改狀態）。 */
export function SiblingNotice(): React.JSX.Element {
  return (
    <p className={`caption ${pairClass('page.textSecondary')}`} data-testid="sibling-notice">
      {SIBLING_NOTICE_TEXT}
    </p>
  );
}

export const CLEAR_RECORD_CONFIRM_TEXT = '要清除這台裝置的育種紀錄嗎？今日胎數與待領養的那一胎都會重置。';

interface TestToolsProps {
  readonly testMode: boolean;
  readonly confirmingClear: boolean;
  readonly onToggleTestMode: () => void;
  readonly onAskClear: () => void;
  readonly onConfirmClear: () => void;
  readonly onCancelClear: () => void;
}

/** 測試工具區（置於診斷面板內；正式建置不渲染）。 */
export function TestToolsSection({ testMode, confirmingClear, onToggleTestMode, onAskClear, onConfirmClear, onCancelClear }: TestToolsProps): React.JSX.Element {
  return (
    <section data-testid="test-tools" aria-label="測試工具">
      <p className={pairClass('sheet.textSecondary')}>測試工具（只在開發測試版出現）</p>
      <div className="nav-row">
        <Button kind="secondary" testId="btn-test-mode-toggle" onClick={onToggleTestMode}>
          {testMode ? '關閉測試模式（恢復每日 3 胎）' : '開啟測試模式（不限胎數）'}
        </Button>
        <Button kind="secondary" testId="btn-clear-record" onClick={onAskClear}>
          清除育種紀錄
        </Button>
      </div>
      {confirmingClear ? (
        <ConfirmDialog testId="clear-confirm" message={CLEAR_RECORD_CONFIRM_TEXT} confirmLabel="確定清除" cancelLabel="先不要" onConfirm={onConfirmClear} onCancel={onCancelClear} />
      ) : null}
    </section>
  );
}

export const CORRUPT_NOTICE_TEXT = '偵測到育種紀錄損壞，無法讀取。';
export const LOAD_FAILED_TEXT = '讀取育種紀錄失敗，請重新載入頁面再試。';

/** 開發版：紀錄損壞提示（含 reason）與「清除並重新開始」。 */
export function CorruptRecordNotice({ reason, onClear, disabled }: { readonly reason: string; readonly onClear: () => void; readonly disabled: boolean }): React.JSX.Element {
  return (
    <div className={`error-banner ${pairClass('chip.pinkStrong')}`} role="alert" data-testid="record-corrupt">
      <p data-testid="record-corrupt-message">
        {CORRUPT_NOTICE_TEXT}（{reason}）
      </p>
      <Button kind="secondary" testId="btn-clear-corrupt" disabled={disabled} onClick={onClear}>
        清除並重新開始
      </Button>
    </div>
  );
}
