/** 分辨點貓與拖曳貓（手機與網頁共用，#333）；手指或滑鼠位移以舞台所在的畫面單位（dp 或 CSS px）傳入。 */
import type { HomeController } from './home-controller';
import { HOME_ROOM_SIZE } from './home-room';

/** 位移超過這個距離才算拖曳（dp 或 CSS px）。 */
export const DRAG_THRESHOLD = 8;

/** 畫面手勢需要的控制器入口。 */
export type HomeDragTarget = Pick<HomeController, 'canDrag' | 'startDrag' | 'dragBy' | 'endDrag'>;

/** 控制器隨換貓重建，故每次呼叫時才取；減少動態時放手不播落下。 */
export function homeDragTarget(home: () => HomeController | null, reducedMotion: () => boolean): HomeDragTarget {
  return {
    canDrag: () => home()?.canDrag() ?? false,
    startDrag: () => home()?.startDrag() ?? false,
    dragBy: (dx, dy) => home()?.dragBy(dx, dy),
    endDrag: (instant) => home()?.endDrag(instant === true || reducedMotion(), instant !== true),
  };
}

/** 真的拖起貓時另外通知畫面，例如收合蓋在房間上的面板。 */
export function onDragStart(target: HomeDragTarget, started: () => void): HomeDragTarget {
  return {
    ...target,
    startDrag: () => {
      const ok = target.startDrag();
      if (ok) started();
      return ok;
    },
  };
}

export interface HomeDrag {
  /** 按住貓後每次移動都呼叫，傳入從按下算起的總位移；回傳是否為拖曳。 */
  move(dx: number, dy: number, stageWidth: number): boolean;
  /** 放手或手勢取消；回傳這次是否為拖曳，false 時由畫面照點擊處理。 */
  end(instant?: boolean): boolean;
}

/** 按下貓時建立，每次按下各用一個。 */
export function createHomeDrag(home: Pick<HomeDragTarget, 'startDrag' | 'dragBy' | 'endDrag'>): HomeDrag {
  /** null：位移還沒超過門檻。超過當下不能拖，這次按住就一直算點擊。 */
  let dragging: boolean | null = null;
  return {
    move(dx, dy, stageWidth) {
      if (dragging === null && Math.hypot(dx, dy) > DRAG_THRESHOLD) dragging = home.startDrag();
      if (dragging !== true) return false;
      const scale = HOME_ROOM_SIZE.width / stageWidth;
      home.dragBy(dx * scale, dy * scale);
      return true;
    },
    end(instant) {
      if (dragging !== true) return false;
      home.endDrag(instant);
      return true;
    },
  };
}
