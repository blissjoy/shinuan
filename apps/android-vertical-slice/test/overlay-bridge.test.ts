import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import type { HomeStay } from '@shinuan/pet-session';
import {
  GRID_PRESET_STORAGE_KEY,
  createGridPresetStore,
  createOverlayController,
  outingPhaseOf,
  takePendingReturns,
  type GridPresetStore,
  type OutingTrigger,
  type OverlayController,
  type OverlayDeps,
  type OverlayNative,
  type OverlayStateEvent,
} from '../src/overlay/overlay-bridge';

const KITTEN = { kittenId: 'k-1', kittenName: '小花', body: { shapeIndex: 1, otherDy: 0.09, torsoDy: 0.03 }, look: { body: 'short_legs', head: 'flat_face', tail: 'kinked_kirin' } };

const RETURNED_AT = 1_000_000;
const STAY: HomeStay = { returnedAt: RETURNED_AT, stayMs: 300_000 };

/** 讓已排入的 promise 都跑完。 */
const flush = () => new Promise<void>((r) => setTimeout(r, 0));

function setup(opts: { canDraw?: boolean; notif?: boolean | 'throw'; status?: { running: boolean; kittenId: string | null }; gridPresetStore?: GridPresetStore } = {}) {
  const calls: string[] = [];
  let canDraw = opts.canDraw ?? true;
  let status = opts.status ?? { running: false, kittenId: null };
  let listener: ((e: OverlayStateEvent) => void) | null = null;
  let startError: unknown = null;
  let previewError: unknown = null;
  const startConfigs: Array<{ kittenId: string; presetId?: string; body?: unknown; look?: unknown; statusText?: string }> = [];
  const native: OverlayNative = {
    canDrawOverlays: async () => canDraw,
    openOverlayPermissionSettings: async () => void calls.push('openSettings'),
    moveAppToBackground: async () => void calls.push('background'),
    prepareOverlayAssets: async (riv, json) => {
      calls.push(`prepare:${riv}:${Object.keys(JSON.parse(json) as object).length}`);
      return '/files/overlay-active';
    },
    startOverlay: async (json) => {
      const cfg = JSON.parse(json) as { kittenId: string; presetId?: string };
      startConfigs.push(cfg);
      calls.push(`start:${cfg.kittenId}`);
      if (startError) throw startError;
      status = { running: true, kittenId: KITTEN.kittenId };
    },
    stopOverlay: async () => {
      calls.push('stop');
      if (home.stopError) throw home.stopError;
      status = { running: false, kittenId: null };
    },
    getOverlayStatus: async () => status,
    updateGridPreset: async (id) => {
      calls.push(`grid:${id}`);
    },
    updateStatusText: (text) => void calls.push(`status:${text}`),
    previewGrid: async (id) => {
      calls.push(`preview:${id}`);
      if (previewError) throw previewError;
    },
  };
  /** 原生排定再出門的毫秒數；`home.stay` 為回家記錄的結果。 */
  const delays: number[] = [];
  const time = { now: RETURNED_AT };
  const home: { stay: () => Promise<HomeStay | null>; stopError: unknown } = { stay: async () => STAY, stopError: null };
  native.scheduleOutAgain = (ms) => void delays.push(ms);
  const called: string[] = [];
  const fed: string[] = [];
  const wentOut: string[] = [];
  /** 每次出門是不是自己出去的。 */
  const byItself: boolean[] = [];
  /** 每次通知「即將放養」時已發生的呼叫。 */
  const departing: string[][] = [];
  const deps: OverlayDeps = {
    native,
    gridPresetStore: opts.gridPresetStore,
    onDeparting: async () => void departing.push([...calls]),
    onWentOut: (id, self) => {
      wentOut.push(id);
      byItself.push(self);
    },
    onReturnedHome: (id, how) => {
      (how === 'called' ? called : fed).push(id);
      return home.stay();
    },
    now: () => time.now,
    prepareAssets: async () => {
      calls.push('assets');
      return { rivSource: 'RIV', slotFileUris: { a: 'file:///a.png', b: 'file:///b.png' } };
    },
    requestNotificationPermission: async () => {
      calls.push('notif');
      if (opts.notif === 'throw') throw new Error('boom');
      return opts.notif ?? true;
    },
    subscribe: (l) => {
      listener = l;
      return () => {
        listener = null;
      };
    },
  };
  const ctrl = createOverlayController(deps);
  return {
    ctrl,
    native,
    calls,
    called,
    fed,
    delays,
    time,
    home,
    wentOut,
    byItself,
    departing,
    setCanDraw: (v: boolean) => void (canDraw = v),
    setStatus: (s: { running: boolean; kittenId: string | null }) => void (status = s),
    setStartError: (e: unknown) => void (startError = e),
    setPreviewError: (e: unknown) => void (previewError = e),
    startConfigs,
    emit: (e: OverlayStateEvent) => listener?.(e),
  };
}

