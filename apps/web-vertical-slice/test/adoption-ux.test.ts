import { ADOPTION_SESSION_STORAGE_KEY } from '@shinuan/adoption-flow';
import type { FlowState, KittenView, ParentPairView, R1LitterStatus } from '@shinuan/adoption-flow';
import { ADOPTED_STORAGE_KEY, parseAdopted, serializeAdopted } from '@shinuan/pet-session';
import { describe, expect, it } from 'vitest';
import {
  ABANDON_ROOM_TEXT,
  EMPTY_PICK_STATE,
  FOCUS_CANCEL_LABEL,
  LAST_PARENTS_STORAGE_KEY,
  buildLeaveDialog,
  leaveNextLabel,
  leaveRemainingText,
  NO_FREE_LITTER_REMINDER,
  RAISED_KITTEN_ANCHORS,
  abandonPendingLitter,
  backDialogKind,
  cancelFocus,
  clearAllPersisted,
  confirmFocus,
  findNextDecision,
  focusCat,
  hasPendingLitter,
  lastParentsActions,
  loadPersistedUx,
  parseLastParents,
  raisedAnchorOf,
  saveLastParents,
  serializeLastParents,
  startupRoute,
  togglePick,
  type KeyValueStorage,
} from '../src/view-model/adoption-ux';

function fakeKv(initial: Record<string, string> = {}): KeyValueStorage & { readonly data: Map<string, string> } {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
    removeItem: (k) => void data.delete(k),
  };
}

const kitten = { kitten: { kittenId: 'k1' } } as unknown as KittenView;
const pairs = [{ fatherParentId: 'f1', motherParentId: 'm1' }, { fatherParentId: 'f2', motherParentId: 'm2' }] as unknown as readonly ParentPairView[];

function flowWith(pending: boolean): FlowState {
  return {
    step: 'LITTER_RESULT',
    litter: { litterSeed: 's' },
    pairingPreview: { fatherParentId: 'f1', motherParentId: 'm1' },
    viewedKittenId: 'k1',
    session: { record: { activePendingLitter: pending ? { litterSeed: 's' } : null, testMode: false }, testToolsAllowed: false },
  } as unknown as FlowState;
}

describe('startupRoute', () => {
  it('未領養且無待領養胎直接進拾起你我緣分', () => expect(startupRoute({ hasPendingLitter: false, hasAdopted: false })).toBe('HUB'));
  it('已領養進貓咪首頁', () => expect(startupRoute({ hasPendingLitter: false, hasAdopted: true })).toBe('HOME'));
  it('有待領養胎重開育兒房（優先於已領養）', () => {
    expect(startupRoute({ hasPendingLitter: true, hasAdopted: false })).toBe('LITTER_ROOM');
    expect(startupRoute({ hasPendingLitter: true, hasAdopted: true })).toBe('LITTER_ROOM');
  });
  it('hasPendingLitter 讀 session 紀錄', () => {
    expect(hasPendingLitter(flowWith(true))).toBe(true);
    expect(hasPendingLitter(flowWith(false))).toBe(false);
  });
});

