/** 首頁牆角的家門圖（#370）。正式圖入庫前用色塊畫出關、開兩種樣子；換圖時只改本檔。 */
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { HOME_NIGHT_TINT } from '@shinuan/pet-session';

export function HomeDoorArt(props: { locked: boolean; night: boolean }): React.JSX.Element {
  return (
    <View style={s.frame}>
      {props.locked ? (
        <View style={s.closed}>
          <View style={s.knob} />
        </View>
      ) : (
        <View style={s.gap}>
          <View style={s.ajar} />
        </View>
      )}
      {props.night ? <View style={s.night} /> : null}
    </View>
  );
}

const s = StyleSheet.create({
  frame: { flex: 1, padding: '6%', paddingBottom: 0, backgroundColor: '#8a6a4a' },
  closed: { flex: 1, justifyContent: 'center', alignItems: 'flex-end', paddingRight: '10%', backgroundColor: '#c49a6c' },
  knob: { width: '14%', aspectRatio: 1, borderRadius: 99, backgroundColor: '#f2d27a' },
  gap: { flex: 1, backgroundColor: '#cfe8f5' },
  ajar: { width: '30%', height: '100%', backgroundColor: '#c49a6c' },
  night: { ...StyleSheet.absoluteFill, backgroundColor: HOME_NIGHT_TINT.color, opacity: HOME_NIGHT_TINT.opacity },
});