describe('overlay-bridge 狀態機（#248）', () => {
  it('權限未開：降級為提示，不請求通知、不啟動；從設定返回 refresh 後清除提示', async () => {
    const t = setup({ canDraw: false });
    const r = await t.ctrl.start(KITTEN);
    expect(r).toEqual({ ok: false, reason: 'permission' });
    expect(t.ctrl.getState().permissionRequired).toBe(true);
    expect(t.ctrl.getState().phase).toBe('idle');
    expect(t.calls).toEqual([]);
    await t.ctrl.openPermissionSettings();
    expect(t.calls).toContain('openSettings');
    t.setCanDraw(true);
    await t.ctrl.refresh();
    expect(t.ctrl.getState().permissionRequired).toBe(false);
  });

  it('原生 startOverlay 回 E_OVERLAY_PERMISSION：同樣降級為權限提示', async () => {
    const t = setup();
    t.setStartError(Object.assign(new Error('no perm'), { code: 'E_OVERLAY_PERMISSION' }));
    const r = await t.ctrl.start(KITTEN);
    expect(r).toEqual({ ok: false, reason: 'permission' });
    expect(t.ctrl.getState()).toMatchObject({ phase: 'idle', permissionRequired: true });
  });

  it('懸浮窗真的開啟才通知出門（貓咪日記）；啟動失敗不通知', async () => {
    const t = setup();
    t.setStartError(new Error('boom'));
    await t.ctrl.start(KITTEN);
    expect(t.wentOut).toEqual([]);
    t.setStartError(null);
    await t.ctrl.start(KITTEN);
    expect(t.wentOut).toEqual(['k-1']);
    expect(t.byItself).toEqual([false]);
  });

  it('啟動成功：順序為通知權限 → 資產 → prepare → start → 退到手機桌面（#395）', async () => {
    const t = setup();
    expect(await t.ctrl.start(KITTEN)).toEqual({ ok: true });
    expect(t.calls).toEqual(['notif', 'assets', 'prepare:RIV:2', 'start:k-1', 'background']);
    expect(t.ctrl.getState()).toMatchObject({ phase: 'running', kittenId: 'k-1', notificationDenied: false });
  });

  it('退到桌面失敗：貓仍算出門，留在 App 並顯示錯誤；沒權限或啟動失敗時不退到桌面（#395）', async () => {
    const t = setup();
    t.native.moveAppToBackground = async () => {
      throw new Error('no task');
    };
    expect(await t.ctrl.start(KITTEN)).toEqual({ ok: true });
    expect(t.ctrl.getState()).toMatchObject({ phase: 'running', error: '無法回到桌面：no task' });
    const denied = setup({ canDraw: false });
    await denied.ctrl.start(KITTEN);
    const failed = setup();
    failed.setStartError(new Error('E_OVERLAY_ASSETS'));
    await failed.ctrl.start(KITTEN);
    expect([...denied.calls, ...failed.calls]).not.toContain('background');
  });

  it('D7：POST_NOTIFICATIONS 被拒（或請求拋錯）仍可放養，並標記 notificationDenied', async () => {
    for (const notif of [false, 'throw'] as const) {
      const t = setup({ notif });
      expect(await t.ctrl.start(KITTEN)).toEqual({ ok: true });
      expect(t.ctrl.getState()).toMatchObject({ phase: 'running', notificationDenied: true });
    }
  });

  it('D2：放養中不可再啟動（互斥）；叫回家後回 idle', async () => {
    const t = setup();
    await t.ctrl.start(KITTEN);
    const again = await t.ctrl.start(KITTEN);
    expect(again).toEqual({ ok: false, reason: 'busy' });
    expect(t.calls.filter((c) => c.startsWith('start:'))).toHaveLength(1);
    await t.ctrl.stop();
    expect(t.ctrl.getState()).toMatchObject({ phase: 'idle', kittenId: null });
    expect(t.calls.filter((c) => c === 'stop')).toHaveLength(1);
  });

  it('啟動失敗：回到 idle 並顯示錯誤，不殘留 running', async () => {
    const t = setup();
    t.setStartError(new Error('E_OVERLAY_ASSETS'));
    const r = await t.ctrl.start(KITTEN);
    expect(r.ok).toBe(false);
    expect(t.ctrl.getState().phase).toBe('idle');
    expect(t.ctrl.getState().error).toContain('放養失敗');
  });

  it('D7：冷啟動／回前景以原生狀態為單一真相（原生仍在放養 → running）', async () => {
    const t = setup({ status: { running: true, kittenId: 'k-1' } });
    await t.ctrl.refresh();
    expect(t.ctrl.getState()).toMatchObject({ phase: 'running', kittenId: 'k-1' });
    t.setStatus({ running: false, kittenId: null });
    await t.ctrl.refresh();
    expect(t.ctrl.getState().phase).toBe('idle');
  });

  it('通知列「叫牠回家」：原生事件回推後即時同步為 idle', async () => {
    const t = setup();
    await t.ctrl.start(KITTEN);
    t.emit({ running: false, kittenId: null, reason: 'notification-stop' });
    expect(t.ctrl.getState()).toMatchObject({ phase: 'idle', kittenId: null });
    t.emit({ running: true, kittenId: 'k-1', reason: 'started' });
    expect(t.ctrl.getState().phase).toBe('running');
  });

  it('重設／清除紀錄：放養中先 stopOverlay；未放養則不動作', async () => {
    const t = setup();
    expect(await t.ctrl.stopIfRunning()).toBe(false);
    expect(t.calls).not.toContain('stop');
    await t.ctrl.start(KITTEN);
    expect(await t.ctrl.stopIfRunning()).toBe(true);
    expect(t.calls).toContain('stop');
    expect(t.ctrl.getState().phase).toBe('idle');
  });

  it('重設時 JS 狀態尚未同步但原生仍在放養：以原生實況補停', async () => {
    const t = setup({ status: { running: true, kittenId: 'k-1' } });
    expect(t.ctrl.getState().phase).toBe('idle');
    expect(await t.ctrl.stopIfRunning()).toBe(true);
    expect(t.calls).toContain('stop');
  });

  it('stopIfRunning：原生 getOverlayStatus 查詢失敗時拋錯，不誤回 false', async () => {
    const t = setup();
    t.native.getOverlayStatus = async () => {
      throw new Error('binder dead');
    };
    await expect(t.ctrl.stopIfRunning()).rejects.toThrow('無法確認放養狀態');
  });

  it('stopIfRunning：原生 stopOverlay 失敗時拋錯，不誤回 true', async () => {
    const t = setup();
    await t.ctrl.start(KITTEN);
    t.native.stopOverlay = async () => {
      throw new Error('stop failed');
    };
    await expect(t.ctrl.stopIfRunning()).rejects.toThrow('叫回失敗');
  });

  it('格線預設為 4x6；startOverlay 的 config 傳入 presetId', async () => {
    const t = setup();
    expect(t.ctrl.getState().gridPreset).toBe('4x6');
    await t.ctrl.start(KITTEN);
    expect(t.startConfigs[0]?.presetId).toBe('4x6');
    expect(t.startConfigs[0]?.body).toEqual(KITTEN.body); // #349：體型版面原樣交給原生
    expect(t.startConfigs[0]?.look).toEqual(KITTEN.look); // #264：懸浮窗貼齊貓身
  });

  it('切換格線：記錄狀態並呼叫原生 updateGridPreset；之後啟動傳入新 presetId', async () => {
    const t = setup();
    await t.ctrl.setGridPreset('5x6');
    expect(t.ctrl.getState().gridPreset).toBe('5x6');
    expect(t.calls).toEqual(['grid:5x6']);
    await t.ctrl.start(KITTEN);
    expect(t.startConfigs[0]?.presetId).toBe('5x6');
    await t.ctrl.setGridPreset('4x5'); // 放養中即時同步
    expect(t.calls).toContain('grid:4x5');
    expect(t.ctrl.getState().gridPreset).toBe('4x5');
  });

  describe('記住格線（#421）', () => {
    const memory = (saved: string | null = null) => {
      const data = new Map<string, string>(saved === null ? [] : [[GRID_PRESET_STORAGE_KEY, saved]]);
      const store = createGridPresetStore({ getItem: async (k) => data.get(k) ?? null, setItem: async (k, v) => void data.set(k, v) });
      return { data, store };
    };

    it('選擇寫入裝置，重開後載入，放養時傳給原生', async () => {
      const m = memory();
      await setup({ gridPresetStore: m.store }).ctrl.setGridPreset('5x6');
      expect([...m.data]).toEqual([[GRID_PRESET_STORAGE_KEY, '5x6']]);
      const t = setup({ gridPresetStore: m.store });
      await t.ctrl.start(KITTEN); // 不等載入就放養，也要用存下來的格線
      expect([t.ctrl.getState().gridPreset, t.startConfigs[0]?.presetId]).toEqual(['5x6', '5x6']);
    });

    it.each([null, '', '9x9', '{"a":1}'])('沒有紀錄或內容無效（%s）時用 4x6', async (saved) => {
      const t = setup({ gridPresetStore: memory(saved).store });
      await t.ctrl.start(KITTEN);
      expect(t.startConfigs[0]?.presetId).toBe('4x6');
    });

    it('讀取失敗用 4x6，仍可放養', async () => {
      const t = setup({ gridPresetStore: { load: async () => { throw new Error('壞了'); }, save: async () => undefined } });
      expect(await t.ctrl.start(KITTEN)).toEqual({ ok: true });
      expect(t.startConfigs[0]?.presetId).toBe('4x6');
    });

    it('讀取途中已改選，以玩家的選擇為準', async () => {
      let finish!: (id: '4x5') => void;
      const t = setup({ gridPresetStore: { load: () => new Promise((r) => { finish = r; }), save: async () => undefined } });
      await t.ctrl.setGridPreset('5x6');
      finish('4x5');
      await t.ctrl.start(KITTEN);
      expect(t.startConfigs[0]?.presetId).toBe('5x6');
    });

    it('連續切換依序寫入；寫入失敗會提示，本次選擇仍有效', async () => {
      const saved: string[] = [];
      const t = setup({ gridPresetStore: { load: async () => null, save: async (id) => {
        if (id === '5x6') await new Promise((r) => setTimeout(r, 5));
        if (id === '4x6') throw new Error('空間不足');
        saved.push(id);
      } } });
      await Promise.all([t.ctrl.setGridPreset('5x6'), t.ctrl.setGridPreset('4x5')]);
      expect(saved).toEqual(['5x6', '4x5']);
      await t.ctrl.setGridPreset('4x6');
      expect(t.ctrl.getState()).toMatchObject({ gridPreset: '4x6', error: '格線設定未能儲存：空間不足' });
      expect(t.calls).toContain('grid:4x6');
    });
  });

  it('預覽格線：權限已開時以目前格線呼叫原生 previewGrid（在家與放養中皆可）', async () => {
    const t = setup();
    await t.ctrl.setGridPreset('4x5');
    await t.ctrl.previewGrid();
    expect(t.calls).toContain('preview:4x5');
    await t.ctrl.start(KITTEN);
    await t.ctrl.previewGrid();
    expect(t.calls.filter((c) => c === 'preview:4x5')).toHaveLength(2);
  });

  it('預覽格線：權限未開降級為授權提示，不呼叫原生預覽', async () => {
    const t = setup({ canDraw: false });
    await t.ctrl.previewGrid();
    expect(t.ctrl.getState().permissionRequired).toBe(true);
    expect(t.calls.some((c) => c.startsWith('preview:'))).toBe(false);
  });

  it('預覽格線：原生回 E_OVERLAY_PERMISSION 同樣降級；其他錯誤顯示訊息', async () => {
    const t = setup();
    t.setPreviewError(Object.assign(new Error('no perm'), { code: 'E_OVERLAY_PERMISSION' }));
    await t.ctrl.previewGrid();
    expect(t.ctrl.getState().permissionRequired).toBe(true);
    t.setPreviewError(new Error('boom'));
    await t.ctrl.previewGrid();
    expect(t.ctrl.getState().error).toContain('預覽格線失敗');
  });

  it('dispose 後不再處理原生事件', async () => {
    const t = setup();
    t.ctrl.dispose();
    t.emit({ running: true, kittenId: 'x', reason: 'late' });
    expect(t.ctrl.getState().phase).toBe('idle');
  });
});

