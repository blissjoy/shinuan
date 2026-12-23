/**
 * #324 預審 N-5／N-7：stepMotion 入口防護與邊界分支單元測試（開發自測，不等於獨立 QA）。
 * 預期值出處：Kotlin DesktopBehaviorEngine.kt setScreen（:155-165，非有限或 <=0 保留前值）、
 * tick（:311-313，dt 夾至 [0, MAX_DT]）、onDragEnd（:250-255）、enterWalk 不可走退 hold（:506、:580-583）。
 */
import { describe, expect, it } from 'vitest';
import {
  canWalkOnPlatform,
  createMotionState,
  MAX_DT_MS,
  stepMotion,
  type MotionIntent,
  type MotionState,
  type MotionStepInput,
  type Platform,
  type ScreenBounds,
} from '../src/index';

const SCREEN: ScreenBounds = { widthPx: 1080, heightPx: 2400, catWidthPx: 340 };
const DOCK: Platform = { id: 'dock', kind: 'DOCK', x1Norm: 0, x2Norm: 1, yNorm: 0.95, enabled: true };
const WIDGET: Platform = { id: 'widget_top', kind: 'WIDGET', x1Norm: 0.05, x2Norm: 0.95, yNorm: 0.2, enabled: true };
const NARROW: Platform = { id: 'tile', kind: 'APP_TILE', x1Norm: 0.4, x2Norm: 0.45, yNorm: 0.5, enabled: true };
const rng = { next: () => 0.25 };

function input(over: Partial<MotionStepInput> & { screen?: ScreenBounds; platforms?: readonly Platform[] } = {}): MotionStepInput {
  const { screen, platforms, ...rest } = over;
  return {
    world: { screen: screen ?? SCREEN, platforms: platforms ?? [DOCK, WIDGET] },
    dtMs: 16,
    intent: { kind: 'hold' } as MotionIntent,
    rng,
    ...rest,
  };
}

function grounded(platformId: string, x: number, y: number): MotionState {
  return { ...createMotionState(x, y), phase: 'grounded', platformId, airStartFootYNorm: null, airSource: null, screen: SCREEN };
}

describe('N-5：world.screen 入口防護（比照 Kotlin setScreen :155-165）', () => {
  it.each([
    ['寬 NaN', { ...SCREEN, widthPx: Number.NaN }],
    ['高 0', { ...SCREEN, heightPx: 0 }],
    ['貓寬 -5', { ...SCREEN, catWidthPx: -5 }],
    ['寬 Infinity', { ...SCREEN, widthPx: Number.POSITIVE_INFINITY }],
  ])('%s：保留前次有效尺寸且不觸發重對齊', (_n, bad) => {
    const s0 = grounded('dock', 0.5, 0.95);
    const { state, output } = stepMotion(s0, input({ screen: bad }));
    expect(state.screen).toEqual(SCREEN);
    expect(output.events).toEqual([]);
    expect(state.platformId).toBe('dock');
  });

  it('有效的新尺寸仍被採用', () => {
    const next = { widthPx: 1440, heightPx: 3000, catWidthPx: 400 };
    expect(stepMotion(grounded('dock', 0.5, 0.95), input({ screen: next })).state.screen).toEqual(next);
  });
});

describe('N-7：dtMs 處理（Kotlin tick :311-313 夾至 [0, MAX_DT]；非有限視為 0）', () => {
  const falling = (): MotionState => ({ ...createMotionState(0.5, 0.3), screen: SCREEN });

  it('dtMs 超過 MAX_DT_MS 夾為 50', () => {
    const a = stepMotion(falling(), input({ dtMs: 1000 })).state;
    const b = stepMotion(falling(), input({ dtMs: MAX_DT_MS })).state;
    expect(a).toEqual(b);
    expect(a.footYNorm).toBeGreaterThan(0.3);
  });

  it('負數與 NaN 視為 0：狀態不前進', () => {
    const z = stepMotion(falling(), input({ dtMs: 0 })).state;
    expect(stepMotion(falling(), input({ dtMs: -20 })).state).toEqual(z);
    expect(stepMotion(falling(), input({ dtMs: Number.NaN })).state).toEqual(z);
    expect(z.footYNorm).toBe(0.3);
  });

  it('非整數 dtMs 直接使用：落下距離介於 16ms 與 17ms 之間', () => {
    const y = (ms: number): number => stepMotion(falling(), input({ dtMs: ms })).state.footYNorm;
    expect(y(16.5)).toBeGreaterThan(y(16));
    expect(y(16.5)).toBeLessThan(y(17));
  });
});

describe('N-7：意圖與拖曳分支', () => {
  it('jump_to 指定不合格 platformId：不做任何事（design.md §3.4）', () => {
    const s0 = grounded('dock', 0.5, 0.95);
    const { state, output } = stepMotion(s0, input({ dtMs: 0, intent: { kind: 'jump_to', platformId: 'nope' } }));
    expect(state).toEqual(s0);
    expect(output.events).toEqual([]);
  });

  it('DragEnded 的 fell:false：放開時已在 dock 線以下直接落地', () => {
    const s0: MotionState = { ...createMotionState(0.5, 0.97), phase: 'dragging', platformId: null, screen: SCREEN };
    const { state, output } = stepMotion(s0, input({ dtMs: 0, pointer: { kind: 'drag_end' } }));
    expect(output.events[0]).toEqual({ type: 'DragEnded', fell: false });
    expect(output.events.some((e) => e.type === 'Landed')).toBe(true);
    expect(state.phase).toBe('landing_squash');
    expect(state.platformId).toBe('dock');
  });

  it('DragEnded 的 fell:true：放開於空中進入 falling', () => {
    const s0: MotionState = { ...createMotionState(0.5, 0.3), phase: 'dragging', platformId: null, screen: SCREEN };
    const { state, output } = stepMotion(s0, input({ dtMs: 0, pointer: { kind: 'drag_end' } }));
    expect(output.events[0]).toEqual({ type: 'DragEnded', fell: true });
    expect(state.phase).toBe('falling');
  });

  it.each<MotionIntent['kind']>(['walk', 'run'])('不可走平台上 %s 意圖退為 grounded（Kotlin :506、:580-583）', (kind) => {
    expect(canWalkOnPlatform(NARROW, SCREEN)).toBe(false);
    const s0 = grounded('tile', 0.425, 0.5);
    const { state } = stepMotion(s0, input({ dtMs: 0, platforms: [DOCK, NARROW], intent: { kind } as MotionIntent }));
    expect(state.phase).toBe('grounded');
    expect(state.locomotion).toBe('none');
  });
});
