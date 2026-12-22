/**
 * 網頁版連戳哈氣計數（注入時間）。開發自測，不等於獨立 QA 驗收。
 */
import { describe, expect, it } from 'vitest';
import { EYELID_EXPR_INDEX_MAP, MOUTH_EXPR_INDEX_MAP, TAIL_STATE_INDEX_MAP } from '../../../packages/cat-rive-bridge/src/index';
import { HISS_COOLDOWN_MS, HISS_MS, buildHissPatch, composeHissPoke, createPokeHissTracker } from '../src/rive-stage/poke-hiss';

function make() {
  let t = 1000;
  const tr = createPokeHissTracker(() => t);
  return { tr, adv: (ms: number) => { t += ms; } };
}

describe('poke-hiss', () => {
  it('第 4 次戳觸發哈氣，前 3 次不觸發', () => {
    const { tr, adv } = make();
    for (let i = 0; i < 3; i++) { expect(tr.poke('back')).toBe('normal'); adv(1000); }
    expect(tr.poke('back')).toBe('hiss');
    expect(tr.isHissing()).toBe(true);
  });
  it('超過 10 秒窗外不累計；恰 10 秒為閉區間仍計', () => {
    const a = make();
    a.tr.poke('back'); a.tr.poke('back'); a.tr.poke('back');
    a.adv(10_001);
    expect(a.tr.poke('back')).toBe('normal');
    const b = make();
    b.tr.poke('tail'); b.adv(5000); b.tr.poke('tail'); b.tr.poke('tail');
    b.adv(5000);
    expect(b.tr.poke('tail')).toBe('hiss');
  });
  it('head 不計', () => {
    const { tr } = make();
    for (let i = 0; i < 6; i++) expect(tr.poke('head')).toBe('normal');
    expect(tr.poke('back')).toBe('normal');
  });
  it('back／tail 混合可觸發', () => {
    const { tr } = make();
    tr.poke('back'); tr.poke('tail'); tr.poke('back');
    expect(tr.poke('tail')).toBe('hiss');
  });
  it('哈氣中與冷卻中不計，冷卻後可再觸發', () => {
    const { tr, adv } = make();
    for (let i = 0; i < 4; i++) tr.poke('back');
    adv(1000);
    expect(tr.poke('back')).toBe('ignored');
    adv(HISS_MS); // 哈氣結束，冷卻中
    expect(tr.isHissing()).toBe(false);
    for (let i = 0; i < 6; i++) expect(tr.poke('back')).toBe('normal');
    adv(HISS_COOLDOWN_MS + 1);
    for (let i = 0; i < 3; i++) expect(tr.poke('back')).toBe('normal');
    expect(tr.poke('back')).toBe('hiss');
  });
  it('睡覺取消哈氣', () => {
    const { tr } = make();
    for (let i = 0; i < 4; i++) tr.poke('tail');
    expect(tr.isHissing()).toBe(true);
    tr.cancel();
    expect(tr.isHissing()).toBe(false);
  });
  it('哈氣舞台值', () => {
    const p = buildHissPatch();
    expect(p.mouthExprIndex).toBe(MOUTH_EXPR_INDEX_MAP.hiss_angry);
    expect(p.tailStateIndex).toBe(TAIL_STATE_INDEX_MAP.fast_whip);
    expect(p.eyelidExprIndex).toBe(EYELID_EXPR_INDEX_MAP.neutral);
    expect([p.lookX, p.lookY, p.turnDir, p.coreAnimIndex]).toEqual([0, 0, 0, 0]);
  });
  it('哈氣中點擊：保留摸摸 pose、嘴型哈氣、尾巴 fast_whip、不眨眼', () => {
    const pose = { isHealthCritical: false, mouthExprIndex: 0, turnDir: 0, localMotionIndex: 0, coreAnimIndex: 5, eyelidExprIndex: 1, petTilt: 0.3, lookX: 0.2, lookY: -0.1, tailStateIndex: 2, blinkTrigger: true, isSleeping: false };
    const p = composeHissPoke(pose);
    expect(p.coreAnimIndex).toBe(5);
    expect([p.petTilt, p.lookX, p.lookY]).toEqual([0.3, 0.2, -0.1]);
    expect(p.mouthExprIndex).toBe(MOUTH_EXPR_INDEX_MAP.hiss_angry);
    expect(p.tailStateIndex).toBe(TAIL_STATE_INDEX_MAP.fast_whip);
    expect(p.blinkTrigger).toBe(false);
  });
  it('哈氣中連點不計戳、不延長哈氣，4 秒仍結束', () => {
    const { tr, adv } = make();
    for (let i = 0; i < 4; i++) tr.poke('back');
    for (let i = 0; i < 5; i++) { adv(700); expect(tr.poke(i % 2 ? 'tail' : 'back')).toBe('ignored'); }
    expect(tr.isHissing()).toBe(true); // 3500ms
    adv(501); // 4001ms
    expect(tr.isHissing()).toBe(false);
    // 哈氣中的點擊不進計數：結束後仍在冷卻（自觸發起 4000+15000）
    expect(tr.poke('back')).toBe('normal');
    adv(HISS_COOLDOWN_MS - 4600);
    for (let i = 0; i < 6; i++) expect(tr.poke('back')).toBe('normal');
  });
});
