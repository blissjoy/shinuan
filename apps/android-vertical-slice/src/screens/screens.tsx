/** 垂直切片各步驟畫面（繁體中文）。流程狀態由 App 以 @shinuan/adoption-flow 派發；本檔只負責呈現。 */
import React from 'react';
import { AccessibilityInfo, Animated, BackHandler, Easing, Image, PanResponder, Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import type { KittenView } from '@shinuan/adoption-flow';
import { CatStage, type CatStageController, type StageRect, type StageSnapshot } from '../rive-stage/CatStage';
import { bodyShapeIndexOf, touchRegion, type TouchRegion } from '@shinuan/cat-rive-bridge';
import {
  HOME_GUIDE_LABELS,
  HOME_RESET_LABEL,
  BALL_ROLL,
  BALL_TAP_RECT,
  BOWL_KIND,
  BOWL_TAP_RECTS,
  HOME_A11Y_LABELS,
  HOME_BACKGROUND_RECT,
  HOME_BALLS,
  HOME_BOWLS,
  HOME_DOOR_RECT,
  HOME_DOOR_SPRITE,
  HOME_FURNITURE,
  HOME_NIGHT_TINT,
  HOME_SHADOW_LAYERS,
  LITTER_BOX_CUE_RECT,
  ALERT_CUE_COLORS,
  ALERT_CUE_RECTS,
  type AlertCueId,
  bowlA11yLabel,
  homeAlerts,
  shownLitterBox,
  litterBoxA11yLabel,
  LITTER_BOX_LEVELS,
  LITTER_BOX_SPRITE,
  LITTER_BOX_TAP_RECT,
  CUE_MAX_OFFSET,
  toRoomPoint,
  PLAY_MS,
  ballRollDegrees,
  bowlAlertRect,
  bowlStaleImage,
  bowlStaleImages,
  foodSmell,
  SMELL_RECT,
  type BowlStaleImageId,
  catRegionAt,
  catRoomRect,
  createHomeDrag,
  cueEarLift,
  cueRoomRect,
  furnitureImageRect,
  homeBowls,
  homeCueIcon,
  homeFeedbackText,
  homeStageSize,
  homeStageTapDisabled,
  homeToolbarItems,
  isBallLooping,
  isBallRolling,
  isOpenFloor,
  HOME_FLOOR_RECT,
  movingToy,
  isOnCat,
  onDragStart,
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
  type HomeToolbarItemId,
  type HomeToyId,
  type LitterBoxButtonId,
  type LitterBoxLevel,
  type NeedsAndCoins,
  type ShadowLayer,
} from '@shinuan/pet-session';
import type { BodyLevel } from '../compose/compose-service';
import type { OverlayState, PerchGridPresetId } from '../overlay/overlay-bridge';
import { useLocalNight } from '../platform/local-night';
import { BODY_LAYOUT_OFFSETS, resolveBodyVariant } from '../view-model/snapshot-layout';
import { FoodSmell } from './food-smell';
import { HomeDoorArt } from './home-door';
import { DOOR_PROMPT_LATER, DOOR_PROMPT_OPEN, DOOR_PROMPT_TEXT, type DoorPrompt } from '../view-model/adoption-ux';
import { HomeStatusFrame } from './home-status-bar';
import { BowlPopup, FeatherWand, HomeToolbar, LitterBoxPopup, MenuBackdrop, RoamBubble, SettingsButton, SettingsPanel, ToyMenu, toolbarItemCenter, type MenuView } from './home-toolbar';
import { useStageSlots, useStillCat } from './hooks';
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

const STALE_SOURCES: Record<BowlStaleImageId, number> = {
  water_bowl__half_dull: require('../../../../assets/scene/furniture/furn_water_bowl__half_dull.png'),
  water_bowl__half_spoiled: require('../../../../assets/scene/furniture/furn_water_bowl__half_spoiled.png'),
  water_bowl__full_dull: require('../../../../assets/scene/furniture/furn_water_bowl__full_dull.png'),
  water_bowl__full_spoiled: require('../../../../assets/scene/furniture/furn_water_bowl__full_spoiled.png'),
  food_bowl__half_dull: require('../../../../assets/scene/furniture/furn_food_bowl__half_dull.png'),
  food_bowl__half_spoiled: require('../../../../assets/scene/furniture/furn_food_bowl__half_spoiled.png'),
  food_bowl__full_dull: require('../../../../assets/scene/furniture/furn_food_bowl__full_dull.png'),
  food_bowl__full_spoiled: require('../../../../assets/scene/furniture/furn_food_bowl__full_spoiled.png'),
};

/** 鍵與 @shinuan/pet-session 的 LITTER_BOX_PATHS 一一對應。 */
const LITTER_BOX_SOURCES: Record<LitterBoxLevel, number> = {
  clean: require('../../../../assets/scene/furniture/furn_litter_box__clean.png'),
  pee: require('../../../../assets/scene/furniture/furn_litter_box__pee.png'),
  poop: require('../../../../assets/scene/furniture/furn_litter_box__poop.png'),
  both: require('../../../../assets/scene/furniture/furn_litter_box__both.png'),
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

/** 毛線球：影子跟著左右移動，球身另外旋轉。滾動路線由共用的 `BALL_ROLL` 決定，`run` 改變時從頭滾；`loop` 時重複滾到停止。 */
function YarnBall(props: { prop: HomeProp; rolling: boolean; loop: boolean; run: number; night: boolean; stageWidth: number; shadow: (layer: ShadowLayer, key: string) => React.JSX.Element }): React.JSX.Element {
  const { prop, rolling, loop, run, stageWidth } = props;
  const progress = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (!rolling) return undefined;
    let cancelled = false;
    const once = Animated.sequence(BALL_ROLL.slice(1).map(({ at }, i) =>
      Animated.timing(progress, { toValue: at, duration: (at - BALL_ROLL[i]!.at) * PLAY_MS, easing: Easing.inOut(Easing.quad), useNativeDriver: true })));
    const roll = loop ? Animated.loop(once) : once;
    void AccessibilityInfo.isReduceMotionEnabled().catch(() => false).then(reduced => {
      if (!cancelled && !reduced) roll.start();
    });
    return () => {
      cancelled = true;
      roll.stop();
      progress.setValue(0);
    };
  }, [rolling, loop, run, progress]);
  const inputRange = BALL_ROLL.map(k => k.at);
  const translateX = progress.interpolate({ inputRange, outputRange: BALL_ROLL.map(k => toStageRect({ left: k.dx, top: 0, width: 0, height: 0 }, stageWidth).left) });
  const rotate = progress.interpolate({ inputRange, outputRange: BALL_ROLL.map(k => `${ballRollDegrees(k.dx)}deg`) });
  const rect = [s.layer, toStageRect(furnitureImageRect(prop), stageWidth)];
  const source = PROP_SOURCES.toy_ball_yarn;
  return (
    <Animated.View pointerEvents="none" testID="home-ball" style={[StyleSheet.absoluteFill, { transform: [{ translateX }] }]}>
      {propShadowLayers(prop).map((layer, i) => props.shadow(layer, `ball-${i}`))}
      <Animated.Image style={[...rect, { transform: [{ rotate }] }]} resizeMethod="resize" fadeDuration={0} source={source} />
      {props.night ? <Image style={[...rect, s.nightTint]} resizeMethod="resize" fadeDuration={0} source={source} /> : null}
    </Animated.View>
  );
}

