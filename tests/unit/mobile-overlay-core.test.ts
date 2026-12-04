/**
 * SHINUAN-B3-01a / TC-B3-02：@shinuan/mobile-overlay-core 單元測試
 * 規格：docs/specs/PHASE-B-NATIVE-BRIDGE-UI-CONTRACT.md §1.2、§1.3、§5
 */
import { describe, expect, it } from 'vitest';
import {
  CAT_SCALE_PRESET_RATIOS,
  NARROW_TILE_MIN_WIDTH_RATIO,
  PERCH_JUMP_PREP_PARAMS,
  PERCH_LAND_SQUASH_PARAMS,
  canWalkOnPlatform,
  createDefaultPerchGridConfig,
  createPhaseBOverlayMockEvent,
  findOneWayLandingPlatform,
  handlePhaseBOverlayMockEvent,
  invokeWithOverlayDeadline,
  classifyOverlayElapsed,
  isValidOverlayEventId,
  parseVirtualPerchGridConfig,
  shouldTriggerHighDrop,
  type DesktopPerchPlatform,
  type OverlayMockDiagnosticRecord,
  type PerchGridPresetId,
} from '../../packages/mobile-overlay-core/src/index';

const UUID_A = '123e4567-e89b-42d3-a456-426614174000';
const UUID_B = '9B2F6C1E-7A3D-4E5F-8A9B-0C1D2E3F4A5B';
const W = 1000;
const H = 2000;

function validObj(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(createDefaultPerchGridConfig('5x6'))) as Record<string, unknown>;
}
function platformsOf(o: Record<string, unknown>): Record<string, unknown>[] {
  return o['platforms'] as Record<string, unknown>[];
}
function expectFallback(input: unknown, reason?: string): void {
  const r = parseVirtualPerchGridConfig(input);
  expect(r.ok).toBe(false);
  expect(r.config.presetId).toBe('4x6');
  expect(r.config).toEqual(createDefaultPerchGridConfig('4x6'));
  if (reason !== undefined) expect(r.fallback?.reason).toBe(reason);
}

describe('TC-B3-02 常數與內建格線', () => {
  it('鎖定常數', () => {
    expect(CAT_SCALE_PRESET_RATIOS).toEqual({ small: 0.22, standard: 0.28, large: 0.34 });
    expect(PERCH_JUMP_PREP_PARAMS).toEqual({ durationMs: 130, scaleX: 1.18, scaleY: 0.8 });
    expect(PERCH_LAND_SQUASH_PARAMS).toEqual({ scaleX: 1.2, scaleY: 0.8 });
    expect(NARROW_TILE_MIN_WIDTH_RATIO).toBe(1.35);
  });

  it.each([
    ['4x5', 4, 5],
    ['4x6', 4, 6],
    ['5x6', 5, 6],
  ] as const)('預設格線 %s 合法、含 dock 保底、無 App 名稱', (id, cols, rows) => {
    const cfg = createDefaultPerchGridConfig(id as PerchGridPresetId);
    expect(cfg.presetId).toBe(id);
    expect(cfg.platforms.filter((p) => p.kind === 'app_tile')).toHaveLength(cols * rows);
    expect(cfg.platforms.some((p) => p.kind === 'dock' && p.enabled)).toBe(true);
    expect(cfg.platforms.some((p) => p.kind === 'widget')).toBe(true);
    expect(new Set(cfg.platforms.map((p) => p.id)).size).toBe(cfg.platforms.length);
    for (const p of cfg.platforms) {
      expect(p.x1Norm).toBeGreaterThanOrEqual(0);
      expect(p.x1Norm).toBeLessThan(p.x2Norm);
      expect(p.x2Norm).toBeLessThanOrEqual(1);
      expect(p.yNorm).toBeGreaterThan(0);
      expect(p.yNorm).toBeLessThanOrEqual(1);
    }
    expect(Object.keys(cfg.platforms[0]!).sort()).toEqual(['enabled', 'id', 'kind', 'x1Norm', 'x2Norm', 'yNorm']);
    // 預設格線可通過自身 Schema 驗證，且 JSON 與物件輸入皆成功
    expect(parseVirtualPerchGridConfig(cfg).ok).toBe(true);
    const viaJson = parseVirtualPerchGridConfig(JSON.stringify(cfg));
    expect(viaJson.ok).toBe(true);
    expect(viaJson.config).toEqual(cfg);
  });

  it('合法自訂 5x6 設定不回退', () => {
    const r = parseVirtualPerchGridConfig(validObj());
    expect(r.ok).toBe(true);
    expect(r.config.presetId).toBe('5x6');
  });
});