describe('貓自己出門與叫回家（#370）', () => {
  const go = async () => true;
  const deferred = <T,>() => {
    let resolve!: (v: T) => void;
    const promise = new Promise<T>((r) => (resolve = r));
    return { promise, resolve };
  };
  const flush = () => new Promise<void>((r) => setTimeout(r, 0));

  it('判定成立：直接啟動，不詢問通知權限', async () => {
    const t = setup();
    expect(await t.ctrl.startOuting(KITTEN, go)).toBe(true);
    expect(t.calls).toEqual(['assets', 'prepare:RIV:2', 'start:k-1']);
    expect(t.ctrl.getState()).toMatchObject({ phase: 'running', kittenId: 'k-1', notificationDenied: false });
  });

  it('判定不成立：留在家；沒有懸浮窗權限時如實告知判定端，不顯示權限提示', async () => {
    const t = setup({ canDraw: false });
    const seen: boolean[] = [];
    expect(await t.ctrl.startOuting(KITTEN, async (can) => (seen.push(can), false))).toBe(false);
    expect(seen).toEqual([false]);
    expect(t.calls).toEqual([]);
    expect(t.ctrl.getState()).toMatchObject({ phase: 'idle', permissionRequired: false, error: null });
  });

  it.each([new Error('ForegroundServiceStartNotAllowed'), Object.assign(new Error('no perm'), { code: 'E_OVERLAY_PERMISSION' })])('系統拒絕啟動（%s）：留在家、畫面不顯示錯誤，之後仍可放養', async (err) => {
    const t = setup();
    t.setStartError(err);
    await expect(t.ctrl.startOuting(KITTEN, go)).rejects.toBe(err);
    expect(t.ctrl.getState()).toMatchObject({ phase: 'idle', kittenId: null, permissionRequired: false, error: null });
    t.setStartError(null);
    expect(await t.ctrl.start(KITTEN)).toEqual({ ok: true });
  });

  it('重複觸發、已在放養中：不再判定也不重複啟動', async () => {
    const t = setup();
    let asked = 0;
    const decide = async () => ((asked += 1), true);
    expect(await Promise.all([t.ctrl.startOuting(KITTEN, decide), t.ctrl.startOuting(KITTEN, decide)])).toEqual([true, false]);
    expect(await t.ctrl.startOuting(KITTEN, decide)).toBe(false);
    expect(asked).toBe(1);
    expect(t.calls.filter((c) => c.startsWith('start:'))).toHaveLength(1);
  });

  it('畫面未同步但原生已在放養：同步為放養中，不判定', async () => {
    const t = setup({ status: { running: true, kittenId: 'k-1' } });
    expect(
      await t.ctrl.startOuting(KITTEN, async () => {
        throw new Error('不應判定');
      }),
    ).toBe(false);
    expect(t.ctrl.getState()).toMatchObject({ phase: 'running', kittenId: 'k-1' });
  });

  it('啟動送出後、完成前收到原生停止：回到在家，不誤留在放養中', async () => {
    const t = setup();
    t.native.startOverlay = async () => t.emit({ running: false, kittenId: 'k-1', reason: 'load-failed' });
    expect(await t.ctrl.startOuting(KITTEN, go)).toBe(false);
    expect(t.ctrl.getState().phase).toBe('idle');
    expect(await t.ctrl.start(KITTEN)).toEqual({ ok: false, reason: 'stopped' });
    expect(t.ctrl.getState().phase).toBe('idle');
  });

  it('前一次放養遲到的停止事件：不影響這次啟動', async () => {
    const t = setup();
    const start = t.native.startOverlay;
    t.native.startOverlay = async (json) => {
      await start(json);
      t.emit({ running: false, kittenId: 'k-1', reason: 'js-stop' });
    };
    expect(await t.ctrl.start(KITTEN)).toEqual({ ok: true });
    expect(t.ctrl.getState().phase).toBe('running');
  });

  it('判定途中重置：等判定結束後取消，不啟動也不記為叫回家', async () => {
    const t = setup();
    const d = deferred<boolean>();
    const outing = t.ctrl.startOuting(KITTEN, () => d.promise);
    const stopped = t.ctrl.stopIfRunning();
    await flush();
    d.resolve(true);
    expect(await outing).toBe(false);
    expect(await stopped).toBe(false);
    expect(t.calls.some((c) => c.startsWith('start:'))).toBe(false);
    expect(t.called).toEqual([]);
  });

  it('重置查詢原生狀態期間貓剛好要出門：仍會停下', async () => {
    const t = setup();
    const stopped = t.ctrl.stopIfRunning();
    await Promise.resolve();
    void t.ctrl.startOuting(KITTEN, go);
    await stopped;
    await flush();
    expect(t.ctrl.getState().phase).toBe('idle');
    expect((await t.native.getOverlayStatus()).running).toBe(false);
  });

  it('啟動已送出時叫回家：等啟動完成再停下，並記為叫回家', async () => {
    const t = setup();
    const d = deferred<void>();
    const start = t.native.startOverlay;
    t.native.startOverlay = async (json) => {
      await d.promise;
      await start(json);
    };
    const started = t.ctrl.start(KITTEN);
    await flush();
    const stopped = t.ctrl.stop();
    d.resolve();
    await Promise.all([started, stopped]);
    expect(t.calls.slice(-2)).toEqual(['start:k-1', 'stop']);
    expect(t.ctrl.getState()).toMatchObject({ phase: 'idle', kittenId: null });
    expect(t.called).toEqual(['k-1']);
  });

  it('還沒出門就取消（手動放養或自己出門）：不啟動，也不記為叫回家', async () => {
    for (const leave of [(c: OverlayController) => c.start(KITTEN), (c: OverlayController) => c.startOuting(KITTEN, go)]) {
      const t = setup();
      const d = deferred<string>();
      t.native.prepareOverlayAssets = () => d.promise;
      const started = leave(t.ctrl);
      await flush();
      const stopped = t.ctrl.stop();
      d.resolve('');
      await Promise.all([started, stopped]);
      expect(t.startConfigs).toEqual([]);
      expect(t.ctrl.getState().phase).toBe('idle');
      expect(t.called).toEqual([]);
    }
  });

  it('玩家叫牠回家：App 按鈕與通知按鈕各記一次', async () => {
    const t = setup();
    await t.ctrl.start(KITTEN);
    await t.ctrl.stop();
    expect(t.called).toEqual(['k-1']);
    await t.ctrl.start(KITTEN);
    t.emit({ running: false, kittenId: 'k-1', reason: 'notification-stop' });
    expect(t.called).toEqual(['k-1', 'k-1']);
  });

  it('拖進小房子回家：原生事件回推後記為叫回家並回到待命（#370）', async () => {
    const t = setup();
    await t.ctrl.start(KITTEN);
    t.emit({ running: false, kittenId: 'k-1', reason: 'drag-home' });
    expect(t.called).toEqual(['k-1']);
    expect(t.ctrl.getState()).toMatchObject({ phase: 'idle', kittenId: null });
  });

  it('重置與換貓的停止、系統停止、停止失敗：都不記為叫回家', async () => {
    const t = setup();
    await t.ctrl.start(KITTEN);
    await t.ctrl.stopIfRunning();
    t.emit({ running: false, kittenId: 'k-1', reason: 'js-stop' });
    await t.ctrl.start(KITTEN);
    t.emit({ running: false, kittenId: 'k-1', reason: 'permission-revoked' });
    await t.ctrl.start(KITTEN);
    t.native.stopOverlay = async () => {
      throw new Error('stop failed');
    };
    await t.ctrl.stop();
    expect(t.called).toEqual([]);
  });

  it('自己回家吃喝：放養中記一次並回到待命；停止進行中（重置、換貓）不記', async () => {
    const t = setup();
    await t.ctrl.start(KITTEN);
    t.emit({ running: false, kittenId: 'k-1', reason: 'self-feeding' });
    expect(t.fed).toEqual(['k-1']);
    expect(t.ctrl.getState()).toMatchObject({ phase: 'idle', kittenId: null });
    await t.ctrl.start(KITTEN);
    t.native.stopOverlay = async () => t.emit({ running: false, kittenId: 'k-1', reason: 'self-feeding' });
    await t.ctrl.stopIfRunning();
    expect(t.fed).toEqual(['k-1']);
    expect(t.called).toEqual([]);
  });

  it('手動放養與自己出門：都在啟動懸浮窗前通知一次', async () => {
    const t = setup();
    await t.ctrl.start(KITTEN);
    await t.ctrl.stop();
    await t.ctrl.startOuting(KITTEN, async () => true);
    expect(t.departing).toHaveLength(2);
    expect(t.departing[0]).not.toContain('start:k-1');
    expect(t.calls.slice(t.departing[1]!.length)).toEqual(['start:k-1']);
  });
});

