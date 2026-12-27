/** #292 B3-a：側走時序（契約 §4 第 10 點）。預期值取自契約的階段時間，不由實作推算。開發自測不等於獨立 QA 驗收。 */
import { describe, expect, it } from 'vitest';
import { createMotionState, stepMotion, type MotionIntent, type MotionState, type MotionStepInput, type MotionWorld } from '../src/index';

/** 貓寬 0.1 螢幕寬；dock 可走範圍 0.05～0.95。 */
const SCREEN = { widthPx: 1000, heightPx: 2000, catWidthPx: 100 };
const DOCK = { id: 'dock', kind: 'DOCK', x1Norm: 0, x2Norm: 1, yNorm: 0.9, enabled: true } as const;
const WORLD: MotionWorld = { screen: SCREEN, platforms: [DOCK] };
/** 站在 dock 時跳得到的另一個平台。 */
const JUMP_WORLD: MotionWorld = { screen: SCREEN, platforms: [DOCK, { id: 'shelf', kind: 'WIDGET', x1Norm: 0.3, x2Norm: 0.7, yNorm: 0.75, enabled: true }] };
const onDock = (x1Norm: number, x2Norm: number): MotionWorld => ({ screen: SCREEN, platforms: [{ ...DOCK, x1Norm, x2Norm }] });
const RIGHT = 0;
const LEFT = 0.9;
const WALK = { kind: 'walk' } as const;
const STOP = { kind: 'stop' } as const;
const HOLD = { kind: 'hold' } as const;
const RUN = { kind: 'run' } as const;
const JUMP = { kind: 'jump_to' } as const;

type Extra = Partial<Pick<MotionStepInput, 'world' | 'pointer' | 'sideWalk'>>;

function rig(x: number, draws: readonly number[] = [RIGHT], defaults: Extra = {}) {
  let state: MotionState = { ...createMotionState(x, 0.9), phase: 'grounded', platformId: 'dock', airStartFootYNorm: null, airSource: null };
  const queue = [...draws];
  const drawn: number[] = [];
  const rng = {
    next: () => {
      const v = queue.shift() ?? 0.5;
      drawn.push(v);
      return v;
    },
  };
  const step = (intent: MotionIntent, dtMs: number, extra: Extra = {}) => {
    const r = stepMotion(state, { world: WORLD, sideWalk: true, ...defaults, ...extra, dtMs, intent, rng });
    state = r.state;
    return { ...r.output.frame, vx: state.velocityXNormPerSec, events: r.output.events.map((e) => e.type) };
  };
  /** 推進剛好 ms 毫秒，回傳最後一步。 */
  const go = (intent: MotionIntent, ms: number, extra: Extra = {}) => {
    let last = step(intent, Math.min(ms, 50), extra);
    for (let left = ms - 50; left > 0; left -= 50) last = step(intent, Math.min(left, 50), extra);
    return last;
  };
  /** 走到邊界，停在折返 return 的第 0 毫秒。 */
  const toEdge = () => {
    for (let i = 0; i < 3000; i++) {
      const f = step(WALK, 10);
      if (f.events.includes('WalkReachedEdge')) return f;
    }
    throw new Error('走不到邊界');
  };
  return { step, go, toEdge, drawn };
}
type Rig = ReturnType<typeof rig>;

/** 進場各階段開始的時間（自第一次收到 walk 起算）。 */
const ENTER = { rise: 0, turn: 350, crouch: 800, settle: 1150, stride: 1500 } as const;
/** 折返各階段開始的時間（自到邊那一步結束起算）。 */
const REVERSE = { return: 0, turn: 450, crouch: 900, stride: 1250 } as const;
const enterCases = Object.entries(ENTER) as Array<[keyof typeof ENTER, number]>;
const reverseCases = Object.entries(REVERSE) as Array<[keyof typeof REVERSE, number]>;

