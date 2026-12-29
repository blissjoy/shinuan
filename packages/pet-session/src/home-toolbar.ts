/** 首頁圖示工具列與跳出選單的共用定義（手機與網頁共用，#395）：圖示、無障礙名稱、停用規則與位置。 */
import type { BowlKind } from './home-care';
import { homeInteractionDisabled } from './home-lock';
import { HOME_ROOM_SIZE, type RoomRect } from './home-room';

export type HomeToyId = 'yarn' | 'wand';
export type HomeIconId = 'water' | 'food' | HomeToyId | 'door' | 'house' | 'pour_water' | 'pour_food' | 'scoop';

/** 圖示對應的素材。手機與網頁的圖檔表須與此一致。 */
export const HOME_ICON_PATHS: Readonly<Record<HomeIconId, string>> = Object.freeze({
  water: 'assets/scene/furniture/furn_water_bowl__full.png',
  food: 'assets/scene/furniture/furn_food_bowl__full.png',
  yarn: 'assets/scene/furniture/furn_toy_ball_yarn.png',
  wand: 'assets/scene/props/prop_feather_wand.png',
  door: 'assets/scene/furniture/furn_cat_door__open.png',
  house: 'assets/scene/props/prop_home_house.png',
  pour_water: 'assets/scene/props/prop_water_pour.png',
  pour_food: 'assets/scene/props/prop_kibble_pour.png',
  scoop: 'assets/scene/props/prop_litter_scoop.png',
});

/** 換新補滿與倒掉的圖示。 */
export const BOWL_MENU_ICONS: Readonly<Record<BowlKind, { readonly fill: HomeIconId; readonly empty: HomeIconId }>> = Object.freeze({
  water: Object.freeze({ fill: 'water', empty: 'pour_water' }),
  food: Object.freeze({ fill: 'food', empty: 'pour_food' }),
});

/** 領養完成畫面（#404）：命名儲存成功後顯示，等小貓準備好再進貓家；關閉時機見 `adopted-card.ts`。 */
export const ADOPTED_CARD = Object.freeze({
  image: 'assets/scene/props/prop_adopted_sticker.png',
  /** 圖片原始尺寸，供畫面保持比例。 */
  width: 370,
  height: 320,
  /** 最短顯示時間。 */
  ms: 2500,
  /** 小貓一直沒準備好時最久顯示多久。 */
  maxMs: 15_000,
  /** 報讀名稱：圖上的字與點擊後的動作。 */
  label: '愛你，喵定了！進入貓家',
});

/** 工具列以外的無障礙名稱。 */
export const HOME_A11Y_LABELS = Object.freeze({ cat: '摸貓', settings: '設定', closeMenu: '關閉' });
/** 齒輪選單裡的重置；按了仍會先確認。 */
export const HOME_RESET_LABEL = '重置';
/** 工具列與選單每個圖示的最小觸控邊長（dp／CSS px）。 */
export const MIN_TOUCH_SIZE = 48;

export interface HomeToy {
  /** 同時是圖示代號。 */
  readonly id: HomeToyId;
  readonly label: string;
}
/** 玩具選單的內容與順序；新增玩具加在這裡。 */
export const HOME_TOYS: readonly HomeToy[] = Object.freeze([
  Object.freeze({ id: 'yarn', label: '毛線球' }),
  Object.freeze({ id: 'wand', label: '逗貓棒' }),
]);
export const DEFAULT_HOME_TOY: HomeToyId = 'yarn';

export type HomeToolbarItemId = 'water' | 'food' | 'toy' | 'door';
export interface HomeToolbarItem {
  readonly id: HomeToolbarItemId;
  readonly icon: HomeIconId;
  readonly label: string;
  readonly disabled: boolean;
}

