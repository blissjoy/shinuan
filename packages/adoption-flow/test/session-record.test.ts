/** R1 紀錄格式：序列化／解析、損壞紀錄、testMode 與 testToolsAllowed、位元組固定排序（#212 PR-2；AC-9f）。 */
import { beforeAll, describe, expect, it } from 'vitest';
import type { ValidatedGameConfig } from '../../contracts/src/index';
import { generateLitterFromParents } from '../../game-core/src/index';
import {
  ADOPTION_SESSION_STORAGE_KEY,
  createSessionRecord,
  parseSessionRecord,
  restoreSessionRecord,
  serializeSessionRecord,
  type AdoptionSessionRecordV1,
  type ClockSample,
} from '../src/index';
import { loadGeneticsConfig } from '../src/node/generate';

const HEAVY_TIMEOUT = 120_000;
/** 2026-12-12T04:00:00Z（台北 12:00）。 */
const T0 = 1_797_048_000_000;
const E0 = 5_000_000;

function clock(wallMs: number, elapsedMs: number, bootId: string | null = 'boot-1', tz = 480): ClockSample {
  return { wallMs, timezoneOffsetMinutes: tz, monotonic: { bootId, elapsedMs } };
}

const ALLOWED = { testToolsAllowed: true } as const;

function parseOk(text: string, testToolsAllowed = true): AdoptionSessionRecordV1 {
  const result = parseSessionRecord(text, { testToolsAllowed });
  if (!result.ok) throw new Error(`parse failed: ${result.reason} ${JSON.stringify(result.issues)}`);
  return result.record;
}