describe('放養通知內文（#380）', () => {
  const sent = (t: ReturnType<typeof setup>) => t.calls.filter((c) => c.startsWith('status:'));

  it('在家不送；啟動時一併帶出；放養中有變才送', async () => {
    const t = setup();
    t.ctrl.setStatusText('A');
    expect(sent(t)).toEqual([]);
    await t.ctrl.start(KITTEN);
    expect(t.startConfigs[0]!.statusText).toBe('A');
    t.ctrl.setStatusText('A');
    await t.ctrl.refresh();
    expect(sent(t)).toEqual([]);
    t.ctrl.setStatusText('B');
    t.ctrl.setStatusText('B');
    expect(sent(t)).toEqual(['status:B']);
    await t.ctrl.stop();
    t.ctrl.setStatusText('C');
    expect(sent(t)).toEqual(['status:B']);
  });

  it('啟動途中變動的數值在啟動完成後補送', async () => {
    const t = setup();
    t.ctrl.setStatusText('A');
    const start = t.native.startOverlay;
    t.native.startOverlay = async (json) => {
      await start(json);
      t.ctrl.setStatusText('B');
    };
    await t.ctrl.start(KITTEN);
    expect(sent(t)).toEqual(['status:B']);
  });

  it('App 重新載入時貓已在桌面：同步後送出目前數值', async () => {
    const t = setup({ status: { running: true, kittenId: 'k-1' } });
    t.ctrl.setStatusText('A');
    await t.ctrl.refresh();
    expect(sent(t)).toEqual(['status:A']);
  });

  it('尚無數值或舊版 APK 沒有此方法時照常放養', async () => {
    const t = setup();
    delete t.native.updateStatusText;
    expect(await t.ctrl.start(KITTEN)).toEqual({ ok: true });
    expect(t.startConfigs[0]).not.toHaveProperty('statusText');
    expect(() => t.ctrl.setStatusText('A')).not.toThrow();
  });
});