/** 工具列由左到右的圖示。沒有提供 `roam` 的平台（網頁）不顯示貓門。 */
export function homeToolbarItems(options: {
  readonly toy: HomeToyId;
  readonly futureLocked: boolean;
  /** 還沒有貓碗資料，水與食物的選單打不開。 */
  readonly noBowls?: boolean;
  /** `away`＝貓在桌面；`disabled`＝正在出門、回家，或目前不能放養。 */
  readonly roam?: { readonly away: boolean; readonly disabled: boolean } | undefined;
}): readonly HomeToolbarItem[] {
  const { toy, futureLocked, noBowls = false, roam } = options;
  const off = homeInteractionDisabled(futureLocked);
  const items: HomeToolbarItem[] = [
    { id: 'water', icon: 'water', label: '換水', disabled: off.water || noBowls },
    { id: 'food', icon: 'food', label: '放食物', disabled: off.eat || noBowls },
    { id: 'toy', icon: toy, label: '玩具', disabled: off.play || roam?.away === true },
  ];
  if (roam !== undefined) {
    items.push({ id: 'door', icon: roam.away ? 'house' : 'door', label: roam.away ? '叫牠回家' : '出門玩', disabled: roam.disabled });
  }
  return items;
}

/** 選單的水平位置：盡量以 `anchorX` 為中心，但不超出容器；`arrowX` 為箭頭中心在選單內的位置。 */
export function menuPlacement(anchorX: number, menuWidth: number, containerWidth: number, margin = 8): { readonly left: number; readonly width: number; readonly arrowX: number } {
  const width = Math.max(0, Math.min(menuWidth, containerWidth - margin * 2));
  const left = Math.max(margin, Math.min(anchorX - width / 2, containerWidth - margin - width));
  const inset = Math.min(24, width / 2); // 箭頭避開圓角
  return { left, width, arrowX: Math.max(inset, Math.min(anchorX - left, width - inset)) };
}

/** 逗貓棒在貓左側的位置（貓在原位時的房間座標）：羽毛靠近臉。 */
const WAND_LEFT_RECT: RoomRect = Object.freeze({ left: 120, top: 1040, width: 170, height: 170 });

/** 逗貓棒的位置，隨貓一起位移；貓太靠左放不下時改到右側並左右翻轉。`catX` 為貓的水平位移（房間寬比例）。 */
export function homeWandPlacement(catX: number): { readonly rect: RoomRect; readonly mirrored: boolean } {
  if (WAND_LEFT_RECT.left + catX * HOME_ROOM_SIZE.width >= 0) return { rect: WAND_LEFT_RECT, mirrored: false };
  return { rect: { ...WAND_LEFT_RECT, left: HOME_ROOM_SIZE.width - WAND_LEFT_RECT.left - WAND_LEFT_RECT.width }, mirrored: true };
}

/** 清理貓砂盆時貓砂鏟擺動多久；減少動態時不擺。 */
export const SCOOP_SWING_MS = 900;
/** 貓砂鏟擺動的關鍵點：`at` 為 `SCOOP_SWING_MS` 的比例，`deg` 為以握柄末端為軸的旋轉角度。 */
export const SCOOP_SWING: readonly { readonly at: number; readonly deg: number }[] = Object.freeze([
  { at: 0, deg: 0 },
  { at: 0.15, deg: 14 },
  { at: 0.4, deg: -14 },
  { at: 0.65, deg: 14 },
  { at: 0.85, deg: -14 },
  { at: 1, deg: 0 },
]);

/** 逗貓棒搖動的關鍵點：`at` 為玩耍全程（`PLAY_MS`）的比例，`deg` 為旋轉角度；減少動態時不搖。 */
export const WAND_SWING: readonly { readonly at: number; readonly deg: number }[] = Object.freeze([
  { at: 0, deg: 0 },
  { at: 0.2, deg: -10 },
  { at: 0.4, deg: 10 },
  { at: 0.6, deg: -10 },
  { at: 0.8, deg: 10 },
  { at: 1, deg: 0 },
]);
