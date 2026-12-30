/**
 * 純 TS 檢視層：選父母（F-2、E2）、一胎卡片（F-5、E8）、流程／重置、seed 清單（E5）、機率條、版面與 token。
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { FLOW_STEPS, createInitialFlowState, getSelectableParentPairs, type FlowAction, type FlowState, type KittenView } from '@shinuan/adoption-flow';
import { SLOT_NAMES } from '@shinuan/cat-compositor';
import { describe, expect, it } from 'vitest';
import fixtureJson from '../../../packages/adoption-flow/fixtures/fixture-core.v1.json';
import breedsJson from '../../../content/genetics/breeds.v1.json';
import presetParentsJson from '../../../content/genetics/preset-parents.v1.json';
import { SCREEN_TITLES, dispatch, flowErrorText, loadFixture, probabilitySegments, resetFlow, screenOf, seedsForPair } from '../src/view-model/flow';
import { PLACEHOLDER_LABEL_PREFIX, buildKittenCard, compareWarnings, placeholderLabel } from '../src/view-model/kitten-card';
import { SUMMARY_TAG_LABELS, kittenGenderLabel, summaryTagLabel } from '../src/view-model/labels';
import { PET_NAME_MAX_LENGTH_HINT } from '../src/view-model/naming';
import { LOCKED_LABEL, PRESET_PARENTS, buildParentList, isOfferedPair, parentName } from '../src/view-model/parents';
import { REST_POSE_SLOTS, buildCardSnapshotLayout, buildFaceOverlayLayers, resolveBodyVariant, resolveHeadVariant } from '../src/view-model/snapshot-layout';
import { UI_TOKENS, buildCssVariables, buildTokenStylesheet, cssVarName, knownPairIds, pairClass, tokenVar } from '../src/view-model/ui-tokens';

const { fixture, source } = loadFixture(fixtureJson);
const FATHER = 'sys-exotic-m-cream-tabby';
const MOTHER = 'sys-exotic-f-tortoiseshell';

function litterOf(seed: string) {
  const r = source.getLitter(FATHER, MOTHER, seed);
  if (!r.ok) throw new Error(r.error.message);
  return r.value;
}

describe('選父母（F-2、E2）', () => {
  const pairs = getSelectableParentPairs(source);
  const list = buildParentList(pairs);

  it('預設父母依性別分列，名稱唯讀取自 preset-parents.v1.json', () => {
    const raw = (presetParentsJson as unknown as { parents: Array<{ parentId: string; name: string; gender: string }> }).parents;
    expect(PRESET_PARENTS.length).toBe(raw.length);
    expect(list.fathers.map((c) => c.parentId)).toEqual(raw.filter((p) => p.gender === 'male').map((p) => p.parentId));
    expect(list.mothers.map((c) => c.parentId)).toEqual(raw.filter((p) => p.gender === 'female').map((p) => p.parentId));
    for (const c of [...list.fathers, ...list.mothers]) expect(c.name).toBe(raw.find((p) => p.parentId === c.parentId)!.name);
  });

  it('只有奶油加菲（公）與玳瑁加菲（母）可選；其餘顯示「美術製作中」不可選', () => {
    expect(list.selectableCount).toBe(2);
    const selectable = [...list.fathers, ...list.mothers].filter((c) => c.selectable);
    expect(selectable.map((c) => [c.parentId, c.name])).toEqual([
      [FATHER, '奶油加菲'],
      [MOTHER, '玳瑁加菲'],
    ]);
    const locked = [...list.fathers, ...list.mothers].filter((c) => !c.selectable);
    const rawTotal = (presetParentsJson as unknown as { parents: unknown[] }).parents.length;
    expect(locked.length).toBe(rawTotal - list.selectableCount);
    for (const c of locked) expect(c.lockedLabel).toBe(LOCKED_LABEL);
    expect(LOCKED_LABEL).toBe('美術製作中');
  });

  it('品種中文名取自 breeds.v1.json displayName；父母卡片不含任何特徵標籤欄位（E2）', () => {
    const breeds = (breedsJson as unknown as { breeds: Array<{ id: string; displayName: string }> }).breeds;
    expect(selectableBreed(list.fathers)).toBe(breeds.find((b) => b.id === 'exotic')!.displayName);
    for (const c of [...list.fathers, ...list.mothers]) expect(Object.keys(c).sort()).toEqual(['breedLabel', 'gender', 'lockedLabel', 'name', 'parentId', 'roleLabel', 'selectable']);
  });

  it('isOfferedPair 只接受資料來源提供之配對', () => {
    expect(isOfferedPair(pairs, FATHER, MOTHER)).toBe(true);
    expect(isOfferedPair(pairs, MOTHER, FATHER)).toBe(false);
    expect(isOfferedPair(pairs, FATHER, null)).toBe(false);
    expect(isOfferedPair(pairs, 'sys-domestic-m-ginger-tabby', MOTHER)).toBe(false);
    expect(parentName(FATHER)).toBe('奶油加菲');
    expect(parentName('unknown-id')).toBe('unknown-id');
  });

  it('資料來源無配對時全部不可選', () => {
    expect(buildParentList([]).selectableCount).toBe(0);
  });
});

function selectableBreed(cards: readonly { selectable: boolean; breedLabel: string }[]): string {
  return cards.find((c) => c.selectable)!.breedLabel;
}

describe('一胎卡片（F-5、E8）', () => {
  it('暫代標示文案：🎨 部分部位美術製作中（實際：部位 要求值…）', () => {
    // batch-06 遮罩入庫（#213）後夾具已無 pattern_mask_missing：vs-core-001／002 皆無暫代警告；
    // 暫代文案改以合成警告驗證（欄位形狀與 cat-compositor 的 CompositorWarning 一致）。
    const clean = litterOf('vs-core-001').kittens[4]!;
    expect(clean.placeholderWarnings).toEqual([]);
    expect(placeholderLabel(clean.placeholderWarnings)).toBeNull();
    const k = litterOf('vs-core-002').kittens[4]!;
    expect(k.placeholderWarnings).toEqual([]);
    expect(placeholderLabel(k.placeholderWarnings)).toBeNull();
    const synthetic = [{ code: 'pattern_mask_missing', field: 'appearance.coatPattern', requested: 'tortoiseshell', fallback: 'solid', message: 'synthetic' }] as unknown as KittenView['placeholderWarnings'];
    expect(placeholderLabel(synthetic)).toBe('🎨 部分部位美術製作中（實際：花色 tortoiseshell）');
    expect(PLACEHOLDER_LABEL_PREFIX).toBe('🎨 部分部位美術製作中');
    expect(placeholderLabel([])).toBeNull();
  });

  it('全部 20 組 seed：卡片數＝胎數、暫代標示與夾具警告一一對應（不過濾任何小貓）', () => {
    for (const entry of fixture.entries) {
      const litter = litterOf(entry.seed);
      expect(litter.kittens.length).toBe(entry.litter.litterSize);
      litter.kittens.forEach((view, i) => {
        const card = buildKittenCard(view);
        const fw = entry.kittenWarnings[i]!.warnings;
        expect(card.kittenId).toBe(entry.litter.kittens[i]!.kittenId);
        expect(card.placeholderLabel === null).toBe(fw.length === 0);
        expect(card.placeholderWarnings).toEqual(fw);
        expect(card.quirkLabel !== null).toBe(entry.litter.kittens[i]!.hasHiddenQuirks);
      });
    }
  });

  it('罕見緞帶：彩蛋標籤或 starry_rare 花色；其他不顯示', () => {
    const base = litterOf('vs-core-001').kittens[0]!;
    const withTags = (tags: string[], pattern?: string): KittenView => ({
      ...base,
      kitten: {
        ...base.kitten,
        geneticsSummaryTags: tags,
        genetics: { ...base.kitten.genetics, appearance: { ...base.kitten.genetics.appearance, coatPattern: (pattern ?? 'solid') as 'solid' } },
      },
    });
    expect(buildKittenCard(withTags(['rare_male_tortoiseshell_easter_egg'])).rareLabel).toBe('罕見');
    expect(buildKittenCard(withTags(['rare_male_calico_easter_egg'])).isRare).toBe(true);
    expect(buildKittenCard(withTags([], 'starry_rare')).isRare).toBe(true);
    expect(buildKittenCard(withTags(['dilute_carrier'])).isRare).toBe(false);
    expect(buildKittenCard(withTags([], 'starry_rare')).title.startsWith('星空')).toBe(true);
  });

  it('夾具中所有 geneticsSummaryTags 皆有中文對照；未知標籤原樣顯示', () => {
    const tags = new Set(fixture.entries.flatMap((e) => e.litter.kittens.flatMap((k) => k.geneticsSummaryTags)));
    for (const t of tags) expect(SUMMARY_TAG_LABELS[t], t).toBeDefined();
    expect(summaryTagLabel('future_tag')).toBe('future_tag');
    expect(kittenGenderLabel('male')).toBe('男寶');
    expect(kittenGenderLabel('female')).toBe('女寶');
  });

  it('compareWarnings：相同為一致；內容或順序不同為不一致', () => {
    // 夾具已無警告（#213）：以兩筆合成的不同花色 pattern_mask_missing 驗證比對邏輯
    const w = [
      { code: 'pattern_mask_missing', field: 'appearance.coatPattern', requested: 'tortoiseshell', fallback: 'solid', message: 'synthetic-1' },
      { code: 'pattern_mask_missing', field: 'appearance.coatPattern', requested: 'calico', fallback: 'solid', message: 'synthetic-2' },
    ] as unknown as KittenView['placeholderWarnings'][number][];
    expect(w.length).toBe(2);
    expect(compareWarnings(w, w).equal).toBe(true);
    expect(compareWarnings(w.slice(1), w).equal).toBe(false);
    expect(compareWarnings([...w].reverse(), w).equal).toBe(false);
    expect(compareWarnings([], []).equal).toBe(true);
    expect(compareWarnings(w, []).runtimeOnly.length).toBe(w.length);
  });
});

describe('流程、重置與 seed（E5）', () => {
  it('seed 清單依夾具順序為 vs-core-001～020', () => {
    expect(seedsForPair(fixture, FATHER, MOTHER)).toEqual(Array.from({ length: 20 }, (_, i) => `vs-core-${String(i + 1).padStart(3, '0')}`));
    expect(seedsForPair(fixture, MOTHER, FATHER)).toEqual([]);
  });

  function walkTo(step: FlowState['step'], seed?: string): FlowState {
    let s = createInitialFlowState(source);
    const plan: FlowAction[] = [
      { type: 'SELECT_PARENTS', fatherParentId: FATHER, motherParentId: MOTHER },
      seed ? { type: 'CONFIRM_PAIRING', litterSeed: seed } : { type: 'CONFIRM_PAIRING' },
      { type: 'VIEW_KITTEN', kittenId: 'vs-core-001#kitten-0' },
      { type: 'CHOOSE_KITTEN' },
      { type: 'CONFIRM_NAME', name: '  小奶油  ' },
    ];
    for (const a of plan) {
      if (s.step === step) break;
      const r = dispatch(source, s, a);
      expect(r.error).toBeNull();
      s = r.state;
    }
    expect(s.step).toBe(step);
    return s;
  }

  it('完整流程：預設 seed 為 vs-core-001，命名 trim 後領養，Home 只播 idle', () => {
    const s = walkTo('ADOPTED');
    expect(s.litter?.litterSeed).toBe('vs-core-001');
    expect(s.adopted?.name).toBe('小奶油');
    expect(s.adopted?.homeAnimation).toBe('idle');
  });

  it('指定 seed 經 CONFIRM_PAIRING 之 litterSeed 生效', () => {
    const s = walkTo('LITTER_RESULT', 'vs-core-008');
    expect(s.litter?.litterSeed).toBe('vs-core-008');
  });

  it('重置：任何步驟皆回到初始狀態（ADOPTED 走合法 RESET）', () => {
    const initial = createInitialFlowState(source);
    for (const step of FLOW_STEPS) expect(resetFlow(source, walkTo(step))).toEqual(initial);
  });

  it('非法命名回傳中文錯誤（含 INVALID_NAME 碼與 game-core 長度上下限）', () => {
    const naming = walkTo('NAMING');
    const r = dispatch(source, naming, { type: 'CONFIRM_NAME', name: '   ' });
    expect(r.error?.code).toBe('INVALID_NAME');
    expect(r.state).toBe(naming);
    expect(flowErrorText(r.error!)).toBe(`名字需為 ${PET_NAME_MAX_LENGTH_HINT}，不能只有空白或包含控制字元（INVALID_NAME）`);
    expect(PET_NAME_MAX_LENGTH_HINT).toBe('1～12 個字');
  });

  it('機率條原樣轉述 pairingPreview（合計 100）', () => {
    const s = walkTo('CONFIRM_PAIRING');
    const seg = probabilitySegments(s.pairingPreview!);
    expect(seg.map((x) => [x.key, x.pct])).toEqual([
      ['likeFather', 0],
      ['likeMother', 26],
      ['surprise', 74],
    ]);
    expect(seg.reduce((n, x) => n + x.pct, 0)).toBe(100);
  });

  it('畫面對應與標題', () => {
    const s = createInitialFlowState(source);
    expect(screenOf('ENTRY', s)).toBe('ENTRY');
    expect(screenOf('FLOW', s)).toBe('SELECT_PARENTS');
    expect(screenOf('SHOP', s)).toBe('SHOP');
    expect(SCREEN_TITLES.SELECT_PARENTS).toBe('拾暖育種室');
    expect(SCREEN_TITLES.LITTER_RESULT).toBe('這一胎的小寶貝');
  });

  it('夾具 Schema 驗證失敗時拋出含錯誤路徑之訊息', () => {
    expect(() => loadFixture({ schemaVersion: 99 })).toThrow(/FIXTURE-CORE 驗證失敗/);
  });
});

describe('卡片靜態圖版面（scene.rml rest pose 推導）', () => {
  it('涵蓋 17 槽扣除預設隱藏的 slot_paw_pad_L/R（特寫專用）且每槽恰好一次', () => {
    expect([...REST_POSE_SLOTS.map((p) => p.slot)].sort()).toEqual(
      [...SLOT_NAMES].filter((s) => s !== 'slot_paw_pad_L' && s !== 'slot_paw_pad_R').sort(),
    );
  });

  it('座標換算：Artboard 1024 → 輸出 256（k=0.25），圖片以原生像素 × scale 置中', () => {
    const layout = buildCardSnapshotLayout(256, 1024);
    const head = layout.layers.find((l) => l.slot === 'slot_head')!;
    expect(head.scale).toBeCloseTo(0.25 * 0.62, 10);
    expect(head.dx).toBeCloseTo(0.25 * (512 - 512 * 0.62), 10);
    expect(head.dy).toBeCloseTo(0.25 * (411 - 512 * 0.62), 10);
    expect(layout.layers[0]!.slot).toBe('slot_tail');
    expect(layout.layers[layout.layers.length - 1]!.slot).toBe('slot_nose');
    expect(() => buildCardSnapshotLayout(0, 1024)).toThrow(RangeError);
    // 體型等級 1、2 的身體圖較大：比例不變、中心不動；1×1 佔位圖照一般邊長。
    const wide = buildCardSnapshotLayout(1024, 1024, undefined, undefined, (slot) => (slot === 'slot_body_torso' ? 1280 : 1));
    const plain = buildCardSnapshotLayout(1024, 1024);
    const at = (l: typeof plain, slot: string) => l.layers.find((x) => x.slot === slot)!;
    expect(at(wide, 'slot_body_torso').scale).toBe(at(plain, 'slot_body_torso').scale);
    expect(at(wide, 'slot_body_torso').dx).toBeCloseTo(at(plain, 'slot_body_torso').dx - 128 * 0.59);
    expect(at(wide, 'slot_head')).toEqual(at(plain, 'slot_head'));
  });

  it('頭型分流：預設與 flat_face 逐值等同舊座標', () => {
    expect(buildCardSnapshotLayout(256, 1024, 'flat_face')).toEqual(buildCardSnapshotLayout(256, 1024));
    const nose = buildCardSnapshotLayout(1024, 1024).layers.find((l) => l.slot === 'slot_nose')!;
    expect(nose.scale).toBeCloseTo(0.137, 10);
    expect(nose.dy).toBeCloseTo(435 - 512 * 0.137, 10);
  });

  it.each([
    ['flat_face', 394, 397.5, 435, 0.137],
    ['chubby_round', 384, 387.5, 462, 0.137],
    ['standard_round', 380, 383.5, 472, 0.137],
    ['square_muzzle', 374, 377.5, 486, 0.148],
  ] as const)('頭型 %s：眼／眼眶／鼻座標（1024 輸出）', (head, eye, socket, noseCy, noseScale) => {
    const L = buildCardSnapshotLayout(1024, 1024, head);
    const by = (s: string) => L.layers.find((l) => l.slot === s)!;
    expect(by('slot_eye_iris_L').dy).toBeCloseTo(eye - 512 * 0.106, 8);
    expect(by('slot_eye_iris_R').dy).toBeCloseTo(eye - 512 * 0.106, 8);
    expect(by('slot_eye_socket_L').dy).toBeCloseTo(socket - 512 * 0.359, 8);
    expect(by('slot_nose').dy).toBeCloseTo(noseCy - 512 * noseScale, 8);
    expect(by('slot_nose').scale).toBeCloseTo(noseScale, 10);
    expect(by('slot_head').dy).toBeCloseTo(411 - 512 * 0.62, 8);
  });

  it('resolveHeadVariant：取自 appearance.head，缺值／未知值回 flat_face', () => {
    expect(resolveHeadVariant({ head: 'square_muzzle' })).toBe('square_muzzle');
    expect(resolveHeadVariant({ head: 'nope' })).toBe('flat_face');
    expect(resolveHeadVariant(undefined)).toBe('flat_face');
  });

  it('體型位移（SHINUAN-FIX-287 C2）：short_legs 前腳 +95／後腳 +61／軀幹與胸毛 +35／其餘 +95、疊圖 +95；其餘體型與未傳入逐值相同', () => {
    const base = buildCardSnapshotLayout(1024, 1024);
    const sl = buildCardSnapshotLayout(1024, 1024, undefined, 'short_legs');
    const by = (L: typeof base, s: string) => L.layers.find((l) => l.slot === s)!;
    for (const s of ['slot_arm_L', 'slot_arm_R']) expect(by(sl, s).dy - by(base, s).dy).toBeCloseTo(95, 8);
    for (const s of ['slot_leg_L', 'slot_leg_R']) expect(by(sl, s).dy - by(base, s).dy).toBeCloseTo(61, 8);
    for (const s of ['slot_body_torso', 'slot_chest_ruff']) expect(by(sl, s).dy - by(base, s).dy).toBeCloseTo(35, 8);
    for (const s of ['slot_tail', 'slot_ear_L', 'slot_ear_R', 'slot_head', 'slot_eye_socket_L', 'slot_eye_iris_R', 'slot_nose']) {
      expect(by(sl, s).dy - by(base, s).dy).toBeCloseTo(95, 8);
    }
    const ob = buildFaceOverlayLayers(1024, 1024);
    const os = buildFaceOverlayLayers(1024, 1024, undefined, 'short_legs');
    for (let i = 0; i < ob.length; i++) expect(os[i]!.dy - ob[i]!.dy).toBeCloseTo(95, 8);
    for (const b of ['chubby', 'normal', 'large_fluffy', 'giant_fluffy', 'bogus'] as const) {
      expect(buildCardSnapshotLayout(1024, 1024, undefined, b as never)).toEqual(base);
      expect(buildFaceOverlayLayers(1024, 1024, undefined, b as never)).toEqual(ob);
    }
    expect(resolveBodyVariant({ body: 'short_legs' })).toBe('short_legs');
    expect(resolveBodyVariant({ body: 'x' })).toBe('normal');
    expect(resolveBodyVariant(null)).toBe('normal');
  });

  it('嘴／鬍鬚疊加版面：嘴 cy=nose.cy+43 scale=0.24；鬍鬚 cy=nose.cy scale=0.55；cx=512', () => {
    const [mouth, whiskers] = buildFaceOverlayLayers(1024, 1024, 'standard_round');
    expect(mouth!.overlay).toBe('mouth');
    expect(mouth!.scale).toBeCloseTo(0.24, 10);
    expect(mouth!.dx).toBeCloseTo(512 - 512 * 0.24, 8);
    expect(mouth!.dy).toBeCloseTo(472 + 43 - 512 * 0.24, 8);
    expect(whiskers!.overlay).toBe('whiskers');
    expect(whiskers!.scale).toBeCloseTo(0.55, 10);
    expect(whiskers!.dy).toBeCloseTo(472 - 512 * 0.55, 8);
    expect(() => buildFaceOverlayLayers(0, 1024)).toThrow(RangeError);
  });
});

describe('UI token 存取（U-9）', () => {
  it('每個色彩／尺寸／字級 token 都產生 CSS 變數', () => {
    const vars = buildCssVariables();
    for (const k of Object.keys(UI_TOKENS.colors)) expect(vars[cssVarName(k)]).toBe(UI_TOKENS.colors[k]);
    for (const k of Object.keys(UI_TOKENS.dimensions)) expect(vars[cssVarName(k)]).toBe(`${UI_TOKENS.dimensions[k]}px`);
    for (const k of Object.keys(UI_TOKENS.font.styles)) {
      expect(vars[`${cssVarName(k)}-size`]).toBe(`${UI_TOKENS.font.styles[k]!.size}px`);
      expect(vars[`${cssVarName(k)}-weight`]).toBe(String(UI_TOKENS.font.styles[k]!.weight));
    }
    expect(vars['--font-family']).toBe('"jf-openhuninn", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif');
    expect(vars['--stroke-outline']).toBe('2px solid #3A281E');
  });

  it('不同 token 對應同一 CSS 變數名稱時拋錯（避免互相覆蓋）', () => {
    const clash = { ...UI_TOKENS, dimensions: { ...UI_TOKENS.dimensions, 'color.bg.paper': 1 } };
    expect(() => buildCssVariables(clash)).toThrow(/CSS 變數名稱衝突：--color-bg-paper/);
  });

  it('每組文字＋底色配對都產生 .pair-* 規則；未知 token／配對立即拋錯', () => {
    const css = buildTokenStylesheet();
    for (const id of knownPairIds()) expect(css).toContain(`.${pairClass(id)}{`);
    expect(pairClass('button.primary')).toBe('pair-button-primary');
    expect(() => pairClass('button.white')).toThrow(/未宣告/);
    expect(tokenVar('color.bg.paper')).toBe('var(--color-bg-paper)');
    expect(() => tokenVar('color.unknown')).toThrow(/未知 UI token/);
  });

  it('game-core 不得讀取 ui-tokens（U-9）：packages/game-core 原始碼與 package.json 皆不引用', () => {
    const dir = join(import.meta.dirname, '..', '..', '..', 'packages', 'game-core');
    const files = readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((d) => d.isFile() && /\.(ts|json|mjs|js)$/.test(d.name) && !join(d.parentPath, d.name).includes('node_modules'))
      .map((d) => join(d.parentPath, d.name));
    expect(files.length).toBeGreaterThan(10);
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      expect(text.includes('ui-tokens') || text.includes('content/ui'), f).toBe(false);
    }
  });
});
