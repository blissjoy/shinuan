/** 首頁房間版面（#333、#350）：舞台尺寸、家具與道具反推位置、貓與陰影落點、素材不透明範圍、點擊部位與碗的狀態。 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import pngjs from 'pngjs';
import { describe, expect, it } from 'vitest';
import { touchRegion } from '../../cat-rive-bridge/src/index';
import {
  HOME_CAT,
  HOME_DOOR_PATHS,
  HOME_DOOR_RECT,
  HOME_DOOR_SPRITE,
  HOME_FURNITURE,
  HOME_PROPS,
  HOME_ROOM_VIEW,
  HOME_SHADOW_LAYERS,
  catRoomRect,
  cueRoomRect,
  cueEarLift,
  CUE_MAX_OFFSET,
  HOME_PERCHES,
  furnitureImageRect,
  bowlFreshnessLayer,
  HOME_ROOM_SIZE,
  BALL_ROLL,
  BALL_TAP_RECT,
  ballRollDegrees,
  BOWL_TAP_RECTS,
  LITTER_BOX_CUE_RECT,
  ALERT_CUE_RECTS,
  HOME_BOWLS,
  LITTER_BOX_LEVELS,
  LITTER_BOX_PATHS,
  LITTER_BOX_SPRITE,
  LITTER_BOX_TAP_RECT,
  homeStageSize,
  propImagePath,
  propShadowLayers,
  toStagePercent,
  toStageRect,
  visiblePropImage,
  type Edges,
  type HomePropId,
} from '../src/index';

const { PNG } = pngjs;
const repoRoot = join(import.meta.dirname, '..', '..', '..');
const STAGE_WIDTHS = [336, 480, 600];

/** PNG 尺寸與不透明範圍（alpha > 16）；`fromY` 以上的像素不計。 */
function measure(path: string, fromY = 0): { image: { width: number; height: number }; opaque: Edges } {
  const png = PNG.sync.read(readFileSync(join(repoRoot, path)));
  let left = png.width;
  let top = png.height;
  let right = 0;
  let bottom = 0;
  for (let y = fromY; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      if (png.data[(y * png.width + x) * 4 + 3]! <= 16) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + 1);
      bottom = Math.max(bottom, y + 1);
    }
  }
  return { image: { width: png.width, height: png.height }, opaque: { left, top, right, bottom } };
}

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
    expect(HOME_FURNITURE.map((f) => f.id)).toEqual(['curtain', 'shelf', 'plant', 'rug', 'cushion']);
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
    expect(measure(f.path)).toEqual({ image: f.image, opaque: f.opaque });
  });
});

describe('家門（#370）', () => {
  it('兩張圖尺寸相同，不透明範圍的聯集與擺放資料相符，門框差距不超過 1 px', () => {
    const [closed, open] = [measure(HOME_DOOR_PATHS.closed), measure(HOME_DOOR_PATHS.open)];
    expect(closed.image).toEqual(HOME_DOOR_SPRITE.image);
    expect(open.image).toEqual(HOME_DOOR_SPRITE.image);
    const [a, b] = [closed.opaque, open.opaque];
    expect({
      left: Math.min(a.left, b.left),
      top: Math.min(a.top, b.top),
      right: Math.max(a.right, b.right),
      bottom: Math.max(a.bottom, b.bottom),
    }).toEqual(HOME_DOOR_SPRITE.opaque);
    for (const side of ['left', 'top', 'right', 'bottom'] as const) expect(Math.abs(a[side] - b[side]), side).toBeLessThanOrEqual(1);
  });

  it('等比例、門底貼齊踢腳板，且完全在點擊範圍內', () => {
    const { opaque, target } = HOME_DOOR_SPRITE;
    const k = (target.right - target.left) / (opaque.right - opaque.left);
    expect(Math.abs((opaque.bottom - opaque.top) * k - (target.bottom - target.top))).toBeLessThanOrEqual(1);
    expect(target.bottom).toBe(1050);
    expect(target.left).toBeGreaterThanOrEqual(HOME_DOOR_RECT.left);
    expect(target.top).toBeGreaterThanOrEqual(HOME_DOOR_RECT.top);
    expect(target.right).toBeLessThanOrEqual(HOME_DOOR_RECT.left + HOME_DOOR_RECT.width);
    expect(target.bottom).toBeLessThanOrEqual(HOME_DOOR_RECT.top + HOME_DOOR_RECT.height);
  });
});

