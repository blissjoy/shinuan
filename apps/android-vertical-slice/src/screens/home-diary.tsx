/** 貓咪日記（PRD §8.D.1）：狀態面板裡的入口與日記視窗；內容與文案由 @shinuan/pet-session 提供。 */
import React from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { DIARY_KEEP_DAYS, DIARY_LABELS, diaryKeepLabel, type CatDiary, type DiaryView } from '@shinuan/pet-session';
import { Button, COLORS } from './ui';

function DiarySheet({ diary, kittenId, onClose }: { diary: CatDiary; kittenId: string; onClose: () => void }): React.JSX.Element {
  const [view, setView] = React.useState<DiaryView | null>(null);
  const [toggled, setToggled] = React.useState<Readonly<Record<string, boolean>>>({});
  React.useEffect(() => {
    let closed = false;
    const load = (): void => void diary.read(kittenId).then(next => { if (!closed) setView(next); });
    load();
    const unsubscribe = diary.subscribe(load);
    return () => {
      closed = true;
      unsubscribe();
    };
  }, [diary, kittenId]);
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={s.backdrop}>
        {/* 與視窗是兄弟層：視窗內的觸控與拖曳不會傳到這裡。讀屏用關閉鈕。 */}
        <Pressable style={s.outside} testID="home-diary-outside" accessible={false} onPress={onClose} />
        <View style={s.sheet} testID="home-diary" accessibilityViewIsModal>
          <Text style={s.title} accessibilityRole="header">{DIARY_LABELS.title}</Text>
          <ScrollView style={s.list} contentContainerStyle={s.days}>
            {view?.days.length === 0 ? <Text style={s.empty} testID="home-diary-empty">{DIARY_LABELS.empty}</Text> : null}
            {view?.days.map(day => {
              const expanded = toggled[day.key] ?? day.today;
              return (
                <View key={day.key} style={s.day}>
                  <Pressable testID={`home-diary-day-${day.key}`} accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setToggled({ ...toggled, [day.key]: !expanded })} style={s.dayToggle}>
                    <Text style={s.date}>{day.label}</Text>
                    <Text style={s.date} importantForAccessibility="no">{expanded ? '▲' : '▼'}</Text>
                  </Pressable>
                  {expanded && day.summary !== null ? <Text style={s.text}>{day.summary}</Text> : null}
                  {expanded ? day.items.map(item => (
                    <View key={item.key} style={s.row} accessible>
                      <Text style={s.time}>{item.time}</Text>
                      <Text style={s.text}>{item.text}</Text>
                    </View>
                  )) : null}
                </View>
              );
            })}
          </ScrollView>
          <View style={s.keep}>
            <Text style={s.keepLabel}>{DIARY_LABELS.keep}</Text>
            {DIARY_KEEP_DAYS.map(days => {
              const checked = view?.keepDays === days;
              return (
                <Pressable key={days} testID={`home-diary-keep-${days}`} accessibilityRole="radio" accessibilityState={{ checked }} onPress={() => void diary.setKeepDays(days)} style={[s.choice, checked && s.choiceOn]}>
                  <Text style={s.text}>{diaryKeepLabel(days)}</Text>
                </Pressable>
              );
            })}
          </View>
          <Button label={DIARY_LABELS.close} testID="home-diary-close" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

export function HomeDiary(props: { diary: CatDiary; kittenId: string }): React.JSX.Element {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <Button label={DIARY_LABELS.title} variant="secondary" testID="home-diary-open" onPress={() => setOpen(true)} />
      {open ? <DiarySheet {...props} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

const s = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', padding: 16, backgroundColor: 'rgba(58, 40, 30, 0.45)' },
  outside: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 },
  sheet: { maxHeight: '85%', borderRadius: 14, padding: 16, gap: 12, backgroundColor: COLORS.sheet },
  title: { color: COLORS.text, fontSize: 18, fontWeight: '700' },
  list: { flexGrow: 0, flexShrink: 1 },
  days: { gap: 4 },
  dayToggle: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  day: { gap: 6 },
  date: { color: COLORS.textSecondary, fontSize: 13, fontWeight: '700' },
  row: { flexDirection: 'row', gap: 12 },
  time: { color: COLORS.textSecondary, fontSize: 14, lineHeight: 20, minWidth: 44 },
  text: { color: COLORS.text, fontSize: 14, lineHeight: 20, flexShrink: 1 },
  empty: { color: COLORS.textSecondary, fontSize: 14 },
  keep: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  keepLabel: { color: COLORS.text, fontSize: 14, marginRight: 4 },
  choice: { minHeight: 48, minWidth: 64, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center', borderRadius: 24, borderWidth: 1, borderColor: COLORS.disabledBg, backgroundColor: COLORS.card },
  choiceOn: { borderWidth: 2, borderColor: COLORS.coral },
});