describe('序列化與存檔', () => {
  it('lastParents 來回與損壞回 null', () => {
    const p = { fatherParentId: 'f1', motherParentId: 'm1' };
    expect(parseLastParents(serializeLastParents(p))).toEqual(p);
    expect(parseLastParents(null)).toBeNull();
    expect(parseLastParents('{bad')).toBeNull();
    expect(parseLastParents('{"fatherParentId":1}')).toBeNull();
  });
  it('adopted 來回、損壞回 null，homeAnimation 為 idle', () => {
    const a = parseAdopted(serializeAdopted({ name: '小白', kitten }));
    expect(a?.name).toBe('小白');
    expect(a?.homeAnimation).toBe('idle');
    expect(parseAdopted('x')).toBeNull();
    expect(parseAdopted('{"name":"","kitten":{}}')).toBeNull();
    expect(parseAdopted('{"name":"a","kitten":{}}')).toBeNull();
  });
  it('save／load／clear 三個鍵', () => {
    const kv = fakeKv({ [ADOPTION_SESSION_STORAGE_KEY]: 'rec' });
    saveLastParents(kv, { fatherParentId: 'f1', motherParentId: 'm1' });
    kv.setItem(ADOPTED_STORAGE_KEY, serializeAdopted({ name: '小白', kitten }));
    const loaded = loadPersistedUx(kv);
    expect(loaded.lastParents).toEqual({ fatherParentId: 'f1', motherParentId: 'm1' });
    expect(loaded.adopted?.name).toBe('小白');
    clearAllPersisted(kv);
    expect(kv.data.has(ADOPTION_SESSION_STORAGE_KEY)).toBe(false);
    expect(kv.data.has(ADOPTED_STORAGE_KEY)).toBe(false);
    expect(kv.data.has(LAST_PARENTS_STORAGE_KEY)).toBe(false);
    expect(loadPersistedUx(kv)).toEqual({ lastParents: null, adopted: null });
  });
  it('儲存體丟例外時不中斷', () => {
    const bad: KeyValueStorage = {
      getItem: () => {
        throw new Error('x');
      },
      setItem: () => {
        throw new Error('x');
      },
      removeItem: () => {
        throw new Error('x');
      },
    };
    expect(loadPersistedUx(bad)).toEqual({ lastParents: null, adopted: null });
    expect(() => saveLastParents(bad, { fatherParentId: 'a', motherParentId: 'b' })).not.toThrow();
  });
  it('clearAllPersisted：removeItem 拋錯時回傳失敗並列出全部失敗鍵，不吞錯', () => {
    const bad: KeyValueStorage = {
      getItem: () => null,
      setItem: () => undefined,
      removeItem: () => {
        throw new Error('boom');
      },
    };
    const r = clearAllPersisted(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.failedKeys).toEqual([ADOPTION_SESSION_STORAGE_KEY, ADOPTED_STORAGE_KEY, LAST_PARENTS_STORAGE_KEY]);
      expect(r.message).toContain('boom');
    }
  });
  it('clearAllPersisted：全成功回 ok:true', () => {
    expect(clearAllPersisted(fakeKv({}))).toEqual({ ok: true });
  });
});

describe('lastParentsActions', () => {
  const cur = { fatherParentId: 'f1', motherParentId: 'm1' };
  it('沒有上次父母不動作', () => expect(lastParentsActions(cur, null, pairs)).toEqual([]));
  it('相同不動作', () => expect(lastParentsActions(cur, cur, pairs)).toEqual([]));
  it('不在可選清單不動作', () => expect(lastParentsActions(cur, { fatherParentId: 'x', motherParentId: 'y' }, pairs)).toEqual([]));
  it('不同且可選則換上', () => {
    expect(lastParentsActions(cur, { fatherParentId: 'f2', motherParentId: 'm2' }, pairs)).toEqual([
      { type: 'SELECT_PARENTS', fatherParentId: 'f2', motherParentId: 'm2' },
    ]);
  });
});

describe('abandonPendingLitter', () => {
  it('清掉待領養胎但不動其他欄位', () => {
    const next = abandonPendingLitter(flowWith(true));
    expect(next.step).toBe('SELECT_PARENTS');
    expect(next.litter).toBeNull();
    expect(next.pairingPreview).toBeNull();
    expect(next.session?.record.activePendingLitter).toBeNull();
    expect(hasPendingLitter(next)).toBe(false);
  });
});

