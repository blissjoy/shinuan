/** 畫面用非同步 hooks：卡片圖 URI、舞台 17 槽（只在 id 相符時才交給 CatStage，避免換貓時以舊槽位重掛）。 */
import { useEffect, useState } from 'react';
import type { KittenView } from '@shinuan/adoption-flow';
import type { EncodedSlot } from '../compose/kitten-compositor';
import { getCardImageUri, getStageSlots } from '../compose/compose-service';

export type AsyncValue<T> = { status: 'loading' } | { status: 'ok'; value: T } | { status: 'error'; message: string };

const msg = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export function useCardUri(view: KittenView): AsyncValue<string> {
  const id = view.kitten.kittenId;
  const [res, setRes] = useState<{ id: string; v: AsyncValue<string> } | null>(null);
  useEffect(() => {
    let cancelled = false;
    getCardImageUri(view).then(
      (uri) => !cancelled && setRes({ id, v: { status: 'ok', value: uri } }),
      (e: unknown) => !cancelled && setRes({ id, v: { status: 'error', message: msg(e) } }),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return res && res.id === id ? res.v : { status: 'loading' };
}

export interface StageSlotsResult {
  slots: EncodedSlot[] | null;
  error: string | null;
}

export function useStageSlots(view: KittenView | null): StageSlotsResult {
  const id = view ? view.kitten.kittenId : null;
  const [res, setRes] = useState<{ id: string; slots: EncodedSlot[] | null; error: string | null } | null>(null);
  useEffect(() => {
    if (!view || id === null) return undefined;
    let cancelled = false;
    getStageSlots(view).then(
      (slots) => !cancelled && setRes({ id, slots, error: null }),
      (e: unknown) => !cancelled && setRes({ id, slots: null, error: `合成失敗：${msg(e)}` }),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  if (res && res.id === id) return { slots: res.slots, error: res.error };
  return { slots: null, error: null };
}
