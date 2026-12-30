/** 首頁的圖示工具列、跳出選單、貓碗確認與逗貓棒（#395）；圖示、名稱與停用規則取自 @shinuan/pet-session，本檔只負責呈現。 */
import React from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import {
  HOME_A11Y_LABELS,
  HOME_TOYS,
  SCOOP_SWING,
  SCOOP_SWING_MS,
  LITTER_BOX_CLEAN_LABEL,
  MIN_TOUCH_SIZE,
  PLAY_MS,
  ROAM_BUBBLE_TEXT,
  WAND_SWING,
  bowlMenu,
  bowlPanel,
  homeWandPlacement,
  menuPlacement,
  toStageRect,
  type BowlButtonId,
  type CatPosition,
  type HomeCareView,
  type HomeIconId,
  type HomeState,
  type HomeToolbarItem,
  type HomeToolbarItemId,
  type HomeToyId,
  type LitterBoxButtonId,
} from '@shinuan/pet-session';
import { useReduceMotion } from '../platform/reduce-motion';
import { Button, COLORS, styles as ui } from './ui';

/** 鍵與 @shinuan/pet-session 的 HOME_ICON_PATHS 一一對應（Metro 需要字面 require 路徑）。 */
export const HOME_ICONS: Record<HomeIconId, number> = {
  water: require('../../../../assets/scene/furniture/furn_water_bowl__full.png'),
  food: require('../../../../assets/scene/furniture/furn_food_bowl__full.png'),
  yarn: require('../../../../assets/scene/furniture/furn_toy_ball_yarn.png'),
  wand: require('../../../../assets/scene/props/prop_feather_wand.png'),
  door: require('../../../../assets/scene/furniture/furn_cat_door__open.png'),
  house: require('../../../../assets/scene/props/prop_home_house.png'),
  pour_water: require('../../../../assets/scene/props/prop_water_pour.png'),
  pour_food: require('../../../../assets/scene/props/prop_kibble_pour.png'),
  scoop: require('../../../../assets/scene/props/prop_litter_scoop.png'),
};
/** 圖檔四周的透明留白不同，放大到看起來差不多大。 */
const ICON_SCALE: Partial<Record<HomeIconId, number>> = { water: 1.25, food: 1.25, door: 1.6 };

const ICON_SIZE = 60;
const PADDING = 8;
/** 選單與它指向的東西的距離（含箭頭）。 */
const ARROW_GAP = 12;
const ARROW_SIZE = 14;
const MAX_FONT_SCALE = 1.4;

/** 不寫字的圓形按鈕；名稱只給螢幕報讀。 */
export function IconButton(props: {
  icon: HomeIconId;
  label: string;
  testID: string;
  onPress: () => void;
  disabled?: boolean;
  /** 珊瑚色圓底。 */
  accent?: boolean;
  /** 直接放在房間上：不透明的珊瑚色圓底。 */
  solid?: boolean;
  selected?: boolean;
  /** 會開啟選單的按鈕才提供。 */
  expanded?: boolean;
  /** 圖示以握柄末端為軸擺動的角度。 */
  rotate?: Animated.AnimatedInterpolation<string>;
}): React.JSX.Element {
  const { icon, disabled, accent, solid, selected, expanded } = props;
  return (
    <Pressable
      testID={props.testID}
      accessibilityRole="button"
      accessibilityLabel={props.label}
      accessibilityState={{ disabled: disabled === true, ...(selected !== undefined && { selected }), ...(expanded !== undefined && { expanded }) }}
      disabled={disabled === true}
      onPress={props.onPress}
      style={({ pressed }) => [s.icon, accent === true && s.accent, solid === true && s.solid, pressed && s.pressed]}
    >
      <Animated.Image style={[s.iconImage, { transform: [{ scale: ICON_SCALE[icon] ?? 1 }, ...(props.rotate === undefined ? [] : [{ rotate: props.rotate }])] }, props.rotate !== undefined && s.scoop, disabled === true && s.faded]} resizeMode="contain" resizeMethod="resize" fadeDuration={0} source={HOME_ICONS[icon]} />
    </Pressable>
  );
}

/** 第 `index` 個圖示的中心，相對於工具列左緣。 */
export const toolbarItemCenter = (index: number, count: number, width: number): number => PADDING + ((index + 0.5) * (width - PADDING * 2)) / count;

