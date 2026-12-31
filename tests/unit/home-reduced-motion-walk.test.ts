/** #431（D-CB-11）：首頁開啟減少動態時不走、不跑、不跳，只換靜止姿勢；關閉後恢復。開發自測不等於獨立 QA 驗收。 */
import { describe, expect, it } from 'vitest';
import {
  createPetCareHost,
  createSessionHost,
  createSessionLifecycle,
  type HomePose,
} from '../../packages/pet-session/src/index';
import { adoptThroughFlow, CONFIG } from '../support/pet-care-app';

const settle = async (): Promise<void> => {
  for (let i = 0; i < 5; i += 1) await new Promise<void>((r) => setImmediate(r));
};

/** 開啟首頁並回傳每次詢問得到的姿勢。 */
async function openHome(reducedAtStart: boolean) {
  const clock = { wallMs: Date.UTC(2026, 11, 27, 2, 0, 0), timezoneOffsetMinutes: 480 };
  const flags = { reduced: reducedAtStart };
  const poses: HomePose[] = [];
  const store = new Map<string, string>();
  const sessions = createSessionHost();
  const sample = () => ({ ...clock });
  const host = createPetCareHost({
    config: CONFIG,
    kv: { getItem: async (k) => store.get(k) ?? null, setItem: async (k, v) => void store.set(k, v), removeItem: async (k) => void store.delete(k) },
    sampleClock: async () => sample(),
    sessions,
    lifecycle: createSessionLifecycle(sessions),
    appState: { currentState: 'active', addEventListener: () => ({ remove: () => undefined }) },
    setInterval: () => 0,
    clearInterval: () => undefined,
    setTimer: () => 0,
    clearTimer: () => undefined,
    onNeeds: () => undefined,
    onCare: () => undefined,
    pushCritical: async () => true,
    onNotice: () => undefined,
    onFutureLocked: () => undefined,
    log: () => undefined,
    affordances: () => ({ canWalk: true, canJump: true, onPlatform: true }),
    reducedMotion: () => flags.reduced,
  });
  host.start();
  host.openAdopted({ adopted: adoptThroughFlow(clock, 'vs-core-001', '小花', () => 0)!, bootSave: null, sample: sample() });
  for (let i = 0; sessions.getSession() === null && i < 1000; i += 1) await settle();
  host.playIdle((pose) => {
    poses.push(pose);
    if (pose.motion === 'jump') host.finishJump(); // 沒有畫面，跳躍視為立即落地
  });
  await settle();
  const ask = async (advanceMs = 0): Promise<HomePose> => {
    clock.wallMs += advanceMs;
    host.refreshPose();
    await settle();
    return poses.at(-1)!;
  };
  const until = async (done: (p: HomePose) => boolean): Promise<HomePose> => {
    let pose = await ask();
    for (let i = 0; i < 3000 && !done(pose); i += 1) pose = await ask(1000);
    expect(done(pose)).toBe(true);
    return pose;
  };
  return { flags, poses, ask, until };
}

describe('首頁減少動態：不走動', () => {
  /** 觀察一小時，回傳期間的姿勢。 */
  const watch = async (home: Awaited<ReturnType<typeof openHome>>): Promise<HomePose[]> => {
    const before = home.poses.length;
    for (let i = 0; i < 1200; i += 1) await home.ask(3000);
    return home.poses.slice(before);
  };

  it('走路中開啟立即停住，之後只換靜止姿勢', async () => {
    const home = await openHome(false);
    await home.until((p) => p.motion === 'walk');
    home.flags.reduced = true;
    expect(await home.ask()).toMatchObject({ motion: 'hold', stopNow: true });
    const poses = await watch(home);
    expect(poses.every((p) => p.motion === 'hold')).toBe(true);
    expect(new Set(poses.map((p) => p.rive.coreAnimIndex)).size).toBeGreaterThan(1);
  });

  it('關閉後恢復走路', async () => {
    const home = await openHome(false);
    await home.until((p) => p.motion === 'walk');
    home.flags.reduced = true;
    await home.ask();
    home.flags.reduced = false;
    await home.until((p) => p.motion === 'walk');
  });

  it('載入前已開啟：不走動', async () => {
    const poses = await watch(await openHome(true));
    expect(poses.every((p) => p.motion === 'hold')).toBe(true);
  });
});
