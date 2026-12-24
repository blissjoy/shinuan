/** 網頁版哈氣姿勢；是否哈氣由 Game Core 決定，次數、時間窗與冷卻的測試在 game-core 與共用養成流程（#338）。 */
import { describe, expect, it } from 'vitest';
import { EYELID_EXPR_INDEX_MAP, MOUTH_EXPR_INDEX_MAP, TAIL_STATE_INDEX_MAP } from '../../../packages/cat-rive-bridge/src/index';
import { buildHissPatch } from '../src/rive-stage/hiss-pose';

describe('hiss-pose', () => {
  it('哈氣舞台值', () => {
    const p = buildHissPatch();
    expect(p.mouthExprIndex).toBe(MOUTH_EXPR_INDEX_MAP.hiss_angry);
    expect(p.tailStateIndex).toBe(TAIL_STATE_INDEX_MAP.fast_whip);
    expect(p.eyelidExprIndex).toBe(EYELID_EXPR_INDEX_MAP.neutral);
    expect([p.lookX, p.lookY, p.turnDir, p.coreAnimIndex]).toEqual([0, 0, 0, 0]);
  });
});
