/** 貓碗不新鮮的呈現（PRD §8.D 貓碗）：內容變色疊圖、食物碗臭味線與驚嘆號位置；手機與網頁共用。 */
import type { HomeCareView } from './home-care';
import { ALERT_CUE_RECTS, HOME_BOWLS, type BowlLevel, type HomeBowlId, type RoomRect } from './home-room';

type BowlState = HomeCareView['bowls']['food'];
type BowlTone = 'dull' | 'spoiled';

/** 疊在碗圖上的變色內容；圖由 `scripts/art-pipeline/make-stale-bowls.mjs` 產生，只含飼料或水。 */
export type BowlStaleImageId = `${HomeBowlId}__${Exclude<BowlLevel, 'empty'>}_${BowlTone}`;

/** 每個碗的四張疊圖；平台一次掛好、只切換顯示，避免換圖時閃爍。 */
export function bowlStaleImages(id: HomeBowlId): readonly BowlStaleImageId[] {
  return [`${id}__half_dull`, `${id}__half_spoiled`, `${id}__full_dull`, `${id}__full_spoiled`];
}

/** 目前要顯示的疊圖；新鮮或空碗為 null。新鮮度分段只依 ViewModel 的 `dull` 與 `spoiled`。 */
export function bowlStaleImage(id: HomeBowlId, level: BowlLevel, bowl: Pick<BowlState, 'freshness' | 'dull'> | undefined): BowlStaleImageId | null {
  if (level === 'empty' || bowl === undefined) return null;
  if (bowl.freshness === 'spoiled') return `${id}__${level}_spoiled`;
  return bowl.dull === true ? `${id}__${level}_dull` : null;
}

export function staleImagePath(image: BowlStaleImageId): string {
  return `assets/scene/furniture/furn_${image}.png`;
}

/** 食物碗要不要冒臭味線；`heavy` 為顏色加深。水碗沒有臭味線。 */
export function foodSmell(care: HomeCareView | null): { readonly heavy: boolean } | null {
  const bowl = care?.bowls.food;
  if (bowl === undefined || bowl.fill === 'empty') return null;
  const heavy = bowl.freshness === 'spoiled';
  return heavy || bowl.dull === true ? { heavy } : null;
}

const food = HOME_BOWLS.find((p) => p.id === 'food_bowl')!.target;

/** 三條臭味線共用的範圍（房間座標）。 */
export const SMELL_RECT: RoomRect = Object.freeze({ left: food.left + 18, top: food.top - 22, width: 41, height: 32 });

export const SMELL_CYCLE_MS = 2040;
/** 一個週期往上飄的距離（房間座標）。 */
export const SMELL_RISE = 7.4;
/** 線條由外框與內線兩層畫出。 */
export const SMELL_STROKES = Object.freeze([
  Object.freeze({ width: 2.7, color: '#5C4A30' }),
  Object.freeze({ width: 1.55, color: '#96A054' }),
]);
/** 整體不透明度：未達 `spoiled` 時較淡。 */
export const smellStrength = (heavy: boolean): number => (heavy ? 1 : 0.65);

const SEGMENTS = 16;
/** 三條直立波浪線（相對 `SMELL_RECT`，起飄位置）；中間較長。`phase` 為週期內的錯開量 0～1。 */
export const SMELL_LINES: readonly { readonly phase: number; readonly points: readonly { readonly x: number; readonly y: number }[] }[] = Object.freeze(
  [{ x: 5.4, height: 16 }, { x: 20.5, height: 21 }, { x: 35.6, height: 16 }].map((line, k) => Object.freeze({
    phase: k * 0.33,
    points: Object.freeze(Array.from({ length: SEGMENTS + 1 }, (_, i) => {
      const u = i / SEGMENTS;
      return Object.freeze({ x: line.x + 2.35 * Math.sin(u * Math.PI * 4), y: SMELL_RECT.height - 2 - line.height * u });
    })),
  })),
);

/** 單條線在自己週期位置 `p`（0～1）的上移量與不透明度：往上飄並淡出。 */
export function smellFrame(p: number): { readonly rise: number; readonly opacity: number } {
  return { rise: SMELL_RISE * p, opacity: Math.max(0, Math.sin(Math.PI * p)) ** 0.7 };
}
/** 減少動態時三條線停在這個位置。 */
export const SMELL_STILL = 0.5;

/** 有臭味線時，食物碗的驚嘆號移到線的上方，兩者不重疊。 */
const RAISED_FOOD_ALERT: RoomRect = Object.freeze({
  ...ALERT_CUE_RECTS.food_bowl,
  top: SMELL_RECT.top - ALERT_CUE_RECTS.food_bowl.height - 2,
});

export function bowlAlertRect(id: HomeBowlId, care: HomeCareView | null): RoomRect {
  return id === 'food_bowl' && foodSmell(care) !== null ? RAISED_FOOD_ALERT : ALERT_CUE_RECTS[id];
}
