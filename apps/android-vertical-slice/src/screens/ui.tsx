/** 共用 UI 元件與色票（色票取自 content/ui/ui-tokens.v1.json；風格簡潔）。 */
import React from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import uiTokensJson from '../../../../content/ui/ui-tokens.v1.json';

const tokenColors = (uiTokensJson as unknown as { colors: Record<string, string> }).colors;
const c = (key: string, fallback: string): string => tokenColors[key] ?? fallback;

export const COLORS = {
  paper: c('color.bg.paper', '#FDF6E6'),
  card: c('color.bg.card', '#FEF7EF'),
  sheet: c('color.bg.sheet', '#FFF4E2'),
  text: c('color.text.primary', '#3A281E'),
  textSecondary: c('color.text.secondary', '#7A6355'),
  coral: c('color.accent.coral', '#EFA091'),
  coralPressed: c('color.accent.coral.pressed', '#CF8476'),
  pink: c('color.accent.pink', '#F2C2BE'),
  pinkStrong: c('color.accent.pink.strong', '#F99392'),
  butter: c('color.accent.butter', '#FEE48B'),
  sage: c('color.accent.sage', '#BFCEAD'),
  sky: c('color.accent.sky', '#BCD4E8'),
  disabledBg: c('color.disabled.bg', '#E1D8D1'),
  disabledText: c('color.disabled.text', '#A89A90'),
} as const;

export function Button(props: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: 'primary' | 'secondary';
  testID?: string;
  style?: StyleProp<ViewStyle>;
  /** 有給值時是開關：報讀角色與開關狀態。 */
  checked?: boolean;
  accessibilityLabel?: string;
}): React.JSX.Element {
  const { label, onPress, disabled, variant = 'primary', testID, style, checked, accessibilityLabel } = props;
  return (
    <Pressable
      testID={testID}
      accessibilityRole={checked === undefined ? 'button' : 'switch'}
      {...(checked !== undefined && { accessibilityState: { checked } })}
      {...(accessibilityLabel !== undefined && { accessibilityLabel })}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        variant === 'primary' ? { backgroundColor: pressed ? COLORS.coralPressed : COLORS.coral } : { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.coral },
        disabled ? { backgroundColor: COLORS.disabledBg, borderColor: COLORS.disabledBg } : null,
        style,
      ]}
    >
      <Text style={[styles.buttonText, disabled ? { color: COLORS.disabledText } : null]}>{label}</Text>
    </Pressable>
  );
}

export function Chip(props: { label: string; bg?: string }): React.JSX.Element {
  return (
    <View style={[styles.chip, { backgroundColor: props.bg ?? COLORS.butter }]}>
      <Text style={styles.chipText}>{props.label}</Text>
    </View>
  );
}

export function ErrorBox(props: { title?: string; message: string; testID?: string }): React.JSX.Element {
  return (
    <View style={styles.error} testID={props.testID}>
      {props.title ? <Text style={styles.errorTitle}>{props.title}</Text> : null}
      <Text style={styles.errorText}>{props.message}</Text>
    </View>
  );
}

/** 領養流程的頂列（D-UP-01）：`title` 為 null 時不顯示標題；`dataSource` 為 null 時不顯示資料來源標籤（正式版，#408）。 */
export function TopBar(props: { title: string | null; dataSource: string | null; onBack: (() => void) | null }): React.JSX.Element | null {
  if (props.title === null && props.dataSource === null && props.onBack === null) return null;
  return (
    <View style={styles.topBar}>
      <View style={styles.topSide}>{props.onBack ? <Button label="返回" variant="secondary" onPress={props.onBack} testID="btn-back" style={styles.small} /> : null}</View>
      <View style={styles.topCenter}>
        {props.title === null ? null : <Text style={styles.title} accessibilityRole="header" testID="screen-title">{props.title}</Text>}
        {props.dataSource === null ? null : <Chip label={props.dataSource} bg={COLORS.sage} />}
      </View>
      <View style={styles.topSide} />
    </View>
  );
}

/** 不顯示標題的頁面：頁面名稱只給螢幕報讀。 */
export function HiddenTitle(props: { title: string }): React.JSX.Element {
  return <Text style={styles.hiddenTitle} accessibilityRole="header" testID="page-name">{props.title}</Text>;
}

/** 首頁的資料來源放在頁面最下方（#380）；正式版不顯示（#408）。 */
export function PageFooter(props: { dataSource: string | null }): React.JSX.Element | null {
  if (props.dataSource === null) return null;
  return (
    <View style={styles.pageFooter}>
      <Chip label={props.dataSource} bg={COLORS.sage} />
    </View>
  );
}

export const styles = StyleSheet.create({
  button: { minHeight: 48, paddingHorizontal: 16, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  buttonText: { fontSize: 18, fontWeight: '700', color: COLORS.text },
  small: { minHeight: 40, paddingHorizontal: 12 },
  chip: { alignSelf: 'flex-start', borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3, marginRight: 6, marginTop: 4 },
  chipText: { fontSize: 13, color: COLORS.text },
  error: { backgroundColor: COLORS.pink, borderRadius: 10, padding: 10, marginVertical: 8 },
  errorTitle: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  errorText: { fontSize: 14, color: COLORS.text },
  topBar: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, paddingHorizontal: 8, backgroundColor: COLORS.paper },
  topSide: { width: 72 },
  topCenter: { flex: 1, alignItems: 'center' },
  title: { fontSize: 22, fontWeight: '700', color: COLORS.text },
  // 不可用 opacity 0：Android 報讀會略過完全透明的元件。
  hiddenTitle: { position: 'absolute', width: 1, height: 1, overflow: 'hidden', color: 'transparent' },
  pageFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 },
  card: { backgroundColor: COLORS.card, borderRadius: 14, padding: 12, marginVertical: 6 },
  heading: { fontSize: 18, fontWeight: '700', color: COLORS.text, marginBottom: 6 },
  body: { fontSize: 15, color: COLORS.text },
  secondary: { fontSize: 13, color: COLORS.textSecondary },
});
