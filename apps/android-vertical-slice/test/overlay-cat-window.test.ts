import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isOnCat } from '../../../packages/pet-session/src/cat-silhouette';
import { BODY_LAYOUT_OFFSETS } from '../src/view-model/snapshot-layout';

const overlayDir = join(import.meta.dirname, '..', 'android', 'app', 'src', 'main', 'java', 'com', 'shinuan', 'vslice', 'overlay');
const riveDir = join(import.meta.dirname, '..', '..', '..', 'assets', 'rive');
const data = readFileSync(join(overlayDir, 'CatBoundsData.kt'), 'utf8');
const service = readFileSync(join(overlayDir, 'CatOverlayService.kt'), 'utf8');

type Box = readonly number[];
const union = (a: Box, b: Box): Box => [Math.min(a[0]!, b[0]!), Math.min(a[1]!, b[1]!), Math.max(a[2]!, b[2]!), Math.max(a[3]!, b[3]!)];
const table = new Map(
  [...data.matchAll(/"(\w+\/\w+\/[01])" to\s+"([^"]+)"/g)].map((m) => [
    m[1]!,
    new Map(m[2]!.split(';').map((p): [string, Box] => { const [key, ...n] = p.split(' '); return [key!, n.map(Number)]; })),
  ]),
);

const BODIES = { normal: 0, chubby: 0, large_fluffy: 0, giant_fluffy: 0, short_legs: 1 } as const;
const HEADS = ['standard_round', 'chubby_round', 'flat_face', 'square_muzzle'];
const TAILS = ['long_straight', 'fluffy_plume', 'short_bobtail', 'kinked_kirin'];
const CORES = [0, 1, 2, 3, 4, 5, 6, 7, 14];
const LOCALS = ['l1', 'l2', 'l3', 'l4', 'l5', ...[6, 7, 8, 9, 10].flatMap((n) => [`l${n}R`, `l${n}L`])];
const DROOPED = 5;

/** 在 1024 畫布上每 4 格取一點，回報落在範圍之外的貓身。首頁輪廓不分頭型，所以與四種頭型的聯集比對。 */
function outside(keys: readonly string[], core: number, local: number, facing: number, body: keyof typeof BODIES, tail: string): string[] {
  const shape = BODIES[body];
  const bad: string[] = [];
  for (let tailStateIndex = 0; tailStateIndex <= 7; tailStateIndex++) {
    const tailPart = table.get(`tail/${tail}/${shape}`)!;
    const parts = keys.flatMap((key) => [
      table.get(`body/${body}/${shape}`)!.get(key),
      ...HEADS.map((h) => table.get(`head/${h}/${shape}`)!.get(key)),
      (tailStateIndex === DROOPED ? tailPart.get(`${key}d`) : undefined) ?? tailPart.get(key),
    ]);
    const [left, top, right, bottom] = parts.filter((b) => b !== undefined).reduce(union) as [number, number, number, number];
    for (let y = 2; y < 1024; y += 4) for (let x = 2; x < 1024; x += 4) {
      // 首頁輪廓逐列取整，容許約 1 dp；實際視窗另外留 8 dp
      if (x >= left - 8 && x < right + 8 && y >= top - 8 && y < bottom + 8) continue;
      const pose = { offsets: BODY_LAYOUT_OFFSETS[body], coreAnimIndex: core, localMotionIndex: local, tail, tailStateIndex, facing: facing as 1 | -1 };
      // 首頁輪廓只有蓬鬆長尾分垂尾形狀，其他部分固定畫翹尾；垂尾時只對照蓬鬆長尾那一塊
      if (tailStateIndex === DROOPED && isOnCat(x / 1024, y / 1024, { ...pose, tail: 'long_straight' })) continue;
      if (isOnCat(x / 1024, y / 1024, pose)) bad.push(`${tailStateIndex}:${x},${y}`);
    }
  }
  return bad;
}

describe('放養視窗貼齊貓身（#264）', () => {
  it('量測資料來自現行 .riv；不符時請重跑 scripts/measure-cat-window.mjs', () => {
    const sha = createHash('sha256').update(readFileSync(join(riveDir, 'shinuan_cat_core.riv'))).digest('hex');
    expect(/CAT_BOUNDS_RIV_SHA256 = "(\w+)"/.exec(data)![1]).toBe(sha);
  });

  it('所有體型、頭型、尾型在每個姿勢都有量測資料', () => {
    const names = Object.entries(BODIES).map(([b, shape]) => `body/${b}/${shape}`);
    for (const shape of [0, 1]) names.push(...HEADS.map((h) => `head/${h}/${shape}`), ...TAILS.map((t) => `tail/${t}/${shape}`));
    expect([...table.keys()].sort()).toEqual(names.sort());
    const keys = [...CORES.map((c) => `c${c}`), ...LOCALS];
    // 只有單張姿勢圖的動作才看不到分開的頭與尾
    for (const [name, poses] of table) if (name.startsWith('body/')) expect(keys.filter((k) => !poses.has(k)), name).toEqual([]);
    for (const [name, poses] of table) for (const k of ['c0', 'c1', 'c2', 'c4', 'c5']) if (!name.startsWith('body/')) expect(poses.has(k), `${name} ${k}`).toBe(true);
  });

  it('範圍涵蓋首頁另外量得的貓身輪廓', () => {
    // 首頁沒有走路、起跳、落地壓低的輪廓（以站姿代替），不能拿來對照
    for (const body of ['normal', 'short_legs'] as const) for (const tail of ['long_straight', 'fluffy_plume']) {
      // 短腿的站、坐、吃、被摸在首頁是一般體型下移的近似輪廓，不是實際外形
      for (const c of CORES) if (c !== 1 && !(body === 'short_legs' && [0, 2, 4, 5].includes(c))) expect(outside([`c${c}`], c, 0, 1, body, tail), `${body} ${tail} c${c}`).toEqual([]);
      for (const l of [3, 5]) expect(outside([`l${l}`], 0, l, 1, body, tail), `${body} ${tail} l${l}`).toEqual([]);
      // 側走取整段聯集，與 CatOutline 相同
      for (const l of [6, 7, 8, 9, 10]) for (const f of [1, -1]) expect(outside([6, 7, 8, 9, 10].map((n) => `l${n}${f === 1 ? 'R' : 'L'}`), 0, l, f, body, tail), `${body} ${tail} l${l} ${f}`).toEqual([]);
    }
  });

  it('貓視窗內沒有未量測的泡泡：狀態圖示的掛點仍是空的', () => {
    const scene = readFileSync(join(riveDir, 'shinuan-cat-rml', 'scene.rml'), 'utf8');
    expect(scene.match(/<\w+ [^>]*name="status_icon_anchor"[^>]*>/g)).toEqual([expect.stringMatching(/\/>$/)]);
  });

  it('不使用可觸控範圍，也不讓整個視窗略過觸控', () => {
    expect(service).not.toContain('setTouchableRegion');
    expect(service).not.toMatch(/LayoutParams\.FLAG_NOT_TOUCHABLE/);
  });
});
