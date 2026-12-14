/**
 * SCR-ADOPT-02A／02B 爸爸／媽媽貓屋之純 TS 檢視層（#201）。
 *
 * 只整理既有資料：性別隔離、6 大品種清單、每房 5 隻分頁、選取同步與資訊卡文字；
 * 基因標籤一律經 `parentSummaryTagLabels` 轉譯，不解讀基因型、不計算遺傳（D5-Q1）。
 * 站位錨點為百分比設定值（D0），不寫死像素。Web 與 Android 兩份位元組一致（view-model-drift.test.ts 把關）。
 */
import type { ParentView } from '@shinuan/adoption-flow';
import { parentSummaryTagLabels } from './hub';
import { BREEDS, breedLabel } from './parents';

export type CatRoomRole = 'father' | 'mother';

/** 每間房最多容納的貓數。 */
export const CAT_ROOM_PAGE_SIZE = 5;

/** `BG-02`／`BG-03` 基準比例（直式 768×1376），背景依此等比縮放／裁切。 */
export const CAT_ROOM_BASE_ASPECT = Object.freeze({ width: 768, height: 1376 });

export interface CatRoomAnchor {
  readonly id: string;
  /** 站位中心 X／Y（0～100 百分比，相對背景基準比例；Y 為貓腳底位置）。 */
  readonly xPct: number;
  readonly yPct: number;
  readonly scale: number;
  readonly flipX: boolean;
  /** 休息家具錨點：該位置有貓時顯示 `VFX-02` 睡眠 Zzz。 */
  readonly hasSleepZzz: boolean;
}

const anchor = (id: string, xPct: number, yPct: number, scale: number, flipX: boolean, hasSleepZzz: boolean): CatRoomAnchor =>
  Object.freeze({ id, xPct, yPct, scale, flipX, hasSleepZzz });

/** 爸爸房：窗邊軟墊、紙箱旁、奶油黃圓地毯、跳台中層、跳台頂層（保留上下安全區，Y 約落在 22～72）。 */
export const FATHER_ROOM_ANCHORS: readonly CatRoomAnchor[] = Object.freeze([
  anchor('window_cushion', 24, 44, 0.9, false, true),
  anchor('cardboard_box', 76, 50, 0.85, true, false),
  anchor('cream_rug', 46, 68, 1, false, false),
  anchor('tower_mid', 80, 62, 0.8, true, false),
  anchor('tower_top', 80, 36, 0.7, true, false),
]);

/** 媽媽房：編織籃、窗邊軟墊、柔粉圓地毯、跳台中層、跳台頂窩。 */
export const MOTHER_ROOM_ANCHORS: readonly CatRoomAnchor[] = Object.freeze([
  anchor('woven_basket', 22, 62, 0.9, false, true),
  anchor('window_cushion', 74, 44, 0.85, true, false),
  anchor('pink_rug', 48, 70, 1, false, false),
  anchor('tower_mid', 20, 50, 0.8, false, false),
  anchor('tower_top', 80, 34, 0.7, true, false),
]);

export function catRoomAnchors(role: CatRoomRole): readonly CatRoomAnchor[] {
  return role === 'father' ? FATHER_ROOM_ANCHORS : MOTHER_ROOM_ANCHORS;
}

/** 貓屋引用之背景／圖示（相對 repo 根目錄，須與 `assets/scene/manifest.json` 之 path 一致）。 */
export const CAT_ROOM_ASSET_PATHS = Object.freeze({
  backgroundFather: 'assets/scene/backgrounds/room_bg__father_room.png',
  backgroundMother: 'assets/scene/backgrounds/room_bg__mother_room.png',
  icoBack: 'assets/scene/adoption-icons/ico_01_back_arrow.png',
  icoChevron: 'assets/scene/adoption-icons/ico_02_room_chevron_left.png',
  icoBreedDropdown: 'assets/scene/adoption-icons/ico_03_breed_dropdown.png',
  icoGenderMale: 'assets/scene/adoption-icons/ico_04a_gender_male.png',
  icoGenderFemale: 'assets/scene/adoption-icons/ico_04b_gender_female.png',
  icoPaw: 'assets/scene/adoption-icons/ico_06_cat_paw.png',
  icoDoubleHeart: 'assets/scene/adoption-icons/ico_07_double_heart.png',
  vfxSleepZzz: 'assets/scene/adoption-icons/vfx_02_sleep_zzz.png',
} as const);

