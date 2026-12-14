/**
 * SCR-ADOPT-02A／02B 貓屋 view-model（#201）：性別隔離、6 品種、進房聚焦、分頁（>5 隻 mock）、雙向選取、資訊卡、錨點、manifest 一致性。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ParentView } from '@shinuan/adoption-flow';
import { describe, expect, it } from 'vitest';
import {
  CAT_ROOM_ASSET_PATHS,
  CAT_ROOM_BASE_ASPECT,
  CAT_ROOM_PAGE_SIZE,
  FATHER_ROOM_ANCHORS,
  MOTHER_ROOM_ANCHORS,
  buildCatRoomView,
  catRoomBackgroundPath,
  changeCatRoomPage,
  createCatRoomState,
  selectCatInRoom,
  selectCatRoomBreed,
} from '../src/view-model/cat-room';
import { BREEDS } from '../src/view-model/parents';

function mk(parentId: string, breedId: string, gender: 'male' | 'female', summaryTags: string[] = [], warnings: unknown[] = []): ParentView {
  return {
    dataSource: 'CORE-SIM',
    parent: { parentId, name: `貓-${parentId}`, breedId, gender },
    displayAppearance: {},
    placeholderWarnings: warnings,
    summaryTags,
  } as unknown as ParentView;
}

/** 測試用 mock：公 exotic 7 隻（>5）、公 domestic 3 隻、母 exotic 5 隻（剛好 5）、母 ragdoll 1 隻。 */
const MALE_EXOTIC = Array.from({ length: 7 }, (_, i) => mk(`m-ex-${i + 1}`, 'exotic', 'male', i === 0 ? ['rare_male_calico_easter_egg'] : []));
const MALE_DOM = Array.from({ length: 3 }, (_, i) => mk(`m-dom-${i + 1}`, 'domestic', 'male'));
const FEMALE_EXOTIC = Array.from({ length: 5 }, (_, i) => mk(`f-ex-${i + 1}`, 'exotic', 'female'));
const FEMALE_RAG = [mk('f-rag-1', 'ragdoll', 'female', [], [{ code: 'pattern_mask_missing' }])];
const ALL = [...MALE_EXOTIC, ...FEMALE_EXOTIC, ...MALE_DOM, ...FEMALE_RAG];

describe('常數與錨點', () => {
  it('每房 5 隻、基準比例 768×1376、兩房各 5 個百分比錨點', () => {
    expect(CAT_ROOM_PAGE_SIZE).toBe(5);
    expect(CAT_ROOM_BASE_ASPECT).toEqual({ width: 768, height: 1376 });
    for (const set of [FATHER_ROOM_ANCHORS, MOTHER_ROOM_ANCHORS]) {
      expect(set).toHaveLength(5);
      for (const a of set) {
        expect(a.xPct).toBeGreaterThanOrEqual(0);
        expect(a.xPct).toBeLessThanOrEqual(100);
        expect(a.yPct).toBeGreaterThanOrEqual(10);
        expect(a.yPct).toBeLessThanOrEqual(80);
        expect(a.scale).toBeGreaterThan(0);
      }
      expect(set.filter((a) => a.hasSleepZzz)).toHaveLength(1);
      expect(new Set(set.map((a) => a.id)).size).toBe(5);
    }
    expect(FATHER_ROOM_ANCHORS[0]!.hasSleepZzz).toBe(true);
    expect(MOTHER_ROOM_ANCHORS[0]!.id).toBe('woven_basket');
  });
  it('品種為 6 大基礎品種且順序固定', () => {
    expect(BREEDS.map((b) => b.id)).toEqual(['domestic', 'munchkin', 'ragdoll', 'british_shorthair', 'exotic', 'maine_coon']);
  });
});

