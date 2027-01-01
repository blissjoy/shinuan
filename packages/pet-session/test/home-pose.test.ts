/** #338：沒互動時的姿勢、詢問節奏，以及與玩家互動的先後順序。開發自測不等於獨立 QA 驗收。 */
import { describe, expect, it, vi } from 'vitest';
import {
  DECISION_POLL_MIN_MS,
  DECISION_POLL_MS,
  PET_MS,
  SLEEPING_BLOCK_FEEDBACK,
  createDecisionPlayer,
  createHomeController,
  homeCueIcon,
  homeFeedbackText,
  isBallLooping,
  isBallRolling,
  isHomeSleeping,
  isToyInUse,
  movingToy,
  playingToy,
  resolveHomePose,
  type BehaviorSnapshot,
  type HomePose,
  type HomeState,
  type PolledPose,
} from '../src/index';

type Decision = BehaviorSnapshot['decision'];
const snap = (d: Partial<Decision>, over: Partial<BehaviorSnapshot> = {}): BehaviorSnapshot => ({
  decision: { animationId: 'idle', tailState: 'neutral', iconIds: [], soundId: null, durationMs: 0, ...d },
  display: { isSleeping: false, isHealthCritical: false },
  startedAt: 0,
  endsAt: null,
  motionIntent: 'hold',
  ...over,
});

describe('resolveHomePose', () => {
  it('站立、坐下、睡覺分別換算成不同姿勢', () => {
    const idle = resolveHomePose(snap({}), 'IDLE_AND_PATROL', 0, 0).pose;
    const sit = resolveHomePose(snap({ animationId: 'sit' }), 'IDLE_AND_PATROL', 0, 0).pose;
    const sleep = resolveHomePose(snap({ animationId: 'sleep' }, { display: { isSleeping: true, isHealthCritical: false } }), 'SLEEP_MODE', 0, 0).pose;
    expect(idle.rive.coreAnimIndex).toBe(0);
    expect(sit.rive.coreAnimIndex).toBe(2);
    expect(sleep).toMatchObject({ isSleeping: true, rive: { coreAnimIndex: 3, isSleeping: true } });
    expect(new Set([idle.key, sit.key, sleep.key]).size).toBe(3);
  });

  it.each([['walk', 'walk'], ['run_chase', 'run']] as const)('%s：不能移動時顯示站立並保留圖示；能移動時照決策移動', (animationId, motionIntent) => {
    const s = snap({ animationId, iconIds: ['fish'] as unknown as Decision['iconIds'] }, { motionIntent });
    const { pose } = resolveHomePose(s, 'IDLE_AND_PATROL', 0, 0);
    expect(pose.rive).toMatchObject({ coreAnimIndex: 0, localMotionIndex: 0 });
    expect(pose).toMatchObject({ iconId: 'fish', motion: 'hold' });
    const moving = resolveHomePose(s, 'IDLE_AND_PATROL', 0, 0, { canWalk: true, canJump: false }).pose;
    expect(moving).toMatchObject({ motion: motionIntent, rive: { coreAnimIndex: 1 } });
    expect(moving.key).not.toBe(pose.key);
    expect(resolveHomePose(s, 'PLAYER_INTERACTION', 0, 0, { canWalk: true, canJump: false }).pose.motion).toBe('hold');
  });

  it('圖示出現或消失不算換動作；到了變化時間要重新詢問', () => {
    const heart = { iconIds: ['heart'] as unknown as Decision['iconIds'] };
    const on = resolveHomePose(snap(heart, { endsAt: 9000, iconChangesAt: 2000 }), 'IDLE_AND_PATROL', 500, 0);
    const off = resolveHomePose(snap({}, { endsAt: 9000, iconChangesAt: 30_000 }), 'IDLE_AND_PATROL', 2000, 0);
    expect([on.pose.iconId, off.pose.iconId]).toEqual(['heart', null]);
    expect(on.pose.key).toBe(off.pose.key);
    expect([on.nextAt, off.nextAt]).toEqual([2000, 9000]);
  });

  it('跳躍：能跳時交給首頁且每次決策都是新的姿勢；不能跳時維持站立', () => {
    const jump = (startedAt: number) => snap({}, { motionIntent: 'jump_to', startedAt });
    const first = resolveHomePose(jump(1), 'IDLE_AND_PATROL', 0, 0, { canWalk: true, canJump: true }).pose;
    expect(first).toMatchObject({ motion: 'jump', rive: { coreAnimIndex: 0 } });
    expect(resolveHomePose(jump(2), 'IDLE_AND_PATROL', 0, 0, { canWalk: true, canJump: true }).pose.key).not.toBe(first.key);
    expect(resolveHomePose(jump(1), 'IDLE_AND_PATROL', 0, 0, { canWalk: true, canJump: true }, 1).pose.key).not.toBe(first.key);
    expect(resolveHomePose(jump(1), 'IDLE_AND_PATROL', 0, 0, { canWalk: true, canJump: false }).pose.motion).toBe('hold');
  });

  it.each(['PLAYER_INTERACTION', 'NEGATIVE_REACTION'] as const)('%s 由首頁控制器播放，這裡回到站立', (category) => {
    const { pose } = resolveHomePose(snap({ animationId: 'eat', iconIds: ['heart'] as unknown as Decision['iconIds'] }), category, 0, 0);
    expect(pose.rive.coreAnimIndex).toBe(0);
    expect(pose.iconId).toBeNull();
  });

  it('決策有結束時間時回報下次詢問時間；已過期不回報', () => {
    expect(resolveHomePose(snap({ animationId: 'sit' }, { endsAt: 500 }), 'IDLE_AND_PATROL', 100, 0).nextAt).toBe(500);
    expect(resolveHomePose(snap({ animationId: 'sit' }, { endsAt: 500 }), 'IDLE_AND_PATROL', 500, 0).nextAt).toBeNull();
  });
});

