/** SCR-ADOPT-01 中控台（Android 專屬純邏輯）單元測試（#232 PR-2；不載入 react-native）。 */
import type { FlowState, ParentPairView, ParentView, R1LitterStatus } from '@shinuan/adoption-flow';
import { describe, expect, it } from 'vitest';
import { birthDisabled, buildPickCandidates, canConfirmParent, freeQuotaBadgeText, hubReady } from '../src/hub/hub-logic';

const status = (remaining: number, testMode = false): R1LitterStatus => ({ remainingLitters: remaining, limit: 3, testMode }) as unknown as R1LitterStatus;
const pv = (parentId: string, gender: 'male' | 'female'): ParentView => ({ parent: { parentId, gender, name: parentId, breedId: 'exotic' } }) as unknown as ParentView;
const pair = (fatherParentId: string, motherParentId: string): ParentPairView => ({ fatherParentId, motherParentId }) as unknown as ParentPairView;

describe('freeQuotaBadgeText', () => {
  it('顯示「今日免費 X/3 胎」；未啟用 R1 為 null；測試模式不限', () => {
    expect(freeQuotaBadgeText(status(2))).toBe('今日免費 2/3 胎');
    expect(freeQuotaBadgeText(null)).toBeNull();
    expect(freeQuotaBadgeText(status(0, true))).toBe('今日免費 不限');
  });
});

describe('birthDisabled', () => {
  it('額度 0 且無待領養胎可續時禁用；可續、測試模式、未啟用 R1 不禁用', () => {
    expect(birthDisabled(status(0), false)).toBe(true);
    expect(birthDisabled(status(0), true)).toBe(false);
    expect(birthDisabled(status(0, true), false)).toBe(false);
    expect(birthDisabled(status(1), false)).toBe(false);
    expect(birthDisabled(null, false)).toBe(false);
  });
});

describe('buildPickCandidates（單一性別挑選）', () => {
  const views = [pv('f1', 'male'), pv('f2', 'male'), pv('m1', 'female'), pv('m2', 'female')];
  const pairs = [pair('f1', 'm1'), pair('f2', 'm1')];
  it('只列同性別，標示目前選定者與是否為合法配對', () => {
    const list = buildPickCandidates(views, pairs, 'father', 'f1', 'm1');
    expect(list.map((c) => c.view.parent.parentId)).toEqual(['f1', 'f2']);
    expect(list.map((c) => c.isCurrent)).toEqual([true, false]);
    expect(list.every((c) => c.selectable)).toBe(true);
    const moms = buildPickCandidates(views, pairs, 'mother', 'f1', 'm1');
    expect(moms.map((c) => [c.view.parent.parentId, c.selectable])).toEqual([
      ['m1', true],
      ['m2', false],
    ]);
  });
});

describe('canConfirmParent（貓屋確認鈕可用性，R1 Blocking 1）', () => {
  const pairs = [pair('f1', 'm1'), pair('f2', 'm1')];
  it('爸爸貓屋：選定爸爸與目前媽媽須為合法配對', () => {
    expect(canConfirmParent(pairs, 'father', 'f1', 'f1', 'm1')).toBe(true);
    expect(canConfirmParent(pairs, 'father', 'f2', 'f1', 'm1')).toBe(true);
    expect(canConfirmParent(pairs, 'father', 'f3', 'f1', 'm1')).toBe(false);
    expect(canConfirmParent(pairs, 'father', 'f2', 'f1', 'm2')).toBe(false);
  });
  it('媽媽貓屋：選定媽媽與目前爸爸須為合法配對', () => {
    expect(canConfirmParent(pairs, 'mother', 'm1', 'f1', 'm1')).toBe(true);
    expect(canConfirmParent(pairs, 'mother', 'm2', 'f1', 'm1')).toBe(false);
  });
});

describe('hubReady', () => {
  it('需有 parents 與 pairingPreview', () => {
    expect(hubReady({ parents: null, pairingPreview: null } as unknown as FlowState)).toBe(false);
    expect(hubReady({ parents: {}, pairingPreview: {} } as unknown as FlowState)).toBe(true);
  });
});