describe('createCatRoomState（性別隔離與進房聚焦）', () => {
  it('爸爸貓屋僅含公、媽媽貓屋僅含母', () => {
    expect(createCatRoomState('father', ALL, null).cats.every((v) => v.parent.gender === 'male')).toBe(true);
    expect(createCatRoomState('mother', ALL, null).cats.every((v) => v.parent.gender === 'female')).toBe(true);
    expect(createCatRoomState('father', ALL, null).cats).toHaveLength(10);
    expect(createCatRoomState('mother', ALL, null).cats).toHaveLength(6);
  });
  it('currentParentId 所屬品種與房頁並聚焦（第 6 隻 → 房間 2/2）', () => {
    const s = createCatRoomState('father', ALL, 'm-ex-6');
    expect(s).toMatchObject({ breedId: 'exotic', page: 1, selectedParentId: 'm-ex-6' });
    expect(buildCatRoomView(s).pageLabel).toBe('房間 2/2');
    expect(createCatRoomState('father', ALL, 'm-ex-5')).toMatchObject({ page: 0, selectedParentId: 'm-ex-5' });
  });
  it('currentParentId 不在清單（含錯性別、null）退回第一個有貓的品種第 1 頁第 1 隻', () => {
    for (const id of ['nope', 'f-ex-1', null]) {
      expect(createCatRoomState('father', ALL, id)).toMatchObject({ breedId: 'domestic', page: 0, selectedParentId: 'm-dom-1' });
    }
    expect(createCatRoomState('mother', ALL, null)).toMatchObject({ breedId: 'ragdoll', selectedParentId: 'f-rag-1' });
  });
  it('候選為空時不丟例外、無選取、無資訊卡', () => {
    const s = createCatRoomState('father', [], null);
    expect(s.selectedParentId).toBeNull();
    const v = buildCatRoomView(s);
    expect(v.infoCard).toBeNull();
    expect(v.slots).toEqual([]);
    expect(v.pageLabel).toBe('房間 1/1');
  });
});

describe('品種切換與分頁（>5 隻 mock）', () => {
  it('7 隻：房間 1/2 有 5 隻且顯示箭頭；右切到房間 2/2 有 2 隻並聚焦第 1 隻；不越界', () => {
    let s = createCatRoomState('father', ALL, 'm-ex-1');
    let v = buildCatRoomView(s);
    expect(v.pageLabel).toBe('房間 1/2');
    expect(v.showRoomNavArrows).toBe(true);
    expect([v.canGoPrev, v.canGoNext]).toEqual([false, true]);
    expect(v.slots).toHaveLength(5);
    expect(changeCatRoomPage(s, -1)).toBe(s);
    s = changeCatRoomPage(s, 1);
    v = buildCatRoomView(s);
    expect(v.pageLabel).toBe('房間 2/2');
    expect(v.slots.map((x) => x.parentId)).toEqual(['m-ex-6', 'm-ex-7']);
    expect(v.selectedParentId).toBe('m-ex-6');
    expect([v.canGoPrev, v.canGoNext]).toEqual([true, false]);
    expect(changeCatRoomPage(s, 1)).toBe(s);
    s = changeCatRoomPage(s, -1);
    expect(buildCatRoomView(s).selectedParentId).toBe('m-ex-1');
  });
  it('<=5 隻（3 隻、剛好 5 隻）顯示「房間 1/1」且隱藏箭頭', () => {
    const v3 = buildCatRoomView(createCatRoomState('father', ALL, 'm-dom-1'));
    expect([v3.pageLabel, v3.showRoomNavArrows, v3.totalPages]).toEqual(['房間 1/1', false, 1]);
    const v5 = buildCatRoomView(createCatRoomState('mother', ALL, 'f-ex-1'));
    expect([v5.pageLabel, v5.showRoomNavArrows, v5.slots.length]).toEqual(['房間 1/1', false, 5]);
  });
  it('切換品種：頁碼重置為 0 並聚焦第 1 隻；0 隻品種為 1/1 且無選取；未知品種不變', () => {
    let s = createCatRoomState('father', ALL, 'm-ex-7');
    s = selectCatRoomBreed(s, 'domestic');
    expect(s).toMatchObject({ breedId: 'domestic', page: 0, selectedParentId: 'm-dom-1' });
    s = selectCatRoomBreed(s, 'munchkin');
    const v = buildCatRoomView(s);
    expect([v.pageLabel, v.selectedParentId, v.infoCard, v.showRoomNavArrows]).toEqual(['房間 1/1', null, null, false]);
    expect(selectCatRoomBreed(s, 'unknown')).toBe(s);
    const back = selectCatRoomBreed(createCatRoomState('father', ALL, 'm-ex-7'), 'exotic');
    expect(back).toMatchObject({ page: 0, selectedParentId: 'm-ex-1' });
  });
  it('分頁顯示旗標與點點指示器：totalPages<=1 隱藏；多房顯示並標示當前頁與首末頁箭頭', () => {
    const one = buildCatRoomView(createCatRoomState('father', ALL, 'm-dom-1'));
    expect([one.showRoomPagination, one.showRoomNavArrows, one.pageDots, one.canGoPrev, one.canGoNext]).toEqual([false, false, [], false, false]);
    let s = createCatRoomState('father', ALL, 'm-ex-1');
    let v = buildCatRoomView(s);
    expect([v.showRoomPagination, v.canGoPrev, v.canGoNext]).toEqual([true, false, true]);
    expect(v.pageDots).toEqual([{ index: 0, active: true }, { index: 1, active: false }]);
    s = changeCatRoomPage(s, 1);
    v = buildCatRoomView(s);
    expect([v.canGoPrev, v.canGoNext]).toEqual([true, false]);
    expect(v.pageDots.map((d) => d.active)).toEqual([false, true]);
  });
  it('品種選項為 6 項、僅顯示中文名（不含隻數），不含「全部品種」', () => {
    const v = buildCatRoomView(createCatRoomState('father', ALL, 'm-ex-1'));
    expect(v.breedOptions).toHaveLength(6);
    expect(v.breedOptions.map((o) => o.count)).toEqual([3, 0, 0, 0, 7, 0]);
    expect(v.breedOptions.filter((o) => o.active).map((o) => o.breedId)).toEqual(['exotic']);
    expect(v.breedOptions.some((o) => o.label.includes('隻'))).toBe(false);
    expect(v.breedOptions.map((o) => o.label)).toEqual(BREEDS.map((b) => b.displayName));
    expect(v.breedCapsuleLabel).toBe(v.breedName);
  });
});

