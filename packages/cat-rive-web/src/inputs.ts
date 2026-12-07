/**
 * `CatMainSM` Input 寫入器與契約比對。
 *
 * 把 `mapViewModelToRiveInputs()` 的輸出依名稱寫入 State Machine；
 * 名稱或型別不符時回報錯誤（可選擇拋出），不得靜默略過。
 */

import { CAT_MAIN_SM_INPUTS, type CatMainSMInputs, type RiveInputType } from '@shinuan/cat-rive-bridge';
import type { StateMachineInputLike } from './types';

/** Rive Web Runtime 2.52.0 `StateMachineInputType` 數值。 */
export const RUNTIME_INPUT_TYPE_NUMBERS = Object.freeze({ Number: 56, Trigger: 58, Boolean: 59 } as const);

export type RuntimeInputTypeName = RiveInputType | 'Unknown';

export function runtimeInputTypeName(type: number): RuntimeInputTypeName {
  if (type === RUNTIME_INPUT_TYPE_NUMBERS.Number) return 'Number';
  if (type === RUNTIME_INPUT_TYPE_NUMBERS.Trigger) return 'Trigger';
  if (type === RUNTIME_INPUT_TYPE_NUMBERS.Boolean) return 'Boolean';
  return 'Unknown';
}

export interface InputContractEntry {
  readonly name: string;
  readonly contractType: RiveInputType;
  /** Runtime 實際讀到的型別；Runtime 沒有此名稱時為 `null`。 */
  readonly runtimeType: RuntimeInputTypeName | null;
  readonly ok: boolean;
  readonly reason: string | null;
}

export interface InputContractReport {
  readonly ok: boolean;
  readonly entries: readonly InputContractEntry[];
  /** Runtime 有、但契約沒有的 Input 名稱。 */
  readonly extraRuntimeInputs: readonly { readonly name: string; readonly runtimeType: RuntimeInputTypeName }[];
  /** Runtime 清單中出現 2 次以上的 Input 名稱（不論是否為契約名稱）；每個名稱只列一次，依首次出現順序。任何重複皆令 `ok` 為 `false`。 */
  readonly duplicateRuntimeInputs: readonly string[];
}

/** 統計名稱出現次數與重複名稱（依首次出現順序）。 */
function indexRuntimeInputs(runtimeInputs: readonly StateMachineInputLike[]): {
  readonly counts: ReadonlyMap<string, number>;
  readonly first: ReadonlyMap<string, StateMachineInputLike>;
  readonly duplicates: readonly string[];
} {
  const counts = new Map<string, number>();
  const first = new Map<string, StateMachineInputLike>();
  for (const i of runtimeInputs) {
    counts.set(i.name, (counts.get(i.name) ?? 0) + 1);
    if (!first.has(i.name)) first.set(i.name, i);
  }
  const duplicates = [...counts.entries()].filter(([, n]) => n > 1).map(([name]) => name);
  return { counts, first, duplicates };
}

function duplicateReason(name: string, count: number): string {
  return `Runtime 有 ${count} 個同名 Input「${name}」（名稱重複），無法判定對應項目`;
}

/** 比對 Runtime 實際讀到的 Input 清單與契約 12 Inputs（名稱與型別）。 */
export function checkInputContract(runtimeInputs: readonly StateMachineInputLike[]): InputContractReport {
  const { counts, first: byName, duplicates } = indexRuntimeInputs(runtimeInputs);
  const entries: InputContractEntry[] = CAT_MAIN_SM_INPUTS.map((spec) => {
    const r = byName.get(spec.name);
    const dupCount = counts.get(spec.name) ?? 0;
    if (dupCount > 1) {
      return { name: spec.name, contractType: spec.type, runtimeType: null, ok: false, reason: duplicateReason(spec.name, dupCount) };
    }
    if (!r) {
      return { name: spec.name, contractType: spec.type, runtimeType: null, ok: false, reason: 'Runtime 找不到此名稱的 Input' };
    }
    const rt = runtimeInputTypeName(r.type);
    if (rt !== spec.type) {
      return {
        name: spec.name,
        contractType: spec.type,
        runtimeType: rt,
        ok: false,
        reason: `型別不符：契約 ${spec.type}，Runtime ${rt}（type=${r.type}）`,
      };
    }
    return { name: spec.name, contractType: spec.type, runtimeType: rt, ok: true, reason: null };
  });
  const contractNames = new Set<string>(CAT_MAIN_SM_INPUTS.map((s) => s.name));
  const extra = runtimeInputs
    .filter((i) => !contractNames.has(i.name))
    .map((i) => ({ name: i.name, runtimeType: runtimeInputTypeName(i.type) }));
  return { ok: entries.every((e) => e.ok) && extra.length === 0 && duplicates.length === 0, entries, extraRuntimeInputs: extra, duplicateRuntimeInputs: duplicates };
}

export type InputWriteStatus = 'written' | 'fired' | 'error';

