/**
 * #333：首頁雙擊翻肚與被摸醒（手機與網頁共用的首頁程式，接真實 Game Core），並與桌面放養對照。
 * 開發自測不等於獨立 QA 驗收。
 */
import type { KittenView } from '@shinuan/adoption-flow';
import { createInitialDailyLimits, createSeededRandom, requestDailyLitter, rollToySleep } from '@shinuan/game-core';
import { describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '../../../packages/config-loader/src/defaults';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from '../../../packages/config-loader/src/defaults-preset-parents';
import {
  ANIM_PET,
  ANIM_PLAY,
  PET_MS,
  buildAdoptedGameState,
  createCatPosition,
  createGameSession,
  createHomeController,
  createPetCareHost,
  createSessionHost,
  createSessionLifecycle,
  homeCueIcon,
  isToyInUse,
  isHomeSleeping,
  movingToy,
  type AsyncKeyValueStorage,
  type GameSession,
  type HomeState,
} from '@shinuan/pet-session';
import { createBehaviorBridgeHandler } from '../src/overlay/behavior-bridge-handler';

const TZ = 480;
/** 台北時間 12:00 與隔天 00:00。 */
const NOON = Date.UTC(2026, 11, 1, 4, 0, 0);
const NIGHT = NOON + 12 * 3_600_000;
const config = { ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS };
const BELLY = { coreAnimIndex: 0, localMotionIndex: 5 };

function makeCat(litterSeed: string) {
  const parent = (id: string) => BUILT_IN_DEFAULT_PRESET_PARENTS.parents.find((p) => p.parentId === id)!;
  const r = requestDailyLitter(
    config,
    { dailyLimits: createInitialDailyLimits(NOON, TZ), activePendingLitter: null },
    { father: parent('sys-domestic-m-ginger-tabby'), mother: parent('sys-domestic-f-calico'), litterSeed, nowTimestamp: NOON, timezoneOffsetMinutes: TZ },
  );
  if (!r.ok) throw new Error(r.reason);
  return { name: '小白', kitten: { kitten: r.litter.kittens[0] } as unknown as KittenView };
}
const cat = makeCat('home-reactions-a');
const otherCat = makeCat('home-reactions-b');

function stateAt(wallMs: number, of = cat) {
  const built = buildAdoptedGameState(config, of, { wallMs, timezoneOffsetMinutes: TZ });
  if (!built.ok) throw new Error(built.reason);
  return { ...built.state, pet: { ...built.state.pet, needs: { ...built.state.pet.needs, mood: 20 } } };
}
/** 餓到會起來吃，但還不到生理求救。 */
function hungryAt(wallMs: number, of = cat) {
  const s = stateAt(wallMs, of);
  return { ...s, pet: { ...s.pet, needs: { ...s.pet.needs, hunger: 50 } } };
}
const flush = async (): Promise<void> => {
  for (let i = 0; i < 8; i += 1) await new Promise<void>((r) => setImmediate(r));
};

/** 首頁：真實的 host 與 controller；`toss` 時丟玩具由核心判定要不要玩，否則一律要玩；裝置時鐘與計時器一起由 `advance` 推進，`clockShift` 模擬使用者改時間。 */
async function home(start: number, opt: { kv?: Partial<AsyncKeyValueStorage>; withMotion?: boolean; hungry?: boolean; toss?: boolean } = {}) {
  let elapsed = 0;
  const clock = { shift: 0 };
  const now = () => start + elapsed + clock.shift;
  const timers = new Map<number, { at: number; fn: () => void }>();
  let nextId = 0;
  const setTimer = (fn: () => void, ms: number) => {
    timers.set(++nextId, { at: elapsed + ms, fn });
    return nextId;
  };
  const clearTimer = (h: unknown) => void timers.delete(h as number);
  const sessions = createSessionHost();
  const app = { state: 'active', listeners: new Set<(s: string) => void>() };
  const kv: AsyncKeyValueStorage = { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined, ...opt.kv };
  const host = createPetCareHost({
    config,
    kv,
    sampleClock: async () => ({ wallMs: now(), timezoneOffsetMinutes: TZ }),
    sessions,
    lifecycle: createSessionLifecycle(sessions),
    appState: {
      get currentState() {
        return app.state;
      },
      addEventListener: (_t, fn) => {
        app.listeners.add(fn as (s: string) => void);
        return { remove: () => void app.listeners.delete(fn as (s: string) => void) };
      },
    },
    setInterval: () => 0,
    clearInterval: () => undefined,
    setTimer,
    clearTimer,
    onNeeds: () => undefined,
    onCare: () => undefined,
    pushCritical: async () => true,
    onNotice: () => undefined,
    onFutureLocked: () => undefined,
    ...(opt.withMotion === true ? { affordances: () => controller.affordances() } : {}),
    log: () => undefined,
  });
  const newSession = (of = cat) =>
    sessions.ensure(of.kitten.kitten.kittenId, () =>
      createGameSession({ config, initialState: opt.hungry === true ? hungryAt(start, of) : stateAt(start, of), kitten: of.kitten, kv, rng: createSeededRandom('home'), initialSample: { wallMs: start, timezoneOffsetMinutes: TZ } }),
    ) as GameSession;
  newSession();
  /** 每次畫面更新時顯示的樣子。 */
  const views: string[] = [];
  const view = (s: HomeState): string => {
    if (s.hissing === true) return 'hiss';
    if (s.coreAnimIndex === ANIM_PET) return 'pet';
    if (s.coreAnimIndex === ANIM_PLAY) return 'play';
    if (s.isSleeping) return 'sleep-button';
    if (s.pose === undefined) return 'stand';
    if (s.pose.reaction === 'waking') return 'waking';
    if (s.pose.isSleeping) return 'sleep';
    const { rive, reaction } = s.pose;
    if (reaction !== 'interaction') return 'idle';
    return rive.localMotionIndex === 5 ? 'belly' : rive.coreAnimIndex === ANIM_PLAY ? 'play*' : 'pet*';
  };
  const controller = createHomeController({
    apply: async () => undefined,
    setSleeping: async () => undefined,
    applyPose: async () => undefined,
    interact: host.interact,
    ...(opt.toss === true ? { throwToy: () => host.throwToy() } : {}),
    onLanded: () => host.finishJump(),
    setTimer,
    clearTimer,
    ...(opt.withMotion === true ? { motion: { position: createCatPosition(), now: () => elapsed, requestFrame: (fn: () => void) => setTimer(fn, 16), cancelFrame: clearTimer } } : {}),
    onChange: (s) => {
      const v = view(s);
      if (views.at(-1) !== v) views.push(v);
    },
  });
  controller.setVisible(true);
  await controller.syncStage();
  const stopIdle = host.playIdle((pose) => controller.setBasePose(pose));
  await flush();
  const advance = async (ms: number) => {
    const until = elapsed + ms;
    for (;;) {
      const due = [...timers].filter(([, t]) => t.at <= until).sort((a, b) => a[1].at - b[1].at)[0];
      if (due === undefined) break;
      timers.delete(due[0]);
      elapsed = Math.max(elapsed, due[1].at);
      due[1].fn();
      await flush();
    }
    elapsed = until;
  };
  const tap = async (region?: 'head' | 'back' | 'tail') => {
    void controller.pet(region);
    await flush();
  };
  const setAppState = async (s: string) => {
    app.state = s;
    for (const fn of [...app.listeners]) fn(s);
    await flush();
  };
  const pet = () => sessions.getSession()!.getEngine().getState().pet;
  return { host, sessions, controller, clock, now, views, advance, tap, setAppState, stopIdle, newSession, pet, shown: () => view(controller.getState()) };
}

/** 桌面放養：同一隻貓、同樣的時間與點擊。 */
async function desktop(start: number, taps: readonly (readonly [number, 'head' | 'back'])[]) {
  const host = createSessionHost();
  const kv: AsyncKeyValueStorage = { getItem: async () => null, setItem: async () => undefined, removeItem: async () => undefined };
  const session = host.ensure('k', () =>
    createGameSession({ config, initialState: stateAt(start), kitten: cat.kitten, kv, rng: createSeededRandom('home'), initialSample: { wallMs: start, timezoneOffsetMinutes: TZ } }),
  )!;
  const handler = createBehaviorBridgeHandler({ host, log: () => undefined });
  let seq = 0;
  const animations: string[] = [];
  const send = async (at: number, region?: 'head' | 'back') => {
    seq += 1;
    const json = await handler.handle(
      JSON.stringify({
        schemaVersion: 1,
        sessionId: 'o',
        seq,
        nowMs: start + at,
        timezoneOffsetMinutes: TZ,
        reason: 'tick',
        stimuli: region === undefined ? [] : [{ kind: 'touch', region }],
        motion: { phase: 'grounded', platformId: null },
        affordances: { canWalk: false, canJump: false, onPlatform: true },
      }),
    );
    const { animationId } = (JSON.parse(json!) as { decision: { animationId: string } }).decision;
    if (animations.at(-1) !== animationId) animations.push(animationId);
  };
  return { send, animations, session, run: async () => { for (const [at, region] of taps) await send(at, region); } };
}

describe('雙擊頭部翻肚（E-1）', () => {
  it('800 ms 內第 2 下：立即由摸頭換成翻肚，中間不閃回站姿；播完回到目前決策', async () => {
    const h = await home(NOON);
    await h.advance(1000);
    await h.tap('head');
    expect(h.shown()).toBe('pet');
    await h.advance(800);
    h.views.length = 0;
    await h.tap('head');
    expect(h.views).toEqual(['belly']);
    expect(h.controller.getState().pose?.rive).toMatchObject(BELLY);
    expect(homeCueIcon(h.controller.getState())).toBe('heart');
    await h.advance(PET_MS); // 原本的摸頭計時不得再影響畫面
    expect(h.shown()).toBe('belly');
    await h.advance(7000);
    expect(h.views).toEqual(['belly', 'idle']);
    await h.tap('head'); // 不卡住：還能再摸
    expect(h.shown()).toBe('pet');
  });

  it('801 ms、時鐘倒退：不翻肚，也不多結算', async () => {
    for (const [gap, shift] of [[801, 0], [300, -400]] as const) {
      const h = await home(NOON);
      await h.advance(1000);
      await h.tap('head');
      const { coins } = h.pet();
      await h.advance(gap);
      h.clock.shift = shift;
      await h.tap('head');
      expect(h.shown()).toBe('pet');
      expect(h.pet().coins).toBe(coins);
      await h.advance(PET_MS);
      expect(h.shown()).toBe('idle');
    }
  });

  it('摸背、摸尾巴與「摸頭」按鈕不觸發；中間夾一下別的部位要重新起算', async () => {
    for (const [first, then] of [['head', 'back'], ['head', 'tail'], ['head', undefined], ['back', 'head'], [undefined, 'head'], [undefined, undefined]] as const) {
      const h = await home(NOON);
      await h.advance(1000);
      await h.tap(first);
      await h.advance(200);
      await h.tap(then);
      expect(h.views).not.toContain('belly');
    }
    const h = await home(NOON);
    await h.advance(1000);
    await h.tap('head');
    await h.tap('back');
    await h.tap('head');
    expect(h.views).not.toContain('belly');
  });

  it('連點很快、第 1 下還沒存完檔：第 2 下照樣算，第 3 下不算；積分與心情跟桌面放養兩下相同', async () => {
    const release: (() => void)[] = [];
    const h = await home(NOON, { kv: { setItem: () => new Promise<void>((r) => release.push(r)) } });
    await h.advance(1000);
    for (let i = 0; i < 3; i += 1) await h.tap('head');
    while (release.length > 0) {
      release.shift()!();
      await flush();
    }
    expect(h.shown()).toBe('belly');
    const d = await desktop(NOON, [[1000, 'head'], [1000, 'head']]);
    await d.run();
    const other = d.session.getEngine().getState().pet;
    expect([h.pet().coins, h.pet().needs.mood]).toEqual([other.coins, other.needs.mood]);
  });

  it('翻肚期間再點頭或玩耍：不重複給，也不打斷；戳則逐次結算、不蓋掉翻肚', async () => {
    const h = await home(NOON);
    await h.advance(1000);
    await h.tap('head');
    await h.tap('head');
    const { coins } = h.pet();
    await h.advance(300);
    await h.tap('head');
    await h.tap();
    void h.controller.play();
    await flush();
    expect(h.pet().coins).toBe(coins);
    await h.tap('back');
    expect(h.shown()).toBe('belly');
    expect(h.controller.canDrag()).toBe(false);
  });

  it('當日互動積分已滿：雙擊仍翻肚，但不再給積分', async () => {
    const h = await home(NOON);
    let coins = -1;
    let same = 0;
    for (let i = 0; i < 200 && same < 10; i += 1) {
      await h.advance(60_000);
      await h.tap('head');
      same = h.pet().coins === coins ? same + 1 : 0;
      coins = h.pet().coins;
    }
    expect(same).toBe(10);
    await h.advance(200);
    await h.tap('head');
    expect(h.shown()).toBe('belly');
    expect(h.pet().coins).toBe(coins);
  });

  it('第 1 下存檔失敗：不算第 1 下', async () => {
    const io = { fail: true };
    const h = await home(NOON, { kv: { setItem: async () => { if (io.fail) throw new Error('quota'); } } });
    await h.advance(1000);
    await h.tap('head');
    io.fail = false;
    await h.advance(200);
    await h.tap('head');
    expect(h.shown()).toBe('pet');
  });
});

describe('摸醒自己睡著的貓（E-2）', () => {
  it('先醒來再摸頭，之後睡回去；順序與桌面放養相同', async () => {
    const h = await home(NIGHT);
    await h.advance(60_000);
    expect(isHomeSleeping(h.controller.getState())).toBe(true);
    h.views.length = 0;
    await h.tap('head');
    expect(h.views).toEqual(['waking']);
    await h.advance(6000);
    expect(h.views).toEqual(['waking', 'pet*', 'sleep']);

    const d = await desktop(NIGHT, []);
    await d.send(60_000);
    d.animations.length = 0;
    await d.send(60_000, 'head');
    for (let at = 60_100; at <= 66_000; at += 100) await d.send(at);
    expect(d.animations).toEqual(['waking', 'pet', 'sleep']);
    expect(h.pet().coins).toBe(d.session.getEngine().getState().pet.coins);
  });

  it('睡著時雙擊：醒來、摸頭、翻肚依序播完，與桌面放養相同', async () => {
    const h = await home(NIGHT);
    await h.advance(60_000);
    h.views.length = 0;
    await h.tap('head');
    await h.advance(500);
    await h.tap('head');
    await h.advance(12_000);
    const d = await desktop(NIGHT, []);
    await d.send(60_000);
    d.animations.length = 0;
    await d.send(60_000, 'head');
    await d.send(60_500, 'head');
    for (let at = 60_600; at <= 72_500; at += 100) await d.send(at);
    expect(d.animations).toEqual(['waking', 'pet', 'belly_roll', 'sleep']);
    expect(h.views).toEqual(['waking', 'pet*', 'belly', 'sleep']);
  });

  /** 推進到核心判定「睡著時點玩具會（不會）醒來玩」的時刻。 */
  const untilRoll = async (h: Awaited<ReturnType<typeof home>>, wakes: boolean) => {
    for (let i = 0; i < 2000 && rollToySleep(h.pet(), h.now(), TZ) !== wakes; i++) await h.advance(100);
    expect(rollToySleep(h.pet(), h.now(), TZ)).toBe(wakes);
  };

  it('戳不叫醒；點玩具沒醒來就繼續睡，球每次重滾、不結算；10 秒內第 4 次哈氣，之後睡回去（D-HL-21）', async () => {
    const h = await home(NIGHT, { toss: true });
    await h.advance(60_000);
    h.views.length = 0;
    await h.tap('back');
    expect(h.shown()).toBe('sleep');
    await h.advance(20_000);
    const { coins, memories } = h.pet();
    for (let i = 1; i <= 4; i++) {
      await h.advance(100);
      await untilRoll(h, false);
      await h.controller.play('yarn');
      await flush();
      const s = h.controller.getState();
      expect([s.toyRuns, movingToy(s), s.feedback, h.shown()]).toEqual([i, 'yarn', null, i === 4 ? 'hiss' : 'sleep']);
    }
    await h.advance(20_000);
    expect(h.shown()).toBe('sleep');
    expect([h.pet().coins, h.pet().memories.totalPlays]).toEqual([coins, memories.totalPlays]);
  });

  it('自己睡著時點玩具醒來：醒來演完才玩，只結算一次，玩完睡回去（D-HL-21）', async () => {
    for (const [toy, withMotion] of [['yarn', true], ['yarn', false], ['wand', true]] as const) {
      const h = await home(NIGHT, { withMotion, toss: true });
      await h.advance(60_000);
      await untilRoll(h, true);
      h.views.length = 0;
      const before = h.pet().memories.totalPlays;
      await h.controller.play(toy);
      await flush();
      await h.advance(1000);
      expect(h.shown()).toBe('waking');
      await h.controller.play(toy); // 醒來途中再按不重來
      expect([isToyInUse(h.controller.getState()), h.pet().memories.totalPlays]).toEqual([true, before]);
      await h.advance(15_000);
      expect(h.pet().memories.totalPlays).toBe(before + 1);
      expect(h.views.filter((v) => v !== 'stand' && v !== 'idle')).toEqual(['sleep', 'waking', 'play', 'sleep']);
      expect(isToyInUse(h.controller.getState())).toBe(false);
      await h.advance(120_000);
      expect(h.shown()).toBe('sleep');
      expect(h.pet().memories.totalPlays).toBe(before + 1);
    }
  });

  it('醒來途中連點玩具：只結算一次，摸頭之後才玩；玩完睡回去，再摸醒後還能玩', async () => {
    for (const toy of ['yarn', 'wand'] as const) {
      const h = await home(NIGHT);
      await h.advance(60_000);
      h.views.length = 0;
      await h.tap('head');
      for (let round = 1; round <= 2; round++) {
        const before = h.pet();
        for (let i = 0; i < 6; i++) {
          await h.advance(200);
          void h.controller.play(toy);
          await flush();
          expect(await h.host.throwToy()).toMatchObject({ ok: true, joined: true }); // 已經排了一次，不會改口說不玩
        }
        expect(h.pet().memories.totalPlays).toBe(before.memories.totalPlays + 1);
        await h.advance(12_000);
        expect(h.views).toEqual(['waking', 'pet*', 'play*', 'sleep']);
        expect(h.pet().memories.totalPlays).toBe(before.memories.totalPlays + 1);
        h.views.length = 0;
        await h.tap('head');
      }
    }
  });

  it('早上自然醒來途中連點玩具、連點頭：各只結算一次', async () => {
    const SEVEN = NIGHT + 7 * 3_600_000;
    for (const kind of ['play', 'pet'] as const) {
      const h = await home(SEVEN - 60_000);
      await h.advance(60_200);
      expect(h.shown()).toBe('waking');
      const count = () => (kind === 'play' ? h.pet().memories.totalPlays : h.pet().memories.totalPets);
      const before = count();
      for (let i = 0; i < 3; i++) {
        if (i > 0) await h.advance(300);
        void (kind === 'play' ? h.controller.play('wand') : h.controller.pet());
        await flush();
      }
      expect(count()).toBe(before + 1);
    }
  });

  it('一段時間沒有詢問動作：前面的動作早已結束，再點照常結算', async () => {
    const h = await home(NIGHT);
    await h.advance(60_000);
    await h.tap('head');
    h.stopIdle();
    const before = h.pet().memories.totalPlays;
    const play = () => h.host.interact('play', undefined, true);
    await play();
    await h.advance(200);
    await play();
    expect(h.pet().memories.totalPlays).toBe(before + 1);
    await h.advance(60_000);
    await play();
    expect(h.pet().memories.totalPlays).toBe(before + 2);
  });

  it('夜間起來吃喝途中連點玩具：只結算一次，吃完才玩', async () => {
    const h = await home(NIGHT, { hungry: true });
    await h.advance(60_000);
    await h.host.interact('eat');
    await flush();
    await h.advance(2500);
    expect(isHomeSleeping(h.controller.getState())).toBe(false);
    const before = h.pet().memories.totalPlays;
    for (let i = 0; i < 4; i++) {
      void h.controller.play('wand');
      await flush();
      await h.advance(200);
    }
    expect(h.pet().memories.totalPlays).toBe(before + 1);
    expect(h.views).not.toContain('play*');
    await h.advance(15_000);
    expect(h.views).toContain('play*');
    expect(h.shown()).toBe('sleep');
    expect(h.pet().memories.totalPlays).toBe(before + 1);
  });

  it('玩家按「睡覺」時不變：摸頭只提示先叫醒，不結算', async () => {
    const h = await home(NOON);
    await h.controller.sleep();
    const { coins } = h.pet();
    await h.tap('head');
    await h.tap('head');
    expect(h.shown()).toBe('sleep-button');
    expect(h.controller.getState().feedback).toBe('睡覺中，先叫醒牠');
    expect(h.pet().coins).toBe(coins);
  });
});

describe('中斷與結束（E-4）', () => {
  it('翻肚途中按睡覺、叫醒：睡姿優先，叫醒後照目前決策', async () => {
    const h = await home(NOON);
    await h.tap('head');
    await h.tap('head');
    await h.controller.sleep();
    expect(h.shown()).toBe('sleep-button');
    await h.advance(8000);
    expect(h.shown()).toBe('sleep-button');
    await h.controller.wake();
    expect(h.shown()).toBe('idle');
  });

  it('翻肚途中切到背景再回來：依當下時間續播或結束，不重播', async () => {
    const h = await home(NOON);
    await h.tap('head');
    await h.tap('head');
    await h.setAppState('background');
    await h.advance(20_000);
    h.views.length = 0;
    await h.setAppState('active');
    expect(h.shown()).toBe('idle');
  });

  it('醒來途中切到背景再回來：不卡在醒來', async () => {
    const h = await home(NIGHT);
    await h.advance(60_000);
    await h.tap('head');
    await h.setAppState('background');
    await h.advance(20_000);
    await h.setAppState('active');
    expect(h.shown()).toBe('sleep');
  });

  it('減少動態效果改變時重問：翻肚照播，不重來', async () => {
    const h = await home(NOON);
    await h.tap('head');
    await h.tap('head');
    h.views.length = 0;
    h.host.refreshPose();
    await flush();
    expect(h.shown()).toBe('belly');
    await h.advance(8000);
    expect(h.shown()).toBe('idle');
  });

  it('走路途中雙擊：立即停下翻肚，播完恢復目前決策', async () => {
    const h = await home(NOON, { withMotion: true });
    const pose = () => h.controller.getState().pose;
    const moving = () => pose()?.motion === 'walk' || pose()?.motion === 'run';
    for (let i = 0; i < 3600 && !moving(); i += 1) await h.advance(500); // 前面可能先休息或跳上窄台
    expect(moving()).toBe(true);
    await h.tap('head');
    await h.advance(200);
    await h.tap('head');
    expect(h.shown()).toBe('belly');
    expect(pose()?.motion).toBe('hold');
    await h.advance(8000);
    expect(h.shown()).toBe('idle');
  });

  it('換貓：前一隻的第 1 下不算給下一隻', async () => {
    const h = await home(NOON);
    await h.tap('head');
    await h.host.release();
    h.newSession(otherCat);
    await h.advance(300);
    expect(await h.host.interact('pet', 'free')).toMatchObject({ ok: true });
    expect(h.sessions.getSession()!.getEngine().getBehaviorState().activeVariant).toBe('PET');
  });

  it('玩耍途中點頭：照舊忽略、不結算', async () => {
    const h = await home(NOON);
    void h.controller.play();
    await flush();
    const { coins } = h.pet();
    await h.tap('head');
    await h.tap('head');
    expect(h.shown()).toBe('play');
    expect(h.pet().coins).toBe(coins);
  });
});
