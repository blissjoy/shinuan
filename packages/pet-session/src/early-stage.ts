import type { FlowState, KittenView } from '@shinuan/adoption-flow';

/** 進命名畫面就先在背景製作貓家用圖（TC-HOME-06）；手機與網頁共用時機判斷，製作與釋放由各平台提供。 */
export interface EarlyStage {
  /** 領養流程每次改變後呼叫。領養完成後即交給貓家，不再由這裡取消。 */
  update(flow: EarlyStageFlow): void;
  /** App 結束：還沒交給貓家的就取消。 */
  dispose(): void;
}

export type EarlyStageFlow = Pick<FlowState, 'step' | 'litter' | 'viewedKittenId' | 'adopted'>;

export interface EarlyStageDeps {
  /** 開始製作；貓家之後取同一隻的圖時須沿用這次結果。 */
  readonly start: (kitten: KittenView) => Promise<unknown>;
  /** 取消製作並釋放成品；已完成或已失敗時也會呼叫。 */
  readonly cancel: (kitten: KittenView) => void;
  /** 製作失敗（取消後才到的失敗不通知）；只供記錄，不影響命名與領養。 */
  readonly onError?: (error: unknown) => void;
}

const namingKitten = (flow: EarlyStageFlow): KittenView | null =>
  flow.step === 'NAMING' ? (flow.litter?.kittens.find((k) => k.kitten.kittenId === flow.viewedKittenId) ?? null) : null;

export function createEarlyStage(deps: EarlyStageDeps): EarlyStage {
  /** 正在製作或已完成、還沒交給貓家的那隻；失敗後也留著，同一次命名不重做。 */
  let held: KittenView | null = null;

  const drop = (): void => {
    const kitten = held;
    held = null;
    if (kitten !== null) deps.cancel(kitten);
  };
  const begin = (kitten: KittenView): void => {
    held = kitten;
    const fail = (error: unknown): void => {
      if (held === kitten) deps.onError?.(error);
    };
    try {
      deps.start(kitten).catch(fail);
    } catch (error) {
      fail(error);
    }
  };

  return {
    update(flow) {
      const heldId = held?.kitten.kittenId;
      if (flow.step === 'ADOPTED' && heldId !== undefined && flow.adopted?.kitten.kitten.kittenId === heldId) {
        held = null; // 交給貓家，之後由貓家負責取消與釋放
        return;
      }
      const next = namingKitten(flow);
      if (next !== null && next.kitten.kittenId === heldId) return;
      drop();
      if (next !== null) begin(next);
    },
    dispose: drop,
  };
}
