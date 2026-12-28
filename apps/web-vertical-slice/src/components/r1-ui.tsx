/**
 * R1 專用元件（#212 PR-3 段 A）：測試模式橫幅、剩餘胎數、確認框、測試工具區、開機提示。
 * 顏色一律透過 ui-tokens 已宣告之文字＋底色配對（`pairClass`）。新文字為 developer 擬稿，待 PO 裁定（見交付摘要）。
 */
import { ADOPTED_CARD, createAdoptedCardTimer, type AdoptedCardTimer } from '@shinuan/pet-session';
import { useEffect, useRef } from 'react';
import adoptedUrl from '../../../../assets/scene/props/prop_adopted_sticker.png?url';
import { SIBLING_NOTICE_TEXT, TEST_MODE_BANNER_TEXT } from '../view-model/r1';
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
  /** 無法復原的操作：取消改為主按鈕並取得焦點，Esc 等同取消。 */
  readonly safeCancel?: boolean;
}

export function ConfirmDialog({ testId, message, confirmLabel, cancelLabel, onConfirm, onCancel, safeCancel = false }: ConfirmDialogProps): React.JSX.Element {
  const dialog = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && safeCancel) onCancel();
      if (e.key !== 'Tab') return;
      // 收合在診斷面板裡看不見時不攔截
      const buttons = Array.from(dialog.current?.querySelectorAll<HTMLButtonElement>('button:enabled') ?? []).filter((b) => b.checkVisibility());
      if (buttons.length === 0) return;
      e.preventDefault();
      const i = buttons.indexOf(e.target as HTMLButtonElement);
      const step = e.shiftKey ? -1 : 1;
      const next = i < 0 ? (e.shiftKey ? buttons.length - 1 : 0) : (i + step + buttons.length) % buttons.length;
      buttons[next]?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [safeCancel, onCancel]);
  return (
    <div ref={dialog} role="alertdialog" aria-modal="true" className={`card ${pairClass('sheet.text')}`} data-testid={testId}>
      <p data-testid={`${testId}-message`}>{message}</p>
      <div className="nav-row">
        <Button kind={safeCancel ? 'secondary' : 'primary'} testId={`${testId}-confirm`} onClick={onConfirm}>
          {confirmLabel}
        </Button>
        <Button kind={safeCancel ? 'primary' : 'secondary'} autoFocus={safeCancel} testId={`${testId}-cancel`} onClick={onCancel}>
          {cancelLabel}
        </Button>
      </div>
    </div>
  );
}

export const RESET_CONFIRM_TEXT = '要清除所有資料、重新開始嗎？目前的貓和紀錄都會消失，無法復原。';

/** 「清除資料重來」確認視窗（D-382-05）：蓋住整個視窗，任何捲動位置都看得到。 */
export function ResetConfirmDialog({ onConfirm, onCancel }: { readonly onConfirm: () => void; readonly onCancel: () => void }): React.JSX.Element {
  return (
    <div className="litter-dialog-backdrop">
      <ConfirmDialog testId="reset-confirm" message={RESET_CONFIRM_TEXT} confirmLabel="確認清除" cancelLabel="取消" onConfirm={onConfirm} onCancel={onCancel} safeCancel />
    </div>
  );
}

/** 領養完成畫面（#404）：等小貓準備好才進貓家；點一下或按 Esc 可以提早。關閉時機見 `createAdoptedCardTimer`。 */
export function AdoptedCard({ catSettled, onDone }: { readonly catSettled: boolean; readonly onDone: () => void }): React.JSX.Element {
  const done = useRef(onDone);
  done.current = onDone;
  const timer = useRef<AdoptedCardTimer | null>(null);
  useEffect(() => {
    const t = createAdoptedCardTimer({ setTimer: (fn, ms) => window.setTimeout(fn, ms), clearTimer: (h) => window.clearTimeout(h as number), onDone: () => done.current() });
    timer.current = t;
    return t.dispose;
  }, []);
  useEffect(() => {
    timer.current?.settled(catSettled);
  }, [catSettled]);
  const tap = (): void => timer.current?.tap();
  return (
    <button type="button" className="adopted-card" aria-label={ADOPTED_CARD.label} autoFocus onClick={tap} onKeyDown={(e) => e.key === 'Escape' && tap()} data-testid="adopted-card">
      <img src={adoptedUrl} width={ADOPTED_CARD.width} height={ADOPTED_CARD.height} alt="" />
    </button>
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
