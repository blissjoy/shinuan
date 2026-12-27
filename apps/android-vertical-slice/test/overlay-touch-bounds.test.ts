import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isOnCat } from '../../../packages/pet-session/src/cat-silhouette';
import { BODY_LAYOUT_OFFSETS } from '../src/view-model/snapshot-layout';

const overlayDir = join(import.meta.dirname, '..', 'android', 'app', 'src', 'main', 'java', 'com', 'shinuan', 'vslice', 'overlay');
const table = readFileSync(join(overlayDir, 'TouchBounds.kt'), 'utf8');
const service = readFileSync(join(overlayDir, 'CatOverlayService.kt'), 'utf8');

type Row = { key: string; bounds: readonly (readonly number[])[] };
/** 讀 Kotlin 的外框表：`<動作>f to PoseBounds(CatBounds(一般體型), CatBounds(短腿))`。 */
function rows(name: string): Row[] {
  const block = new RegExp(`val ${name} = mapOf\\(([\\s\\S]*?)\\n\\)`).exec(table)![1]!;
  return [...block.matchAll(/^ {2}(\d+)f to PoseBounds\(CatBounds\(([^)]+)\), CatBounds\(([^)]+)\)\)/gm)]
    .map((m) => ({ key: m[1]!, bounds: [m[2]!, m[3]!].map((s) => s.split(',').map(Number)) }));
}
const TAILS = ['long_straight', 'fluffy_plume'];
const DROOPED = 5;

/** 在 1024 畫布上每 4 格取一點，回報落在外框之外的貓身。 */
function outside(local: number, core: number, shortLegs: boolean, box: readonly number[]): string[] {
  const offsets = BODY_LAYOUT_OFFSETS[shortLegs ? 'short_legs' : 'normal'];
  const [left, top, right, bottom] = box as [number, number, number, number];
  const bad: string[] = [];
  for (const tail of TAILS) for (let tailStateIndex = 0; tailStateIndex <= 7; tailStateIndex++) {
    const low = local < 6 && tailStateIndex === DROOPED ? 1024 : bottom;
    for (let y = 2; y < 1024; y += 4) for (let x = 2; x < 1024; x += 4) {
      if (x >= left && x < right && y >= top && y < low) continue;
      if (isOnCat(x / 1024, y / 1024, { offsets, coreAnimIndex: core, localMotionIndex: local, tail, tailStateIndex })) bad.push(`${tail}/${tailStateIndex} ${x},${y}`);
    }
  }
  return bad;
}

describe('放養貓的可觸控範圍（#264 缺陷 B-1）', () => {
  it('各姿勢的外框涵蓋首頁量得的整隻貓輪廓，短腿亦同', () => {
    const cores = rows('CORE_BOUNDS');
    const locals = rows('LOCAL_BOUNDS');
    expect(cores.map((r) => r.key)).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '14']);
    expect(locals.map((r) => r.key)).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']);
    // 首頁未量走路、起跳、落地壓低的輪廓（以站姿代替），不能拿來對照
    const unmeasured = new Set(['1', '2', '4']);
    for (const { key, bounds } of cores) if (key !== '1') bounds.forEach((b, i) => expect(outside(0, Number(key), i === 1, b), `core ${key} ${i}`).toEqual([]));
    for (const { key, bounds } of locals) if (!unmeasured.has(key)) bounds.forEach((b, i) => expect(outside(Number(key), 0, i === 1, b), `local ${key} ${i}`).toEqual([]));
  });

  it('只在 Android 13 以上套用，每幀比對、視窗重建後重套，不改視窗旗標', () => {
    expect(service).toMatch(/if \(Build\.VERSION\.SDK_INT < Build\.VERSION_CODES\.TIRAMISU\) return\s+val surface = rootView\?\.rootSurfaceControl \?: return/);
    expect(service).toMatch(/applyEnginePosition\(e\)\s+applyTouchableArea\(e\)/);
    expect(service).toContain('if (surface === touchableSurface && area == touchableArea) return');
    expect(service).not.toMatch(/LayoutParams\.FLAG_NOT_TOUCHABLE/);
  });
});