describe('TC-B3-02 Fail-Closed 全部異常輸入回退 4x6', () => {
  it('JSON 損毀', () => expectFallback('{not json', 'json_syntax_error'));
  it.each([[null], [[]], [42], [true], ['"str"'], ['[]'], ['null']] as const)('根節點非純物件 %j', (v) => {
    expectFallback(v, 'root_not_plain_object');
  });
  it('錯 schemaVersion', () => {
    for (const v of [2, 0, '1', undefined, null]) {
      const o = validObj();
      o['schemaVersion'] = v;
      expectFallback(o, 'schema_version_invalid');
    }
  });
  it('未知 presetId', () => {
    for (const v of ['3x3', '', 5, undefined]) {
      const o = validObj();
      o['presetId'] = v;
      expectFallback(o, 'preset_id_invalid');
    }
  });
  it('未知 catScalePreset', () => {
    for (const v of ['huge', '', 0.28, undefined]) {
      const o = validObj();
      o['catScalePreset'] = v;
      expectFallback(o, 'cat_scale_preset_invalid');
    }
  });
  it('非法 updatedAt', () => {
    for (const v of [-1, Number.NaN, Number.POSITIVE_INFINITY, '1', undefined, null]) {
      const o = validObj();
      o['updatedAt'] = v;
      expectFallback(o, 'updated_at_invalid');
    }
    const ok = validObj();
    ok['updatedAt'] = 0;
    expect(parseVirtualPerchGridConfig(ok).ok).toBe(true);
  });
  it('非陣列 platforms', () => {
    for (const v of [{}, 'x', null, undefined, 1]) {
      const o = validObj();
      o['platforms'] = v;
      expectFallback(o, 'platforms_not_array');
    }
  });
  it('平台項目非物件', () => {
    const o = validObj();
    platformsOf(o)[0] = null as unknown as Record<string, unknown>;
    expectFallback(o, 'platform_not_plain_object');
  });
  it('空白／非字串／重複 id', () => {
    for (const v of ['', '   ', 5, undefined]) {
      const o = validObj();
      platformsOf(o)[1]!['id'] = v;
      expectFallback(o, 'platform_id_invalid');
    }
    const dup = validObj();
    platformsOf(dup)[2]!['id'] = platformsOf(dup)[1]!['id'];
    expectFallback(dup, 'platform_id_duplicate');
  });
  it('未知 kind', () => {
    for (const v of ['button', '', 1, undefined]) {
      const o = validObj();
      platformsOf(o)[1]!['kind'] = v;
      expectFallback(o, 'platform_kind_invalid');
    }
  });
  it('非 boolean enabled', () => {
    for (const v of ['true', 1, 0, null, undefined]) {
      const o = validObj();
      platformsOf(o)[1]!['enabled'] = v;
      expectFallback(o, 'platform_enabled_invalid');
    }
  });
  it('非有限座標', () => {
    for (const key of ['x1Norm', 'x2Norm', 'yNorm']) {
      for (const v of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, '0.5', undefined, null]) {
        const o = validObj();
        platformsOf(o)[1]![key] = v;
        expectFallback(o, 'platform_coord_not_finite');
      }
    }
  });
  it('x 區間違規（x1>=x2、x1<0、x2>1）', () => {
    const cases: [number, number][] = [
      [0.5, 0.5],
      [0.6, 0.4],
      [-0.1, 0.5],
      [0.5, 1.01],
    ];
    for (const [x1, x2] of cases) {
      const o = validObj();
      platformsOf(o)[1]!['x1Norm'] = x1;
      platformsOf(o)[1]!['x2Norm'] = x2;
      expectFallback(o, 'platform_x_range_invalid');
    }
  });
  it('yNorm <= 0 或 > 1', () => {
    for (const v of [0, -0.2, 1.0001]) {
      const o = validObj();
      platformsOf(o)[1]!['yNorm'] = v;
      expectFallback(o, 'platform_y_range_invalid');
    }
  });
  it('邊界合法值 x1=0、x2=1、y=1 不回退', () => {
    const o = validObj();
    Object.assign(platformsOf(o)[1]!, { x1Norm: 0, x2Norm: 1, yNorm: 1 });
    expect(parseVirtualPerchGridConfig(o).ok).toBe(true);
  });
  it('缺 enabled dock（無 dock、或 dock 全停用）', () => {
    const none = validObj();
    none['platforms'] = platformsOf(none).filter((p) => p['kind'] !== 'dock');
    expectFallback(none, 'missing_enabled_dock');
    const disabled = validObj();
    for (const p of platformsOf(disabled)) if (p['kind'] === 'dock') p['enabled'] = false;
    expectFallback(disabled, 'missing_enabled_dock');
    const empty = validObj();
    empty['platforms'] = [];
    expectFallback(empty, 'missing_enabled_dock');
  });
  it('回退不拋錯（例如 getter 拋例外）', () => {
    const evil = Object.defineProperty({}, 'schemaVersion', {
      enumerable: true,
      get() {
        throw new Error('boom');
      },
    });
    expect(() => parseVirtualPerchGridConfig(evil)).not.toThrow();
    expectFallback(evil, 'unexpected_error');
  });
});

