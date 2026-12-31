/** #361：停用後不寫存檔、不誤報儲存失敗。開發自測不等於獨立 QA 驗收。 */
import type { KittenView } from '@shinuan/adoption-flow';
import { createInitialDailyLimits, requestDailyLitter } from '@shinuan/game-core';
import { describe, expect, it, vi } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '../../config-loader/src/defaults';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from '../../config-loader/src/defaults-preset-parents';
import { NO_AFFORDANCES, SAVE_FAILED_MESSAGE, buildAdoptedGameState, createGameSession, createHomeController, type InteractOutcome } from '../src/index';
import { commandFor } from '../src/game-session';

/** Game Core 的引擎是凍結物件；測試要在上面加 spy，換成可寫的同一組方法。 */
vi.mock('@shinuan/game-core', async (original) => {
  const core = await original<typeof import('@shinuan/game-core')>();
  return { ...core, createGameEngine: (...args: Parameters<typeof core.createGameEngine>) => ({ ...core.createGameEngine(...args) }) };
});

/** 台北時間 12:00。 */
const T0 = Date.UTC(2026, 11, 1, 4, 0, 0);
const at = (wallMs: number) => ({ wallMs, timezoneOffsetMinutes: 480 });
const config = { ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS };
const parent = (id: string) => BUILT_IN_DEFAULT_PRESET_PARENTS.parents.find((p) => p.parentId === id)!;
const litter = requestDailyLitter(
  config,
  { dailyLimits: createInitialDailyLimits(T0, 480), activePendingLitter: null },
  { father: parent('sys-domestic-m-ginger-tabby'), mother: parent('sys-domestic-f-calico'), litterSeed: 'closed', nowTimestamp: T0, timezoneOffsetMinutes: 480 },
);
if (!litter.ok) throw new Error(litter.reason);
const kitten = { kitten: litter.litter.kittens[0] } as unknown as KittenView;

function session() {
  const built = buildAdoptedGameState(config, { name: '小白', kitten }, at(T0));
  if (!built.ok) throw new Error(built.reason);
  const io = { sets: 0, write: async () => undefined as void, logs: [] as string[] };
  const s = createGameSession({
    config,
    initialState: built.state,
    kitten,
    kv: {
      getItem: async () => null,
      setItem: async () => {
        await io.write();
        io.sets += 1;
      },
      removeItem: async () => undefined,
    },
    rng: { next: () => 0.5 },
    initialSample: at(T0),
    log: (m) => io.logs.push(m),
  });
  return { s, io };
}

describe('停用後不寫存檔', () => {
  it('互動、回前景補算、跨日橋接推進與回家紀錄都不寫入', async () => {
    const { s, io } = session();
    await s.close();
    await s.applyInteraction('eat', at(T0 + 1000));
    await s.advanceToForeground(at(T0 + 2000));
    await s.runBridge(NO_AFFORDANCES, (ops) => ops.advanceForBridge(at(T0 + 24 * 3_600_000)));
    await s.recordHomeReturn(at(T0 + 24 * 3_600_000 + 1000), 'called').catch(() => undefined);
    expect(io.sets).toBe(0);
  });
});

describe('互動途中停用不算儲存失敗', () => {
  it.each(['eat', 'water', 'pet'] as const)('%s：排隊中停用，不回傳儲存失敗、不寫入、不記錯誤、進度不變', async (kind) => {
    const { s, io } = session();
    const before = s.getEngine().getState();
    const pending = s.applyInteraction(kind, at(T0 + 1000));
    await s.close();
    const r = await pending;
    expect(r.ok).toBe(false);
    expect(!r.ok && r.message).toBe('');
    expect(io.sets).toBe(0);
    expect(io.logs).toEqual([]);
    expect(s.getEngine().getState()).toEqual(before);
  });

  it.each([false, true])('真正的寫入失敗仍回報（寫入途中停用：%s）', async (closeDuringWrite) => {
    const { s, io } = session();
    io.write = async () => {
      if (closeDuringWrite) void s.close();
      throw new Error('quota');
    };
    const r = await s.applyInteraction('eat', at(T0 + 1000));
    expect(!r.ok && r.message).toBe(SAVE_FAILED_MESSAGE);
    expect(io.logs.join()).toContain('存檔失敗');
  });

  it('清理貓砂盆送出 CleanLitterBox（#416）', () => {
    expect(commandFor('clean_litter_box', 5)).toEqual({ type: 'CleanLitterBox', timestamp: 5 });
  });

  it('首頁控制器：空訊息不顯示提示', async () => {
    let outcome: InteractOutcome = { ok: false, message: '' };
    const c = createHomeController({
      apply: async () => undefined,
      setSleeping: async () => undefined,
      interact: async () => outcome,
      needsBowlConfirm: () => false,
      setTimer: () => 1,
      clearTimer: () => undefined,
      onChange: () => undefined,
    });
    c.tapBowl('food');
    await c.pressBowl('empty');
    expect(c.getState().feedback).toBeNull();
    outcome = { ok: false, message: SAVE_FAILED_MESSAGE };
    c.tapBowl('water');
    await c.pressBowl('empty');
    expect(c.getState().feedback).toBe(SAVE_FAILED_MESSAGE);
  });
});

describe('首頁能力只在該次處理期間有效（#431）', () => {
  const HOME = { canWalk: true, canJump: false, onPlatform: true, destinations: ['tap', 'front'] } as const;
  type S = ReturnType<typeof session>['s'];
  it.each<[string, number, (s: S) => Promise<{ ok: boolean }>]>([
    ['互動', 1, (s) => s.applyInteraction('pet', at(T0 + 1000), undefined, HOME)],
    ['丟玩具', 1, (s) => s.throwToy(at(T0 + 1000), 'home', HOME)],
    ['回前景', 1, (s) => s.advanceToForeground(at(T0 + 1000), HOME)],
    ['走到目的地', 0, (s) => s.reachDestination(at(T0 + 1000), true, HOME)],
    ['點地板', 0, (s) => s.tapFloor(at(T0 + 1000), HOME)],
  ])('%s：結算時帶入、結束後還原；寫存檔 %i 次', async (_name, sets, run) => {
    const { s, io } = session();
    const given = vi.spyOn(s.getEngine(), 'setAffordances');
    expect((await run(s)).ok).toBe(true);
    expect(given.mock.calls).toEqual([[HOME], [undefined]]);
    expect(io.sets).toBe(sets);
  });

  it('寫入失敗與引擎拋錯也還原；橋接期間的互動不清掉橋接的能力', async () => {
    const { s, io } = session();
    const engine = s.getEngine();
    const given = vi.spyOn(engine, 'setAffordances');
    io.write = async () => {
      throw new Error('quota');
    };
    expect((await s.applyInteraction('pet', at(T0 + 1000), undefined, HOME)).ok).toBe(false);
    expect(given.mock.calls.at(-1)).toEqual([undefined]);
    vi.spyOn(engine, 'dispatch').mockImplementationOnce(() => {
      throw new Error('壞了');
    });
    expect((await s.tapFloor(at(T0 + 2000), HOME)).ok).toBe(false);
    expect(given.mock.calls.at(-1)).toEqual([undefined]);

    io.write = async () => undefined;
    given.mockClear();
    await s.runBridge(HOME, async (ops) => {
      await ops.applyInteraction('pet', at(T0 + 3000));
      expect(given.mock.calls).toEqual([[HOME]]);
    });
    expect(given.mock.calls).toEqual([[HOME], [undefined]]);
  });
});
