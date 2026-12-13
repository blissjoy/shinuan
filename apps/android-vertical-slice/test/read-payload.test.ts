/**
 * #186／PR #189 D8：整個 deep link `read` payload 最壞長度測試（含 compose.last.runtimeWarnings／comparison）。
 * 不 import react-native、不 import compose-service，只用結構型別。
 */
import { describe, expect, it } from 'vitest';
import {
  MAX_READ_COMPARE_ITEMS,
  MAX_READ_WARNINGS,
  READ_DATA_MAX_CHARS,
  buildReadPayload,
  type ReadComposeEntryLike,
} from '../src/perf/read-payload';
import { STAGE_SEGMENTS, createStageTimingRecorder } from '../src/perf/stage-timing';

/** logcat 單行 payload 上限（LOGGER_ENTRY_MAX_PAYLOAD）。 */
const LOGCAT_LINE_LIMIT = 4068;
/** 保守估計：logcat 前綴（日期 時間 pid tid 等級 tag，實測約 60）取 120。 */
const LOGCAT_PREFIX_RESERVE = 120;
const LOG_PREFIX = '[ShinuanVS] DEEPLINK_RESULT ';

const utf8 = new TextEncoder();
/** UTF-8 bytes 長度（logcat 限制是 bytes，不是 JS 字元數）。 */
const byteLen = (s: string): number => utf8.encode(s).length;

/** 模擬 logEvent(DEEPLINK_RESULT, {cmd, ok, data}) 後之 logcat 整行 UTF-8 bytes（JSON.stringify 已含跳脫；加保守前綴）。 */
function conservativeLineBytes(data: unknown): number {
  const json = JSON.stringify({ cmd: 'read', ok: true, data });
  return LOGCAT_PREFIX_RESERVE + byteLen(LOG_PREFIX) + byteLen(json);
}

/** 最壞字串樣式：跳脫最多的 ASCII、CJK（3 bytes/字）、emoji（4 bytes/字）、奇數前綴使截斷點落在 surrogate pair 中間。 */
const PATTERNS: Record<string, string> = {
  ascii_escape: '"\\'.repeat(300),
  cjk: '貓'.repeat(300),
  emoji: '😀'.repeat(300),
  emoji_odd: 'a' + '😀'.repeat(300),
  control: '\u0001'.repeat(300), // JSON 跳脫為 \u0001（6 bytes/字）
};

function worstStageTiming(unit: string) {
  let t = 1e7;
  const rec = createStageTimingRecorder({ now: () => t });
  const longKey = unit;
  const longCmd = unit;
  for (let i = 0; i < 45; i += 1) {
    rec.beginStage(`${longKey}-${i}`);
    for (const s of STAGE_SEGMENTS) for (let n = 0; n < 3; n += 1) rec.record(s, 99999999.99);
    for (let n = 0; n < 500; n += 1) {
      rec.recordDeepLink(longCmd, n % 2 === 0, 99999999.99);
      t += 1;
    }
    rec.endStage('ready');
  }
  rec.beginStage(longKey);
  for (let n = 0; n < 500; n += 1) rec.recordDeepLink(longCmd, true, 99999999.99);
  return rec.snapshotCompact();
}

/** 最壞 compose 紀錄：大量警告、超長字串、含引號與反斜線（跳脫最多）、requested 為大型物件。 */
function worstComposeEntry(nasty: string): ReadComposeEntryLike {
  const warnings = Array.from({ length: 200 }, () => ({
    code: nasty,
    field: nasty,
    requested: { deep: nasty, list: Array.from({ length: 100 }, () => nasty) },
    fallback: nasty,
    message: nasty,
  }));
  const cmp = Array.from({ length: 200 }, () => nasty);
  return {
    kittenId: nasty,
    purpose: nasty,
    composeMs: 99999999.99,
    snapshotOrEncodeMs: 99999999.99,
    runtimeWarnings: warnings,
    comparison: { equal: false, runtimeOnly: cmp, fixtureOnly: cmp },
  };
}

