/**
 * 首頁房間版面（#333、#350）：房間座標、家具、道具、貓、陰影與提示圖的唯一數值來源，手機與網頁共用。
 *
 * 房間座標為 768×1376，首頁只顯示 y 300～1371；換算到螢幕一律用 `toStageRect`（dp）或
 * `toStagePercent`（舞台百分比）。
 */

export interface RoomRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** 左、上、右、下；右與下為「最大不透明像素索引 + 1」。 */
export interface Edges {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export const HOME_ROOM_SIZE = Object.freeze({ width: 768, height: 1376 });
/** 首頁實際顯示的房間 y 範圍。 */
export const HOME_ROOM_VIEW = Object.freeze({ top: 300, bottom: 1371 });
export const HOME_STAGE_MAX_WIDTH = 480;

export const HOME_BACKGROUND_PATHS = Object.freeze({
  day: 'assets/scene/backgrounds/room_bg__warm_day_empty.png',
  night: 'assets/scene/backgrounds/room_bg__cozy_night_empty.png',
});
export const HOME_BACKGROUND_RECT: RoomRect = Object.freeze({ left: 0, top: 0, ...HOME_ROOM_SIZE });

export type HomeFurnitureId = 'curtain' | 'shelf' | 'plant' | 'cushion' | 'rug';

/** 圖檔尺寸、不透明範圍與在房間中的落點。 */
export interface RoomSprite {
  /** 圖檔尺寸（px）。 */
  readonly image: { readonly width: number; readonly height: number };
  /** 圖檔內的不透明範圍（px）。 */
  readonly opaque: Edges;
  /** 不透明部分在房間中的目標矩形。 */
  readonly target: Edges;
}

export interface HomeFurniture extends RoomSprite {
  readonly id: HomeFurnitureId;
  readonly path: string;
}

const edges = (left: number, top: number, right: number, bottom: number): Edges => Object.freeze({ left, top, right, bottom });

const furniture = (id: HomeFurnitureId, file: string, width: number, height: number, opaque: Edges, target: Edges): HomeFurniture =>
  Object.freeze({ id, path: `assets/scene/furniture/${file}`, image: Object.freeze({ width, height }), opaque, target });

/** 由後往前的繪製順序。 */
export const HOME_FURNITURE: readonly HomeFurniture[] = Object.freeze([
  furniture('curtain', 'furn_curtain_linen.png', 660, 1170, edges(4, 4, 656, 795), edges(2, 362, 414, 862)),
  furniture('shelf', 'furn_shelf_wood.png', 1480, 240, edges(4, 2, 1476, 238), edges(425, 640, 735, 690)),
  furniture('plant', 'furn_plant_potted.png', 480, 1120, edges(4, 284, 476, 1116), edges(-48, 853, 92, 1100)),
  furniture('rug', 'furn_rug_woven.png', 1280, 370, edges(181, 4, 1099, 366), edges(86, 1122, 682, 1357)),
  // 坐墊壓在地墊上，在貓砂盆前方（#416）。
  furniture('cushion', 'furn_cushion_cream.png', 1200, 400, edges(4, 32, 1196, 367), edges(477, 1152, 807, 1245)),
]);

/** 睡覺時疊在家具與道具上的同圖剪影。 */
export const HOME_NIGHT_TINT = Object.freeze({ color: '#00001A', opacity: 0.4 });

/** 整張家具或道具圖（含透明邊）在房間中的矩形：以目標寬度與左上角決定等比例縮放。 */
export function furnitureImageRect(f: RoomSprite): RoomRect {
  const k = (f.target.right - f.target.left) / (f.opaque.right - f.opaque.left);
  return {
    left: f.target.left - f.opaque.left * k,
    top: f.target.top - f.opaque.top * k,
    width: f.image.width * k,
    height: f.image.height * k,
  };
}

/** 貓的 Rive 正方形畫布（以 1024 畫布量測坐姿）與在房間中的落點。 */
export const HOME_CAT = Object.freeze({
  canvas: 1024,
  bodyLeft: 195,
  bodyRight: 825,
  feetY: 919,
  roomBodyWidth: 180,
  roomCenterX: 384,
  roomFeetY: 1255,
});

export function catRoomRect(): RoomRect {
  const { canvas, bodyLeft, bodyRight, feetY, roomBodyWidth, roomCenterX, roomFeetY } = HOME_CAT;
  const side = (roomBodyWidth * canvas) / (bodyRight - bodyLeft);
  const k = side / canvas;
  return {
    left: roomCenterX - ((bodyLeft + bodyRight) / 2) * k,
    top: roomFeetY - feetY * k,
    width: side,
    height: side,
  };
}

export interface ShadowLayer {
  /** 橢圓外框（房間座標）。 */
  readonly rect: RoomRect;
  readonly color: string;
}

const shadowLayer = (centerX: number, centerY: number, width: number, height: number, alpha: number): ShadowLayer =>
  Object.freeze({
    rect: Object.freeze({ left: centerX - width / 2, top: centerY - height / 2, width, height }),
    color: `rgba(70, 42, 24, ${alpha})`,
  });

const catShadow = (widthRatio: number, heightRatio: number, alpha: number): ShadowLayer =>
  shadowLayer(HOME_CAT.roomCenterX, 1251, 190 * widthRatio, 34 * heightRatio, alpha);

/** 貓的接觸陰影，由外（淡）到內（深）疊加。 */
export const HOME_SHADOW_LAYERS: readonly ShadowLayer[] = Object.freeze([
  catShadow(1, 1, 0.1),
  catShadow(0.86, 0.78, 0.12),
  catShadow(0.72, 0.55, 0.18),
]);

export type HomeBowlId = 'water_bowl' | 'food_bowl';
export type BowlLevel = 'empty' | 'half' | 'full';
export type HomePropId = HomeBowlId | 'toy_ball_yarn';
export type HomePropImageId = `${HomeBowlId}__${BowlLevel}` | 'toy_ball_yarn';
export type HomeBowlLevels = Readonly<Record<HomeBowlId, BowlLevel>>;

export interface HomeProp extends RoomSprite {
  readonly id: HomePropId;
  /** 此道具的全部狀態圖；尺寸與落點相同，切換時不會晃動。 */
  readonly images: readonly HomePropImageId[];
}

/** 碗的不透明範圍一律取空碗；飼料滿碗的飼料堆會高出上緣，不可拿來換算。 */
const bowl = (id: HomeBowlId, target: Edges): HomeProp =>
  Object.freeze({
    id,
    images: Object.freeze([`${id}__empty`, `${id}__half`, `${id}__full`] as const),
    image: Object.freeze({ width: 512, height: 320 }),
    opaque: edges(74, 21, 438, 307),
    target,
  });

/** 地上的道具：碗在貓後面；毛線球離畫面較近，畫在貓前面。 */
export const HOME_PROPS: readonly HomeProp[] = Object.freeze([
  bowl('water_bowl', edges(76, 1060, 153, 1121)),
  bowl('food_bowl', edges(162, 1060, 239, 1121)),
  Object.freeze({
    id: 'toy_ball_yarn',
    images: Object.freeze(['toy_ball_yarn'] as const),
    image: Object.freeze({ width: 512, height: 512 }),
    opaque: edges(42, 41, 469, 471),
    target: edges(146, 1238, 206, 1298),
  }),
]);

export function propImagePath(image: HomePropImageId): string {
  return `assets/scene/furniture/furn_${image}.png`;
}

/** 道具目前要顯示的狀態圖。 */
export function visiblePropImage(id: HomePropId, levels: HomeBowlLevels): HomePropImageId {
  return id === 'toy_ball_yarn' ? id : `${id}__${levels[id]}`;
}

/** 碗的點擊範圍：比碗大，手指才點得到；兩碗在中線相接。 */
export const BOWL_TAP_RECTS: Readonly<Record<HomeBowlId, RoomRect>> = Object.freeze({
  water_bowl: Object.freeze({ left: 48, top: 1036, width: 109.5, height: 108 }),
  food_bowl: Object.freeze({ left: 157.5, top: 1036, width: 109.5, height: 108 }),
});
/** 毛線球的點擊範圍：比球大，手指才點得到。 */
export const BALL_TAP_RECT: RoomRect = Object.freeze({ left: 120, top: 1212, width: 112, height: 112 });
/** 家門的點擊範圍，在右邊窗簾下方（#370、D-370-05）：比門高一點，手指才點得到。 */
export const HOME_DOOR_RECT: RoomRect = Object.freeze({ left: 296, top: 914, width: 104, height: 136 });
/** 家門關、開兩張圖共用的擺放：不透明範圍取兩張的聯集，門框才會重合；門底貼齊踢腳板。 */
export const HOME_DOOR_SPRITE: RoomSprite = Object.freeze({
  image: Object.freeze({ width: 840, height: 1100 }),
  opaque: edges(144, 243, 695, 861),
  target: edges(296, 933, 400, 1050),
});
export const HOME_DOOR_PATHS = Object.freeze({
  closed: 'assets/scene/furniture/furn_cat_door__closed.png',
  open: 'assets/scene/furniture/furn_cat_door__open.png',
});

/** 貓砂盆的內容；決定用哪張圖。 */
export type LitterBoxLevel = 'clean' | 'pee' | 'poop' | 'both';
/** 貓砂盆四張圖共用的擺放（#416）。 */
export const LITTER_BOX_SPRITE: RoomSprite = Object.freeze({
  image: Object.freeze({ width: 1200, height: 900 }),
  opaque: edges(96, 110, 1104, 796),
  target: edges(588, 985, 758, 1101),
});
export const LITTER_BOX_PATHS: Readonly<Record<LitterBoxLevel, string>> = Object.freeze({
  clean: 'assets/scene/furniture/furn_litter_box__clean.png',
  pee: 'assets/scene/furniture/furn_litter_box__pee.png',
  poop: 'assets/scene/furniture/furn_litter_box__poop.png',
  both: 'assets/scene/furniture/furn_litter_box__both.png',
});
export const LITTER_BOX_LEVELS = Object.freeze(Object.keys(LITTER_BOX_PATHS) as LitterBoxLevel[]);
/** 貓砂盆的點擊範圍：在家門右邊，不重疊。 */
export const LITTER_BOX_TAP_RECT: RoomRect = Object.freeze({ left: 577, top: 971, width: 191, height: 144 });

/** 毛線球滾動的關鍵點：`at` 為全程比例，`dx` 為離原位的水平距離（房間座標）；最後回到原位。 */
export const BALL_ROLL: readonly { readonly at: number; readonly dx: number }[] = Object.freeze([
  { at: 0, dx: 0 },
  { at: 0.25, dx: 72 },
  { at: 0.6, dx: -96 },
  { at: 0.85, dx: 14 },
  { at: 1, dx: 0 },
]);
/** 滾動距離對應的旋轉角度（度）：不打滑。 */
export function ballRollDegrees(dx: number): number {
  const { target } = HOME_PROPS.find((p) => p.id === 'toy_ball_yarn')!;
  return (dx / ((target.right - target.left) / 2)) * (180 / Math.PI);
}

export type BowlFreshnessLevel = 'fresh' | 'stale' | 'spoiled';

/** 食物與水在碗圖內的範圍（px）；新鮮度以同位置的半透明橢圓呈現，不另做圖。 */
const BOWL_CONTENT: Readonly<Record<HomeBowlId, Readonly<Record<'half' | 'full', Edges>>>> = Object.freeze({
  food_bowl: Object.freeze({ half: edges(127, 91, 384, 175), full: edges(109, 23, 404, 174) }),
  water_bowl: Object.freeze({ half: edges(120, 80, 392, 172), full: edges(112, 63, 398, 174) }),
});
const FRESHNESS_TINT: Readonly<Record<HomeBowlId, Readonly<Record<'stale' | 'spoiled', string>>>> = Object.freeze({
  food_bowl: Object.freeze({ stale: 'rgba(105, 108, 88, 0.35)', spoiled: 'rgba(95, 98, 86, 0.68)' }),
  water_bowl: Object.freeze({ stale: 'rgba(150, 150, 110, 0.35)', spoiled: 'rgba(140, 138, 100, 0.65)' }),
});

/** 不新鮮時蓋在碗內容上的一層；新鮮或空碗為 null。 */
export function bowlFreshnessLayer(prop: HomeProp, level: BowlLevel, freshness: BowlFreshnessLevel | null): ShadowLayer | null {
  if (prop.id === 'toy_ball_yarn' || level === 'empty' || freshness === null || freshness === 'fresh') return null;
  const image = furnitureImageRect(prop);
  const k = image.width / prop.image.width;
  const c = BOWL_CONTENT[prop.id][level];
  return {
    rect: { left: image.left + c.left * k, top: image.top + c.top * k, width: (c.right - c.left) * k, height: (c.bottom - c.top) * k },
    color: FRESHNESS_TINT[prop.id][freshness],
  };
}

/** 道具的接觸陰影，由外（淡）到內（深）疊加。 */
export function propShadowLayers({ target }: Pick<RoomSprite, 'target'>): readonly ShadowLayer[] {
  const width = target.right - target.left;
  const layer = (widthRatio: number, heightRatio: number, alpha: number): ShadowLayer =>
    shadowLayer((target.left + target.right) / 2, target.bottom - 3, width * widthRatio, width * heightRatio, alpha);
  return [layer(1.02, 0.2, 0.1), layer(0.9, 0.15, 0.12), layer(0.76, 0.1, 0.18)];
}

const CUE_SIZE = 96;

/** 提示圖矩形：`raised` 為睡覺／摸頭類提示（貓的右上），否則為地面道具（左下）。 */
export function cueRoomRect(raised: boolean): RoomRect {
  const at = raised ? { left: 470, top: 960 } : { left: 200, top: 1230 };
  return { ...at, width: CUE_SIZE, height: CUE_SIZE };
}

/** 貓砂盆太久沒清的提示圖：固定在盆的正上方，不跟著貓走。 */
export const LITTER_BOX_CUE_RECT: RoomRect = Object.freeze({
  left: (LITTER_BOX_SPRITE.target.left + LITTER_BOX_SPRITE.target.right - CUE_SIZE) / 2,
  top: LITTER_BOX_SPRITE.target.top - CUE_SIZE,
  width: CUE_SIZE,
  height: CUE_SIZE,
});

/** 提示圖跟著貓移動時最多往右多少（以房間寬為 1），超過會被房間右緣切掉。 */
export const CUE_MAX_OFFSET = (HOME_ROOM_SIZE.width - CUE_SIZE - 8 - cueRoomRect(true).left) / HOME_ROOM_SIZE.width;

/** 各耳型右耳的外緣與耳尖（貓圖 1024 座標）；取耳朵最高的 idle 姿勢，坐姿更低。 */
const EAR_TIPS: ReadonlyMap<string, { readonly right: number; readonly top: number }> = new Map([
  ['small_round', { right: 748, top: 144 }],
  ['pointed_medium', { right: 748, top: 130 }],
  ['folded_tip', { right: 766, top: 138 }],
  ['tufted_large', { right: 768, top: 44 }],
]);
/** 泡泡與耳朵至少留的距離（房間座標）；水平另外涵蓋坐姿的輕微擺動。 */
const CUE_EAR_GAP = Object.freeze({ x: 4, y: 2 });

/**
 * 提示圖為了不蓋住耳尖要再往上移多少（以首頁可視高度為 1，向上為正）；手機與網頁共用（#333、#395）。
 * 只有貓往右超過提示圖能跟到的位置（`CUE_MAX_OFFSET`）、耳朵會碰到提示圖時才上移，量依耳型而定。`catX` 為貓的水平位移（房間寬為 1）。
 */
export function cueEarLift(ears: string, catX: number): number {
  const ear = EAR_TIPS.get(ears);
  if (ear === undefined) return 0;
  const cue = cueRoomRect(true);
  const cat = catRoomRect();
  const k = cat.width / HOME_CAT.canvas;
  const earRight = cat.left + ear.right * k + catX * HOME_ROOM_SIZE.width;
  const cueLeft = cue.left + Math.min(catX, CUE_MAX_OFFSET) * HOME_ROOM_SIZE.width;
  if (earRight + CUE_EAR_GAP.x <= cueLeft) return 0;
  return (cue.top + cue.height - (cat.top + ear.top * k) + CUE_EAR_GAP.y) / (HOME_ROOM_VIEW.bottom - HOME_ROOM_VIEW.top);
}

/** 舞台尺寸（dp）：寬等於內容寬、上限 480；尚未量到內容寬時為 0。 */
export function homeStageSize(contentWidth: number): { width: number; height: number } {
  const width = contentWidth > 0 ? Math.min(contentWidth, HOME_STAGE_MAX_WIDTH) : 0;
  return { width, height: (width * (HOME_ROOM_VIEW.bottom - HOME_ROOM_VIEW.top)) / HOME_ROOM_SIZE.width };
}

/** 房間座標矩形 → 舞台內的 dp 矩形。 */
export function toStageRect(rect: RoomRect, stageWidth: number): RoomRect {
  const scale = stageWidth / HOME_ROOM_SIZE.width;
  return {
    left: rect.left * scale,
    top: (rect.top - HOME_ROOM_VIEW.top) * scale,
    width: rect.width * scale,
    height: rect.height * scale,
  };
}

/** 房間座標矩形 → 佔舞台寬高的百分比（0～100）。 */
export function toStagePercent(rect: RoomRect): RoomRect {
  const viewHeight = HOME_ROOM_VIEW.bottom - HOME_ROOM_VIEW.top;
  return {
    left: (rect.left / HOME_ROOM_SIZE.width) * 100,
    top: ((rect.top - HOME_ROOM_VIEW.top) / viewHeight) * 100,
    width: (rect.width / HOME_ROOM_SIZE.width) * 100,
    height: (rect.height / viewHeight) * 100,
  };
}

/** 舞台內的位置（佔寬、高的比例 0～1）→ 房間座標。 */
export function toRoomPoint(xRatio: number, yRatio: number): { readonly x: number; readonly y: number } {
  return { x: xRatio * HOME_ROOM_SIZE.width, y: HOME_ROOM_VIEW.top + yRatio * (HOME_ROOM_VIEW.bottom - HOME_ROOM_VIEW.top) };
}

export type HomeBowl = HomeProp & { readonly id: HomeBowlId };
/** 畫在貓後面的兩個碗，與畫在貓前面的毛線球。 */
export const HOME_BOWLS: readonly HomeBowl[] = HOME_PROPS.filter((p): p is HomeBowl => p.id !== 'toy_ball_yarn');
export const HOME_BALLS: readonly HomeProp[] = HOME_PROPS.filter((p) => p.id === 'toy_ball_yarn');

export type AlertCueId = HomeBowlId | 'litter_box';
const ALERT_CUE_SIZE = 40;
const alertCueRect = ({ target }: Pick<HomeProp, 'target'>): RoomRect => Object.freeze({
  left: (target.left + target.right - ALERT_CUE_SIZE) / 2,
  top: target.top - ALERT_CUE_SIZE - 4,
  width: ALERT_CUE_SIZE,
  height: ALERT_CUE_SIZE,
});

/** 空碗與髒貓砂盆的驚嘆號：固定在正上方、畫在貓後面。 */
export const ALERT_CUE_RECTS: Readonly<Record<AlertCueId, RoomRect>> = Object.freeze({
  ...(Object.fromEntries(HOME_BOWLS.map((p) => [p.id, alertCueRect(p)])) as Record<HomeBowlId, RoomRect>),
  litter_box: alertCueRect(LITTER_BOX_SPRITE),
});
/** 驚嘆號的配色；形狀由各平台以圓形與圓角長條畫出，不用圖檔與字型。 */
export const ALERT_CUE_COLORS = Object.freeze({ fill: '#D9534A', ring: '#FFF8F0', mark: '#FFFFFF' });
