/**
 * Web 專用：啟動時有待領養胎，自動導向育兒房所需的動作序列。
 * 原在兩端共用的 `r1.ts`；Android 無此流程（呼叫端只在 Web `App.tsx`），為維持 `r1.ts` 兩端位元組一致且無死碼而移出。
 */
import type { FlowAction, FlowState } from '@shinuan/adoption-flow';
import { pendingLitterOf } from './r1';

/** 「繼續上次那一胎」的動作序列：回到該胎父母的配對預覽，再不指定 seed 確認（重用待領養胎、不扣次數）。 */
export function resumeActions(flow: FlowState): readonly FlowAction[] {
  const pending = pendingLitterOf(flow);
  if (pending === null) return [];
  const actions: FlowAction[] = [];
  const sameParents = flow.parents?.fatherParentId === pending.fatherParentId && flow.parents?.motherParentId === pending.motherParentId;
  if (!(flow.step === 'CONFIRM_PAIRING' && sameParents)) {
    actions.push({ type: 'SELECT_PARENTS', fatherParentId: pending.fatherParentId, motherParentId: pending.motherParentId });
  }
  actions.push({ type: 'CONFIRM_PAIRING' });
  return actions;
}
