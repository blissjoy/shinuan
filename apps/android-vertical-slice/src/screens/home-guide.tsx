/** 新手引導視窗（PRD §8.D.2）；步驟與文案由 @shinuan/pet-session 提供。 */
import React from 'react';
import { Image, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { HOME_GUIDE_LABELS, homeGuideSteps } from '@shinuan/pet-session';
import { HOME_ICONS } from './home-toolbar';
import { Button, COLORS } from './ui';

/** `roam`＝這台裝置能放養；不能時略過放養與貓門。返回鍵等同跳過。 */
export function HomeGuide({ roam, onClose }: { roam: boolean; onClose: () => void }): React.JSX.Element {
  const [index, setIndex] = React.useState(0);
  const steps = homeGuideSteps({ roam });
  const step = steps[Math.min(index, steps.length - 1)]!;
  const last = index >= steps.length - 1;
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        <View style={s.sheet} testID="home-guide" accessibilityViewIsModal>
          <ScrollView style={s.scroll} contentContainerStyle={s.step}>
            {step.icon === null ? null : <Image style={s.icon} source={HOME_ICONS[step.icon]} resizeMode="contain" resizeMethod="resize" />}
            <Text style={s.title} accessibilityRole="header">{step.title}</Text>
            <Text style={s.text} accessibilityLiveRegion="polite" testID={`home-guide-${step.id}`}>{step.text}</Text>
          </ScrollView>
          <View style={s.actions}>
            <Button label={HOME_GUIDE_LABELS.skip} testID="home-guide-skip" variant="secondary" onPress={onClose} style={s.action} />
            <Button label={last ? HOME_GUIDE_LABELS.done : HOME_GUIDE_LABELS.next} testID="home-guide-next" onPress={() => (last ? onClose() : setIndex(index + 1))} style={s.action} />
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
  step: { alignItems: 'center', gap: 8 },
  icon: { width: 72, height: 72 },
  title: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  text: { color: COLORS.text, fontSize: 16, lineHeight: 24 },
  actions: { flexDirection: 'row', gap: 12 },
  action: { flex: 1 },
});