/** 跟著貓移動的一層；只改動畫值，走動時不重繪整個首頁。`grounded` 的內容在貓離地時隱藏；`cueEars` 讓提示圖避開耳尖。 */
function CatLayer(props: { position: CatPosition; stageWidth: number; maxOffset?: number; grounded?: boolean; cueEars?: string; touchable?: boolean; children: React.ReactNode }): React.JSX.Element {
  const { position, stageWidth, maxOffset, grounded, cueEars } = props;
  const { height } = homeStageSize(stageWidth);
  const { translateX, translateY, earRaise, opacity } = React.useRef({ translateX: new Animated.Value(0), translateY: new Animated.Value(0), earRaise: new Animated.Value(0), opacity: new Animated.Value(1) }).current;
  React.useLayoutEffect(() => position.subscribe(({ x, y, airborne }) => {
    translateX.setValue(Math.min(x, maxOffset ?? x) * stageWidth);
    earRaise.setValue(cueEars === undefined ? 0 : -cueEarLift(cueEars, x) * height);
    translateY.setValue(y * height);
    if (grounded === true) opacity.setValue(airborne ? 0 : 1);
  }), [position, stageWidth, height, maxOffset, grounded, cueEars, translateX, translateY, earRaise, opacity]);
  return <Animated.View pointerEvents={props.touchable === true ? 'box-none' : 'none'} style={[StyleSheet.absoluteFill, { opacity, transform: [{ translateX }, { translateY }, { translateY: earRaise }] }]}>{props.children}</Animated.View>;
}

