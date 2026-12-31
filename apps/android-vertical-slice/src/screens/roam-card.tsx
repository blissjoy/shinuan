/** 放養說明卡與權限說明（PRD §8.D.2）；文案由 @shinuan/pet-session 提供。返回鍵等同「先不要」。 */
import React from 'react';
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ROAM_CARDS } from '@shinuan/pet-session';
import { Button, COLORS } from './ui';

export function RoamCard({ step, onOk, onLater }: { step: keyof typeof ROAM_CARDS; onOk: () => void; onLater: () => void }): React.JSX.Element {
  const card = ROAM_CARDS[step];
  return (
    <Modal transparent animationType="fade" onRequestClose={onLater}>
      <View style={s.backdrop}>
        <View style={s.sheet} testID={step === 'ASK' ? 'roam-card' : 'roam-permission'} accessibilityViewIsModal>
          <ScrollView style={s.scroll} contentContainerStyle={s.content}>
            <Text style={s.title} accessibilityRole="header">{card.title}</Text>
            <Text style={s.text} accessibilityLiveRegion="polite">{card.text}</Text>
          </ScrollView>
          <View style={s.actions}>
            <Button label={card.later} testID="btn-roam-later" variant="secondary" onPress={onLater} style={s.action} />
            <Button label={card.ok} testID="btn-roam-ok" onPress={onOk} style={s.action} />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: 16, backgroundColor: 'rgba(58, 40, 30, 0.45)' },
  sheet: { maxHeight: '85%', borderRadius: 14, padding: 16, gap: 12, backgroundColor: COLORS.sheet },
  scroll: { flexGrow: 0, flexShrink: 1 },
  content: { gap: 8 },
  title: { color: COLORS.text, fontSize: 18, fontWeight: '700', textAlign: 'center' },
  text: { color: COLORS.text, fontSize: 16, lineHeight: 24 },
  actions: { flexDirection: 'row', gap: 12 },
  action: { flex: 1 },
});
