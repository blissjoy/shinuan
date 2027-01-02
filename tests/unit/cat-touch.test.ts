import { describe, expect, it } from 'vitest';
import { CORE_ANIM_INDEX_MAP, GROOM_CORE_ANIM_INDEX, LOCAL_MOTION_INDEX_MAP } from '../../packages/cat-rive-bridge/src/constants';
import { touchRegion, TOUCH_REACTIONS } from '../../packages/cat-rive-bridge/src/touch';
import { isOnCat } from '../../packages/pet-session/src/cat-silhouette';
import { catRegionAt, catRoomRect } from '../../packages/pet-session/src/index';

it.each([[320, 320], [390, 320], [160, 260], [1024, 1024]])('maps a contained cat at %i x %i', (w, h) => {
  const size = Math.min(w, h);
  const at = (x: number, y: number) => touchRegion(w / 2 + (x - 0.5) * size, h / 2 + (y - 0.5) * size, w, h);
  expect(at(0.5, 0.35)).toBe('head');
  expect(at(0.5, 0.68)).toBe('back');
  expect(at(0.84, 0.7)).toBe('tail');
  expect(at(0.02, 0.1)).toBeNull();
  expect(at(0.5, 1.1)).toBeNull();
});

it('rejects a missing layout and distinguishes the three responses', () => {
  expect(touchRegion(0, 0, 0, 0)).toBeNull();
  expect(new Set(Object.values(TOUCH_REACTIONS).map(r => r.tailStateIndex)).size).toBe(3);
});

/** 舞台畫面（1024×1024）上看得到的部位；睡姿的頭在左下方（#382）。 */
const SLEEPING = {
  sleep: {
    head: [[340, 420], [235, 635], [435, 590], [342, 610], [350, 655], [90, 430], [470, 340]],
    back: [[680, 700], [660, 650], [745, 875], [560, 890], [310, 890]],
    tail: [[840, 850], [915, 720], [940, 800]],
  },
  side_sleep: {
    head: [[230, 700], [385, 640], [340, 810], [372, 725], [405, 735], [215, 520], [135, 820]],
    back: [[640, 640], [650, 740], [560, 850], [790, 890]],
    tail: [[960, 710], [990, 800], [930, 860]],
  },
} as const;

it.each(Object.entries(SLEEPING))('%s：點臉、耳朵算頭，點身體與尾巴不算', (name, parts) => {
  const offsets = { otherDy: 95, torsoDy: 35 };
  const coreAnimIndex = CORE_ANIM_INDEX_MAP[name as keyof typeof SLEEPING];
  for (const [part, points] of Object.entries(parts))
    for (const [x, y] of points) expect(touchRegion(x, y, 1024, 1024, { offsets, coreAnimIndex }), `${part} ${x},${y}`).toBe(part);
  // 睡覺途中播放局部動作時照該動作判定
  const walking = { offsets, localMotionIndex: LOCAL_MOTION_INDEX_MAP.run_chase };
  expect(touchRegion(512, 400, 1024, 1024, { ...walking, coreAnimIndex })).toBe(touchRegion(512, 400, 1024, 1024, walking));
});

it('side_sleep：左耳尖算頭，貓上方空白處沒有反應', () => {
  const pose = { offsets: { otherDy: 0, torsoDy: 0 }, coreAnimIndex: CORE_ANIM_INDEX_MAP.side_sleep };
  expect(touchRegion(215, 490, 1024, 1024, pose)).toBe('head');
  for (const [u, v] of [[0.5, 0.42], [0.5, 0.2]] as const) expect(touchRegion(u, v, 1, 1, pose), `${u},${v}`).toBeNull();
});

it('sleep：臉右側的身體邊緣都有對應部位，不會落到首頁「其他位置算頭」', () => {
  const pose = { offsets: { otherDy: 0, torsoDy: 0 }, coreAnimIndex: CORE_ANIM_INDEX_MAP.sleep };
  const missed: string[] = [];
  for (let x = 640; x < 1024; x += 8)
    for (let y = 0; y < 1024; y += 8) {
      if (isOnCat(x / 1024, y / 1024, pose) && !['back', 'tail'].includes(touchRegion(x, y, 1024, 1024, pose) ?? '')) missed.push(`${x},${y}`);
    }
  expect(missed).toEqual([]);
});

/** 打盹、伸懶腰與三種理毛（#431）：頭都不在站姿的位置。 */
const SELF_CARE = [
  ['打盹', CORE_ANIM_INDEX_MAP.nap, [340, 600], [660, 720], [512, 250]],
  ['伸懶腰', CORE_ANIM_INDEX_MAP.stretch, [450, 700], [660, 560], [400, 340]],
  ['洗臉', GROOM_CORE_ANIM_INDEX.face, [430, 560], [640, 830], [720, 420]],
  ['舔胸', GROOM_CORE_ANIM_INDEX.chest, [440, 580], [600, 850], [720, 420]],
  ['抬腿', GROOM_CORE_ANIM_INDEX.leg, [390, 620], [650, 750], [300, 330]],
] as const;

