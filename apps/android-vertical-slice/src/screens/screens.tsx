/** 垂直切片各步驟畫面（繁體中文）。流程狀態由 App 以 @shinuan/adoption-flow 派發；本檔只負責呈現。 */
import React from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Easing, Image, PanResponder, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { KittenView } from '@shinuan/adoption-flow';
import { CatStage, type CatStageController, type StageRect, type StageSnapshot } from '../rive-stage/CatStage';
import { bodyShapeIndexOf, touchRegion, type TouchRegion } from '@shinuan/cat-rive-bridge';
import {
  BALL_ROLL,
  BALL_TAP_RECT,
  BOWL_KIND,
  BOWL_PANEL_RECT,
  BOWL_TAP_RECTS,
  HOME_ACTION_LABELS,
  HOME_BACKGROUND_RECT,
  HOME_BALLS,
  HOME_BOWLS,
  HOME_DOOR_RECT,
  HOME_DOOR_SPRITE,
  HOME_FURNITURE,
  HOME_NIGHT_TINT,
  HOME_SHADOW_LAYERS,
  CUE_MAX_OFFSET,
  toRoomPoint,
  PLAY_MS,
  ballRollDegrees,
  bowlFreshnessLayer,
  bowlPanel,
  catRegionAt,
  catRoomRect,
  createHomeDrag,
  cueRoomRect,
  formatNeedsLine,
  formatStreakLine,
  furnitureImageRect,
  homeBowls,
  homeCueIcon,
  homeFeedbackText,
  homeInteractionDisabled,
  homeStageSize,
  homeStageTapDisabled,
  isBallRolling,
  isHomeSleeping,
  isOnCat,
  propShadowLayers,
  toStageRect,
  visiblePropImage,
  type BowlButtonId,
  type BowlKind,
  type CatPosition,
  type HomeBowlId,
  type HomeCareView,
  type HomeDrag,
  type HomeDragTarget,
  type HomeFurnitureId,
  type HomeProp,
  type HomePropImageId,
  type HomeState,
  type NeedsAndCoins,
  type ShadowLayer,
} from '@shinuan/pet-session';
import type { OverlayState, PerchGridPresetId } from '../overlay/overlay-bridge';
import { BODY_LAYOUT_OFFSETS, resolveBodyVariant } from '../view-model/snapshot-layout';
import { HomeDoorArt } from './home-door';
import { useStageSlots } from './hooks';
import { Button, COLORS, ErrorBox, styles as ui } from './ui';

/** 鍵與 @shinuan/pet-session 的 HOME_FURNITURE 一一對應（Metro 需要字面 require 路徑）。 */
const FURNITURE_SOURCES: Record<HomeFurnitureId, number> = {
  curtain: require('../../../../assets/scene/furniture/furn_curtain_linen.png'),
  shelf: require('../../../../assets/scene/furniture/furn_shelf_wood.png'),
  plant: require('../../../../assets/scene/furniture/furn_plant_potted.png'),
  cushion: require('../../../../assets/scene/furniture/furn_cushion_cream.png'),
  rug: require('../../../../assets/scene/furniture/furn_rug_woven.png'),
};

/** 鍵與 @shinuan/pet-session 的 HOME_PROPS 狀態圖一一對應。 */
const PROP_SOURCES: Record<HomePropImageId, number> = {
  water_bowl__empty: require('../../../../assets/scene/furniture/furn_water_bowl__empty.png'),
  water_bowl__half: require('../../../../assets/scene/furniture/furn_water_bowl__half.png'),
  water_bowl__full: require('../../../../assets/scene/furniture/furn_water_bowl__full.png'),
  food_bowl__empty: require('../../../../assets/scene/furniture/furn_food_bowl__empty.png'),
  food_bowl__half: require('../../../../assets/scene/furniture/furn_food_bowl__half.png'),
  food_bowl__full: require('../../../../assets/scene/furniture/furn_food_bowl__full.png'),
  toy_ball_yarn: require('../../../../assets/scene/furniture/furn_toy_ball_yarn.png'),
};