describe('TC-DOOR-07 吃完再出門（#405）', () => {
  /** 貓在外面後自己回家吃喝；`app.bg` 為 App 是否在背景。 */
  const ate = async () => {
    const t = setup();
    const app = { bg: true, slot: 0, again: 0, go: true as boolean, during: async () => {} };
    const attempt = (trigger: OutingTrigger, kitten: typeof KITTEN | null = KITTEN) =>
      t.ctrl.tryOuting(trigger, kitten, {
        inBackground: () => app.bg,
        checkSlot: async () => (app.slot++, true),
        checkAgain: async (permitted) => {
          app.again++;
          await app.during();
          return permitted && app.bg && app.go;
        },
      });
    const leave = (reason: string) => {
      t.setStatus({ running: false, kittenId: null });
      t.emit({ running: false, kittenId: 'k-1', reason });
    };
    await t.ctrl.start(KITTEN);
    leave('self-feeding');
    t.calls.length = 0;
    return { ...t, app, attempt, leave };
  };

  it('停留時間到才檢查並出門；等待期間不做一般時段判定', async () => {
    const t = await ate();
    expect(await t.attempt('background')).toBe(false);
    expect(await t.attempt('slot')).toBe(false);
    expect(t.app).toMatchObject({ slot: 0, again: 0 });
    expect(await t.attempt('out_again')).toBe(true);
    expect(t.app).toMatchObject({ slot: 0, again: 1 });
    expect(t.ctrl.getState().phase).toBe('running');
    expect(t.calls).not.toContain('background');
    expect(t.byItself).toEqual([false, true]);
  });

  it('到時在前景：不出門，下次進入背景才檢查一次', async () => {
    const t = await ate();
    t.app.bg = false;
    expect(await t.attempt('out_again')).toBe(false);
    expect(t.app.again).toBe(0);
    t.app.bg = true;
    t.app.go = false;
    expect(await t.attempt('background')).toBe(false);
    expect(t.app).toMatchObject({ slot: 0, again: 1 });
    expect(await t.attempt('background')).toBe(true);
    expect(t.app).toMatchObject({ slot: 1, again: 1 });
  });

  it('檢查途中回到前景：留到下次進入背景', async () => {
    const t = await ate();
    t.app.during = async () => void (t.app.bg = false);
    expect(await t.attempt('out_again')).toBe(false);
    t.app.during = async () => {};
    t.app.bg = true;
    expect(await t.attempt('background')).toBe(true);
    expect(t.app).toMatchObject({ slot: 0, again: 2 });
  });

  it('同時收到新時段與停留時間到：只檢查、只啟動一次', async () => {
    const t = await ate();
    expect(await Promise.all([t.attempt('out_again'), t.attempt('slot'), t.attempt('background')])).toEqual([true, false, false]);
    expect(t.app).toMatchObject({ slot: 0, again: 1 });
    expect(t.calls.filter((c) => c.startsWith('start:'))).toHaveLength(1);
  });

  it('沒有懸浮窗權限：留在家，不顯示提示', async () => {
    const t = await ate();
    t.setCanDraw(false);
    expect(await t.attempt('out_again')).toBe(false);
    expect(t.ctrl.getState()).toMatchObject({ phase: 'idle', permissionRequired: false, error: null });
  });

  it('系統拒絕啟動：留在家，不重試', async () => {
    const t = await ate();
    t.setStartError(new Error('FGS 啟動被拒'));
    await expect(t.attempt('out_again')).rejects.toThrow('FGS 啟動被拒');
    expect(t.ctrl.getState().phase).toBe('idle');
    expect(await t.attempt('out_again')).toBe(false);
    expect(t.app.again).toBe(1);
  });

  type Ate = Awaited<ReturnType<typeof ate>>;
  it.each<[string, (t: Ate) => unknown]>([
    ['玩家叫回', (t) => t.ctrl.stop()],
    ['重置或換貓（停止放養）', (t) => t.ctrl.stopIfRunning()],
    ['找不到貓', (t) => t.attempt('slot', null)],
    ['已是別隻貓', (t) => t.attempt('out_again', { ...KITTEN, kittenId: 'k-2' })],
    ['通知叫回', (t) => t.leave('notification-stop')],
    ['拖進小房子', (t) => t.leave('drag-home')],
    ['手動再放養後由系統停止', async (t) => {
      await t.ctrl.start(KITTEN);
      t.leave('system');
    }],
  ])('%s：取消等待', async (_label, cancel) => {
    const t = await ate();
    await cancel(t);
    expect(await t.attempt('out_again')).toBe(false);
    expect(t.app).toMatchObject({ slot: 0, again: 0 });
  });

  it('檢查途中重置：不出門', async () => {
    const t = await ate();
    let stopping: Promise<unknown> = Promise.resolve();
    t.app.during = async () => void (stopping = t.ctrl.stopIfRunning());
    expect(await t.attempt('out_again')).toBe(false);
    await stopping;
    expect(t.calls.filter((c) => c.startsWith('start:'))).toEqual([]);
    expect(t.ctrl.getState().phase).toBe('idle');
  });

  it('再出門後又回家吃喝：重新等待', async () => {
    const t = await ate();
    expect(await t.attempt('out_again')).toBe(true);
    t.leave('self-feeding');
    expect(await t.attempt('background')).toBe(false);
    expect(await t.attempt('out_again')).toBe(true);
    expect(t.app).toMatchObject({ slot: 0, again: 2 });
  });

  it('自己回家玩球：同樣等停留時間到才再出門', async () => {
    const t = await ate();
    expect(await t.attempt('out_again')).toBe(true);
    t.delays.length = 0;
    t.leave('self-toy');
    await flush();
    expect(t.delays).toHaveLength(1);
    expect(await t.attempt('slot')).toBe(false);
    expect(await t.attempt('out_again')).toBe(true);
  });

  it('停留時間自回家時刻起算：扣掉已過的時間，最少 0、最多一次完整停留', async () => {
    const t = await ate();
    await flush();
    expect(t.delays).toEqual([300_000]);
    for (const [passed, delay] of [[20_000, 280_000], [400_000, 0], [-50_000, 300_000]] as const) {
      t.time.now = RETURNED_AT;
      expect(await t.attempt('out_again')).toBe(true);
      t.time.now = RETURNED_AT + passed;
      t.leave('self-feeding');
      await flush();
      expect(t.delays.at(-1)).toBe(delay);
    }
  });

  it('休眠讓原生計時順延：進入背景時停留時間已過就檢查', async () => {
    const t = await ate();
    await flush();
    t.time.now = RETURNED_AT + 299_999;
    expect(await t.attempt('background')).toBe(false);
    t.time.now = RETURNED_AT + 300_000;
    expect(await t.attempt('background')).toBe(true);
    expect(t.app).toMatchObject({ slot: 0, again: 1 });
  });

  it.each<[string, () => Promise<HomeStay | null>]>([
    ['沒有記錄成功', async () => null],
    ['記錄拋錯', async () => Promise.reject(new Error('boom'))],
  ])('%s：不排再出門，恢復一般時段判定', async (_label, stay) => {
    const t = await ate();
    expect(await t.attempt('out_again')).toBe(true);
    t.delays.length = 0;
    t.home.stay = stay;
    t.leave('self-feeding');
    await flush();
    expect(t.delays).toEqual([]);
    expect(await t.attempt('out_again')).toBe(false);
    expect(await t.attempt('slot')).toBe(true);
    expect(t.app).toMatchObject({ slot: 1, again: 1 });
  });

  it('等待記錄結果時不做時段判定；途中重置就不排定', async () => {
    const t = await ate();
    expect(await t.attempt('out_again')).toBe(true);
    t.delays.length = 0;
    let done: (s: HomeStay) => void = () => {};
    t.home.stay = () => new Promise((r) => (done = r));
    t.leave('self-feeding');
    expect(await t.attempt('slot')).toBe(false);
    expect(t.app.slot).toBe(0);
    await t.ctrl.stopIfRunning();
    done(STAY);
    await flush();
    expect(t.delays).toEqual([]);
  });

  it('玩家叫回：不排再出門', async () => {
    const t = setup();
    await t.ctrl.start(KITTEN);
    await t.ctrl.stop();
    await flush();
    expect(t.called).toEqual(['k-1']);
    expect(t.delays).toEqual([]);
  });

  it('舊版 APK 沒有排程方法：不拋錯，仍可由原生事件再出門', async () => {
    const t = await ate();
    expect(await t.attempt('out_again')).toBe(true);
    delete t.native.scheduleOutAgain;
    t.leave('self-feeding');
    await flush();
    expect(await t.attempt('out_again')).toBe(true);
  });
});

