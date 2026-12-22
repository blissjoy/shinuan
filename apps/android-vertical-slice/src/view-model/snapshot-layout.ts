/**
 * 來源：apps/web-vertical-slice/src/view-model/snapshot-layout.ts（master 84eb8a9）；Android 副本，內容須與 Web 一致。
 */
/**
 * 一胎卡片靜態圖版面（E6：卡片用 `composeStaticWidgetSnapshot` 靜態圖，不建立 Rive 實例）。
 *
 * `cat-compositor` 不內建官方版面常數（widget-snapshot.ts 註明：舞台縮放由 B2-01 骨骼決定、規格未鎖定固定係數），
 * 因此本 App 自 `assets/rive/shinuan-cat-rml/scene.rml` 之 rest pose（未播放動畫之骨骼初始位置）推導**僅供本 App 顯示**之版面：
 * - 各槽位圖片於 Artboard（1024×1024）之中心座標＝沿骨骼階層累加之 x／y；圖片以原生像素 × `scaleX` 繪製（Rive Image 原點在中心）。
 * - 繪製順序依 RML「同層第一個子節點在最上層」規則與 `leg_L/R` 之 DrawRules（置於 `slot_body_torso` 之上）。
 * - 不含 `.riv` 內建之靜態件（眼皮、嘴、鬍鬚線稿）與眼睛裁切遮罩，亦不含動畫；與 Rive 舞台畫面不會逐像素相同。
 * 本版面不是規格值，`.riv` 骨架改變時須人工同步。
 */
import type { SlotName } from '@shinuan/cat-compositor';

/** Rive Artboard 邊長（`RIVE_ARTBOARD_SIZE`）。 */
export const ARTBOARD_SIZE = 1024;

interface PlacedSlot {
  readonly slot: SlotName;
  /** Artboard 座標之圖片中心。 */
  readonly cx: number;
  readonly cy: number;
  /** RML `scaleX`／`scaleY`（等比）。 */
  readonly scale: number;
}

/** 由下而上之繪製順序（index 0 最底層）；座標為 scene.rml rest pose 推導值。 */
export const REST_POSE_SLOTS: readonly PlacedSlot[] = Object.freeze([
  { slot: 'slot_tail', cx: 805.32, cy: 753.12, scale: 0.36 },
  { slot: 'slot_body_torso', cx: 512, cy: 624, scale: 0.59 },
  { slot: 'slot_leg_R', cx: 552, cy: 668, scale: 0.59 },
  { slot: 'slot_leg_L', cx: 472, cy: 668, scale: 0.59 },
  { slot: 'slot_chest_ruff', cx: 512, cy: 624, scale: 0.59 },
  { slot: 'slot_arm_R', cx: 456, cy: 688, scale: 0.54 },
  { slot: 'slot_arm_L', cx: 568, cy: 688, scale: 0.54 },
  { slot: 'slot_ear_R', cx: 574, cy: 230, scale: 0.42 },
  { slot: 'slot_ear_L', cx: 450, cy: 230, scale: 0.42 },
  { slot: 'slot_head', cx: 512, cy: 411, scale: 0.62 },
  { slot: 'slot_eye_socket_R', cx: 512, cy: 397.5, scale: 0.359 },
  { slot: 'slot_eye_iris_R', cx: 606, cy: 394, scale: 0.106 },
  { slot: 'slot_eye_socket_L', cx: 512, cy: 397.5, scale: 0.359 },
  { slot: 'slot_eye_iris_L', cx: 418, cy: 394, scale: 0.106 },
  { slot: 'slot_nose', cx: 512, cy: 435, scale: 0.137 },
]);

export interface SnapshotLayer {
  readonly slot: SlotName;
  readonly scale: number;
  readonly dx: number;
  readonly dy: number;
}

export interface SnapshotLayout {
  readonly width: number;
  readonly height: number;
  readonly layers: readonly SnapshotLayer[];
}

/** 頭型變體（對應 `PetAppearance.head`；SHINUAN-UX-ADOPT-REVAMP D3）。 */
export type HeadVariant = 'flat_face' | 'chubby_round' | 'standard_round' | 'square_muzzle';

/** 預設頭型：維持原有（加菲臉）座標，保持向後相容。 */
export const DEFAULT_HEAD_VARIANT: HeadVariant = 'flat_face';

export interface HeadFaceLayout {
  /** 眼（虹膜）cy。 */
  readonly eyeCy: number;
  /** 眼眶 cy。 */
  readonly socketCy: number;
  /** 鼻 cy（嘴／鬍鬚疊圖以此為基準）。 */
  readonly noseCy: number;
  readonly noseScale: number;
}