describe('貓砂盆（#416）', () => {
  it('四張圖尺寸相同，不透明範圍與擺放資料相符', () => {
    expect(LITTER_BOX_LEVELS).toEqual(['clean', 'pee', 'poop', 'both']);
    for (const level of LITTER_BOX_LEVELS) {
      const { image, opaque } = measure(LITTER_BOX_PATHS[level]);
      expect(image, level).toEqual(LITTER_BOX_SPRITE.image);
      // 乾淨那張的邊緣較淡，差 2～3 px，畫面上不到 1 房間 px。
      for (const side of ['left', 'top', 'right', 'bottom'] as const) expect(Math.abs(opaque[side] - LITTER_BOX_SPRITE.opaque[side]), `${level} ${side}`).toBeLessThanOrEqual(3);
    }
  });

  it('等比例；點擊範圍蓋住盆身，且不與食物碗、家門重疊；提示圖在盆正上方', () => {
    const { opaque, target } = LITTER_BOX_SPRITE;
    const k = (target.right - target.left) / (opaque.right - opaque.left);
    expect(Math.abs((opaque.bottom - opaque.top) * k - (target.bottom - target.top))).toBeLessThanOrEqual(1);
    const tap = LITTER_BOX_TAP_RECT;
    const food = BOWL_TAP_RECTS.food_bowl;
    expect(tap.left - (food.left + food.width), '離食物碗遠').toBeGreaterThan(300);
    expect(tap.left).toBeGreaterThanOrEqual(HOME_DOOR_RECT.left + HOME_DOOR_RECT.width);
    expect(tap.left + tap.width).toBeLessThanOrEqual(HOME_ROOM_SIZE.width);
    expect(tap.top).toBeLessThanOrEqual(target.top);
    expect(tap.top + tap.height).toBeGreaterThanOrEqual(target.bottom);
    const cue = LITTER_BOX_CUE_RECT;
    expect(cue.top + cue.height).toBeLessThanOrEqual(target.top);
    expect(cue.left + cue.width / 2).toBe((target.left + target.right) / 2);
  });
});

