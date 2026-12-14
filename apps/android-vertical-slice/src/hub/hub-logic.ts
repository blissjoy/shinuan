/**
 * SCR-ADOPT-01 中控台之 Android 專屬純 TS 邏輯（不 import react-native，Node 可測）。
 * 不屬於雙端同步的 view-model（Web 以自身元件處理）；基因與機率一律取自 adoption-flow／hub.ts，不在此解讀。
 */
import type { FlowState, ParentPairView, ParentView, R1LitterStatus } from '@shinuan/adoption-flow';
import { isOfferedPair } from '../view-model/parents';
import { parentsByGender } from '../view-model/hub';

/** 今日免費額度徽章文字（「今日免費 X/3 胎」）；未啟用 R1 回傳 null，測試模式顯示不限。 */
export function freeQuotaBadgeText(status: R1LitterStatus | null): string | null {
  if (status === null) return null;
  if (status.testMode) return '今日免費 不限';
  return `今日免費 ${status.remainingLitters}/${status.limit} 胎`;
}

/** 主按鈕是否因額度用盡而禁用（無待領養胎可續且剩餘 0 胎；測試模式不禁用）。 */
export function birthDisabled(status: R1LitterStatus | null, canResume: boolean): boolean {
  if (status === null || status.testMode || canResume) return false;
  return status.remainingLitters <= 0;
}

export interface PickCandidate {
  readonly view: ParentView;
  /** 與另一位父母組成的配對是否為資料來源提供之合法配對。 */
  readonly selectable: boolean;
  readonly isCurrent: boolean;
}

/** 單一性別挑選清單：依目前另一位父母標示可選與否與目前選定者。 */
export function buildPickCandidates(
  views: readonly ParentView[],
  pairs: readonly ParentPairView[],
  slot: 'father' | 'mother',
  fatherId: string,
  motherId: string,
): readonly PickCandidate[] {
  const gender = slot === 'father' ? 'male' : 'female';
  return Object.freeze(
    parentsByGender(views, gender).map((view) => {
      const id = view.parent.parentId;
      const f = slot === 'father' ? id : fatherId;
      const m = slot === 'mother' ? id : motherId;
      return { view, selectable: isOfferedPair(pairs, f, m), isCurrent: id === (slot === 'father' ? fatherId : motherId) };
    }),
  );
}

/** 貓屋確認鈕可用性：選定該貓後與另一位父母組成的配對須為資料來源提供之合法配對（與 Web hub.tsx isOffered 一致）。 */
export function canConfirmParent(
  pairs: readonly ParentPairView[],
  slot: 'father' | 'mother',
  parentId: string,
  fatherId: string,
  motherId: string,
): boolean {
  return isOfferedPair(pairs, slot === 'father' ? parentId : fatherId, slot === 'mother' ? parentId : motherId);
}

/** 中控台是否已就緒（有配對預覽與目前父母）。 */
export function hubReady(flow: FlowState): boolean {
  return flow.pairingPreview !== null && flow.parents !== null;
}
