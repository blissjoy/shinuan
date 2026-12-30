import { SIDE_WALK_LOAD_OPTIONS } from '@shinuan/cat-compositor';
import { createEarlyStage, type EarlyStage } from '@shinuan/pet-session';
import { cancelPreparedStage, isComposeCancelled, newComposeGroupId, prepareStageImages } from './compose-service';

/** 手機端：命名時先合成貓家用圖，設定與貓家相同，貓家才能沿用同一次結果。 */
export function createAppEarlyStage(): EarlyStage {
  let group = '';
  return createEarlyStage({
    start: (view) => {
      group = newComposeGroupId('early-stage');
      return prepareStageImages(view, group, SIDE_WALK_LOAD_OPTIONS);
    },
    cancel: () => cancelPreparedStage(group),
    onError: (e) => {
      if (!isComposeCancelled(e)) console.warn('[compose] 提前製作貓家用圖失敗，進貓家時會重新製作', e);
    },
  });
}
