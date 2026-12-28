import { ADOPTED_STORAGE_KEY, parseAdopted, serializeAdopted, type AsyncKeyValueStorage } from '@shinuan/pet-session';
import { ADOPTION_SESSION_STORAGE_KEY } from '@shinuan/adoption-flow';
import type { FlowState, KittenView, ParentPairView, R1LitterStatus } from '@shinuan/adoption-flow';
import { describe, expect, it } from 'vitest';
import { createOverlayController, type OverlayNative } from '../src/overlay/overlay-bridge';
import {
  ABANDON_ROOM_TEXT,
  EMPTY_PICK_STATE,
  LAST_PARENTS_STORAGE_KEY,
  NO_FREE_LITTER_REMINDER,
  RAISED_KITTEN_ANCHORS,
  abandonPendingLitter,
  nextDoorPrompt,
  openDoorIfPermitted,
  backDialogKind,
  cancelFocus,
  clearAllPersisted,
  stopThenClearAll,
  confirmFocus,
  findNextDecision,
  focusCat,
  hasPendingLitter,
  isDoubleTap,
  lastParentsActions,
  leaveDialogCopy,
  leaveRemainingText,
  loadPersistedUx,
  parseLastParents,
  raisedAnchorOf,
  saveAdopted,
  saveLastParents,
  serializeLastParents,
  startupRoute,
  togglePick,
} from '../src/view-model/adoption-ux';