export function HomeToolbar(props: {
  items: readonly HomeToolbarItem[];
  width: number;
  /** 目前從工具列打開的選單。 */
  openMenu: HomeToolbarItemId | null;
  onPress: Readonly<Record<HomeToolbarItemId, () => void>>;
  onLayout: (e: LayoutChangeEvent) => void;
}): React.JSX.Element {
  return (
    <View testID="home-toolbar" style={[s.toolbar, { width: props.width }]} onLayout={props.onLayout}>
      {props.items.map(item => (
        <View key={item.id} style={s.cell}>
          <IconButton icon={item.icon} label={item.label} testID={`btn-home-${item.id}`} disabled={item.disabled} accent={item.id === 'door'}
            {...(item.id !== 'door' && { expanded: props.openMenu === item.id })} onPress={props.onPress[item.id]} />
        </View>
      ))}
    </View>
  );
}

/** 選單指向的位置：`x` 為中心、`top` 為上緣，都相對於首頁內容區。 */
export interface MenuAnchor {
  readonly x: number;
  readonly top: number;
}

/** 選單的原生元件，用來量位置。 */
export type MenuView = React.ComponentRef<typeof View>;

/** 按鈕上方的氣泡，箭頭朝下；左右不超出內容區，太高時在氣泡內捲動。`bare` 只有內容，沒有底框與箭頭；`inPlace` 直接放在 `anchor` 上（`top` 為下緣），不留間距；`hint` 只是提示，不擋住其他內容的報讀。 */
function Bubble(props: { hint?: boolean; bare?: boolean; inPlace?: boolean; label?: string; onReveal?: ((menu: MenuView) => void) | undefined; anchor: MenuAnchor; width: number; containerWidth: number; testID: string; children: React.ReactNode }): React.JSX.Element {
  const ref = React.useRef<MenuView>(null);
  const { left, width, arrowX } = menuPlacement(props.anchor.x, props.width, props.containerWidth, props.inPlace === true ? 0 : undefined);
  return (
    <View pointerEvents="box-none" style={[s.bubbleArea, { left, width, height: Math.max(0, props.anchor.top - (props.inPlace === true ? 0 : ARROW_GAP)) }]}>
      <View ref={ref} collapsable={false} onLayout={() => { if (ref.current) props.onReveal?.(ref.current); }} style={[s.bubble, props.bare !== true && s.bubbleFrame]} testID={props.testID} accessibilityLabel={props.label} accessibilityViewIsModal={props.hint !== true}>
        <ScrollView style={s.bubbleScroll} contentContainerStyle={props.inPlace === true ? undefined : s.bubbleContent} nestedScrollEnabled>{props.children}</ScrollView>
        {props.bare === true ? null : <View pointerEvents="none" style={[s.arrow, { left: arrowX - ARROW_SIZE / 2 }]} />}
      </View>
    </View>
  );
}

/** 第一次放養前的小泡泡，指向放養圖示；點它等同點圖示。 */
export function RoamBubble(props: { anchor: MenuAnchor; containerWidth: number; onPress: () => void }): React.JSX.Element {
  return (
    <Bubble hint anchor={props.anchor} width={190} containerWidth={props.containerWidth} testID="roam-bubble-frame">
      <Pressable testID="roam-bubble" style={s.hint} accessibilityRole="button" accessibilityLabel={ROAM_BUBBLE_TEXT} onPress={props.onPress}>
        <Text style={s.hintText}>{ROAM_BUBBLE_TEXT}</Text>
      </Pressable>
    </Bubble>
  );
}

/** 選單底下的透明層：點旁邊就關閉，也擋住底下的點擊；左右與下方延伸到首頁內容以外。 */
export function MenuBackdrop(props: { onClose: () => void }): React.JSX.Element {
  return <Pressable testID="menu-backdrop" style={s.backdrop} accessibilityRole="button" accessibilityLabel={HOME_A11Y_LABELS.closeMenu} onPress={props.onClose} />;
}

/** 玩具選單；新增玩具只改共用的 HOME_TOYS，一排放不下會換行並可捲動。 */
export function ToyMenu(props: { onReveal?: ((menu: MenuView) => void) | undefined; toy: HomeToyId; anchor: MenuAnchor; containerWidth: number; onSelect: (toy: HomeToyId) => void }): React.JSX.Element {
  return (
    <Bubble onReveal={props.onReveal} anchor={props.anchor} width={HOME_TOYS.length * (ICON_SIZE + PADDING) + PADDING * 3 + 2} containerWidth={props.containerWidth} testID="toy-menu">
      <View style={s.menuItems}>
        {HOME_TOYS.map(({ id, label }) => (
          <IconButton key={id} icon={id} label={label} testID={`btn-toy-${id}`} accent={id === props.toy} selected={id === props.toy} onPress={() => props.onSelect(id)} />
        ))}
      </View>
    </Bubble>
  );
}