/** 每個階段（進場與折返）進行到第 100 毫秒的情境。 */
const EVERY_STAGE: Array<[string, () => Rig]> = [
  ...enterCases.map(([stage, at]): [string, () => Rig] => [
    `進場 ${stage}`,
    () => {
      const r = rig(0.5, [RIGHT], { world: JUMP_WORLD });
      expect(r.go(WALK, at + 100).side).toMatchObject({ stage, elapsedMs: 100 });
      return r;
    },
  ]),
  ...reverseCases.map(([stage, at]): [string, () => Rig] => [
    `折返 ${stage}`,
    () => {
      const r = rig(0.7, [RIGHT], { world: JUMP_WORLD });
      r.toEdge();
      expect(r.go(WALK, at + 100).side).toMatchObject({ stage, elapsedMs: 100 });
      return r;
    },
  ]),
];
const EXCEPT_RETURN = EVERY_STAGE.filter(([name]) => name !== '折返 return');

/** 停下時的 return，已播 100 毫秒。 */
function finalReturn(): Rig {
  const r = rig(0.5, [RIGHT, RIGHT], { world: JUMP_WORLD });
  r.go(WALK, 900);
  expect(r.go(STOP, 100).side).toMatchObject({ stage: 'return', elapsedMs: 100 });
  return r;
}

describe('T-1 未啟用', () => {
  it('false 與未提供逐值相同，frame 沒有 side 鍵', () => {
    const play = (extra: Extra) => {
      let state: MotionState = createMotionState(0.9, 0.5);
      const out: unknown[] = [];
      const rng = { next: () => 0.2 };
      const intents: MotionIntent[] = [WALK, STOP, RUN, WALK, JUMP];
      for (let i = 0; i < 600; i++) {
        const r = stepMotion(state, { world: JUMP_WORLD, dtMs: 16, intent: intents[Math.floor(i / 120)]!, rng, ...extra });
        state = r.state;
        expect('side' in r.output.frame).toBe(false);
        out.push(r);
      }
      return out;
    };
    expect(play({ sideWalk: false })).toEqual(play({}));
  });

  it('啟用但不在走路時也沒有 side 鍵', () => {
    expect('side' in rig(0.5).step(HOLD, 10)).toBe(false);
  });
});

describe('T-2 進場', () => {
  it.each([
    ['右', RIGHT, 1],
    ['左', LEFT, -1],
  ])('往%s：四段依序播放，位置不變、速度為 0，共 1,500 毫秒', (_name, draw, facing) => {
    const r = rig(0.5, [draw]);
    for (let t = 10; t <= 1500; t += 10) {
      const [stage, at] = enterCases.filter(([, start]) => start <= t).at(-1)!;
      expect(r.step(WALK, 10)).toMatchObject({ phase: 'walking', centerXNorm: 0.5, facing, vx: 0, side: { stage, elapsedMs: t - at, speedCatsPerSec: 0 } });
    }
    const moved = r.step(WALK, 10);
    expect((moved.centerXNorm - 0.5) * facing).toBeCloseTo(0.1 * 2 * 0.01 * 0.01, 12);
    expect(moved.side!.speedCatsPerSec).toBeCloseTo(0.02, 12);
    expect(r.go(WALK, 500).side!.speedCatsPerSec).toBeCloseTo(0.7, 12);
    expect(r.drawn).toEqual([draw]);
  });
});

describe('T-3 沒有可走距離', () => {
  it.each([
    ['左邊界抽到左', 0.05, LEFT, 1],
    ['右邊界抽到右', 0.95, RIGHT, -1],
    ['左邊界容差內', 0.05 + 0.9e-9, LEFT, 1],
    ['左邊界容差外', 0.05 + 2e-9, LEFT, -1],
    ['左邊界抽到右', 0.05, RIGHT, 1],
  ])('%s', (_name, x, draw, facing) => {
    const r = rig(x, [draw]);
    expect(r.step(WALK, 10)).toMatchObject({ facing, side: { stage: 'rise' } });
    expect(r.drawn).toEqual([draw]);
  });

  it.each([
    [RIGHT, 1],
    [LEFT, -1],
  ])('兩邊都沒有距離時維持抽到的方向（%s）', (draw, facing) => {
    const r = rig(0.5, [draw], { world: onDock(0.45 - 2e-10, 0.55 + 2e-10) });
    expect(r.step(WALK, 10)).toMatchObject({ phase: 'walking', facing });
    expect(r.drawn).toEqual([draw]);
  });

  it('未啟用時與奔跑時不改方向', () => {
    expect(rig(0.05, [LEFT], { sideWalk: false }).step(WALK, 0).facing).toBe(-1);
    expect(rig(0.05, [LEFT]).step(RUN, 0).facing).toBe(-1);
  });
});

