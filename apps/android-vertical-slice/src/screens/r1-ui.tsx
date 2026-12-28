/**
 * R1 專用元件（#212 PR-3 段 B，React Native 版）：測試模式橫幅、剩餘胎數、確認框、測試工具區、開機提示。
 * 只用 `ui.tsx` 既有色票（`COLORS`）。文字常數與 Web 版相同；新文字為 developer 擬稿，待 PO 裁定（見交付摘要）。
 */
import React from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { SIBLING_NOTICE_TEXT, TEST_MODE_BANNER_TEXT } from '../view-model/r1';
import { Button, COLORS } from './ui';

/** 測試模式橫幅：TopBar 正下方常駐；只有測試工具旗標開啟且紀錄 testMode 為真時才渲染。 */
export function TestModeBanner(): React.JSX.Element {
  return (
    <View style={s.banner} testID="test-mode-banner" accessibilityRole="alert">
      <Text style={s.bannerText}>{TEST_MODE_BANNER_TEXT}</Text>
    </View>
  );
}

export function RemainingLitters({ text }: { readonly text: string }): React.JSX.Element {
  return (
    <Text style={s.caption} testID="r1-remaining">
      {text}
    </Text>
  );
}

interface ConfirmDialogProps {
  readonly testID: string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly cancelLabel: string;
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

export function ConfirmDialog({ testID, message, confirmLabel, cancelLabel, onConfirm, onCancel }: ConfirmDialogProps): React.JSX.Element {
  return (
    <View style={s.dialog} testID={testID}>
      <Text style={s.dialogText} testID={`${testID}-message`}>
        {message}
      </Text>
      <Button label={confirmLabel} testID={`${testID}-confirm`} onPress={onConfirm} />
      <Button label={cancelLabel} variant="secondary" testID={`${testID}-cancel`} onPress={onCancel} style={{ marginTop: 6 }} />
    </View>
  );
}

export const RESET_CONFIRM_TEXT = '要重新開始嗎？目前的貓和牠的紀錄都會消失，無法復原。還沒領養的小貓和今天的領養次數會保留。';

interface ResetConfirmModalProps {
  readonly visible: boolean;
  /** App 避開系統列後的可用大小。 */
  readonly safeSize: { readonly width: number; readonly height: number };
  readonly onConfirm: () => void;
  readonly onCancel: () => void;
}

/**
 * 「重置」確認（M-382-11）：用 Modal 蓋住整個畫面，不受捲動位置影響；Android 返回鍵等同取消。
 * Modal 會伸到系統列底下；系統列可能在任一側，兩側都留出系統列的寬度，視窗就不會被蓋住（#404）。
 */
export function ResetConfirmModal({ visible, safeSize, onConfirm, onCancel }: ResetConfirmModalProps): React.JSX.Element | null {
  const [full, setFull] = React.useState(safeSize);
  if (!visible) return null;
  const bars = { paddingHorizontal: 24 + Math.max(0, full.width - safeSize.width), paddingVertical: Math.max(0, full.height - safeSize.height) };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onCancel}>
      <View style={[s.backdrop, bars]} onLayout={(e) => setFull(e.nativeEvent.layout)}>
        <ConfirmDialog testID="reset-confirm" message={RESET_CONFIRM_TEXT} confirmLabel="確認清除" cancelLabel="取消" onConfirm={onConfirm} onCancel={onCancel} />
      </View>
    </Modal>
  );
}

/** 兄弟姊妹提示（S1-04:229 原文；只是告知，不改狀態）。 */
export function SiblingNotice(): React.JSX.Element {
  return (
    <Text style={s.caption} testID="sibling-notice">
      {SIBLING_NOTICE_TEXT}
    </Text>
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

/** 測試工具區（置於診斷面板內；release 建置旗標為假，不渲染）。 */
export function TestToolsSection({ testMode, confirmingClear, onToggleTestMode, onAskClear, onConfirmClear, onCancelClear }: TestToolsProps): React.JSX.Element {
  return (
    <View testID="test-tools" style={{ marginTop: 8 }}>
      <Text style={s.caption}>測試工具（只在開發測試版出現）</Text>
      <Button
        label={testMode ? '關閉測試模式（恢復每日 3 胎）' : '開啟測試模式（不限胎數）'}
        variant="secondary"
        testID="btn-test-mode-toggle"
        onPress={onToggleTestMode}
      />
      <Button label="清除育種紀錄" variant="secondary" testID="btn-clear-record" onPress={onAskClear} style={{ marginTop: 6 }} />
      {confirmingClear ? (
        <ConfirmDialog testID="clear-confirm" message={CLEAR_RECORD_CONFIRM_TEXT} confirmLabel="確定清除" cancelLabel="先不要" onConfirm={onConfirmClear} onCancel={onCancelClear} />
      ) : null}
    </View>
  );
}

export const CORRUPT_NOTICE_TEXT = '偵測到育種紀錄損壞，無法讀取。';
export const LOAD_FAILED_TEXT = '讀取育種紀錄失敗，請重新啟動 App 再試。';

/** 開發版：紀錄損壞提示（含 reason）與「清除並重新開始」。 */
export function CorruptRecordNotice({ reason, onClear, disabled }: { readonly reason: string; readonly onClear: () => void; readonly disabled: boolean }): React.JSX.Element {
  return (
    <View style={s.corrupt} testID="record-corrupt">
      <Text style={s.dialogText} testID="record-corrupt-message">
        {CORRUPT_NOTICE_TEXT}（{reason}）
      </Text>
      <Button label="清除並重新開始" variant="secondary" testID="btn-clear-corrupt" disabled={disabled} onPress={onClear} />
    </View>
  );
}

const s = StyleSheet.create({
  banner: { backgroundColor: COLORS.butter, borderRadius: 10, padding: 8, marginVertical: 6 },
  bannerText: { fontSize: 14, fontWeight: '700', color: COLORS.text, textAlign: 'center' },
  caption: { fontSize: 13, color: COLORS.textSecondary, marginVertical: 4 },
  dialog: { backgroundColor: COLORS.sheet, borderRadius: 12, padding: 12, marginVertical: 8 },
  backdrop: { flex: 1, justifyContent: 'center', backgroundColor: 'rgba(58,40,30,0.45)' },
  dialogText: { fontSize: 15, color: COLORS.text, marginBottom: 8 },
  corrupt: { backgroundColor: COLORS.pink, borderRadius: 10, padding: 10, marginVertical: 8 },
});