describe('TC-B3-02 單向穿過碰撞', () => {
  const cfg = createDefaultPerchGridConfig('4x6');
  const platforms = cfg.platforms;
  const byId = (id: string): DesktopPerchPlatform => platforms.find((p) => p.id === id)!;
  const r1 = byId('grid_r1_c1');
  const r3 = byId('grid_r3_c1');
  const centerX = ((r1.x1Norm + r1.x2Norm) / 2) * W;
  const r1Top = r1.yNorm * H;
  const r3Top = r3.yNorm * H;

  it('上升期（vy <= 0）穿過不碰撞', () => {
    for (const vy of [-5, 0]) {
      expect(
        findOneWayLandingPlatform({
          platforms,
          prevFootYPx: r1Top + 40,
          nextFootYPx: r1Top - 40,
          vy,
          centerXPx: centerX,
          screenWidthPx: W,
          screenHeightPx: H,
        }),
      ).toBeNull();
    }
    // 即使 prev<=top<=next 的數值關係成立，vy<=0 仍不碰撞
    expect(
      findOneWayLandingPlatform({
        platforms,
        prevFootYPx: r1Top - 10,
        nextFootYPx: r1Top + 10,
        vy: -1,
        centerXPx: centerX,
        screenWidthPx: W,
        screenHeightPx: H,
      }),
    ).toBeNull();
  });

  it('下墜期跨越上緣且水平在區間內即著陸', () => {
    const hit = findOneWayLandingPlatform({
      platforms,
      prevFootYPx: r1Top - 10,
      nextFootYPx: r1Top + 10,
      vy: 8,
      centerXPx: centerX,
      screenWidthPx: W,
      screenHeightPx: H,
    });
    expect(hit?.id).toBe('grid_r1_c1');
  });

  it('水平中心落在區間外、或平台停用則不著陸', () => {
    const base = {
      platforms,
      prevFootYPx: r1Top - 10,
      nextFootYPx: r1Top + 10,
      vy: 8,
      screenWidthPx: W,
      screenHeightPx: H,
    };
    // 將中心置於 x < x1Norm 邊緣之外且未落於其他 r1 方塊：使用 x=0（r1 起於 0.05）
    const miss = findOneWayLandingPlatform({ ...base, centerXPx: 0 });
    expect(miss).toBeNull();
    const disabled = platforms.map((p) => (p.id === 'grid_r1_c1' ? { ...p, enabled: false } : p));
    expect(findOneWayLandingPlatform({ ...base, platforms: disabled, centerXPx: centerX })).toBeNull();
  });

  it('未指定目標：一次下墜跨越多排時先著陸於最上方（最先碰到）之平台', () => {
    const hit = findOneWayLandingPlatform({
      platforms,
      prevFootYPx: r1Top - 10,
      nextFootYPx: r3Top + 10,
      vy: 20,
      centerXPx: centerX,
      screenWidthPx: W,
      screenHeightPx: H,
    });
    expect(hit?.id).toBe('grid_r1_c1');
  });

  it('指定 targetPlatformId：忽略非目標中間排', () => {
    const hit = findOneWayLandingPlatform({
      platforms,
      prevFootYPx: r1Top - 10,
      nextFootYPx: r3Top + 10,
      vy: 20,
      centerXPx: centerX,
      screenWidthPx: W,
      screenHeightPx: H,
      targetPlatformId: 'grid_r3_c1',
    });
    expect(hit?.id).toBe('grid_r3_c1');
  });

  it('指定目標但未抵達目標：中間排被忽略（回傳 null），抵達 dock 則由保底著陸', () => {
    const none = findOneWayLandingPlatform({
      platforms,
      prevFootYPx: r1Top - 10,
      nextFootYPx: r1Top + 10,
      vy: 20,
      centerXPx: centerX,
      screenWidthPx: W,
      screenHeightPx: H,
      targetPlatformId: 'grid_r3_c1',
    });
    expect(none).toBeNull();
    const dock = byId('dock');
    const viaDock = findOneWayLandingPlatform({
      platforms,
      prevFootYPx: r1Top - 10,
      nextFootYPx: dock.yNorm * H + 10,
      vy: 20,
      centerXPx: centerX,
      screenWidthPx: W,
      screenHeightPx: H,
      targetPlatformId: 'grid_r3_c1',
    });
    expect(viaDock?.id).toBe('grid_r3_c1');
    // 目標不在路徑水平範圍時，由 dock 保底
    const farX = 0.99 * W;
    const fallbackDock = findOneWayLandingPlatform({
      platforms,
      prevFootYPx: r1Top - 10,
      nextFootYPx: dock.yNorm * H + 10,
      vy: 20,
      centerXPx: farX,
      screenWidthPx: W,
      screenHeightPx: H,
      targetPlatformId: 'grid_r3_c1',
    });
    expect(fallbackDock?.id).toBe('dock');
  });

  it('非法數值安全回傳 null', () => {
    expect(
      findOneWayLandingPlatform({
        platforms,
        prevFootYPx: Number.NaN,
        nextFootYPx: 100,
        vy: 1,
        centerXPx: 10,
        screenWidthPx: W,
        screenHeightPx: H,
      }),
    ).toBeNull();
    expect(
      findOneWayLandingPlatform({
        platforms,
        prevFootYPx: 0,
        nextFootYPx: 100,
        vy: 1,
        centerXPx: 10,
        screenWidthPx: 0,
        screenHeightPx: H,
      }),
    ).toBeNull();
  });
});