describe('T-4 折返', () => {
  it.each([
    ['右', 0.9, RIGHT, 1],
    ['左', 0.1, LEFT, -1],
  ])('%s邊：return → turn → crouch → 往回走，共 1,250 毫秒', (_name, x, draw, dir) => {
    const r = rig(x, [draw]);
    const edge = r.toEdge();
    const edgeX = dir === 1 ? 0.95 : 0.05;
    expect(edge).toMatchObject({ centerXNorm: edgeX, facing: dir, vx: 0, side: { stage: 'return', elapsedMs: 0, speedCatsPerSec: 0 } });
    for (let t = 10; t <= 1250; t += 10) {
      const [stage, at] = reverseCases.filter(([, start]) => start <= t).at(-1)!;
      const f = r.step(WALK, 10);
      expect(f).toMatchObject({ centerXNorm: edgeX, facing: stage === 'return' ? dir : -dir, side: { stage, elapsedMs: t - at, speedCatsPerSec: 0 }, events: [] });
    }
    expect((r.step(WALK, 10).centerXNorm - edgeX) * -dir).toBeGreaterThan(0);
    expect(r.drawn).toEqual([draw]);
  });
});

describe('T-5 stop', () => {
  it('rise 直接站立', () => {
    const r = rig(0.5);
    r.go(WALK, 340);
    expect(r.step(STOP, 10)).toMatchObject({ phase: 'grounded', centerXNorm: 0.5 });
  });

  describe.each([
    ['進場', 1, () => rig(0.5), ENTER],
    [
      '折返',
      -1,
      () => {
        const r = rig(0.9);
        r.toEdge();
        return r;
      },
      REVERSE,
    ],
  ] as const)('%s', (_name, facing, make, at) => {
    it.each([0, 1, 200, 449])('turn 已過 %i 毫秒：return 從 450−t 開始，再播 t 毫秒', (t) => {
      const r = make();
      expect(r.go(WALK, at.turn + t).side).toMatchObject({ stage: 'turn', elapsedMs: t });
      const first = r.step(STOP, 0);
      if (t === 0) {
        expect(first).toMatchObject({ phase: 'grounded', facing });
        return;
      }
      expect(first).toMatchObject({ facing, side: { stage: 'return', elapsedMs: 450 - t, speedCatsPerSec: 0 } });
      if (t > 1) expect(r.go(STOP, t - 1)).toMatchObject({ facing, side: { stage: 'return', elapsedMs: 449 } });
      expect(r.step(STOP, 1)).toMatchObject({ phase: 'grounded', facing });
    });

    it('crouch 改播完整 return', () => {
      const r = make();
      r.go(WALK, at.crouch + 100);
      expect(r.go(STOP, 449)).toMatchObject({ facing, side: { stage: 'return', elapsedMs: 449 } });
      expect(r.step(STOP, 1)).toMatchObject({ phase: 'grounded', facing });
    });
  });

  it.each([1200, 1500])('第 %i 毫秒（settle、尚未起步的 stride）改播完整 return', (at) => {
    const r = rig(0.5);
    r.go(WALK, at);
    expect(r.go(STOP, 449)).toMatchObject({ centerXNorm: 0.5, side: { stage: 'return', elapsedMs: 449 } });
    expect(r.step(STOP, 1).phase).toBe('grounded');
  });

  it('stride 減速到 0 才播 return，停住那一步的剩餘時間不帶入', () => {
    const r = rig(0.5);
    const full = r.go(WALK, 2000);
    let f = r.step(STOP, 50);
    let braking = 0;
    for (; f.side?.stage === 'stride'; f = r.step(STOP, 50)) braking++;
    expect(braking).toBe(6); // 0.7 ÷ 2.0 ＝ 0.35 秒，第 7 步停住
    expect(f).toMatchObject({ vx: 0, side: { stage: 'return', elapsedMs: 0, speedCatsPerSec: 0 } });
    expect(f.centerXNorm).toBeGreaterThan(full.centerXNorm);
    expect(r.go(STOP, 449).side).toMatchObject({ stage: 'return', elapsedMs: 449 });
    expect(r.step(STOP, 1)).toMatchObject({ phase: 'grounded', centerXNorm: f.centerXNorm });
  });

  it('stride 減速途中到邊：播 return 後站立，不折返也不送到邊事件', () => {
    const r = rig(0.5);
    const x = r.go(WALK, 2000).centerXNorm;
    const world = onDock(0, x + 0.05 + 0.002);
    const seen: Array<ReturnType<typeof r.step>> = [];
    do seen.push(r.step(STOP, 10, { world }));
    while (seen.at(-1)!.phase === 'walking');
    expect(seen.flatMap((f) => f.events)).toEqual([]);
    expect(seen.filter((f) => f.side?.stage === 'return')).toHaveLength(45);
    expect(seen.at(-1)).toMatchObject({ phase: 'grounded', facing: 1 });
    expect(seen.at(-1)!.centerXNorm).toBeCloseTo(x + 0.002, 9);
  });

  it('折返 return 中收到：播完站立，之後改送 walk 也不折返', () => {
    const r = rig(0.9);
    r.toEdge();
    r.go(WALK, 100);
    r.step(STOP, 10);
    expect(r.go(WALK, 339)).toMatchObject({ facing: 1, side: { stage: 'return', elapsedMs: 449 } });
    expect(r.step(WALK, 1)).toMatchObject({ phase: 'grounded', facing: 1 });
  });
});