function fakeKv(initial: Record<string, string> = {}): AsyncKeyValueStorage & { readonly data: Map<string, string> } {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    data,
    getItem: async (k) => data.get(k) ?? null,
    setItem: async (k, v) => void data.set(k, v),
    removeItem: async (k) => void data.delete(k),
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
  it('save／load／clear 三個鍵', async () => {
    const kv = fakeKv({ [ADOPTION_SESSION_STORAGE_KEY]: 'rec' });
    await saveLastParents(kv, { fatherParentId: 'f1', motherParentId: 'm1' });
    await saveAdopted(kv, { name: '小白', kitten });
    const loaded = await loadPersistedUx(kv);
    expect(loaded.lastParents).toEqual({ fatherParentId: 'f1', motherParentId: 'm1' });
    expect(loaded.adopted?.name).toBe('小白');
    await clearAllPersisted(kv);
    expect(kv.data.has(ADOPTION_SESSION_STORAGE_KEY)).toBe(false);
    expect(kv.data.has(ADOPTED_STORAGE_KEY)).toBe(false);
    expect(kv.data.has(LAST_PARENTS_STORAGE_KEY)).toBe(false);
    expect(await loadPersistedUx(kv)).toEqual({ lastParents: null, adopted: null });
  });
  it('儲存體丟例外（含拒絕的 Promise）時不中斷', async () => {
    const bad: AsyncKeyValueStorage = {
      getItem: () => Promise.reject(new Error('x')),
      setItem: () => Promise.reject(new Error('x')),
      removeItem: () => Promise.reject(new Error('x')),
    };
    expect(await loadPersistedUx(bad)).toEqual({ lastParents: null, adopted: null });
    await expect(saveLastParents(bad, { fatherParentId: 'a', motherParentId: 'b' })).resolves.toBeUndefined();
    await expect(saveAdopted(bad, { name: 'a', kitten })).resolves.toBeUndefined();
  });
  it('clearAllPersisted：removeItem 拋錯時回傳失敗並列出全部失敗鍵，不吞錯', async () => {
    const bad: AsyncKeyValueStorage = {
      getItem: () => Promise.resolve(null),
      setItem: () => Promise.resolve(),
      removeItem: () => Promise.reject(new Error('boom')),
    };
    const r = await clearAllPersisted(bad);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.failedKeys).toEqual([ADOPTION_SESSION_STORAGE_KEY, ADOPTED_STORAGE_KEY, LAST_PARENTS_STORAGE_KEY]);
      expect(r.message).toContain('boom');
    }
  });
  it('clearAllPersisted：全成功回 ok:true', async () => {
    expect(await clearAllPersisted(fakeKv({}))).toEqual({ ok: true });
  });
  it('stopThenClearAll：stopIfRunning 失敗時中止且不呼叫 removeItem', async () => {
    const kv = fakeKv({ [ADOPTION_SESSION_STORAGE_KEY]: 'rec' });
    let removed = 0;
    const spy: AsyncKeyValueStorage = {
      getItem: kv.getItem,
      setItem: kv.setItem,
      removeItem: (k) => {
        removed += 1;
        return kv.removeItem(k);
      },
    };
    const r = await stopThenClearAll(() => Promise.reject(new Error('stop fail')), spy);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.stage).toBe('STOP');
      expect(r.message).toContain('懸浮窗未能停止');
    }
    expect(removed).toBe(0);
    expect(kv.data.has(ADOPTION_SESSION_STORAGE_KEY)).toBe(true);
  });
  it('stopThenClearAll：串接 createOverlayController 且 getOverlayStatus 失敗時回 STOP 且不呼叫 removeItem', async () => {
    const native: OverlayNative = {
      canDrawOverlays: async () => true,
      openOverlayPermissionSettings: async () => undefined,
      prepareOverlayAssets: async () => '/files/overlay-active',
      startOverlay: async () => undefined,
      stopOverlay: async () => undefined,
      getOverlayStatus: async () => {
        throw new Error('native status error');
      },
      moveAppToBackground: async () => undefined,
    };
    const ctrl = createOverlayController({
      native,
      subscribe: () => () => undefined,
      requestNotificationPermission: async () => true,
      prepareAssets: async () => ({ rivSource: '', slotFileUris: {} }),
    });
    const kv = fakeKv({ [ADOPTION_SESSION_STORAGE_KEY]: 'rec' });
    let removed = 0;
    const spy: AsyncKeyValueStorage = {
      getItem: kv.getItem,
      setItem: kv.setItem,
      removeItem: (k) => {
        removed += 1;
        return kv.removeItem(k);
      },
    };
    const r = await stopThenClearAll(() => ctrl.stopIfRunning(), spy);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.stage).toBe('STOP');
      expect(r.message).toContain('無法確認放養狀態');
    }
    expect(removed).toBe(0);
    expect(kv.data.has(ADOPTION_SESSION_STORAGE_KEY)).toBe(true);
    ctrl.dispose();
  });

  it('stopThenClearAll：串接 createOverlayController 且 stopOverlay 失敗時回 STOP 且不呼叫 removeItem', async () => {
    const native: OverlayNative = {
      canDrawOverlays: async () => true,
      openOverlayPermissionSettings: async () => undefined,
      prepareOverlayAssets: async () => '/files/overlay-active',
      startOverlay: async () => undefined,
      stopOverlay: async () => {
        throw new Error('stop service failed');
      },
      getOverlayStatus: async () => ({ running: true, kittenId: 'k-1' }),
      moveAppToBackground: async () => undefined,
    };
    const ctrl = createOverlayController({
      native,
      subscribe: () => () => undefined,
      requestNotificationPermission: async () => true,
      prepareAssets: async () => ({ rivSource: '', slotFileUris: {} }),
    });
    const kv = fakeKv({ [ADOPTION_SESSION_STORAGE_KEY]: 'rec' });
    let removed = 0;
    const spy: AsyncKeyValueStorage = {
      getItem: kv.getItem,
      setItem: kv.setItem,
      removeItem: (k) => {
        removed += 1;
        return kv.removeItem(k);
      },
    };
    const r = await stopThenClearAll(() => ctrl.stopIfRunning(), spy);
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.stage).toBe('STOP');
      expect(r.message).toContain('叫回失敗');
    }
    expect(removed).toBe(0);
    expect(kv.data.has(ADOPTION_SESSION_STORAGE_KEY)).toBe(true);
    ctrl.dispose();
  });

  it('stopThenClearAll：停止成功後清除；清除失敗回 CLEAR', async () => {
    const kv = fakeKv({ [ADOPTION_SESSION_STORAGE_KEY]: 'rec' });
    expect(await stopThenClearAll(() => Promise.resolve(true), kv)).toEqual({ ok: true });
    expect(kv.data.size).toBe(0);
    const bad: AsyncKeyValueStorage = { ...kv, removeItem: () => Promise.reject(new Error('x')) };
    const r = await stopThenClearAll(() => undefined, bad);
    expect(r.ok === false && r.stage).toBe('CLEAR');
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

describe('D11 ← 確認框文案（與 Web 逐字一致）', () => {
  const st = (remainingLitters: number, testMode: boolean): R1LitterStatus => ({ remainingLitters, limit: 3, testMode }) as unknown as R1LitterStatus;
  it('剩餘次數文案：測試無上限／剩餘>0／剩餘 0', () => {
    expect(leaveRemainingText(st(0, true))).toBe('測試模式：緣分無上限');
    expect(leaveRemainingText(st(2, false))).toBe('今日還可尋找 2 次緣分');
    expect(leaveRemainingText(st(0, false))).toBe('今日緣分次數已用完（0/3）');
    expect(leaveRemainingText(null)).toBeNull();
  });
  it('已選中：標題與主按鈕', () => {
    const c = leaveDialogCopy(true, st(2, false));
    expect(c.title).toBe('要帶牠回家嗎？');
    expect(c.primaryLabel).toBe('選牠當伴伴');
    expect(c.secondaryLabel).toBe('尋找下一段緣分');
  });
  it('未選中：標題與主按鈕', () => {
    const c = leaveDialogCopy(false, st(1, false));
    expect(c.title).toBe('要先離開育兒房嗎？');
    expect(c.primaryLabel).toBe('回暖暖育兒房');
    expect(c.secondaryLabel).toBe('尋找下一段緣分');
  });
  it('次按鈕：測試無上限＝尋找下一段緣分；次數 0＝明天繼續下一段緣分（兩種情況皆同）', () => {
    expect(leaveDialogCopy(true, st(0, true)).secondaryLabel).toBe('尋找下一段緣分');
    expect(leaveDialogCopy(true, st(0, false)).secondaryLabel).toBe('明天繼續下一段緣分');
    expect(leaveDialogCopy(false, st(0, false)).secondaryLabel).toBe('明天繼續下一段緣分');
  });
  it('次按鈕離開＝清除待選育兒房存檔（不保留本胎）', () => {
    const flow = {
      step: 'VIEW_LITTER',
      litter: {},
      pairingPreview: {},
      viewedKittenId: 'k',
      session: { record: { activePendingLitter: { x: 1 } } },
    } as unknown as FlowState;
    const next = abandonPendingLitter(flow);
    expect(next.step).toBe('SELECT_PARENTS');
    expect(hasPendingLitter(next)).toBe(false);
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
  it('雙擊判定：同一隻且在時間窗內', () => {
    expect(isDoubleTap(null, 'a', 100)).toBe(false);
    expect(isDoubleTap({ id: 'a', atMs: 100 }, 'a', 300)).toBe(true);
    expect(isDoubleTap({ id: 'a', atMs: 100 }, 'b', 300)).toBe(false);
    expect(isDoubleTap({ id: 'a', atMs: 100 }, 'a', 900)).toBe(false);
  });
});

describe('拉高站位', () => {
  it('五個站位且都比原本（70/70/78/60/60）高', () => {
    const original = [70, 70, 78, 60, 60];
    expect(RAISED_KITTEN_ANCHORS).toHaveLength(5);
    RAISED_KITTEN_ANCHORS.forEach((a, i) => expect(a.yPct).toBeLessThan(original[i] ?? 0));
    expect(raisedAnchorOf(99)).toEqual(RAISED_KITTEN_ANCHORS[4]);
  });
});

describe('#405 領養後開門提醒（TC-DOOR-06）', () => {
  const naming = { step: 'NAMING', adopted: null } as unknown as FlowState;
  const home = (kittenId: string) => ({ step: 'ADOPTED', adopted: { kitten: { kitten: { kittenId } } } }) as unknown as FlowState;

  it('剛完成領養才提醒一次；舊貓不提醒；離開領養即取消', () => {
    const asked = nextDoorPrompt(null, naming, home('a'));
    expect(asked).toEqual({ kittenId: 'a', step: 'ASK' });
    expect(nextDoorPrompt(asked, home('a'), home('a'))).toBe(asked);
    expect(nextDoorPrompt(null, home('a'), home('a'))).toBeNull();
    expect(nextDoorPrompt(asked, home('a'), naming)).toBeNull();
  });

  it('有懸浮窗權限才開門；沒有權限或查詢失敗維持上鎖', async () => {
    let unlocked = 0;
    const unlock = () => { unlocked += 1; };
    expect(await openDoorIfPermitted(async () => false, unlock)).toBe(false);
    expect(await openDoorIfPermitted(async () => { throw new Error('x'); }, unlock)).toBe(false);
    expect(unlocked).toBe(0);
    expect(await openDoorIfPermitted(async () => true, unlock)).toBe(true);
    expect(unlocked).toBe(1);
  });
});