/** 按在貓身上時接管手勢（#333）：移動超過門檻就拖曳貓且頁面不捲動，否則照原本的點擊處理；點擊座標相對於這一塊。 */
function CatGrab(props: {
  style: StyleProp<ViewStyle>;
  drag?: HomeDragTarget | undefined;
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

/** 空碗與髒貓砂盆上方的驚嘆號；點擊由各自的按鈕接收。 */
function AlertCue({ id, style }: { id: AlertCueId; style: React.ComponentProps<typeof View>['style'] }): React.JSX.Element {
  return (
    <View pointerEvents="none" style={[style, s.alertCue]} testID={`alert-cue-${id}`}>
      <View style={s.alertCueBar} />
      <View style={s.alertCueDot} />
    </View>
  );
}

/** 單實例 Rive 舞台區塊：換貓（kittenKey 改變）時 CatStage 先卸載舊實例；合成／載入失敗顯示階段與訊息，不留白。 */
export function StageBox(props: {
  view: KittenView;
  /** 目前的體型等級；只影響貓的圖與點擊範圍。 */
  bodyLevel?: BodyLevel | undefined;
  stageRef: React.RefObject<CatStageController | null>;
  catPosition: CatPosition;
  snapshot: StageSnapshot | null;
  onState: (s: StageSnapshot) => void;
  onStageRect: (r: StageRect | null) => void;
  onSideReady: (ready: boolean) => void;
  /** 摸貓；螢幕報讀觸發時沒有部位。 */
  onPress?: ((region?: TouchRegion) => void) | undefined;
  /** 點地板空白處；參數為房間座標（寬 768）。 */
  onFloor?: ((roomX: number) => void) | undefined;
  home?: HomeState;
  /** 貓在桌面：只畫房間，不畫貓。 */
  away?: boolean;
  /** #333：拖曳貓；未提供時不能拖。 */
  drag?: HomeDragTarget | undefined;
  /** 貓碗、食性與連續照顧；尚無資料為 null。 */
  care?: HomeCareView | null;
  onPlay?: (() => void) | undefined;
  onBowl?: ((bowl: BowlKind) => void) | undefined;
  onLitterBox?: (() => void) | undefined;
  /** 家門；未提供時不畫。沒有 onPress 時不能切換。 */
  door?: { locked: boolean; onPress?: (() => void) | undefined } | undefined;
}): React.JSX.Element {
  const [contentWidth, setContentWidth] = React.useState(0);
  const stage = homeStageSize(contentWidth);
  const at = (rect: Parameters<typeof toStageRect>[0]) => [s.layer, toStageRect(rect, stage.width)];
  const catSide = toStageRect(catRoomRect(), stage.width).width;
  const { home } = props;
  const away = props.away === true;
  const body = resolveBodyVariant(props.view.kitten.genetics.appearance);
  const bodyLevel = props.bodyLevel ?? 0;
  const { slots, error, level: stageLevel, nextLevel, swap } = useStageSlots(props.view, bodyLevel);
  const touchPose = {
    bodyLevel: stageLevel,
    offsets: BODY_LAYOUT_OFFSETS[body],
    coreAnimIndex: home?.pose?.rive.coreAnimIndex ?? home?.coreAnimIndex,
    localMotionIndex: home?.pose?.rive.localMotionIndex,
    tail: props.view.kitten.genetics.appearance.tail,
    /** 按下當下才讀：生命動畫甩尾不經過 React 狀態。 */
    get tailStateIndex() {
      return props.stageRef.current?.tailStateIndex;
    },
  };
  const night = useLocalNight();
  const cueId = home === undefined || away ? null : homeCueIcon(home);
  const cue = cueId === null ? null : ICON_SOURCES[cueId];
  const care = props.care ?? null;
  const { door } = props;
  /** 碗、貓砂盆或門範圍內的一點是不是貓身；是的話回傳部位。 */
  const catIn = (rect: Parameters<typeof toStageRect>[0], x: number, y: number): TouchRegion | null => {
    if (away) return null;
    const { left, top } = toStageRect(rect, stage.width);
    return catRegionAt(toRoomPoint((left + x) / stage.width, (top + y) / stage.height), props.catPosition.get(), touchPose);
  };
  // 貓走到碗、貓砂盆或門前面時，點到貓算摸貓。
  const catFirst = (rect: Parameters<typeof toStageRect>[0], x: number | undefined, y: number, other?: () => void): void => {
    const part = x === undefined ? null : catIn(rect, x, y);
    if (part) props.onPress?.(part);
    else other?.();
  };
  const bowlLevels = homeBowls(care);
  const alerts = homeAlerts(care, props.home);
  const litterBox = shownLitterBox(care, props.home);
  const litterBoxRect = at(furnitureImageRect(LITTER_BOX_SPRITE));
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
  /** 側走中點貓用側面範圍（#292）；點擊當下才讀，不放進 React 狀態。 */
  const tapPose = () => {
    const { side } = props.catPosition.get();
    return side === null ? touchPose : { ...touchPose, coreAnimIndex: 0, ...side };
  };
  /** 點地板空白處；座標相對於整個房間畫面。 */
  const tapFloor = (x: number, y: number): void => {
    const point = toRoomPoint(x / stage.width, y / stage.height);
    if (isOpenFloor(point)) props.onFloor?.(point.x);
  };
  const tapCat = (x: number, y: number): void => {
    const part = touchRegion(x, y, catSide, catSide, tapPose());
    if (part) return props.onPress?.(part);
    // 貓的方形畫布裡沒有貓的地方仍是地板。
    const cat = toStageRect(catRoomRect(), stage.width);
    const { x: dx, y: dy } = props.catPosition.get();
    tapFloor(cat.left + dx * stage.width + x, cat.top + dy * stage.height + y);
  };
  const kittenKey = props.view.kitten.kittenId;
  const snap = props.snapshot && props.snapshot.kittenKey === kittenKey ? props.snapshot : null;
  const waiting = !error && (snap === null || snap.status === 'loading' || snap.status === 'idle');
  const ready = snap?.status === 'ready';
  const still = useStillCat(props.view, ready, ready ? nextLevel : stageLevel);
  // 舞台掛載前就要換好圖，所以用 layout effect。
  React.useLayoutEffect(() => swap?.setAway(away), [swap, away]);
  React.useLayoutEffect(() => swap?.setLevel(bodyLevel), [swap, bodyLevel]);
  return (
    <View onLayout={e => setContentWidth(e.nativeEvent.layout.width)}>
      <View style={[s.stage, stage]} testID="stage" collapsable={false}>
        {/* 日夜兩張都先掛載、只切換透明度，換圖時才不會閃一下空白。 */}
        <Image style={[...at(HOME_BACKGROUND_RECT), night && s.hidden]} resizeMethod="resize" fadeDuration={0} source={require('../../../../assets/scene/backgrounds/room_bg__warm_day_empty.png')} />
        <Image style={[...at(HOME_BACKGROUND_RECT), !night && s.hidden]} resizeMethod="resize" fadeDuration={0} source={require('../../../../assets/scene/backgrounds/room_bg__cozy_night_empty.png')} />
        {HOME_FURNITURE.map(f => (
          <React.Fragment key={f.id}>
            <Image style={at(furnitureImageRect(f))} resizeMethod="resize" fadeDuration={0} source={FURNITURE_SOURCES[f.id]} />
            {night ? (
              <Image style={[...at(furnitureImageRect(f)), s.nightTint]} resizeMethod="resize" fadeDuration={0} source={FURNITURE_SOURCES[f.id]} />
            ) : null}
          </React.Fragment>
        ))}
        {door ? (
          <View pointerEvents="none" style={at(furnitureImageRect(HOME_DOOR_SPRITE))}>
            <HomeDoorArt locked={door.locked} night={night} />
          </View>
        ) : null}
        {away || !props.onFloor ? null : (
          <Pressable style={at(HOME_FLOOR_RECT)} accessible={false} importantForAccessibility="no" testID="home-floor"
            onPress={({ nativeEvent: { locationX, locationY } }) => tapFloor(locationX, toStageRect(HOME_FLOOR_RECT, stage.width).top + locationY)} />
        )}
        {HOME_BOWLS.flatMap(p => propShadowLayers(p).map((layer, i) => shadow(layer, `${p.id}-${i}`)))}
        {HOME_BOWLS.map(p => {
          const rect = at(furnitureImageRect(p));
          const visible = visiblePropImage(p.id, bowlLevels);
          const stale = bowlStaleImage(p.id, bowlLevels[p.id], care?.bowls[BOWL_KIND[p.id]]);
          const smell = p.id === 'food_bowl' ? foodSmell(care) : null;
          return (
            <React.Fragment key={p.id}>
              {/* 各狀態圖先全部掛載、只切換透明度，換圖時才不會閃一下空白。 */}
              {p.images.map(image => (
                <Image key={image} style={[...rect, image !== visible && s.hidden]} resizeMethod="resize" fadeDuration={0} source={PROP_SOURCES[image]} />
              ))}
              {bowlStaleImages(p.id).map(image => (
                <Image key={image} testID={image === stale ? `bowl-stale-${image}` : undefined} style={[...rect, image !== stale && s.hidden]} resizeMethod="resize" fadeDuration={0} source={STALE_SOURCES[image]} />
              ))}
              {night ? (
                <Image style={[...rect, s.nightTint]} resizeMethod="resize" fadeDuration={0} source={PROP_SOURCES[visible]} />
              ) : null}
              {smell === null ? null : <FoodSmell heavy={smell.heavy} scale={toStageRect(SMELL_RECT, stage.width).width / SMELL_RECT.width} style={at(SMELL_RECT)} />}
              {alerts[BOWL_KIND[p.id]] ? <AlertCue id={p.id} style={at(bowlAlertRect(p.id, care))} /> : null}
            </React.Fragment>
          );
        })}
        {propShadowLayers(LITTER_BOX_SPRITE).map((layer, i) => shadow(layer, `litter-box-${i}`))}
        {LITTER_BOX_LEVELS.map(level => (
          <Image key={level} testID={`litter-box-${level}`} style={[...litterBoxRect, level !== litterBox.level && s.hidden]} resizeMethod="resize" fadeDuration={0} source={LITTER_BOX_SOURCES[level]} />
        ))}
        {night ? (
          <Image testID="litter-box-night" style={[...litterBoxRect, s.nightTint]} resizeMethod="resize" fadeDuration={0} source={LITTER_BOX_SOURCES[litterBox.level]} />
        ) : null}
        {alerts.litterBox === 'alert' ? <AlertCue id="litter_box" style={at(ALERT_CUE_RECTS.litter_box)} /> : null}
        {away ? null : (
          <>
            <CatLayer position={props.catPosition} stageWidth={stage.width} grounded>{HOME_SHADOW_LAYERS.map((layer, i) => shadow(layer, `cat-${i}`))}</CatLayer>
            <CatLayer position={props.catPosition} stageWidth={stage.width} touchable>
              <CatGrab style={at(catRoomRect())} drag={props.drag} stageWidth={stage.width} onCat={(x, y) => isOnCat(x / catSide, y / catSide, tapPose())} onTap={tapCat}>
                <Pressable disabled={!props.onPress} style={StyleSheet.absoluteFill} accessibilityRole="button" accessibilityLabel={HOME_A11Y_LABELS.cat} testID="btn-home-cat"
                  onPress={({ nativeEvent: { locationX, locationY } }) => (locationX === undefined ? props.onPress?.() : tapCat(locationX, locationY))}>
                  {/* 動畫就緒前只看得到靜態圖，就緒時同一次更新一起換，不會同時看到兩隻。 */}
                  <View style={[StyleSheet.absoluteFill, waiting && s.hidden]} testID="home-cat-stage">
                    <CatStage ref={props.stageRef} slots={slots} kittenKey={kittenKey} bodyShapeIndex={bodyShapeIndexOf(body)} onState={props.onState} onStageRect={props.onStageRect} onSideReady={props.onSideReady} />
                  </View>
                  {waiting && still !== null ? (
                    <View style={StyleSheet.absoluteFill} pointerEvents="none">
                      <Image source={{ uri: still }} style={s.stillCat} resizeMode="contain" resizeMethod="resize" fadeDuration={0} testID="home-cat-still" />
                    </View>
                  ) : null}
                </Pressable>
              </CatGrab>
              {home !== undefined && movingToy(home) === 'wand' ? <FeatherWand key={home.toyRuns} position={props.catPosition} stageWidth={stage.width} /> : null}
            </CatLayer>
          </>
        )}
        {HOME_BALLS.map(p => (
          <YarnBall key={p.id} prop={p} rolling={home !== undefined && isBallRolling(home)} loop={home !== undefined && isBallLooping(home)} run={home?.toyRuns ?? 0} night={night} stageWidth={stage.width} shadow={shadow} />
        ))}
        {care !== null && props.onBowl ? (Object.keys(BOWL_TAP_RECTS) as HomeBowlId[]).map(id => (
          <CatGrab key={id} style={at(BOWL_TAP_RECTS[id])} drag={props.drag} stageWidth={stage.width} onCat={(x, y) => catIn(BOWL_TAP_RECTS[id], x, y) !== null} onTap={(x, y) => catFirst(BOWL_TAP_RECTS[id], x, y, () => props.onBowl?.(BOWL_KIND[id]))}>
            <Pressable style={StyleSheet.absoluteFill} onPress={e => catFirst(BOWL_TAP_RECTS[id], e.nativeEvent.locationX, e.nativeEvent.locationY, () => props.onBowl?.(BOWL_KIND[id]))}
              accessibilityRole="button" accessibilityLabel={bowlA11yLabel(care, BOWL_KIND[id])} testID={`btn-${id}`} />
          </CatGrab>
        )) : null}
        {care !== null && props.onLitterBox ? (
          <CatGrab style={at(LITTER_BOX_TAP_RECT)} drag={props.drag} stageWidth={stage.width} onCat={(x, y) => catIn(LITTER_BOX_TAP_RECT, x, y) !== null} onTap={(x, y) => catFirst(LITTER_BOX_TAP_RECT, x, y, props.onLitterBox)}>
            <Pressable style={StyleSheet.absoluteFill} onPress={e => catFirst(LITTER_BOX_TAP_RECT, e.nativeEvent.locationX, e.nativeEvent.locationY, props.onLitterBox)}
              accessibilityRole="button" accessibilityLabel={litterBoxA11yLabel(care)} testID="btn-litter-box" />
          </CatGrab>
        ) : null}
        {door ? (
          <CatGrab style={at(HOME_DOOR_RECT)} drag={props.drag} stageWidth={stage.width} onCat={(x, y) => catIn(HOME_DOOR_RECT, x, y) !== null} onTap={(x, y) => catFirst(HOME_DOOR_RECT, x, y, door.onPress)}>
            <Pressable disabled={!door.onPress} style={StyleSheet.absoluteFill} onPress={e => catFirst(HOME_DOOR_RECT, e.nativeEvent.locationX, e.nativeEvent.locationY, door.onPress)}
              accessibilityRole="button" accessibilityLabel={door.locked ? '家門，上鎖' : '家門，沒上鎖'} testID="btn-room-door" />
          </CatGrab>
        ) : null}
        {props.onPlay ? <Pressable style={at(BALL_TAP_RECT)} onPress={props.onPlay} accessibilityRole="button" accessibilityLabel="毛線球" testID="btn-toy_ball_yarn" /> : null}
        {alerts.litterBox === 'overdue' ? (
          <View pointerEvents="none" style={at(LITTER_BOX_CUE_RECT)} testID="litter-box-cue">
            <Image source={ICON_SOURCES.angry} style={s.cueImage} resizeMode="contain" resizeMethod="resize" fadeDuration={0} />
          </View>
        ) : null}
        {cue && <CatLayer position={props.catPosition} stageWidth={stage.width} maxOffset={CUE_MAX_OFFSET} cueEars={props.view.kitten.genetics.appearance.ears}>
          <View style={at(cueRoomRect(true))}>
            <Image source={cue} style={s.cueImage} resizeMode="contain" />
          </View>
        </CatLayer>}
      </View>
      {error ? <ErrorBox title="合成失敗（compose）" message={error} testID="stage-error" /> : null}
      {!away && snap?.error ? <ErrorBox title={`Rive 載入失敗（階段：${snap.error.phase}）`} message={snap.error.message} testID="stage-error" /> : null}
    </View>
  );
}

export function HomeScreen(props: {
  name: string;
  /** 狀態面板底部的日記入口。 */
  diary: React.ReactNode;
  kitten: KittenView;
  /** 目前的體型等級。 */
  bodyLevel?: BodyLevel | undefined;
  home: HomeState;
  stageRef: React.RefObject<CatStageController | null>;
  catPosition: CatPosition;
  drag: HomeDragTarget;
  snapshot: StageSnapshot | null;
  onState: (s: StageSnapshot) => void;
  onStageRect: (r: StageRect | null) => void;
  onSideReady: (ready: boolean) => void;
  onPet: (region?: TouchRegion) => void;
  /** 點地板空白處；參數為房間座標（寬 768）。 */
  onFloor: (roomX: number) => void;
  /** 工具列目前的玩具；不寫入存檔。 */
  toy: HomeToyId;
  /** 選了玩具就用它玩。 */
  onPlay: (toy: HomeToyId) => void;
  /** #370：切換家門；參數為要設成的上鎖狀態。 */
  onDoor?: (locked: boolean) => void;
  /** #405：領養後開門提醒；家門上鎖且貓在家時才顯示。 */
  doorPrompt?: { step: DoorPrompt['step']; onOpen: () => void; onOpenSettings: () => void; onLater: () => void } | undefined;
  /** 狀態列的需求與積分（#380）；尚無 GameState 時為 null，不顯示狀態列。 */
  needs?: NeedsAndCoins | null;
  /** 貓碗、食性與連續照顧（#350）；尚無 GameState 時為 null。 */
  care: HomeCareView | null;
  onBowl: (bowl: BowlKind) => void;
  onBowlButton: (button: BowlButtonId) => void;
  onLitterBox: () => void;
  onLitterBoxButton: (button: LitterBoxButtonId) => void;
  /** #323 PR-2：常駐提示（例如存檔版本較新、儲存失敗）；null 不顯示。 */
  notice?: string | null;
  /** D-263-40：存檔版本較新、互動鎖住時為 true，照護圖示與房間停用。 */
  futureLocked?: boolean;
  /** 選單打開或改變大小：捲到看得見整個選單。 */
  onMenuLayout?: ((menu: MenuView) => void) | undefined;
  /** 齒輪選單最上方的聲音開關（D-HL-23）。 */
  audioSwitches: React.ReactNode;
  /** 齒輪選單的「新手引導」。 */
  onGuide: () => void;
  /** 齒輪選單的「重置」；由 App 先跳確認。 */
  onReset: () => void;
  /** 重置確認視窗開啟時為 true：收起選單。 */
  menusClosed?: boolean;
  /** #248：放養到桌面；未提供（非 Android／模組缺）時不顯示入口。 */
  overlay?: HomeOverlayProps;
}): React.JSX.Element {
  const { home, overlay } = props;
  const away = overlay !== undefined && (overlay.state.phase === 'running' || overlay.state.phase === 'stopping');
  const [statusOpen, setStatusOpen] = React.useState(false);
  const [menu, setMenu] = React.useState<'toy' | 'settings' | null>(null);
  /** 從工具列開始的補碗，確認選單放在工具列上方。 */
  const [bowlFromToolbar, setBowlFromToolbar] = React.useState(false);
  const [contentWidth, setContentWidth] = React.useState(0);
  const [toolbarTop, setToolbarTop] = React.useState(0);
  // 出門或回家時收合。
  React.useEffect(() => setStatusOpen(false), [away]);
  React.useEffect(() => setMenu(null), [away]);
  const openBowl = props.care === null ? undefined : home.bowlPanel;
  const litterBoxOpen = props.care !== null && home.litterBoxOpen === true;
  const menuOpen = menu !== null || openBowl !== undefined || litterBoxOpen;
  const closeMenus = (): void => {
    setMenu(null);
    if (openBowl !== undefined) props.onBowlButton('close');
    if (litterBoxOpen) props.onLitterBoxButton('close');
  };
  const latestClose = React.useRef(closeMenus);
  latestClose.current = closeMenus;
  React.useEffect(() => {
    if (props.menusClosed === true) latestClose.current();
  }, [props.menusClosed]);
  // 返回鍵先關選單。
  React.useEffect(() => {
    if (!menuOpen) return undefined;
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      latestClose.current();
      return true;
    });
    return () => back.remove();
  }, [menuOpen]);
  const status = { name: props.name, needs: props.needs ?? null, care: props.care ?? null, diary: props.diary, open: statusOpen, onToggle: () => { closeMenus(); setStatusOpen(v => !v); },
    settings: <SettingsButton expanded={menu === 'settings'} onPress={() => { closeMenus(); setStatusOpen(false); setMenu(menu === 'settings' ? null : 'settings'); }} /> };
  // 拖起貓就收合，貓才不會被面板蓋住。
  const drag = onDragStart(props.drag, () => setStatusOpen(false));
  // 家門只在能放養的手機版出現。
  const doorLocked = overlay === undefined ? undefined : props.care?.doorLocked;
  const door = doorLocked === undefined ? undefined : {
    locked: doorLocked,
    onPress: homeStageTapDisabled(props.futureLocked === true) ? undefined : () => props.onDoor?.(!doorLocked),
  };
  const locked = homeStageTapDisabled(props.futureLocked === true);
  const prompt = !away && door?.locked && !locked && props.doorPrompt?.step !== 'SETTINGS' ? props.doorPrompt : undefined;
  const stage = homeStageSize(contentWidth);
  const stageLeft = (contentWidth - stage.width) / 2;
  const phase = overlay?.state.phase;
  const items = homeToolbarItems({ toy: props.toy, futureLocked: props.futureLocked === true, noBowls: props.care === null, roam: overlay === undefined ? undefined : { away, disabled: phase === 'starting' || phase === 'stopping' } });
  const feedback = away ? home.feedback ?? AWAY_TEXT : homeFeedbackText(home, props.care);
  /** 泡泡會蓋到回饋文字與選單，那時先不顯示。 */
  const roamHint = overlay?.hint === true && !away && items.some(item => item.id === 'door' && !item.disabled) && toolbarTop > 0 && !prompt && !menuOpen && !statusOpen && feedback === null;
  /** 選單指向工具列的圖示，或房間裡的碗與貓砂盆。 */
  const toolbarAnchor = (id: HomeToolbarItemId) => ({ x: stageLeft + toolbarItemCenter(items.findIndex(item => item.id === id), items.length, stage.width), top: toolbarTop });
  const roomAnchor = (rect: Parameters<typeof toStageRect>[0]) => {
    const { left, top, width } = toStageRect(rect, stage.width);
    return { x: stageLeft + left + width / 2, top };
  };
  const bowlAnchor = (bowl: BowlKind) => (bowlFromToolbar ? toolbarAnchor(bowl) : roomAnchor(BOWL_TAP_RECTS[bowl === 'food' ? 'food_bowl' : 'water_bowl']));
  /** 工具列的水與食物：和點房間裡的碗一樣打開選單。 */
  const openToolbarBowl = (bowl: BowlKind) => () => {
    setStatusOpen(false);
    setBowlFromToolbar(true);
    props.onBowl(bowl);
  };
  const openToy = (): void => {
    setStatusOpen(false);
    setMenu('toy');
  };
  return (
    <HomeStatusFrame {...status}>
      <View onLayout={e => setContentWidth(e.nativeEvent.layout.width)}>
        {/* 不可省略 collapsable：切換報讀屬性時原生會增減這一層，貓的畫面會重新掛載而閃掉。 */}
        <View collapsable={false} importantForAccessibility={menuOpen ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={menuOpen}>
          <StageBox view={props.kitten} bodyLevel={props.bodyLevel} stageRef={props.stageRef} catPosition={props.catPosition} snapshot={props.snapshot} onState={props.onState} onStageRect={props.onStageRect} onSideReady={props.onSideReady} onPress={homeStageTapDisabled(props.futureLocked === true) ? undefined : props.onPet} onFloor={locked ? undefined : props.onFloor} home={home} away={away}
            drag={homeStageTapDisabled(props.futureLocked === true) ? undefined : drag}
            care={props.care} onBowl={locked ? undefined : bowl => { setBowlFromToolbar(false); props.onBowl(bowl); }} onLitterBox={locked ? undefined : props.onLitterBox} onPlay={locked ? undefined : () => props.onPlay('yarn')} door={door} />
          <Text style={s.feedback} testID="home-feedback" accessibilityLiveRegion="polite">
            {feedback ?? ' '}
          </Text>
          <HomeToolbar items={items} width={stage.width} openMenu={menu === 'toy' ? 'toy' : bowlFromToolbar ? openBowl?.bowl ?? null : null} onLayout={e => setToolbarTop(e.nativeEvent.layout.y)}
            onPress={{ water: openToolbarBowl('water'), food: openToolbarBowl('food'), toy: openToy, door: () => (away ? overlay?.onStop() : overlay?.onStart()) }} />
          {away && overlay?.state.notificationDenied ? <Text style={ui.secondary} testID="overlay-notification-denied">通知未授權，請回 App 點「叫牠回家」</Text> : null}
          {props.notice ? <ErrorBox message={props.notice} testID="home-notice" /> : null}
          {overlay?.state.permissionRequired ? (
            <View testID="overlay-permission-hint">
              <Text style={ui.secondary}>放養需要開啟「顯示在其他應用程式上層」權限，開啟後回到 App 即可再試一次。</Text>
              <Button label="前往系統設定" testID="btn-overlay-settings" variant="secondary" onPress={overlay.onOpenSettings} style={s.actionBtn} />
            </View>
          ) : null}
          {overlay?.state.error ? <ErrorBox message={overlay.state.error} testID="overlay-error" /> : null}
        </View>
        {prompt ? (
          <View style={s.doorPrompt} testID="door-prompt" accessibilityLiveRegion="polite">
            <Text style={s.feedback}>{prompt.step === 'ASK' ? DOOR_PROMPT_TEXT : '打開家門需要開啟「顯示在其他應用程式上層」權限。'}</Text>
            {prompt.step === 'ASK'
              ? <Button label={DOOR_PROMPT_OPEN} testID="btn-door-prompt-open" onPress={prompt.onOpen} />
              : <Button label="前往系統設定" testID="btn-door-prompt-settings" onPress={prompt.onOpenSettings} />}
            <Button label={DOOR_PROMPT_LATER} testID="btn-door-prompt-later" variant="secondary" onPress={prompt.onLater} style={s.actionBtn} />
          </View>
        ) : null}
        {roamHint ? <RoamBubble anchor={toolbarAnchor('door')} containerWidth={contentWidth} onPress={() => overlay?.onStart()} /> : null}
        {menuOpen ? <MenuBackdrop onClose={closeMenus} /> : null}
        {menu === 'toy' ? <ToyMenu onReveal={props.onMenuLayout} toy={props.toy} anchor={toolbarAnchor('toy')} containerWidth={contentWidth} onSelect={toy => { setMenu(null); props.onPlay(toy); }} /> : null}
        {menu === 'settings' ? (
          <SettingsPanel style={{ top: 0, right: 0, width: Math.min(320, contentWidth), maxHeight: stage.height }}>
            {props.audioSwitches}
            {/* 預覽的格線與權限提示都在面板後面，按了先收合。 */}
            {overlay ? <GridControls overlay={{ ...overlay, onPreviewGrid: () => { setMenu(null); overlay.onPreviewGrid(); } }} /> : null}
            <Button label={HOME_GUIDE_LABELS.title} testID="btn-guide" variant="secondary" onPress={() => { setMenu(null); props.onGuide(); }} />
            <Button label={HOME_RESET_LABEL} testID="btn-reset" variant="secondary" onPress={() => { setMenu(null); props.onReset(); }} />
          </SettingsPanel>
        ) : null}
        {props.care !== null && openBowl !== undefined ? <BowlPopup onReveal={props.onMenuLayout} care={props.care} open={openBowl} anchor={bowlAnchor(openBowl.bowl)} containerWidth={contentWidth} onButton={props.onBowlButton} /> : null}
        {props.care !== null && litterBoxOpen ? <LitterBoxPopup scooping={home.scooping !== undefined} onReveal={props.onMenuLayout} anchor={roomAnchor({ ...LITTER_BOX_CUE_RECT, top: LITTER_BOX_CUE_RECT.top + LITTER_BOX_CUE_RECT.height })} containerWidth={contentWidth} onButton={props.onLitterBoxButton} /> : null}
      </View>
    </HomeStatusFrame>
  );
}

/** 放養中沒有其他回饋時顯示（#421）。 */
const AWAY_TEXT = '牠在手機桌面玩';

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
  /** 按下放養圖示或泡泡。 */
  onStart: () => void;
  /** 第一次放養前，圖示上方的小泡泡。 */
  hint?: boolean;
  onStop: () => void;
  onOpenSettings: () => void;
  onGridPreset: (preset: PerchGridPresetId) => void;
  onPreviewGrid: () => void;
}