describe('findNextDecision', () => {
  const st = (remainingLitters: number, testMode: boolean): R1LitterStatus => ({ remainingLitters, limit: 3, testMode }) as unknown as R1LitterStatus;
  it('剩 0 胎且非測試模式只提醒', () => expect(findNextDecision(st(0, false))).toEqual({ kind: 'blocked', message: NO_FREE_LITTER_REMINDER }));
  it('測試模式放行', () => expect(findNextDecision(st(0, true))).toEqual({ kind: 'proceed' }));
  it('還有次數放行', () => expect(findNextDecision(st(2, false))).toEqual({ kind: 'proceed' }));
  it('狀態未知放行', () => expect(findNextDecision(null)).toEqual({ kind: 'proceed' }));
  it('文案', () => {
    expect(NO_FREE_LITTER_REMINDER).toBe('今日免費緣分已用完，請明天再來喔');
    expect(ABANDON_ROOM_TEXT.length).toBeGreaterThan(0);
  });
});

describe('單擊聚焦／雙擊選取', () => {
  it('單擊聚焦、取消、確認選取', () => {
    const f = focusCat(EMPTY_PICK_STATE, 'a');
    expect(f).toEqual({ focusedId: 'a', pickedId: null });
    expect(cancelFocus(f)).toEqual(EMPTY_PICK_STATE);
    expect(confirmFocus(f)).toEqual({ focusedId: null, pickedId: 'a' });
    expect(confirmFocus(EMPTY_PICK_STATE)).toEqual(EMPTY_PICK_STATE);
  });
  it('雙擊選取，再雙擊取消；改選另一隻', () => {
    const p = togglePick(EMPTY_PICK_STATE, 'a');
    expect(p.pickedId).toBe('a');
    expect(togglePick(p, 'a').pickedId).toBeNull();
    expect(togglePick(p, 'b').pickedId).toBe('b');
  });
  it('← 對話種類', () => {
    expect(backDialogKind(EMPTY_PICK_STATE)).toBe('abandon');
    expect(backDialogKind(togglePick(EMPTY_PICK_STATE, 'a'))).toBe('chosen');
  });
});

describe('D11 離開育兒房確認框文案', () => {
  const st = (remainingLitters: number, testMode: boolean): R1LitterStatus => ({ remainingLitters, limit: 3, testMode }) as unknown as R1LitterStatus;
  it('剩餘次數文字：測試無上限／>0／=0', () => {
    expect(leaveRemainingText(st(0, true))).toBe('測試模式：緣分無上限');
    expect(leaveRemainingText(st(2, false))).toBe('今日還可尋找 2 次緣分');
    expect(leaveRemainingText(st(0, false))).toBe('今日緣分次數已用完（0/3）');
    expect(leaveRemainingText(null)).toBeNull();
  });
  it('已選中：標題與主鈕', () => {
    const m = buildLeaveDialog(true, st(2, false));
    expect(m.title).toBe('要帶牠回家嗎？');
    expect(m.primaryLabel).toBe('選牠當伴伴');
    expect(m.nextLabel).toBe('尋找下一段緣分');
  });
  it('未選中：標題與主鈕；次數用完次鈕為明天繼續', () => {
    const m = buildLeaveDialog(false, st(0, false));
    expect(m.title).toBe('要先離開育兒房嗎？');
    expect(m.primaryLabel).toBe('回暖暖育兒房');
    expect(m.nextLabel).toBe('明天繼續下一段緣分');
    expect(m.remainingText).toBe('今日緣分次數已用完（0/3）');
  });
  it('測試無上限即使 remaining=0 次鈕仍為尋找下一段緣分', () => {
    expect(leaveNextLabel(st(0, true))).toBe('尋找下一段緣分');
    expect(leaveNextLabel(null)).toBe('尋找下一段緣分');
  });
  it('取消鈕文字', () => expect(FOCUS_CANCEL_LABEL).toBe('取消選擇'));
});

describe('拉高站位', () => {
  it('五個站位且都比原本（70/70/78/60/60）高', () => {
    const original = [70, 70, 78, 60, 60];
    expect(RAISED_KITTEN_ANCHORS).toHaveLength(5);
    RAISED_KITTEN_ANCHORS.forEach((a, i) => expect(a.yPct).toBeLessThan(original[i] ?? 0));
    expect(raisedAnchorOf(99)).toEqual(RAISED_KITTEN_ANCHORS[4]);
  });
});
