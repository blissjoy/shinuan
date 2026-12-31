/**
 * #325 PR-2c 批 2b：橋接訊息格式。開發自測不等於獨立 QA 驗收。
 */
import { describe, expect, it } from 'vitest';
import { parseRequest, serializeReply, type BehaviorReply } from '../src/overlay/behavior-bridge-protocol';

const valid = () => ({
  schemaVersion: 1,
  sessionId: 'overlay:1',
  seq: 1,
  nowMs: 1_800_000_000_000,
  timezoneOffsetMinutes: 480,
  reason: 'tick',
  stimuli: [] as unknown[],
  motion: { phase: 'grounded', platformId: null as unknown },
  affordances: { canWalk: true, canJump: false, onPlatform: true },
});
const parse = (v: unknown) => parseRequest(JSON.stringify(v));

describe('parseRequest', () => {
  it('合法請求原樣解析', () => {
    const v = {
      ...valid(),
      stimuli: [{ kind: 'touch', region: 'head' }, { kind: 'double_tap' }, { kind: 'landed', dropHeightRatio: -0.2 }],
      motion: { phase: 'jump_air', platformId: 'p1' },
    };
    expect(parse(v)).toEqual({ ok: true, request: v });
  });

  it.each([true, false])('落地可帶選填的 afterDrag（%s）', (afterDrag) => {
    const v = { ...valid(), stimuli: [{ kind: 'landed', dropHeightRatio: 0.1, afterDrag }] };
    expect(parse(v)).toEqual({ ok: true, request: v });
  });

  it('桌面目的地、到達回報、觸碰與前景狀態都是選填', () => {
    const v = {
      ...valid(),
      stimuli: [{ kind: 'destination', reached: true }, { kind: 'destination', reached: false }],
      affordances: { ...valid().affordances, destinations: ['favorite'] },
      touching: false,
      appForeground: true,
    };
    expect(parse(v)).toEqual({ ok: true, request: v });
  });

  it('目的地只留桌面有的 favorite', () => {
    const r = parse({ ...valid(), affordances: { ...valid().affordances, destinations: ['ball', 'favorite', 'bowl'] } });
    expect(r).toMatchObject({ ok: true, request: { affordances: { destinations: ['favorite'] } } });
  });

  it('忽略未知欄位（含巢狀）', () => {
    const v = valid();
    const r = parse({
      ...v,
      extra: 1,
      stimuli: [{ kind: 'touch', region: 'tail', force: 9 }],
      motion: { ...v.motion, x: 3 },
      affordances: { ...v.affordances, canFly: true },
    });
    expect(r).toEqual({ ok: true, request: { ...v, stimuli: [{ kind: 'touch', region: 'tail' }] } });
  });

  it('缺少任一必要欄位即拒絕', () => {
    for (const key of Object.keys(valid())) {
      const v: Record<string, unknown> = valid();
      delete v[key];
      expect(parse(v), key).toMatchObject({ ok: false, kind: 'INVALID_FIELD' });
    }
  });

  it('非 JSON、非物件、版本不符分別回報', () => {
    expect(parseRequest('{')).toMatchObject({ ok: false, kind: 'INVALID_JSON' });
    expect(parse(null)).toMatchObject({ ok: false, kind: 'INVALID_FIELD' });
    expect(parse([])).toMatchObject({ ok: false, kind: 'INVALID_FIELD' });
    expect(parse({ ...valid(), schemaVersion: 2 })).toMatchObject({ ok: false, kind: 'UNSUPPORTED_VERSION' });
  });

  it.each([
    ['sessionId', { sessionId: '' }],
    ['seq', { seq: 0 }],
    ['seq', { seq: 1.5 }],
    ['nowMs', { nowMs: '1' }],
    ['timezoneOffsetMinutes', { timezoneOffsetMinutes: 480.5 }],
    ['timezoneOffsetMinutes', { timezoneOffsetMinutes: 1441 }],
    ['reason', { reason: 'toString' }],
    ['stimuli', { stimuli: [{ kind: 'touch', region: 'belly' }] }],
    ['stimuli', { stimuli: [{ kind: 'feed' }] }],
    ['stimuli', { stimuli: [{ kind: 'landed', dropHeightRatio: null }] }],
    ['stimuli', { stimuli: [{ kind: 'landed', dropHeightRatio: 0, afterDrag: 1 }] }],
    ['stimuli', { stimuli: [{ kind: 'landed', dropHeightRatio: 0, afterDrag: null }] }],
    ['stimuli', { stimuli: [{ kind: 'destination' }] }],
    ['affordances.destinations', { affordances: { canWalk: true, canJump: false, onPlatform: true, destinations: 'favorite' } }],
    ['touching', { touching: 1 }],
    ['appForeground', { appForeground: 'no' }],
    ['motion.phase', { motion: { phase: 'flying', platformId: null } }],
    ['motion.platformId', { motion: { phase: 'grounded' } }],
    ['affordances', { affordances: { canWalk: 1, canJump: false, onPlatform: false } }],
  ])('不合法的 %s 拒絕（%j）', (detail, patch) => {
    expect(parse({ ...valid(), ...patch })).toEqual({ ok: false, kind: 'INVALID_FIELD', detail });
  });
});

describe('serializeReply', () => {
  it('可還原；沒有 riveFollowUp 時不輸出該欄位', () => {
    const reply: BehaviorReply = {
      schemaVersion: 1,
      sessionId: 'overlay:1',
      seq: 3,
      clockState: 'ok',
      decision: { animationId: 'idle', tailState: 'neutral', iconIds: [], soundId: null, durationMs: 0 },
      isHealthCritical: false,
      startedAt: 10,
      endsAt: null,
      changed: false,
      motionIntent: 'hold',
      rive: { coreAnimIndex: 0, localMotionIndex: 0, isSleeping: false, tailStateIndex: 0, eyelidExprIndex: 0, mouthExprIndex: 0 },
    };
    expect(JSON.parse(serializeReply(reply))).toEqual(reply);
    expect(serializeReply(reply)).not.toContain('riveFollowUp');
  });
});
