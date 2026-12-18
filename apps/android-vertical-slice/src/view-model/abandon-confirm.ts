/**
 * Android 專用：重走流程（`rebuild`／deep link）時，確認配對是否會放棄現有待領養胎。
 * 原在兩端共用的 `r1.ts`；Web 無此流程（呼叫端只在 Android `App.tsx`），為維持 `r1.ts` 兩端位元組一致且無死碼而移出。
 */
import type { FlowState } from '@shinuan/adoption-flow';
import { pendingLitterOf } from './r1';

/**
 * 在配對預覽確認時，是否會放棄現有待領養胎：
 * 有待領養胎，且父母不同，或指定的 seed 與待領養胎不同。
 */
export function birthNeedsAbandonConfirm(flow: FlowState, specifiedSeed: string): boolean {
  const pending = pendingLitterOf(flow);
  if (pending === null || flow.parents === null) return false;
  const sameParents = flow.parents.fatherParentId === pending.fatherParentId && flow.parents.motherParentId === pending.motherParentId;
  if (!sameParents) return true;
  return specifiedSeed !== '' && specifiedSeed !== pending.litterSeed;
}
