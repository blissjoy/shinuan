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

/** 模擬 logEvent(DEEPLINK_RESULT, {cmd, ok, data}) 後之 logcat 整行長度（JSON.stringify 已含跳脫；加保守前綴）。 */
function conservativeLineLength(data: unknown): number {
  const json = JSON.stringify({ cmd: 'read', ok: true, data });
  return LOGCAT_PREFIX_RESERVE + LOG_PREFIX.length + json.length;
}

function worstStageTiming() {
  let t = 1e7;
  const rec = createStageTimingRecorder({ now: () => t });
  const longKey = 'k'.repeat(300);
  const longCmd = 'c'.repeat(300);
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
function worstComposeEntry(): ReadComposeEntryLike {
  const nasty = '"\\'.repeat(300);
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

function worstPayload() {
  return buildReadPayload({
    stage: { coreAnimIndex: 99999, isSleeping: true },
    expression: { eyelidExprIndex: 99999, mouthExprIndex: 99999 },
    home: { coreAnimIndex: 99999, isSleeping: true, feedback: '睡覺中，先叫醒牠' },
    step: 'CONFIRM_PAIRING_LONG_STEP_NAME',
    composeCount: 99999,
    composeLast: worstComposeEntry(),
    pool: { layerCount: 99999, fetchMs: 99999999.99, decodeMs: 99999999.99, poolMs: 99999999.99 },
    stageTiming: worstStageTiming(),
    riveInstances: { created: 99999, disposed: 99999, failed: 99999, live: 99999 },
  });
}

describe('#186 D8 read payload 最壞長度', () => {
  it('整個 read data（最壞組合）JSON 長度不超過設計上限，且保守估計之 logcat 整行低於單行限制', () => {
    const data = worstPayload();
    const dataLen = JSON.stringify(data).length;
    const lineLen = conservativeLineLength(data);
    console.info(`#186 D8 read worst: data=${dataLen} (limit ${READ_DATA_MAX_CHARS}), conservative line=${lineLen} (limit ${LOGCAT_LINE_LIMIT})`);
    expect(dataLen).toBeLessThanOrEqual(READ_DATA_MAX_CHARS);
    expect(lineLen).toBeLessThan(LOGCAT_LINE_LIMIT);
    // 至少 5% 餘裕
    expect(lineLen).toBeLessThanOrEqual(Math.floor(LOGCAT_LINE_LIMIT * 0.95));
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
    expect(empty.coreAnimIndex).toBeNull();
    expect(empty.eyelidExprIndex).toBeNull();
  });
});