/** 狀態圖示；鍵為 Game Core 的圖示代號。 */
const ICON_SOURCES: Record<NonNullable<ReturnType<typeof homeCueIcon>>, number> = {
  fish: require('../../../../assets/scene/status-icons/icon_fish.png'),
  water: require('../../../../assets/scene/status-icons/icon_water.png'),
  heart: require('../../../../assets/scene/status-icons/icon_heart.png'),
  angry: require('../../../../assets/scene/status-icons/icon_angry.png'),
  hospital: require('../../../../assets/scene/status-icons/icon_hospital.png'),
  sleep_zzz: require('../../../../assets/scene/status-icons/icon_sleep_zzz.png'),
  ball: require('../../../../assets/scene/status-icons/icon_ball.png'),
  sweat: require('../../../../assets/scene/status-icons/icon_sweat.png'),
};

/** 毛線球：影子跟著左右移動，球身另外旋轉。滾動路線由共用的 `BALL_ROLL` 決定。 */
function YarnBall(props: { prop: HomeProp; rolling: boolean; sleeping: boolean; stageWidth: number; shadow: (layer: ShadowLayer, key: string) => React.JSX.Element }): React.JSX.Element {
  const { prop, rolling, stageWidth } = props;
  const progress = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (!rolling) return undefined;
    let cancelled = false;
    const roll = Animated.sequence(BALL_ROLL.slice(1).map(({ at }, i) =>
      Animated.timing(progress, { toValue: at, duration: (at - BALL_ROLL[i]!.at) * PLAY_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true })));
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then(reduced => {
      if (!cancelled && !reduced) roll.start();
    });
    return () => {
      cancelled = true;
      roll.stop();
      progress.setValue(0);
    };
  }, [rolling, progress]);
  const inputRange = BALL_ROLL.map(k => k.at);
  const translateX = progress.interpolate({ inputRange, outputRange: BALL_ROLL.map(k => toStageRect({ left: k.dx, top: 0, width: 0, height: 0 }, stageWidth).left) });
  const rotate = progress.interpolate({ inputRange, outputRange: BALL_ROLL.map(k => `${ballRollDegrees(k.dx)}deg`) });
  const rect = [s.layer, toStageRect(furnitureImageRect(prop), stageWidth)];
  const source = PROP_SOURCES.toy_ball_yarn;
  return (
    <Animated.View pointerEvents="none" testID="home-ball" style={[StyleSheet.absoluteFill, { transform: [{ translateX }] }]}>
      {propShadowLayers(prop).map((layer, i) => props.shadow(layer, `ball-${i}`))}
      <Animated.Image style={[...rect, { transform: [{ rotate }] }]} resizeMethod="resize" fadeDuration={0} source={source} />
      {props.sleeping ? <Image style={[...rect, s.nightTint]} resizeMethod="resize" fadeDuration={0} source={source} /> : null}
    </Animated.View>
  );
}

/** 跟著貓移動的一層；只改動畫值，走動時不重繪整個首頁。`grounded` 的內容在貓離地時隱藏。 */
function CatLayer(props: { position: CatPosition; stageWidth: number; maxOffset?: number; grounded?: boolean; touchable?: boolean; children: React.ReactNode }): React.JSX.Element {
  const { position, stageWidth, maxOffset, grounded } = props;
  const { height } = homeStageSize(stageWidth);
  const { translateX, translateY, opacity } = React.useRef({ translateX: new Animated.Value(0), translateY: new Animated.Value(0), opacity: new Animated.Value(1) }).current;
  React.useLayoutEffect(() => position.subscribe(({ x, y, airborne }) => {
    translateX.setValue(Math.min(x, maxOffset ?? x) * stageWidth);
    translateY.setValue(y * height);
    if (grounded === true) opacity.setValue(airborne ? 0 : 1);
  }), [position, stageWidth, height, maxOffset, grounded, translateX, translateY, opacity]);
  return <Animated.View pointerEvents={props.touchable === true ? 'box-none' : 'none'} style={[StyleSheet.absoluteFill, { opacity, transform: [{ translateX }, { translateY }] }]}>{props.children}</Animated.View>;
}