describe('答應回家玩：returnToPlay（#421）', () => {
  const outside = async () => {
    const t = setup();
    await t.ctrl.start(KITTEN);
    t.calls.length = 0;
    let again = 0;
    const attempt = (trigger: OutingTrigger) =>
      t.ctrl.tryOuting(trigger, KITTEN, { inBackground: () => true, checkSlot: async () => false, checkAgain: async () => (again++, true) });
    return { ...t, attempt, again: () => again };
  };

  it('結束桌面顯示、不重複記錄回家，停留時間到再出門；晚到的停止事件不影響', async () => {
    const t = await outside();
    t.time.now = RETURNED_AT + 1_000;
    expect(await t.ctrl.returnToPlay('k-1', STAY)).toBe(true);
    await flush();
    t.emit({ running: false, kittenId: 'k-1', reason: 'js' });
    expect(t.calls).toEqual(['stop']);
    expect(t.ctrl.getState().phase).toBe('idle');
    expect([t.called, t.fed]).toEqual([[], []]);
    expect(t.delays).toEqual([299_000]);
    expect(await t.attempt('slot')).toBe(false);
    expect(t.again()).toBe(0);
    expect(await t.attempt('out_again')).toBe(true);
  });

  it('停止失敗：回報 false，不排再出門', async () => {
    const t = await outside();
    t.home.stopError = new Error('boom');
    expect(await t.ctrl.returnToPlay('k-1', STAY)).toBe(false);
    await flush();
    expect(t.delays).toEqual([]);
    expect(t.ctrl.getState()).toMatchObject({ phase: 'running', error: '叫回失敗：boom' });
  });
});

