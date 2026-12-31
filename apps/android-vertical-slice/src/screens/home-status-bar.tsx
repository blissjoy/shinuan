/** 首頁狀態列與展開面板（#380）；數值與顏色由 @shinuan/pet-session 換算，本檔只負責畫面。 */
import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import {
  HOME_COINS_NAME,
  HOME_STATUS_COLORS,
  HOME_STATUS_ICON_RECT,
  formatStreakLine,
  formatTraitLine,
  homeStatus,
  homeStatusLabel,
  type HomeCareView,
  type HomeStatusItem,
  type NeedsAndCoins,
} from '@shinuan/pet-session';
import { COLORS } from './ui';

const ICONS: Record<HomeStatusItem['icon'], number> = {
  fish: require('../../../../assets/scene/status-icons/icon_fish.png'),
  water: require('../../../../assets/scene/status-icons/icon_water.png'),
  heart: require('../../../../assets/scene/status-icons/icon_heart.png'),
  hospital: require('../../../../assets/scene/status-icons/icon_hospital.png'),
};
const COINS_ICON: number = require('../../../../assets/scene/adoption-icons/ico_08_sparkle_stars.png');

/** 列高固定，面板才能緊接在列的下方。 */
const BAR_HEIGHT = 48;
const ICON_SIZE = 20;
/** 系統字體放大時的上限，320 dp 寬才不破版。 */
const MAX_FONT_SCALE = 1.2;

function StatusIcon(props: { icon: HomeStatusItem['icon'] }): React.JSX.Element {
  return (
    <View style={s.icon}>
      <Image style={s.iconImage} resizeMethod="resize" fadeDuration={0} source={ICONS[props.icon]} />
    </View>
  );
}

function Meter(props: { item: HomeStatusItem }): React.JSX.Element {
  return (
    <View style={s.track}>
      <View style={[s.fill, { width: `${props.item.ratio * 100}%`, backgroundColor: HOME_STATUS_COLORS[props.item.level] }]} />
    </View>
  );
}

/** 面板裡一隻貓一段：第一行是名字。 */
function CatSection(props: { name: string; items: readonly HomeStatusItem[] }): React.JSX.Element {
  return (
    <View style={s.section}>
      <Text style={s.catName} testID="home-name" numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE}>{props.name}</Text>
      {props.items.map(item => (
        <View key={item.id} style={s.row}>
          <StatusIcon icon={item.icon} />
          <Text style={s.name} maxFontSizeMultiplier={MAX_FONT_SCALE}>{item.name}</Text>
          <Meter item={item} />
          <Text style={s.value} maxFontSizeMultiplier={MAX_FONT_SCALE}>{item.value}</Text>
        </View>
      ))}
    </View>
  );
}