/** 依頭型分流之五官座標（1024×1024 Artboard 座標；僅供本 App 靜態圖顯示）。 */
export const HEAD_FACE_LAYOUTS: Readonly<Record<HeadVariant, HeadFaceLayout>> = Object.freeze({
  flat_face: { eyeCy: 394, socketCy: 397.5, noseCy: 435, noseScale: 0.137 },
  chubby_round: { eyeCy: 384, socketCy: 387.5, noseCy: 462, noseScale: 0.137 },
  standard_round: { eyeCy: 380, socketCy: 383.5, noseCy: 472, noseScale: 0.137 },
  square_muzzle: { eyeCy: 374, socketCy: 377.5, noseCy: 486, noseScale: 0.148 },
});

export function isHeadVariant(v: unknown): v is HeadVariant {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(HEAD_FACE_LAYOUTS, v);
}

/** 自 `appearance`（或任何含 `head` 之物件）取得頭型；缺值或未知值回預設 `flat_face`。 */
export function resolveHeadVariant(appearance: { readonly head?: unknown } | null | undefined): HeadVariant {
  const h = appearance?.head;
  return isHeadVariant(h) ? h : DEFAULT_HEAD_VARIANT;
}

function placeForHead(p: PlacedSlot, face: HeadFaceLayout): PlacedSlot {
  switch (p.slot) {
    case 'slot_eye_iris_L':
    case 'slot_eye_iris_R':
      return { ...p, cy: face.eyeCy };
    case 'slot_eye_socket_L':
    case 'slot_eye_socket_R':
      return { ...p, cy: face.socketCy };
    case 'slot_nose':
      return { ...p, cy: face.noseCy, scale: face.noseScale };
    default:
      return p;
  }
}

/** 靜態圖另行疊加之線稿（不屬 17／24 槽合成器契約）。 */
export type FaceOverlayName = 'mouth' | 'whiskers';

/** 疊加線稿之母片檔名（`assets/cats/exotic_flat_face/`）。 */
export const FACE_OVERLAY_FILES: Readonly<Record<FaceOverlayName, string>> = Object.freeze({
  mouth: 'mouth_expr__smile__linework.png',
  whiskers: 'whiskers__standard__linework.png',
});

export interface FaceOverlayLayer {
  readonly overlay: FaceOverlayName;
  readonly scale: number;
  readonly dx: number;
  readonly dy: number;
}

/**
 * 嘴／鬍鬚疊加版面（D9：採 scene.rml 比例；隨頭型 `nose.cy` 與體型 `overlayDy` 位移）。
 * 嘴 cx=512, cy=nose.cy+43, scale=0.24；鬍鬚 cx=512, cy=nose.cy, scale=0.55。繪製順序：嘴在下、鬍鬚在上。
 */
export function buildFaceOverlayLayers(
  outputSize: number,
  overlayResolution: number,
  headVariant: HeadVariant = DEFAULT_HEAD_VARIANT,
  bodyVariant: BodyVariant = DEFAULT_BODY_VARIANT,
): readonly FaceOverlayLayer[] {
  if (!Number.isInteger(outputSize) || outputSize <= 0) throw new RangeError('outputSize 必須為正整數');
  if (!(overlayResolution > 0)) throw new RangeError('overlayResolution 必須為正數');
  const noseCy =
    HEAD_FACE_LAYOUTS[isHeadVariant(headVariant) ? headVariant : DEFAULT_HEAD_VARIANT].noseCy +
    BODY_LAYOUT_OFFSETS[isBodyVariant(bodyVariant) ? bodyVariant : DEFAULT_BODY_VARIANT].overlayDy;
  const k = outputSize / ARTBOARD_SIZE;
  const resRatio = ARTBOARD_SIZE / overlayResolution;
  const place = (overlay: FaceOverlayName, cy: number, scale: number): FaceOverlayLayer => {
    const half = (ARTBOARD_SIZE * scale) / 2;
    return { overlay, scale: k * scale * resRatio, dx: k * (512 - half), dy: k * (cy - half) };
  };
  return [place('mouth', noseCy + 43, 0.24), place('whiskers', noseCy, 0.55)];
}

/** 體型變體（對應 `PetAppearance.body`；SHINUAN-FIX-287）。 */
export type BodyVariant = 'chubby' | 'short_legs' | 'normal' | 'large_fluffy' | 'giant_fluffy';

/** 預設體型：版面輸出與體型分流前逐值相同。 */
export const DEFAULT_BODY_VARIANT: BodyVariant = 'normal';