it.each(SELF_CARE)('%s：點頭算頭、點身體算背，站著時才有貓的地方不算（胖瘦、長短腿都一樣）', (_name, coreAnimIndex, head, back, blank) => {
  const cat = catRoomRect();
  const still = { x: 0, y: 0, side: null, airborne: false };
  for (const offsets of [{ otherDy: 0, torsoDy: 0 }, { otherDy: 95, torsoDy: 35 }])
    for (const bodyLevel of [0, 1, 2] as const) {
      const at = ([x, y]: readonly [number, number]) =>
        catRegionAt({ x: cat.left + (x / 1024) * cat.width, y: cat.top + (y / 1024) * cat.height }, still, { offsets, coreAnimIndex, bodyLevel });
      expect([at(head), at(back), at(blank)]).toEqual(['head', 'back', null]);
      expect(touchRegion(head[0], head[1], 1024, 1024, { offsets, coreAnimIndex, bodyLevel })).toBe('head');
    }
  expect(isOnCat(blank[0] / 1024, blank[1] / 1024, { offsets: { otherDy: 0, torsoDy: 0 }, coreAnimIndex: CORE_ANIM_INDEX_MAP.idle })).toBe(true);
});

/** 側面（#292 B4）：朝向與體型分開判定；逐點對照見 `cat-body-shape.test.ts` 的共用案例。 */
const SIDE_LOCALS = ['turn_to_side', 'side_crouch', 'side_stand', 'side_walk', 'turn_to_front'] as const;

it.each(SIDE_LOCALS)('%s：未提供朝向視為朝右，朝左為左右鏡射；不受 core 動作影響', (name) => {
  for (const offsets of [{ otherDy: 0, torsoDy: 0 }, { otherDy: 95, torsoDy: 35 }]) {
    const pose = { offsets, localMotionIndex: LOCAL_MOTION_INDEX_MAP[name] };
    const seen = new Set<string | null>();
    for (let x = 16; x < 1024; x += 32)
      for (let y = 16; y < 1024; y += 32) {
        const right = touchRegion(x, y, 1024, 1024, { ...pose, facing: 1 });
        seen.add(right);
        expect(touchRegion(x, y, 1024, 1024, pose)).toBe(right);
        expect(touchRegion(1024 - x, y, 1024, 1024, { ...pose, facing: -1 })).toBe(right);
        expect(touchRegion(x, y, 1024, 1024, { ...pose, coreAnimIndex: CORE_ANIM_INDEX_MAP.sleep })).toBe(right);
      }
    expect(seen).toEqual(new Set(['head', 'back', 'tail', null]));
  }
});

it('朝向不影響正面與睡姿', () => {
  for (const coreAnimIndex of Object.values(CORE_ANIM_INDEX_MAP)) {
    const pose = { offsets: { otherDy: 95, torsoDy: 35 }, coreAnimIndex };
    for (let x = 16; x < 1024; x += 64)
      for (let y = 16; y < 1024; y += 64) expect(touchRegion(x, y, 1024, 1024, { ...pose, facing: -1 })).toBe(touchRegion(x, y, 1024, 1024, pose));
  }
});

