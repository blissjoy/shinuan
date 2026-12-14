/**
 * SCR-ADOPT-03 暖暖育兒房之純 TS 檢視層（#202）。
 *
 * 只整理既有資料：同胎選取（房內小貓與底部頭像列共用）、E1 彩蛋偵測與初次慶祝追蹤、怪癖遮罩（僅 `hasHiddenQuirks`）、
 * 胎數膠囊與第 3 胎鎖定。不解讀基因型、不計算遺傳；站位為百分比錨點（D0），不寫死像素。
 * Web 與 Android 兩份位元組一致（view-model-drift.test.ts 把關）。
 */
import type { KittenView, R1LitterStatus } from '@shinuan/adoption-flow';
import { buildKittenCard, type KittenCardModel } from './kitten-card';

/** `BG-04` 基準比例（直式 768×1376），背景依此等比縮放／裁切。 */
export const LITTER_ROOM_BASE_ASPECT = Object.freeze({ width: 768, height: 1376 });

export type LitterRoomParentRole = 'father' | 'mother';

export interface LitterRoomParentAnchor {
  readonly role: LitterRoomParentRole;
  readonly id: string;
  /** 站位中心 X／Y（0～100 百分比，相對背景基準比例；Y 為貓腳底位置）。 */
  readonly xPct: number;
  readonly yPct: number;
  readonly scale: number;
  readonly flipX: boolean;
  /** 軟窩位置：顯示 `VFX-02` 睡眠 Zzz。 */
  readonly hasSleepZzz: boolean;
}

export interface LitterRoomKittenAnchor {
  readonly id: string;
  readonly xPct: number;
  readonly yPct: number;
  readonly scale: number;
  readonly flipX: boolean;
}

const parentAnchor = (role: LitterRoomParentRole, id: string, xPct: number, yPct: number, scale: number, flipX: boolean, hasSleepZzz: boolean): LitterRoomParentAnchor =>
  Object.freeze({ role, id, xPct, yPct, scale, flipX, hasSleepZzz });

const kittenAnchor = (id: string, xPct: number, yPct: number, scale: number, flipX: boolean): LitterRoomKittenAnchor =>
  Object.freeze({ id, xPct, yPct, scale, flipX });

/** 背景父母陪伴固定錨點（2 個）：左方奶油大軟窩（爸爸，睡眠 Zzz）、右方矮抓柱／跳台（媽媽）。 */
export const LITTER_ROOM_PARENT_ANCHORS: readonly LitterRoomParentAnchor[] = Object.freeze([
  parentAnchor('father', 'soft_nest', 24, 38, 0.8, false, true),
  parentAnchor('mother', 'low_tower', 78, 36, 0.75, true, false),
]);

/**
 * 小貓互動錨點（5 個，地面與跳台間；Y 約落在 52～78，保留上方標題列與下方抽屜資訊卡安全區）。
 * 順序即取用順序：前 3 個為重心平衡錨點（左、右、中），第 4、5 個補左右外側；`scale` 一律小於父母（幼貓比例）。
 */
export const LITTER_ROOM_KITTEN_ANCHORS: readonly LitterRoomKittenAnchor[] = Object.freeze([
  kittenAnchor('ground_left', 30, 70, 0.62, false),
  kittenAnchor('ground_right', 70, 70, 0.62, true),
  kittenAnchor('ground_center', 50, 78, 0.68, false),
  kittenAnchor('rug_left', 16, 60, 0.55, false),
  kittenAnchor('tower_base_right', 84, 60, 0.55, true),
]);

/** 依小貓隻數（3～5；其餘夾在 0..5）取前 N 個錨點。 */
export function litterRoomKittenAnchors(count: number): readonly LitterRoomKittenAnchor[] {
  const n = Math.max(0, Math.min(LITTER_ROOM_KITTEN_ANCHORS.length, Math.floor(count)));
  return LITTER_ROOM_KITTEN_ANCHORS.slice(0, n);
}

/** 育兒房與命名彈窗引用之背景／圖示（相對 repo 根目錄，須與 `assets/scene/manifest.json` 之 path 一致）。 */
export const LITTER_ROOM_ASSET_PATHS = Object.freeze({
  background: 'assets/scene/backgrounds/room_bg__litter_room.png',
  icoBack: 'assets/scene/adoption-icons/ico_01_back_arrow.png',
  icoGenderMale: 'assets/scene/adoption-icons/ico_04a_gender_male.png',
  icoGenderFemale: 'assets/scene/adoption-icons/ico_04b_gender_female.png',
  icoPaw: 'assets/scene/adoption-icons/ico_06_cat_paw.png',
  icoDoubleHeart: 'assets/scene/adoption-icons/ico_07_double_heart.png',
  icoSparkleStars: 'assets/scene/adoption-icons/ico_08_sparkle_stars.png',
  icoEasterEggCrown: 'assets/scene/adoption-icons/ico_10_easter_egg_crown.png',
  icoRandomDice: 'assets/scene/adoption-icons/ico_11_random_dice.png',
  vfxSleepZzz: 'assets/scene/adoption-icons/vfx_02_sleep_zzz.png',
} as const);