describe('自主行為的姿勢（#431）', () => {
  const WALK = { canWalk: true, canJump: true };
  const idle = (d: Partial<Decision>, over: Partial<BehaviorSnapshot> = {}, caps: Parameters<typeof resolveHomePose>[4] = WALK) =>
    resolveHomePose(snap(d, over), 'IDLE_AND_PATROL', 0, 0, caps).pose;

  it.each([
    [{ animationId: 'sit', tailState: 'slow_sway' }, 2],
    [{ animationId: 'nap' }, 21],
    [{ animationId: 'stretch' }, 22],
    [{ animationId: 'groom', groomPose: 'face' }, 23],
    [{ animationId: 'groom', groomPose: 'chest' }, 24],
    [{ animationId: 'groom', groomPose: 'leg' }, 25],
  ] as const)('%o 顯示編號 %d：原地不動、不是睡覺，也不插入去貓砂盆', (d, core) => {
    expect(idle(d)).toMatchObject({ rive: { coreAnimIndex: core, isSleeping: false }, isSleeping: false, motion: 'hold', iconId: null, idle: 'lively', selfPlay: false });
  });

  it('走去某處：帶目的地與開始時間；同一趟 key 不變，換目的地、換一趟或漫步都不同', () => {
    const go = (destination: 'toy' | 'front', startedAt: number, caps?: Parameters<typeof resolveHomePose>[4]) => idle({ animationId: 'walk', destination }, { motionIntent: 'walk', startedAt }, caps);
    const first = go('toy', 5);
    expect(first).toMatchObject({ go: { to: 'toy', at: 5 }, motion: 'walk', idle: 'lively' });
    expect(go('toy', 5).key).toBe(first.key);
    const stroll = idle({ animationId: 'walk' }, { motionIntent: 'walk', startedAt: 5 });
    expect(stroll).toMatchObject({ go: undefined, idle: 'calm' });
    expect(new Set([first.key, go('front', 5).key, go('toy', 6).key, stroll.key]).size).toBe(4);
  });

  it.each([{ canWalk: false, canJump: false }])('走不過去或減少動態（%o）：站著不走，仍帶目的地供首頁回報到不了', (caps) => {
    const pose = idle({ animationId: 'walk', destination: 'front' }, { motionIntent: 'walk', startedAt: 5 }, caps);
    expect(pose).toMatchObject({ go: { to: 'front', at: 5 }, motion: 'hold', stopNow: true, rive: { coreAnimIndex: 0 } });
  });

  it('自己玩球只認待機時的 `play`；玩家陪玩不算', () => {
    const play = snap({ animationId: 'play' });
    expect(idle({ animationId: 'play' })).toMatchObject({ selfPlay: true, rive: { coreAnimIndex: 7 }, reaction: undefined, iconId: null });
    for (const byHome of [true, false]) expect(resolveHomePose(play, 'PLAYER_INTERACTION', 0, 0, WALK, 0, byHome).pose.selfPlay).toBe(false);
  });

  const home = () => {
    const sounds: string[] = [];
    const interact = vi.fn(async () => ({ ok: true, hiss: false }) as const);
    const c = createHomeController({
      apply: async () => undefined,
      setSleeping: async () => undefined,
      applyPose: async () => undefined,
      interact,
      onSfx: (id) => sounds.push(id),
      onCat: (id) => sounds.push(id),
      setTimer: () => 0,
      clearTimer: () => undefined,
      onChange: () => undefined,
    });
    return { c, sounds, interact };
  };

  it('自己玩球：球會滾，但不冒愛心、不鎖玩具、不出聲；走路等姿勢也不出聲', async () => {
    const { c, sounds } = home();
    for (const animationId of ['walk', 'play', 'nap', 'stretch', 'groom', 'play'] as const) {
      c.setBasePose(idle({ animationId }, { motionIntent: animationId === 'walk' ? 'walk' : 'hold' }));
      await flush();
      expect(isBallRolling(c.getState()), animationId).toBe(animationId === 'play');
      expect(isBallLooping(c.getState()), animationId).toBe(animationId === 'play');
    }
    const s = c.getState();
    expect([playingToy(s), movingToy(s), isToyInUse(s), homeCueIcon(s), homeFeedbackText(s, null)]).toEqual([null, null, false, null, null]);
    expect(sounds).toEqual([]);
  });

  it('自己玩球時玩家拿玩具陪玩：照常有愛心與聲音', async () => {
    const { c, sounds } = home();
    c.setBasePose(idle({ animationId: 'play' }));
    await c.play();
    await flush();
    const s = c.getState();
    expect([playingToy(s), isToyInUse(s), isBallRolling(s), homeCueIcon(s)]).toEqual(['yarn', true, true, 'heart']);
    expect(isBallLooping(s)).toBe(false); // 玩家陪玩只滾一次
    expect(sounds).toEqual(['sfx_ball_toss', 'sfx_cat_play_invite']);
  });

  it.each(['pet', 'poke', 'eat', 'water', 'play'] as const)('打盹時 %s 直接反應：沒有 Zzz，也不提示先叫醒牠', async (action) => {
    const { c, interact } = home();
    c.setBasePose(idle({ animationId: 'nap' }));
    await flush();
    expect([isHomeSleeping(c.getState()), homeCueIcon(c.getState()), homeFeedbackText(c.getState(), null)]).toEqual([false, null, null]);
    await (action === 'poke' ? c.pet('back') : c[action]());
    await flush();
    expect(interact).toHaveBeenCalledTimes(1);
    expect(c.getState().feedback).not.toBe(SLEEPING_BLOCK_FEEDBACK);
  });
});

