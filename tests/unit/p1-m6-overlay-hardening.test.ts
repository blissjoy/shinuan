/**
 * SHINUAN-BUG-QA-P1-01（Issue #144）：M6-03（Hostile event accessor Fail-Closed）與
 * M6-04（無狀態 Headless Mock 契約：重播與時間戳倒置）回歸測試（原探針 p1-m6-03／p1-m6-04 轉正）。
 */
import { describe, expect, it } from 'vitest';
import {
  handlePhaseBOverlayMockEvent,
  type OverlayMockDiagnosticRecord,
} from '../../packages/mobile-overlay-core/src/index';

const UUID = '550e8400-e29b-41d4-a716-446655440000';

function baseEvent(): Record<string, unknown> {
  return {
    contractVersion: 'phase-b-mock-v1',
    dryRunMockOnly: true,
    eventId: UUID,
    timestamp: 200,
    eventType: 'MOCK_PET_GESTURE',
    dropHeightRatio: 0,
  };
}

describe('M6-03：Hostile event accessor 不外拋', () => {
  it.each(['contractVersion', 'dryRunMockOnly', 'eventId', 'timestamp', 'eventType', 'dropHeightRatio'])(
    '欄位 %s 的 getter 拋錯 → ok:false 且不寫診斷',
    (field) => {
      const event = baseEvent();
      Object.defineProperty(event, field, {
        get() {
          throw new Error('hostile accessor');
        },
        enumerable: true,
      });
      const diagnostics: OverlayMockDiagnosticRecord[] = [];
      let result: unknown;
      expect(() => {
        result = handlePhaseBOverlayMockEvent(event, { receivedAtMs: 2, diagnostics });
      }).not.toThrow();
      expect(result).toMatchObject({ ok: false });
      expect(diagnostics).toHaveLength(0);
    },
  );

  it('整個 event 為 Proxy 且 get／ownKeys trap 拋錯 → ok:false', () => {
    const hostile = new Proxy(baseEvent(), {
      get() {
        throw new Error('proxy get');
      },
    });
    expect(handlePhaseBOverlayMockEvent(hostile, { receivedAtMs: 2 })).toMatchObject({ ok: false });
  });

  it('options.receivedAtMs 為拋錯 getter → ok:false', () => {
    const options = {
      get receivedAtMs(): number {
        throw new Error('hostile options');
      },
    };
    expect(handlePhaseBOverlayMockEvent(baseEvent(), options)).toMatchObject({ ok: false });
  });
});

describe('M6-04：無狀態 Headless Mock 契約（去重與排序屬呼叫端責任）', () => {
  it('同一 eventId 重播三次皆 ok:true；timestamp 倒置亦 ok:true', () => {
    const diagnostics: OverlayMockDiagnosticRecord[] = [];
    const event = baseEvent();
    const first = handlePhaseBOverlayMockEvent(event, { receivedAtMs: 300, diagnostics });
    const older = handlePhaseBOverlayMockEvent({ ...event, timestamp: 100 }, { receivedAtMs: 301, diagnostics });
    const replay1 = handlePhaseBOverlayMockEvent(event, { receivedAtMs: 302, diagnostics });
    const replay2 = handlePhaseBOverlayMockEvent(event, { receivedAtMs: 303, diagnostics });
    expect([first.ok, older.ok, replay1.ok, replay2.ok]).toEqual([true, true, true, true]);
  });

  it('每次 ack 之 receivedAt 等於當次 receivedAtMs；diagnostics 依呼叫順序逐筆累加', () => {
    const diagnostics: OverlayMockDiagnosticRecord[] = [];
    const event = baseEvent();
    const times = [300, 301, 302];
    const acks = times.map((receivedAtMs) => handlePhaseBOverlayMockEvent(event, { receivedAtMs, diagnostics }));
    acks.forEach((r, i) => {
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.ack.receivedAt).toBe(times[i]);
        expect(r.ack.eventId).toBe(UUID);
        expect(r.ack.persistedToStorage).toBe(false);
      }
    });
    expect(diagnostics.map((d) => d.receivedAt)).toEqual(times);
    expect(diagnostics.every((d) => d.eventId === UUID && d.eventType === 'MOCK_PET_GESTURE')).toBe(true);
  });

  it('處理前後輸入 event 物件未被修改', () => {
    const event = baseEvent();
    const before = JSON.stringify(event);
    handlePhaseBOverlayMockEvent(event, { receivedAtMs: 300, diagnostics: [] });
    expect(JSON.stringify(event)).toBe(before);
  });

  it('被拒絕之事件不累加 diagnostics', () => {
    const diagnostics: OverlayMockDiagnosticRecord[] = [];
    handlePhaseBOverlayMockEvent({ ...baseEvent(), eventId: 'not-a-uuid' }, { receivedAtMs: 1, diagnostics });
    expect(diagnostics).toHaveLength(0);
  });
});
