/**
 * #325 PR-2c 批 2b：懸浮窗橋接處理器。
 * 前段用真實 GameSession（Game Core），畫面數值表用假 session 指定動作。開發自測不等於獨立 QA 驗收。
 */
import type { KittenView } from '@shinuan/adoption-flow';
import {
  createInitialDailyLimits,
  createSeededRandom,
  desktopSideOf,
  homeToySlot,
  moodHeartSlot,
  requestDailyLitter,
  rollHomeToy,
  rollMoodHeart,
} from '@shinuan/game-core';
import { describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '../../../packages/config-loader/src/defaults';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from '../../../packages/config-loader/src/defaults-preset-parents';
import {
  ADOPTED_STORAGE_KEY,
  buildAdoptedGameState,
  createGameSession,
  createSessionHost,
  type AdoptedGameState,
  type AsyncKeyValueStorage,
  type BridgeOps,
  type CatCue,
  type GameSession,
} from '@shinuan/pet-session';
import { createBehaviorBridgeHandler, type BehaviorBridgeHandlerDeps } from '../src/overlay/behavior-bridge-handler';
import { createBridgeTestControls } from '../src/overlay/behavior-bridge-install';
import type { BehaviorReply } from '../src/overlay/behavior-bridge-protocol';
import { createHomeToyCountStore, HOME_TOY_COUNT_STORAGE_KEY } from '../src/overlay/home-toy-count';

const TZ = 480;
/** 台北時間 12:00。 */
const T0 = Date.UTC(2026, 11, 1, 4, 0, 0);
const config = { ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS };

function makeKitten(): KittenView {
  const parent = (id: string) => {
    const p = BUILT_IN_DEFAULT_PRESET_PARENTS.parents.find((x) => x.parentId === id);
    if (p === undefined) throw new Error(id);
    return p;
  };
  const r = requestDailyLitter(
    config,
    { dailyLimits: createInitialDailyLimits(T0, TZ), activePendingLitter: null },
    {
      father: parent('sys-domestic-m-ginger-tabby'),
      mother: parent('sys-domestic-f-calico'),
      litterSeed: 'bridge-handler',
      nowTimestamp: T0,
      timezoneOffsetMinutes: TZ,
    },
  );
  if (!r.ok) throw new Error(r.reason);
  const kitten = r.litter.kittens[0];
  if (kitten === undefined) throw new Error('no kitten');
  return { kitten } as unknown as KittenView;
}
const kitten = makeKitten();

function setup(patch: (s: AdoptedGameState) => AdoptedGameState = (s) => s, deps: Partial<BehaviorBridgeHandlerDeps> = {}) {
  const built = buildAdoptedGameState(config, { name: '小白', kitten }, { wallMs: T0, timezoneOffsetMinutes: TZ });
  if (!built.ok) throw new Error(built.reason);
  const store = new Map<string, string>();
  const io = { sets: 0, fail: false };
  const kv: AsyncKeyValueStorage = {
    getItem: async (k) => store.get(k) ?? null,
    setItem: async (k, v) => {
      if (io.fail) throw new Error('disk full');
      io.sets += 1;
      store.set(k, v);
    },
    removeItem: async (k) => {
      store.delete(k);
    },
  };
  const makeSession = () =>
    createGameSession({
      config,
      initialState: patch(built.state),
      kitten,
      kv,
      rng: createSeededRandom('bridge'),
      initialSample: { wallMs: T0, timezoneOffsetMinutes: TZ },
    });
  const logs: string[] = [];
  const cats: CatCue[] = [];
  const host = createSessionHost();
  const session = host.ensure('k1', makeSession);
  if (session === null) throw new Error('no session');
  const bridge = driver(createBehaviorBridgeHandler({ host, log: (m) => logs.push(m), onCat: (cue) => cats.push(cue), ...deps }));
  return { host, session, makeSession, logs, cats, io, store, pet: () => session.getEngine().getState().pet, ...bridge };
}

const head = { kind: 'touch', region: 'head' } as const;
const back = { kind: 'touch', region: 'back' } as const;

function driver(handler: { handle(json: string): Promise<string | null> }) {
  let seq = 0;
  const raw = (nowMs: number, stimuli: readonly unknown[] = [], over: Record<string, unknown> = {}) => {
    seq += 1;
    return handler.handle(
      JSON.stringify({
        schemaVersion: 1,
        sessionId: 'overlay:1',
        seq,
        nowMs,
        timezoneOffsetMinutes: TZ,
        reason: 'tick',
        stimuli,
        motion: { phase: 'grounded', platformId: null },
        affordances: { canWalk: true, canJump: false, onPlatform: true },
        ...over,
      }),
    );
  };
  const send = async (...args: Parameters<typeof raw>): Promise<BehaviorReply> => {
    const json = await raw(...args);
    if (json === null) throw new Error('no reply');
    return JSON.parse(json) as BehaviorReply;
  };
  return { handler, raw, send };
}

describe('放養的貓叫（SHINUAN-AUDIO-01）', () => {
  it('只有玩家點貓才叫；待機推進、落地與重送都不叫', async () => {
    const s = setup();
    for (let i = 1; i <= 60; i++) await s.send(T0 + i * 5000);
    await s.send(T0 + 301_000, [{ kind: 'landed', dropHeightRatio: 0.5 }]);
    expect(s.cats).toEqual([]);
    await s.send(T0 + 330_000, [head]);
    await s.send(T0 + 330_000, [head], { seq: 62 });
    expect(s.cats).toEqual(['pleased']);
    for (let i = 1; i <= 4; i++) await s.send(T0 + 340_000 + i * 300, [back]);
    expect(s.cats.slice(1)).toEqual(['sfx_cat_curious', 'sfx_cat_curious', 'sfx_cat_curious', 'sfx_cat_angry']);
  });

  it('存檔失敗不叫', async () => {
    const s = setup();
    s.io.fail = true;
    await s.send(T0 + 1000, [head]);
    expect(s.cats).toEqual([]);
  });
});

describe('推進與回覆欄位', () => {
  it('tick 推進時間、不寫存檔，並通知訂閱者', async () => {
    const s = setup();
    let notified = 0;
    s.host.subscribe(() => (notified += 1));
    const r = await s.send(T0 + 1000);
    expect(r).toMatchObject({ schemaVersion: 1, sessionId: 'overlay:1', seq: 1, clockState: 'ok', changed: true, isHealthCritical: false });
    expect(s.pet().lastSimulatedAt).toBe(T0 + 1000);
    expect(s.io.sets).toBe(0);
    expect(notified).toBe(1);
  });

  it('同一動作持續時 changed 為 false', async () => {
    const s = setup();
    const a = await s.send(T0 + 1000, [head]);
    const b = await s.send(T0 + 1200);
    expect(a).toMatchObject({ changed: true, startedAt: T0 + 1000, endsAt: T0 + 2500, decision: { animationId: 'pet' } });
    expect(b).toMatchObject({ changed: false, startedAt: a.startedAt, decision: { animationId: 'pet' } });
  });

  it('decision 只含呈現欄位，不洩漏 Game Core 內部欄位', async () => {
    const r = await setup().send(T0 + 1000);
    expect(Object.keys(r.decision).sort()).toEqual(['animationId', 'durationMs', 'iconIds', 'soundId', 'tailState']);
  });

  it('跨午夜推進只寫一次存檔', async () => {
    const s = setup();
    const midnight = T0 + 12 * 3_600_000;
    await s.send(midnight - 500);
    expect(s.io.sets).toBe(0);
    await s.send(midnight + 500);
    await s.send(midnight + 1500);
    expect(s.io.sets).toBe(1);
  });
});

describe('觸碰計入需求與積分', () => {
  it('摸頭：心情、積分增加並寫存檔；達積分上限後仍播摸頭、心情照加', async () => {
    const s = setup((g) => ({ ...g, pet: { ...g.pet, needs: { ...g.pet.needs, mood: 20 } } }));
    const coins0 = s.pet().coins;
    await s.send(T0 + 1000, [head]);
    expect(s.pet().coins).toBeGreaterThan(coins0);
    expect(s.io.sets).toBe(1);
    expect(s.store.has(ADOPTED_STORAGE_KEY)).toBe(true);
    let now = T0 + 1000;
    let capped = false;
    for (let i = 0; i < 40 && !capped; i += 1) {
      now += 20_000;
      const before = s.pet().coins;
      await s.send(now, [head]);
      capped = s.pet().coins === before;
    }
    expect(capped).toBe(true);
    const mood = s.pet().needs.mood;
    const r = await s.send(now + 100, [head]);
    expect(r.decision.animationId).toBe('belly_roll'); // 上限後的摸頭仍可作為雙擊第 1 下（D-263-83(3)）
    expect(s.pet().needs.mood).toBeGreaterThan(mood);
  });

  it('連戳達門檻後哈氣，畫面嘴型為 hiss', async () => {
    const s = setup();
    let r = await s.send(T0 + 1000, [back]);
    for (let i = 1; i < 4; i += 1) r = await s.send(T0 + 1000 + i * 300, [back]);
    expect(r.decision.soundId).toBe('hiss');
    expect(r.rive.mouthExprIndex).toBe(4);
  });

  it('存檔失敗：不計分，仍以現況回覆', async () => {
    const s = setup();
    const before = s.pet();
    s.io.fail = true;
    const r = await s.send(T0 + 1000, [head]);
    expect(r).toMatchObject({ seq: 1, clockState: 'ok' });
    expect(r.decision.animationId).not.toBe('pet');
    expect(s.pet()).toEqual(before);
    expect(s.logs.join()).toContain('SAVE_FAILED');
    s.io.fail = false;
    expect((await s.send(T0 + 1300, [head])).decision.animationId).toBe('pet'); // 失敗的一下不算雙擊第 1 下
  });
});

describe('雙擊頭部', () => {
  const second = async (gap: number) => {
    const s = setup();
    await s.send(T0 + 1000, [head]);
    return (await s.send(T0 + 1000 + gap, [head])).decision.animationId;
  };
  it('800 ms 成立、801 ms 不成立', async () => {
    expect(await second(800)).toBe('belly_roll');
    expect(await second(801)).toBe('pet');
  });

  it('第 3 下重新起算', async () => {
    const s = setup();
    const commands: (string | undefined)[] = [];
    const engine = s.session.getEngine();
    const spy = new Proxy(s.session, {
      get: (t, k) =>
        k === 'runBridge'
          ? (a: Parameters<GameSession['runBridge']>[0], job: (ops: BridgeOps) => Promise<unknown>) =>
              t.runBridge(a, (ops) =>
                job({
                  ...ops,
                  applyInteraction: (kind, sample, gesture) => {
                    commands.push(gesture);
                    return ops.applyInteraction(kind, sample, gesture);
                  },
                }),
              )
          : Reflect.get(t, k),
    });
    expect(spy.getEngine()).toBe(engine);
    const host = createSessionHost();
    host.ensure('k', () => spy);
    const d = driver(createBehaviorBridgeHandler({ host, log: () => undefined }));
    for (const dt of [0, 200, 400, 600]) await d.send(T0 + 1000 + dt, [head]);
    expect(commands).toEqual([undefined, 'double_tap', undefined, 'double_tap']);
  });

  it('中間摸背、更換懸浮窗 sessionId 皆重置', async () => {
    const a = setup();
    await a.send(T0 + 1000, [head]);
    await a.send(T0 + 1200, [back]);
    expect((await a.send(T0 + 1400, [head])).decision.animationId).not.toBe('belly_roll');
    const b = setup();
    await b.send(T0 + 1000, [head]);
    expect((await b.send(T0 + 1400, [head], { sessionId: 'overlay:2', seq: 1 })).decision.animationId).toBe('pet');
  });

  it('保留刺激 double_tap 不計分，只推進時間', async () => {
    const s = setup();
    await s.send(T0 + 1000, [{ kind: 'double_tap' }]);
    expect(s.io.sets).toBe(0);
    expect(s.pet().lastSimulatedAt).toBe(T0 + 1000);
  });
});

describe('落地', () => {
  it('跳台決策持續到落地（高度比 0）；回覆 jump_to 且 endsAt 為 null', async () => {
    const s = setup();
    const canJump = { affordances: { canWalk: false, canJump: true, onPlatform: true } };
    let now = T0;
    let r = await s.send((now += 1000), [], canJump);
    for (let i = 0; i < 3000 && r.motionIntent !== 'jump_to'; i += 1) r = await s.send((now += 1000), [], canJump);
    expect(r).toMatchObject({ motionIntent: 'jump_to', endsAt: null, decision: { animationId: 'idle' } });
    expect((await s.send((now += 60_000), [], canJump)).motionIntent).toBe('jump_to');
    const landed = await s.send(now + 500, [{ kind: 'landed', dropHeightRatio: 0 }]);
    expect(landed.motionIntent).not.toBe('jump_to');
    expect(landed.changed).toBe(true);
    expect(landed.decision.soundId).not.toBe('hiss');
  });
});

describe('冪等與串行', () => {
  it('同一 seq 重送回同一份回覆且不重複計分', async () => {
    const s = setup();
    const a = await s.raw(T0 + 1000, [head], { seq: 1 });
    const coins = s.pet().coins;
    const b = await s.raw(T0 + 1000, [head], { seq: 1 });
    expect(b).toBe(a);
    expect(s.pet().coins).toBe(coins);
    expect(s.io.sets).toBe(1);
  });

  it('處理中重送也不重複計分；回覆順序與請求相同', async () => {
    const s = setup();
    const [a, b, c] = await Promise.all([
      s.raw(T0 + 1000, [head], { seq: 1 }),
      s.raw(T0 + 1000, [head], { seq: 1 }),
      s.raw(T0 + 1100, [], { seq: 2 }),
    ]);
    expect(b).toBe(a);
    expect((JSON.parse(c ?? '') as BehaviorReply).seq).toBe(2);
    expect(s.io.sets).toBe(1);
  });

  it('seq 倒退（不在快取）視為重啟並照常處理', async () => {
    const s = setup();
    await s.send(T0 + 1000, [], { seq: 50 });
    const r = await s.send(T0 + 2000, [], { seq: 1 });
    expect(r).toMatchObject({ seq: 1, changed: true });
    expect(s.pet().lastSimulatedAt).toBe(T0 + 2000);
  });

  it('格式錯誤或版本不符：不回覆、狀態不變，之後照常', async () => {
    const s = setup();
    expect(await s.handler.handle('nope')).toBeNull();
    expect(await s.raw(T0 + 1000, [head], { schemaVersion: 2 })).toBeNull();
    expect(s.pet().lastSimulatedAt).toBe(T0);
    expect((await s.send(T0 + 1000)).clockState).toBe('ok');
  });
});

describe('時鐘容錯', () => {
  it('晚到數 ms：夾值後觸碰仍計分', async () => {
    const s = setup();
    await s.send(T0 + 10_000);
    const r = await s.send(T0 + 9_990, [head]);
    expect(r).toMatchObject({ clockState: 'ok', startedAt: T0 + 10_000, decision: { animationId: 'pet' } });
    expect(s.io.sets).toBe(1);
  });

  it('倒退剛好 5000 ms 夾值；5001 ms 凍結、不計分、changed false，追上後恢復', async () => {
    const s = setup();
    await s.send(T0 + 60_000);
    expect((await s.send(T0 + 55_000)).clockState).toBe('ok');
    const pet = s.pet();
    const f = await s.send(T0 + 54_999, [head]);
    expect(f).toMatchObject({ clockState: 'rollback_frozen', changed: false });
    await s.send(T0 + 50_000, [head]);
    expect(s.pet()).toEqual(pet);
    expect(s.io.sets).toBe(0);
    expect(s.logs.filter((m) => m.includes('重建'))).toHaveLength(1);
    expect((await s.send(T0 + 56_000)).clockState).toBe('ok');
    expect(await s.send(T0 + 61_000, [head])).toMatchObject({ clockState: 'ok', decision: { animationId: 'pet' } });
    await s.send(T0 + 1000);
    expect(s.logs.filter((m) => m.includes('重建'))).toHaveLength(2);
  });
});

describe('沒有可用 session', () => {
  const expectSafe = (r: BehaviorReply) =>
    expect(r).toMatchObject({
      clockState: 'ok',
      changed: false,
      endsAt: null,
      motionIntent: 'hold',
      isHealthCritical: false,
      decision: { animationId: 'idle', iconIds: [], soundId: null },
    });

  it('存檔版本較新而鎖住：安全 idle、不計分、不寫存檔', async () => {
    const s = setup();
    await s.send(T0 + 1000);
    const pet = s.pet();
    s.host.lockForFutureSave();
    const first = await s.send(T0 + 2000, [head]);
    const second = await s.send(T0 + 3000);
    expectSafe(first);
    expectSafe(second);
    expect(second.startedAt, '同一個安全待機不得每次都變成新決策').toBe(first.startedAt);
    expect(s.pet()).toEqual(pet);
    expect(s.io.sets).toBe(0);
  });

  it('排隊期間被清除：安全 idle，不寫存檔', async () => {
    const s = setup();
    let release: () => void = () => undefined;
    const blocker = s.session.runBridge({ canWalk: false, canJump: false, onPlatform: false }, () => new Promise<void>((r) => (release = r)));
    const pending = s.send(T0 + 1000, [head]);
    await new Promise((r) => setTimeout(r, 0));
    const cleared = s.host.clear();
    release();
    await Promise.all([blocker, cleared]);
    expectSafe(await pending);
    expect(s.io.sets).toBe(0);
  });

  it('換貓後使用新 session', async () => {
    const s = setup();
    await s.send(T0 + 1000, [head]);
    const next = s.host.ensure('k2', s.makeSession);
    const r = await s.send(T0 + 1200, [head]);
    expect(r.decision.animationId).toBe('pet');
    expect(next?.getEngine().getState().pet.lastSimulatedAt).toBe(T0 + 1200);
  });
});

// ---------------------------------------------------------------------------
// 假 session：指定動作與失敗
// ---------------------------------------------------------------------------

interface FakeBehavior {
  animationId: string;
  startedAt?: number;
  critical?: boolean;
  soundId?: string | null;
  tailState?: string;
  variant?: string | null;
  destination?: 'favorite';
  groomPose?: number;
}

function fakeSetup(deps: Partial<BehaviorBridgeHandlerDeps> = {}) {
  let cur: FakeBehavior & Required<Pick<FakeBehavior, 'startedAt' | 'critical'>>;
  const foreground: unknown[] = [];
  const dispatched: unknown[] = [];
  const set = (b: FakeBehavior) => {
    cur = { startedAt: T0, critical: false, soundId: null, tailState: 'question_mark', ...b };
  };
  set({ animationId: 'idle' });
  const mode = { result: 'ok' as 'ok' | 'ENGINE_ERROR' | 'throw' };
  const act = async () => {
    if (mode.result === 'throw') throw new Error('boom');
    return mode.result === 'ok' ? { ok: true, outcome: { status: 'executed' }, saveFailed: false } : { ok: false, kind: mode.result };
  };
  const ops = { applyInteraction: act, applyLanding: act, advanceForBridge: act, resetBehaviorRuntime: () => undefined };
  const engine = {
    setForeground: (at: unknown) => foreground.push(at),
    dispatch: (e: unknown) => dispatched.push(e),
    getViewModel: () => ({
      behavior: { animationId: cur.animationId, tailState: cur.tailState, iconIds: [], soundId: cur.soundId, durationMs: 1 },
      display: { isSleeping: cur.animationId === 'sleep', isHealthCritical: cur.critical },
    }),
    getBehaviorState: () => ({ lastEvaluatedAt: T0, activeStartedAt: cur.startedAt, activeEndsAt: null, activeVariant: cur.variant ?? null }),
    getLastDecision: () => ({ locomotion: 'none', destination: cur.destination, groomPose: cur.groomPose }),
    getState: () => ({ pet: { id: 'p1', lastSimulatedAt: T0, genetics: kitten.kitten.genetics } }),
  };
  const session = {
    runBridge: (_a: unknown, job: (o: unknown) => Promise<unknown>) => job(ops),
    getEngine: () => engine,
    needsReturnHome: () => false,
    close: async () => undefined,
  } as unknown as GameSession;
  const host = createSessionHost();
  host.ensure('k', () => session);
  const d = driver(createBehaviorBridgeHandler({ host, log: () => undefined, ...deps }));
  return { set, mode, foreground, dispatched, ...d };
}

/** [core, local, 眼皮, 嘴型] */
const values = (r: BehaviorReply['rive']) => [r.coreAnimIndex, r.localMotionIndex, r.eyelidExprIndex, r.mouthExprIndex];

describe('rive 畫面數值', () => {
  it.each([
    ['run_chase', [1, 1, 1, 1], [1, 1, 4, 1]],
    ['play_pose', [7, 0, 1, 1], [7, 0, 4, 1]],
    ['belly_roll', [0, 5, 1, 0], [0, 5, 4, 1]],
    ['yawn', [6, 0, 1, 5], [6, 0, 1, 5]],
    ['drowsy', [0, 0, 5, 0], [0, 0, 4, 1]],
    ['idle', [0, 0, 0, 0], [0, 0, 4, 1]],
    ['walk', [1, 0, 0, 0], [1, 0, 4, 1]],
    ['sleep', [3, 0, 2, 0], [3, 0, 2, 0]],
    ['pet', [5, 0, 1, 0], [5, 0, 4, 1]],
    ['cat_loaf', [6, 0, 5, 0], [6, 0, 4, 1]],
    ['side_sleep', [14, 0, 2, 0], [14, 0, 2, 0]],
  ])('%s：一般 %j、危急 %j', async (animationId, normal, critical) => {
    const s = fakeSetup();
    s.set({ animationId });
    const a = await s.send(T0 + 100);
    expect(values(a.rive)).toEqual(normal);
    expect(a.rive).toMatchObject({ tailStateIndex: 1, isSleeping: animationId === 'sleep' });
    expect(a).not.toHaveProperty('riveFollowUp');
    const c = fakeSetup();
    c.set({ animationId, critical: true });
    const b = await c.send(T0 + 100);
    expect(values(b.rive)).toEqual(critical);
    expect(b.isHealthCritical).toBe(true);
  });

  it.each([
    ['cat_loaf', 6],
    ['sit', 2],
    ['walk', 0],
    ['side_sleep', 0],
  ])('drowsy 接在 %s 之後 core 為 %i，並持續沿用', async (before, core) => {
    const s = fakeSetup();
    s.set({ animationId: before });
    await s.send(T0 + 100);
    s.set({ animationId: 'drowsy' });
    expect((await s.send(T0 + 200)).rive.coreAnimIndex).toBe(core);
    expect((await s.send(T0 + 300)).rive.coreAnimIndex).toBe(core);
    expect((await s.send(T0 + 400, [], { sessionId: 'overlay:2' })).rive.coreAnimIndex).toBe(0);
  });

  it('waking：前 800 ms 半瞇眼並附 riveFollowUp，之後直接給哈欠', async () => {
    const s = fakeSetup();
    s.set({ animationId: 'waking' });
    const a = await s.send(T0 + 799);
    expect(values(a.rive)).toEqual([0, 0, 5, 0]);
    expect(a.riveFollowUp?.atMs).toBe(T0 + 800);
    const b = await s.send(T0 + 800);
    expect(values(b.rive)).toEqual([0, 0, 1, 5]);
    expect(b.rive).toEqual(a.riveFollowUp?.rive);
    expect(b).not.toHaveProperty('riveFollowUp');
  });
});

describe('例外回覆', () => {
  it.each(['ENGINE_ERROR', 'throw'] as const)('%s：冷啟動回安全 idle，之後回上一個有效決策', async (failure) => {
    const cold = fakeSetup();
    cold.set({ animationId: 'pet' });
    cold.mode.result = failure;
    expect(await cold.send(T0 + 100, [head])).toMatchObject({ changed: false, decision: { animationId: 'idle' } });

    const s = fakeSetup();
    s.set({ animationId: 'cat_loaf' });
    await s.send(T0 + 100);
    s.set({ animationId: 'pet', startedAt: T0 + 200 });
    s.mode.result = failure;
    expect(await s.send(T0 + 200, [head])).toMatchObject({ changed: false, startedAt: T0, decision: { animationId: 'cat_loaf' } });
    s.mode.result = 'ok';
    expect(await s.send(T0 + 300)).toMatchObject({ changed: true, decision: { animationId: 'pet' } });
  });
});

describe('health-test 顯示覆寫', () => {
  it('回覆呈現危急；摸頭寫入的存檔 health 仍為原值；關閉後還原', async () => {
    const s = setup();
    const controls = createBridgeTestControls();
    const bridge = driver(createBehaviorBridgeHandler({ host: s.host, log: () => undefined, displayCritical: controls.displayCritical }));
    const health = s.pet().health;
    controls.setHealthTest(true);
    const on = await bridge.send(T0 + 1000, [head]);
    expect(on.isHealthCritical).toBe(true);
    expect(s.io.sets).toBe(1);
    const saved = JSON.parse(s.store.get(ADOPTED_STORAGE_KEY) ?? '{}') as { gameState: { pet: { health: number } } };
    expect(saved.gameState.pet.health).toBeCloseTo(health, 3);
    expect(s.pet().health).toBeCloseTo(health, 3);
    controls.setHealthTest(false);
    expect((await bridge.send(T0 + 2000)).isHealthCritical).toBe(false);
  });
});

describe('放養中自己吃喝即回家（#370）', () => {
  const HOUR = 3_600_000;
  type Food = NonNullable<AdoptedGameState['pet']['foodBowl']> | null;
  const hungry = (food: Food, hunger = 30) => (s: AdoptedGameState): AdoptedGameState => ({
    ...s,
    pet: { ...s.pet, needs: { ...s.pet.needs, hunger }, foodBowl: food, waterBowl: null },
  });
  const fresh: Food = { itemId: 'free_basic_kibble', servings: 3, placedAt: T0 };

  it('推進時吃到飼料：立即回家；之後每筆都帶，直到下次放養開始', async () => {
    const s = setup(hungry(fresh));
    const first = await s.send(T0 + 1000);
    expect(s.pet().needs.hunger).toBeGreaterThan(30);
    expect(first.returnHome).toBe('now');
    expect((await s.send(T0 + 2000)).returnHome).toBe('now');
    await s.session.beginOuting();
    expect(await s.send(T0 + 3000)).not.toHaveProperty('returnHome');
  });

  it.each<[string, Food, number]>([
    ['空碗', null, 30],
    ['不新鮮', { itemId: 'free_basic_kibble', servings: 3, placedAt: T0 - 48 * HOUR }, 30],
    ['還不餓', fresh, 90],
  ])('%s：不回家', async (_name, food, hunger) => {
    const s = setup(hungry(food, hunger));
    expect(await s.send(T0 + 1000)).not.toHaveProperty('returnHome');
  });

  it('玩家放入貓碗當下就吃：回家；存檔失敗而還原時不回家', async () => {
    const s = setup(hungry(null));
    s.io.fail = true;
    expect((await s.session.applyInteraction('eat', { wallMs: T0 + 1000, timezoneOffsetMinutes: TZ })).ok).toBe(false);
    expect(await s.send(T0 + 1000)).not.toHaveProperty('returnHome');
    s.io.fail = false;
    expect((await s.session.applyInteraction('eat', { wallMs: T0 + 2000, timezoneOffsetMinutes: TZ })).ok).toBe(true);
    expect((await s.send(T0 + 3000)).returnHome).toBe('now');
  });

  it('放入時還不餓：碗補滿，貓留在桌面；連按不重複給獎勵（#382）', async () => {
    const s = setup(hungry(null, 90));
    const eat = (ms: number) => s.session.applyInteraction('eat', { wallMs: T0 + ms, timezoneOffsetMinutes: TZ });
    const coins = () => s.pet().coins;
    const first = await eat(1000);
    expect(first.ok).toBe(true);
    const after = coins();
    await Promise.all([eat(1100), eat(1200)]);
    expect(coins()).toBe(after);
    expect(s.pet().foodBowl?.servings).toBe(3);
    expect(await s.send(T0 + 2000)).not.toHaveProperty('returnHome');
  });

  it('App 回前景補算時吃到：回家', async () => {
    const s = setup(hungry(fresh));
    await s.session.advanceToForeground({ wallMs: T0 + 1000, timezoneOffsetMinutes: TZ });
    expect((await s.send(T0 + 2000)).returnHome).toBe('now');
  });

  it('Priority 90 播放中：等動作結束', async () => {
    const s = setup(hungry(fresh));
    let r = await s.send(T0 + 1000, [back]);
    for (let i = 1; i < 4; i += 1) r = await s.send(T0 + 1000 + i * 300, [back]);
    expect(r).toMatchObject({ returnHome: 'after_action', decision: { animationId: 'turn_back_angry' } });
    expect(r.endsAt).not.toBeNull();
    expect((await s.send(r.endsAt! + 1)).returnHome).toBe('now');
  });

  it('Priority 100：不等動作結束', async () => {
    const s = setup((state) => {
      const next = hungry(fresh)(state);
      return { ...next, pet: { ...next.pet, needs: { ...next.pet.needs, hydration: 5 } } };
    });
    expect(await s.send(T0 + 1000)).toMatchObject({ returnHome: 'now', decision: { animationId: 'crouch_alert' } });
  });

  it('換成新的 Session：不沿用上一隻貓的要求', async () => {
    const s = setup(hungry(fresh));
    expect((await s.send(T0 + 1000)).returnHome).toBe('now');
    expect(s.makeSession().needsReturnHome()).toBe(false);
  });
});

describe('桌面愛心的詢問時間（#405）', () => {
  it('愛心出現與消失時各帶下一次的時間；動作與起始時間不變', async () => {
    const s = setup((state) => ({ ...state, pet: { ...state.pet, needs: { hunger: 100, hydration: 100, mood: 100 }, health: 100 } }));
    let slot = moodHeartSlot(T0) + 1;
    while (!rollMoodHeart(s.pet().genetics.seed, slot)) slot += 1;
    const at = slot * 30_000;
    const landed = [{ kind: 'landed', dropHeightRatio: 0, afterDrag: true }];
    const replies = [await s.send(at - 100, landed), await s.send(at), await s.send(at + 1999), await s.send(at + 2000)];
    expect(replies.map((r) => [r.decision.iconIds, r.iconChangesAt])).toEqual([
      [[], at],
      [['heart'], at + 2000],
      [['heart'], at + 2000],
      [[], at + 30_000],
    ]);
    const [before, shown, last, gone] = replies.map((r) => [r.decision.animationId, r.startedAt, r.rive]);
    expect(shown).toEqual(before);
    expect(gone).toEqual(last);
  });
});

describe('放養的自主行為（#431）', () => {
  const canGo = { affordances: { canWalk: true, canJump: false, onPlatform: true, destinations: ['favorite'] } };

  it('每次結算都設為不在家裡前景', async () => {
    const s = fakeSetup();
    await s.send(T0 + 100);
    await s.send(T0 + 1100);
    expect(s.foreground).toEqual([null, null]);
  });

  it('目的地帶桌面偏好側，到達結果送進引擎；沒有目的地時不送', async () => {
    const s = fakeSetup();
    expect(await s.send(T0 + 100, [{ kind: 'destination', reached: true }])).not.toHaveProperty('deskSide');
    expect(s.dispatched).toEqual([]);
    s.set({ animationId: 'walk', destination: 'favorite' });
    expect(await s.send(T0 + 200)).toMatchObject({
      decision: { destination: 'favorite' },
      deskSide: desktopSideOf(kitten.kitten),
    });
    await s.send(T0 + 300, [{ kind: 'destination', reached: false }]);
    expect(s.dispatched).toEqual([{ type: 'DestinationReached', timestamp: T0 + 300, reached: false }]);
  });

  it('理毛姿勢隨決策回覆', async () => {
    const s = fakeSetup();
    s.set({ animationId: 'groom', groomPose: 1 });
    expect((await s.send(T0 + 100)).decision).toMatchObject({ animationId: 'groom', groomPose: 1 });
  });

  it.each([true, false])('真實引擎：臥息前走去最愛位置，回報 %s 後開始休息', async (reached) => {
    const s = setup((state) => ({ ...state, pet: { ...state.pet, needs: { hunger: 100, hydration: 100, mood: 60 } } }));
    let at = T0;
    let r = await s.send(at, [], canGo);
    while (r.decision.destination === undefined && at < T0 + 3 * 3_600_000) r = await s.send((at += 5000), [], canGo);
    expect(r).toMatchObject({ decision: { destination: 'favorite' }, motionIntent: 'walk', deskSide: desktopSideOf(s.pet()) });
    const rest = await s.send(at + 1000, [{ kind: 'destination', reached }], canGo);
    expect(rest).toMatchObject({ changed: true, motionIntent: 'hold' });
    expect(rest.decision).not.toHaveProperty('destination');
    expect(s.cats).toEqual([]);
  });

  it('打盹與撒嬌各以開始時間計一次；放養前已開始的不計', async () => {
    const counted: string[] = [];
    const s = fakeSetup({ onHabit: (id, habit) => counted.push(`${id}:${habit}`) });
    const show = async (variant: string, startedAt: number, at: number) => {
      s.set({ animationId: 'sit', variant, startedAt });
      await s.send(at);
    };
    await show('IDLE_NAP', T0, T0 + 100);
    expect(counted).toEqual([]);
    await show('IDLE_NAP', T0 + 200, T0 + 200);
    await show('IDLE_NAP', T0 + 200, T0 + 1200);
    await show('IDLE_BEG', T0 + 2000, T0 + 2000);
    await show('IDLE_NAP', T0 + 3000, T0 + 3000);
    expect(counted).toEqual(['p1:nap', 'p1:beg', 'p1:nap']);
  });
});

describe('自己回家玩球（#431）', () => {
  const HALF_HOUR = 30 * 60_000;
  const out = { touching: false, appForeground: false };
  const happy = (state: AdoptedGameState): AdoptedGameState => ({
    ...state,
    pet: { ...state.pet, needs: { hunger: 100, hydration: 100, mood: 100 }, health: 100, homeDoor: { locked: false, lastCheckedSlot: null } },
  });

  function toySetup(kv = new Map<string, string>(), fail = false) {
    const io = {
      getItem: async (k: string) => kv.get(k) ?? null,
      setItem: async (k: string, v: string) => {
        if (fail) throw new Error('disk full');
        kv.set(k, v);
      },
    };
    const s = setup(happy, { homeToyCount: createHomeToyCountStore(io) });
    let at = T0;
    while (!rollHomeToy(s.pet(), homeToySlot(at))) at += HALF_HOUR;
    return { ...s, kv, at };
  }

  it('抽中即回家並記一次；同一次放養每筆回覆都帶、不重複計', async () => {
    const s = toySetup();
    expect(await s.send(s.at, [], out)).toMatchObject({ returnHome: 'now', returnReason: 'self_toy' });
    expect(await s.send(s.at + 1000, [], out)).toMatchObject({ returnReason: 'self_toy' });
    expect(s.kv.get(HOME_TOY_COUNT_STORAGE_KEY)).toMatch(/:1$/);
    expect(await s.send(s.at + 2000, [], { ...out, sessionId: 'overlay:2', seq: 1 })).not.toHaveProperty('returnHome');
  });

  it('重開 App 不歸零：今天已 2 次就不回家', async () => {
    const first = toySetup();
    await first.send(first.at, [], out);
    const again = toySetup(first.kv);
    expect(await again.send(again.at, [], out)).toHaveProperty('returnHome');
    expect(first.kv.get(HOME_TOY_COUNT_STORAGE_KEY)).toMatch(/:2$/);
    const third = toySetup(first.kv);
    expect(await third.send(third.at, [], out)).not.toHaveProperty('returnHome');
  });

  it.each([
    ['觸碰中', { ...out, touching: true }],
    ['App 在前景', { ...out, appForeground: true }],
    ['舊版懸浮窗沒有這兩欄', {}],
  ])('%s：不判定，也不用掉這個時段', async (_name, over) => {
    const s = toySetup();
    expect(await s.send(s.at, [], over)).not.toHaveProperty('returnHome');
    expect(await s.send(s.at + 1000, [], out)).toHaveProperty('returnHome');
  });

  it('生氣時不判定：不計次、不排到生氣後；氣消後照常判定', async () => {
    const s = toySetup();
    for (let i = 0; i < 4; i += 1) await s.send(s.at + i * 300, [back], out);
    const angry = await s.send(s.at + 1500, [], out);
    expect(angry.decision.animationId).toBe('turn_back_angry');
    expect(angry).not.toHaveProperty('returnHome');
    expect(s.kv.has(HOME_TOY_COUNT_STORAGE_KEY)).toBe(false);
    expect(await s.send(angry.endsAt! + 1, [], out)).toMatchObject({ returnHome: 'now', returnReason: 'self_toy' });
  });

  it('拖曳放下後的站立與走路期間不判定，也不計次', async () => {
    const s = toySetup();
    let r = await s.send(s.at, [{ kind: 'landed', dropHeightRatio: 0, afterDrag: true }], out);
    for (let i = 0; i < 2; i += 1) {
      expect(r).not.toHaveProperty('returnHome');
      expect(s.kv.has(HOME_TOY_COUNT_STORAGE_KEY)).toBe(false);
      r = await s.send(r.endsAt! + 1, [], out); // 站立 → 走路 → 一般待機
    }
    expect(r).toMatchObject({ returnHome: 'now', returnReason: 'self_toy' });
  });

  it('次數存不了：不回家', async () => {
    const s = toySetup(undefined, true);
    expect(await s.send(s.at, [], out)).not.toHaveProperty('returnHome');
  });
});