const flush = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};
const poseOf = (key: string, over: Partial<HomePose> = {}): HomePose => ({
  key,
  isSleeping: false,
  motion: 'hold',
  stopNow: false,
  iconId: null,
  rive: { coreAnimIndex: 2, localMotionIndex: 0, isSleeping: false, tailStateIndex: 0, eyelidExprIndex: 0, mouthExprIndex: 0 },
  ...over,
});

describe('createDecisionPlayer', () => {
  function rig(poll: () => Promise<PolledPose | null>) {
    const delays: number[] = [];
    let pending: (() => void) | null = null;
    const onPose = vi.fn();
    const onError = vi.fn();
    const player = createDecisionPlayer({
      poll,
      onPose,
      onError,
      setTimer: (fn, ms) => (delays.push(ms), (pending = fn)),
      clearTimer: () => (pending = null),
    });
    return { player, delays, onPose, onError, hasTimer: () => pending !== null };
  }

  it.each([
    [null, DECISION_POLL_MS],
    [300, 300],
    [5, DECISION_POLL_MIN_MS],
    [90_000, DECISION_POLL_MS],
  ])('決策 %s 毫秒後結束 → 隔 %d 毫秒再問', async (left, expected) => {
    const r = rig(async () => ({ pose: poseOf('a'), nextAt: left === null ? null : 1000 + left, now: 1000 }));
    r.player.start();
    await flush();
    expect(r.delays).toEqual([expected]);
  });

  it('詢問途中停止：結果作廢且不再排程；停止後立刻重新開始只會多問一次', async () => {
    const resolvers: ((v: PolledPose) => void)[] = [];
    const r = rig(() => new Promise((resolve) => resolvers.push(resolve)));
    r.player.start();
    r.player.stop();
    resolvers[0]!({ pose: poseOf('old'), nextAt: null, now: 0 });
    await flush();
    expect(r.onPose).not.toHaveBeenCalled();
    expect(r.hasTimer()).toBe(false);

    r.player.start();
    r.player.stop();
    r.player.start();
    expect(resolvers.length).toBe(2);
    resolvers[1]!({ pose: poseOf('old'), nextAt: null, now: 0 });
    await flush();
    expect(r.onPose).not.toHaveBeenCalled();
    expect(resolvers.length).toBe(3);
    resolvers[2]!({ pose: poseOf('new'), nextAt: null, now: 0 });
    await flush();
    expect(r.onPose).toHaveBeenCalledTimes(1);
  });

  it('詢問失敗：記錄後照常再問', async () => {
    const r = rig(() => Promise.reject(new Error('x')));
    r.player.start();
    await flush();
    expect(r.onError).toHaveBeenCalledTimes(1);
    expect(r.delays).toEqual([DECISION_POLL_MS]);
  });
});