describe('T-6 return 期間的新動作', () => {
  it.each([WALK, RUN, JUMP])('站立前的 return 播完站立後才處理 $kind', (intent) => {
    const r = finalReturn();
    expect(r.go(intent, 349)).toMatchObject({ phase: 'walking', side: { stage: 'return', elapsedMs: 449 }, events: [] });
    expect(r.step(intent, 1)).toMatchObject({ phase: 'grounded', events: [] });
    expect(r.drawn).toHaveLength(1);
    const next = r.step(intent, 10);
    if (intent === WALK) expect(next.side).toMatchObject({ stage: 'rise', elapsedMs: 10 });
    else expect(next).toMatchObject(intent === RUN ? { phase: 'walking' } : { phase: 'jump_prep', events: ['JumpStarted'] });
  });

  it.each([RUN, JUMP])('折返的 return 收到 $kind：播完站立後才處理', (intent) => {
    const r = rig(0.7, [RIGHT], { world: JUMP_WORLD });
    r.toEdge();
    expect(r.go(intent, 449)).toMatchObject({ facing: 1, side: { stage: 'return', elapsedMs: 449 } });
    expect(r.step(intent, 1)).toMatchObject({ phase: 'grounded', facing: 1 });
    expect(r.step(intent, 10).phase).toBe(intent === RUN ? 'walking' : 'jump_prep');
  });
});