/** 底部頭像列固定 5 格。 */
export const LITTER_ROOM_AVATAR_SLOTS = 5;
/** 怪癖遮罩文案（僅提示有無，不外洩數量／名稱／效果）。 */
export const HIDDEN_QUIRKS_LABEL = '✨ 有神秘小習慣';
/** 第 3 胎鎖定提示。 */
export const NEXT_LITTER_LOCKED_HINT = '今日免費 3 胎已用完，這胎寶貝會一直等你帶回家喔！';
export const FIND_NEXT_LABEL = '尋找下一段緣分';
export const ADOPT_LABEL = '成為我的伴伴 ♥';

// ---------------------------------------------------------------------------
// E1 彩蛋
// ---------------------------------------------------------------------------

const EASTER_EGG_BANNERS: Readonly<Record<string, string>> = Object.freeze({
  rare_male_calico: '幸運彩蛋！極罕見的招財公三花誕生了！',
  rare_male_tortoiseshell: '幸運彩蛋！極罕見的招財公玳瑁誕生了！',
});

/** 該小貓之彩蛋祝賀文案（calico 優先）；非彩蛋貓為 `null`。僅讀 `genetics.easterEggs`。 */
export function easterEggBannerText(view: KittenView): string | null {
  const eggs = view.kitten.genetics.easterEggs ?? [];
  if (eggs.includes('rare_male_calico')) return EASTER_EGG_BANNERS['rare_male_calico']!;
  if (eggs.includes('rare_male_tortoiseshell')) return EASTER_EGG_BANNERS['rare_male_tortoiseshell']!;
  return null;
}

export function isEasterEggKitten(view: KittenView): boolean {
  return easterEggBannerText(view) !== null;
}

// ---------------------------------------------------------------------------
// 選取狀態
// ---------------------------------------------------------------------------

export interface LitterRoomCelebration {
  readonly kittenId: string;
  readonly text: string;
}

export interface LitterRoomState {
  /** 目前選中之小貓 id（同胎無小貓時為 null）。 */
  readonly selectedKittenId: string | null;
  /** 已慶祝過之彩蛋小貓 id（每胎一份；換胎請重建狀態）。 */
  readonly celebratedKittenIds: readonly string[];
  /** 本次選取新觸發之慶祝（橫幅＋`VFX-04`）；重複點選同一隻為 null。 */
  readonly celebration: LitterRoomCelebration | null;
}

function withSelection(kittens: readonly KittenView[], celebrated: readonly string[], kittenId: string): LitterRoomState {
  const view = kittens.find((k) => k.kitten.kittenId === kittenId);
  const text = view === undefined ? null : easterEggBannerText(view);
  const fresh = text !== null && !celebrated.includes(kittenId);
  return Object.freeze({
    selectedKittenId: view === undefined ? null : kittenId,
    celebratedKittenIds: Object.freeze(fresh ? [...celebrated, kittenId] : [...celebrated]),
    celebration: fresh && text !== null ? Object.freeze({ kittenId, text }) : null,
  });
}

/** 進房初始狀態：預設選第 1 隻（或指定 `preferredKittenId`，如命名「先再看看」回房）；若該貓本身是彩蛋貓，進房即觸發慶祝。 */
export function createLitterRoomState(kittens: readonly KittenView[], preferredKittenId: string | null = null): LitterRoomState {
  const preferred = preferredKittenId === null ? undefined : kittens.find((k) => k.kitten.kittenId === preferredKittenId);
  const first = preferred ?? kittens[0];
  if (first === undefined) return Object.freeze({ selectedKittenId: null, celebratedKittenIds: Object.freeze([]), celebration: null });
  return withSelection(kittens, [], first.kitten.kittenId);
}

/** 房內小貓與底部頭像列共用之選取函式；未知 id 回傳原狀態；重複點選同一隻不重複慶祝。 */
export function selectLitterKitten(state: LitterRoomState, kittens: readonly KittenView[], kittenId: string): LitterRoomState {
  if (!kittens.some((k) => k.kitten.kittenId === kittenId)) return state;
  return withSelection(kittens, state.celebratedKittenIds, kittenId);
}

// ---------------------------------------------------------------------------
// 胎數膠囊與第 3 胎鎖定
// ---------------------------------------------------------------------------

/** 頂部迷你胎數膠囊；狀態不可得（`null`）時回傳 `null`。 */
export function litterCapsuleText(status: R1LitterStatus | null): string | null {
  if (status === null) return null;
  if (status.testMode) return '今日不限胎（測試）';
  const used = Math.min(status.limit, Math.max(1, status.limit - status.remainingLitters));
  return `今日第 ${used}/${status.limit} 胎`;
}