/**
 * 依體型之 cy 位移（Artboard 座標；僅 short_legs 非 0，SHINUAN-FIX-287 D-287-04 候選 C2）：
 * 前腳（slot_arm）、後腳（slot_leg）、軀幹與胸毛（slot_body_torso／slot_chest_ruff）、其餘槽位（尾、耳、頭、眼、鼻）、臉部疊圖（嘴、鬍鬚）。
 */
export interface BodyOffsets {
  readonly armDy: number;
  readonly legDy: number;
  readonly torsoDy: number;
  readonly otherDy: number;
  readonly overlayDy: number;
}

const NO_BODY_OFFSET: BodyOffsets = Object.freeze({ armDy: 0, legDy: 0, torsoDy: 0, otherDy: 0, overlayDy: 0 });

export const BODY_LAYOUT_OFFSETS: Readonly<Record<BodyVariant, BodyOffsets>> = Object.freeze({
  chubby: NO_BODY_OFFSET,
  short_legs: Object.freeze({ armDy: 95, legDy: 61, torsoDy: 35, otherDy: 95, overlayDy: 95 }),
  normal: NO_BODY_OFFSET,
  large_fluffy: NO_BODY_OFFSET,
  giant_fluffy: NO_BODY_OFFSET,
});

export function isBodyVariant(v: unknown): v is BodyVariant {
  return typeof v === 'string' && Object.prototype.hasOwnProperty.call(BODY_LAYOUT_OFFSETS, v);
}

/** 自 `appearance`（或任何含 `body` 之物件）取得體型；缺值或未知值回預設 `normal`。 */
export function resolveBodyVariant(appearance: { readonly body?: unknown } | null | undefined): BodyVariant {
  const b = appearance?.body;
  return isBodyVariant(b) ? b : DEFAULT_BODY_VARIANT;
}

function placeForBody(p: PlacedSlot, body: BodyVariant): PlacedSlot {
  const o = BODY_LAYOUT_OFFSETS[body];
  let dy: number;
  switch (p.slot) {
    case 'slot_arm_L':
    case 'slot_arm_R':
      dy = o.armDy;
      break;
    case 'slot_leg_L':
    case 'slot_leg_R':
      dy = o.legDy;
      break;
    case 'slot_body_torso':
    case 'slot_chest_ruff':
      dy = o.torsoDy;
      break;
    default:
      dy = o.otherDy;
  }
  return dy === 0 ? p : { ...p, cy: p.cy + dy };
}

/**
 * 產生 `composeStaticWidgetSnapshot` 版面：輸出 `outputSize`×`outputSize`，涵蓋整個 Artboard。
 * `slotResolution` 為槽位圖片實際邊長（本 App 一律 1024）。
 * `headVariant` 預設 `flat_face`（與舊版座標逐值相同）。
 * `bodyVariant` 預設 `normal`；僅 `short_legs` 依 C2 位移（前腳 +95、後腳 +61、軀幹／胸毛 +35、其餘 +95），其餘體型與未傳入時逐值相同，未知值退回預設。
 */
export function buildCardSnapshotLayout(
  outputSize: number,
  slotResolution: number,
  headVariant: HeadVariant = DEFAULT_HEAD_VARIANT,
  bodyVariant: BodyVariant = DEFAULT_BODY_VARIANT,
): SnapshotLayout {
  if (!Number.isInteger(outputSize) || outputSize <= 0) throw new RangeError('outputSize 必須為正整數');
  if (!(slotResolution > 0)) throw new RangeError('slotResolution 必須為正數');
  const face = HEAD_FACE_LAYOUTS[isHeadVariant(headVariant) ? headVariant : DEFAULT_HEAD_VARIANT];
  const body = isBodyVariant(bodyVariant) ? bodyVariant : DEFAULT_BODY_VARIANT;
  const k = outputSize / ARTBOARD_SIZE;
  const resRatio = ARTBOARD_SIZE / slotResolution;
  return {
    width: outputSize,
    height: outputSize,
    layers: REST_POSE_SLOTS.map((base) => {
      const p = placeForBody(placeForHead(base, face), body);
      // 槽位圖在 Artboard 中之寬度恆為 ARTBOARD_SIZE × scale（Rive 以 1024 圖排版）；
      // 取樣縮放須再乘 ARTBOARD_SIZE / slotResolution（D10；slotResolution=1024 時為 1）。
      const half = (ARTBOARD_SIZE * p.scale) / 2;
      return { slot: p.slot, scale: k * p.scale * resRatio, dx: k * (p.cx - half), dy: k * (p.cy - half) };
    }),
  };
}
