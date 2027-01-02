/**
 * 各畫面（只負責顯示與點擊；流程狀態由 App 透過 `@shinuan/adoption-flow` 派發）。
 * 不 import `@shinuan/cat-rive-web`／`@rive-app/webgl2`（Q3 規則①）；Rive 一律經由 `RiveStage`。
 */
import { Fragment, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode, type RefObject } from 'react';
import type { KittenView } from '@shinuan/adoption-flow';
import type { TouchRegion } from '@shinuan/cat-rive-bridge';
import type { BodyLevel } from '../compositing/kitten-compositor';
import {
  BALL_ROLL,
  BALL_TAP_RECT,
  BOWL_KIND,
  BOWL_TAP_RECTS,
  HOME_A11Y_LABELS,
  HOME_GUIDE_LABELS,
  HOME_RESET_LABEL,
  HOME_BACKGROUND_RECT,
  HOME_BALLS,
  HOME_BOWLS,
  HOME_FURNITURE,
  HOME_NIGHT_TINT,
  HOME_ROOM_SIZE,
  HOME_ROOM_VIEW,
  HOME_SHADOW_LAYERS,
  HOME_TOYS,
  SCOOP_SWING,
  SCOOP_SWING_MS,
  LITTER_BOX_CLEAN_LABEL,
  LITTER_BOX_CUE_RECT,
  ALERT_CUE_COLORS,
  ALERT_CUE_RECTS,
  type AlertCueId,
  LITTER_BOX_LEVELS,
  LITTER_BOX_SPRITE,
  LITTER_BOX_TAP_RECT,
  CUE_MAX_OFFSET,
  toRoomPoint,
  HOME_STAGE_MAX_WIDTH,
  PLAY_MS,
  WAND_SWING,
  ballRollDegrees,
  bowlAlertRect,
  bowlStaleImage,
  bowlStaleImages,
  foodSmell,
  SMELL_RECT,
  type BowlStaleImageId,
  bowlA11yLabel,
  bowlMenu,
  homeAlerts,
  shownLitterBox,
  litterBoxA11yLabel,
  bowlPanel,
  catRegionAt,
  catRoomRect,
  cueEarLift,
  cueRoomRect,
  furnitureImageRect,
  homeBowls,
  homeCueIcon,
  homeFeedbackText,
  homeStageTapDisabled,
  homeToolbarItems,
  homeWandPlacement,
  isBallLooping,
  isBallRolling,
  isOpenFloor,
  movingToy,
  onDragStart,
  propShadowLayers,
  toStagePercent,
  visiblePropImage,
  type BowlButtonId,
  type BowlKind,
  type CatPosition,
  type HomeBowlId,
  type HomeCareView,
  type HomeDragTarget,
  type HomeFurnitureId,
  type HomeIconId,
  type HomeProp,
  type HomePropImageId,
  type HomeState,
  type HomeToolbarItemId,
  type HomeToyId,
  type LitterBoxButtonId,
  type LitterBoxLevel,
  type NeedsAndCoins,
  type RoomRect,
  type ShadowLayer,
} from '@shinuan/pet-session';
import homeBgDayUrl from '../../../../assets/scene/backgrounds/room_bg__warm_day_empty.png?url';
import homeBgNightUrl from '../../../../assets/scene/backgrounds/room_bg__cozy_night_empty.png?url';
import curtain from '../../../../assets/scene/furniture/furn_curtain_linen.png?url';
import shelf from '../../../../assets/scene/furniture/furn_shelf_wood.png?url';
import plant from '../../../../assets/scene/furniture/furn_plant_potted.png?url';
import cushion from '../../../../assets/scene/furniture/furn_cushion_cream.png?url';
import rug from '../../../../assets/scene/furniture/furn_rug_woven.png?url';
import water_bowl__empty from '../../../../assets/scene/furniture/furn_water_bowl__empty.png?url';
import water_bowl__half from '../../../../assets/scene/furniture/furn_water_bowl__half.png?url';
import water_bowl__full from '../../../../assets/scene/furniture/furn_water_bowl__full.png?url';
import food_bowl__empty from '../../../../assets/scene/furniture/furn_food_bowl__empty.png?url';
import food_bowl__half from '../../../../assets/scene/furniture/furn_food_bowl__half.png?url';
import food_bowl__full from '../../../../assets/scene/furniture/furn_food_bowl__full.png?url';
import water_bowl__half_dull from '../../../../assets/scene/furniture/furn_water_bowl__half_dull.png?url';
import water_bowl__half_spoiled from '../../../../assets/scene/furniture/furn_water_bowl__half_spoiled.png?url';
import water_bowl__full_dull from '../../../../assets/scene/furniture/furn_water_bowl__full_dull.png?url';
import water_bowl__full_spoiled from '../../../../assets/scene/furniture/furn_water_bowl__full_spoiled.png?url';
import food_bowl__half_dull from '../../../../assets/scene/furniture/furn_food_bowl__half_dull.png?url';
import food_bowl__half_spoiled from '../../../../assets/scene/furniture/furn_food_bowl__half_spoiled.png?url';
import food_bowl__full_dull from '../../../../assets/scene/furniture/furn_food_bowl__full_dull.png?url';
import food_bowl__full_spoiled from '../../../../assets/scene/furniture/furn_food_bowl__full_spoiled.png?url';
import litter_box__clean from '../../../../assets/scene/furniture/furn_litter_box__clean.png?url';
import litter_box__pee from '../../../../assets/scene/furniture/furn_litter_box__pee.png?url';
import litter_box__poop from '../../../../assets/scene/furniture/furn_litter_box__poop.png?url';
import litter_box__both from '../../../../assets/scene/furniture/furn_litter_box__both.png?url';
import toy_ball_yarn from '../../../../assets/scene/furniture/furn_toy_ball_yarn.png?url';
import feather_wand from '../../../../assets/scene/props/prop_feather_wand.png?url';
import scoop from '../../../../assets/scene/props/prop_litter_scoop.png?url';
import kibble_pour from '../../../../assets/scene/props/prop_kibble_pour.png?url';
import water_pour from '../../../../assets/scene/props/prop_water_pour.png?url';
import icon_angry from '../../../../assets/scene/status-icons/icon_angry.png?url';
import icon_ball from '../../../../assets/scene/status-icons/icon_ball.png?url';
import icon_fish from '../../../../assets/scene/status-icons/icon_fish.png?url';
import icon_heart from '../../../../assets/scene/status-icons/icon_heart.png?url';
import icon_hospital from '../../../../assets/scene/status-icons/icon_hospital.png?url';
import icon_sleep_zzz from '../../../../assets/scene/status-icons/icon_sleep_zzz.png?url';
import icon_sweat from '../../../../assets/scene/status-icons/icon_sweat.png?url';
import icon_water from '../../../../assets/scene/status-icons/icon_water.png?url';
import { Button, ErrorBanner } from '../components/ui';
import { FoodSmell } from './food-smell';
import { HomeIconButton, HomeMenu, HomeSettingsButton } from './home-menu';
import { HomeStatusBar } from './home-status-bar';
import { useLocalNight } from '../platform/local-night';
import { attachCatDrag, type CatDragOptions } from '../platform/cat-drag';
import { RiveStage, type HomeStageHandle } from '../rive-stage/RiveStage';
import { BODY_LAYOUT_OFFSETS, resolveBodyVariant } from '../view-model/snapshot-layout';
import { pairClass } from '../view-model/ui-tokens';