describe('體型等級加寬身體範圍（SHINUAN-HOME-LIFE-01 F3b）', () => {
  const at = (x: number, y: number, bodyLevel: 0 | 1 | 2 | undefined, pose: object = {}) =>
    touchRegion(x, y, 1000, 1000, { offsets: { otherDy: 0, torsoDy: 0 }, bodyLevel, ...pose });

  const NORMAL = { otherDy: 0, torsoDy: 0 };
  const POSES = [NORMAL, { otherDy: 95, torsoDy: 35 }].flatMap((offsets) => [
    ...Object.values(CORE_ANIM_INDEX_MAP).map((coreAnimIndex) => ({ offsets, coreAnimIndex })),
    ...Object.values(LOCAL_MOTION_INDEX_MAP).map((localMotionIndex) => ({ offsets, localMotionIndex })),
  ]);

  it('正面：變胖後多出來的身體側邊算背，等級 0 不算', () => {
    expect([undefined, 0, 1, 2].map((level) => at(185, 660, level as 0))).toEqual([null, null, 'back', 'back']);
    expect([0, 1, 2].map((level) => at(155, 660, level as 0))).toEqual([null, null, 'back']);
  });

  it.each([
    ['側面', { localMotionIndex: LOCAL_MOTION_INDEX_MAP.side_stand, facing: 1 }, 835, 640],
    ['蜷睡', { coreAnimIndex: CORE_ANIM_INDEX_MAP.sleep }, 618, 579],
  ])('%s：身體也加寬', (_n, pose, x, y) => {
    expect([at(x, y, 0, pose), at(x, y, 2, pose)]).toEqual([null, 'back']);
  });

  it('原本命中的部位在任何等級都不變', () => {
    const poses = [{}, { coreAnimIndex: CORE_ANIM_INDEX_MAP.sleep }, { coreAnimIndex: CORE_ANIM_INDEX_MAP.side_sleep }, { localMotionIndex: LOCAL_MOTION_INDEX_MAP.side_walk, facing: -1 }];
    const changed: string[] = [];
    for (const pose of poses)
      for (let x = 0; x <= 1000; x += 20)
        for (let y = 0; y <= 1000; y += 20) {
          const base = at(x, y, 0, pose);
          for (const level of [1, 2] as const) {
            const got = at(x, y, level, pose);
            if (got !== base && !(base === null && got === 'back')) changed.push(`${x},${y},${level}`);
          }
        }
    expect(changed).toEqual([]);
  });

  it('等級未提供或不合法時，輪廓與部位都與等級 0 逐點相同', () => {
    const changed: string[] = [];
    for (const pose of POSES)
      for (let x = 4; x < 1024; x += 24)
        for (let y = 4; y < 1024; y += 24)
          for (const bodyLevel of [undefined, -1, 1.5, 3, Number.NaN] as unknown as Array<0>) {
            const zero = { ...pose, bodyLevel: 0 as const };
            const p = { ...pose, bodyLevel };
            if (isOnCat(x / 1024, y / 1024, p) !== isOnCat(x / 1024, y / 1024, zero) || touchRegion(x, y, 1024, 1024, p) !== touchRegion(x, y, 1024, 1024, zero))
              changed.push(`${x},${y},${bodyLevel}`);
          }
    expect(changed).toEqual([]);
  });

  it('首頁：等級只會加大貓的範圍，多出來的都算背；原有部位與兩耳之間不變', () => {
    const cat = catRoomRect();
    const wrong: string[] = [];
    let grown = 0;
    for (const pose of POSES)
      for (let x = 4; x < 1024; x += 16)
        for (let y = 4; y < 1024; y += 16) {
          const of = (bodyLevel: 0 | 1 | 2) =>
            catRegionAt({ x: cat.left + (x / 1024) * cat.width, y: cat.top + (y / 1024) * cat.height }, { x: 0, y: 0, airborne: false, side: null }, { ...pose, bodyLevel });
          const base = of(0);
          for (const level of [1, 2] as const) {
            const got = of(level);
            if (got === base) continue;
            // 原本在輪廓內卻不屬於任何部位的邊緣（首頁算頭），落在變胖的身體上時改算背
            const loose = touchRegion(x, y, 1024, 1024, { ...pose, bodyLevel: 0 }) === null;
            if ((base === null || loose) && got === 'back') grown++;
            else wrong.push(`${x},${y},${level}`);
          }
        }
    expect(wrong).toEqual([]);
    expect(grown).toBeGreaterThan(0);
    for (const bodyLevel of [0, 1, 2] as const) expect(isOnCat(0.5, 0.15, { offsets: NORMAL, bodyLevel }), `等級 ${bodyLevel}`).toBe(false);
  });

  /** 舞台畫面（1024×1024）量得：等級 2 才蓋到的身體，與同一姿勢旁邊的空白。 */
  it.each([
    ['站', {}, [217, 491], [100, 491]],
    ['坐', { coreAnimIndex: CORE_ANIM_INDEX_MAP.sit }, [795, 575], [100, 575]],
    ['趴', { coreAnimIndex: CORE_ANIM_INDEX_MAP.cat_loaf }, [641, 609], [641, 520]],
    ['蜷睡', { coreAnimIndex: CORE_ANIM_INDEX_MAP.sleep }, [633, 593], [633, 500]],
    ['側睡', { coreAnimIndex: CORE_ANIM_INDEX_MAP.side_sleep }, [551, 583], [551, 500]],
  ] as const)('首頁 %s：胖出的身體點得到，旁邊空白點不到', (_n, pose, fat, blank) => {
    const on = ([x, y]: readonly [number, number], bodyLevel: 0 | 2) => isOnCat(x / 1024, y / 1024, { offsets: NORMAL, ...pose, bodyLevel });
    expect([on(fat, 0), on(fat, 2), on(blank, 2)]).toEqual([false, true, false]);
  });
});
