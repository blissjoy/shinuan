/**
 * Android 副本 SCR-ADOPT-01 中控台 view-model（#232 PR-2）：與 Web 位元組一致，並重跑同組單元測試。
 */
import type { ParentView, PairingPreviewView } from '@shinuan/adoption-flow';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PREVIEW_SLOT_COUNT, buildPreviewSlots, buildProbabilityBar, padTopCoats, parentSummaryTagLabels, parentsByGender, swapParentsActions, type TopCoat } from '../src/view-model/hub';

const coat = (key: string): TopCoat => ({ coatColorKey: key }) as unknown as TopCoat;
const [c0, c1, c2, c3] = [coat('a'), coat('b'), coat('c'), coat('d')] as const;

describe('hub.ts 與 Web 完全相同', () => {
  const read = (p: string): string => readFileSync(join(import.meta.dirname, '..', '..', p), 'utf8').replace(/\r\n/g, '\n');
  it('view-model/hub.ts 位元組一致', () => {
    expect(read('android-vertical-slice/src/view-model/hub.ts')).toBe(read('web-vertical-slice/src/view-model/hub.ts'));
  });
});

describe('padTopCoats（補滿 3 格）', () => {
  it('1 色→[c0,c0,c0]；2 色→[c0,c1,c0]；3 色→[c0,c1,c2]；超過 3 色只取前 3', () => {
    expect(padTopCoats([c0])).toEqual([c0, c0, c0]);
    expect(padTopCoats([c0, c1])).toEqual([c0, c1, c0]);
    expect(padTopCoats([c0, c1, c2])).toEqual([c0, c1, c2]);
    expect(padTopCoats([c0, c1, c2, c3])).toEqual([c0, c1, c2]);
  });
  it('空陣列安全後備且不丟例外；結果已凍結', () => {
    expect(() => padTopCoats([])).not.toThrow();
    expect(padTopCoats([])).toEqual([]);
    expect(Object.isFrozen(padTopCoats([c0]))).toBe(true);
  });
});

describe('buildPreviewSlots（5 格）', () => {
  it('前 3 格為代表花色、第 4／5 格為問號未解鎖', () => {
    const slots = buildPreviewSlots([c0, c1]);
    expect(slots).toHaveLength(PREVIEW_SLOT_COUNT);
    expect(slots.map((s) => s.kind)).toEqual(['coat', 'coat', 'coat', 'mystery', 'mystery']);
    expect(slots.map((s) => s.index)).toEqual([0, 1, 2, 3, 4]);
    expect(slots[2]).toMatchObject({ kind: 'coat', coat: c0 });
  });
  it('空陣列時 5 格皆為問號格', () => {
    expect(buildPreviewSlots([]).map((s) => s.kind)).toEqual(['mystery', 'mystery', 'mystery', 'mystery', 'mystery']);
  });
});

describe('buildProbabilityBar（機率條）', () => {
  const preview = (probability: object): PairingPreviewView => ({ probability }) as unknown as PairingPreviewView;
  it('異色系三段：像爸爸色／像媽媽色／驚喜新色，寬度加總 100', () => {
    const bar = buildProbabilityBar(preview({ sameFamily: false, likeFatherPct: 40, likeMotherPct: 35, surprisePct: 25 }));
    expect(bar.map((s) => [s.key, s.pct, s.widthPct])).toEqual([
      ['likeFather', 40, 40],
      ['likeMother', 35, 35],
      ['surprise', 25, 25],
    ]);
  });
  it('同色系兩段；加總為 0 時寬度皆 0（不除以零）', () => {
    expect(buildProbabilityBar(preview({ sameFamily: true, likeBothPct: 70, surprisePct: 30 })).map((s) => s.key)).toEqual(['likeBoth', 'surprise']);
    expect(buildProbabilityBar(preview({ sameFamily: true, likeBothPct: 0, surprisePct: 0 })).map((s) => s.widthPct)).toEqual([0, 0]);
  });
});

describe('換貓序列與單一性別清單', () => {
  it('swapParentsActions＝[BACK, SELECT_PARENTS(新配對)]', () => {
    expect(swapParentsActions('f1', 'm1')).toEqual([{ type: 'BACK' }, { type: 'SELECT_PARENTS', fatherParentId: 'f1', motherParentId: 'm1' }]);
  });
  const view = (parentId: string, gender: string, summaryTags: string[] = []): ParentView => ({ parent: { parentId, gender }, summaryTags }) as unknown as ParentView;
  it('parentsByGender 依性別過濾並保持順序', () => {
    const views = [view('a', 'male'), view('b', 'female'), view('c', 'male')];
    expect(parentsByGender(views, 'male').map((v) => v.parent.parentId)).toEqual(['a', 'c']);
    expect(parentsByGender(views, 'female').map((v) => v.parent.parentId)).toEqual(['b']);
    expect(parentsByGender([], 'male')).toEqual([]);
  });
  it('parentSummaryTagLabels 轉譯已知標籤、未知原樣、空陣列回空', () => {
    expect(parentSummaryTagLabels(view('a', 'male', ['tortoiseshell_expression', 'unknown_tag']))).toEqual(['玳瑁', 'unknown_tag']);
    expect(parentSummaryTagLabels(view('a', 'male'))).toEqual([]);
  });
});