/** 按在貓身上時接管手勢（#333）：移動超過門檻就拖曳貓且頁面不捲動，否則照原本的點擊處理；點擊座標相對於這一塊。 */
function CatGrab(props: {
  style: StyleProp<ViewStyle>;
  drag?: HomeDragTarget;
  stageWidth: number;
  onCat: (x: number, y: number) => boolean;
  onTap: (x: number, y: number) => void;
  children: React.ReactNode;
}): React.JSX.Element {
  const latest = React.useRef(props);
  latest.current = props;
  const responder = React.useMemo(() => {
    let press = { x: 0, y: 0 };
    let session: HomeDrag | null = null;
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: e => {
        press = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY };
        return latest.current.drag?.canDrag() === true && latest.current.onCat(press.x, press.y);
      },
      onPanResponderGrant: () => { session = latest.current.drag === undefined ? null : createHomeDrag(latest.current.drag); },
      onPanResponderMove: (_, g) => { session?.move(g.dx, g.dy, latest.current.stageWidth); },
      onPanResponderRelease: () => { if (session?.end() !== true) latest.current.onTap(press.x, press.y); },
      onPanResponderTerminate: () => { session?.end(); },
      onPanResponderTerminationRequest: () => false,
    });
  }, []);
  return <View style={props.style} collapsable={false} {...responder.panHandlers}>{props.children}</View>;
}