describe('TC-B3-02 窄方塊防走空', () => {
  const tile = (w: number): DesktopPerchPlatform => ({
    id: 't',
    kind: 'app_tile',
    x1Norm: 0.1,
    x2Norm: 0.1 + w,
    yNorm: 0.5,
    enabled: true,
  });
  it('寬度 < 1.35x 貓寬禁止走步，剛好等於 1.35x 可走', () => {
    const cat = 200;
    expect(canWalkOnPlatform(tile(0.2), W, cat)).toBe(false); // 200 < 270
    expect(canWalkOnPlatform(tile(0.269), W, cat)).toBe(false);
    expect(canWalkOnPlatform(tile(0.27), W, cat)).toBe(true); // 約 270，浮點允許
    expect(canWalkOnPlatform(tile(0.3), W, cat)).toBe(true);
  });
  it('非法或 <= 0 參數回傳 false', () => {
    const t = tile(0.5);
    for (const [sw, cw] of [
      [0, 100],
      [-1, 100],
      [W, 0],
      [W, -5],
      [Number.NaN, 100],
      [W, Number.NaN],
      [Number.POSITIVE_INFINITY, 100],
      [W, Number.POSITIVE_INFINITY],
    ] as const) {
      expect(canWalkOnPlatform(t, sw, cw)).toBe(false);
    }
    expect(canWalkOnPlatform({ ...t, x1Norm: 0.5, x2Norm: 0.5 }, W, 100)).toBe(false);
    // 未驗證平台輸入防護
    expect(canWalkOnPlatform({ ...t, kind: 'bogus' as never }, W, 100)).toBe(false);
    expect(canWalkOnPlatform({ ...t, x1Norm: Number.NaN }, W, 100)).toBe(false);
    expect(canWalkOnPlatform({ ...t, x1Norm: -0.1, x2Norm: 0.5 }, W, 100)).toBe(false);
    expect(canWalkOnPlatform({ ...t, x1Norm: 0.2, x2Norm: 1.1 }, W, 100)).toBe(false);
    expect(canWalkOnPlatform({ ...t, x1Norm: 0.6, x2Norm: 0.4 }, W, 100)).toBe(false);
    expect(canWalkOnPlatform(null as never, W, 100)).toBe(false);
  });
  it('預設格線 4x6 與 5x6 之 app_tile 於合理貓寬可走；極寬貓則禁走', () => {
    for (const id of ['4x6', '5x6'] as const) {
      const tiles = createDefaultPerchGridConfig(id).platforms.filter((p) => p.kind === 'app_tile');
      expect(tiles.every((p) => canWalkOnPlatform(p, W, 100))).toBe(true);
      expect(tiles.every((p) => canWalkOnPlatform(p, W, 400))).toBe(false);
    }
  });
});