describe('空碗與髒貓砂盆的驚嘆號', () => {
  it('在各自的正上方，互不相碰、不超出房間', () => {
    const cues = [...HOME_BOWLS, { id: 'litter_box' as const, target: LITTER_BOX_SPRITE.target }].map((p) => {
      const cue = ALERT_CUE_RECTS[p.id];
      expect(cue.left + cue.width / 2).toBe((p.target.left + p.target.right) / 2);
      expect(cue.top + cue.height).toBeLessThanOrEqual(p.target.top);
      expect(cue.left).toBeGreaterThanOrEqual(0);
      expect(cue.left + cue.width).toBeLessThanOrEqual(HOME_ROOM_SIZE.width);
      return cue;
    });
    const lefts = cues.map((cue) => cue.left).sort((a, b) => a - b);
    lefts.slice(1).forEach((left, i) => expect(left - lefts[i]!).toBeGreaterThan(cues[0]!.width));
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

const prop = (id: HomePropId) => HOME_PROPS.find((p) => p.id === id)!;
const BOWLS = [prop('water_bowl'), prop('food_bowl')];

describe('首頁道具', () => {
  it('順序與狀態圖固定', () => {
    expect(HOME_PROPS.map((p) => p.id)).toEqual(['water_bowl', 'food_bowl', 'toy_ball_yarn']);
    for (const p of BOWLS) expect(p.images).toEqual([`${p.id}__empty`, `${p.id}__half`, `${p.id}__full`]);
    expect(prop('toy_ball_yarn').images).toEqual(['toy_ball_yarn']);
  });

  it('落點符合派工座標', () => {
    expect(HOME_PROPS.map((p) => p.target)).toEqual([
      { left: 76, top: 1060, right: 153, bottom: 1121 },
      { left: 162, top: 1060, right: 239, bottom: 1121 },
      { left: 146, top: 1238, right: 206, bottom: 1298 },
    ]);
  });

  it.each(HOME_PROPS.flatMap((p) => p.images.map((image) => ({ image, p }))))('$image：圖檔尺寸與不透明範圍相符，各狀態左右下緣一致', ({ image, p }) => {
    const actual = measure(propImagePath(image));
    // 飼料滿碗的飼料堆高出碗緣（上緣 13），其餘狀態都與換算用的範圍完全相同。
    const top = image === 'food_bowl__full' ? 13 : p.opaque.top;
    expect(actual).toEqual({ image: p.image, opaque: { ...p.opaque, top } });
  });

  it.each(HOME_PROPS)('$id：不透明範圍等比落在目標矩形', (p) => {
    const rect = furnitureImageRect(p);
    const k = rect.width / p.image.width;
    expect(rect.height / p.image.height).toBeCloseTo(k);
    expect(rect.left + p.opaque.left * k).toBeCloseTo(p.target.left);
    expect(rect.top + p.opaque.top * k).toBeCloseTo(p.target.top);
    expect(rect.left + p.opaque.right * k).toBeCloseTo(p.target.right);
    // 目標寬高經整數捨入，高度允許差 1 房間 px。
    expect(Math.abs(rect.top + p.opaque.bottom * k - p.target.bottom)).toBeLessThanOrEqual(1);
  });

  it('碗不與貓身體、盆栽盆身、地墊重疊，兩個碗也不互相重疊', () => {
    const plant = HOME_FURNITURE.find((f) => f.id === 'plant')!;
    const rug = HOME_FURNITURE.find((f) => f.id === 'rug')!;
    const plantRect = furnitureImageRect(plant);
    const k = plantRect.width / plant.image.width;
    for (const { target } of BOWLS) {
      expect(target.right).toBeLessThanOrEqual(294);
      expect(target.bottom).toBeLessThanOrEqual(rug.target.top);
      // 碗所在高度以下的盆栽像素只剩盆身（葉子都在更上方）。
      const pot = measure(plant.path, Math.floor((target.top - plantRect.top) / k)).opaque;
      expect(plantRect.left + pot.right * k).toBeLessThanOrEqual(target.left);
    }
    expect(BOWLS[0]!.target.right).toBeLessThan(BOWLS[1]!.target.left);
  });

  it.each(HOME_PROPS)('$id：道具與陰影全部在可見範圍內', (p) => {
    for (const { left, top, right, bottom } of [
      p.target,
      ...propShadowLayers(p).map(({ rect: r }) => ({ left: r.left, top: r.top, right: r.left + r.width, bottom: r.top + r.height })),
    ]) {
      expect(left).toBeGreaterThanOrEqual(0);
      expect(right).toBeLessThanOrEqual(768);
      expect(top).toBeGreaterThanOrEqual(HOME_ROOM_VIEW.top);
      expect(bottom).toBeLessThanOrEqual(HOME_ROOM_VIEW.bottom);
    }
  });

  it.each(HOME_PROPS)('$id：三層陰影置中於道具、中心在下緣上方 3 px', (p) => {
    const width = p.target.right - p.target.left;
    const layers = propShadowLayers(p);
    expect(layers.map((l) => l.color)).toEqual(HOME_SHADOW_LAYERS.map((l) => l.color));
    ([[1.02, 0.2], [0.9, 0.15], [0.76, 0.1]] as const).forEach(([w, h], i) => {
      const { rect } = layers[i]!;
      expect(rect.width).toBeCloseTo(width * w);
      expect(rect.height).toBeCloseTo(width * h);
      expect(rect.left + rect.width / 2).toBeCloseTo((p.target.left + p.target.right) / 2);
      expect(rect.top + rect.height / 2).toBeCloseTo(p.target.bottom - 3);
    });
  });
});

describe('碗的狀態', () => {
  const bowls = HOME_PROPS.filter((p) => p.id !== 'toy_ball_yarn');

  it('新鮮、空碗與毛線球沒有變色層；不新鮮的變色層落在碗的不透明範圍內，越舊越深', () => {
    const alpha = (color: string): number => Number(/([\d.]+)\)$/.exec(color)![1]);
    expect(bowlFreshnessLayer(HOME_PROPS.find((p) => p.id === 'toy_ball_yarn')!, 'full', 'spoiled')).toBeNull();
    for (const p of bowls) {
      expect(bowlFreshnessLayer(p, 'empty', null)).toBeNull();
      for (const level of ['half', 'full'] as const) {
        expect(bowlFreshnessLayer(p, level, 'fresh')).toBeNull();
        const stale = bowlFreshnessLayer(p, level, 'stale')!;
        const spoiled = bowlFreshnessLayer(p, level, 'spoiled')!;
        expect(stale.rect).toEqual(spoiled.rect);
        expect(alpha(spoiled.color)).toBeGreaterThan(alpha(stale.color));
        expect(stale.rect.left).toBeGreaterThan(p.target.left);
        expect(stale.rect.left + stale.rect.width).toBeLessThan(p.target.right);
        expect(stale.rect.top + stale.rect.height).toBeLessThan(p.target.bottom);
      }
    }
  });

  it('點擊範圍包住各自的碗且互不重疊', () => {
    for (const p of bowls) {
      const tap = BOWL_TAP_RECTS[p.id as keyof typeof BOWL_TAP_RECTS];
      expect(tap.left).toBeLessThanOrEqual(p.target.left);
      expect(tap.top).toBeLessThanOrEqual(p.target.top);
      expect(tap.left + tap.width).toBeGreaterThanOrEqual(p.target.right);
      expect(tap.top + tap.height).toBeGreaterThanOrEqual(p.target.bottom);
    }
    expect(BOWL_TAP_RECTS.water_bowl.left + BOWL_TAP_RECTS.water_bowl.width).toBeLessThanOrEqual(BOWL_TAP_RECTS.food_bowl.left);
  });

  it('依狀態選圖（含 PR-3 會用到的一半），毛線球只有一張', () => {
    const levels = { water_bowl: 'half', food_bowl: 'full' } as const;
    expect(HOME_PROPS.map((p) => visiblePropImage(p.id, levels))).toEqual(['water_bowl__half', 'food_bowl__full', 'toy_ball_yarn']);
  });
});

describe('舞台百分比', () => {
  it('與 dp 換算結果一致（網頁與手機位置相同）', () => {
    const { width, height } = homeStageSize(480);
    for (const rect of [catRoomRect(), cueRoomRect(true), ...[...HOME_FURNITURE, ...HOME_PROPS].map(furnitureImageRect)]) {
      const dp = toStageRect(rect, width);
      const percent = toStagePercent(rect);
      expect((percent.left * width) / 100).toBeCloseTo(dp.left);
      expect((percent.top * height) / 100).toBeCloseTo(dp.top);
      expect((percent.width * width) / 100).toBeCloseTo(dp.width);
      expect((percent.height * height) / 100).toBeCloseTo(dp.height);
    }
  });
});

describe('毛線球滾動', () => {
  const ball = HOME_PROPS.find((p) => p.id === 'toy_ball_yarn')!;

  it('從原位出發、回到原位，全程不出房間', () => {
    expect(BALL_ROLL[0]).toEqual({ at: 0, dx: 0 });
    expect(BALL_ROLL.at(-1)).toEqual({ at: 1, dx: 0 });
    for (const [i, k] of BALL_ROLL.entries()) {
      if (i > 0) expect(k.at).toBeGreaterThan(BALL_ROLL[i - 1]!.at);
      expect(ball.target.left + k.dx).toBeGreaterThan(0);
      expect(ball.target.right + k.dx).toBeLessThan(HOME_ROOM_SIZE.width);
    }
  });

  it('滾一圈的距離剛好轉 360 度；點擊範圍包住球', () => {
    expect(ballRollDegrees((ball.target.right - ball.target.left) * Math.PI)).toBeCloseTo(360, 6);
    expect(BALL_TAP_RECT.left).toBeLessThanOrEqual(ball.target.left);
    expect(BALL_TAP_RECT.left + BALL_TAP_RECT.width).toBeGreaterThanOrEqual(ball.target.right);
    expect(BALL_TAP_RECT.top).toBeLessThanOrEqual(ball.target.top);
    expect(BALL_TAP_RECT.top + BALL_TAP_RECT.height).toBeGreaterThanOrEqual(ball.target.bottom);
  });
});

describe('大耳貓的提示泡泡不蓋住耳尖（#333）', () => {
  const EARS = ['small_round', 'pointed_medium', 'folded_tip', 'tufted_large'] as const;
  /** 右耳素材的不透明範圍。 */
  const earBox = (ears: (typeof EARS)[number]): Edges => {
    const folder = ears === 'small_round' ? 'exotic_flat_face' : 'shared_variants';
    const png = PNG.sync.read(readFileSync(join(repoRoot, 'assets', 'cats', folder, `ear_R__${ears}__fur_base.png`)));
    const box = { left: png.width, top: png.height, right: 0, bottom: 0 };
    for (let y = 0; y < png.height; y++) {
      for (let x = 0; x < png.width; x++) {
        if (png.data[(y * png.width + x) * 4 + 3]! <= 16) continue;
        box.left = Math.min(box.left, x);
        box.top = Math.min(box.top, y);
        box.right = Math.max(box.right, x + 1);
        box.bottom = Math.max(box.bottom, y + 1);
      }
    }
    return box;
  };
  const BASE = earBox('small_round');
  /** 貓圖（1024）上小圓耳的右耳尖列與外緣（`cat-silhouette.ts` 實測）；其他耳型依素材差（場景縮放 0.42）換算。 */
  const POSES = { idle: { top: 144, right: 748 }, sit: { top: 240, right: 746 } };
  const earTip = (ears: (typeof EARS)[number], pose: keyof typeof POSES) => ({
    top: POSES[pose].top + (earBox(ears).top - BASE.top) * 0.42,
    right: POSES[pose].right + (earBox(ears).right - BASE.right) * 0.42,
  });
  const cat = catRoomRect();
  const k = cat.width / HOME_CAT.canvas;
  const viewHeight = HOME_ROOM_VIEW.bottom - HOME_ROOM_VIEW.top;
  /** 各落點可站的貓中心 x 兩端與腳底 y。 */
  const spots = HOME_PERCHES.flatMap((p) => {
    const half = HOME_CAT.roomBodyWidth / 2;
    return [p.left + half, p.right - half].map((x) => ({ id: p.id, dx: x - HOME_CAT.roomCenterX, dy: p.footY - HOME_CAT.roomFeetY }));
  });
  const overlaps = (ears: (typeof EARS)[number], pose: keyof typeof POSES, { dx, dy }: { dx: number; dy: number }, lift: number) => {
    const cue = cueRoomRect(true);
    const cueLeft = cue.left + Math.min(dx, CUE_MAX_OFFSET * HOME_ROOM_SIZE.width);
    const tip = earTip(ears, pose);
    return cat.left + tip.right * k + dx > cueLeft && cat.top + tip.top * k + dy < cue.top + cue.height + dy - lift;
  };
  const liftOf = (ears: (typeof EARS)[number], dx: number) => cueEarLift(ears, dx / HOME_ROOM_SIZE.width) * viewHeight;

  it('大耳貓坐在坐墊：原位置會蓋住耳尖，上移後不重疊且整顆在可視範圍', () => {
    const cushion = spots.find((s) => s.id === 'cushion')!;
    const cue = cueRoomRect(true);
    for (const pose of ['idle', 'sit'] as const) {
      expect(overlaps('tufted_large', pose, cushion, 0)).toBe(true);
      expect(overlaps('tufted_large', pose, cushion, liftOf('tufted_large', cushion.dx))).toBe(false);
    }
    const top = cue.top + cushion.dy - liftOf('tufted_large', cushion.dx);
    expect(top).toBeGreaterThanOrEqual(HOME_ROOM_VIEW.top);
    expect(cue.left + CUE_MAX_OFFSET * HOME_ROOM_SIZE.width + cue.width).toBeLessThanOrEqual(HOME_ROOM_SIZE.width);
  });

  it('大耳貓在坐墊、地板、跳台都不重疊且不出可視範圍；原本沒重疊的位置不上移', () => {
    for (const spot of spots) {
      const lift = liftOf('tufted_large', spot.dx);
      for (const pose of ['idle', 'sit'] as const) expect(overlaps('tufted_large', pose, spot, lift), `${spot.id} ${pose}`).toBe(false);
      expect(cueRoomRect(true).top + spot.dy - lift).toBeGreaterThanOrEqual(HOME_ROOM_VIEW.top);
      if (!overlaps('tufted_large', 'idle', spot, 0)) expect(lift).toBe(0);
    }
  });

  it('其他耳型在坐墊右端：原位置會碰到耳朵，上移後不重疊且整顆在可視範圍；上移量不超過大耳（#395）', () => {
    const cushion = spots.filter((s) => s.id === 'cushion').at(-1)!;
    for (const ears of EARS.filter((e) => e !== 'tufted_large')) {
      const lift = liftOf(ears, cushion.dx);
      expect(overlaps(ears, 'idle', cushion, 0), ears).toBe(true);
      expect(lift, ears).toBeLessThan(liftOf('tufted_large', cushion.dx));
    }
  });

  it('其他耳型在坐墊、地板、跳台都不重疊且不出可視範圍；原本沒重疊的位置不上移（#395）', () => {
    for (const ears of EARS.filter((e) => e !== 'tufted_large')) {
      for (const spot of spots) {
        const lift = liftOf(ears, spot.dx);
        for (const pose of ['idle', 'sit'] as const) expect(overlaps(ears, pose, spot, lift), `${ears} ${spot.id} ${pose}`).toBe(false);
        expect(cueRoomRect(true).top + spot.dy - lift).toBeGreaterThanOrEqual(HOME_ROOM_VIEW.top);
        if (!overlaps(ears, 'idle', spot, 0)) expect(lift, `${ears} ${spot.id}`).toBe(0);
      }
    }
  });

  it('大耳上移量維持原值；不認得的耳型不上移', () => {
    expect(cueEarLift('tufted_large', 0.3)).toBeCloseTo(0.04948646125116713, 6);
    expect(cueEarLift('unknown', 0.3)).toBe(0);
  });
});