/** 單實例 Rive 舞台區塊：換貓（kittenKey 改變）時 CatStage 先卸載舊實例；合成／載入失敗顯示階段與訊息，不留白。 */
export function StageBox(props: {
  view: KittenView;
  stageRef: React.Ref<CatStageController>;
  catPosition: CatPosition;
  snapshot: StageSnapshot | null;
  onState: (s: StageSnapshot) => void;
  onStageRect: (r: StageRect | null) => void;
  onPress?: (region: TouchRegion) => void;
  home?: HomeState;
  /** #333：拖曳貓；未提供時不能拖。 */
  drag?: HomeDragTarget;
  /** 貓碗、食性與連續照顧；尚無資料為 null。 */
  care?: HomeCareView | null;
  onPlay?: () => void;
  onBowl?: (bowl: BowlKind) => void;
  onBowlButton?: (button: BowlButtonId) => void;
  /** 牆角家門；未提供時不畫。沒有 onPress 時不能切換。 */
  door?: { locked: boolean; onPress?: () => void };
  /** 房間左上角標題。 */
  title: string;
}): React.JSX.Element {
  const [contentWidth, setContentWidth] = React.useState(0);
  const stage = homeStageSize(contentWidth);
  const at = (rect: Parameters<typeof toStageRect>[0]) => [s.layer, toStageRect(rect, stage.width)];
  const catSide = toStageRect(catRoomRect(), stage.width).width;
  const { home } = props;
  const body = resolveBodyVariant(props.view.kitten.genetics.appearance);
  const touchPose = {
    offsets: BODY_LAYOUT_OFFSETS[body],
    coreAnimIndex: home?.pose?.rive.coreAnimIndex ?? home?.coreAnimIndex,
    localMotionIndex: home?.pose?.rive.localMotionIndex,
  };
  const sleeping = home !== undefined && isHomeSleeping(home);
  const cueId = home === undefined ? null : homeCueIcon(home);
  const cue = cueId === null ? null : ICON_SOURCES[cueId];
  const care = props.care ?? null;
  const { door } = props;
  /** 碗或門範圍內的一點是不是貓身；是的話回傳部位。 */
  const catIn = (rect: Parameters<typeof toStageRect>[0], x: number, y: number): TouchRegion | null => {
    const { left, top } = toStageRect(rect, stage.width);
    return catRegionAt(toRoomPoint((left + x) / stage.width, (top + y) / stage.height), props.catPosition.get(), touchPose);
  };
  // 貓走到碗或門前面時，點到貓算摸貓。
  const catFirst = (rect: Parameters<typeof toStageRect>[0], x: number | undefined, y: number, other?: () => void): void => {
    const part = x === undefined ? null : catIn(rect, x, y);
    if (part) props.onPress?.(part);
    else other?.();
  };
  const bowlLevels = homeBowls(care);
  const openBowl = home?.bowlPanel;
  const panel = care === null || openBowl === undefined ? null : bowlPanel(care, openBowl.bowl, openBowl.confirm);
  const shadow = ({ rect, color }: ShadowLayer, key: string) => {
    // 以正圓壓扁成橢圓（borderRadius 只能做出膠囊形）。
    const { left, top, width, height } = toStageRect(rect, stage.width);
    return (
      <View key={key} pointerEvents="none" style={[s.layer, {
        left, top: top + (height - width) / 2, width, height: width, borderRadius: width / 2,
        backgroundColor: color, transform: [{ scaleY: width > 0 ? height / width : 0 }],
      }]} />
    );
  };
  const tapCat = (x: number, y: number): void => {
    const part = touchRegion(x, y, catSide, catSide, touchPose);
    if (part) props.onPress?.(part);
  };
  const { slots, error } = useStageSlots(props.view);
  const kittenKey = props.view.kitten.kittenId;
  const snap = props.snapshot && props.snapshot.kittenKey === kittenKey ? props.snapshot : null;
  return (
    <View onLayout={e => setContentWidth(e.nativeEvent.layout.width)}>
      <View style={[s.stage, stage]} testID="stage" collapsable={false}>
        {/* 日夜兩張都先掛載、只切換透明度，換圖時才不會閃一下空白。 */}
        <Image style={[...at(HOME_BACKGROUND_RECT), sleeping && s.hidden]} resizeMethod="resize" fadeDuration={0} source={require('../../../../assets/scene/backgrounds/room_bg__warm_day_empty.png')} />
        <Image style={[...at(HOME_BACKGROUND_RECT), !sleeping && s.hidden]} resizeMethod="resize" fadeDuration={0} source={require('../../../../assets/scene/backgrounds/room_bg__cozy_night_empty.png')} />
        {HOME_FURNITURE.map(f => (
          <React.Fragment key={f.id}>
            <Image style={at(furnitureImageRect(f))} resizeMethod="resize" fadeDuration={0} source={FURNITURE_SOURCES[f.id]} />
            {sleeping ? (
              <Image style={[...at(furnitureImageRect(f)), s.nightTint]} resizeMethod="resize" fadeDuration={0} source={FURNITURE_SOURCES[f.id]} />
            ) : null}
          </React.Fragment>
        ))}
        {door ? (
          <View pointerEvents="none" style={at(furnitureImageRect(HOME_DOOR_SPRITE))}>
            <HomeDoorArt locked={door.locked} night={sleeping} />
          </View>
        ) : null}
        {HOME_BOWLS.flatMap(p => propShadowLayers(p).map((layer, i) => shadow(layer, `${p.id}-${i}`)))}
        {HOME_BOWLS.map(p => {
          const rect = at(furnitureImageRect(p));
          const visible = visiblePropImage(p.id, bowlLevels);
          const stale = care === null ? null : bowlFreshnessLayer(p, bowlLevels[p.id], care.bowls[BOWL_KIND[p.id]].freshness);
          return (
            <React.Fragment key={p.id}>
              {/* 各狀態圖先全部掛載、只切換透明度，換圖時才不會閃一下空白。 */}
              {p.images.map(image => (
                <Image key={image} style={[...rect, image !== visible && s.hidden]} resizeMethod="resize" fadeDuration={0} source={PROP_SOURCES[image]} />
              ))}
              {stale === null ? null : shadow(stale, 'freshness')}
              {sleeping ? (
                <Image style={[...rect, s.nightTint]} resizeMethod="resize" fadeDuration={0} source={PROP_SOURCES[visible]} />
              ) : null}
            </React.Fragment>
          );
        })}
        <CatLayer position={props.catPosition} stageWidth={stage.width} grounded>
        {HOME_SHADOW_LAYERS.map((layer, i) => shadow(layer, `cat-${i}`))}
        </CatLayer>
        <CatLayer position={props.catPosition} stageWidth={stage.width} touchable>
        <CatGrab style={at(catRoomRect())} drag={props.drag} stageWidth={stage.width} onCat={(x, y) => isOnCat(x / catSide, y / catSide, touchPose)} onTap={tapCat}>
          <Pressable disabled={!props.onPress} style={StyleSheet.absoluteFill} onPress={e => tapCat(e.nativeEvent.locationX, e.nativeEvent.locationY)}>
            <CatStage ref={props.stageRef} slots={slots} kittenKey={kittenKey} bodyShapeIndex={bodyShapeIndexOf(body)} onState={props.onState} onStageRect={props.onStageRect} />
          </Pressable>
        </CatGrab>
        </CatLayer>
        {HOME_BALLS.map(p => (
          <YarnBall key={p.id} prop={p} rolling={home !== undefined && isBallRolling(home)} sleeping={sleeping} stageWidth={stage.width} shadow={shadow} />
        ))}
        {care !== null && props.onBowl ? (Object.keys(BOWL_TAP_RECTS) as HomeBowlId[]).map(id => (
          <CatGrab key={id} style={at(BOWL_TAP_RECTS[id])} drag={props.drag} stageWidth={stage.width} onCat={(x, y) => catIn(BOWL_TAP_RECTS[id], x, y) !== null} onTap={(x, y) => catFirst(BOWL_TAP_RECTS[id], x, y, () => props.onBowl?.(BOWL_KIND[id]))}>
            <Pressable style={StyleSheet.absoluteFill} onPress={e => catFirst(BOWL_TAP_RECTS[id], e.nativeEvent.locationX, e.nativeEvent.locationY, () => props.onBowl?.(BOWL_KIND[id]))}
              accessibilityRole="button" accessibilityLabel={id === 'food_bowl' ? '飼料碗' : '水碗'} testID={`btn-${id}`} />
          </CatGrab>
        )) : null}
        {door ? (
          <CatGrab style={at(HOME_DOOR_RECT)} drag={props.drag} stageWidth={stage.width} onCat={(x, y) => catIn(HOME_DOOR_RECT, x, y) !== null} onTap={(x, y) => catFirst(HOME_DOOR_RECT, x, y, door.onPress)}>
            <Pressable disabled={!door.onPress} style={StyleSheet.absoluteFill} onPress={e => catFirst(HOME_DOOR_RECT, e.nativeEvent.locationX, e.nativeEvent.locationY, door.onPress)}
              accessibilityRole="button" accessibilityLabel={door.locked ? '家門，上鎖' : '家門，沒上鎖'} testID="btn-home-door" />
          </CatGrab>
        ) : null}
        {props.onPlay ? <Pressable style={at(BALL_TAP_RECT)} onPress={props.onPlay} accessibilityRole="button" accessibilityLabel="毛線球" testID="btn-toy_ball_yarn" /> : null}
        {cue && <CatLayer position={props.catPosition} stageWidth={stage.width} maxOffset={CUE_MAX_OFFSET}>
          <View style={at(cueRoomRect(true))}>
            <Image source={cue} style={s.cueImage} resizeMode="contain" />
          </View>
        </CatLayer>}
        <View pointerEvents="none" style={s.titleBox}>
          <Text style={s.title} testID="home-name" numberOfLines={1} maxFontSizeMultiplier={1.2}>
            {props.title} 的家
          </Text>
        </View>
        {panel === null ? null : (
          <View pointerEvents="box-none" style={[...at(BOWL_PANEL_RECT), s.panelArea]}>
            <View style={s.panel} testID="bowl-panel">
              <View style={s.panelTitle}>
                {panel.dot === null ? null : <View style={[s.panelDot, { backgroundColor: panel.dot }]} />}
                <Text style={s.panelText} maxFontSizeMultiplier={1.2}>{panel.title}</Text>
              </View>
              {panel.detail === null ? null : <Text style={ui.secondary} maxFontSizeMultiplier={1.2}>{panel.detail}</Text>}
              <View style={s.row}>
                {panel.buttons.map(b => (
                  <Button key={b.id} label={b.label} testID={`btn-bowl-${b.id}`} variant={b.id === 'close' ? 'secondary' : 'primary'} onPress={() => props.onBowlButton?.(b.id)} style={s.actionBtn} />
                ))}
              </View>
            </View>
          </View>
        )}
        {!error && (snap === null || snap.status === 'loading' || snap.status === 'idle') ? (
          <View style={s.overlay} pointerEvents="none">
            <ActivityIndicator />
            <Text style={ui.secondary}>載入小貓中…</Text>
          </View>
        ) : null}
      </View>
      {error ? <ErrorBox title="合成失敗（compose）" message={error} testID="stage-error" /> : null}
      {snap?.error ? <ErrorBox title={`Rive 載入失敗（階段：${snap.error.phase}）`} message={snap.error.message} testID="stage-error" /> : null}
    </View>
  );
}

