/**
 * SHINUAN-FIX-349 第一階段 B：短腿體型骨架切換 `bodyShapeIndex` 的契約與守門。
 * - (a) `scene.rml` 之體型位移須等於 `BODY_LAYOUT_OFFSETS.short_legs`（網頁、手機兩份）。
 * - (b) 手機首頁與網頁都須把體型傳到舞台與點擊判定，任一端漏傳即失敗。
 *   放養端（App → 原生設定 → Kotlin 引擎）同樣納入。
 * - (c) Kotlin 與 TS 的點擊範圍以同一份 fixture 對照（Kotlin 端：`OverlayBodyTouchTest.kt`）。
 */
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BODY_LAYOUT_OFFSETS as ANDROID_OFFSETS } from '../../apps/android-vertical-slice/src/view-model/snapshot-layout';
import { BODY_LAYOUT_OFFSETS as WEB_OFFSETS } from '../../apps/web-vertical-slice/src/view-model/snapshot-layout';
import {
  BODY_SHAPE_INDEX_MAP,
  CORE_ANIM_INDEX_MAP,
  GROOM_CORE_ANIM_INDEX,
  LOCAL_MOTION_INDEX_MAP,
  bodyShapeIndexOf,
  mapViewModelToRiveInputs,
  toCatMainSMInputs,
  touchRegion,
  type TouchBodyPose,
} from '../../packages/cat-rive-bridge/src/index';

const REPO = resolve(import.meta.dirname, '..', '..');
const read = (...p: string[]): string => readFileSync(join(REPO, ...p), 'utf8');

describe('體型 → bodyShapeIndex', () => {
  it('short_legs 為 1，其他體型與未提供為 0', () => {
    expect(BODY_SHAPE_INDEX_MAP).toEqual({ normal: 0, short_legs: 1 });
    expect(bodyShapeIndexOf('short_legs')).toBe(1);
    for (const b of ['chubby', 'normal', 'large_fluffy', 'giant_fluffy', 'unknown', '', undefined, null, 1, {}]) expect(bodyShapeIndexOf(b)).toBe(0);
  });

  it('mapViewModelToRiveInputs 由 appearance.body 映射，換貓後不沿用前一隻的值', () => {
    type Vm = Parameters<typeof mapViewModelToRiveInputs>[0];
    const of = (appearance: unknown): number | undefined =>
      toCatMainSMInputs(mapViewModelToRiveInputs({ appearance } as unknown as Vm)).bodyShapeIndex;
    expect(of({ body: 'short_legs' })).toBe(1);
    expect(of({ body: 'normal' })).toBe(0);
    expect(of({})).toBe(0);
    expect(of(null)).toBe(0);
  });
});