describe('TC-B3-02 dropHeightRatio 邊界與 Mock Event', () => {
  it('shouldTriggerHighDrop 邊界', () => {
    expect(shouldTriggerHighDrop(0.25)).toBe(false);
    expect(shouldTriggerHighDrop(0.2501)).toBe(true);
    expect(shouldTriggerHighDrop(1.0)).toBe(true);
    for (const v of [1.0001, 2, -0.1, 0, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(shouldTriggerHighDrop(v)).toBe(false);
    }
  });

  it('createPhaseBOverlayMockEvent 高空掉落', () => {
    for (const ratio of [0.2501, 0.6, 1.0]) {
      const r = createPhaseBOverlayMockEvent({
        eventType: 'MOCK_HIGH_DROP_LANDING',
        eventId: UUID_A,
        timestamp: 1000,
        dropHeightRatio: ratio,
      });
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.event.dryRunMockOnly).toBe(true);
        expect(r.event.contractVersion).toBe('phase-b-mock-v1');
        expect(r.event.dropHeightRatio).toBe(ratio);
      }
    }
    for (const ratio of [0.25, 1.0001, -0.5, Number.NaN, Number.POSITIVE_INFINITY, undefined]) {
      const input =
        ratio === undefined
          ? { eventType: 'MOCK_HIGH_DROP_LANDING' as const, eventId: UUID_A, timestamp: 1 }
          : { eventType: 'MOCK_HIGH_DROP_LANDING' as const, eventId: UUID_A, timestamp: 1, dropHeightRatio: ratio };
      const r = createPhaseBOverlayMockEvent(input);
      expect(r.ok).toBe(false);
    }
  });

  it('createPhaseBOverlayMockEvent 手勢事件與 id／timestamp 驗證', () => {
    const g = createPhaseBOverlayMockEvent({ eventType: 'MOCK_PET_GESTURE', eventId: UUID_B, timestamp: 5 });
    expect(g.ok && g.event.dropHeightRatio === 0 && g.event.dryRunMockOnly).toBe(true);
    expect(createPhaseBOverlayMockEvent({ eventType: 'MOCK_PET_GESTURE', eventId: ' ', timestamp: 5 }).ok).toBe(false);
    expect(createPhaseBOverlayMockEvent({ eventType: 'MOCK_PET_GESTURE', eventId: UUID_A, timestamp: -1 }).ok).toBe(false);
    expect(createPhaseBOverlayMockEvent({ eventType: 'MOCK_PET_GESTURE', eventId: UUID_A, timestamp: Number.NaN }).ok).toBe(
      false,
    );
  });

  it('eventId UUID 驗證（RFC 9562，D6）：合法與非法', () => {
    for (const ok of [UUID_A, UUID_B, '123e4567-e89b-12d3-8456-426614174000', '123e4567-e89b-82d3-b456-426614174000']) {
      expect(isValidOverlayEventId(ok)).toBe(true);
      expect(createPhaseBOverlayMockEvent({ eventType: 'MOCK_PET_GESTURE', eventId: ok, timestamp: 1 }).ok).toBe(true);
    }
    const invalid: unknown[] = [
      '',
      ' ',
      'abc',
      'event-1',
      7,
      null,
      undefined,
      ` ${UUID_A}`,
      `${UUID_A} `,
      '123e4567e89b42d3a456426614174000',
      '123e4567-e89b-42d3-a456-42661417400',
      '123e4567-e89b-42d3-a456-4266141740000',
      '123e4567-e89b-02d3-a456-426614174000',
      '123e4567-e89b-92d3-a456-426614174000',
      '123e4567-e89b-42d3-c456-426614174000',
      '123e4567-e89b-42d3-7456-426614174000',
      '123e4567-e89b-42d3-a456-42661417400g',
    ];
    for (const bad of invalid) {
      expect(isValidOverlayEventId(bad)).toBe(false);
      expect(
        createPhaseBOverlayMockEvent({ eventType: 'MOCK_PET_GESTURE', eventId: bad as string, timestamp: 1 }),
      ).toEqual({ ok: false, reason: 'invalid_event_id' });
      const r = handlePhaseBOverlayMockEvent(
        {
          contractVersion: 'phase-b-mock-v1',
          dryRunMockOnly: true,
          eventType: 'MOCK_PET_GESTURE',
          dropHeightRatio: 0,
          timestamp: 1,
          eventId: bad,
        },
        { receivedAtMs: 1 },
      );
      expect(r).toEqual({ ok: false, reason: 'invalid_event_id' });
    }
  });

  const goodDrop = {
    contractVersion: 'phase-b-mock-v1',
    eventId: UUID_A,
    timestamp: 1700000000000,
    dryRunMockOnly: true,
    eventType: 'MOCK_HIGH_DROP_LANDING',
    dropHeightRatio: 0.5,
  };

  it('handlePhaseBOverlayMockEvent 合法事件：ack 不落地並僅寫記憶體診斷', () => {
    const diagnostics: OverlayMockDiagnosticRecord[] = [];
    const r = handlePhaseBOverlayMockEvent(goodDrop, { receivedAtMs: 1700000000100, diagnostics });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.ack.persistedToStorage).toBe(false);
      expect(r.ack.eventId).toBe(UUID_A);
      expect(r.ack.receivedAt).toBe(1700000000100);
      expect(['idle', 'walk', 'sit', 'sleep', 'eat', 'pet']).toContain(r.ack.echoedAnimationId);
    }
    expect(diagnostics).toEqual([{ eventId: UUID_A, eventType: 'MOCK_HIGH_DROP_LANDING', receivedAt: 1700000000100 }]);

    const g = handlePhaseBOverlayMockEvent(
      { ...goodDrop, eventType: 'MOCK_PET_GESTURE', dropHeightRatio: 0 },
      { receivedAtMs: 5 },
    );
    expect(g.ok && g.ack.persistedToStorage === false && g.ack.echoedAnimationId === 'pet').toBe(true);
  });

  it('handlePhaseBOverlayMockEvent Fail-Closed 拒絕非法事件且不寫診斷', () => {
    const diagnostics: OverlayMockDiagnosticRecord[] = [];
    const bad: unknown[] = [
      null,
      'x',
      [],
      { ...goodDrop, contractVersion: 'phase-b-mock-v2' },
      { ...goodDrop, dryRunMockOnly: false },
      { ...goodDrop, dryRunMockOnly: undefined },
      { ...goodDrop, eventId: '' },
      { ...goodDrop, eventId: 'evt-1' },
      { ...goodDrop, eventId: '123e4567-e89b-02d3-a456-426614174000' },
      { ...goodDrop, eventId: '123e4567-e89b-42d3-c456-426614174000' },
      { ...goodDrop, eventId: 7 },
      { ...goodDrop, timestamp: -1 },
      { ...goodDrop, timestamp: Number.NaN },
      { ...goodDrop, eventType: 'MOCK_OTHER' },
      { ...goodDrop, dropHeightRatio: 0.25 },
      { ...goodDrop, dropHeightRatio: 1.5 },
      { ...goodDrop, dropHeightRatio: -1 },
      { ...goodDrop, dropHeightRatio: Number.NaN },
      { ...goodDrop, dropHeightRatio: Number.POSITIVE_INFINITY },
      { ...goodDrop, dropHeightRatio: '0.5' },
      { ...goodDrop, eventType: 'MOCK_PET_GESTURE', dropHeightRatio: 0.3 },
    ];
    for (const e of bad) {
      expect(() => handlePhaseBOverlayMockEvent(e, { receivedAtMs: 1, diagnostics })).not.toThrow();
      expect(handlePhaseBOverlayMockEvent(e, { receivedAtMs: 1, diagnostics }).ok).toBe(false);
    }
    expect(handlePhaseBOverlayMockEvent(goodDrop, { receivedAtMs: Number.NaN, diagnostics }).ok).toBe(false);
    expect(diagnostics).toHaveLength(0);
  });
});