export function HomeScreen(props: {
  name: string;
  kitten: KittenView;
  home: HomeState;
  stageRef: React.Ref<CatStageController>;
  catPosition: CatPosition;
  drag: HomeDragTarget;
  snapshot: StageSnapshot | null;
  onState: (s: StageSnapshot) => void;
  onStageRect: (r: StageRect | null) => void;
  onPet: (region?: TouchRegion) => void;
  onPlay: () => void;
  onEat: () => void;
  onSleepToggle: () => void;
  onWater: () => void;
  /** #370：切換家門；參數為要設成的上鎖狀態。 */
  onDoor?: (locked: boolean) => void;
  /** #323 PR-2：需求與積分（整數文字列）；尚無 GameState 時為 null。 */
  needs?: NeedsAndCoins | null;
  /** 貓碗、食性與連續照顧（#350）；尚無 GameState 時為 null。 */
  care: HomeCareView | null;
  onBowl: (bowl: BowlKind) => void;
  onBowlButton: (button: BowlButtonId) => void;
  /** #323 PR-2：常駐提示（例如存檔版本較新、儲存失敗）；null 不顯示。 */
  notice?: string | null;
  /** D-263-40：存檔版本較新、互動鎖住時為 true，四顆互動按鈕停用。 */
  futureLocked?: boolean;
  /** #248：放養到桌面；未提供（非 Android／模組缺）時不顯示入口。 */
  overlay?: HomeOverlayProps;
}): React.JSX.Element {
  const { home, overlay } = props;
  const off = homeInteractionDisabled(props.futureLocked === true);
  const away = overlay !== undefined && (overlay.state.phase === 'running' || overlay.state.phase === 'stopping');
  // 家門只在能放養的手機版出現。
  const doorLocked = overlay === undefined ? undefined : props.care?.doorLocked;
  const door = doorLocked === undefined ? undefined : {
    locked: doorLocked,
    onPress: homeStageTapDisabled(props.futureLocked === true) ? undefined : () => props.onDoor?.(!doorLocked),
  };
  if (away && overlay) {
    // D2：放養中暫停室內舞台，同一隻貓不同時出現在室內與桌面。
    return (
      <View>
        <Text style={ui.heading} testID="home-name">
          {props.name} 的家
        </Text>
        <View style={s.awayBox}>
          <Text style={ui.heading} testID="overlay-away-text">
            {props.name} 正在手機桌面玩耍中
          </Text>
          {overlay.state.notificationDenied ? (
            <Text style={ui.secondary} testID="overlay-notification-denied">
              通知未授權，請回 App 點「叫牠回家」
            </Text>
          ) : null}
        </View>
        <Button label="叫牠回家" testID="btn-overlay-stop" onPress={overlay.onStop} disabled={overlay.state.phase === 'stopping'} style={s.bigBtn} />
        <Button label="去桌面看牠" testID="btn-overlay-desktop" variant="secondary" onPress={overlay.onGoDesktop} style={s.actionBtn} />
        <GridControls overlay={overlay} />
        {overlay.state.error ? <ErrorBox message={overlay.state.error} testID="overlay-error" /> : null}
      </View>
    );
  }
  return (
    <View>
      <StageBox title={props.name} view={props.kitten} stageRef={props.stageRef} catPosition={props.catPosition} snapshot={props.snapshot} onState={props.onState} onStageRect={props.onStageRect} onPress={homeStageTapDisabled(props.futureLocked === true) ? undefined : props.onPet} home={home}
        drag={homeStageTapDisabled(props.futureLocked === true) ? undefined : props.drag}
        care={props.care} onBowl={homeStageTapDisabled(props.futureLocked === true) ? undefined : props.onBowl} onPlay={homeStageTapDisabled(props.futureLocked === true) ? undefined : props.onPlay} onBowlButton={props.onBowlButton} door={door} />
      <Text style={s.feedback} testID="home-feedback">
        {homeFeedbackText(home, props.care) ?? ' '}
      </Text>
      {props.needs ? (
        <Text style={ui.secondary} testID="home-needs">
          {formatNeedsLine(props.needs)}
        </Text>
      ) : null}
      {props.care ? (
        <Text style={ui.secondary} testID="home-streak">
          {formatStreakLine(props.care.streak)}
        </Text>
      ) : null}
      {props.notice ? <ErrorBox message={props.notice} testID="home-notice" /> : null}
      <View style={s.row}>
        <Button label={HOME_ACTION_LABELS.pet} testID="btn-pet" onPress={() => props.onPet()} disabled={off.pet} style={s.actionBtn} />
        <Button label={HOME_ACTION_LABELS.play} testID="btn-play" onPress={props.onPlay} disabled={off.play} style={s.actionBtn} />
        <Button label={HOME_ACTION_LABELS.eat} testID="btn-eat" onPress={props.onEat} disabled={off.eat} style={s.actionBtn} />
        <Button label={home.isSleeping ? HOME_ACTION_LABELS.wake : HOME_ACTION_LABELS.sleep} testID="btn-sleep" onPress={props.onSleepToggle} disabled={off.sleep} style={s.actionBtn} />
        <Button label={HOME_ACTION_LABELS.water} testID="btn-water" onPress={props.onWater} disabled={off.water} style={s.actionBtn} />
        {overlay ? (
          <Button label="放養到桌面" testID="btn-overlay-start" onPress={overlay.onStart} disabled={overlay.state.phase !== 'idle'} style={s.actionBtn} />
        ) : null}
      </View>
      {overlay ? <GridControls overlay={overlay} /> : null}
      {overlay?.state.permissionRequired ? (
        <View testID="overlay-permission-hint">
          <Text style={ui.secondary}>放養需要開啟「顯示在其他應用程式上層」權限，開啟後回到 App 即可再試一次。</Text>
          <Button label="前往系統設定" testID="btn-overlay-settings" variant="secondary" onPress={overlay.onOpenSettings} style={s.actionBtn} />
        </View>
      ) : null}
      {overlay?.state.error ? <ErrorBox message={overlay.state.error} testID="overlay-error" /> : null}
    </View>
  );
}

