/** D-382-05：「清除資料重來」確認視窗的內容（文字、遮罩、取消為主按鈕並取得焦點）。互動行為由 E2E 驗。 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ResetConfirmDialog } from '../src/components/r1-ui';

const html = renderToStaticMarkup(createElement(ResetConfirmDialog, { onConfirm: () => {}, onCancel: () => {} }));
const button = (testId: string): string => html.match(new RegExp(`<button[^>]*data-testid="${testId}"[^>]*>[^<]*</button>`))![0];

describe('ResetConfirmDialog', () => {
  it('沿用確認框與遮罩樣式，文字依派工包', () => {
    expect(html).toContain('class="litter-dialog-backdrop"');
    expect(html).toContain('role="alertdialog"');
    expect(html).toContain('要清除所有資料、重新開始嗎？目前的貓和紀錄都會消失，無法復原。');
    expect(button('reset-confirm-confirm')).toContain('>確認清除<');
    expect(button('reset-confirm-cancel')).toContain('>取消<');
  });
  it('取消是主按鈕並在開啟時取得焦點', () => {
    expect(button('reset-confirm-cancel')).toContain('btn-primary');
    expect(button('reset-confirm-cancel')).toContain('autofocus');
    expect(button('reset-confirm-confirm')).toContain('btn-secondary');
    expect(button('reset-confirm-confirm')).not.toContain('autofocus');
  });
});