export interface NextLitterControl {
  readonly label: string;
  readonly disabled: boolean;
  /** 鎖定時之提示文案；未鎖定為 null。 */
  readonly lockedHint: string | null;
}

/** 「尋找下一段緣分」：非測試模式且剩餘胎數 ≤ 0 時反灰鎖定。狀態不可得時不鎖定（由狀態機把關）。 */
export function nextLitterControl(status: R1LitterStatus | null): NextLitterControl {
  const locked = status !== null && !status.testMode && status.remainingLitters <= 0;
  return Object.freeze({ label: FIND_NEXT_LABEL, disabled: locked, lockedHint: locked ? NEXT_LITTER_LOCKED_HINT : null });
}

// ---------------------------------------------------------------------------
// 畫面模型
// ---------------------------------------------------------------------------

export interface LitterRoomKittenSlot {
  readonly kittenId: string;
  readonly view: KittenView;
  readonly anchor: LitterRoomKittenAnchor;
  readonly selected: boolean;
  /** 選中態：`VFX-01` 聚光燈、微放大置頂、光圈與頭頂 `ICO-07` 愛心。 */
  readonly showSelectionFx: boolean;
  /** 未選中貓微降透明度。 */
  readonly opacity: number;
  readonly isEasterEgg: boolean;
}

export interface LitterRoomAvatar {
  readonly kittenId: string;
  readonly selected: boolean;
  readonly isEasterEgg: boolean;
}

export interface LitterRoomInfoCard {
  readonly kittenId: string;
  readonly card: KittenCardModel;
  /** 僅 `hasHiddenQuirks === true` 時為 `HIDDEN_QUIRKS_LABEL`，否則 null。 */
  readonly quirkLabel: string | null;
  readonly isEasterEgg: boolean;
  readonly easterEggText: string | null;
}

export interface LitterRoomView {
  readonly title: string;
  readonly subtitle: string;
  readonly capsuleText: string | null;
  readonly slots: readonly LitterRoomKittenSlot[];
  /** 底部頭像列：固定 5 格對齊，僅前 N 格有貓；多出之格為 null。 */
  readonly avatarRow: readonly (LitterRoomAvatar | null)[];
  readonly selectedKittenId: string | null;
  readonly infoCard: LitterRoomInfoCard | null;
  readonly celebration: LitterRoomCelebration | null;
  readonly next: NextLitterControl;
  readonly adoptLabel: string;
}

export const LITTER_ROOM_TITLE = '暖暖育兒房';
export const LITTER_ROOM_UNSELECTED_OPACITY = 0.78;
export const LITTER_ROOM_SELECTED_SCALE = 1.12;

export function buildLitterRoomView(state: LitterRoomState, kittens: readonly KittenView[], status: R1LitterStatus | null): LitterRoomView {
  const anchors = litterRoomKittenAnchors(kittens.length);
  const slots: LitterRoomKittenSlot[] = kittens.slice(0, anchors.length).map((view, i) => {
    const selected = view.kitten.kittenId === state.selectedKittenId;
    return {
      kittenId: view.kitten.kittenId,
      view,
      anchor: anchors[i]!,
      selected,
      showSelectionFx: selected,
      opacity: selected ? 1 : LITTER_ROOM_UNSELECTED_OPACITY,
      isEasterEgg: isEasterEggKitten(view),
    };
  });
  const avatarRow: (LitterRoomAvatar | null)[] = Array.from({ length: LITTER_ROOM_AVATAR_SLOTS }, (_unused, i) => {
    const slot = slots[i];
    return slot === undefined ? null : { kittenId: slot.kittenId, selected: slot.selected, isEasterEgg: slot.isEasterEgg };
  });
  const selectedView = state.selectedKittenId === null ? undefined : kittens.find((k) => k.kitten.kittenId === state.selectedKittenId);
  const infoCard: LitterRoomInfoCard | null =
    selectedView === undefined
      ? null
      : {
          kittenId: selectedView.kitten.kittenId,
          card: buildKittenCard(selectedView),
          quirkLabel: selectedView.kitten.hasHiddenQuirks === true ? HIDDEN_QUIRKS_LABEL : null,
          isEasterEgg: isEasterEggKitten(selectedView),
          easterEggText: easterEggBannerText(selectedView),
        };
  return {
    title: LITTER_ROOM_TITLE,
    subtitle: `✨ 誕生了 ${kittens.length} 隻小貓！`,
    capsuleText: litterCapsuleText(status),
    slots,
    avatarRow,
    selectedKittenId: state.selectedKittenId,
    infoCard,
    celebration: state.celebration,
    next: nextLitterControl(status),
    adoptLabel: ADOPT_LABEL,
  };
}
