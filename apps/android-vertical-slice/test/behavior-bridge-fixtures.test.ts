/**
 * #325 PR-2c 批 2c：懸浮窗橋接共用 fixture（`tests/fixtures/behavior-layer/bridge/`，契約 §6.3、設計稿 §10.1）。
 * 開發自測不等於獨立 QA 驗收。
 *
 * `side: "app"`：以 `behavior-bridge-handler.ts`＋真實 GameSession 執行。
 * `side: "client"`：供 Kotlin `BehaviorBridgeClient`（批 4）讀取；本檔另以下方 TS 參考實作檢查 fixture 自身一致。
 *
 * 客戶端步驟（依 `atUptimeMs` 依序；牆鐘＝`initial.clock.wallMs + atUptimeMs`）：
 * - `request`：呼叫端要送出的內容；客戶端補上 schemaVersion、sessionId、seq（從 1 起）、nowMs、時區。
 *   `sendResult: false` 代表 `send` 回傳 false。`expect.request` 為實際送出的完整 JSON。
 * - `reply`：App 回覆。`expect.applied`；丟棄時 `expect.dropped` 依序判定：`SCHEMA_VERSION`、`SESSION_MISMATCH`、
 *   `NOT_NEWER`（seq <= lastAppliedSeq）、`TIMED_OUT`（已逾時且不符遲到套用條件）、`SUPERSEDED`（未逾時但非最新 seq）。
 * - `timeoutCheck`：只做逾時判定、不送請求；`expect.timedOut` 為本次新逾時的 seq。
 * - `schedulerCheck`：降級中是否到了探測時間（`'probe'` 或 `null`）。
 * - `expect.mode`：該步之後的模式；`expect.simpleMode`：懸浮窗是否應走簡易模式。
 *
 * App 端步驟：`request`（完整請求 JSON）、`control`（注入狀況）、`repeat`（同一請求 seq +1、nowMs + everyMs 直到符合 `until`）。
 * `expect.replyFields` 為部分比對（物件取子集、陣列與純值精確相等）；`expect.state` 的 coins／mood 為相對該步之前的變化，
 * `saveWrites` 為該步寫入次數。`savedGameState.ref: "adopted-default"` 為測試內建的領養存檔，`patch` 深度合併。
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { KittenView } from '@shinuan/adoption-flow';
import { createInitialDailyLimits, createSeededRandom, requestDailyLitter } from '@shinuan/game-core';
import { describe, expect, it } from 'vitest';
import { BUILT_IN_DEFAULT_CONFIG } from '../../../packages/config-loader/src/defaults';
import { BUILT_IN_DEFAULT_PRESET_PARENTS } from '../../../packages/config-loader/src/defaults-preset-parents';
import { createGameSession, type GameSession } from '../src/game-session/game-session';
import { createSessionHost } from '../src/game-session/session-host';
import { createBehaviorBridgeHandler } from '../src/overlay/behavior-bridge-handler';
import { parseRequest } from '../src/overlay/behavior-bridge-protocol';
import { buildAdoptedGameState, type AsyncKeyValueStorage } from '../src/view-model/adoption-ux';

type Json = Record<string, unknown>;
interface Step {
  readonly atUptimeMs: number;
  readonly request?: Json;
  readonly sendResult?: boolean;
  readonly reply?: Json;
  readonly timeoutCheck?: boolean;
  readonly schedulerCheck?: boolean;
  readonly control?: 'bridgeThrowsOn' | 'bridgeThrowsOff' | 'lockForFutureSave';
  readonly repeat?: { readonly everyMs: number; readonly max: number; readonly until: Json };
  readonly expect?: Json;
}
interface Fixture {
  readonly schemaVersion: number;
  readonly layer: string;
  readonly side: 'app' | 'client';
  readonly name: string;
  readonly source: string;
  readonly initial: {
    readonly sessionId?: string;
    readonly clock: { readonly wallMs: number; readonly timezoneOffsetMinutes: number };
    readonly seed?: string;
    readonly savedGameState?: { readonly ref: string; readonly patch?: Json };
  };
  readonly steps: readonly Step[];
}

const DIR = join(__dirname, '..', '..', '..', 'tests', 'fixtures', 'behavior-layer', 'bridge');
const files = readdirSync(DIR).filter((f) => f.endsWith('.json')).sort();
const fixtures = files.map((file) => ({ file, raw: readFileSync(join(DIR, file), 'utf8') }));
const load = (side: Fixture['side']) =>
  fixtures.map((f) => JSON.parse(f.raw) as Fixture).filter((f) => f.side === side);

// ---------------------------------------------------------------------------
// App 端
// ---------------------------------------------------------------------------

const config = { ...BUILT_IN_DEFAULT_CONFIG, presetParents: BUILT_IN_DEFAULT_PRESET_PARENTS };

function makeKitten(nowTimestamp: number, timezoneOffsetMinutes: number): KittenView {
  const parent = (id: string) => {
    const p = BUILT_IN_DEFAULT_PRESET_PARENTS.parents.find((x) => x.parentId === id);
    if (p === undefined) throw new Error(id);
    return p;
  };
  const r = requestDailyLitter(
    config,
    { dailyLimits: createInitialDailyLimits(nowTimestamp, timezoneOffsetMinutes), activePendingLitter: null },
    {
      father: parent('sys-domestic-m-ginger-tabby'),
      mother: parent('sys-domestic-f-calico'),
      litterSeed: 'bridge-handler',
      nowTimestamp,
      timezoneOffsetMinutes,
    },
  );
  if (!r.ok) throw new Error(r.reason);
  const kitten = r.litter.kittens[0];
  if (kitten === undefined) throw new Error('no kitten');
  return { kitten } as unknown as KittenView;
}

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const merge = (base: unknown, patch: unknown): unknown => {
  if (!isObject(base) || !isObject(patch)) return patch;
  const out: Json = { ...base };
  for (const [k, v] of Object.entries(patch)) {
    if (!(k in base)) throw new Error(`patch 欄位不存在：${k}`);
    out[k] = merge(base[k], v);
  }
  return out;
};

function appHarness(fixture: Fixture) {
  const { wallMs, timezoneOffsetMinutes } = fixture.initial.clock;
  const sample = { wallMs, timezoneOffsetMinutes };
  if (fixture.initial.savedGameState?.ref !== 'adopted-default') throw new Error('未知的存檔參照');
  const kitten = makeKitten(wallMs, timezoneOffsetMinutes);
  const built = buildAdoptedGameState(config, { name: '小白', kitten }, sample);
  if (!built.ok) throw new Error(built.reason);
  const io = { sets: 0 };
  const store = new Map<string, string>();
  const kv: AsyncKeyValueStorage = {
    getItem: async (k) => store.get(k) ?? null,
    setItem: async (k, v) => {
      io.sets += 1;
      store.set(k, v);
    },
    removeItem: async (k) => {
      store.delete(k);
    },
  };
  const real = createGameSession({
    config,
    initialState: merge(built.state, fixture.initial.savedGameState.patch ?? {}) as typeof built.state,
    kitten,
    kv,
    rng: createSeededRandom(fixture.initial.seed ?? ''),
    initialSample: sample,
  });
  const fault = { throws: false };
  const session: GameSession = {
    ...real,
    runBridge: (affordances, job) => (fault.throws ? Promise.reject(new Error('fixture fault')) : real.runBridge(affordances, job)),
  };
  const host = createSessionHost();
  host.ensure('fixture', () => session);
  const handler = createBehaviorBridgeHandler({ host, log: () => undefined });
  return { handler, host, fault, io, pet: () => real.getEngine().getState().pet };
}

async function runApp(fixture: Fixture): Promise<void> {
  const h = appHarness(fixture);
  const replies: (string | null)[] = [];
  for (const [index, step] of fixture.steps.entries()) {
    const at = `${fixture.name} 第 ${index} 步`;
    if (step.control !== undefined) {
      if (step.control === 'lockForFutureSave') h.host.lockForFutureSave();
      else h.fault.throws = step.control === 'bridgeThrowsOn';
      replies.push(null);
      continue;
    }
    const before = { pet: h.pet(), sets: h.io.sets };
    const base = step.request as Json;
    let json = await h.handler.handle(JSON.stringify(base));
    if (step.repeat !== undefined) {
      const { everyMs, max, until } = step.repeat;
      const matches = () => Object.entries(until).every(([k, v]) => (JSON.parse(json ?? '{}') as Json)[k] === v);
      for (let i = 1; i < max && !matches(); i += 1) {
        json = await h.handler.handle(
          JSON.stringify({ ...base, seq: (base['seq'] as number) + i, nowMs: (base['nowMs'] as number) + i * everyMs }),
        );
      }
      expect(matches(), at).toBe(true);
    }
    replies.push(json);
    const want = step.expect ?? {};
    if (want['noReply'] === true) expect(json, at).toBeNull();
    else expect(json, at).not.toBeNull();
    if (typeof want['sameReplyAsStep'] === 'number') expect(json, at).toBe(replies[want['sameReplyAsStep']]);
    if (isObject(want['replyFields'])) expect(JSON.parse(json ?? 'null'), at).toMatchObject(want['replyFields']);
    if (typeof want['motionIntentNot'] === 'string') {
      expect((JSON.parse(json ?? '{}') as Json)['motionIntent'], at).not.toBe(want['motionIntentNot']);
    }
    const state = want['state'];
    if (!isObject(state)) continue;
    const pet = h.pet();
    const trend = (a: number, b: number) => (b > a ? 'increased' : b < a ? 'decreased' : 'unchanged');
    const actual: Json = {
      saveWrites: h.io.sets - before.sets,
      coins: trend(before.pet.coins, pet.coins),
      mood: trend(before.pet.needs.mood, pet.needs.mood),
      lastSimulatedAt: pet.lastSimulatedAt,
    };
    for (const [key, value] of Object.entries(state)) expect(actual[key], `${at} ${key}`).toBe(value);
  }
}

// ---------------------------------------------------------------------------
// 客戶端參考實作（設計稿 §2.3、§4；只供檢查 fixture，產品實作在 Kotlin）
// ---------------------------------------------------------------------------

const TIMEOUT_MS = 150;
const LATE_APPLY_MS = 1500;
const TIMEOUTS_TO_DEGRADE = 3;
const PROBE_MS = 2000;

function runClient(fixture: Fixture): void {
  const sessionId = fixture.initial.sessionId as string;
  const { wallMs, timezoneOffsetMinutes } = fixture.initial.clock;
  let latestSeq = 0;
  let lastAppliedSeq = 0;
  let lastStimulusSeq = 0;
  let lastSentAt = 0;
  let timeouts = 0;
  let degraded = false;
  let frozen = false;
  const sentAt = new Map<number, number>();
  const pending = new Set<number>();
  const timedOut = new Set<number>();

  const receive = (reply: Json, now: number): string | null => {
    if (reply['schemaVersion'] !== 1) {
      degraded = true;
      return 'SCHEMA_VERSION';
    }
    if (reply['sessionId'] !== sessionId) return 'SESSION_MISMATCH';
    const seq = reply['seq'] as number;
    if (seq <= lastAppliedSeq) return 'NOT_NEWER';
    if (timedOut.has(seq)) {
      if (seq !== lastStimulusSeq || now - (sentAt.get(seq) ?? 0) > LATE_APPLY_MS) return 'TIMED_OUT';
    } else if (seq !== latestSeq) {
      return 'SUPERSEDED';
    }
    lastAppliedSeq = seq;
    pending.delete(seq);
    timeouts = 0;
    degraded = false;
    frozen = reply['clockState'] === 'rollback_frozen';
    return null;
  };

  for (const [index, step] of fixture.steps.entries()) {
    const at = `${fixture.name} 第 ${index} 步`;
    const want = step.expect ?? {};
    const now = step.atUptimeMs;
    if (step.request !== undefined) {
      latestSeq += 1;
      const request = {
        schemaVersion: 1,
        sessionId,
        seq: latestSeq,
        nowMs: wallMs + now,
        timezoneOffsetMinutes,
        ...step.request,
      };
      expect(request, at).toEqual(want['request']);
      expect(parseRequest(JSON.stringify(request)).ok, at).toBe(true);
      lastSentAt = now;
      if (step.sendResult === false) {
        degraded = true;
      } else {
        sentAt.set(latestSeq, now);
        pending.add(latestSeq);
        if ((step.request['stimuli'] as unknown[]).length > 0) lastStimulusSeq = latestSeq;
      }
    } else if (step.reply !== undefined) {
      const reason = receive(step.reply, now);
      if ('applied' in want) expect(reason === null, at).toBe(want['applied']);
      if ('dropped' in want) expect(reason, at).toBe(want['dropped']);
    } else if (step.timeoutCheck === true) {
      const fresh = [...pending].filter((seq) => now - (sentAt.get(seq) ?? 0) >= TIMEOUT_MS);
      for (const seq of fresh) {
        pending.delete(seq);
        timedOut.add(seq);
        timeouts += 1;
      }
      if (timeouts >= TIMEOUTS_TO_DEGRADE) degraded = true;
      expect(fresh, at).toEqual(want['timedOut']);
    } else if (step.schedulerCheck === true) {
      expect(degraded && now - lastSentAt >= PROBE_MS ? 'probe' : null, at).toBe(want['due']);
    } else {
      throw new Error(`${at}：未知步驟`);
    }
    if ('mode' in want) expect(degraded ? 'DEGRADED' : 'NORMAL', at).toBe(want['mode']);
    if ('simpleMode' in want) expect(degraded || frozen, at).toBe(want['simpleMode']);
  }
}

// ---------------------------------------------------------------------------

describe('橋接 fixture 格式', () => {
  it.each(fixtures)('$file：LF、無 BOM、欄位齊全、時間不倒退', ({ file, raw }) => {
    expect(raw.startsWith('\uFEFF')).toBe(false);
    expect(raw).not.toContain('\r');
    const f = JSON.parse(raw) as Fixture;
    expect(f).toMatchObject({ schemaVersion: 1, layer: 'BRIDGE', name: file.replace(/\.json$/, '') });
    expect(['app', 'client']).toContain(f.side);
    expect(f.name.startsWith(`${f.side}-`)).toBe(true);
    expect(f.source.length).toBeGreaterThan(0);
    const times = f.steps.map((s) => s.atUptimeMs);
    expect(times).toEqual([...times].sort((a, b) => a - b));
  });
});

describe('App 端案例', () => {
  it.each(load('app'))('$name', runApp);
});

describe('客戶端案例（TS 參考實作）', () => {
  it.each(load('client'))('$name', runClient);
});
