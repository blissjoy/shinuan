/** 首頁蓬鬆長尾的點擊與拖曳範圍（#292、M-292-70）。座標為舞台畫面 1024×1024。 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CORE_ANIM_INDEX_MAP as CORE, LOCAL_MOTION_INDEX_MAP as LOCAL } from '../../packages/cat-rive-bridge/src/constants';
import { touchRegion, type TouchBodyPose } from '../../packages/cat-rive-bridge/src/touch';
import { isOnCat } from '../../packages/pet-session/src/cat-silhouette';
import { catRegionAt, catRoomRect, type CatOffset } from '../../packages/pet-session/src/index';

const FLUFFY = 'fluffy_plume';
const OTHERS = ['kinked_kirin', 'long_straight', 'short_bobtail'];
const NORMAL = { otherDy: 0, torsoDy: 0 };
const SHORT = { otherDy: 95, torsoDy: 35 };
const STILL: CatOffset = { x: 0, y: 0, lift: 0, side: null, airborne: false };
const pose = (tail: string | undefined, coreAnimIndex: number, tailStateIndex: number, offsets = NORMAL): TouchBodyPose => ({ offsets, coreAnimIndex, tail, tailStateIndex });
const onCat = (x: number, y: number, p: TouchBodyPose) => isOnCat(x / 1024, y / 1024, p);
const region = (x: number, y: number, p: TouchBodyPose, offset = STILL) => {
  const cat = catRoomRect();
  return catRegionAt({ x: cat.left + (x / 1024) * cat.width, y: cat.top + (y / 1024) * cat.height }, offset, p);
};

/** 尾巴在中間位置（狀態 0）時，露在原輪廓外的尾尖、中段、根部。 */
const POSES = [
  ['站', CORE.idle, 5, { 尾尖: [865, 568], 中段: [880, 632], 根部: [845, 664] }],
  ['坐', CORE.sit, 6, { 尾尖: [886, 616], 中段: [880, 696], 根部: [845, 712] }],
  ['趴', CORE.cat_loaf, 6, { 尾尖: [886, 664], 中段: [840, 712], 根部: [800, 792] }],
] as const;

describe.each(POSES)('%s', (_name, core, moved, points) => {
  const [tipX, tipY] = points.尾尖;
  it.each(Object.entries(points))('%s：只有蓬鬆長尾算貓，部位為尾', (_part, [x, y]) => {
    expect(onCat(x, y, pose(FLUFFY, core, 0))).toBe(true);
    expect(region(x, y, pose(FLUFFY, core, 0))).toBe('tail');
    for (const tail of OTHERS) expect(region(x, y, pose(tail, core, 0)), tail).toBeNull();
  });

  it('尾巴換到另一狀態後，原本尾尖的位置不再算貓', () => {
    expect(region(tipX, tipY, pose(FLUFFY, core, moved))).toBeNull();
  });

  it('其他尾型、沒有尾巴狀態或沒有資料的狀態：整張圖都與原輪廓相同', () => {
    const same = [...OTHERS.map((tail) => pose(tail, core, 0)), { ...pose(FLUFFY, core, 0), tailStateIndex: undefined }, pose(FLUFFY, core, 2)];
    const plain: TouchBodyPose = { offsets: NORMAL, coreAnimIndex: core };
    const diff: string[] = [];
    for (let y = 8; y < 1024; y += 16)
      for (let x = 8; x < 1024; x += 16)
        for (const p of same) if (region(x, y, p) !== region(x, y, plain)) diff.push(`${p.tail} ${x},${y}`);
    expect(diff).toEqual([]);
  });
});

it('垂尾低垂、尾尖微揚（#265）：露出的尾巴點得到，舊版折到腳下的位置不再算貓', () => {
  const droop = pose(FLUFFY, CORE.idle, 5);
  for (const [x, y] of [[930, 648], [870, 632], [845, 664]] as const) {
    expect(region(x, y, droop), `${x},${y}`).toBe('tail');
    for (const tail of OTHERS) expect(region(x, y, pose(tail, CORE.idle, 5)), tail).toBeNull();
  }
  for (const [x, y] of [[940, 840], [910, 936], [905, 1000]] as const) expect(region(x, y, droop), `${x},${y}`).toBeNull();
  expect(region(930, 648 + SHORT.otherDy, pose(FLUFFY, CORE.idle, 5, SHORT))).toBe('tail');
});