describe('首頁丟玩具時貓在哪裡（#421）', () => {
  it('出門與回家途中算忙碌，出去後算在外面；停不掉仍在外面', async () => {
    const t = setup();
    const seen: string[] = [];
    t.ctrl.subscribe((s) => {
      const phase = outingPhaseOf(s.phase);
      if (seen.at(-1) !== phase) seen.push(phase);
    });
    await t.ctrl.start(KITTEN);
    expect(seen).toEqual(['home', 'busy', 'out']);
    await t.ctrl.returnToPlay('k-1', STAY);
    expect(seen).toEqual(['home', 'busy', 'out', 'busy', 'home']);
    await t.ctrl.start(KITTEN);
    t.home.stopError = new Error('boom');
    await t.ctrl.returnToPlay('k-1', STAY);
    expect(outingPhaseOf(t.ctrl.getState().phase)).toBe('out');
    expect(outingPhaseOf(undefined)).toBe('home');
  });

  const app = readFileSync(join(import.meta.dirname, '..', 'src', 'App.tsx'), 'utf8');
  it.each<[string, RegExp]>([
    ['以放養狀態判斷貓在哪，丟玩具時說明貓在外面', /outing: \{\s+phase: \(\) => outingPhaseOf\(overlayRef\.current\?\.getState\(\)\.phase\),\s+throwToy: \(\) => petCare\.throwToy\('away'\),/],
    ['答應後結束桌面顯示並帶停留時間', /bringHome: \(stay\) => overlayRef\.current\?\.returnToPlay\(adoptedId, stay\) \?\? Promise\.resolve\(false\),/],
    ['切到背景就取消，貓在外面時也會聽', /setHome\(ctrl\.getState\(\)\);[^}]*if \(st === 'background'\) ctrl\.cancelQueuedToy\(\);[\s\S]*?\}, \[adoptedId\]\);/],
    ['玩家送出門時取消', /cancelQueuedToy\(\);\s+void overlayRef\.current\?\.start\(kitten\);/],
    ['貓自己出門時取消', /onDeparting: \(\) => \{\s+homeRef\.current\?\.cancelQueuedToy\(\);[^\n]*\s+return petCare\.beginOuting\(\);/],
    ['重置時先取消', /const doReset = [^}]*\}[^}]*homeRef\.current\?\.cancelQueuedToy\(\);/],
    ['清除資料重來時先取消', /const clearAllAndRestart = [^}]*homeRef\.current\?\.cancelQueuedToy\(\);/],
  ])('App 接線：%s', (_name, re) => expect(app).toMatch(re));
});