describe('首頁控制器與沒互動姿勢', () => {
  function rig() {
    const calls: string[] = [];
    const timers = new Map<number, { fn: () => void; ms: number }>();
    let id = 0;
    let state: HomeState | null = null;
    const c = createHomeController({
      apply: async (i) => void calls.push(`core${i}`),
      setSleeping: async (v) => void calls.push(`sleep:${v}`),
      setHissing: async (v) => void calls.push(`hiss:${v}`),
      applyPose: async (p) => void calls.push(`pose:${p?.key ?? 'null'}`),
      setTimer: (fn, ms) => (timers.set(++id, { fn, ms }), id),
      clearTimer: (h) => void timers.delete(h as number),
      onChange: (s) => (state = s),
    });
    const fire = async (ms: number) => {
      for (const [k, t] of [...timers]) if (t.ms === ms) (timers.delete(k), t.fn());
      await flush();
    };
    return { c, calls, fire, state: () => state! };
  }

  it('相同姿勢不重寫；互動時先離開姿勢，期間的新姿勢等結束才套用', async () => {
    const r = rig();
    r.c.setBasePose(poseOf('sit'));
    r.c.setBasePose(poseOf('sit'));
    await flush();
    expect(r.calls).toEqual(['pose:sit']);
    await r.c.pet();
    expect(r.calls).toEqual(['pose:sit', 'pose:null', 'core5']);
    expect(r.state().pose).toBeUndefined();
    r.c.setBasePose(poseOf('groom'));
    await flush();
    expect(r.calls).toHaveLength(3);
    await r.fire(PET_MS);
    expect(r.calls.at(-1)).toBe('pose:groom');
    expect(r.state().pose?.key).toBe('groom');
  });

  it('只有圖示變了：更新圖示但不重寫舞台；互動播放中先記住，結束後才顯示', async () => {
    const r = rig();
    r.c.setBasePose(poseOf('sit'));
    r.c.setBasePose(poseOf('sit', { iconId: 'heart' }));
    await flush();
    expect(homeCueIcon(r.state())).toBe('heart');
    r.c.setBasePose(poseOf('sit'));
    await flush();
    expect(homeCueIcon(r.state())).toBeNull();
    expect(r.calls).toEqual(['pose:sit']);
    await r.c.pet();
    r.c.setBasePose(poseOf('sit', { iconId: 'heart' }));
    expect(r.state().pose).toBeUndefined();
    await r.fire(PET_MS);
    expect(homeCueIcon(r.state())).toBe('heart');
  });

  it('玩家按睡覺時不被沒互動姿勢蓋掉；醒來後套用最新姿勢', async () => {
    const r = rig();
    await r.c.sleep();
    r.c.setBasePose(poseOf('sit'));
    await flush();
    expect(r.calls).toEqual(['core3', 'sleep:true']);
    await r.c.wake();
    expect(r.calls.slice(2)).toEqual(['sleep:false', 'pose:sit']);
  });

  it('舞台重建：重送目前姿勢；睡姿與圖示由姿勢推導', async () => {
    const r = rig();
    r.c.setBasePose(poseOf('nap', { isSleeping: true, iconId: 'sleep_zzz' }));
    await flush();
    await r.c.syncStage();
    expect(r.calls).toEqual(['pose:nap', 'pose:nap']);
    expect(isHomeSleeping(r.state())).toBe(true);
    expect(homeCueIcon(r.state())).toBe('sleep_zzz');
    // Game Core 決定的睡眠不擋玩家互動
    await r.c.pet();
    expect(r.calls.slice(2)).toEqual(['pose:null', 'core5']);
  });
});
