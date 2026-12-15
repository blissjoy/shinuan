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
  { slot: 'slot_body_torso', cx: 512, cy: 668, scale: 0.59 },
  { slot: 'slot_leg_R', cx: 552, cy: 668, scale: 0.59 },
  { slot: 'slot_leg_L', cx: 472, cy: 668, scale: 0.59 },
  { slot: 'slot_chest_ruff', cx: 512, cy: 668, scale: 0.59 },
  { slot: 'slot_paw_pad_R', cx: 593, cy: 882, scale: 0.073 },
  { slot: 'slot_arm_R', cx: 456, cy: 688, scale: 0.54 },
  { slot: 'slot_paw_pad_L', cx: 431, cy: 882, scale: 0.073 },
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

/**
 * 產生 `composeStaticWidgetSnapshot` 版面：輸出 `outputSize`×`outputSize`，涵蓋整個 Artboard。
 * `slotResolution` 為槽位圖片實際邊長（本 App 一律 1024）。
 */
export function buildCardSnapshotLayout(outputSize: number, slotResolution: number): SnapshotLayout {
  if (!Number.isInteger(outputSize) || outputSize <= 0) throw new RangeError('outputSize 必須為正整數');
  if (!(slotResolution > 0)) throw new RangeError('slotResolution 必須為正數');
  const k = outputSize / ARTBOARD_SIZE;
  const resRatio = ARTBOARD_SIZE / slotResolution;
  return {
    width: outputSize,
    height: outputSize,
    layers: REST_POSE_SLOTS.map((p) => {
      // 槽位圖在 Artboard 中之寬度恆為 ARTBOARD_SIZE × scale（Rive 以 1024 圖排版）；
      // 取樣縮放須再乘 ARTBOARD_SIZE / slotResolution（D10；slotResolution=1024 時為 1）。
      const half = (ARTBOARD_SIZE * p.scale) / 2;
      return { slot: p.slot, scale: k * p.scale * resRatio, dx: k * (p.cx - half), dy: k * (p.cy - half) };
    }),
  };
}
