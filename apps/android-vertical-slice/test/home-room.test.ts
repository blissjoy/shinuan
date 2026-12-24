/** 手機首頁引用的房間素材須與 @shinuan/pet-session 一致（#333、#350）；版面數值測試在 packages/pet-session/test/。 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HOME_BACKGROUND_PATHS, HOME_FURNITURE, HOME_PROPS, homeBowlLevels, propImagePath } from '@shinuan/pet-session';
import { EAT_MS, WATER_FEEDBACK, WATER_MS, createHomeController, type HomeControllerDeps, type HomeState } from '../src/home/home-actions';

const repoRoot = join(import.meta.dirname, '..', '..', '..');
const uiSource = readFileSync(join(import.meta.dirname, '..', 'src', 'screens', 'screens.tsx'), 'utf8');

describe('首頁資產引用', () => {
  it('screens.tsx 引用的背景、家具與道具路徑與共用資料一致且檔案存在', () => {
    const propImages = HOME_PROPS.flatMap((p) => p.images);
    const paths = [...Object.values(HOME_BACKGROUND_PATHS), ...HOME_FURNITURE.map((f) => f.path), ...propImages.map(propImagePath)];
    const required = [...uiSource.matchAll(/require\('\.\.\/\.\.\/\.\.\/\.\.\/(assets\/scene\/(?:backgrounds|furniture)\/[^']+)'\)/g)].map((m) => m[1]!);
    expect([...required].sort()).toEqual([...paths].sort());
    for (const p of paths) expect(existsSync(join(repoRoot, p)), p).toBe(true);
    // 睡覺用夜景、醒著用日景，不可對調。
    const [, night, day] = /source=\{sleeping\s*\? require\('([^']+)'\)\s*: require\('([^']+)'\)/.exec(uiSource) ?? [];
    expect(night).toBe(`../../../../${HOME_BACKGROUND_PATHS.night}`);
    expect(day).toBe(`../../../../${HOME_BACKGROUND_PATHS.day}`);
    for (const f of HOME_FURNITURE) expect(uiSource).toContain(`${f.id}: require('../../../../${f.path}')`);
    for (const image of propImages) expect(uiSource).toContain(`${image}: require('../../../../${propImagePath(image)}')`);
  });

  it('不再引用舊的跳出碗圖', () => {
    expect(uiSource).not.toMatch(/prop_(?:kibble|water)_bowl/);
  });

  it('房間內的圖都關閉淡入並以 resize 載入', () => {
    const images = [...uiSource.matchAll(/<Image\b[\s\S]*?\/>/g)].map((m) => m[0]).filter((tag) => !tag.includes('source={cue}'));
    expect(images.length).toBeGreaterThanOrEqual(5);
    for (const tag of images) {
      expect(tag).toContain('fadeDuration={0}');
      expect(tag).toContain('resizeMethod="resize"');
    }
  });
});

describe('首頁的碗跟著互動結果變化', () => {
  const EMPTY = { food_bowl: 'empty', water_bowl: 'empty' };

  function setup(interact?: HomeControllerDeps['interact']) {
    let now = 0;
    let nextId = 1;
    const timers = new Map<number, { at: number; fn: () => void }>();
    const seen: ReturnType<typeof homeBowlLevels>[] = [];
    // 與 screens.tsx 相同的換算；下方第一個案例確認畫面確實使用這個式子。
    const bowls = (home: HomeState) =>
      homeBowlLevels({ sleeping: home.isSleeping, eating: home.coreAnimIndex === 4, drinking: home.feedback === WATER_FEEDBACK });
    const c = createHomeController({
      apply: async () => undefined,
      setSleeping: async () => undefined,
      setHissing: async () => undefined,
      ...(interact ? { interact } : {}),
      setTimer: (fn, ms) => {
        timers.set(nextId, { at: now + ms, fn });
        return nextId++;
      },
      clearTimer: (h) => void timers.delete(h as number),
      onChange: (s) => void seen.push(bowls(s)),
    });
    const advance = (ms: number): void => {
      now += ms;
      for (const [id, timer] of [...timers]) {
        if (timer.at > now) continue;
        timers.delete(id);
        timer.fn();
      }
    };
    return { c, seen, advance, current: () => bowls(c.getState()) };
  }

  it('畫面以動作 4 判斷吃飯、以喝水提示判斷喝水', () => {
    expect(uiSource).toContain('homeBowlLevels({ sleeping, eating: home?.coreAnimIndex === 4, drinking: home?.feedback === WATER_FEEDBACK })');
  });

  it('結算失敗：從頭到尾都是空碗', async () => {
    const { c, seen, current } = setup(async () => ({ ok: false, message: '儲存失敗，請再試一次' }));
    await c.eat();
    expect(current()).toEqual(EMPTY);
    await c.water();
    expect(current()).toEqual(EMPTY);
    expect(seen.length).toBeGreaterThan(0);
    for (const levels of seen) expect(levels).toEqual(EMPTY);
  });

  it('連續按吃飯或喝水：對應的碗維持滿碗，結束後恢復空碗', async () => {
    const eat = setup();
    await Promise.all([eat.c.eat(), eat.c.eat(), eat.c.eat()]);
    expect(eat.current()).toEqual({ ...EMPTY, food_bowl: 'full' });
    eat.advance(EAT_MS);
    expect(eat.current()).toEqual(EMPTY);

    const water = setup();
    await Promise.all([water.c.water(), water.c.water()]);
    expect(water.current()).toEqual({ ...EMPTY, water_bowl: 'full' });
    water.advance(WATER_MS);
    expect(water.current()).toEqual(EMPTY);
  });

  it('喝水提示還在時去睡覺：立刻是空碗', async () => {
    const { c, current } = setup();
    await c.water();
    await c.sleep();
    expect(c.getState().isSleeping).toBe(true);
    expect(current()).toEqual(EMPTY);
  });
});