// ---------------------------------------------------------------------------
// 佔位頁
// ---------------------------------------------------------------------------

export function PlaceholderScreen({ name, testId }: { name: string; testId: string }): React.JSX.Element {
  return (
    <section className="screen" data-testid={testId}>
      <div className={`card placeholder-card ${pairClass('card.text')}`}>
        <p className="heading">{name}（佔位頁）</p>
        <p className={pairClass('card.textSecondary')}>本頁尚未開放，將於後續任務實作。</p>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------------

const FURNITURE_URLS: Readonly<Record<HomeFurnitureId, string>> = { curtain, shelf, plant, cushion, rug };
const PROP_URLS: Readonly<Record<HomePropImageId, string>> = {
  water_bowl__empty, water_bowl__half, water_bowl__full,
  food_bowl__empty, food_bowl__half, food_bowl__full,
  toy_ball_yarn,
};
const STALE_URLS: Readonly<Record<BowlStaleImageId, string>> = {
  water_bowl__half_dull, water_bowl__half_spoiled, water_bowl__full_dull, water_bowl__full_spoiled,
  food_bowl__half_dull, food_bowl__half_spoiled, food_bowl__full_dull, food_bowl__full_spoiled,
};
const LITTER_BOX_URLS: Readonly<Record<LitterBoxLevel, string>> = {
  clean: litter_box__clean, pee: litter_box__pee, poop: litter_box__poop, both: litter_box__both,
};
const ICON_URLS: Readonly<Record<NonNullable<ReturnType<typeof homeCueIcon>>, string>> = {
  angry: icon_angry, ball: icon_ball, fish: icon_fish, heart: icon_heart,
  hospital: icon_hospital, sleep_zzz: icon_sleep_zzz, sweat: icon_sweat, water: icon_water,
};
/** 工具列與選單的圖示；網頁沒有貓門與小房子。 */
export const HOME_ICON_URLS: Readonly<Partial<Record<HomeIconId, string>>> = {
  water: water_bowl__full, food: food_bowl__full, yarn: toy_ball_yarn, wand: feather_wand,
  pour_water: water_pour, pour_food: kibble_pour, scoop,
};
const ROOM_STYLE: CSSProperties = {
  maxWidth: HOME_STAGE_MAX_WIDTH,
  aspectRatio: `${HOME_ROOM_SIZE.width} / ${HOME_ROOM_VIEW.bottom - HOME_ROOM_VIEW.top}`,
};

/** 房間座標 → 舞台內的百分比定位。 */
function at(rect: RoomRect): CSSProperties {
  const { left, top, width, height } = toStagePercent(rect);
  return { left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` };
}

/** 晚上疊在家具或道具上的同圖剪影。 */
function NightTint({ rect, url }: { rect: RoomRect; url: string }): React.JSX.Element {
  return (
    <div
      className="home-layer home-night-tint"
      aria-hidden="true"
      style={{ ...at(rect), backgroundColor: HOME_NIGHT_TINT.color, opacity: HOME_NIGHT_TINT.opacity, maskImage: `url("${url}")` }}
    />
  );
}

/** 跟著貓移動的一層；直接改樣式，走動時不重繪整個首頁。`grounded` 的內容在貓離地時隱藏；`cueEars` 讓提示圖避開耳尖。 */
function CatLayer({ position, maxOffset, grounded, cueEars, children }: { position: CatPosition; maxOffset?: number; grounded?: boolean; cueEars?: string; children: ReactNode }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => position.subscribe(({ x, y, airborne }) => {
    if (box.current === null) return;
    const earLift = cueEars === undefined ? 0 : cueEarLift(cueEars, x) * 100;
    box.current.style.transform = `translate(${Math.min(x, maxOffset ?? x) * 100}%, ${y * 100}%) translateY(${-earLift}%)`;
    if (grounded === true) box.current.style.opacity = airborne ? '0' : '1';
  }), [position, maxOffset, grounded, cueEars]);
  return <div ref={box} className="home-cat-layer">{children}</div>;
}

function Shadow({ layer }: { layer: ShadowLayer }): React.JSX.Element {
  return <div className="home-layer home-shadow" aria-hidden="true" style={{ ...at(layer.rect), backgroundColor: layer.color }} />;
}

/** 毛線球：影子跟著左右移動，球身另外旋轉。滾動路線由共用的 `BALL_ROLL` 決定，`run` 改變時從頭滾；`loop` 時重複滾到停止。 */
function YarnBall({ prop, rolling, loop, run, night }: { prop: HomeProp; rolling: boolean; loop: boolean; run: number; night: boolean }): React.JSX.Element {
  const box = useRef<HTMLDivElement>(null);
  const ball = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!rolling || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timing = { duration: PLAY_MS, easing: 'linear', iterations: loop ? Infinity : 1 };
    const runs = [
      box.current?.animate(BALL_ROLL.map(({ at: offset, dx }) => ({ offset, easing: 'ease-in-out', transform: `translateX(${(dx / HOME_ROOM_SIZE.width) * 100}%)` })), timing),
      ball.current?.animate(BALL_ROLL.map(({ at: offset, dx }) => ({ offset, easing: 'ease-in-out', transform: `rotate(${ballRollDegrees(dx)}deg)` })), timing),
    ];
    return () => runs.forEach((run) => run?.cancel());
  }, [rolling, loop, run]);
  const rect = furnitureImageRect(prop);
  return (
    <div ref={box} className="home-layer home-ball" data-testid="home-prop-toy_ball_yarn" data-image="toy_ball_yarn">
      {propShadowLayers(prop).map((layer, i) => <Shadow key={i} layer={layer} />)}
      <img ref={ball} className="home-layer" style={at(rect)} src={toy_ball_yarn} alt="" aria-hidden="true" />
      {night && <NightTint rect={rect} url={toy_ball_yarn} />}
    </div>
  );
}

/** 逗貓棒：跟著貓移動，以握把為軸搖動；貓太靠左時改到右側並左右翻轉。 */
function FeatherWand({ position }: { position: CatPosition }): React.JSX.Element {
  const wand = useRef<HTMLImageElement>(null);
  const [catX, setCatX] = useState(() => position.get().x);
  useEffect(() => position.subscribe(({ x }) => setCatX(x)), [position]);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const run = wand.current?.animate(WAND_SWING.map(({ at: offset, deg }) => ({ offset, easing: 'ease-in-out', transform: `rotate(${deg}deg)` })), { duration: PLAY_MS, easing: 'linear' });
    return () => run?.cancel();
  }, []);
  const { rect, mirrored } = homeWandPlacement(catX);
  return (
    <div className="home-layer" style={{ ...at(rect), transform: mirrored ? 'scaleX(-1)' : undefined }} data-testid="home-wand">
      <img ref={wand} className="home-wand" src={feather_wand} alt="" aria-hidden="true" />
    </div>
  );
}

interface HomeScreenProps {
  readonly name: string;
  readonly kitten: KittenView;
  /** 體型等級；只改變畫面。 */
  readonly bodyLevel: BodyLevel;
  readonly home: HomeState;
  /** 需求與積分；尚無 GameState 時為 null。 */
  readonly needs: NeedsAndCoins | null;
  /** 貓碗、食性與連續照顧（#350）；尚無 GameState 時為 null。 */
  readonly care: HomeCareView | null;
  /** 狀態面板底部的日記入口。 */
  readonly diary: ReactNode;
  /** 齒輪選單的聲音開關。 */
  readonly audioSwitches: ReactNode;
  readonly onBowl: (bowl: BowlKind) => void;
  readonly onBowlButton: (button: BowlButtonId) => void;
  readonly onLitterBox: () => void;
  readonly onLitterBoxButton: (button: LitterBoxButtonId) => void;
  readonly notice: string | null;
  /** 存檔版本較新：互動全部停用。 */
  readonly futureLocked: boolean;
  readonly stageRef: RefObject<HomeStageHandle | null>;
  readonly catPosition: CatPosition;
  readonly drag: HomeDragTarget;
  readonly onStageReady: () => void;
  readonly onStageSettled: (settled: boolean) => void;
  readonly onSideReady: (ready: boolean) => void;
  readonly onPet: (region?: TouchRegion) => void;
  /** 點地板空白處；參數為房間座標（寬 768）。 */
  readonly onFloor: (roomX: number) => void;
  /** 目前選到的玩具；不寫入存檔。 */
  readonly toy: HomeToyId;
  readonly onPlay: (toy: HomeToyId) => void;
  /** 齒輪選單的「新手引導」。 */
  readonly onGuide: () => void;
  /** 齒輪選單的「重置」；由 App 先跳確認。 */
  readonly onReset: () => void;
  readonly onShop: () => void;
  readonly onSettings: () => void;
}

/** 點房間裡的碗，或工具列的水、食物跳出的選單；要倒掉仍新鮮的背包食物時改為文字確認。 */
function BowlPopup({ care, open, anchor, onButton }: { care: HomeCareView; open: NonNullable<HomeState['bowlPanel']>; anchor: RefObject<HTMLElement | null>; onButton: (button: BowlButtonId) => void }): React.JSX.Element {
  const close = (): void => onButton('close');
  if (open.confirm === null) {
    const menu = bowlMenu(care, open.bowl);
    return (
      <HomeMenu label={menu.label} anchor={anchor} onClose={close} testId="bowl-panel" bare>
        <div className="home-menu-items">
          {menu.items.map((item) => (
            <HomeIconButton key={item.id} label={item.label} icon={HOME_ICON_URLS[item.icon]} accent onClick={() => onButton(item.id)} testId={`btn-bowl-${item.id}`} />
          ))}
        </div>
      </HomeMenu>
    );
  }
  const panel = bowlPanel(care, open.bowl, open.confirm);
  return (
    <HomeMenu label="貓碗" anchor={anchor} onClose={close} testId="bowl-panel">
      <p className="home-bowl-title">
        {panel.dot !== null && <span className="home-bowl-dot" aria-hidden="true" style={{ backgroundColor: panel.dot }} />}
        {panel.title}
      </p>
      <p className={pairClass('card.textSecondary')}>{panel.detail}</p>
      <div className="nav-row">
        {panel.buttons.map((b) => (
          <Button key={b.id} kind="secondary" onClick={() => onButton(b.id)} testId={`btn-bowl-${b.id}`}>
            {b.label}
          </Button>
        ))}
      </div>
    </HomeMenu>
  );
}

/** 空碗與髒貓砂盆上方的驚嘆號；點擊由各自的按鈕接收。 */
function AlertCue({ id, rect = ALERT_CUE_RECTS[id] }: { id: AlertCueId; rect?: RoomRect }): React.JSX.Element {
  return (
    <svg className="home-layer" style={at(rect)} viewBox="0 0 40 40" aria-hidden="true" data-testid={`alert-cue-${id}`}>
      <circle cx="20" cy="20" r="18.5" fill={ALERT_CUE_COLORS.fill} stroke={ALERT_CUE_COLORS.ring} strokeWidth="3" />
      <rect x="17" y="9" width="6" height="14" rx="3" fill={ALERT_CUE_COLORS.mark} />
      <circle cx="20" cy="28.5" r="3.2" fill={ALERT_CUE_COLORS.mark} />
    </svg>
  );
}

/** 點貓砂盆跳出的選單：只有清理用的貓砂鏟，取代盆上方的提示符號；清理時左右擺動。 */
function LitterBoxPopup({ anchor, scooping, onButton }: { anchor: RefObject<HTMLElement | null>; scooping: boolean; onButton: (button: LitterBoxButtonId) => void }): React.JSX.Element {
  const image = useRef<HTMLImageElement>(null);
  useEffect(() => {
    if (!scooping) return undefined;
    const run = image.current?.animate(SCOOP_SWING.map(({ at: offset, deg }) => ({ offset, easing: 'ease-in-out', transform: `rotate(${deg}deg)` })), { duration: SCOOP_SWING_MS, easing: 'linear' });
    return () => run?.cancel();
  }, [scooping]);
  return (
    <HomeMenu label="貓砂盆" anchor={anchor} onClose={() => onButton('close')} testId="litter-box-panel" bare inPlace>
      <div className="home-menu-items">
        <HomeIconButton imageRef={image} label={LITTER_BOX_CLEAN_LABEL} icon={HOME_ICON_URLS.scoop} accent onClick={() => onButton('clean')} testId="btn-litter-box-clean" />
      </div>
    </HomeMenu>
  );
}

export function HomeScreen(props: HomeScreenProps): React.JSX.Element {
  const { name, kitten, home, needs, care, notice, onShop, onSettings } = props;
  const night = useLocalNight();
  const cueId = homeCueIcon(home);
  const bowlLevels = homeBowls(care);
  const openBowl = home.bowlPanel;
  const alerts = homeAlerts(care, home);
  const litterLevel = shownLitterBox(care, home).level;
  const litterRect = furnitureImageRect(LITTER_BOX_SPRITE);
  const locked = homeStageTapDisabled(props.futureLocked);
  const wandMoving = movingToy(home) === 'wand';
  const [toyMenuOpen, setToyMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  /** 從工具列打開的貓碗選單，放在工具列按鈕上方。 */
  const [bowlFromToolbar, setBowlFromToolbar] = useState(false);
  const settingsButton = useRef<HTMLButtonElement>(null);
  const toyButton = useRef<HTMLButtonElement>(null);
  const waterButton = useRef<HTMLButtonElement>(null);
  const foodButton = useRef<HTMLButtonElement>(null);
  const waterBowl = useRef<HTMLButtonElement>(null);
  const foodBowl = useRef<HTMLButtonElement>(null);
  /** 貓砂盆提示符號的位置；「清理」就放在這裡。 */
  const litterCue = useRef<HTMLSpanElement>(null);
  const bowlRefs = { water: waterBowl, food: foodBowl };
  const toolbarRefs = { water: waterButton, food: foodButton, toy: toyButton, door: undefined };
  const toolbarBowl = (bowl: BowlKind) => (): void => {
    setBowlFromToolbar(true);
    props.onBowl(bowl);
  };
  const toolbarExpanded = (id: HomeToolbarItemId): boolean => (id === 'toy' ? toyMenuOpen : bowlFromToolbar && openBowl?.bowl === id);
  const toolbarActions: Readonly<Record<HomeToolbarItemId, (() => void) | undefined>> = {
    water: toolbarBowl('water'), food: toolbarBowl('food'), toy: () => setToyMenuOpen(true), door: undefined,
  };
  const touchPose = {
    offsets: BODY_LAYOUT_OFFSETS[resolveBodyVariant(kitten.kitten.genetics.appearance)],
    coreAnimIndex: home.pose?.rive.coreAnimIndex ?? home.coreAnimIndex,
    localMotionIndex: home.pose?.rive.localMotionIndex,
    tail: kitten.kitten.genetics.appearance.tail,
    /** 以畫面上實際的體型為準：換圖期間與換圖失敗時仍是舊等級。 */
    get bodyLevel() {
      return props.stageRef.current?.bodyLevel ?? props.bodyLevel;
    },
    /** 按下當下才讀：生命動畫甩尾不經過 React 狀態。 */
    get tailStateIndex() {
      return props.stageRef.current?.tailStateIndex;
    },
  };
  const [statusOpen, setStatusOpen] = useState(false);
  // #333：拖曳貓；拖起貓就收合狀態面板，貓才不會被蓋住。監聽只掛一次，每次按下時讀最新的狀態。
  const stageBox = useRef<HTMLDivElement>(null);
  const gesture = useRef<CatDragOptions>({ drag: undefined, onCat: () => false });
  gesture.current = { drag: homeStageTapDisabled(props.futureLocked) ? undefined : onDragStart(props.drag, () => setStatusOpen(false)), onCat: (u, v) => catRegionAt(toRoomPoint(u, v), props.catPosition.get(), touchPose) !== null };
  useEffect(() => (stageBox.current === null ? undefined : attachCatDrag(stageBox.current, window, () => gesture.current)), []);
  /** 貓走到貓碗或貓砂盆前面時，點到貓算摸貓；鍵盤操作（detail 為 0）一律開啟選單。 */
  const tapProp = (event: MouseEvent<HTMLElement>, open: () => void): void => {
    const stage = event.currentTarget.parentElement?.getBoundingClientRect();
    const region = event.detail === 0 || stage === undefined ? null : catRegionAt(
      toRoomPoint((event.clientX - stage.left) / stage.width, (event.clientY - stage.top) / stage.height), props.catPosition.get(), touchPose);
    if (region !== null) return props.onPet(region);
    open();
  };
  /** 點地板空白處；貓的方形畫布裡沒有貓的地方也算。 */
  const tapFloor = (event: MouseEvent<HTMLElement>): void => {
    if (locked || (event.target as Element).closest('button') !== null) return;
    const stage = event.currentTarget.getBoundingClientRect();
    const point = toRoomPoint((event.clientX - stage.left) / stage.width, (event.clientY - stage.top) / stage.height);
    if (isOpenFloor(point) && catRegionAt(point, props.catPosition.get(), touchPose) === null) props.onFloor(point.x);
  };
  const openRoomBowl = (bowl: BowlKind) => (): void => {
    setBowlFromToolbar(false);
    props.onBowl(bowl);
  };
  return (
    <section className="screen home home-room" data-testid="screen-home">
      <HomeStatusBar name={name} needs={needs} care={care} diary={props.diary} open={statusOpen} onToggle={() => setStatusOpen((v) => !v)}
        settings={<HomeSettingsButton ref={settingsButton} expanded={settingsOpen} onClick={() => { setStatusOpen(false); setSettingsOpen(true); }} />} />
      <div ref={stageBox} className="home-stage" style={ROOM_STYLE} onClick={tapFloor} data-testid="home-stage">
        {/* 日夜兩張都先載入、只切換顯示，換圖時才不會閃一下空白。 */}
        {[homeBgDayUrl, homeBgNightUrl].map((url) => {
          const shown = (url === homeBgNightUrl) === night;
          return <img key={url} className="home-layer" style={{ ...at(HOME_BACKGROUND_RECT), opacity: shown ? 1 : 0 }} src={url} alt="" aria-hidden="true" data-testid={shown ? 'home-bg' : undefined} />;
        })}
        {HOME_FURNITURE.map((f) => {
          const rect = furnitureImageRect(f);
          return (
            <Fragment key={f.id}>
              <img className="home-layer" style={at(rect)} src={FURNITURE_URLS[f.id]} alt="" aria-hidden="true" data-testid={`home-furniture-${f.id}`} />
              {night && <NightTint rect={rect} url={FURNITURE_URLS[f.id]} />}
            </Fragment>
          );
        })}
        {HOME_BOWLS.flatMap((p) => propShadowLayers(p).map((layer, i) => <Shadow key={`${p.id}-${i}`} layer={layer} />))}
        {HOME_BOWLS.map((p) => {
          const rect = furnitureImageRect(p);
          const visible = visiblePropImage(p.id, bowlLevels);
          const freshness = care === null ? null : care.bowls[BOWL_KIND[p.id]].freshness;
          const stale = bowlStaleImage(p.id, bowlLevels[p.id], care?.bowls[BOWL_KIND[p.id]]);
          const smell = p.id === 'food_bowl' ? foodSmell(care) : null;
          return (
            <div key={p.id} data-testid={`home-prop-${p.id}`} data-image={visible} data-freshness={freshness ?? undefined}>
              {/* 各狀態圖先全部載入、只切換顯示，換圖時才不會閃一下空白。 */}
              {p.images.map((image) => (
                <img key={image} className="home-layer" style={{ ...at(rect), opacity: image === visible ? 1 : 0 }} src={PROP_URLS[image]} alt="" aria-hidden="true" />
              ))}
              {bowlStaleImages(p.id).map((image) => (
                <img key={image} className="home-layer" style={{ ...at(rect), opacity: image === stale ? 1 : 0 }} src={STALE_URLS[image]} alt="" aria-hidden="true"
                  data-testid={image === stale ? `bowl-stale-${p.id}` : undefined} data-stale={image === stale ? image.slice(image.lastIndexOf('_') + 1) : undefined} />
              ))}
              {night && <NightTint rect={rect} url={PROP_URLS[visible]} />}
              {smell !== null && <FoodSmell heavy={smell.heavy} style={at(SMELL_RECT)} />}
              {alerts[BOWL_KIND[p.id]] && <AlertCue id={p.id} rect={bowlAlertRect(p.id, care)} />}
            </div>
          );
        })}
        {propShadowLayers(LITTER_BOX_SPRITE).map((layer, i) => <Shadow key={i} layer={layer} />)}
        <div data-testid="home-litter-box" data-level={litterLevel}>
          {LITTER_BOX_LEVELS.map((level) => (
            <img key={level} className="home-layer" style={{ ...at(litterRect), opacity: level === litterLevel ? 1 : 0 }} src={LITTER_BOX_URLS[level]} alt="" aria-hidden="true" />
          ))}
          {night && <NightTint rect={litterRect} url={LITTER_BOX_URLS[litterLevel]} />}
        </div>
        {alerts.litterBox === 'alert' && <AlertCue id="litter_box" />}
        <CatLayer position={props.catPosition} grounded>
          {HOME_SHADOW_LAYERS.map((layer, i) => <Shadow key={i} layer={layer} />)}
        </CatLayer>
        <CatLayer position={props.catPosition}>
          <div className="home-cat" style={at(catRoomRect())} data-testid="home-cat">
            <RiveStage kitten={kitten} messageHost={stageBox} bodyLevel={props.bodyLevel} stageRef={props.stageRef} onReady={props.onStageReady} onSettled={props.onStageSettled} onSideReady={props.onSideReady} onStageTap={locked ? undefined : props.onPet} />
            {/* 給鍵盤與螢幕報讀摸貓；滑鼠與觸控仍直接點到貓。 */}
            <button type="button" className="home-cat-button" aria-label={HOME_A11Y_LABELS.cat} disabled={locked} onClick={() => props.onPet()} data-testid="btn-home-cat" />
          </div>
          {wandMoving && <FeatherWand key={home.toyRuns} position={props.catPosition} />}
        </CatLayer>
        {HOME_BALLS.map((p) => <YarnBall key={p.id} prop={p} rolling={isBallRolling(home)} loop={isBallLooping(home)} run={home.toyRuns ?? 0} night={night} />)}
        {care !== null && !locked && (Object.keys(BOWL_TAP_RECTS) as HomeBowlId[]).map((id) => (
          <button key={id} ref={bowlRefs[BOWL_KIND[id]]} type="button" className="home-prop-tap" style={at(BOWL_TAP_RECTS[id])} aria-label={bowlA11yLabel(care, BOWL_KIND[id])} aria-haspopup="dialog" aria-expanded={!bowlFromToolbar && openBowl?.bowl === BOWL_KIND[id]} onClick={(event) => tapProp(event, openRoomBowl(BOWL_KIND[id]))} data-testid={`btn-${id}`} />
        ))}
        {care !== null && !locked && (
          <button type="button" className="home-prop-tap" style={at(LITTER_BOX_TAP_RECT)} aria-label={litterBoxA11yLabel(care)} aria-haspopup="dialog" aria-expanded={home.litterBoxOpen === true} onClick={(event) => tapProp(event, props.onLitterBox)} data-testid="btn-litter-box" />
        )}
        {!locked && <button type="button" className="home-prop-tap" style={at(BALL_TAP_RECT)} aria-label="毛線球" onClick={() => props.onPlay('yarn')} data-testid="btn-toy_ball_yarn" />}
        <span ref={litterCue} className="home-layer" style={at(LITTER_BOX_CUE_RECT)} aria-hidden="true" />
        {alerts.litterBox === 'overdue' && <img className="home-cue" style={at(LITTER_BOX_CUE_RECT)} alt="" aria-hidden="true" src={icon_angry} data-testid="litter-box-cue" />}
        {cueId !== null && (
          <CatLayer position={props.catPosition} maxOffset={CUE_MAX_OFFSET} cueEars={kitten.kitten.genetics.appearance.ears}>
            <img className="home-cue" style={at(cueRoomRect(true))} alt="" aria-hidden="true" src={ICON_URLS[cueId]} />
          </CatLayer>
        )}
      </div>
      <div className="home-content">
        <div className="home-toolbar" role="group" aria-label="照護互動" data-testid="home-toolbar">
          {homeToolbarItems({ toy: props.toy, futureLocked: props.futureLocked, noBowls: care === null }).map((item) => (
            <HomeIconButton key={item.id} ref={toolbarRefs[item.id]} label={item.label} icon={HOME_ICON_URLS[item.icon]} disabled={item.disabled}
              expanded={toolbarExpanded(item.id)} onClick={toolbarActions[item.id]} testId={`btn-home-${item.id}`} />
          ))}
        </div>
        <p className={`home-hint ${pairClass('page.text')}`} role="status" data-testid="home-feedback">{homeFeedbackText(home, care)}</p>
        {notice !== null ? <ErrorBanner message={notice} testId="home-notice" /> : null}
        <nav className="nav-row" aria-label="其他頁面">
          <Button kind="secondary" onClick={onShop} testId="nav-shop">
            商店
          </Button>
          <Button kind="secondary" onClick={onSettings} testId="nav-settings">
            設定
          </Button>
        </nav>
      </div>
      {care !== null && openBowl !== undefined && (
        <BowlPopup key={`${openBowl.bowl}-${openBowl.confirm}`} care={care} open={openBowl} anchor={(bowlFromToolbar ? toolbarRefs : bowlRefs)[openBowl.bowl]} onButton={props.onBowlButton} />
      )}
      {care !== null && home.litterBoxOpen === true && <LitterBoxPopup anchor={litterCue} scooping={home.scooping !== undefined} onButton={props.onLitterBoxButton} />}
      {settingsOpen && (
        <HomeMenu label={HOME_A11Y_LABELS.settings} anchor={settingsButton} onClose={() => setSettingsOpen(false)} testId="home-settings-panel">
          <div className="home-settings-items">
            {props.audioSwitches}
            <Button kind="secondary" onClick={() => { setSettingsOpen(false); props.onGuide(); }} testId="btn-guide">
              {HOME_GUIDE_LABELS.title}
            </Button>
            <Button kind="secondary" onClick={() => { setSettingsOpen(false); props.onReset(); }} testId="btn-reset">
              {HOME_RESET_LABEL}
            </Button>
          </div>
        </HomeMenu>
      )}
      {toyMenuOpen && !locked && (
        <HomeMenu label="玩具" anchor={toyButton} onClose={() => setToyMenuOpen(false)} testId="toy-menu">
          <div className="home-menu-items">
            {HOME_TOYS.map((toy) => (
              <HomeIconButton key={toy.id} label={toy.label} icon={HOME_ICON_URLS[toy.id]} pressed={toy.id === props.toy} accent={toy.id === props.toy}
                onClick={() => { setToyMenuOpen(false); props.onPlay(toy.id); }} testId={`btn-toy-${toy.id}`} />
            ))}
          </div>
        </HomeMenu>
      )}
    </section>
  );
}