describe('取走暫存的回家紀錄（#421）', () => {
  const stored = ['self-feeding', 'drag-home', 'notification-stop', 'js-stop', 'self-toy'].map((reason, at) => ({ kittenId: 'k-1', reason, at }));

  it('原生原因轉成回家原因，不認得的丟棄；寫進日記後才清除', async () => {
    const cleared: number[] = [];
    const save = vi.fn(async () => {
      expect(cleared).toEqual([]);
      return true;
    });
    await takePendingReturns({ getPendingReturns: async () => stored, clearPendingReturns: async (through) => void cleared.push(through) }, save);
    expect(save).toHaveBeenCalledWith([
      { kittenId: 'k-1', how: 'self_feeding', at: 0 },
      { kittenId: 'k-1', how: 'called', at: 1 },
      { kittenId: 'k-1', how: 'called', at: 2 },
      { kittenId: 'k-1', how: 'self_toy', at: 4 },
    ]);
    expect(cleared).toEqual([4]);
  });

  it('日記寫入失敗就留著，下次再補', async () => {
    const clearPendingReturns = vi.fn(async () => undefined);
    await takePendingReturns({ getPendingReturns: async () => stored, clearPendingReturns }, async () => false);
    expect(clearPendingReturns).not.toHaveBeenCalled();
  });

  it('沒有原生模組、舊版 APK 或沒有紀錄時不動日記', async () => {
    const save = vi.fn(async () => true);
    await takePendingReturns(null, save);
    await takePendingReturns({}, save);
    await takePendingReturns({ getPendingReturns: async () => [] }, save);
    expect(save).not.toHaveBeenCalled();
  });
});
