/** 畫面用非同步 hooks：卡片圖 URI、舞台槽位（只在 id 相符時才交給 CatStage，避免換貓時以舊槽位重掛）。 */
import { useEffect, useState } from 'react';
import type { KittenView } from '@shinuan/adoption-flow';
import { SIDE_SLOT_NAMES, SIDE_WALK_LOAD_OPTIONS, runWithSideFallback, type SideLoadOptions } from '@shinuan/cat-compositor';
import type { EncodedSideSlot, EncodedSlot } from '../compose/kitten-compositor';
import { cancelComposeGroup, getCardImageUri, getStageImages, getStillCatUri, isComposeCancelled, newComposeGroupId, rememberStillCat, type BodyLevel } from '../compose/compose-service';
import { STAGE_TIMING } from '../perf/stage-timing-runtime';
import { createLevelSwap, type LevelSwap, type LevelSwapState } from '../rive-stage/level-swap';

export type AsyncValue<T> = { status: 'loading' } | { status: 'ok'; value: T } | { status: 'error'; message: string };

const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export function useCardUri(view: KittenView): AsyncValue<string> {
  const id = view.kitten.kittenId;
  const [res, setRes] = useState<{ id: string; v: AsyncValue<string> } | null>(null);
  useEffect(() => {
    let cancelled = false;
    let settled = false;
    const group = newComposeGroupId('card');
    getCardImageUri(view, group).then(
      (uri) => {
        settled = true;
        if (!cancelled) setRes({ id, v: { status: 'ok', value: uri } });
      },
      (e: unknown) => {
        settled = true;
        // 原生取消（ERR_COMPOSE_CANCELLED）靜默吞掉，不顯示錯誤畫面
        if (!cancelled && !isComposeCancelled(e)) setRes({ id, v: { status: 'error', message: msg(e) } });
      },
    );
    return () => {
      cancelled = true;
      if (!settled) cancelComposeGroup(group);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return res && res.id === id ? res.v : { status: 'loading' };
}

/** 交給舞台的槽位：正面與姿勢槽，側走可用時另含側面槽。 */
export type StageInjectSlot = EncodedSlot | EncodedSideSlot;

const warnSideFallback = (error: unknown): void => console.warn(`側面圖無法使用，改用正面圖：${msg(error)}`);

/** 取舞台槽位；側面圖失敗時改取正面圖一次（#292）。取消時原樣拋出。 */
export function loadStageSlots(
  view: KittenView,
  group: string,
  isCancelled: () => boolean = () => false,
  options: Partial<SideLoadOptions> = SIDE_WALK_LOAD_OPTIONS,
  level: BodyLevel = 0,
): Promise<StageInjectSlot[]> {
  return runWithSideFallback(
    options,
    async (side) => {
      const images = await getStageImages(view, group, side, level);
      return [...images.slots, ...images.sideSlots];
    },
    { isCancelled: (e) => isCancelled() || isComposeCancelled(e), onFallback: warnSideFallback },
  );
}

/** 舞台載入含側面槽失敗時，只帶正面重新載入一次（#292）。 */
export function mountWithSideFallback<T>(
  slots: readonly StageInjectSlot[],
  mount: (slots: readonly StageInjectSlot[]) => Promise<T>,
  isCancelled: () => boolean,
): Promise<T> {
  const isSide = (s: StageInjectSlot): boolean => (SIDE_SLOT_NAMES as readonly string[]).includes(s.slot);
  return runWithSideFallback(
    { enabled: slots.some(isSide) },
    (side) => mount(side.enabled ? slots : slots.filter((s) => !isSide(s))),
    { isCancelled, onFallback: warnSideFallback },
  );
}

export interface StageSlotsResult extends LevelSwapState<StageInjectSlot> {
  /** 換等級的控制；尚未開始載入時為 null。 */
  swap: LevelSwap | null;
}

/** 最近一次成功交給舞台的等級；貓家重新開啟而新等級做圖失敗時沿用。 */
let lastStage: { readonly id: string; readonly level: BodyLevel } | null = null;

/** 舞台槽位；`level` 是掛載當下的體型等級，之後的改變由呼叫端交給 `swap`。 */
export function useStageSlots(view: KittenView | null, level: BodyLevel = 0): StageSlotsResult {
  const id = view ? view.kitten.kittenId : null;
  const [res, setRes] = useState<{ id: string; swap: LevelSwap; state: LevelSwapState<StageInjectSlot> } | null>(null);
  useEffect(() => {
    if (!view || id === null) return undefined;
    let shown = false;
    const swap: LevelSwap = createLevelSwap<StageInjectSlot>(level, {
      load(next) {
        let cancelled = false;
        const group = newComposeGroupId('stage');
        return {
          slots: loadStageSlots(view, group, () => cancelled, SIDE_WALK_LOAD_OPTIONS, next).then((slots) => {
            // 備用圖不會馬上掛載，在這裡結束舞台計時，否則計時器會一直跑到下次掛載。
            if (shown) STAGE_TIMING.endStage('superseded', id);
            return slots;
          }),
          cancel: () => {
            cancelled = true;
            cancelComposeGroup(group);
          },
        };
      },
      isCancelled: isComposeCancelled,
      onChange: (state) => {
        if (state.slots) {
          shown = true;
          lastStage = { id, level: state.level };
        }
        setRes({ id, swap, state });
      },
      warn: (message) => console.warn(message),
    }, lastStage?.id === id ? lastStage.level : undefined);
    setRes({ id, swap, state: { slots: null, error: null, level, nextLevel: level } });
    return () => swap.dispose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (res && res.id === id) return { ...res.state, swap: res.swap };
  return { slots: null, error: null, level, nextLevel: level, swap: null };
}

/** 動畫就緒前顯示的靜態圖；還沒有時為 `null`。動畫就緒後才備妥給下次用，不和舞台合成搶時間。失敗只寫警告。 */
export function useStillCat(view: KittenView, ready: boolean, level: BodyLevel = 0): string | null {
  const id = view.kitten.kittenId;
  const [res, setRes] = useState<{ id: string; level: BodyLevel; uri: string } | null>(null);
  useEffect(() => {
    let cancelled = false;
    let settled = false;
    const group = newComposeGroupId('still');
    (ready ? rememberStillCat(view, group, level).then((uri) => uri ?? getStillCatUri(view, level)) : getStillCatUri(view, level)).then(
      (uri) => {
        settled = true;
        if (!cancelled && uri !== null) setRes({ id, level, uri });
      },
      (e: unknown) => {
        settled = true;
        if (!isComposeCancelled(e)) console.warn(`靜態圖無法備妥：${msg(e)}`);
      },
    );
    return () => {
      cancelled = true;
      if (!settled) cancelComposeGroup(group);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, ready, level]);
  return res && res.id === id && res.level === level ? res.uri : null;
}
