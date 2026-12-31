import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isOnCat } from '../../../packages/pet-session/src/cat-silhouette';
import { ALL_STAGE_SLOT_NAMES, SIDE_SLOT_NAMES } from '../../../packages/cat-compositor/src/constants';
import { kindOf, rivSha, sourcesSha } from '../scripts/cat-window-sources.mjs';
import { BODY_LAYOUT_OFFSETS } from '../src/view-model/snapshot-layout';

const overlayDir = join(import.meta.dirname, '..', 'android', 'app', 'src', 'main', 'java', 'com', 'shinuan', 'vslice', 'overlay');
const riveDir = join(import.meta.dirname, '..', '..', '..', 'assets', 'rive');
const data = readFileSync(join(overlayDir, 'CatBoundsData.kt'), 'utf8');
const service = readFileSync(join(overlayDir, 'CatOverlayService.kt'), 'utf8');
/** 20 隻未拆部位的整貓在同一批姿勢的範圍，鍵為 體型/頭型/尾型/耳型/長毛。 */
const whole = JSON.parse(readFileSync(join(import.meta.dirname, 'fixtures', 'cat-window-whole.json'), 'utf8')) as { riv: string; sources: string; cats: Record<string, string> };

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
const CORES = [0, 1, 2, 3, 4, 5, 6, 7, 14, 21, 22, 23, 24, 25];
const LOCALS = ['l1', 'l2', 'l3', 'l4', 'l5', ...[6, 7, 8, 9, 10].flatMap((n) => [`l${n}R`, `l${n}L`])];
const DROOPED = 5;
/** 量測每格為 4 單位；實際視窗另外留 8 dp（約 60 單位）。 */
const WHOLE_TOLERANCE = 0;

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
  it('量測資料來自現行 .riv、貓圖素材與合成器；不符時請重跑 scripts/measure-cat-window.mjs', () => {
    const now = { riv: rivSha(), sources: sourcesSha() };
    expect({ riv: /CAT_BOUNDS_RIV_SHA256 = "(\w+)"/.exec(data)![1], sources: /CAT_BOUNDS_SOURCES_SHA256 = "(\w+)"/.exec(data)![1] }).toEqual(now);
    expect({ riv: whole.riv, sources: whole.sources }).toEqual(now);
  });

  it('每個槽位都歸到正確部位', () => {
    const kinds: Record<string, string[]> = { body: [], head: [], tail: [] };
    for (const slot of [...ALL_STAGE_SLOT_NAMES, ...SIDE_SLOT_NAMES]) kinds[kindOf(slot)]!.push(slot.slice(5));
    expect(kinds).toEqual({
      body: [
        'body_torso', 'chest_ruff', 'arm_L', 'arm_R', 'paw_pad_L', 'paw_pad_R', 'leg_L', 'leg_R',
        'pose_sleep_curl', 'pose_jump_leap', 'pose_belly_roll', 'pose_loaf', 'pose_play', 'pose_side_sleep', 'pose_stretch',
        'side_torso', 'side_arm_near', 'side_arm_far', 'side_leg_near', 'side_leg_far',
        'side_pose_turn_15', 'side_pose_turn_34', 'side_pose_turn_profile', 'side_pose_side_crouch', 'side_chest_ruff',
      ],
      head: [
        'head', 'ear_L', 'ear_R', 'eye_socket_L', 'eye_socket_R', 'eye_iris_L', 'eye_iris_R', 'nose',
        'side_head_right', 'side_head_left', 'side_ear_near_right', 'side_ear_near_left', 'side_ear_far_right', 'side_ear_far_left',
        'side_eye_open_right', 'side_eye_open_left', 'side_eye_closed',
      ],
      tail: ['tail', 'side_tail'],
    });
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

  it('體型等級 1、2 的身體另有每個姿勢的量測資料，左右不比原來窄', () => {
    const fat = new Map([...data.matchAll(/"(body\/\w+\/[01])\/fat" to\s+"([^"]+)"/g)].map((m) => [m[1]!, new Map(m[2]!.split(';').map((p): [string, Box] => { const [key, ...n] = p.split(' '); return [key!, n.map(Number)]; }))]));
    expect([...fat.keys()].sort()).toEqual(Object.entries(BODIES).map(([b, shape]) => `body/${b}/${shape}`).sort());
    for (const [name, poses] of fat) {
      const thin = table.get(name)!;
      expect([...poses.keys()].sort(), name).toEqual([...thin.keys()].sort());
      for (const key of ['c0', 'c1', 'c2']) expect(poses.get(key)![2]! - poses.get(key)![0]!, `${name} ${key}`).toBeGreaterThanOrEqual(thin.get(key)![2]! - thin.get(key)![0]!);
    }
  });

  it('整貓核對資料涵蓋全部體型 × 頭型、尾型、耳型、朝向與姿勢', () => {
    const cats = Object.keys(whole.cats).map((n) => n.split('/'));
    const pairs = (i: number, j: number) => new Set(cats.map((c) => `${c[i]}/${c[j]}`)).size;
    expect(cats.length).toBe(20);
    expect([pairs(0, 1), pairs(0, 2), pairs(1, 2), pairs(1, 3)], '體型 × 頭型、體型 × 尾型、頭型 × 尾型、頭型 × 耳型').toEqual([20, 20, 16, 16]);
    const all = [...CORES.map((c) => `c${c}`), ...LOCALS].flatMap((k) => [0, 1, 2, 3, 4, 5, 6, 7].map((t) => `${k} ${t}`)).sort();
    for (const [name, poses] of Object.entries(whole.cats)) expect(poses.split(';').map((p) => p.split(' ').slice(0, 2).join(' ')).sort(), name).toEqual(all);
  });

  it('整貓在每個姿勢都不超出依體型、頭型、尾型算出的範圍', () => {
    const bad: string[] = [];
    for (const [name, poses] of Object.entries(whole.cats)) {
      const [body, head, tail] = name.split('/') as [keyof typeof BODIES, string, string];
      const parts = [`body/${body}`, `head/${head}`, `tail/${tail}`].map((p) => table.get(`${p}/${BODIES[body]}`)!);
      for (const pose of poses.split(';')) {
        const [key, tailState, ...n] = pose.split(' ');
        const [l, t, r, b] = n.map(Number) as [number, number, number, number];
        const box = parts.map((p) => (Number(tailState) === DROOPED ? p.get(`${key}d`) : undefined) ?? p.get(key!)).filter((x) => x !== undefined).reduce(union);
        const over = Math.max(box[0]! - l, box[1]! - t, r - box[2]!, b - box[3]!);
        if (over > WHOLE_TOLERANCE) bad.push(`${name} ${key} 尾 ${tailState} 超出 ${over}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('範圍涵蓋首頁另外量得的貓身輪廓', () => {
    // 首頁沒有走路、起跳、落地壓低的輪廓（以站姿代替），不能拿來對照
    for (const body of ['normal', 'short_legs'] as const) for (const tail of ['long_straight', 'fluffy_plume']) {
      // 短腿的站、坐、吃、被摸在首頁是一般體型下移的近似輪廓，伸懶腰與理毛沿用一般體型（腳尖實際短約 20 單位），不是實際外形
      for (const c of CORES) if (c !== 1 && !(body === 'short_legs' && [0, 2, 4, 5, 22, 23, 24, 25].includes(c))) expect(outside([`c${c}`], c, 0, 1, body, tail), `${body} ${tail} c${c}`).toEqual([]);
      for (const l of [3, 5]) expect(outside([`l${l}`], 0, l, 1, body, tail), `${body} ${tail} l${l}`).toEqual([]);
      // 側走取整段聯集，與 CatOutline 相同
      for (const l of [6, 7, 8, 9, 10]) for (const f of [1, -1]) expect(outside([6, 7, 8, 9, 10].map((n) => `l${n}${f === 1 ? 'R' : 'L'}`), 0, l, f, body, tail), `${body} ${tail} l${l} ${f}`).toEqual([]);
    }
  });

  it('貓視窗內沒有未量測的泡泡：狀態圖示的掛點仍是空的', () => {
    const scene = readFileSync(join(riveDir, 'shinuan-cat-rml', 'scene.rml'), 'utf8');
    expect(scene.match(/<\w+ [^>]*name="status_icon_anchor"[^>]*>/g)).toEqual([expect.stringMatching(/\/>$/)]);
  });

  it('貓圖位移直接取用 CatArea 的位移，控制器接上實際的貓圖與視窗', () => {
    // 數值與正負由 CatWindowTest.kt 檢查；這兩個檔案須有 Android 環境才能執行，只核對接線
    const view = readFileSync(join(overlayDir, 'OverlayRiveView.kt'), 'utf8');
    expect(view.match(/translation[XY] = .*/g)).toEqual(['translationX = area.imageX', 'translationY = area.imageY']);
    expect(service).toContain('showArea = view::showArea,');
    expect(service).toMatch(/params\.x = left\s+params\.y = top\s+params\.width = width\s+params\.height = height\s+if \(view\.isAttachedToWindow\) runCatching \{ wm\.updateViewLayout\(view, params\) \}/);
    expect(service).toMatch(/touchController\?\.follow\([^;]*?e\.state == BehaviorState\.DRAGGING,/);
  });

  it('不使用可觸控範圍，也不讓整個視窗略過觸控', () => {
    expect(service).not.toContain('setTouchableRegion');
    expect(service).not.toMatch(/LayoutParams\.FLAG_NOT_TOUCHABLE/);
  });
});