describe('(a) 骨架位移與卡片版面同一組數值', () => {
  const rml = read('assets', 'rive', 'shinuan-cat-rml', 'scene.rml');
  const factors = new Map<string, number>();
  for (const [tag] of rml.matchAll(/<TranslationConstraint\b[^>]*>/g)) {
    const name = /\bname="(body_shape_[^"]+)"/.exec(tag)?.[1];
    if (!name || name.endsWith('_gate_constraint')) continue; // 開關節點不帶位移量
    const y = /\bcopyFactorY="([^"]+)"/.exec(tag)?.[1];
    if (factors.has(name)) throw new Error(`體型限制重名：${name}`);
    factors.set(name, Number(y));
  }
  const f = (name: string): number => {
    const v = factors.get(name);
    if (v === undefined || !Number.isFinite(v)) throw new Error(`scene.rml 缺少 ${name}`);
    return v;
  };

  it.each([
    ['網頁', WEB_OFFSETS],
    ['手機', ANDROID_OFFSETS],
  ])('scene.rml 淨位移等於%s BODY_LAYOUT_OFFSETS.short_legs', (_, offsets) => {
    const s = offsets.short_legs;
    const root = f('body_shape_root');
    expect(root).toBe(s.otherDy);
    expect(root).toBe(s.armDy);
    expect(root).toBe(s.overlayDy);
    for (const slot of ['slot_body_torso', 'slot_chest_ruff']) expect(root + f(`body_shape_${slot}`), slot).toBe(s.torsoDy);
    for (const slot of ['slot_leg_L', 'slot_leg_R']) expect(root + f(`body_shape_${slot}`), slot).toBe(s.legDy);
    // 坐姿尾巴跟著軀幹
    expect(root + f('body_shape_sit_tail')).toBe(s.torsoDy);
  });

  it('10 張整隻姿勢圖淨位移為 0，且沒有未列管的體型限制', () => {
    const poses = [...factors.keys()].filter((n) => n.startsWith('body_shape_slot_pose_'));
    expect(poses).toHaveLength(10);
    for (const p of poses) expect(f('body_shape_root') + f(p), p).toBe(0);
    expect(factors.size).toBe(16);
  });

  it('每支動作動畫的體型開關與畫面一致：顯示整隻姿勢圖時關閉，其他時候開啟', () => {
    const gateId = /name="body_shape_gate_constraint" id="([^"]+)"/.exec(rml)?.[1];
    const poseIds = [...rml.matchAll(/<\w+\b(?=[^>]*\bname="slot_pose_)[^>]*\bid="([^"]+)"/g)].map((m) => m[1]);
    expect(poseIds).toHaveLength(10);
    const checked: string[] = [];
    for (const [, name, body] of rml.matchAll(/<LinearAnimation\b[^>]*\bname="([^"]+)"[^>]*>([\s\S]*?)<\/LinearAnimation>/g)) {
      const keyed = new Map([...body!.matchAll(/<KeyedObject objectId="([^"]+)">([\s\S]*?)<\/KeyedObject>/g)].map((m) => [m[1], m[2]!]));
      const values = (id: string | undefined, property: string): number[] =>
        [...(keyed.get(id) ?? '').matchAll(new RegExp(`<KeyedProperty property="${property}">([\\s\\S]*?)</KeyedProperty>`, 'g'))].flatMap((m) =>
          [...m[1]!.matchAll(/\bvalue="([^"]+)"/g)].map((v) => Number(v[1])),
        );
      const showsPose = poseIds.some((id) => values(id, 'opacity').some((v) => v > 0));
      const gate = values(gateId, 'strength');
      if (!showsPose && gate.length === 0) continue; // 只動尾巴、表情等，與體型無關
      expect(gate, name).toEqual([showsPose ? 0 : 1]);
      checked.push(name!);
    }
    expect(checked).toHaveLength(18);
  });
});

describe('點擊範圍依體型調整', () => {
  const S = 1024;
  const at = (x: number, y: number, pose?: TouchBodyPose) => touchRegion(x, y, S, S, pose);
  const short = (coreAnimIndex?: number, localMotionIndex?: number): TouchBodyPose => ({ offsets: WEB_OFFSETS.short_legs, coreAnimIndex, localMotionIndex });
  const grid: Array<readonly [number, number]> = [];
  for (let x = 0; x <= S; x += 32) for (let y = 0; y <= S; y += 32) grid.push([x, y]);
  const map = (pose?: TouchBodyPose) => grid.map(([x, y]) => at(x, y, pose));

  it('零位移體型與不傳參數逐點相同', () => {
    const base = map();
    for (const b of ['normal', 'chubby', 'large_fluffy', 'giant_fluffy'] as const) {
      for (const core of [0, 1, 2, 6]) expect(map({ offsets: WEB_OFFSETS[b], coreAnimIndex: core, localMotionIndex: 0 })).toEqual(base);
    }
  });

  it('短腿待機：頭與尾下移 95、背下移 35', () => {
    const { otherDy, torsoDy } = WEB_OFFSETS.short_legs;
    // 頭：cy 0.36、ry 0.24；上緣內外各 3px
    const headTop = (0.36 - 0.24) * S;
    expect(at(S / 2, headTop + 3)).toBe('head');
    expect(at(S / 2, headTop + 3, short())).toBeNull();
    expect(at(S / 2, headTop + otherDy - 3, short())).toBeNull();
    expect(at(S / 2, headTop + otherDy + 3, short())).toBe('head');
    // 背：cy 0.66、ry 0.23；下緣
    const backBottom = (0.66 + 0.23) * S;
    expect(at(S / 2, backBottom + 3)).toBeNull();
    expect(at(S / 2, backBottom + torsoDy - 3, short())).toBe('back');
    expect(at(S / 2, backBottom + torsoDy + 3, short())).toBeNull();
    // 尾：cy 0.68、ry 0.2；下緣
    const tailBottom = (0.68 + 0.2) * S;
    expect(at(0.83 * S, tailBottom + otherDy - 3, short())).toBe('tail');
    expect(at(0.83 * S, tailBottom + otherDy + 3, short())).toBeNull();
  });

  it('短腿坐姿：尾巴只下移 35（含坐姿 −60 修正），頭仍下移 95', () => {
    const { otherDy, torsoDy } = WEB_OFFSETS.short_legs;
    const sit = short(CORE_ANIM_INDEX_MAP.sit);
    const tailBottom = (0.68 + 0.2) * S;
    expect(at(0.83 * S, tailBottom + torsoDy - 3, sit)).toBe('tail');
    expect(at(0.83 * S, tailBottom + torsoDy + 3, sit)).toBeNull();
    expect(at(S / 2, (0.36 - 0.24) * S + otherDy - 3, sit)).toBeNull();
    // 局部動作蓋過 core：不套用坐姿修正
    expect(at(0.83 * S, tailBottom + otherDy - 3, short(CORE_ANIM_INDEX_MAP.sit, LOCAL_MOTION_INDEX_MAP.run_chase))).toBe('tail');
  });

  it('整隻姿勢圖動作維持原範圍；分件動作皆套用位移', () => {
    const base = map();
    const A = CORE_ANIM_INDEX_MAP;
    const L = LOCAL_MOTION_INDEX_MAP;
    for (const c of [A.cat_loaf, A.play]) expect(map(short(c)), `core ${c}`).toEqual(base);
    for (const c of [A.sleep, A.side_sleep]) expect(map(short(c)), `core ${c}`).toEqual(map({ ...short(c), offsets: ANDROID_OFFSETS.normal }));
    for (const l of [L.jump_air, L.belly_roll]) expect(map(short(A.idle, l)), `local ${l}`).toEqual(base);
    for (const c of [0, 1, 2, 4, 5]) expect(map(short(c)), `core ${c}`).not.toEqual(base);
    for (const l of [L.run_chase, L.jump_prep, L.land_squash]) expect(map(short(A.sleep, l)), `local ${l}`).not.toEqual(base);
  });
});