describe('R1 紀錄：建立與序列化', () => {
  it('存放 key 固定為 shinuan.vslice.adoptionSession.v1', () => {
    expect(ADOPTION_SESSION_STORAGE_KEY).toBe('shinuan.vslice.adoptionSession.v1');
  });

  it('新紀錄：schemaVersion 1、當日 0 胎、無待領養胎、錨點為本次樣本、testMode 預設 false', () => {
    const record = createSessionRecord(clock(T0, E0));
    expect(record.schemaVersion).toBe(1);
    expect(record.dailyLimits.localDate).toBe('2026-12-12');
    expect(record.dailyLimits.littersGeneratedToday ?? 0).toBe(0);
    expect(record.activePendingLitter).toBeNull();
    expect(record.clockAnchor).toEqual({ bootId: 'boot-1', elapsedMs: E0, wallMs: T0 });
    expect(record.testMode).toBe(false);
  });

  it('單調時鐘不可用（monotonic: null）時錨點為 null', () => {
    expect(createSessionRecord({ wallMs: T0, timezoneOffsetMinutes: 480, monotonic: null }).clockAnchor).toBeNull();
  });

  it('位元組固定排序：同一紀錄（不論鍵的建立順序）序列化結果逐位元組相同，鍵依字母排序', () => {
    const record = createSessionRecord(clock(T0, E0));
    const reordered = {
      testMode: record.testMode,
      clockAnchor: record.clockAnchor,
      activePendingLitter: record.activePendingLitter,
      dailyLimits: record.dailyLimits,
      schemaVersion: record.schemaVersion,
    } as AdoptionSessionRecordV1;
    const text = serializeSessionRecord(record);
    expect(serializeSessionRecord(reordered)).toBe(text);
    expect(serializeSessionRecord(record)).toBe(text);
    const order = ['"activePendingLitter"', '"clockAnchor"', '"dailyLimits"', '"schemaVersion"', '"testMode"'].map((k) =>
      text.indexOf(k),
    );
    expect(order.every((pos) => pos >= 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  it('序列化 → 解析 → 再序列化：逐位元組相同', () => {
    const text = serializeSessionRecord(createSessionRecord(clock(T0, E0)));
    expect(serializeSessionRecord(parseOk(text))).toBe(text);
  });

  it('解析只保留已知欄位（多餘鍵被丟棄）', () => {
    const raw = JSON.parse(serializeSessionRecord(createSessionRecord(clock(T0, E0)))) as Record<string, unknown>;
    raw['extra'] = 'ignored';
    const record = parseOk(JSON.stringify(raw));
    expect(Object.keys(record).sort()).toEqual(['activePendingLitter', 'clockAnchor', 'dailyLimits', 'schemaVersion', 'testMode']);
  });
});

describe('R1 紀錄：損壞紀錄（不丟例外，回傳明確失敗）', () => {
  const valid = (): Record<string, unknown> =>
    JSON.parse(serializeSessionRecord(createSessionRecord(clock(T0, E0)))) as Record<string, unknown>;

  it('JSON 損壞 → MALFORMED_JSON', () => {
    for (const text of ['', '{', 'not json', '{"schemaVersion":1,']) {
      const result = parseSessionRecord(text, ALLOWED);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe('MALFORMED_JSON');
    }
  });

  it('版本不符或缺版本 → UNSUPPORTED_SCHEMA_VERSION', () => {
    for (const version of [2, 0, '1', undefined]) {
      const raw = valid();
      raw['schemaVersion'] = version;
      const result = parseSessionRecord(JSON.stringify(raw), ALLOWED);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe('UNSUPPORTED_SCHEMA_VERSION');
    }
  });

  it('根不是物件 → INVALID_RECORD', () => {
    for (const text of ['null', '[]', '1', '"x"']) {
      const result = parseSessionRecord(text, ALLOWED);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.reason).toBe('INVALID_RECORD');
    }
  });

  const cases: Array<[string, (raw: Record<string, unknown>) => void, string]> = [
    ['dailyLimits 不是物件', (r) => (r['dailyLimits'] = null), '$.dailyLimits'],
    ['localDate 格式錯誤', (r) => ((r['dailyLimits'] as Record<string, unknown>)['localDate'] = '2026/12/12'), '$.dailyLimits.localDate'],
    ['littersGeneratedToday 為負數', (r) => ((r['dailyLimits'] as Record<string, unknown>)['littersGeneratedToday'] = -1), '$.dailyLimits.littersGeneratedToday'],
    ['lastLitterGeneratedAt 非數字', (r) => ((r['dailyLimits'] as Record<string, unknown>)['lastLitterGeneratedAt'] = 'x'), '$.dailyLimits.lastLitterGeneratedAt'],
    ['testMode 非布林', (r) => (r['testMode'] = 'yes'), '$.testMode'],
    ['clockAnchor.elapsedMs 非數字', (r) => (r['clockAnchor'] = { bootId: 'b', elapsedMs: 'x', wallMs: T0 }), '$.clockAnchor.elapsedMs'],
    ['clockAnchor 為陣列', (r) => (r['clockAnchor'] = []), '$.clockAnchor'],
    ['activePendingLitter 缺 seed 與胎數', (r) => (r['activePendingLitter'] = { fatherParentId: 'f', motherParentId: 'm', litterSize: 2, kittens: [] }), '$.activePendingLitter'],
  ];
  for (const [label, mutate, pathPrefix] of cases) {
    it(`${label} → INVALID_RECORD（問題路徑以 ${pathPrefix} 開頭）`, () => {
      const raw = valid();
      mutate(raw);
      const result = parseSessionRecord(JSON.stringify(raw), ALLOWED);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason).toBe('INVALID_RECORD');
        expect(result.issues.some((issue) => issue.path.startsWith(pathPrefix))).toBe(true);
      }
    });
  }
});

describe('R1 紀錄：testMode 與 testToolsAllowed（Q21 改 B；§5.8 雙重防護）', () => {
  const withTestMode = (): string => serializeSessionRecord(createSessionRecord(clock(T0, E0), true));

  it('AC-9f：testMode=true 且 testToolsAllowed=true，序列化後重載仍為 true', () => {
    expect(parseOk(withTestMode(), true).testMode).toBe(true);
  });

  it('testToolsAllowed=false 時載入的 testMode=true 一律視為 false', () => {
    expect(parseOk(withTestMode(), false).testMode).toBe(false);
  });

  it('restoreSessionRecord：testToolsAllowed=false 時 testMode 一律為 false', () => {
    const record = createSessionRecord(clock(T0, E0), true);
    expect(restoreSessionRecord(record, clock(T0 + 1000, E0 + 1000), false).testMode).toBe(false);
    expect(restoreSessionRecord(record, clock(T0 + 1000, E0 + 1000), true).testMode).toBe(true);
  });
});

describe('R1 紀錄：啟動時錨點校正（設計草案 §5.5）', () => {
  const record = createSessionRecord(clock(T0, E0));

  it('沒有紀錄 → 建立新紀錄', () => {
    expect(restoreSessionRecord(null, clock(T0, E0), true)).toEqual(record);
  });

  it('同一次開機的 App 重啟（含 App 關閉期間調快）沿用舊錨點', () => {
    expect(restoreSessionRecord(record, clock(T0 + 60_000, E0 + 60_000), true).clockAnchor).toEqual(record.clockAnchor);
    expect(restoreSessionRecord(record, clock(T0 + 86_400_000, E0 + 60_000), true).clockAnchor).toEqual(record.clockAnchor);
  });

  it('重新開機（bootId 不同或單調時鐘倒退）→ 以本次樣本重新錨定', () => {
    expect(restoreSessionRecord(record, clock(T0 + 60_000, 1_000, 'boot-2'), true).clockAnchor).toEqual({
      bootId: 'boot-2',
      elapsedMs: 1_000,
      wallMs: T0 + 60_000,
    });
    expect(restoreSessionRecord(record, clock(T0 + 60_000, 1_000, null), true).clockAnchor).toEqual({
      bootId: null,
      elapsedMs: 1_000,
      wallMs: T0 + 60_000,
    });
  });

  it('舊紀錄沒有錨點 → 以本次樣本錨定；平台取不到單調時鐘 → 沿用舊錨點', () => {
    const noAnchor = { ...record, clockAnchor: null };
    expect(restoreSessionRecord(noAnchor, clock(T0, E0), true).clockAnchor).toEqual(record.clockAnchor);
    expect(restoreSessionRecord(record, { wallMs: T0, timezoneOffsetMinutes: 480, monotonic: null }, true).clockAnchor).toEqual(
      record.clockAnchor,
    );
  });
});

describe('R1 紀錄：真實一胎 round-trip', () => {
  let config: ValidatedGameConfig;
  beforeAll(async () => {
    config = await loadGeneticsConfig();
  }, HEAVY_TIMEOUT);

  it(
    '含 Game Core 產生之待領養胎：序列化 → 解析逐欄相同、再序列化逐位元組相同',
    () => {
      const parents = config.presetParents?.parents ?? [];
      const father = parents.find((p) => p.gender === 'male');
      const mother = parents.find((p) => p.gender === 'female');
      if (father === undefined || mother === undefined) throw new Error('preset parents missing');
      const litter = generateLitterFromParents(config, { father, mother, litterSeed: 'record-roundtrip-seed' });
      const record: AdoptionSessionRecordV1 = { ...createSessionRecord(clock(T0, E0)), activePendingLitter: litter };
      const text = serializeSessionRecord(record);
      const parsed = parseOk(text);
      expect(parsed.activePendingLitter).toEqual(JSON.parse(JSON.stringify(litter)));
      expect(serializeSessionRecord(parsed)).toBe(text);
    },
    HEAVY_TIMEOUT,
  );
});