/** 狀態列與齒輪同一行在上、`children` 在下；展開的面板蓋在 `children` 上面，不推動版面，也擋住底下的點擊。 */
export function HomeStatusFrame(props: {
  name: string;
  needs: NeedsAndCoins | null;
  care: HomeCareView | null;
  /** 面板底部的日記入口。 */
  diary: React.ReactNode;
  open: boolean;
  onToggle: () => void;
  /** 狀態列右邊的齒輪；沒有需求資料時仍顯示。 */
  settings: React.ReactNode;
  children: React.ReactNode;
}): React.JSX.Element {
  const status = props.needs === null ? null : homeStatus(props.needs);
  const traits = props.care === null ? null : formatTraitLine(props.care);
  return (
    <View>
      <View style={s.top}>
        {status === null ? <View style={s.barSpace} /> : (
          <Pressable testID="home-status" accessibilityRole="button" accessibilityLabel={homeStatusLabel(status)} accessibilityState={{ expanded: props.open }} onPress={props.onToggle} style={s.bar}>
            {status.items.map(item => (
              <View key={item.id} style={s.item}>
                <StatusIcon icon={item.icon} />
                <Meter item={item} />
              </View>
            ))}
            <Image style={s.coinsIcon} resizeMethod="resize" fadeDuration={0} source={COINS_ICON} />
            <Text style={s.coins} numberOfLines={1} maxFontSizeMultiplier={MAX_FONT_SCALE}>{status.coins}</Text>
            <Text style={s.arrow} maxFontSizeMultiplier={MAX_FONT_SCALE}>{props.open ? '▲' : '▼'}</Text>
          </Pressable>
        )}
        {props.settings}
      </View>
      {props.children}
      {/* 面板外的觸控（含齒輪與狀態列）只收合；讀屏仍直接操作原按鈕。 */}
      {status !== null && props.open ? (
        <View testID="home-status-backdrop" style={s.backdrop} collapsable={false} onStartShouldSetResponder={() => true} onResponderRelease={props.onToggle} />
      ) : null}
      {status !== null && props.open ? (
        <View testID="home-status-panel" style={s.panel}>
          <CatSection name={props.name} items={status.items} />
          <View style={s.row} testID="home-coins">
            <View style={s.coinsCell}>
              <Image style={s.coinsIcon} resizeMethod="resize" fadeDuration={0} source={COINS_ICON} />
            </View>
            <Text style={s.name} maxFontSizeMultiplier={MAX_FONT_SCALE}>{HOME_COINS_NAME}</Text>
            <Text style={[s.value, s.coinsValue]} maxFontSizeMultiplier={MAX_FONT_SCALE}>{status.coins}</Text>
          </View>
          {props.care === null ? null : (
            <Text style={s.streak} testID="home-streak" maxFontSizeMultiplier={MAX_FONT_SCALE}>{formatStreakLine(props.care.streak)}</Text>
          )}
          {traits === null ? null : <Text style={s.traits} testID="home-traits" maxFontSizeMultiplier={MAX_FONT_SCALE}>{traits}</Text>}
          {props.diary}
        </View>
      ) : null}
    </View>
  );
}

const card = { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.disabledBg } as const;
const s = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  barSpace: { flex: 1 },
  backdrop: { position: 'absolute', top: -1000, left: -1000, right: -1000, bottom: -1000 },
  bar: { ...card, flex: 1, height: BAR_HEIGHT, borderRadius: BAR_HEIGHT / 2, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 6 },
  // 窄螢幕放不下時，長條換到圖示下方。
  item: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 3 },
  icon: { width: ICON_SIZE, height: ICON_SIZE, borderRadius: ICON_SIZE / 2, overflow: 'hidden' },
  iconImage: {
    position: 'absolute',
    left: HOME_STATUS_ICON_RECT.left * ICON_SIZE,
    top: HOME_STATUS_ICON_RECT.top * ICON_SIZE,
    width: HOME_STATUS_ICON_RECT.size * ICON_SIZE,
    height: HOME_STATUS_ICON_RECT.size * ICON_SIZE,
  },
  track: { flexGrow: 1, flexShrink: 1, flexBasis: 24, height: 8, borderRadius: 4, overflow: 'hidden', backgroundColor: HOME_STATUS_COLORS.track },
  fill: { height: '100%', borderRadius: 4 },
  coinsIcon: { width: 16, height: 16 },
  coinsCell: { width: ICON_SIZE, alignItems: 'center' },
  coinsValue: { flex: 1 },
  coins: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  arrow: { color: COLORS.textSecondary, fontSize: 10 },
  panel: { ...card, position: 'absolute', top: BAR_HEIGHT + 4, left: 0, right: 0, borderRadius: 14, padding: 12, gap: 8, elevation: 4 },
  section: { gap: 8 },
  catName: { color: COLORS.text, fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { color: COLORS.text, fontSize: 14, minWidth: 34 },
  value: { color: COLORS.text, fontSize: 14, fontWeight: '700', minWidth: 32, textAlign: 'right' },
  traits: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 20 },
  streak: { color: COLORS.textSecondary, fontSize: 13, lineHeight: 20, borderTopWidth: 1, borderTopColor: COLORS.disabledBg, paddingTop: 8 },
});