/** 貓碗選單，只有圖示；要換掉或倒掉仍新鮮的背包食物時，改為文字確認。 */
export function BowlPopup(props: { onReveal?: ((menu: MenuView) => void) | undefined; care: HomeCareView; open: NonNullable<HomeState['bowlPanel']>; anchor: MenuAnchor; containerWidth: number; onButton: (button: BowlButtonId) => void }): React.JSX.Element {
  const { care, open, onButton } = props;
  if (open.confirm === null) {
    const menu = bowlMenu(care, open.bowl);
    return (
      <Bubble onReveal={props.onReveal} anchor={props.anchor} width={menu.items.length * (ICON_SIZE + PADDING) + PADDING * 2} containerWidth={props.containerWidth} testID="bowl-panel" bare label={menu.label}>
        <View style={s.menuItems}>
          {menu.items.map(item => (
            <IconButton key={item.id} icon={item.icon} label={item.label} testID={`btn-bowl-${item.id}`} solid onPress={() => onButton(item.id)} />
          ))}
        </View>
      </Bubble>
    );
  }
  const panel = bowlPanel(care, open.bowl, open.confirm);
  return (
    <Bubble onReveal={props.onReveal} anchor={props.anchor} width={320} containerWidth={props.containerWidth} testID="bowl-panel">
      <View style={s.titleRow}>
        {panel.dot === null ? null : <View style={[s.dot, { backgroundColor: panel.dot }]} />}
        <Text style={s.title} maxFontSizeMultiplier={MAX_FONT_SCALE}>{panel.title}</Text>
      </View>
      <Text style={ui.secondary} maxFontSizeMultiplier={MAX_FONT_SCALE}>{panel.detail}</Text>
      <View style={s.panelButtons}>
        {panel.buttons.map(b => (
          <Button key={b.id} label={b.label} testID={`btn-bowl-${b.id}`} variant={b.id === 'close' ? 'secondary' : 'primary'} onPress={() => onButton(b.id)} />
        ))}
      </View>
    </Bubble>
  );
}

/** 貓砂盆選單：只有清理用的貓砂鏟，取代盆上方的提示符號（`anchor.top` 為符號下緣）；清理時左右擺動。 */
export function LitterBoxPopup(props: { scooping: boolean; onReveal?: ((menu: MenuView) => void) | undefined; anchor: MenuAnchor; containerWidth: number; onButton: (button: LitterBoxButtonId) => void }): React.JSX.Element {
  const { scooping } = props;
  const progress = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (!scooping) return undefined;
    const swing = Animated.sequence(SCOOP_SWING.slice(1).map(({ at }, i) =>
      Animated.timing(progress, { toValue: at, duration: (at - SCOOP_SWING[i]!.at) * SCOOP_SWING_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true })));
    swing.start();
    return () => {
      swing.stop();
      progress.setValue(0);
    };
  }, [scooping, progress]);
  const rotate = progress.interpolate({ inputRange: SCOOP_SWING.map(k => k.at), outputRange: SCOOP_SWING.map(k => `${k.deg}deg`) });
  return (
    <Bubble onReveal={props.onReveal} anchor={props.anchor} width={ICON_SIZE + PADDING * 3} containerWidth={props.containerWidth} testID="litter-box-panel" bare inPlace>
      <View style={s.menuItems}>
        <IconButton icon="scoop" label={LITTER_BOX_CLEAN_LABEL} testID="btn-litter-box-clean" solid rotate={rotate} onPress={() => props.onButton('clean')} />
      </View>
    </Bubble>
  );
}

/** 狀態列右邊的齒輪；沒有現成圖檔，用色塊拼成。 */
export function SettingsButton(props: { expanded: boolean; onPress: () => void }): React.JSX.Element {
  return (
    <Pressable testID="btn-home-settings" style={s.settings} accessibilityRole="button" accessibilityLabel={HOME_A11Y_LABELS.settings} accessibilityState={{ expanded: props.expanded }} onPress={props.onPress}>
      <View style={s.gearDisc}>
        {[0, 45, 90, 135].map(deg => <View key={deg} style={[s.gearTeeth, { transform: [{ rotate: `${deg}deg` }] }]} />)}
        <View style={s.gearBody} />
      </View>
    </Pressable>
  );
}

/** 齒輪下方的面板，內容太高時可捲動。 */
export function SettingsPanel(props: { style: StyleProp<ViewStyle>; children: React.ReactNode }): React.JSX.Element {
  return (
    <View testID="home-settings-panel" style={[s.settingsPanel, props.style]} accessibilityViewIsModal>
      <ScrollView style={s.bubbleScroll} contentContainerStyle={s.bubbleContent} nestedScrollEnabled>{props.children}</ScrollView>
    </View>
  );
}

