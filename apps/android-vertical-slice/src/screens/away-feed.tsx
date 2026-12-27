/** 放養畫面的卡片與餵食（#382）；碗面板與首頁共用。只負責呈現，補碗流程由 App 傳入。 */
import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import {
  HOME_ACTION_LABELS,
  bowlPanel,
  homeBowls,
  homeInteractionDisabled,
  visiblePropImage,
  type BowlButtonId,
  type BowlPanel,
  type HomeBowlId,
  type HomeBowlLevels,
  type HomeCareView,
  type HomePropImageId,
  type HomeState,
} from '@shinuan/pet-session';
import { Button, COLORS, ErrorBox, styles as ui } from './ui';

export function BowlPanelCard(props: { panel: BowlPanel; onButton?: ((button: BowlButtonId) => void) | undefined }): React.JSX.Element {
  const { panel } = props;
  return (
    <View style={s.panel} testID="bowl-panel">
      <View style={s.panelTitle}>
        {panel.dot === null ? null : <View style={[s.panelDot, { backgroundColor: panel.dot }]} />}
        <Text style={s.panelText} maxFontSizeMultiplier={1.2}>{panel.title}</Text>
      </View>
      {panel.detail === null ? null : <Text style={ui.secondary} maxFontSizeMultiplier={1.2}>{panel.detail}</Text>}
      <View style={s.panelButtons}>
        {panel.buttons.map(b => (
          <Button key={b.id} label={b.label} testID={`btn-bowl-${b.id}`} variant={b.id === 'close' ? 'secondary' : 'primary'} onPress={() => props.onButton?.(b.id)} style={s.panelBtn} />
        ))}
      </View>
    </View>
  );
}

const LEVEL_TEXT: Record<HomeBowlLevels[HomeBowlId], string> = { full: '滿', half: '一半', empty: '空' };
const BOWLS: ReadonlyArray<{ id: HomeBowlId; name: string }> = [{ id: 'food_bowl', name: '飼料' }, { id: 'water_bowl', name: '水' }];

export function AwayFeed(props: {
  name: string;
  notificationDenied: boolean;
  home: HomeState;
  care: HomeCareView | null;
  bowlImages: Record<HomePropImageId, number>;
  notice: string | null;
  futureLocked: boolean;
  onEat: () => void;
  onWater: () => void;
  onBowlButton: (button: BowlButtonId) => void;
}): React.JSX.Element {
  const { home, care } = props;
  const levels = homeBowls(care);
  const off = homeInteractionDisabled(props.futureLocked);
  // 只接「換成免費的」確認；首頁點碗開的面板不帶過來。
  const panel = care !== null && home.bowlPanel?.confirm === 'fill' ? bowlPanel(care, home.bowlPanel.bowl, 'fill') : null;
  return (
    <>
      <View style={s.card}>
        <Text style={[ui.heading, s.center]} testID="overlay-away-text">{props.name} 正在手機桌面玩耍中</Text>
        {props.notificationDenied ? (
          <Text style={ui.secondary} testID="overlay-notification-denied">通知未授權，請回 App 點「叫牠回家」</Text>
        ) : null}
        {/* 提示字放在兩個碗上方：懸浮貓一開始停在畫面右側約 35% 高度，放在下面會被牠蓋住（#395）。 */}
        <Text style={s.feedback} testID="away-feedback" accessibilityLiveRegion="polite">{home.feedback ?? ' '}</Text>
        <View style={s.columns}>
          {BOWLS.map(({ id, name }) => {
            const label = `${name}：${LEVEL_TEXT[levels[id]]}`;
            return (
              <View key={id} style={s.bowl} accessible accessibilityLabel={label} testID={`away-${id}`}>
                <Image style={s.bowlImage} resizeMode="contain" resizeMethod="resize" fadeDuration={0} source={props.bowlImages[visiblePropImage(id, levels)]} />
                <Text style={[ui.secondary, s.center]}>{label}</Text>
              </View>
            );
          })}
        </View>
      </View>
      {panel === null ? null : <BowlPanelCard panel={panel} onButton={props.onBowlButton} />}
      {props.notice !== null ? <ErrorBox message={props.notice} testID="home-notice" /> : null}
      <View style={s.columns}>
        <Button label={HOME_ACTION_LABELS.eat} testID="btn-away-eat" onPress={props.onEat} disabled={off.eat} style={s.feedBtn} />
        <Button label={HOME_ACTION_LABELS.water} testID="btn-away-water" onPress={props.onWater} disabled={off.water} style={s.feedBtn} />
      </View>
    </>
  );
}

const s = StyleSheet.create({
  panel: { maxWidth: '100%', backgroundColor: COLORS.card, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  panelTitle: { flexDirection: 'row', alignItems: 'center' },
  panelDot: { width: 12, height: 12, borderRadius: 6, marginRight: 6 },
  panelText: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  panelButtons: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  panelBtn: { marginRight: 8, marginTop: 6 },
  card: { minHeight: 220, backgroundColor: COLORS.card, borderRadius: 14, alignItems: 'center', justifyContent: 'center', padding: 16 },
  center: { textAlign: 'center' },
  columns: { flexDirection: 'row', alignSelf: 'stretch', gap: 8, marginTop: 12 },
  bowl: { flex: 1, alignItems: 'center' },
  bowlImage: { width: '80%', maxWidth: 110, height: 64 },
  feedback: { fontSize: 16, color: COLORS.text, minHeight: 24, marginTop: 8, textAlign: 'center' },
  feedBtn: { flex: 1 },
});