describe('(c) 點擊範圍 fixture（Kotlin 共用）', () => {
  const fx = JSON.parse(read('tests', 'fixtures', 'behavior-layer', 'touch-body', 'cases.json')) as {
    body: { shapeIndex: number; otherDy: number; torsoDy: number };
    grid: number;
    cases: Array<{ core: number; local: number; rows: string[] }>;
    sideCases: Array<{ name: string; local: number; short: boolean; facing: -1 | 1; x: number; y: number; region: string | null }>;
    levelCases: Array<{ name: string; core: number; local: number; level: 1 | 2; short: boolean; facing: -1 | 1; x: number; y: number; region: string | null }>;
  };
  /** 側面動作另列於 `sideCases`（#292 B4）。 */
  const SIDE: readonly number[] = [6, 7, 8, 9, 10];
  const LETTER = { head: 'H', back: 'B', tail: 'T' } as const;

  it('體型數值等於短腿版面，且涵蓋全部正面動作', () => {
    const o = ANDROID_OFFSETS.short_legs;
    expect(fx.body).toEqual({ shapeIndex: 1, otherDy: o.otherDy / 1024, torsoDy: o.torsoDy / 1024 });
    const key = (c: number, l: number): string => `${c}/${l}`;
    expect(fx.cases.map((c) => key(c.core, c.local))).toEqual([
      ...new Set([...Object.values(CORE_ANIM_INDEX_MAP), ...Object.values(GROOM_CORE_ANIM_INDEX)].map((c) => key(c, 0))),
      ...Object.values(LOCAL_MOTION_INDEX_MAP).filter((l) => l !== 0 && !SIDE.includes(l)).flatMap((l) => [key(0, l), key(CORE_ANIM_INDEX_MAP.sit, l), key(CORE_ANIM_INDEX_MAP.sleep, l)]),
    ]);
  });

  it('逐格與 touchRegion 相同', () => {
    for (const c of fx.cases) {
      const rows = Array.from({ length: fx.grid }, (_, j) =>
        Array.from({ length: fx.grid }, (_, i) => {
          const r = touchRegion((i + 0.5) / fx.grid, (j + 0.5) / fx.grid, 1, 1, { offsets: ANDROID_OFFSETS.short_legs, coreAnimIndex: c.core, localMotionIndex: c.local });
          return r === null ? '.' : LETTER[r];
        }).join(''),
      );
      expect(rows, `core ${c.core} local ${c.local}`).toEqual(c.rows);
    }
  });

  it('側面：五個動作 × 一般與短腿 × 左右都有頭、背、尾與空白', () => {
    for (const local of SIDE)
      for (const short of [false, true])
        for (const facing of [1, -1]) {
          const regions = fx.sideCases.filter((c) => c.local === local && c.short === short && c.facing === facing).map((c) => c.region);
          expect(new Set(regions), `${local} ${short} ${facing}`).toEqual(new Set(['head', 'back', 'tail', null]));
        }
  });

  it.each(fx.sideCases)('側面 local $local 短腿 $short 朝向 $facing：$name', (c) => {
    const offsets = c.short ? ANDROID_OFFSETS.short_legs : ANDROID_OFFSETS.normal;
    expect(touchRegion(c.x, c.y, 1, 1, { offsets, coreAnimIndex: 0, localMotionIndex: c.local, facing: c.facing })).toBe(c.region);
  });

  it('體型等級：兩級都有各姿勢胖出的身體與空白，等級 2 另有頭、背、尾', () => {
    expect(fx.levelCases).toHaveLength(249);
    const POSES = ['站', '坐', '蜷睡', '側睡', '趴', '玩', '跳起', '翻肚', '轉向側面', '側蹲', '側站', '側走', '轉回正面'];
    for (const level of [1, 2]) {
      const poses = new Set(fx.levelCases.filter((c) => c.level === level && c.name.endsWith('胖出的身體')).map((c) => c.name.split('：')[0]));
      expect([...poses], `等級 ${level}`).toEqual(level === 2 ? POSES : POSES.filter((n) => n !== '玩')); // 玩的等級 1 只多出一兩格，太窄不取樣
    }
    expect(new Set(fx.levelCases.filter((c) => c.level === 2).map((c) => c.region))).toEqual(new Set(['head', 'back', 'tail', null]));
  });

  it.each(fx.levelCases)('等級 $level 短腿 $short 朝向 $facing 動作 $core/$local：$name', (c) => {
    const offsets = c.short ? ANDROID_OFFSETS.short_legs : ANDROID_OFFSETS.normal;
    expect(touchRegion(c.x, c.y, 1, 1, { offsets, coreAnimIndex: c.core, localMotionIndex: c.local, facing: c.facing, bodyLevel: c.level })).toBe(c.region);
  });
});

