// #292 B2-b｜側走動畫的 RML 原始檔規則（不需 Rive CLI）。
// 規格依據：docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §3.1.2、§3.2「側走規則」。

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { SIDE_SLOT_NAMES } from '../../packages/cat-compositor/src/index';

const RML = join(dirname(fileURLToPath(import.meta.url)), '../../assets/rive/shinuan-cat-rml');
const scene = readFileSync(join(RML, 'scene.rml'), 'utf8');
const assets = readFileSync(join(RML, 'assets.rml'), 'utf8');
const rigStart = scene.indexOf('name="SideRig" id=');
const rig = scene.slice(scene.lastIndexOf('<Artboard ', rigStart), scene.indexOf('</Artboard>', rigStart));

interface Key { value: number; frame: number; interpolation: string; easeY: number[] }
const nameById = new Map([...rig.matchAll(/<(?:Node|Image|Shape)\b[^>]*\bname="([^"]+)" id="([^"]+)"/g)].map((m) => [m[2], m[1]]));

/** 動畫 → 「節點.屬性」→ 關鍵格。 */
function keysOf(animation: string): Map<string, Key[]> {
  const body = new RegExp(`<LinearAnimation [^>]*name="${animation}"[^>]*>([\\s\\S]*?)</LinearAnimation>`).exec(rig)?.[1];
  if (body === undefined) throw new Error(`找不到動畫 ${animation}`);
  const out = new Map<string, Key[]>();
  for (const o of body.matchAll(/<KeyedObject objectId="([^"]+)">([\s\S]*?)<\/KeyedObject>/g)) {
    for (const p of (o[2] ?? '').matchAll(/<KeyedProperty property="([^"]+)">([\s\S]*?)<\/KeyedProperty>/g)) {
      const keys = [...(p[2] ?? '').matchAll(/<KeyFrameDouble value="([^"]+)" frame="(\d+)" interpolationType="(\w+)"(?:\/>|><CubicEaseInterpolator x1="[^"]+" y1="([^"]+)" x2="[^"]+" y2="([^"]+)"\/>)/g)];
      out.set(`${nameById.get(o[1] ?? '') ?? o[1]}.${p[1]}`, keys.map((k) => ({
        value: Number(k[1]), frame: Number(k[2]), interpolation: String(k[3]), easeY: k[4] === undefined ? [] : [Number(k[4]), Number(k[5])],
      })));
    }
  }
  return out;
}

const at = (keys: readonly Key[], frame: number): number => {
  let i = keys.length - 1;
  while (i > 0 && (keys[i] as Key).frame > frame) i--;
  const a = keys[i] as Key;
  const b = keys[i + 1];
  if (!b || a.interpolation === 'hold') return a.value;
  const u = (frame - a.frame) / (b.frame - a.frame);
  const [y1, y2] = a.easeY;
  // 控制點 x 固定為 1/3、2/3，因此時間參數等於 u
  const e = a.interpolation === 'cubic' ? 3 * u * (1 - u) ** 2 * (y1 as number) + 3 * u * u * (1 - u) * (y2 as number) + u ** 3 : u;
  return a.value + (b.value - a.value) * e;
};

const ACTIONS = ['side_turn', 'side_crouch', 'side_stand', 'side_return'].flatMap((n) => [n, `${n}_short`]);
const duration = (n: string): number => Number(new RegExp(`<LinearAnimation [^>]*duration="(\\d+)" name="${n}"`).exec(rig)?.[1]);

