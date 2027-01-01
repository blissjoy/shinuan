import { writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { adoptToHome, birthAndWaitCards, callToPlay, litterPickCat, openParents, petByKeyboard, pickPairAndConfirm, readVm, selectSeed, setPlayful, startAtHour, waitStageSettled, passAdoptedCard } from './helpers';

/** 時間與時區（`playwright.config.ts`）固定時，Game Core 的隨機種子與決策也固定：此刻的姿勢一定是站立。 */
const STANDING_AT = new Date('2027-03-01T12:00:00+08:00');

/**
 * 此刻領養或重新載入，貓的決策一定是走路：種子取自載入時間，領養用第 1 次抽樣、重新載入用第 3 次（建立時抽行為與
 * 時長，套用存檔後重抽），這一刻兩次都大於 0.998，任何個性都落在最後一段「走路」。時間固定，決策就不會結束，
 * 貓會在地板上一直左右來回。改動決策機率或種子後若不再走路，測試會直接失敗，要重新挑時刻。
 */
const WALKING_AT = new Date('2027-03-01T12:17:26.628+08:00');

test('站著時視線跟著滑鼠，離開後放開', async ({ page }) => {
  await page.clock.setFixedTime(STANDING_AT);
  await adoptToHome(page);
  const canvas = page.locator('.stage-canvas');
  await expect.poll(async () => await readVm(page)).toMatchObject({ coreAnimIndex: 0, localMotionIndex: 0, isSleeping: false });
  for (const leave of ['pointercancel', 'pointerout'] as const) {
    await canvas.evaluate((el) => {
      const b = el.getBoundingClientRect();
      for (let i = 0; i < 80; i++) el.dispatchEvent(new PointerEvent('pointermove', {
        bubbles: true, pointerType: 'mouse', clientX: b.left + b.width * i / 100, clientY: b.top + b.height / 4,
      }));
    });
    expect((await readVm(page))['lookX']).toBeCloseTo(0.58, 1);
    await canvas.dispatchEvent(leave, { pointerType: 'mouse' });
    expect((await readVm(page))['lookX']).toBe(0);
  }
  expect(await readVm(page)).toMatchObject({ coreAnimIndex: 0, isSleeping: false });
});

test('room touch, food, water and sleep cues', async ({ page }, info) => {
  const id = (value: string) => page.getByTestId(value);
  await startAtHour(page, 12);
  await adoptToHome(page);
  await setPlayful(page);
  const canvas = page.locator('.stage-canvas');
  const box = (await canvas.boundingBox())!;
  // 坐墊超出房間右緣；房間不可被捲動，否則會整個偏移、右邊留白。
  expect(await page.locator('.home-stage').evaluate((el) => { el.scrollLeft = 90; return el.scrollLeft; })).toBe(0);
  const read = () => readVm(page);
  // 前後讀數在頁面內一次完成，電腦忙時才不會讀到已自然結束的反應。
  const move = async () => canvas.evaluate(async el => {
    const vm = () => (el as HTMLCanvasElement & { readVm(): Record<string, number | boolean | null> }).readVm();
    const before = vm();
    const b = el.getBoundingClientRect();
    for (let i = 0; i < 80; i++) el.dispatchEvent(new PointerEvent('pointermove', {
      bubbles: true, pointerType: 'mouse', clientX: b.left + b.width * i / 100, clientY: b.top + b.height / 4,
    }));
    await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    return { before, after: vm() };
  });
  // 點到貓以外的地方沒有反應。
  await canvas.click({ position: { x: 2, y: 2 } });
  await expect(id('home-feedback')).toHaveText('');
  expect((await read())['coreAnimIndex']).not.toBe(5);
  // 剛領養的貓可能站著、趴著或在睡覺；三個點在各種姿勢都分別是頭、背、尾。
  for (const [x, y, icon, tilt, tail] of [[0.36, 0.55, 'heart', 0.5, 1], [0.6, 0.8, 'heart', -0.35, 3], [0.92, 0.72, 'ball', 0, 2]] as const) {
    await canvas.click({ position: { x: box.width * x, y: box.height * y } });
    await expect(page.locator('.home-cue')).toHaveAttribute('src', new RegExp('icon_' + icon));
    const reaction = await read();
    expect(reaction['petTilt']).toBeCloseTo(tilt);
    expect(reaction['tailStateIndex']).toBe(tail);
    const moved = await move();
    expect(moved.after).toEqual(moved.before);
    await page.waitForTimeout(350);
    await page.screenshot({ path: info.outputPath('touch-' + y + '.png') });
    // 播放中的摸頭會被忽略，等這次結束再點下一處。
    await expect.poll(async () => (await read())['petTilt'], { timeout: 15_000 }).toBe(0);
    await expect.poll(async () => (await read())['tailStateIndex'], { timeout: 15_000 }).not.toBe(reaction['tailStateIndex']);
  }
  // 玩耍：從工具列選毛線球或點房間的球，貓走到球旁做玩耍動作、冒愛心，球滾動後回到原位。
  const ballX = async () => (await id('home-prop-toy_ball_yarn').locator('img').boundingBox())!.x;
  await expect.poll(async () => (await read())['coreAnimIndex'], { timeout: 15_000 }).not.toBe(5);
  const ballHome = await ballX();
  const playYarn = async () => {
    await id('btn-home-toy').click();
    await id('btn-toy-yarn').click();
  };
  for (const [shot, press] of [['toy-menu-yarn', playYarn], ['room-yarn', () => id('btn-toy_ball_yarn').click()]] as const) {
    await page.emulateMedia({ reducedMotion: 'no-preference' }); // 測試設定預設「減少動態」，球不會滾
    await callToPlay(page, press);
    await expect.poll(async () => Math.abs((await ballX()) - ballHome), { intervals: [50], timeout: 15_000 }).toBeGreaterThan(10);
    expect(await read()).toMatchObject({ coreAnimIndex: 7 });
    await expect(page.locator('.home-cue')).toHaveAttribute('src', /icon_heart/);
    await page.screenshot({ path: info.outputPath(shot + '.png') });
    await expect.poll(ballX, { timeout: 15_000 }).toBeCloseTo(ballHome, 0);
    await page.emulateMedia({ reducedMotion: 'reduce' }); // 玩完就停在原地，不讓貓走到碗前面影響後續步驟
    await page.waitForTimeout(2200);
  }
  await callToPlay(page, playYarn);
  await page.waitForTimeout(500);
  expect(await ballX()).toBeCloseTo(ballHome, 0);
  // 房間內的碗：目前可見的圖只有一張，且就是該狀態的圖。
  const expectBowl = async (bowl: 'food_bowl' | 'water_bowl', level: 'empty' | 'full') => {
    const prop = id('home-prop-' + bowl);
    await expect(prop).toHaveAttribute('data-image', bowl + '__' + level);
    expect(await prop.locator('img').evaluateAll(els => els
      .filter(el => getComputedStyle(el).opacity === '1')
      .map(el => /furn_(\w+)/.exec((el as HTMLImageElement).src)?.[1]))).toEqual([bowl + '__' + level]);
  };
  await expectBowl('food_bowl', 'empty');
  await expectBowl('water_bowl', 'empty');
  // 工具列打開和點碗一樣的選單，選補滿才放（D-UP-11）；食物留在碗裡（剛領養不餓，不會立刻吃完）；再補一次提示還是滿的。
  for (const [action, bowl, filled, full] of [['food', 'food_bowl', '飼料裝滿了 🐟', '飼料還是滿的，也很新鮮'], ['water', 'water_bowl', '水裝滿了 💧', '水還是滿的，也很新鮮']] as const) {
    const fill = async () => {
      await id('btn-home-' + action).click();
      await id('btn-bowl-fill').click();
    };
    await fill();
    await expect(id('home-feedback')).toHaveText(filled);
    await expectBowl(bowl, 'full');
    await fill();
    await expect(id('home-feedback')).toHaveText(full);
    await page.screenshot({ path: info.outputPath(action + '.png') });
  }
  // 狀態列展開：面板浮在房間上，不推動房間；再點收合。
  // 比文件座標：點擊前 Playwright 可能自動捲動頁面，視窗座標會跟著變。
  const stagePageTop = () => id('home-stage').evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const stageTop = await stagePageTop();
  await id('home-status').click();
  await expect(id('home-status')).toHaveAttribute('aria-expanded', 'true');
  await expect(id('home-status-panel')).toContainText(/^.+飽食\d+水分\d+心情\d+健康\d+積分\d+/);
  await expect(id('home-streak')).toContainText('餵食✓ 喝水✓ 陪伴✓');
  expect(await stagePageTop()).toBe(stageTop);
  // 面板範圍內都點在面板上，不會穿透到底下的貓、碗或毛線球。
  await id('home-status-panel').scrollIntoViewIfNeeded();
  expect(await id('home-status-panel').evaluate((panel) => {
    const { left, top, width, height } = panel.getBoundingClientRect();
    const missed: string[] = [];
    for (let i = 1; i < 10; i++)
      for (let j = 1; j < 10; j++)
        if (!panel.contains(document.elementFromPoint(left + (width * i) / 10, top + (height * j) / 10))) missed.push(`${i},${j}`);
    return missed;
  })).toEqual([]);
  await page.screenshot({ path: info.outputPath('status-panel.png') });
  await id('home-status').click();
  await expect(id('home-status-panel')).toHaveCount(0);
  // 點面板外面只收合：點在齒輪的位置也不會打開設定。
  await id('home-status').click();
  const gear = (await id('btn-home-settings').boundingBox())!;
  await page.mouse.click(gear.x + gear.width / 2, gear.y + gear.height / 2);
  await expect(id('home-status-panel')).toHaveCount(0);
  await expect(id('home-settings-panel')).toHaveCount(0);
  // 點碗：只有圖示，新鮮度只給螢幕報讀；倒掉後立即補滿。
  await id('btn-food_bowl').click();
  await expect(id('bowl-panel')).toHaveAccessibleName('飼料・還很新鮮');
  await expect(id('bowl-panel')).toHaveText('');
  await page.screenshot({ path: info.outputPath('bowl-panel.png') });
  await id('btn-bowl-empty').click();
  await expect(id('bowl-panel')).toHaveCount(0);
  await expect(id('home-feedback')).toHaveText('飼料裝滿了 🐟');
  await expectBowl('food_bowl', 'full');
  await expect(id('alert-cue-food_bowl')).toHaveCount(0);
  await id('btn-food_bowl').click();
  await id('menu-backdrop').click({ position: { x: 5, y: 5 } });
  await expect(id('bowl-panel')).toHaveCount(0);
  for (const [width, height] of [[320, 680], [390, 844], [480, 900]] as const) {
    await page.setViewportSize({ width, height });
    // 摸頭（5）或玩耍（7）播放中會忽略摸貓，等播完。
    await expect.poll(async () => [5, 7].includes(Number((await read())['coreAnimIndex'])), { timeout: 15_000 }).toBe(false);
    await petByKeyboard(page);
    await expect(canvas).toBeInViewport({ ratio: 0.95 });
    await expect(page.locator('.home-cue')).toHaveAttribute('src', /icon_heart/);
    await page.waitForTimeout(400);
    await page.screenshot({ path: info.outputPath('room-' + width + '.png') });
  }
});

/** 時間固定後往後撥，直到條件成立；兩步之間留時間讓貓跳完。 */
async function advanceUntil(page: Page, done: () => Promise<boolean>): Promise<void> {
  for (let t = await page.evaluate(() => Date.now()); !(await done()); ) {
    t += 10_000;
    expect(t - STANDING_AT.getTime(), '應在期限內出現').toBeLessThan(3_600_000);
    await page.clock.setFixedTime(t);
    await page.waitForTimeout(1200);
  }
}

/** 正在走路：正面走路（coreAnimIndex 1），或側走與轉身（localMotionIndex 6～10，此時 coreAnimIndex 為 0）。 */
function isWalkingVm(vm: Record<string, number | boolean | null>): boolean {
  const local = Number(vm['localMotionIndex']);
  return vm['coreAnimIndex'] === 1 || (local >= 6 && local <= 10);
}

/** 重新載入首頁讓貓從地板中央開始走路（時間須已固定在 `WALKING_AT`）；不撥時間，也不必碰運氣等走路決策。 */
async function walkFromReload(page: Page): Promise<void> {
  await page.reload();
  await expect(page.getByTestId('screen-home')).toBeVisible();
  expect(await waitStageSettled(page)).toBe('ready');
  await page.evaluate(() => window.scrollTo(0, 0)); // 測試用畫面座標，先回到頂端
  await expect.poll(async () => isWalkingVm(await readVm(page)), { message: 'WALKING_AT 載入後的決策應為走路', timeout: 10_000 }).toBe(true);
}

test('貓在地板上走路：陰影與點擊範圍跟著貓、摸頭時停下、減少動態時不走動', async ({ page }, info) => {
  test.setTimeout(300_000);
  await page.clock.setFixedTime(WALKING_AT);
  await adoptToHome(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => window.scrollTo(0, 0)); // 以下用畫面座標，先回到頂端
  const stage = (await page.getByTestId('home-stage').boundingBox())!;
  const cat = async () => (await page.getByTestId('home-cat').boundingBox())!;
  const core = async () => (await readVm(page))['coreAnimIndex'];
  await walkFromReload(page);
  const xs: number[] = [];
  const turns: number[] = [];
  for (let i = 0; i < 80; i++) {
    const box = await cat();
    expect(box.x).toBeGreaterThanOrEqual(stage.x - 1);
    expect(box.x + box.width).toBeLessThanOrEqual(stage.x + stage.width + 1);
    xs.push(box.x);
    const vm = await readVm(page);
    // 側走起步的蓄力（動作 2）依規格是正面，不列入「正面滑行」的計數。
    if (vm['localMotionIndex'] !== 2) turns.push(Number(vm['turnDir']));
    if (i % 20 === 0) await page.screenshot({ path: info.outputPath(`walk-${i}.png`) });
    await page.waitForTimeout(100);
  }
  expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(stage.width * 0.2);
  // 轉身是平滑的（#291）：左右都要真的轉到位；正面（0）只會在轉向時短暫出現，不可一直正面滑行。
  expect(Math.min(...turns)).toBeLessThan(-0.6);
  expect(Math.max(...turns)).toBeGreaterThan(0.6);
  expect(turns.filter((t) => t === 0).length).toBeLessThanOrEqual(3);
  // 走動中的貓要用實際座標點；點到就停下來。
  const at = await cat();
  await page.mouse.click(at.x + at.width / 2, at.y + at.height * 0.4);
  await expect.poll(core).toBe(5);
  const stopped = (await cat()).x;
  await page.waitForTimeout(500);
  expect((await cat()).x).toBeCloseTo(stopped, 0);
  await page.screenshot({ path: info.outputPath('petted.png') });
  // 走到碗前停下：水碗右側被貓擋住、左側露出，點露出的部分要開選單；點到貓身則不開。
  await walkFromReload(page);
  const homeX = stage.x + stage.width / 2;
  await expect.poll(async () => { const b = await cat(); return (b.x + b.width / 2 - homeX) / stage.width; }, { timeout: 30_000, intervals: [50] }).toBeLessThan(-0.23);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(async () => isWalkingVm(await readVm(page))).toBe(false);
  await page.evaluate(() => window.scrollTo(0, 0));
  const bowl = (await page.getByTestId('btn-water_bowl').boundingBox())!;
  await page.screenshot({ path: info.outputPath('stopped-by-bowl.png') });
  // 貓停在 -0.23 到最左緣之間的任何位置，右側這一點都在貓身上，左緣都不在。
  await page.mouse.click(bowl.x + bowl.width * 0.94, bowl.y + bowl.height * 0.7);
  await expect.poll(core).toBe(5);
  await expect(page.getByTestId('bowl-panel')).toHaveCount(0);
  await page.mouse.click(bowl.x + bowl.width * 0.06, bowl.y + bowl.height * 0.7);
  await expect(page.getByTestId('bowl-panel')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('bowl-panel')).toHaveCount(0);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => window.scrollTo(0, 0));
  // 走到一半開啟「減少動態效果」：立刻停下。
  await walkFromReload(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  // 側走中 coreAnimIndex 本來就是 0，所以要連局部動作一起看，才代表真的停下。
  await expect.poll(async () => await readVm(page), { timeout: 2_000 }).toMatchObject({ coreAnimIndex: 0, localMotionIndex: 0 });
  const still = (await cat()).x;
  await page.waitForTimeout(1500);
  expect((await cat()).x).toBeCloseTo(still, 0);
  // 重新載入後也不走動，只換靜止姿勢（§8.B.5、TC-AUTO-10）。
  await page.reload();
  await expect(page.getByTestId('screen-home')).toBeVisible();
  expect(await waitStageSettled(page)).toBe('ready');
  const from = (await cat()).x;
  for (let i = 0; i < 20; i++) {
    expect(isWalkingVm(await readVm(page))).toBe(false);
    await page.waitForTimeout(100);
  }
  expect((await cat()).x).toBeCloseTo(from, 0);
  await page.screenshot({ path: info.outputPath('walk-reduced-motion.png') });
});

test('點地板空白處：貓有時會走過去；點家具、貓身與減少動態時不會', async ({ page }) => {
  test.setTimeout(360_000);
  await page.clock.setFixedTime(STANDING_AT);
  await adoptToHome(page);
  const stage = (await page.getByTestId('home-stage').boundingBox())!;
  const cat = async () => (await page.getByTestId('home-cat').boundingBox())!;
  /** 房間座標換成舞台內的位置。 */
  const tap = (x: number, y: number) => page.getByTestId('home-stage').click({ position: { x: (x / 768) * stage.width, y: ((y - 300) / 1071) * stage.height }, force: true });
  const walks = async (x: number, y: number, times: number): Promise<boolean> => {
    for (let i = 0; i < times; i++) {
      await tap(x, y);
      await page.waitForTimeout(150);
      if (isWalkingVm(await readVm(page))) return true;
    }
    return false;
  };
  const home = await cat();
  /** 貓離起點的水平距離（房間座標）。 */
  const moved = async () => (((await cat()).x - home.x) / stage.width) * 768;
  /** 會理會點地板的靜止姿勢：坐、趴、側躺、三種理毛。吃喝、睡覺、打盹時不理會，玩球等會動的姿勢也不選。 */
  const CALM = [2, 6, 14, 23, 24, 25];
  /** 在地板上安靜停著 1.5 秒；時間固定，牠就不會再自己走開。 */
  const stayingPut = async (): Promise<boolean> => {
    for (let i = 0; i < 10; i++) {
      const vm = await readVm(page);
      if (!CALM.includes(Number(vm['coreAnimIndex'])) || vm['localMotionIndex'] !== 0) return false;
      await page.waitForTimeout(150);
    }
    return Math.abs((await cat()).y - home.y) < 2;
  };
  expect(await walks(600, 1330, 30)).toBe(false); // 預設「減少動態」
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await advanceUntil(page, stayingPut); // 貓也會自己散步，先等牠停下來
  expect(await walks(600, 700, 30)).toBe(false); // 牆面
  const target = (await moved()) < 60 ? 600 : 260; // 點離貓遠的那一邊
  expect(await walks(target, 1340, 60), `點 ${target}，貓的姿勢 ${JSON.stringify(await readVm(page))}`).toBe(true); // 每次 20%
  await expect.poll(async () => Math.abs((await moved()) - (target - 384)), { timeout: 20_000 }).toBeLessThan(50);
});

test('貓跳上家具：腳踩在家具上、空中沒有陰影、在家具上也能摸', async ({ page }, info) => {
  test.setTimeout(240_000);
  await page.clock.setFixedTime(STANDING_AT);
  await adoptToHome(page);
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.evaluate(() => window.scrollTo(0, 0)); // 以下用畫面座標，先回到頂端
  const stage = (await page.getByTestId('home-stage').boundingBox())!;
  const cat = async () => (await page.getByTestId('home-cat').boundingBox())!;
  const floorY = (await cat()).y;
  /** 在頁面內逐格記錄：局部動作、陰影是否顯示、貓的高度。 */
  await page.evaluate(() => {
    const log: { local: number; shadow: string; y: number }[] = [];
    Object.assign(window, { jumpLog: log });
    const canvas = document.querySelector('canvas.stage-canvas') as HTMLCanvasElement & { readVm?: () => Record<string, number> };
    const shadow = document.querySelector('.home-cat-layer') as HTMLElement;
    const step = (): void => {
      log.push({ local: canvas.readVm?.()['localMotionIndex'] ?? -1, shadow: shadow.style.opacity, y: canvas.getBoundingClientRect().y });
      requestAnimationFrame(step);
    };
    step();
  });
  // 坐墊離地約 5%；門檻要比它低，抓到的才會是從地板起跳的第一跳。
  await advanceUntil(page, async () => floorY - (await cat()).y > stage.height * 0.04);
  await page.waitForTimeout(1500);
  const log = await page.evaluate(() => (window as unknown as { jumpLog: { local: number; shadow: string; y: number }[] }).jumpLog);
  const phases = log.map((x) => x.local).filter((v, i, all) => v >= 2 && v <= 4 && v !== all[i - 1]);
  expect(phases.slice(0, 3)).toEqual([2, 3, 4]);
  expect(log.some((x) => x.shadow === '0')).toBe(true);
  expect(log.at(-1)!.shadow).toBe('1');
  // 落地高度必為其中一個家具（房間座標腳底 1200、842、650；地板 1255）。
  const at = await cat();
  const rise = ((floorY - at.y) / stage.height) * 1071;
  expect([1255 - 1200, 1255 - 842, 1255 - 650].some((v) => Math.abs(v - rise) < 3), `離地 ${rise}`).toBe(true);
  await page.screenshot({ path: info.outputPath('on-furniture.png') });
  await page.mouse.click(at.x + at.width / 2, at.y + at.height * 0.4);
  await expect.poll(async () => (await readVm(page))['coreAnimIndex']).toBe(5);
  await page.waitForTimeout(400);
  await page.screenshot({ path: info.outputPath('petted-on-furniture.png') });
});

interface WalkFrame { local: number; core: number; turn: number; x: number }
interface WalkRun { local: number; turn: number; xs: number[] }

/** 逐格紀錄依局部動作切段。 */
function toRuns(frames: readonly WalkFrame[]): WalkRun[] {
  const runs: WalkRun[] = [];
  for (const f of frames) {
    const last = runs.at(-1);
    if (last && last.local === f.local) {
      last.xs.push(f.x);
      last.turn = f.turn;
    } else runs.push({ local: f.local, turn: f.turn, xs: [f.x] });
  }
  return runs;
}

/** 完整的一段：轉側面（6）→蹲（7）→側站（8，可能短到沒取樣）→側走（9）→轉回正面（10）；atEdge 表示走到邊緣，隨即往反方向轉側面（6）。 */
function fullStrides(runs: readonly WalkRun[]): { dir: number; stride: WalkRun; turnIn: WalkRun; turnOut: WalkRun; atEdge: boolean }[] {
  return runs.flatMap((stride, i) => {
    if (stride.local !== 9) return [];
    let j = i - 1;
    while (runs[j]?.local === 8 || runs[j]?.local === 7) j -= 1;
    const turnIn = runs[j];
    const turnOut = runs[i + 1];
    const back = runs[i + 2];
    const dir = Math.sign(stride.turn);
    const atEdge = back?.local === 6 && Math.sign(back.turn) === -dir;
    return turnIn?.local === 6 && turnOut?.local === 10 ? [{ dir, stride, turnIn, turnOut, atEdge }] : [];
  });
}

test('側走：朝左與朝右各走完整一段，轉身時不移動，結束回正面待機', async ({ page }, info) => {
  test.setTimeout(300_000);
  await page.clock.setFixedTime(WALKING_AT);
  // 與 ac2 相同的寫死夾具：vs-core-001 的第 1 隻是玳瑁。
  await openParents(page);
  await pickPairAndConfirm(page);
  await selectSeed(page, 'vs-core-001');
  await birthAndWaitCards(page);
  await litterPickCat(page, 1);
  await page.getByTestId('name-input').fill('玳瑁寶');
  await page.getByTestId('btn-confirm-name').click();
  await passAdoptedCard(page);
  await expect(page.getByTestId('screen-home')).toBeVisible();
  expect(await waitStageSettled(page)).toBe('ready');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  // 預設的「減少動態」下貓可能已走到房間邊上，且時間固定時走路不會結束：重新載入讓牠回到中央，
  // 開啟一次讓牠停住，再關閉，走路重新起步就是側走（#395）。
  await walkFromReload(page);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(async () => await readVm(page), { timeout: 5_000 }).toMatchObject({ coreAnimIndex: 0, localMotionIndex: 0 });
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  const stage = (await page.getByTestId('home-stage').boundingBox())!;
  await page.evaluate(() => {
    const log: WalkFrame[] = [];
    Object.assign(window, { walkLog: log });
    const canvas = document.querySelector('canvas.stage-canvas') as HTMLCanvasElement & { readVm?: () => Record<string, number> };
    const step = (): void => {
      const vm = canvas.readVm?.();
      if (vm) log.push({ local: vm['localMotionIndex']!, core: vm['coreAnimIndex']!, turn: vm['turnDir']!, x: canvas.getBoundingClientRect().x });
      requestAnimationFrame(step);
    };
    step();
  });
  const frames = () => page.evaluate(() => (window as unknown as { walkLog: WalkFrame[] }).walkLog);
  // 時間固定在走路決策中，不撥時間：貓走到房間邊緣就折返，兩個方向都走得完。
  const shot = new Set<number>();
  await expect.poll(async () => {
    const vm = await readVm(page);
    const dir = Math.sign(Number(vm['turnDir']));
    if (vm['localMotionIndex'] === 9 && !shot.has(dir)) {
      shot.add(dir);
      await page.screenshot({ path: info.outputPath(`side-walk-${dir < 0 ? 'left' : 'right'}.png`) });
    }
    // 左右都要走到邊緣折返，且距離夠長；被中斷或剛走就折返的小段不算。
    const long = fullStrides(toRuns(await frames())).filter((s) => s.atEdge && Math.abs(s.stride.xs.at(-1)! - s.stride.xs[0]!) > stage.width * 0.2);
    return [...new Set(long.map((s) => s.dir))].sort();
  }, { timeout: 90_000, intervals: [100] }).toEqual([-1, 1]);
  expect([...shot].sort()).toEqual([-1, 1]);

  // 剛從一側出發就撥時間讓走路決策結束：還沒走到另一側就該轉回正面待機。
  const strides = async () => toRuns(await frames()).filter((x) => x.local === 9).length;
  const seen = await strides();
  await expect.poll(strides, { timeout: 20_000, intervals: [50] }).toBeGreaterThan(seen);
  await advanceUntil(page, async () => {
    const vm = await readVm(page);
    if (vm['coreAnimIndex'] !== 0 || vm['localMotionIndex'] !== 0) return false;
    await page.waitForTimeout(3000); // 確認先前撥的時間都已生效，仍然站著
    const after = await readVm(page);
    return after['coreAnimIndex'] === 0 && after['localMotionIndex'] === 0;
  });
  await expect.poll(async () => await readVm(page)).toMatchObject({ coreAnimIndex: 0, localMotionIndex: 0, turnDir: 0 });
  const rest = (await page.getByTestId('home-cat').boundingBox())!.x;
  await page.waitForTimeout(500);
  expect((await page.getByTestId('home-cat').boundingBox())!.x).toBeCloseTo(rest, 0);

  const log = await frames();
  await info.attach('walk-log', { body: JSON.stringify(log), contentType: 'application/json' });
  writeFileSync(info.outputPath('walk-log.json'), JSON.stringify(log));
  const runs = toRuns(log);
  // 每段側走之後都先轉回正面（10）；最後一段也是經過 10 才站定。
  runs.forEach((r, i) => { if (r.local === 9) expect(runs[i + 1]?.local).toBe(10); });
  expect(runs.map((r) => r.local).filter((l) => l === 9 || l === 10 || l === 0).join(',')).toMatch(/9,10(,0)+$/);
  for (const { dir, stride, turnIn, turnOut } of fullStrides(runs)) {
    // 側走中每一格都不倒退，而且整段持續往前（任意 30 格都有前進；結尾減速除外）。
    stride.xs.slice(1).forEach((x, i) => expect((x - stride.xs[i]!) * dir).toBeGreaterThanOrEqual(-0.01));
    for (let i = 30; i < stride.xs.length - 30; i += 30) expect((stride.xs[i]! - stride.xs[i - 30]!) * dir).toBeGreaterThan(0);
    expect((stride.xs.at(-1)! - stride.xs[0]!) * dir).toBeGreaterThan(0);
    // 轉身期間不移動。VM 與位置的寫入可能差一格，各段第一格不比。
    for (const turn of [turnIn, turnOut]) {
      const xs = turn.xs.slice(1);
      expect(xs.length).toBeGreaterThan(5);
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThan(0.5);
    }
  }
});