const s = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  layer: { position: 'absolute' },
  hidden: { opacity: 0 },
  stillCat: { width: '100%', height: '100%' },
  nightTint: { tintColor: HOME_NIGHT_TINT.color, opacity: HOME_NIGHT_TINT.opacity },
  alertCue: { borderRadius: 999, borderWidth: 2, borderColor: ALERT_CUE_COLORS.ring, backgroundColor: ALERT_CUE_COLORS.fill, alignItems: 'center', justifyContent: 'center' },
  alertCueBar: { width: '16%', height: '38%', borderRadius: 999, backgroundColor: ALERT_CUE_COLORS.mark },
  alertCueDot: { width: '17%', aspectRatio: 1, marginTop: '9%', borderRadius: 999, backgroundColor: ALERT_CUE_COLORS.mark },
  cueImage: { width: '100%', height: '100%' },
  stage: { alignSelf: 'center', backgroundColor: COLORS.card, borderRadius: 14, overflow: 'hidden' },
  feedback: { fontSize: 16, color: COLORS.text, minHeight: 28, marginVertical: 6, textAlign: 'center' },
  actionBtn: { marginRight: 8, marginTop: 6 },
  doorPrompt: { position: 'absolute', top: 56, left: 16, right: 16, padding: 12, borderRadius: 14, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.coral, elevation: 6 },
});