export interface InputWriteEntry {
  readonly name: string;
  readonly contractType: RiveInputType;
  readonly runtimeType: RuntimeInputTypeName | null;
  readonly status: InputWriteStatus;
  /** 寫入的值（Trigger 為 `true`／`false` 表示本次是否 fire）。 */
  readonly requested: number | boolean;
  /** 寫入後讀回的值；Trigger 無值可讀回，為 `null`。 */
  readonly readBack: number | boolean | null;
  readonly reason: string | null;
}

export interface InputWriteResult {
  readonly ok: boolean;
  readonly entries: readonly InputWriteEntry[];
  readonly errors: readonly string[];
}

export class CatInputContractError extends Error {
  readonly result: InputWriteResult;
  constructor(result: InputWriteResult) {
    super(`CatMainSM Input 寫入失敗：${result.errors.join('；')}`);
    this.name = 'CatInputContractError';
    this.result = result;
  }
}

export interface WriteInputsOptions {
  /** 發生任何錯誤時是否拋出 `CatInputContractError`（預設 `true`）。 */
  readonly strict?: boolean;
}

/**
 * 依名稱寫入 12 個 Input。
 * - 名稱不存在、型別不符或名稱在 Runtime 中重複：該項記為 `error`，不寫入、不略過回報。
 * - Number／Boolean 讀回值與寫入值不一致亦記為 `error`。
 * - Trigger：`requested === true` 時 `fire()`；`false` 時不動作（`status: 'written'`）。
 */
export function writeCatMainSMInputs(
  runtimeInputs: readonly StateMachineInputLike[],
  values: CatMainSMInputs,
  options: WriteInputsOptions = {},
): InputWriteResult {
  const { counts, first: byName } = indexRuntimeInputs(runtimeInputs);
  const entries: InputWriteEntry[] = [];

  for (const spec of CAT_MAIN_SM_INPUTS) {
    const requested = (values as unknown as Record<string, unknown>)[spec.name];
    const r = byName.get(spec.name);
    const fail = (runtimeType: RuntimeInputTypeName | null, reason: string): void => {
      entries.push({
        name: spec.name,
        contractType: spec.type,
        runtimeType,
        status: 'error',
        requested: requested as number | boolean,
        readBack: null,
        reason,
      });
    };

    const dupCount = counts.get(spec.name) ?? 0;
    if (dupCount > 1) {
      // 名稱重複：無法判定對應項目，不寫入任何一支同名 Input
      fail(null, duplicateReason(spec.name, dupCount));
      continue;
    }
    if (!r) {
      fail(null, 'Runtime 找不到此名稱的 Input');
      continue;
    }
    const rt = runtimeInputTypeName(r.type);
    if (rt !== spec.type) {
      fail(rt, `型別不符：契約 ${spec.type}，Runtime ${rt}（type=${r.type}）`);
      continue;
    }

    if (spec.type === 'Number') {
      if (typeof requested !== 'number' || !Number.isFinite(requested)) {
        fail(rt, `值必須為有限數字，收到 ${String(requested)}`);
        continue;
      }
      r.value = requested;
      const back = r.value;
      // Rive 內部以 float32 儲存，容許 float32 捨入誤差。
      const ok = typeof back === 'number' && Math.abs(back - requested) <= Math.max(1e-6, Math.abs(requested) * 1e-6);
      entries.push({
        name: spec.name,
        contractType: spec.type,
        runtimeType: rt,
        status: ok ? 'written' : 'error',
        requested,
        readBack: back,
        reason: ok ? null : `讀回值 ${String(back)} 與寫入值 ${requested} 不一致`,
      });
    } else if (spec.type === 'Boolean') {
      if (typeof requested !== 'boolean') {
        fail(rt, `值必須為布林，收到 ${String(requested)}`);
        continue;
      }
      r.value = requested;
      const back = r.value;
      const ok = back === requested;
      entries.push({
        name: spec.name,
        contractType: spec.type,
        runtimeType: rt,
        status: ok ? 'written' : 'error',
        requested,
        readBack: back,
        reason: ok ? null : `讀回值 ${String(back)} 與寫入值 ${String(requested)} 不一致`,
      });
    } else {
      if (typeof requested !== 'boolean') {
        fail(rt, `Trigger 值必須為布林（true 代表 fire），收到 ${String(requested)}`);
        continue;
      }
      if (requested) r.fire();
      entries.push({
        name: spec.name,
        contractType: spec.type,
        runtimeType: rt,
        status: requested ? 'fired' : 'written',
        requested,
        readBack: null,
        reason: null,
      });
    }
  }

  const errors = entries.filter((e) => e.status === 'error').map((e) => `${e.name}：${e.reason ?? '未知錯誤'}`);
  const result: InputWriteResult = { ok: errors.length === 0, entries, errors };
  if (!result.ok && options.strict !== false) throw new CatInputContractError(result);
  return result;
}
