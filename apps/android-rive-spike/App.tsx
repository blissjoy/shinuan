/**
 * Android Rive Spike 宿主 App。
 *
 * - 上方資訊列保留階段 B 的版本資訊與「拋出 JS 錯誤」按鈕（B2 的 Logcat 定位驗證仍可重現）。
 * - 主畫面為階段 C 的 Rive 驗證畫面（`src/SpikeC.tsx`）。
 * 不含 Overlay、ForegroundService 或正式存檔寫入。
 */

import { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { name as appName } from './app.json';
import { SpikeC } from './src/SpikeC';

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
      <SpikeC />
      <View style={styles.footer}>
        <Text style={styles.line}>
          Hello 拾暖伴伴｜App：{appName}｜React Native：{rnVersionText}｜Android API：{String(Platform.Version)}
        </Text>
        <View style={styles.row}>
          <Pressable style={styles.button} onPress={() => setPressCount((count) => count + 1)}>
            <Text style={styles.buttonText}>點我 +1（{pressCount}）</Text>
          </Pressable>
          <Pressable style={[styles.button, styles.dangerButton]} onPress={onThrowPress}>
            <Text style={styles.buttonText}>拋出 JS 錯誤（B2 測試）</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff8f0' },
  footer: { paddingHorizontal: 8, paddingTop: 4, paddingBottom: 56, alignItems: 'center' },
  line: { fontSize: 11, color: '#3a2a1a' },
  row: { flexDirection: 'row', marginTop: 4 },
  button: {
    marginHorizontal: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
    backgroundColor: '#e08a3c',
  },
  dangerButton: { backgroundColor: '#b3261e' },
  buttonText: { color: '#ffffff', fontSize: 12 },
});

export default App;