it('捲到最外側的尾巴不在任何部位橢圓內，仍算尾而不是頭', () => {
  const curled = pose(FLUFFY, CORE.cat_loaf, 6);
  expect(touchRegion(980, 776, 1024, 1024, curled)).toBeNull();
  expect(region(980, 776, curled)).toBe('tail');
});

it('貓旁邊的空處不算貓', () => {
  for (const [x, y] of [[990, 632], [865, 500], [960, 760]] as const) expect(region(x, y, pose(FLUFFY, CORE.idle, 0)), `${x},${y}`).toBeNull();
});

it('短腿：站姿尾巴隨頭下移 95，坐姿隨上身下移 35，趴著不下移', () => {
  const tip = (core: number, x: number, y: number) => region(x, y, pose(FLUFFY, core, 0, SHORT));
  expect(tip(CORE.idle, 865, 568 + 95)).toBe('tail');
  expect(tip(CORE.idle, 865, 568)).toBeNull();
  expect(tip(CORE.sit, 886, 616 + 35)).toBe('tail');
  expect(tip(CORE.sit, 886, 616)).toBeNull();
  expect(tip(CORE.cat_loaf, 886, 664)).toBe('tail');
  expect(tip(CORE.cat_loaf, 886, 664 - 16)).toBeNull();
});

it('側走：側面動作不比對尾巴範圍，轉身前的正面動作才比對', () => {
  const side = (localMotionIndex: number) => ({ ...STILL, side: { localMotionIndex, facing: 1 } }) as CatOffset;
  const standing = pose(FLUFFY, CORE.walk, 0);
  expect(region(865, 568, standing, side(LOCAL.none))).toBe('tail');
  let count = 0;
  for (const [name, local] of Object.entries(LOCAL).filter(([, value]) => value >= LOCAL.turn_to_side)) {
    count += 1;
    for (let y = 8; y < 1024; y += 16)
      for (let x = 8; x < 1024; x += 16)
        if (region(x, y, standing, side(local)) !== region(x, y, pose(undefined, CORE.walk, 0), side(local))) throw new Error(`${name} ${x},${y}`);
  }
  expect(count).toBe(5);
});

it.each([
  ['網頁', 'web-vertical-slice', 'RiveStage.tsx', /tail: kitten\.kitten\.genetics\.appearance\.tail,/, /return stageRef\.current\?\.tailStateIndex;/],
  ['手機', 'android-vertical-slice', 'CatStage.tsx', /tail: props\.view\.kitten\.genetics\.appearance\.tail,/, /return handleRef\.current\?\.tailStateIndex;/],
])('%s首頁：判定時讀尾型與舞台當下的尾巴狀態', (_name, app, stage, tail, forward) => {
  const read = (...file: string[]) => readFileSync(join(__dirname, '../../apps', app, 'src', ...file), 'utf8');
  const touchPose = /const touchPose = \{[\s\S]*?\n {2}\};/.exec(read('screens', 'screens.tsx'))?.[0];
  expect(touchPose).toMatch(tail);
  expect(touchPose).toMatch(/get tailStateIndex\(\) \{\s*return props\.stageRef\.current\?\.tailStateIndex;/);
  expect(read('rive-stage', stage)).toMatch(forward);
});

it('側面短腿蓬鬆長尾上移後露出輪廓的部分點得到（#395）；其他尾型、標準腿不受影響', () => {
  const short = { otherDy: 95, torsoDy: 35 };
  // [動作, 朝右時的點]：各取一個只有上移後的尾巴才到得了的位置
  const points = [['side_stand', 150, 216], ['side_walk', 150, 216], ['side_crouch', 150, 664], ['turn_to_side', 252, 360], ['turn_to_front', 150, 184]] as const;
  for (const [name, x, y] of points) {
    const pose = { offsets: short, localMotionIndex: LOCAL[name], tail: 'fluffy_plume' };
    expect(onCat(x, y, pose), name).toBe(true);
    expect(onCat(1024 - x, y, { ...pose, facing: -1 }), `${name} 朝左`).toBe(true);
    expect(onCat(x, y, { ...pose, tail: 'long_straight' }), `${name} 其他尾型`).toBe(false);
    const normal = { ...pose, offsets: { otherDy: 0, torsoDy: 0 } };
    expect(onCat(x, y, normal), `${name} 標準腿`).toBe(onCat(x, y, { ...normal, tail: 'long_straight' }));
  }
});
