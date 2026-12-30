import { describe, expect, it } from 'vitest';
import { CORE_ANIM_INDEX_MAP, LOCAL_MOTION_INDEX_MAP } from '../../packages/cat-rive-bridge/src/constants';
import { touchRegion, TOUCH_REACTIONS } from '../../packages/cat-rive-bridge/src/touch';
import { isOnCat } from '../../packages/pet-session/src/cat-silhouette';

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

  it('正面：變胖後多出來的身體側邊算背，等級 0 不算', () => {
    expect([undefined, 0, 1, 2].map((level) => at(185, 660, level as 0))).toEqual([null, null, 'back', 'back']);
    expect([0, 1, 2].map((level) => at(155, 660, level as 0))).toEqual([null, null, 'back']);
  });

  it.each([
    ['側面', { localMotionIndex: LOCAL_MOTION_INDEX_MAP.side_stand, facing: 1 }, 835, 640],
    ['側睡', { coreAnimIndex: CORE_ANIM_INDEX_MAP.sleep }, 185, 820],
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
});
