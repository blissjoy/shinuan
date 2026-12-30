import { SIDE_WALK_LOAD_OPTIONS } from '@shinuan/cat-compositor';
import { createEarlyStage, type EarlyStage } from '@shinuan/pet-session';
import { getStageImages, releaseStageImages } from './compose-service';

/**
 * 網頁端：命名時先在 Worker 製作貓家用圖，設定與貓家舞台相同，貓家才能沿用同一次結果。
 * 釋放時機只由共用控制器決定：領養同一隻後即交給貓家，不再釋放。
 */
export function createWebEarlyStage(): EarlyStage {
  return createEarlyStage({
    // 沒有 Worker 或 Worker 失敗時只能在主執行緒合成，會卡住命名輸入：留到進貓家再做。
    start: (view) => (typeof Worker === 'undefined' ? Promise.resolve() : getStageImages(view, SIDE_WALK_LOAD_OPTIONS, 0, true)),
    cancel: (view) => {
      releaseStageImages(view);
    },
  });
}