describe('(b) 首頁、網頁與放養皆傳入體型（漏傳即失敗）', () => {
  const strip = (t: string): string => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1');
  const A = ['apps', 'android-vertical-slice', 'src'];
  const W = ['apps', 'web-vertical-slice', 'src'];
  const KT = ['apps', 'android-vertical-slice', 'android', 'app', 'src', 'main', 'java', 'com', 'shinuan', 'vslice', 'overlay'];
  /** [端別與接點, 檔案, 必須出現的程式碼] */
  const RULES: ReadonlyArray<readonly [string, string[], RegExp]> = [
    ['手機首頁 → CatStage', [...A, 'screens', 'screens.tsx'], /<CatStage\b[^>]*\bbodyShapeIndex=\{bodyShapeIndexOf\(body\)\}/],
    ['手機首頁體型來源', [...A, 'screens', 'screens.tsx'], /const body = resolveBodyVariant\(props\.view\.kitten\.genetics\.appearance\)/],
    ['手機首頁點擊判定的體型', [...A, 'screens', 'screens.tsx'], /const touchPose = \{\s*bodyLevel: stageLevel,\s*offsets: BODY_LAYOUT_OFFSETS\[body\],\s*coreAnimIndex:/],
    ['手機首頁點擊判定', [...A, 'screens', 'screens.tsx'], /const tapPose = \(\) => \{\s*const \{ side \} = props\.catPosition\.get\(\);\s*return side === null \? touchPose : \{ \.\.\.touchPose, coreAnimIndex: 0, \.\.\.side \};\s*\};[\s\S]*?touchRegion\(x, y, catSide, catSide, tapPose\(\)\)/],
    ['手機點碗時的貓身判定', [...A, 'screens', 'screens.tsx'], /catRegionAt\([\s\S]*?props\.catPosition\.get\(\), touchPose\)/],
    ['網頁首頁點碗與抓貓判定的體型', [...W, 'screens', 'screens.tsx'], /const touchPose = \{\s*offsets: BODY_LAYOUT_OFFSETS\[resolveBodyVariant\(kitten\.kitten\.genetics\.appearance\)\],\s*coreAnimIndex:/],
    ['網頁點碗時的貓身判定', [...W, 'screens', 'screens.tsx'], /const region = [^;]*catRegionAt\([^;]*props\.catPosition\.get\(\), touchPose\)/],
    ['手機 CatStage → mountStage', [...A, 'rive-stage', 'CatStage.tsx'], /mountStage\(\{[^}]*\bbodyShapeIndex\b[^}]*\}/],
    ['手機 CatStage 體型變更重掛', [...A, 'rive-stage', 'CatStage.tsx'], /\[slots, kittenKey, bodyShapeIndex, emit\]/],
    ['手機 mountStage 寫入', [...A, 'rive-stage', 'stage-controller.ts'], /numberProperty\('bodyShapeIndex'\)\?\.set\(input\.bodyShapeIndex \?\? 0\)/],
    ['網頁 RiveStage → mountCatStage', [...W, 'rive-stage', 'RiveStage.tsx'], /mountCatStage\(\{[\s\S]*?bodyShapeIndex: bodyShapeIndexOf\(resolveBodyVariant\(kitten\.kitten\.genetics\.appearance\)\)/],
    ['網頁點擊判定', [...W, 'rive-stage', 'RiveStage.tsx'], /touchRegion\([\s\S]*?\{\s*offsets: BODY_LAYOUT_OFFSETS\[body\],\s*coreAnimIndex: [^,]+,\s*localMotionIndex:/],
    ['網頁掛載寫入', [...W, 'rive-stage', 'stage-controller.ts'], /initialBodyShapeIndex: options\.bodyShapeIndex/],
    ['網頁動作寫入保留體型', [...W, 'rive-stage', 'stage-controller.ts'], /writeProperties\(\{ \.\.\.patch,[^}]*bodyShapeIndex: options\.bodyShapeIndex \?\? 0/],
    ['放養 App → 橋接', [...A, 'App.tsx'], /overlayKittenOf = [\s\S]*?return \{[^}]*\bbody: overlayBodyOf\(kitten\.genetics\.appearance\) \};[\s\S]*const kitten = overlayKittenOf\(flowRef\.current, bodyLevelRef\.current\);\s*if \(kitten === null\) return;[^}]*?void overlayRef\.current\?\.start\(kitten\);/],
    ['放養橋接 → 原生設定', [...A, 'overlay', 'overlay-bridge.ts'], /startOverlay\(\s*JSON\.stringify\(\{[^}]*\bbody: kitten\.body\b/],
    ['放養服務讀取設定', [...KT, 'CatOverlayService.kt'], /body = OverlayBody\.of\(it\.optDouble\("shapeIndex"\), it\.optDouble\("otherDy"\), it\.optDouble\("torsoDy"\)\)/],
    ['放養第一格前寫入', [...KT, 'CatOverlayService.kt'], /load = \{ rootView\?\.load\(riv, it\) \},\s*beforeRetry = \{[\s\S]*?replaceCatView\(\)\s*\},\s*\)\s+rootView\?\.setNumber\("bodyShapeIndex", body\.shapeIndex\)/],
    ['放養服務 → 引擎（啟動前）', [...KT, 'CatOverlayService.kt'], /e\.body = body[\s\S]*?e\.start\(/],
    ['放養引擎寫入', [...KT, 'DesktopBehaviorEngine.kt'], /playback\.clearCache\(\)\s+setNum\("bodyShapeIndex", body\.shapeIndex\)/],
    ['放養點擊判定', [...KT, 'DesktopBehaviorEngine.kt'], /val core = playback\.num\("coreAnimIndex"\)\s+val local = playback\.num\("localMotionIndex"\)\s+val region = touchRegion\(x, y, body, core, local, motion\?\.facing \?: 1\)/],
  ];

  it.each(RULES)('%s', (_, file, re) => {
    expect(strip(read(...file))).toMatch(re);
  });

  it('手機首頁與網頁沒有未傳體型的 CatStage／touchRegion 呼叫', () => {
    const android = strip(read(...A, 'screens', 'screens.tsx'));
    const web = strip(read(...W, 'rive-stage', 'RiveStage.tsx'));
    const stages = android.match(/<CatStage\b[^>]*>/g) ?? [];
    expect(stages.length).toBeGreaterThan(0);
    for (const s of stages) expect(s).toContain('bodyShapeIndex=');
    for (const src of [android, web]) {
      expect(src.match(/\btouchRegion\(/g)?.length).toBe(src.match(/offsets: BODY_LAYOUT_OFFSETS\[body\]/g)?.length);
    }
  });
});