const GRID_LABELS: ReadonlyArray<{ id: PerchGridPresetId; label: string }> = [
  { id: '4x5', label: '4×5' },
  { id: '4x6', label: '4×6' },
  { id: '5x6', label: '5×6' },
];

/** 桌面跳台格線切換與 5 秒預覽（在家與放養中皆可）。 */
function GridControls(props: { overlay: HomeOverlayProps }): React.JSX.Element {
  const { overlay } = props;
  return (
    <View testID="overlay-grid-controls">
      <Text style={ui.secondary}>桌面格線</Text>
      <View style={s.row}>
        {GRID_LABELS.map((g) => (
          <Button
            key={g.id}
            label={g.label}
            testID={`btn-grid-${g.id}`}
            variant={overlay.state.gridPreset === g.id ? 'primary' : 'secondary'}
            onPress={() => overlay.onGridPreset(g.id)}
            style={s.actionBtn}
          />
        ))}
        <Button label="預覽格線 5 秒" testID="btn-grid-preview" variant="secondary" onPress={overlay.onPreviewGrid} style={s.actionBtn} />
      </View>
    </View>
  );
}

/** HomeScreen 放養區塊所需（純展示，狀態由 App 的 overlay controller 提供）。 */
export interface HomeOverlayProps {
  state: OverlayState;
  onStart: () => void;
  onStop: () => void;
  onGoDesktop: () => void;
  onOpenSettings: () => void;
  onGridPreset: (preset: PerchGridPresetId) => void;
  onPreviewGrid: () => void;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  layer: { position: 'absolute' },
  hidden: { opacity: 0 },
  nightTint: { tintColor: HOME_NIGHT_TINT.color, opacity: HOME_NIGHT_TINT.opacity },
  panelArea: { justifyContent: 'flex-end', alignItems: 'flex-start' },
  panel: { maxWidth: '100%', backgroundColor: COLORS.card, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 },
  panelTitle: { flexDirection: 'row', alignItems: 'center' },
  panelDot: { width: 12, height: 12, borderRadius: 6, marginRight: 6 },
  panelText: { fontSize: 16, fontWeight: '700', color: COLORS.text },
  cueImage: { width: '100%', height: '100%' },
  stage: { alignSelf: 'center', backgroundColor: COLORS.card, borderRadius: 14, overflow: 'hidden' },
  titleBox: { position: 'absolute', top: 3, left: 6, maxWidth: '80%', backgroundColor: 'rgba(253, 246, 230, 0.8)', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 0 },
  title: { fontSize: 16, lineHeight: 22, fontWeight: '700', color: COLORS.text },
  overlay: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  feedback: { fontSize: 16, color: COLORS.text, minHeight: 28, marginVertical: 6, textAlign: 'center' },
  actionBtn: { marginRight: 8, marginTop: 6 },
  bigBtn: { marginTop: 12, paddingVertical: 18 },
  awayBox: { height: 220, backgroundColor: COLORS.card, borderRadius: 14, alignItems: 'center', justifyContent: 'center', padding: 16 },
});