describe('T-7、T-8 立即中斷', () => {
  const all: typeof EVERY_STAGE = [...EVERY_STAGE, ['站立前 return', finalReturn]];

  it.each(all)('%s：hold、拖曳、平台消失、不能走都立即清除側面', (_name, make) => {
    const now = (intent: MotionIntent, extra: Extra) => {
      const r = make();
      const f = r.step(intent, 10, extra);
      expect('side' in f).toBe(false);
      return f;
    };
    expect(now(HOLD, {})).toMatchObject({ phase: 'grounded', vx: 0 });
    expect(now(WALK, { pointer: { kind: 'drag_start' } })).toMatchObject({ phase: 'dragging', events: ['DragStarted'] });
    expect(now(WALK, { world: { screen: SCREEN, platforms: [] } })).toMatchObject({ phase: 'falling', events: ['PlatformLost'] });
    for (const intent of [WALK, STOP, RUN]) expect(now(intent, { world: onDock(0, 0.05) })).toMatchObject({ phase: 'grounded', vx: 0 });
  });

  it.each(EXCEPT_RETURN)('%s：run 立即改為正面奔跑，jump_to 立即起跳', (_name, make) => {
    const running = make();
    const f = running.step(RUN, 10);
    expect(f.phase).toBe('walking');
    expect('side' in f).toBe(false);
    expect('side' in running.go(RUN, 500)).toBe(false);
    const jumped = make().step(JUMP, 10);
    expect(jumped).toMatchObject({ phase: 'jump_prep', events: ['JumpStarted'] });
    expect('side' in jumped).toBe(false);
  });
});

describe('T-9 尺寸或平台改變但仍可走', () => {
  it.each(EVERY_STAGE)('%s：位置修正到範圍內，階段延續', (name, make) => {
    const stage = name.split(' ')[1]!;
    for (const world of [onDock(0, 0.4), { screen: { ...SCREEN, widthPx: 500, catWidthPx: 50 }, platforms: [{ ...DOCK, x2Norm: 0.4 }] }]) {
      const f = make().step(WALK, 10, { world });
      expect(f.centerXNorm).toBeCloseTo(0.35, 3);
      // 移動中的貓被移到新邊界時照現有規則到邊；其餘延續
      if (stage !== 'stride') expect(f.side).toMatchObject({ stage, elapsedMs: 110 });
    }
    const wider = make().step(WALK, 10, { world: { screen: { ...SCREEN, widthPx: 1200 }, platforms: [DOCK] } });
    expect(wider.side).toMatchObject({ stage, elapsedMs: 110 });
  });
});

describe('T-10 途中關閉側走', () => {
  it.each(EVERY_STAGE)('%s：保留方向與速度改走現有方式，不補停頓', (name, make) => {
    const probe = make().step(WALK, 0);
    const dir = name.startsWith('進場') ? 1 : -1;
    const r = make();
    const f = r.step(WALK, 10, { sideWalk: false });
    expect('side' in f).toBe(false);
    expect(f).toMatchObject({ phase: 'walking', facing: dir });
    expect(f.vx * dir).toBeCloseTo(Math.min(Math.abs(probe.vx) + 0.002, 0.07), 12);
    expect(r.drawn).toHaveLength(1);
  });

  it('站立前的 return 直接站立', () => {
    expect(finalReturn().step(STOP, 10, { sideWalk: false })).toMatchObject({ phase: 'grounded', facing: 1 });
  });
});

describe('T-11 更新間隔', () => {
  const steps: Array<[string, readonly number[]]> = [
    ['1', [1]],
    ['16', [16]],
    ['33', [33]],
    ['混合', [7, 50, 16, 1, 33]],
  ];
  it.each(steps)('間隔 %s 毫秒：進場 1,500、折返 1,250，剩餘時間帶進移動', (_name, dts) => {
    const r = rig(0.9);
    let i = 0;
    const until = (stop: (f: ReturnType<typeof r.step>) => boolean) => {
      let total = 0;
      for (;;) {
        const dt = dts[i++ % dts.length]!;
        const f = r.step(WALK, dt);
        total += dt;
        if (stop(f)) return { f, total };
      }
    };
    const enter = until((f) => f.side!.stage === 'stride');
    expect(enter.total - enter.f.side!.elapsedMs).toBe(1500);
    const carried = enter.f.side!.elapsedMs / 1000;
    expect(enter.f.centerXNorm - 0.9).toBeCloseTo(0.1 * 2 * carried * carried, 12);
    const edge = until((f) => f.events.includes('WalkReachedEdge'));
    expect(edge.f.side).toEqual({ stage: 'return', elapsedMs: 0, speedCatsPerSec: 0 });
    const back = until((f) => f.side!.stage === 'stride');
    expect(back.total - back.f.side!.elapsedMs).toBe(1250);
  });
});