describe('TC-B3-02 Headless JS 2,000 ms 超時降級', () => {
  it('classifyOverlayElapsed 純判定：1999／2000／2500／非有限數', () => {
    expect(classifyOverlayElapsed(0)).toBe('ok');
    expect(classifyOverlayElapsed(1999)).toBe('ok');
    expect(classifyOverlayElapsed(2000)).toBe('timeout');
    expect(classifyOverlayElapsed(2500)).toBe('timeout');
    expect(classifyOverlayElapsed(Number.NaN)).toBe('timeout');
    expect(classifyOverlayElapsed(Number.POSITIVE_INFINITY)).toBe('timeout');
    expect(classifyOverlayElapsed(undefined as unknown as number)).toBe('timeout');
    expect(classifyOverlayElapsed(99, 100)).toBe('ok');
    expect(classifyOverlayElapsed(100, 100)).toBe('timeout');
  });

  /** 假 Clock＋手動 Scheduler：以 advance 推進時間並觸發到期 callback。 */
  function makeFakeTiming() {
    let now = 1000;
    let seq = 0;
    const timers = new Map<number, { at: number; cb: () => void }>();
    const cancelled: number[] = [];
    return {
      clock: { nowMs: () => now },
      scheduler: {
        schedule: (cb: () => void, ms: number) => {
          const id = ++seq;
          timers.set(id, { at: now + ms, cb });
          return id;
        },
        cancel: (h: unknown) => {
          cancelled.push(h as number);
          timers.delete(h as number);
        },
      },
      advance(ms: number) {
        now += ms;
        for (const [id, t] of [...timers]) {
          if (t.at <= now) {
            timers.delete(id);
            t.cb();
          }
        }
      },
      pending: () => timers.size,
      cancelled,
    };
  }

  it('task 於 1999 ms 完成：ok，並取消計時器', async () => {
    const f = makeFakeTiming();
    const p = invokeWithOverlayDeadline(
      async () => {
        f.advance(1999);
        return 'done';
      },
      { clock: f.clock, scheduler: f.scheduler },
    );
    expect(await p).toEqual({ status: 'ok', value: 'done', elapsedMs: 1999 });
    expect(f.pending()).toBe(0);
    expect(f.cancelled).toHaveLength(1);
  });

  it('task 永不 resolve：2000 ms 到達即降級（Promise.race）', async () => {
    const f = makeFakeTiming();
    const p = invokeWithOverlayDeadline(() => new Promise<string>(() => undefined), {
      clock: f.clock,
      scheduler: f.scheduler,
    });
    f.advance(1999);
    f.advance(1);
    expect(await p).toEqual({ status: 'timeout_degraded', elapsedMs: 2000, timeoutMs: 2000 });
  });

  it('task 慢於 deadline：先降級，不等待 task 完成；晚到結果被忽略', async () => {
    const f = makeFakeTiming();
    let release: (v: string) => void = () => undefined;
    const p = invokeWithOverlayDeadline(() => new Promise<string>((r) => (release = r)), {
      clock: f.clock,
      scheduler: f.scheduler,
    });
    f.advance(2500);
    const r = await p;
    expect(r.status).toBe('timeout_degraded');
    expect('value' in r).toBe(false);
    if (r.status === 'timeout_degraded') expect(r.elapsedMs).toBe(2500);
    release('late');
  });

  it('同步 task 於 Clock 顯示已逾 2000 ms：仍判定逾時降級', async () => {
    const f = makeFakeTiming();
    const r = await invokeWithOverlayDeadline(
      () => {
        f.advance(2000);
        return 1;
      },
      { clock: f.clock, scheduler: f.scheduler },
    );
    expect(r.status).toBe('timeout_degraded');
  });

  it('task 拋錯／reject：task_error_degraded 且不外洩', async () => {
    const f = makeFakeTiming();
    const a = await invokeWithOverlayDeadline(
      () => {
        throw new Error('x');
      },
      { clock: f.clock, scheduler: f.scheduler },
    );
    expect(a.status).toBe('task_error_degraded');
    const b = await invokeWithOverlayDeadline(() => Promise.reject(new Error('y')), {
      clock: f.clock,
      scheduler: f.scheduler,
    });
    expect(b.status).toBe('task_error_degraded');
    expect(f.pending()).toBe(0);
  });

  it('自訂 timeoutMs 生效；非法 timeoutMs 回到 2000', async () => {
    const f = makeFakeTiming();
    const p = invokeWithOverlayDeadline(() => new Promise<number>(() => undefined), {
      clock: f.clock,
      scheduler: f.scheduler,
      timeoutMs: 500,
    });
    f.advance(500);
    expect(await p).toEqual({ status: 'timeout_degraded', elapsedMs: 500, timeoutMs: 500 });
    const g = makeFakeTiming();
    const q = invokeWithOverlayDeadline(() => new Promise<number>(() => undefined), {
      clock: g.clock,
      scheduler: g.scheduler,
      timeoutMs: Number.NaN,
    });
    g.advance(2000);
    expect(await q).toEqual({ status: 'timeout_degraded', elapsedMs: 2000, timeoutMs: 2000 });
  });

  it('未注入 Clock／Scheduler：Fail-Closed，不執行 task、無虛假 elapsedMs', async () => {
    const f = makeFakeTiming();
    let called = 0;
    const task = () => {
      called++;
      return 1;
    };
    for (const opts of [{}, { clock: f.clock }, { scheduler: f.scheduler }]) {
      const r = await invokeWithOverlayDeadline(task, opts);
      expect(r).toEqual({ status: 'timing_unavailable_degraded' });
      expect('elapsedMs' in r).toBe(false);
    }
    expect(await invokeWithOverlayDeadline(task)).toEqual({ status: 'timing_unavailable_degraded' });
    expect(called).toBe(0);
  });

  it('D8 adapter fault-injection：clock／scheduler 拋錯不外拋，Fail-Closed 降級', async () => {
    const boom = () => {
      throw new Error('adapter boom');
    };
    let called = 0;
    const task = () => {
      called++;
      return 1;
    };
    // 起始 nowMs 拋錯：不執行 task
    const f1 = makeFakeTiming();
    expect(
      await invokeWithOverlayDeadline(task, { clock: { nowMs: boom }, scheduler: f1.scheduler }),
    ).toEqual({ status: 'timing_unavailable_degraded' });
    expect(called).toBe(0);
    // schedule 拋錯：不執行 task
    const f2 = makeFakeTiming();
    expect(
      await invokeWithOverlayDeadline(task, {
        clock: f2.clock,
        scheduler: { schedule: boom, cancel: f2.scheduler.cancel },
      }),
    ).toEqual({ status: 'timing_unavailable_degraded' });
    expect(called).toBe(0);
    // cancel 拋錯：結果不受影響
    const f3 = makeFakeTiming();
    expect(
      await invokeWithOverlayDeadline(() => 'v', {
        clock: f3.clock,
        scheduler: { schedule: f3.scheduler.schedule, cancel: boom },
      }),
    ).toEqual({ status: 'ok', value: 'v', elapsedMs: 0 });
    // deadline 路徑 cancel 拋錯：仍回 timeout_degraded
    const f4 = makeFakeTiming();
    const p4 = invokeWithOverlayDeadline(() => new Promise<string>(() => undefined), {
      clock: f4.clock,
      scheduler: { schedule: f4.scheduler.schedule, cancel: boom },
    });
    f4.advance(2000);
    expect(await p4).toEqual({ status: 'timeout_degraded', elapsedMs: 2000, timeoutMs: 2000 });
    // 結束時 nowMs 拋錯：成功與 task 錯誤皆回 timing_unavailable_degraded，不外洩 value／elapsedMs
    for (const taskFn of [() => 'secret', () => Promise.reject(new Error('t'))]) {
      let n = 0;
      const clock = { nowMs: () => (n++ === 0 ? 1000 : boom()) };
      const f5 = makeFakeTiming();
      const r = await invokeWithOverlayDeadline(taskFn, { clock, scheduler: f5.scheduler });
      expect(r).toEqual({ status: 'timing_unavailable_degraded' });
    }
    // deadline 到達後 nowMs 拋錯：以 timeoutMs 作為 elapsed 降級
    const f6 = makeFakeTiming();
    let m = 0;
    const p6 = invokeWithOverlayDeadline(() => new Promise<string>(() => undefined), {
      clock: { nowMs: () => (m++ === 0 ? 1000 : boom()) },
      scheduler: f6.scheduler,
    });
    f6.advance(2000);
    expect(await p6).toEqual({ status: 'timeout_degraded', elapsedMs: 2000, timeoutMs: 2000 });
    // 起始 nowMs 回傳非有限值（回歸）
    const f7 = makeFakeTiming();
    expect(
      await invokeWithOverlayDeadline(task, { clock: { nowMs: () => Number.NaN }, scheduler: f7.scheduler }),
    ).toEqual({ status: 'timing_unavailable_degraded' });
    expect(called).toBe(0);
  });
});
