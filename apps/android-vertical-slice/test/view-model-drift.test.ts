/**
 * Android 副本 view-model 防漂移測試（純 Node）。
 * 實際執行 Web 與 Android 兩份程式碼，對 FIXTURE-CORE 全部 20 組 seed 比對輸出完全一致，
 * 並以 Android 副本做 App 層單元測試（缺圖標示、命名邊界、選父母）。
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInitialFlowState, getSelectableParentPairs, type FlowAction, type FlowState, type ParentView } from '@shinuan/adoption-flow';
import { describe, expect, it } from 'vitest';
import * as webR1 from '../../web-vertical-slice/src/view-model/r1';
import * as andR1 from '../src/view-model/r1';
import * as webLive from '../../web-vertical-slice/src/boot/live-source';
import * as andLive from '../src/boot/live-source';
import * as webCatRoom from '../../web-vertical-slice/src/view-model/cat-room';
import * as webLitterRoom from '../../web-vertical-slice/src/view-model/litter-room';
import * as andLitterRoom from '../src/view-model/litter-room';
import * as andCatRoom from '../src/view-model/cat-room';
import * as webFlow from '../../web-vertical-slice/src/view-model/flow';
import * as webCard from '../../web-vertical-slice/src/view-model/kitten-card';
import * as webLabels from '../../web-vertical-slice/src/view-model/labels';
import * as webNaming from '../../web-vertical-slice/src/view-model/naming';
import * as webParents from '../../web-vertical-slice/src/view-model/parents';
import * as andFlow from '../src/view-model/flow';
import * as andCard from '../src/view-model/kitten-card';
import * as andLabels from '../src/view-model/labels';
import * as andNaming from '../src/view-model/naming';
import * as andParents from '../src/view-model/parents';

const fixtureJson: unknown = JSON.parse(readFileSync(join(import.meta.dirname, '..', '..', '..', 'packages', 'adoption-flow', 'fixtures', 'fixture-core.v1.json'), 'utf8'));
const web = webFlow.loadFixture(fixtureJson);
const and = andFlow.loadFixture(fixtureJson);

const FATHER = 'sys-exotic-m-cream-tabby';
const MOTHER = 'sys-exotic-f-tortoiseshell';
const SEEDS = Array.from({ length: 20 }, (_, i) => `vs-core-${String(i + 1).padStart(3, '0')}`);

function litter(src: typeof web.source, seed: string) {
  const r = src.getLitter(FATHER, MOTHER, seed);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

function walk(mod: typeof webFlow, src: typeof web.source, seed: string, name: string): { states: FlowState[]; errors: Array<string | null> } {
  let s = createInitialFlowState(src);
  const states: FlowState[] = [s];
  const errors: Array<string | null> = [];
  const plan: FlowAction[] = [
    { type: 'SELECT_PARENTS', fatherParentId: FATHER, motherParentId: MOTHER },
    { type: 'CONFIRM_PAIRING', litterSeed: seed },
    { type: 'VIEW_KITTEN', kittenId: `${seed}#kitten-0` },
    { type: 'CHOOSE_KITTEN' },
    { type: 'CONFIRM_NAME', name },
  ];
  for (const a of plan) {
    const r = mod.dispatch(src, s, a);
    errors.push(r.error === null ? null : mod.flowErrorText(r.error));
    s = r.state;
    states.push(s);
  }
  return { states, errors };
}

describe('Web / Android view-model 防漂移（FIXTURE-CORE 20 seed）', () => {
  it('fixture 含 20 組 seed 且順序為 vs-core-001～020', () => {
    expect(andFlow.seedsForPair(and.fixture, FATHER, MOTHER)).toEqual(SEEDS);
  });

  it('seedsForPair 一致（含反向配對與未知配對）', () => {
    for (const [f, m] of [[FATHER, MOTHER], [MOTHER, FATHER], ['x', 'y']] as const) {
      expect(andFlow.seedsForPair(and.fixture, f, m)).toEqual(webFlow.seedsForPair(web.fixture, f, m));
    }
  });

  for (const seed of SEEDS) {
    it(`${seed}：小貓卡片、警告、機率條、流程狀態逐項完全一致`, () => {
      const wl = litter(web.source, seed);
      const al = litter(and.source, seed);
      expect(al).toEqual(wl);
      expect(al.kittens.length).toBeGreaterThan(0);
      al.kittens.forEach((av, i) => {
        const wv = wl.kittens[i]!;
        expect(andCard.buildKittenCard(av)).toEqual(webCard.buildKittenCard(wv));
        expect(andCard.isRareKitten(av)).toBe(webCard.isRareKitten(wv));
        expect(andCard.placeholderLabel(av.placeholderWarnings)).toBe(webCard.placeholderLabel(wv.placeholderWarnings));
        expect(andCard.describePlaceholderActual(av.placeholderWarnings)).toBe(webCard.describePlaceholderActual(wv.placeholderWarnings));
        expect(andCard.compareWarnings(av.placeholderWarnings, wv.placeholderWarnings)).toEqual(webCard.compareWarnings(wv.placeholderWarnings, wv.placeholderWarnings));
        for (const t of av.kitten.geneticsSummaryTags) expect(andLabels.summaryTagLabel(t)).toBe(webLabels.summaryTagLabel(t));
        const g = av.kitten.genetics;
        expect(andLabels.kittenGenderLabel(g.gender ?? '')).toBe(webLabels.kittenGenderLabel(g.gender ?? ''));
        expect(andLabels.genderPairId(g.gender ?? '')).toBe(webLabels.genderPairId(g.gender ?? ''));
        expect(andLabels.coatPatternLabel(g.appearance.coatPattern)).toBe(webLabels.coatPatternLabel(g.appearance.coatPattern));
        if (g.coatLength !== undefined) expect(andLabels.coatLengthLabel(g.coatLength)).toBe(webLabels.coatLengthLabel(g.coatLength));
      });

      const wWalk = walk(webFlow, web.source, seed, '  小奶油  ');
      const aWalk = walk(andFlow, and.source, seed, '  小奶油  ');
      expect(aWalk.errors).toEqual(wWalk.errors);
      expect(aWalk.states).toEqual(wWalk.states);
      expect(aWalk.states[aWalk.states.length - 1]!.step).toBe('ADOPTED');

      const wPreview = wWalk.states[1]!.pairingPreview!;
      const aPreview = aWalk.states[1]!.pairingPreview!;
      expect(andFlow.probabilitySegments(aPreview)).toEqual(webFlow.probabilitySegments(wPreview));
      expect(andFlow.resetFlow(and.source, aWalk.states[5]!)).toEqual(webFlow.resetFlow(web.source, wWalk.states[5]!));
    });
  }

  it('標籤表、畫面標題、命名提示、父母清單一致', () => {
    expect(andLabels.SUMMARY_TAG_LABELS).toEqual(webLabels.SUMMARY_TAG_LABELS);
    expect(andLabels.COAT_PATTERN_LABELS).toEqual(webLabels.COAT_PATTERN_LABELS);
    expect(andLabels.COAT_LENGTH_LABELS).toEqual(webLabels.COAT_LENGTH_LABELS);
    expect(andLabels.WARNING_FIELD_LABELS).toEqual(webLabels.WARNING_FIELD_LABELS);
    expect(andLabels.RARE_SUMMARY_TAGS).toEqual(webLabels.RARE_SUMMARY_TAGS);
    expect(andLabels.RARE_COAT_PATTERNS).toEqual(webLabels.RARE_COAT_PATTERNS);
    for (const g of ['male', 'female', '', 'other']) {
      expect(andLabels.kittenGenderLabel(g)).toBe(webLabels.kittenGenderLabel(g));
      expect(andLabels.parentRoleLabel(g)).toBe(webLabels.parentRoleLabel(g));
      expect(andLabels.genderPairId(g)).toBe(webLabels.genderPairId(g));
    }
    expect(andFlow.SCREEN_TITLES).toEqual(webFlow.SCREEN_TITLES);
    expect(andNaming.PET_NAME_MAX_LENGTH_HINT).toBe(webNaming.PET_NAME_MAX_LENGTH_HINT);
    expect(andParents.PRESET_PARENTS).toEqual(webParents.PRESET_PARENTS);
    expect(andParents.BREEDS).toEqual(webParents.BREEDS);
    expect(andParents.LOCKED_LABEL).toBe(webParents.LOCKED_LABEL);
    const wp = getSelectableParentPairs(web.source);
    const ap = getSelectableParentPairs(and.source);
    expect(andParents.buildParentList(ap)).toEqual(webParents.buildParentList(wp));
    expect(andParents.buildParentList([])).toEqual(webParents.buildParentList([]));
    expect(andParents.isOfferedPair(ap, FATHER, MOTHER)).toBe(webParents.isOfferedPair(wp, FATHER, MOTHER));
    expect(andParents.isOfferedPair(ap, MOTHER, FATHER)).toBe(webParents.isOfferedPair(wp, MOTHER, FATHER));
  });

  it('命名邊界 0／1／12／13 字：Web 與 Android 結果一致', () => {
    for (const n of [0, 1, 12, 13]) {
      const name = '貓'.repeat(n);
      const w = walk(webFlow, web.source, 'vs-core-001', name);
      const a = walk(andFlow, and.source, 'vs-core-001', name);
      expect(a.errors).toEqual(w.errors);
      expect(a.states).toEqual(w.states);
    }
  });
});

describe('Android 副本 App 單元測試', () => {
  it('缺圖（placeholderWarnings）標示：帶 pattern_mask_missing 警告者顯示暫代文案，無警告者為 null', () => {
    // batch-06 遮罩入庫（#213）後夾具已無警告：vs-core-002 第 5 隻無警告；暫代文案以合成警告注入驗證。
    const views = litter(and.source, 'vs-core-002').kittens;
    expect(views[4]!.placeholderWarnings).toEqual([]);
    expect(andCard.buildKittenCard(views[4]!).placeholderLabel).toBeNull();
    const synthetic = [{ code: 'pattern_mask_missing', field: 'appearance.coatPattern', requested: 'tortoiseshell', fallback: 'solid', message: 'synthetic' }] as unknown as typeof views[number]['placeholderWarnings'];
    const k = { ...views[4]!, placeholderWarnings: synthetic };
    expect(k.placeholderWarnings.map((w) => [w.code, w.field, w.requested])).toEqual([['pattern_mask_missing', 'appearance.coatPattern', 'tortoiseshell']]);
    const card = andCard.buildKittenCard(k);
    expect(card.placeholderLabel).toBe('🎨 部分部位美術製作中（實際：花色 tortoiseshell）');
    expect(litter(and.source, 'vs-core-001').kittens.every((v) => v.placeholderWarnings.length === 0)).toBe(true);
    expect(card.placeholderLabel?.startsWith(andCard.PLACEHOLDER_LABEL_PREFIX)).toBe(true);
    expect(andCard.placeholderLabel([])).toBeNull();
    const clean = views.find((v) => v.placeholderWarnings.length === 0);
    if (clean !== undefined) expect(andCard.buildKittenCard(clean).placeholderLabel).toBeNull();
  });

  it('命名 0／1／12／13 字：僅 1～12 字可領養', () => {
    const expectOk = { 0: false, 1: true, 12: true, 13: false } as const;
    for (const n of [0, 1, 12, 13] as const) {
      const { states, errors } = walk(andFlow, and.source, 'vs-core-001', '貓'.repeat(n));
      const last = errors[errors.length - 1];
      if (expectOk[n]) {
        expect(last).toBeNull();
        expect(states[states.length - 1]!.step).toBe('ADOPTED');
        expect(states[states.length - 1]!.adopted?.name).toBe('貓'.repeat(n));
      } else {
        expect(last).toContain('INVALID_NAME');
        expect(states[states.length - 1]!.step).toBe('NAMING');
      }
    }
    expect(andNaming.PET_NAME_MAX_LENGTH_HINT).toBe('1～12 個字');
  });

  it('選父母：僅奶油加菲（公）與玳瑁加菲（母）可選，其餘顯示「美術製作中」', () => {
    const list = andParents.buildParentList(getSelectableParentPairs(and.source));
    const selectable = [...list.fathers, ...list.mothers].filter((c) => c.selectable);
    expect(list.selectableCount).toBe(2);
    expect(selectable.map((c) => [c.parentId, c.name])).toEqual([
      [FATHER, '奶油加菲'],
      [MOTHER, '玳瑁加菲'],
    ]);
    const locked = [...list.fathers, ...list.mothers].filter((c) => !c.selectable);
    expect(locked.length).toBe(andParents.PRESET_PARENTS.length - list.selectableCount);
    for (const c of locked) expect(c.lockedLabel).toBe('美術製作中');
  });
});

describe('#212 PR-3 段 B：R1 共用邏輯與 Web 位元組一致（AC-17）', () => {
  const read = (p: string): string => readFileSync(join(import.meta.dirname, '..', '..', p), 'utf8').replace(/\r\n/g, '\n');
  it('view-model/r1.ts 與 Web 完全相同', () => {
    expect(read('android-vertical-slice/src/view-model/r1.ts')).toBe(read('web-vertical-slice/src/view-model/r1.ts'));
    expect(Object.keys(andR1).sort()).toEqual(Object.keys(webR1).sort());
  });
  it('boot/live-source.ts 與 Web 完全相同', () => {
    expect(read('android-vertical-slice/src/boot/live-source.ts')).toBe(read('web-vertical-slice/src/boot/live-source.ts'));
    expect(Object.keys(andLive).sort()).toEqual(Object.keys(webLive).sort());
  });
});

describe('#201 貓屋：view-model/cat-room.ts 與 Web 位元組與行為一致', () => {
  const read = (p: string): string => readFileSync(join(import.meta.dirname, '..', '..', p), 'utf8').replace(/\r\n/g, '\n');
  const mk = (parentId: string, breedId: string, gender: 'male' | 'female'): ParentView =>
    ({ dataSource: 'CORE-SIM', parent: { parentId, name: parentId, breedId, gender }, displayAppearance: {}, placeholderWarnings: [], summaryTags: [] }) as unknown as ParentView;
  const cats = [...Array.from({ length: 7 }, (_, i) => mk(`m${i}`, 'exotic', 'male')), mk('m-d', 'domestic', 'male'), mk('f-r', 'ragdoll', 'female')];
  it('位元組一致且匯出鍵一致', () => {
    expect(read('android-vertical-slice/src/view-model/cat-room.ts')).toBe(read('web-vertical-slice/src/view-model/cat-room.ts'));
    expect(Object.keys(andCatRoom).sort()).toEqual(Object.keys(webCatRoom).sort());
  });
  it('常數、錨點、狀態轉移與畫面模型行為一致', () => {
    expect(andCatRoom.FATHER_ROOM_ANCHORS).toEqual(webCatRoom.FATHER_ROOM_ANCHORS);
    expect(andCatRoom.MOTHER_ROOM_ANCHORS).toEqual(webCatRoom.MOTHER_ROOM_ANCHORS);
    expect(andCatRoom.CAT_ROOM_ASSET_PATHS).toEqual(webCatRoom.CAT_ROOM_ASSET_PATHS);
    for (const role of ['father', 'mother'] as const) {
      for (const cur of [null, 'm5', 'f-r', 'zzz']) {
        const w = webCatRoom.createCatRoomState(role, cats, cur);
        const a = andCatRoom.createCatRoomState(role, cats, cur);
        expect(a).toEqual(w);
        expect(andCatRoom.buildCatRoomView(a)).toEqual(webCatRoom.buildCatRoomView(w));
        expect(andCatRoom.buildCatRoomView(andCatRoom.changeCatRoomPage(a, 1))).toEqual(webCatRoom.buildCatRoomView(webCatRoom.changeCatRoomPage(w, 1)));
        expect(andCatRoom.buildCatRoomView(andCatRoom.selectCatRoomBreed(a, 'domestic'))).toEqual(webCatRoom.buildCatRoomView(webCatRoom.selectCatRoomBreed(w, 'domestic')));
        expect(andCatRoom.selectCatInRoom(a, 'm1')).toEqual(webCatRoom.selectCatInRoom(w, 'm1'));
      }
    }
  });
  it('分頁旗標與品種選項文案雙端一致（不含隻數、單房隱藏頁碼）', () => {    const w = webCatRoom.buildCatRoomView(webCatRoom.createCatRoomState('father', cats, 'm0'));
    const a = andCatRoom.buildCatRoomView(andCatRoom.createCatRoomState('father', cats, 'm0'));
    expect([a.showRoomPagination, a.pageDots, a.canGoPrev, a.canGoNext]).toEqual([w.showRoomPagination, w.pageDots, w.canGoPrev, w.canGoNext]);
    expect(a.showRoomPagination).toBe(true);
    expect(a.breedOptions.map((o) => o.label)).toEqual(w.breedOptions.map((o) => o.label));
    expect(a.breedOptions.some((o) => o.label.includes('隻'))).toBe(false);
    const single = andCatRoom.buildCatRoomView(andCatRoom.selectCatRoomBreed(andCatRoom.createCatRoomState('father', cats, 'm0'), 'domestic'));
    expect([single.showRoomPagination, single.pageDots]).toEqual([false, []]);
  });
});

describe('#202 育兒房：litter-room.ts／naming.ts／r1.ts 與 Web 一致', () => {
  const read = (p: string): string => readFileSync(join(import.meta.dirname, '..', '..', p), 'utf8').replace(/\r\n/g, '\n');
  const kittenViews = litter(web.source, 'vs-core-001').kittens;
  const andKittenViews = litter(and.source, 'vs-core-001').kittens;
  const status = { limit: 3, localDate: '2026-12-14', littersGeneratedToday: 3, remainingLitters: 0, rollbackDetected: false, hasPendingLitter: true, canGenerateLitter: false, canAbandonPendingLitter: false, testMode: false };
  it('litter-room.ts 與 Web 位元組一致且匯出鍵一致', () => {
    expect(read('android-vertical-slice/src/view-model/litter-room.ts')).toBe(read('web-vertical-slice/src/view-model/litter-room.ts'));
    expect(Object.keys(andLitterRoom).sort()).toEqual(Object.keys(webLitterRoom).sort());
    expect(read('android-vertical-slice/src/view-model/r1.ts')).toBe(read('web-vertical-slice/src/view-model/r1.ts'));
    expect(andR1.ABANDON_CONFIRM_TEXT).toBe('此胎貓咪將由其他玩家領養，確定要尋找下一段緣分嗎？');
  });
  it('常數、錨點、選取狀態與畫面模型行為一致', () => {
    expect(andLitterRoom.LITTER_ROOM_PARENT_ANCHORS).toEqual(webLitterRoom.LITTER_ROOM_PARENT_ANCHORS);
    expect(andLitterRoom.LITTER_ROOM_KITTEN_ANCHORS).toEqual(webLitterRoom.LITTER_ROOM_KITTEN_ANCHORS);
    expect(andLitterRoom.LITTER_ROOM_ASSET_PATHS).toEqual(webLitterRoom.LITTER_ROOM_ASSET_PATHS);
    expect(andLitterRoom.LITTER_ROOM_BASE_ASPECT).toEqual(webLitterRoom.LITTER_ROOM_BASE_ASPECT);
    const ws = webLitterRoom.createLitterRoomState(kittenViews);
    const as = andLitterRoom.createLitterRoomState(andKittenViews);
    expect(as).toEqual(ws);
    const last = kittenViews[kittenViews.length - 1]!.kitten.kittenId;
    expect(andLitterRoom.selectLitterKitten(as, andKittenViews, last)).toEqual(webLitterRoom.selectLitterKitten(ws, kittenViews, last));
    for (const s of [null, status, { ...status, remainingLitters: 2 }, { ...status, testMode: true }]) {
      expect(andLitterRoom.buildLitterRoomView(as, andKittenViews, s)).toEqual(webLitterRoom.buildLitterRoomView(ws, kittenViews, s));
    }
  });
  it('naming.ts 隨機字庫與輪換函式雙端一致', () => {
    expect(andNaming.RANDOM_PET_NAMES).toEqual(webNaming.RANDOM_PET_NAMES);
    for (const [cur, i] of [['', 0], ['麻糬', 0], ['布丁', 39], ['  奶酪 ', -3], ['', 123]] as const) {
      expect(andNaming.pickNextRandomPetName(cur, i)).toBe(webNaming.pickNextRandomPetName(cur, i));
    }
  });
  it('naming.ts getPetNameErrorMessage 對同一組輸入雙端輸出相同', () => {
    const inputs = ['', '   ', '麻糬', '  麻糬  ', '一二三四五六七八九十甲乙', '一二三四五六七八九十甲乙丙', '小\u0007貓', '小\u0000貓', '小‮貓', '⁦貓⁩', '​', '🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱🐱'];
    for (const s of inputs) {
      expect(andNaming.getPetNameErrorMessage(s)).toBe(webNaming.getPetNameErrorMessage(s));
    }
    expect(andNaming.getPetNameErrorMessage('')).toBe('名字不能是空的喔');
    expect(andNaming.getPetNameErrorMessage('一二三四五六七八九十甲乙丙')).toBe('名字最多 12 個字喔');
    expect(andNaming.getPetNameErrorMessage('麻糬')).toBeNull();
  });
});
