import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SIDE_SLOT_NAMES, SIDE_WALK_LOAD_OPTIONS, slotUniqueName as pkgSlotUniqueName } from '@shinuan/cat-compositor';
import { SIDE_WALK_SPEED_DEFAULT } from '@shinuan/cat-rive-bridge';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { buildOverlayAssets, buildSlotUriMap, overlayBodyOf, SAFE_UNIQUE_NAME } from '../src/overlay/overlay-assets';
import { BASE_SLOT_NAMES as SLOT_NAMES, POSE_SLOT_NAMES, slotUniqueName } from '../src/rive-stage/contract';

const slots = SLOT_NAMES.map((slot) => ({ slot, fileUri: `file:///data/cache/${slot}.png` }));

describe('overlay-assets（#248，PIT-015：17 槽 uniqueName 映射完整）', () => {
  it('17 槽皆映射到 slotUniqueName(slot)，uniqueName 通過原生名稱檢查且不重複', () => {
    const map = buildSlotUriMap(slots);
    expect(SLOT_NAMES).toHaveLength(17);
    expect(Object.keys(map)).toHaveLength(17);
    for (const s of slots) {
      const key = slotUniqueName(s.slot);
      expect(SAFE_UNIQUE_NAME.test(key)).toBe(true);
      expect(map[key]).toBe(s.fileUri);
    }
  });

  it('overlayBodyOf：短腿為 1 並帶畫布比例位移；其他體型與缺值為 0', () => {
    expect(overlayBodyOf({ body: 'short_legs' })).toEqual({ shapeIndex: 1, otherDy: 95 / 1024, torsoDy: 35 / 1024 });
    for (const a of [{ body: 'normal' }, { body: 'giant_fluffy' }, { body: 'x' }, {}, null, undefined]) {
      expect(overlayBodyOf(a)).toEqual({ shapeIndex: 0, otherDy: 0, torsoDy: 0 });
    }
  });

  it('缺槽、非 file:// 皆拋錯（不得靜默少一槽）', () => {
    expect(() => buildSlotUriMap(slots.slice(1))).toThrow(/缺少槽位/);
    expect(() => buildSlotUriMap([{ slot: SLOT_NAMES[0]!, fileUri: '/abs/path.png' }, ...slots.slice(1)])).toThrow(/file:\/\//);
  });

  it('buildOverlayAssets：.riv 轉 base64，並帶 17 槽映射', async () => {
    const payload = await buildOverlayAssets({} as never, {
      loadRivBytes: async () => new Uint8Array([72, 105]),
      getStageSlots: async () => slots as never,
    });
    expect(payload.rivSource).toBe('SGk=');
    expect(Object.keys(payload.slotFileUris)).toHaveLength(17);
  });

  it('24 槽：姿勢槽 18..24 uniqueName 與 Kotlin 完全一致，17 槽舊流程不變（PIT-015）', () => {
    const poseSlots = POSE_SLOT_NAMES.map((slot) => ({ slot, fileUri: `file:///data/cache/${slot}.png` }));
    const map = buildSlotUriMap([...slots, ...poseSlots]);
    expect(Object.keys(map)).toHaveLength(24);
    expect(POSE_SLOT_NAMES.map((s) => slotUniqueName(s))).toEqual([
      'slot_pose_sleep_curl-18',
      'slot_pose_jump_leap-19',
      'slot_pose_belly_roll-20',
      'slot_pose_loaf-21',
      'slot_pose_play-22',
      'slot_pose_side_sleep-23',
      'slot_pose_stretch-24',
    ]);
    for (const s of poseSlots) {
      expect(SAFE_UNIQUE_NAME.test(slotUniqueName(s.slot))).toBe(true);
      expect(map[slotUniqueName(s.slot)]).toBe(s.fileUri);
    }
    expect(Object.keys(buildSlotUriMap(slots))).toHaveLength(17);
  });

  it('姿勢槽只給部分時拋錯（不得靜默略過）', () => {
    const partial = POSE_SLOT_NAMES.slice(0, 2).map((slot) => ({ slot, fileUri: `file:///x/${slot}.png` }));
    expect(() => buildSlotUriMap([...slots, ...partial])).toThrow(/姿勢槽不齊全/);
  });

  const posed = [...slots, ...POSE_SLOT_NAMES.map((slot) => ({ slot, fileUri: `file:///data/cache/${slot}.png` }))];
  const sided = SIDE_SLOT_NAMES.map((slot) => ({ slot: slot as never, fileUri: `file:///data/cache/${slot}.png` }));

  it('#292：44 槽通過；43 槽、錯名、只有側面缺姿勢槽皆拒絕', () => {
    expect(Object.keys(buildSlotUriMap([...posed, ...sided]))).toHaveLength(44);
    expect(() => buildSlotUriMap([...posed, ...sided.slice(1)])).toThrow(/側面槽/);
    expect(() => buildSlotUriMap([...posed, ...sided, { slot: 'slot_side_nope' as never, fileUri: 'file:///x.png' }])).toThrow(/不認得的槽位/);
    expect(() => buildSlotUriMap([...slots, ...sided])).toThrow(/姿勢槽不齊全/);
  });

  it('#292：Kotlin OverlaySlots 名單與 sideWalkSpeed 預設值與 TS 一致', () => {
    const dir = join(__dirname, '../android/app/src/main/java/com/shinuan/vslice/overlay');
    const kt = readFileSync(join(dir, 'OverlaySlots.kt'), 'utf8');
    const list = (name: string) => [...kt.split(`val ${name}`)[1]!.split(')')[0]!.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
    expect(list('BASE_UNIQUE_NAMES')).toEqual(SLOT_NAMES.map((s) => slotUniqueName(s)));
    expect(list('POSE_UNIQUE_NAMES')).toEqual(POSE_SLOT_NAMES.map((s) => slotUniqueName(s)));
    expect(list('SIDE_UNIQUE_NAMES')).toEqual(SIDE_SLOT_NAMES.map((s) => pkgSlotUniqueName(s)));
    const speed = /const val SIDE_WALK_SPEED_DEFAULT = ([\d.]+)f/.exec(readFileSync(join(dir, 'OverlayPlayback.kt'), 'utf8'));
    expect(Number(speed?.[1])).toBe(SIDE_WALK_SPEED_DEFAULT);
  });

  it('資產載入失敗會向上拋出（由狀態機轉為放養失敗）', async () => {
    await expect(
      buildOverlayAssets({} as never, {
        loadRivBytes: async () => {
          throw new Error('riv-sha');
        },
        getStageSlots: async () => slots as never,
      }),
    ).rejects.toThrow('riv-sha');
  });
});

describe('D3 放養素材與側面退回（派工包 §5.4）', () => {
  const ON = { enabled: true, resolution: 512 } as const;
  const front = [...SLOT_NAMES, ...POSE_SLOT_NAMES].map((slot) => ({ slot, fileUri: `file:///data/cache/${slot}.png` }));
  const side = SIDE_SLOT_NAMES.map((slot) => ({ slot: slot as never, fileUri: `file:///data/cache/${slot}.png` }));
  const loadRivBytes = async (): Promise<Uint8Array> => new Uint8Array([1]);
  let warn: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });
  afterEach(() => warn.mockRestore());

  const count = (p: { slotFileUris: Readonly<Record<string, string>> }): number => Object.keys(p.slotFileUris).length;

  it('未指定時使用三端共用選項', async () => {
    const getStageSlots = vi.fn(async () => front as never);
    await buildOverlayAssets({} as never, { loadRivBytes, getStageSlots });
    expect(getStageSlots.mock.calls).toEqual([[{}, SIDE_WALK_LOAD_OPTIONS]]);
  });

  it('側面齊全：44 槽', async () => {
    const payload = await buildOverlayAssets({} as never, { loadRivBytes, sideOptions: ON, getStageSlots: async () => [...front, ...side] as never });
    expect(count(payload)).toBe(44);
    expect(warn).not.toHaveBeenCalled();
  });

  it.each([
    ['取圖失敗', async (): Promise<never> => { throw new Error('compose'); }],
    ['側面槽不齊', async () => [...front, ...side.slice(1)]],
  ])('側面%s：記一次警告，改帶正面', async (_n, first) => {
    const getStageSlots = vi.fn(async (_v: unknown, o: { enabled: boolean }) => (o.enabled ? await first() : front) as never);
    const payload = await buildOverlayAssets({} as never, { loadRivBytes, sideOptions: ON, getStageSlots });
    expect(count(payload)).toBe(24);
    expect(getStageSlots.mock.calls.map((c) => c[1].enabled)).toEqual([true, false]);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('已取消：不重試', async () => {
    const getStageSlots = vi.fn(async () => {
      throw new Error('cancelled');
    });
    await expect(
      buildOverlayAssets({} as never, { loadRivBytes, sideOptions: ON, getStageSlots, isCancelled: () => true }),
    ).rejects.toThrow('cancelled');
    expect(getStageSlots).toHaveBeenCalledTimes(1);
    expect(warn).not.toHaveBeenCalled();
  });

  it('正面也失敗：拋出；.riv 失敗不重取槽位', async () => {
    const getStageSlots = vi.fn(async () => {
      throw new Error('compose');
    });
    await expect(buildOverlayAssets({} as never, { loadRivBytes, sideOptions: ON, getStageSlots })).rejects.toThrow('compose');
    expect(getStageSlots).toHaveBeenCalledTimes(2);

    const ok = vi.fn(async () => front as never);
    await expect(
      buildOverlayAssets({} as never, { loadRivBytes: async () => { throw new Error('riv-sha'); }, sideOptions: ON, getStageSlots: ok }),
    ).rejects.toThrow('riv-sha');
    expect(ok).toHaveBeenCalledTimes(1);
  });
});
