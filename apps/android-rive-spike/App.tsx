/**
 * Android Rive Spike 宿主 App。
 *
 * - 上方資訊列保留階段 B 的版本資訊與「拋出 JS 錯誤」按鈕（B2 的 Logcat 定位驗證仍可重現）。
 * - 主畫面為階段 C 的 Rive 驗證畫面（`src/SpikeC.tsx`）；預設模式永遠是 SpikeC。
 * - #139 Data Binding 最小實驗（`src/DatabindProbe.tsx`）只在以下情況切換：深層連結 `shinuanspike://c?cmd=db-mode`
 *   （冷啟動或已開啟皆可）或畫面下方「Databind Probe／SpikeC」切換鈕；深層連結 `cmd=spikec-mode` 切回。
 * 不含 Overlay、ForegroundService 或正式存檔寫入。
 */

import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { name as appName } from './app.json';
import { DatabindProbe } from './src/DatabindProbe';
import { DatabindProbeExt } from './src/DatabindProbeExt';
import { SpikeC } from './src/SpikeC';

const LOG_TAG = 'ShinuanSpike';

const rnVersion = Platform.constants.reactNativeVersion;
const rnVersionText = `${rnVersion.major}.${rnVersion.minor}.${rnVersion.patch}`;

type Mode = 'pending' | 'spikec' | 'databind' | 'databindExt';

/** 解析模式切換深層連結；非切換連結回傳 null。 */
function modeFromUrl(url: string | null | undefined): Exclude<Mode, 'pending'> | null {
  if (!url) return null;
  if (/^shinuanspike:\/\/c\?(?:.*&)?cmd=db-mode(?:&|$)/.test(url)) return 'databind';
  if (/^shinuanspike:\/\/c\?(?:.*&)?cmd=dbx-mode(?:&|$)/.test(url)) return 'databindExt';
  if (/^shinuanspike:\/\/c\?(?:.*&)?cmd=spikec-mode(?:&|$)/.test(url)) return 'spikec';
  return null;
}

function App() {
  const [pressCount, setPressCount] = useState(0);
  // 先以初始連結決定模式（避免 db-mode 冷啟動時先掛載 SpikeC）；沒有切換連結即為預設 SpikeC。
  const [mode, setMode] = useState<Mode>('pending');

  useEffect(() => {
    let alive = true;
    Linking.getInitialURL()
      .then((u) => {
        if (alive) setMode(modeFromUrl(u) ?? 'spikec');
      })
      .catch(() => {
        // 取得初始連結失敗時回退為預設 SpikeC，避免 mode 永遠停在 pending。
        if (alive) setMode('spikec');
      });
    const sub = Linking.addEventListener('url', (e) => {
      const m = modeFromUrl(e.url);
      if (m) setMode(m);
    });
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);

  console.log(`[${LOG_TAG}] App render, pressCount=${pressCount}`);

  const onThrowPress = () => {
    console.log(`[${LOG_TAG}] throw button pressed`);
    throw new Error(`[${LOG_TAG}] intentional JS error for B2 logcat check`);
  };

  return (
    <View style={styles.container}>
      {mode === 'spikec' ? <SpikeC /> : mode === 'databind' ? <DatabindProbe /> : mode === 'databindExt' ? <DatabindProbeExt /> : null}
      <View style={styles.footer}>
        <Text style={styles.line}>
          Hello 拾暖伴伴｜App：{appName}｜React Native：{rnVersionText}｜Android API：{String(Platform.Version)}
        </Text>
        <View style={styles.row}>
          <Pressable style={styles.button} onPress={() => setPressCount((count) => count + 1)}>
            <Text style={styles.buttonText}>點我 +1（{pressCount}）</Text>
          </Pressable>
          <Pressable style={styles.button} onPress={() => setMode((m) => (m === 'databind' ? 'spikec' : 'databind'))}>
            <Text style={styles.buttonText}>{mode === 'databind' ? '切回 SpikeC' : 'Databind Probe'}</Text>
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