describe('選取同步與資訊卡', () => {
  it('selectCatInRoom：當房貓咪可選、非當房或未知 id 不變；slots 光圈／睡眠標記跟隨', () => {
    const s0 = createCatRoomState('father', ALL, 'm-ex-1');
    const s1 = selectCatInRoom(s0, 'm-ex-3');
    const v = buildCatRoomView(s1);
    expect(v.slots.filter((x) => x.showSelectionFx).map((x) => x.parentId)).toEqual(['m-ex-3']);
    expect(v.slots[0]!.showSleepZzz).toBe(true);
    expect(v.slots.filter((x) => x.showSleepZzz)).toHaveLength(1);
    expect(v.slots.map((x) => x.anchor.id)).toEqual(FATHER_ROOM_ANCHORS.map((a) => a.id));
    expect(selectCatInRoom(s1, 'm-ex-7')).toBe(s1);
    expect(selectCatInRoom(s1, 'nope')).toBe(s1);
  });
  it('資訊卡：角色標籤、貓名、品種、經 labels 轉譯之基因標籤、按鈕文案', () => {
    const f = buildCatRoomView(createCatRoomState('father', ALL, 'm-ex-1')).infoCard!;
    expect(f).toMatchObject({ roleLabel: '♂ 爸爸候選', name: '貓-m-ex-1', breedLabel: '異國短/長毛 (加菲/喜馬拉雅)', confirmLabel: '選牠當爸爸', hasPlaceholderWarning: false });
    expect(f.summaryTagLabels).toHaveLength(1);
    expect(f.summaryTagLabels[0]).not.toBe('rare_male_calico_easter_egg');
    const m = buildCatRoomView(createCatRoomState('mother', ALL, 'f-rag-1')).infoCard!;
    expect(m).toMatchObject({ roleLabel: '♀ 媽媽候選', confirmLabel: '選牠當媽媽', hasPlaceholderWarning: true });
    expect(m.placeholderWarnings).toHaveLength(1);
  });
  it('標題與背景：爸爸／媽媽貓屋', () => {
    expect(buildCatRoomView(createCatRoomState('father', ALL, null)).title).toBe('爸爸貓屋');
    expect(buildCatRoomView(createCatRoomState('mother', ALL, null)).title).toBe('媽媽貓屋');
    expect(catRoomBackgroundPath('father')).toContain('father_room');
    expect(catRoomBackgroundPath('mother')).toContain('mother_room');
  });
});

describe('manifest.json 資產路徑一致性（D0）', () => {
  const manifest = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', '..', 'assets', 'scene', 'manifest.json'), 'utf8')) as { assets: Array<{ path: string }> };
  const paths = new Set(manifest.assets.map((a) => a.path));
  it('貓屋引用之背景與圖示皆登錄於 assets/scene/manifest.json', () => {
    for (const p of Object.values(CAT_ROOM_ASSET_PATHS)) expect(paths.has(p), p).toBe(true);
  });
});