export function catRoomBackgroundPath(role: CatRoomRole): string {
  return role === 'father' ? CAT_ROOM_ASSET_PATHS.backgroundFather : CAT_ROOM_ASSET_PATHS.backgroundMother;
}

const ROLE_GENDER = { father: 'male', mother: 'female' } as const;
const ROLE_TITLE = { father: '爸爸貓屋', mother: '媽媽貓屋' } as const;
const ROLE_CANDIDATE_LABEL = { father: '♂ 爸爸候選', mother: '♀ 媽媽候選' } as const;
const ROLE_CONFIRM_LABEL = { father: '選牠當爸爸', mother: '選牠當媽媽' } as const;

export interface CatRoomState {
  readonly role: CatRoomRole;
  /** 已依性別隔離之候選父母（保持傳入順序）。 */
  readonly cats: readonly ParentView[];
  readonly breedId: string;
  /** 0 起算房頁碼。 */
  readonly page: number;
  readonly selectedParentId: string | null;
}

function breedCats(cats: readonly ParentView[], breedId: string): readonly ParentView[] {
  return cats.filter((v) => v.parent.breedId === breedId);
}

/** 總房數：`Math.max(1, ceil(隻數 / 5))`。 */
export function catRoomTotalPages(catCount: number): number {
  return Math.max(1, Math.ceil(catCount / CAT_ROOM_PAGE_SIZE));
}

function roomCats(cats: readonly ParentView[], breedId: string, page: number): readonly ParentView[] {
  return breedCats(cats, breedId).slice(page * CAT_ROOM_PAGE_SIZE, (page + 1) * CAT_ROOM_PAGE_SIZE);
}

/** 進房初始狀態：預設開啟 `currentParentId` 所屬品種與房頁並聚焦該貓；不在清單時退回第一個有貓的品種第 1 頁第 1 隻。 */
export function createCatRoomState(role: CatRoomRole, candidates: readonly ParentView[], currentParentId: string | null): CatRoomState {
  const cats = Object.freeze(candidates.filter((v) => v.parent.gender === ROLE_GENDER[role]));
  const current = currentParentId === null ? undefined : cats.find((v) => v.parent.parentId === currentParentId);
  if (current !== undefined) {
    const breedId = current.parent.breedId;
    const index = breedCats(cats, breedId).findIndex((v) => v.parent.parentId === currentParentId);
    return Object.freeze({ role, cats, breedId, page: Math.floor(index / CAT_ROOM_PAGE_SIZE), selectedParentId: current.parent.parentId });
  }
  const firstBreed = BREEDS.find((b) => breedCats(cats, b.id).length > 0)?.id ?? BREEDS[0]?.id ?? '';
  const first = roomCats(cats, firstBreed, 0)[0];
  return Object.freeze({ role, cats, breedId: firstBreed, page: 0, selectedParentId: first?.parent.parentId ?? null });
}

/** 切換品種：頁碼重置為 0 並聚焦該房第 1 隻（該品種無貓則為 null）。未知品種回傳原狀態。 */
export function selectCatRoomBreed(state: CatRoomState, breedId: string): CatRoomState {
  if (!BREEDS.some((b) => b.id === breedId)) return state;
  const first = roomCats(state.cats, breedId, 0)[0];
  return Object.freeze({ ...state, breedId, page: 0, selectedParentId: first?.parent.parentId ?? null });
}

/** 切換房間（delta：-1 左、+1 右；不越界，越界回傳原狀態），切換後聚焦該房第 1 隻。 */
export function changeCatRoomPage(state: CatRoomState, delta: number): CatRoomState {
  const totalPages = catRoomTotalPages(breedCats(state.cats, state.breedId).length);
  const page = state.page + delta;
  if (page < 0 || page >= totalPages || page === state.page) return state;
  const first = roomCats(state.cats, state.breedId, page)[0];
  return Object.freeze({ ...state, page, selectedParentId: first?.parent.parentId ?? null });
}

/** 房內貓咪與底部頭像列共用之選取函式；非當房貓咪（含未知 id）回傳原狀態。 */
export function selectCatInRoom(state: CatRoomState, parentId: string): CatRoomState {
  const inRoom = roomCats(state.cats, state.breedId, state.page).some((v) => v.parent.parentId === parentId);
  return inRoom ? Object.freeze({ ...state, selectedParentId: parentId }) : state;
}

export interface CatRoomPageDot {
  readonly index: number;
  readonly active: boolean;
}

