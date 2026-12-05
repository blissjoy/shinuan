/**
 * Android Rive Spike - Hello App（階段 B）
 * 只顯示文字與版本資訊，另提供一個按鈕供 B2 驗證「JS 錯誤可在 Logcat 定位」。
 * 不含 Rive、Overlay、ForegroundService 或存檔寫入。
 */

import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { name as appName } from './app.json';

const LOG_TAG = 'ShinuanSpike';

const rnVersion = Platform.constants.reactNativeVersion;
const rnVersionText = `${rnVersion.major}.${rnVersion.minor}.${rnVersion.patch}`;

function App() {
  const [pressCount, setPressCount] = useState(0);

  console.log(`[${LOG_TAG}] App render, pressCount=${pressCount}`);

  const onThrowPress = () => {
    console.log(`[${LOG_TAG}] throw button pressed`);
    throw new Error(`[${LOG_TAG}] intentional JS error for B2 logcat check`);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Hello 拾暖伴伴</Text>
      <Text style={styles.line}>App：{appName}</Text>
      <Text style={styles.line}>React Native：{rnVersionText}</Text>
      <Text style={styles.line}>Android API：{String(Platform.Version)}</Text>
      <Text style={styles.line}>點擊次數：{pressCount}</Text>
      <Pressable
        style={styles.button}
        onPress={() => setPressCount((count) => count + 1)}
      >
        <Text style={styles.buttonText}>點我 +1</Text>
      </Pressable>
      <Pressable style={[styles.button, styles.dangerButton]} onPress={onThrowPress}>
        <Text style={styles.buttonText}>拋出 JS 錯誤（B2 測試）</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#fff8f0',
    padding: 24,
  },
  title: { fontSize: 28, fontWeight: '700', marginBottom: 16, color: '#3a2a1a' },
  line: { fontSize: 16, marginBottom: 6, color: '#3a2a1a' },
  button: {
    marginTop: 16,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#e08a3c',
  },
  dangerButton: { backgroundColor: '#b3261e' },
  buttonText: { color: '#ffffff', fontSize: 16 },
});

export default App;