function worstPayload(unit: string = PATTERNS.ascii_escape!) {
  return buildReadPayload({
    stage: { coreAnimIndex: 99999, isSleeping: true },
    expression: { eyelidExprIndex: 99999, mouthExprIndex: 99999 },
    // home.feedback 為 App 內固定短字串（home-actions 常數），不經截斷；以 40 字 CJK＋emoji 之保守上界代入
    home: { coreAnimIndex: 99999, isSleeping: true, feedback: '睡覺中，先叫醒牠😴'.repeat(4) },
    step: 'CONFIRM_PAIRING_LONG_STEP_NAME', // 狀態機列舉，ASCII 固定
    composeCount: 99999,
    cardsDone: 99999, // D21
    cardsShown: 99999, // #194
    composeLast: worstComposeEntry(unit),
    pool: { layerCount: 99999, fetchMs: 99999999.99, decodeMs: 99999999.99, poolMs: 99999999.99 },
    stageTiming: worstStageTiming(unit),
    riveInstances: { created: 99999, disposed: 99999, failed: 99999, live: 99999 },
    // #212 PR-3：R1 區段最壞值（皆為數字、布林與固定列舉）
    r1: {
      sessionLoad: 'new-player',
      sessionSaveCount: 99999,
      sessionSaveLastMs: 99999999.99,
      clockSampleLastMs: 99999999.99,
      litterLastMs: 99999999.99,
    },
  });
}

describe('#186 D8 read payload 最壞長度（UTF-8 bytes）', () => {
  it.each(Object.keys(PATTERNS))('完整 logcat 行 UTF-8 bytes（最壞組合：%s）低於單行限制並留 ≥5%% 餘裕', (name) => {
    const data = worstPayload(PATTERNS[name]!);
    const json = JSON.stringify(data);
    const lineBytes = conservativeLineBytes(data);
    console.info(`#186 R2 read worst [${name}]: dataChars=${json.length}, dataBytes=${byteLen(json)}, lineBytes=${lineBytes} (limit ${LOGCAT_LINE_LIMIT})`);
    // 無孤立 surrogate（JSON.stringify 會跳脫成 \udXXX，使 bytes 膨脹）
    expect(json).not.toMatch(/\\ud[89a-f][0-9a-f]{2}/i);
    expect(lineBytes).toBeLessThan(LOGCAT_LINE_LIMIT);
    expect(lineBytes).toBeLessThanOrEqual(Math.floor(LOGCAT_LINE_LIMIT * 0.95));
  });

  it('ASCII 一般長字串：data 字元數不超過 READ_DATA_MAX_CHARS', () => {
    expect(JSON.stringify(worstPayload('x'.repeat(300))).length).toBeLessThanOrEqual(READ_DATA_MAX_CHARS);
  });

  it('compose.last 的 runtimeWarnings／comparison 受筆數上限並記錄捨棄數', () => {
    const data = worstPayload() as { compose: { count: number; last: Record<string, any> } };
    const last = data.compose.last;
    expect(last.runtimeWarnings).toHaveLength(MAX_READ_WARNINGS);
    expect(last.runtimeWarningsDropped).toBe(200 - MAX_READ_WARNINGS);
    expect(last.comparison.runtimeOnly).toHaveLength(MAX_READ_COMPARE_ITEMS);
    expect(last.comparison.fixtureOnlyDropped).toBe(200 - MAX_READ_COMPARE_ITEMS);
    // verify-s21 使用欄位保留
    expect(data.compose.count).toBe(99999);
    expect(last.composeMs).toBe(99999999.99);
  });

  it('一般情況（無警告）形狀與舊版相同，無 *Dropped 欄位；null 保持 null', () => {
    const entry: ReadComposeEntryLike = {
      kittenId: 'kitten-1',
      purpose: 'stage',
      composeMs: 123.4,
      snapshotOrEncodeMs: 56.7,
      runtimeWarnings: [{ code: 'variant_fallback', field: 'coatPattern', requested: 'x', fallback: 'solid', message: 'm' }],
      comparison: { equal: true, runtimeOnly: [], fixtureOnly: [] },
    };
    const base = {
      stage: { coreAnimIndex: 3, isSleeping: true },
      expression: { eyelidExprIndex: 1, mouthExprIndex: 2 },
      home: null,
      step: 'VIEW_KITTEN',
      composeCount: 1,
      pool: null,
      stageTiming: null,
      riveInstances: { created: 1, disposed: 0, failed: 0, live: 1 },
    };
    const d = buildReadPayload({ ...base, composeLast: entry }) as { compose: { last: unknown } };
    expect(d.compose.last).toEqual(entry);
    const empty = buildReadPayload({ ...base, stage: null, expression: null, composeLast: null }) as Record<string, any>;
    expect(empty.compose.last).toBeNull();
    expect(empty.compose.cardsDone).toBe(0); // D21：缺省為 0
    expect((buildReadPayload({ ...base, composeLast: null, cardsDone: 3 }) as Record<string, any>).compose.cardsDone).toBe(3);
    expect(empty.compose.cardsShown).toBe(0); // #194：缺省為 0
    expect((buildReadPayload({ ...base, composeLast: null, cardsShown: 4 }) as Record<string, any>).compose.cardsShown).toBe(4);
    expect(empty.coreAnimIndex).toBeNull();
    expect(empty.eyelidExprIndex).toBeNull();
  });
});