export interface CatRoomBreedOption {
  readonly breedId: string;
  /** 下拉選項文案：僅品種中文名，不含隻數（SPEC-ADOPT-01 §2.2.2）。 */
  readonly label: string;
  readonly count: number;
  readonly active: boolean;
}

export interface CatRoomCatSlot {
  readonly parentId: string;
  readonly view: ParentView;
  readonly anchor: CatRoomAnchor;
  readonly selected: boolean;
  /** 選中態：腳下 `VFX-01` 光圈與頭頂 `ICO-07` 愛心。 */
  readonly showSelectionFx: boolean;
  /** 錨點 `hasSleepZzz` 且該位置有貓。 */
  readonly showSleepZzz: boolean;
}

export interface CatRoomInfoCard {
  readonly parentId: string;
  readonly roleLabel: string;
  readonly name: string;
  readonly breedLabel: string;
  readonly summaryTagLabels: readonly string[];
  /** 缺件暫代警告原樣顯示（不隱藏父母）；無警告為空陣列。 */
  readonly placeholderWarnings: ParentView['placeholderWarnings'];
  readonly hasPlaceholderWarning: boolean;
  readonly confirmLabel: string;
}

export interface CatRoomView {
  readonly role: CatRoomRole;
  readonly title: string;
  readonly pageLabel: string;
  readonly page: number;
  readonly totalPages: number;
  readonly showRoomNavArrows: boolean;
  /** 房間頁碼文字與點點指示器是否顯示（totalPages <= 1 時為 false，隱藏「房間 1/1」）。 */
  readonly showRoomPagination: boolean;
  /** 點點指示器資料（`● ○`）；totalPages <= 1 時為空陣列。 */
  readonly pageDots: readonly CatRoomPageDot[];
  readonly canGoPrev: boolean;
  readonly canGoNext: boolean;
  readonly breedId: string;
  readonly breedName: string;
  /** 品種膠囊文字：僅品種中文名（不顯示隻數）。 */
  readonly breedCapsuleLabel: string;
  readonly breedOptions: readonly CatRoomBreedOption[];
  readonly slots: readonly CatRoomCatSlot[];
  readonly selectedParentId: string | null;
  readonly infoCard: CatRoomInfoCard | null;
}

export function buildCatRoomView(state: CatRoomState): CatRoomView {
  const inBreed = breedCats(state.cats, state.breedId);
  const totalPages = catRoomTotalPages(inBreed.length);
  const anchors = catRoomAnchors(state.role);
  const slots: CatRoomCatSlot[] = roomCats(state.cats, state.breedId, state.page).map((view, i) => {
    const a = anchors[i]!;
    const selected = view.parent.parentId === state.selectedParentId;
    return { parentId: view.parent.parentId, view, anchor: a, selected, showSelectionFx: selected, showSleepZzz: a.hasSleepZzz };
  });
  const selectedView = state.selectedParentId === null ? undefined : state.cats.find((v) => v.parent.parentId === state.selectedParentId);
  const infoCard: CatRoomInfoCard | null =
    selectedView === undefined
      ? null
      : {
          parentId: selectedView.parent.parentId,
          roleLabel: ROLE_CANDIDATE_LABEL[state.role],
          name: selectedView.parent.name,
          breedLabel: breedLabel(selectedView.parent.breedId),
          summaryTagLabels: parentSummaryTagLabels(selectedView),
          placeholderWarnings: selectedView.placeholderWarnings,
          hasPlaceholderWarning: selectedView.placeholderWarnings.length > 0,
          confirmLabel: ROLE_CONFIRM_LABEL[state.role],
        };
  const breedName = breedLabel(state.breedId);
  return {
    role: state.role,
    title: ROLE_TITLE[state.role],
    pageLabel: `房間 ${state.page + 1}/${totalPages}`,
    page: state.page,
    totalPages,
    showRoomNavArrows: totalPages > 1,
    showRoomPagination: totalPages > 1,
    pageDots: totalPages > 1 ? Array.from({ length: totalPages }, (_, index) => ({ index, active: index === state.page })) : [],
    canGoPrev: state.page > 0,
    canGoNext: state.page < totalPages - 1,
    breedId: state.breedId,
    breedName,
    breedCapsuleLabel: breedName,
    breedOptions: BREEDS.map((b) => {
      const count = breedCats(state.cats, b.id).length;
      return { breedId: b.id, label: b.displayName, count, active: b.id === state.breedId };
    }),
    slots,
    selectedParentId: state.selectedParentId,
    infoCard,
  };
}