describe('#292 側走 .riv 原始檔', () => {
  it('20 個側面槽依契約順序宣告為 referenced，assetId 25～44，各恰有一個 Image 加四頂點 Mesh', () => {
    const declared = [...assets.matchAll(/exportTypeValue="(\w+)" assetId="(\d+)" name="(slot_side_[^"]+)" id="([^"]+)"/g)];
    expect(declared.map((m) => m[3])).toEqual([...SIDE_SLOT_NAMES]);
    expect(declared.map((m) => Number(m[2]))).toEqual(Array.from({ length: 20 }, (_, i) => 25 + i));
    for (const [, type, , name, id] of declared) {
      expect(type, name).toBe('referenced');
      const images = [...scene.matchAll(new RegExp(`<Image [^>]*assetId="${id}"[^>]*>(.*?)</Image>`, 'g'))];
      expect(images, name).toHaveLength(1);
      expect(images[0]?.[1]?.match(/<ContourMeshVertex /g), name).toHaveLength(4);
    }
  });

  it('時長：轉側面與轉正面 27 格（450 ms）、蹲伏 21 格（350 ms）', () => {
    for (const s of ['', '_short']) {
      expect(duration(`side_turn${s}`)).toBe(27);
      expect(duration(`side_return${s}`)).toBe(27);
      expect(duration(`side_crouch${s}`)).toBe(21);
    }
  });

  it('左右只以 scaleX 的正負 1 直接切換；動作中水平縮放一律不小於 0.90', () => {
    for (const [n, v] of [['side_face_right', 1], ['side_face_left', -1]] as const) {
      expect(keysOf(n).get('side_facing.scaleX')).toEqual([{ value: v, frame: 0, interpolation: 'hold', easeY: [] }]);
    }
    for (const n of ACTIONS) {
      const k = keysOf(n);
      expect(k.has('side_facing.scaleX'), n).toBe(false);
      const sx = k.get('side_hop.scaleX') as Key[];
      for (let f = 0; f <= duration(n); f++) expect(at(sx, f), `${n} ${f}`).toBeGreaterThanOrEqual(0.9);
    }
  });

  it('四支動作都不離地；蹲伏以外不縮放、沒有灰塵；灰塵不在上移節點內（#405）', () => {
    for (const n of ACTIONS) {
      const k = keysOf(n);
      for (let f = 0; f <= duration(n); f++) {
        expect(-at(k.get('side_hop.y') as Key[], f), `${n} ${f}`).toBeCloseTo(0, 6);
        if (n.startsWith('side_crouch')) continue;
        for (const p of ['side_hop.scaleX', 'side_hop.scaleY']) expect(at(k.get(p) as Key[], f), `${n} ${p} ${f}`).toBeCloseTo(1, 6);
        expect(at(k.get('side_dust.opacity') as Key[], f), `${n} ${f}`).toBe(0);
      }
    }
    expect(rig.indexOf('name="side_dust"')).toBeLessThan(rig.indexOf('name="side_hop"'));
  });

  it('轉身三張圖各占 9 格，在 0／9／18 格換圖（#405）', () => {
    const POSES = ['turn_15', 'turn_34', 'turn_profile'];
    for (const s of ['', '_short']) for (const [n, order] of [['side_turn', POSES], ['side_return', [...POSES].reverse()]] as const) {
      const k = keysOf(`${n}${s}`);
      for (let f = 0; f < 27; f++) {
        const shown = POSES.filter((p) => at(k.get(`slot_side_pose_${p}.opacity`) as Key[], f) === 1);
        expect(shown, `${n}${s} ${f}`).toEqual([order[Math.floor(f / 9)]]);
      }
    }
  });

  it('6～10 整隻與灰塵固定上移 14.5，對齊正面坐姿腳底；走路循環不另外改動（M-292-50）', () => {
    expect(rig).toMatch(/<Node x="512" y="926"[^>]*name="side_facing"/);
    for (const n of [...ACTIONS, 'side_none']) {
      const foot = keysOf(n).get('side_facing.y') as Key[];
      for (let f = 0; f <= duration(n); f++) expect(926 - at(foot, f), `${n} ${f}`).toBeCloseTo(14.5, 6);
    }
    expect(keysOf('side_walk').has('side_facing.y')).toBe(false);
    // 灰塵與小跳節點都在 side_facing 之下
    for (const child of ['side_dust', 'side_hop']) expect(rig.indexOf(`name="${child}"`)).toBeGreaterThan(rig.indexOf('name="side_facing"'));
  });

  it('轉正面結尾的正面頭回到轉側面開頭的位置，折返時不跳動（M-292-50）', () => {
    for (const s of ['', '_short']) for (const p of ['fh.x', 'fh.y']) {
      expect(at(keysOf(`side_return${s}`).get(p) as Key[], 27), `${p}${s}`).toBeCloseTo(at(keysOf(`side_turn${s}`).get(p) as Key[], 0), 3);
    }
  });

  it('轉側面的前 6 格由頭先移向目標方向，單調向外且不回頭（M-292-43）', () => {
    for (const s of ['', '_short']) {
      const head = keysOf(`side_turn${s}`).get('fh.x') as Key[];
      const xs = Array.from({ length: 6 }, (_, f) => at(head, f));
      for (let f = 1; f < 6; f++) expect(xs[f] as number, `${s} ${f}`).toBeGreaterThan(xs[f - 1] as number);
      // #405：第一張圖改占 9 格，整段頭部位移看第 8 格（單調仍看前 6 格）
      expect(at(head, 8) - (xs[0] as number)).toBeGreaterThan(30);
    }
  });

  it('尾巴外擺不超過 10 度；轉身期間不外擺', () => {
    const limit = (10 * Math.PI) / 180;
    for (const n of [...ACTIONS, 'side_walk']) {
      const sway = keysOf(n).get('side_tail_sway.rotation') as Key[];
      for (let f = 0; f <= duration(n); f++) expect(Math.abs(at(sway, f)), `${n} ${f}`).toBeLessThanOrEqual(/turn|return/.test(n) ? 1e-9 : limit);
    }
  });

  it('每一格只顯示一種身體：站立零件或四張整身圖之一', () => {
    const BODY = ['side_stand_torso', 'slot_side_pose_turn_15', 'slot_side_pose_turn_34', 'slot_side_pose_turn_profile', 'slot_side_pose_side_crouch'];
    for (const n of ACTIONS) {
      const k = keysOf(n);
      for (let f = 0; f <= duration(n); f++) expect(BODY.map((b) => at(k.get(`${b}.opacity`) as Key[], f)).sort(), `${n} ${f}`).toEqual([0, 0, 0, 0, 1]);
    }
  });
});