/** 逗貓棒：放在跟著貓移動的圖層，以握把為軸搖動；貓太靠左時改到右側並左右翻轉。 */
export function FeatherWand(props: { position: CatPosition; stageWidth: number }): React.JSX.Element {
  const reduced = useReduceMotion();
  const progress = React.useRef(new Animated.Value(0)).current;
  const [catX, setCatX] = React.useState(() => props.position.get().x);
  React.useEffect(() => props.position.subscribe(({ x }) => setCatX(x)), [props.position]);
  React.useEffect(() => {
    if (reduced) return undefined;
    const swing = Animated.sequence(WAND_SWING.slice(1).map(({ at }, i) =>
      Animated.timing(progress, { toValue: at, duration: (at - WAND_SWING[i]!.at) * PLAY_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true })));
    swing.start();
    return () => {
      swing.stop();
      progress.setValue(0);
    };
  }, [reduced, progress]);
  const rotate = progress.interpolate({ inputRange: WAND_SWING.map(k => k.at), outputRange: WAND_SWING.map(k => `${k.deg}deg`) });
  const { rect, mirrored } = homeWandPlacement(catX);
  return (
    <View testID="home-wand" pointerEvents="none" style={[s.layer, toStageRect(rect, props.stageWidth), mirrored && s.mirrored]}>
      <Animated.Image style={[s.wand, { transform: [{ rotate }] }]} resizeMethod="resize" fadeDuration={0} source={HOME_ICONS.wand} />
    </View>
  );
}

const softBorder = { borderWidth: 1, borderColor: `${COLORS.textSecondary}59` } as const;
const s = StyleSheet.create({
  layer: { position: 'absolute' },
  toolbar: { alignSelf: 'center', flexDirection: 'row', padding: PADDING - 1, borderRadius: 24, backgroundColor: COLORS.card, ...softBorder },
  cell: { flex: 1, alignItems: 'center' },
  icon: { width: ICON_SIZE, height: ICON_SIZE, minWidth: MIN_TOUCH_SIZE, minHeight: MIN_TOUCH_SIZE, flexShrink: 1, borderRadius: ICON_SIZE / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', backgroundColor: `${COLORS.coral}38` },
  accent: { backgroundColor: `${COLORS.coral}BF` },
  solid: { backgroundColor: COLORS.coral },
  pressed: { backgroundColor: COLORS.coralPressed },
  iconImage: { width: 42, height: 42 },
  scoop: { transformOrigin: '86% 14%' },
  faded: { opacity: 0.35 },
  backdrop: { position: 'absolute', top: 0, left: -1000, right: -1000, bottom: -1000 },
  bubbleArea: { position: 'absolute', top: 0, justifyContent: 'flex-end' },
  bubble: { maxHeight: '100%' },
  bubbleFrame: { borderRadius: 20, backgroundColor: COLORS.card, ...softBorder },
  bubbleScroll: { flexGrow: 0, flexShrink: 1 },
  bubbleContent: { padding: PADDING },
  arrow: { position: 'absolute', bottom: -ARROW_SIZE / 2 - 1, width: ARROW_SIZE, height: ARROW_SIZE, backgroundColor: COLORS.card, borderRightWidth: 1, borderBottomWidth: 1, borderColor: `${COLORS.textSecondary}59`, transform: [{ rotate: '45deg' }] },
  hint: { minHeight: MIN_TOUCH_SIZE, alignItems: 'center', justifyContent: 'center' },
  hintText: { color: COLORS.text, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  menuItems: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: PADDING },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  title: { flexShrink: 1, fontSize: 16, fontWeight: '700', color: COLORS.text },
  dot: { width: 12, height: 12, borderRadius: 6, marginRight: 6 },
  panelButtons: { flexDirection: 'row', flexWrap: 'wrap', gap: PADDING, marginTop: 6 },
  settings: { width: MIN_TOUCH_SIZE, height: MIN_TOUCH_SIZE, alignItems: 'center', justifyContent: 'center' },
  gearDisc: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.card, ...softBorder },
  gearTeeth: { position: 'absolute', width: 22, height: 5, borderRadius: 1.5, backgroundColor: COLORS.textSecondary },
  gearBody: { width: 16, height: 16, borderRadius: 8, borderWidth: 5, borderColor: COLORS.textSecondary, backgroundColor: COLORS.card },
  settingsPanel: { position: 'absolute', borderRadius: 20, backgroundColor: COLORS.card, ...softBorder },
  mirrored: { transform: [{ scaleX: -1 }] },
  wand: { width: '100%', height: '100%', transformOrigin: '10% 92%' },
});
