/** 哈氣的舞台值；是否哈氣由 Game Core 決定（#338），本檔只負責姿勢。 */
import { TAIL_STATE_INDEX_MAP, deriveExpressionIndices } from '@shinuan/cat-rive-bridge';
import type { StageVmPatch } from './stage-controller';

/** 哈氣舞台值：mouth hiss_angry、tail fast_whip、look／turn 歸 0、眼皮依 deriveExpressionIndices(hissing)。 */
export function buildHissPatch(): StageVmPatch {
  const expr = deriveExpressionIndices(0, false, false, { hissing: true });
  return {
    coreAnimIndex: 0,
    isSleeping: false,
    isHealthCritical: false,
    tailStateIndex: TAIL_STATE_INDEX_MAP.fast_whip,
    eyelidExprIndex: expr.eyelidExprIndex,
    mouthExprIndex: expr.mouthExprIndex,
    blinkTrigger: false,
    lookX: 0,
    lookY: 0,
    turnDir: 0,
    petTilt: 0,
    localMotionIndex: 0,
  };
}
