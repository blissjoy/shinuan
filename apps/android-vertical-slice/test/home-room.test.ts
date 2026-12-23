/** App 首頁房間版面（#333）：舞台尺寸、家具反推位置、貓與陰影落點、素材不透明範圍、點擊部位與 require 路徑。 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import pngjs from 'pngjs';
import { describe, expect, it } from 'vitest';
import { touchRegion } from '@shinuan/cat-rive-bridge';
import {
  HOME_BACKGROUND_PATHS,
  HOME_CAT,
  HOME_FURNITURE,
  HOME_ROOM_VIEW,
  HOME_SHADOW_LAYERS,
  catRoomRect,
  cueRoomRect,
  furnitureImageRect,
  homeStageSize,
  toStageRect,
} from '../src/view-model/home-room';

const { PNG } = pngjs;
const repoRoot = join(import.meta.dirname, '..', '..', '..');
const uiSource = readFileSync(join(import.meta.dirname, '..', 'src', 'screens', 'screens.tsx'), 'utf8');
const STAGE_WIDTHS = [336, 480, 600];

describe('首頁舞台尺寸', () => {
  it('寬等於內容寬、上限 480，高依 1071／768', () => {
    expect(homeStageSize(336)).toEqual({ width: 336, height: (336 * 1071) / 768 });
    expect(homeStageSize(336).height).toBeCloseTo(469, 0);
    expect(homeStageSize(480)).toEqual({ width: 480, height: (480 * 1071) / 768 });
    expect(homeStageSize(600)).toEqual(homeStageSize(480));
    expect(homeStageSize(0)).toEqual({ width: 0, height: 0 });
  });

  it('顯示範圍上下緣對齊舞台上下緣', () => {
    for (const contentWidth of STAGE_WIDTHS) {
      const { width, height } = homeStageSize(contentWidth);
      const r = toStageRect({ left: 0, top: HOME_ROOM_VIEW.top, width: 768, height: HOME_ROOM_VIEW.bottom - HOME_ROOM_VIEW.top }, width);
      expect(r.left).toBe(0);
      expect(r.top).toBe(0);
      expect(r.width).toBeCloseTo(width);
      expect(r.height).toBeCloseTo(height);
    }
  });
});

describe('首頁家具', () => {
  it('順序與檔案固定', () => {
    expect(HOME_FURNITURE.map((f) => f.id)).toEqual(['curtain', 'shelf', 'plant', 'cushion', 'rug']);
  });

  it.each(HOME_FURNITURE)('$id：反推後不透明範圍落在目標矩形且等比例', (f) => {
    const image = furnitureImageRect(f);
    expect(image.width / image.height).toBeCloseTo(f.image.width / f.image.height);
    for (const contentWidth of STAGE_WIDTHS) {
      const { width } = homeStageSize(contentWidth);
      const scale = width / 768;
      const r = toStageRect(image, width);
      const k = r.width / f.image.width;
      expect(r.left + f.opaque.left * k).toBeCloseTo(f.target.left * scale);
      expect(r.top + f.opaque.top * k).toBeCloseTo((f.target.top - 300) * scale);
      expect(r.left + f.opaque.right * k).toBeCloseTo(f.target.right * scale);
      // 目標寬高經整數捨入，高度允許差 1 房間 px。
      expect(Math.abs(r.top + f.opaque.bottom * k - (f.target.bottom - 300) * scale)).toBeLessThanOrEqual(scale);
    }
  });

  it.each(HOME_FURNITURE)('$id：PNG 尺寸與不透明範圍（alpha > 16）相符', (f) => {
    const png = PNG.sync.read(readFileSync(join(repoRoot, f.path)));
    let left = png.width;
    let top = png.height;
    let right = 0;
    let bottom = 0;
    for (let y = 0; y < png.height; y++) {
      for (let x = 0; x < png.width; x++) {
        if (png.data[(y * png.width + x) * 4 + 3]! <= 16) continue;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x + 1);
        bottom = Math.max(bottom, y + 1);
      }
    }
    expect({ width: png.width, height: png.height }).toEqual(f.image);
    expect({ left, top, right, bottom }).toEqual(f.opaque);
  });
});

describe('首頁貓與陰影', () => {
  it.each(STAGE_WIDTHS)('內容寬 %i：身寬 180 房間 px、腳底與中心正確、方塊完整位於舞台內', (contentWidth) => {
    const stage = homeStageSize(contentWidth);
    const scale = stage.width / 768;
    const cat = toStageRect(catRoomRect(), stage.width);
    const k = cat.width / HOME_CAT.canvas;
    expect(cat.height).toBe(cat.width);
    expect((HOME_CAT.bodyRight - HOME_CAT.bodyLeft) * k).toBeCloseTo(180 * scale);
    expect(cat.left + ((HOME_CAT.bodyLeft + HOME_CAT.bodyRight) / 2) * k).toBeCloseTo(384 * scale);
    expect(cat.top + HOME_CAT.feetY * k).toBeCloseTo((1255 - 300) * scale);
    expect(cat.left).toBeGreaterThanOrEqual(0);
    expect(cat.top).toBeGreaterThanOrEqual(0);
    expect(cat.left + cat.width).toBeLessThanOrEqual(stage.width);
    expect(cat.top + cat.height).toBeLessThanOrEqual(stage.height);
  });

  it('陰影外圈 190×34（y 1234～1268）、內圈 0.72×0.55，且與腳底重疊', () => {
    const outer = HOME_SHADOW_LAYERS[0]!.rect;
    const inner = HOME_SHADOW_LAYERS.at(-1)!.rect;
    expect(outer).toEqual({ left: 384 - 95, top: 1234, width: 190, height: 34 });
    expect(inner.width).toBeCloseTo(190 * 0.72);
    expect(inner.height).toBeCloseTo(34 * 0.55);
    expect(HOME_CAT.roomFeetY).toBeGreaterThan(outer.top);
    expect(HOME_CAT.roomFeetY).toBeLessThan(outer.top + outer.height);
    expect(HOME_SHADOW_LAYERS.length).toBeGreaterThanOrEqual(2);
    expect(HOME_SHADOW_LAYERS.length).toBeLessThanOrEqual(4);
  });

  it('提示圖 96 房間 px，位置依類型', () => {
    expect(cueRoomRect(true)).toEqual({ left: 470, top: 960, width: 96, height: 96 });
    expect(cueRoomRect(false)).toEqual({ left: 200, top: 1230, width: 96, height: 96 });
  });
});

describe('貓方塊點擊部位', () => {
  it.each(STAGE_WIDTHS)('內容寬 %i：頭、背、尾中心命中，四角為 null', (contentWidth) => {
    const side = toStageRect(catRoomRect(), homeStageSize(contentWidth).width).width;
    const at = (u: number, v: number) => touchRegion(u * side, v * side, side, side);
    expect(at(0.5, 0.36)).toBe('head');
    expect(at(0.5, 0.66)).toBe('back');
    expect(at(0.83, 0.68)).toBe('tail');
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) expect(at(u, v)).toBeNull();
  });
});

describe('首頁資產引用', () => {
  it('screens.tsx 引用的背景與家具路徑與 home-room.ts 一致且檔案存在', () => {
    const paths = [...Object.values(HOME_BACKGROUND_PATHS), ...HOME_FURNITURE.map((f) => f.path)];
    const required = [...uiSource.matchAll(/require\('\.\.\/\.\.\/\.\.\/\.\.\/(assets\/scene\/(?:backgrounds|furniture)\/[^']+)'\)/g)].map((m) => m[1]!);
    expect([...required].sort()).toEqual([...paths].sort());
    for (const p of paths) expect(existsSync(join(repoRoot, p)), p).toBe(true);
    // 睡覺用夜景、醒著用日景，不可對調。
    const [, night, day] = /source=\{sleeping\s*\? require\('([^']+)'\)\s*: require\('([^']+)'\)/.exec(uiSource) ?? [];
    expect(night).toBe(`../../../../${HOME_BACKGROUND_PATHS.night}`);
    expect(day).toBe(`../../../../${HOME_BACKGROUND_PATHS.day}`);
    for (const f of HOME_FURNITURE) expect(uiSource).toContain(`${f.id}: require('../../../../${f.path}')`);
  });
});
