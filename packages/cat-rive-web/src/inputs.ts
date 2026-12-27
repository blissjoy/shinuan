/**
 * `CatMainVM` ViewModel 屬性寫入器與契約比對（ADR-004 Data Binding；取代 State Machine Inputs）。
 *
 * 把 `mapViewModelToRiveInputs()` 的輸出依名稱經 `viewModelInstance`（Number／Boolean／Trigger）寫入；
 * 名稱或型別不符時回報錯誤（可選擇拋出），不得靜默略過。
 */

import { sanitizeSideWalkSpeed, CAT_MAIN_VM_PROPERTIES, type CatMainVMProperties, type RiveVmPropertyType } from '@shinuan/cat-rive-bridge';
import type { ViewModelInstanceLike, ViewModelPropertyInfo } from './types';

/** Rive Web Runtime 2.52.0 `DataType` 字串。 */
export const RUNTIME_VM_TYPE_NAMES = Object.freeze({ Number: 'number', Boolean: 'boolean', Trigger: 'trigger' } as const);

export type RuntimeVmTypeName = RiveVmPropertyType | 'Unknown';

export function runtimeVmTypeName(type: string): RuntimeVmTypeName {
  if (type === RUNTIME_VM_TYPE_NAMES.Number) return 'Number';
  if (type === RUNTIME_VM_TYPE_NAMES.Trigger) return 'Trigger';
  if (type === RUNTIME_VM_TYPE_NAMES.Boolean) return 'Boolean';
  return 'Unknown';
}

export interface VmContractEntry {
  readonly name: string;
  readonly contractType: RiveVmPropertyType;
  /** Runtime 實際讀到的型別；Runtime 沒有此名稱時為 `null`。 */
  readonly runtimeType: RuntimeVmTypeName | null;
  readonly ok: boolean;
  readonly reason: string | null;
}

export interface VmContractReport {
  readonly ok: boolean;
  readonly entries: readonly VmContractEntry[];
  /** Runtime 有、但契約沒有的屬性名稱。 */
  readonly extraRuntimeProperties: readonly { readonly name: string; readonly runtimeType: RuntimeVmTypeName }[];
  /** Runtime 清單中出現 2 次以上的屬性名稱；每個名稱只列一次，依首次出現順序。任何重複皆令 `ok` 為 `false`。 */
  readonly duplicateRuntimeProperties: readonly string[];
}

function indexProperties(props: readonly ViewModelPropertyInfo[]): {
  readonly counts: ReadonlyMap<string, number>;
  readonly first: ReadonlyMap<string, ViewModelPropertyInfo>;
  readonly duplicates: readonly string[];
} {
  const counts = new Map<string, number>();
  const first = new Map<string, ViewModelPropertyInfo>();
  for (const p of props) {
    counts.set(p.name, (counts.get(p.name) ?? 0) + 1);
    if (!first.has(p.name)) first.set(p.name, p);
  }
  const duplicates = [...counts.entries()].filter(([, n]) => n > 1).map(([name]) => name);
  return { counts, first, duplicates };
}

function duplicateReason(name: string, count: number): string {
  return `Runtime 有 ${count} 個同名 ViewModel 屬性「${name}」（名稱重複），無法判定對應項目`;
}

/** 比對 Runtime 實際讀到的 ViewModel 屬性清單與契約 14 屬性（名稱與型別）。 */
export function checkViewModelContract(vmInstance: ViewModelInstanceLike | null): VmContractReport {
  if (!vmInstance) {
    const entries: VmContractEntry[] = CAT_MAIN_VM_PROPERTIES.map((spec) => ({
      name: spec.name,
      contractType: spec.type,
      runtimeType: null,
      ok: false,
      reason: 'viewModelInstance 未綁定（autoBind 失敗或 .riv 無預設 ViewModel 實例）',
    }));
    return { ok: false, entries, extraRuntimeProperties: [], duplicateRuntimeProperties: [] };
  }
  const props = vmInstance.properties;
  const { counts, first: byName, duplicates } = indexProperties(props);
  const entries: VmContractEntry[] = CAT_MAIN_VM_PROPERTIES.map((spec) => {
    const r = byName.get(spec.name);
    const dupCount = counts.get(spec.name) ?? 0;
    if (dupCount > 1) {
      return { name: spec.name, contractType: spec.type, runtimeType: null, ok: false, reason: duplicateReason(spec.name, dupCount) };
    }
    if (!r) {
      return { name: spec.name, contractType: spec.type, runtimeType: null, ok: false, reason: 'Runtime 找不到此名稱的 ViewModel 屬性' };
    }
    const rt = runtimeVmTypeName(r.type);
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
  const contractNames = new Set<string>(CAT_MAIN_VM_PROPERTIES.map((s) => s.name));
  const extra = props
    .filter((p) => !contractNames.has(p.name))
    .map((p) => ({ name: p.name, runtimeType: runtimeVmTypeName(p.type) }));
  return {
    ok: entries.every((e) => e.ok) && extra.length === 0 && duplicates.length === 0,
    entries,
    extraRuntimeProperties: extra,
    duplicateRuntimeProperties: duplicates,
  };
}

export type VmWriteStatus = 'written' | 'fired' | 'error';

export interface VmWriteEntry {
  readonly name: string;
  readonly contractType: RiveVmPropertyType;
  readonly runtimeType: RuntimeVmTypeName | null;
  readonly status: VmWriteStatus;
  /** 寫入的值（Trigger 為 `true`／`false` 表示本次是否 fire）。 */
  readonly requested: number | boolean;
  /** 寫入後讀回的值；Trigger 無值可讀回，為 `null`。 */
  readonly readBack: number | boolean | null;
  readonly reason: string | null;
}

export interface VmWriteResult {
  readonly ok: boolean;
  readonly entries: readonly VmWriteEntry[];
  readonly errors: readonly string[];
}

export class CatVmContractError extends Error {
  readonly result: VmWriteResult;
  constructor(result: VmWriteResult) {
    super(`CatMainVM 屬性寫入失敗：${result.errors.join('；')}`);
    this.name = 'CatVmContractError';
    this.result = result;
  }
}

export interface WriteVmOptions {
  /** 發生任何錯誤時是否拋出 `CatVmContractError`（預設 `true`）。 */
  readonly strict?: boolean;
}

/**
 * 依名稱寫入 14 個 ViewModel 屬性。
 * - `bodyShapeIndex` 為選填：未提供時明確寫入 0，不沿用上一次的體型。
 * - `sideWalkSpeed` 為選填：依橋接層 `sanitizeSideWalkSpeed`（未提供或非有限為 1、負值為 0）。
 * - `viewModelInstance` 未綁定、名稱不存在、型別不符或名稱重複：該項記為 `error`，不寫入、不略過回報。
 * - Number／Boolean 讀回值與寫入值不一致亦記為 `error`。
 * - Trigger：`requested === true` 時 `trigger()`；`false` 時不動作（`status: 'written'`）。
 */
export function writeCatMainVMProperties(
  vmInstance: ViewModelInstanceLike | null,
  values: CatMainVMProperties,
  options: WriteVmOptions = {},
): VmWriteResult {
  const { counts, first: byName } = indexProperties(vmInstance?.properties ?? []);
  const entries: VmWriteEntry[] = [];

  for (const spec of CAT_MAIN_VM_PROPERTIES) {
    const given = (values as unknown as Record<string, unknown>)[spec.name];
    // `sideWalkSpeed` 的預設與消毒一律沿用橋接層規則。
    const requested =
      spec.name === 'bodyShapeIndex' && given === undefined ? 0 : spec.name === 'sideWalkSpeed' ? sanitizeSideWalkSpeed(given) : given;
    const r = byName.get(spec.name);
    const fail = (runtimeType: RuntimeVmTypeName | null, reason: string): void => {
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

    if (!vmInstance) {
      fail(null, 'viewModelInstance 未綁定');
      continue;
    }
    const dupCount = counts.get(spec.name) ?? 0;
    if (dupCount > 1) {
      fail(null, duplicateReason(spec.name, dupCount));
      continue;
    }
    if (!r) {
      fail(null, 'Runtime 找不到此名稱的 ViewModel 屬性');
      continue;
    }
    const rt = runtimeVmTypeName(r.type);
    if (rt !== spec.type) {
      fail(rt, `型別不符：契約 ${spec.type}，Runtime ${rt}（type=${r.type}）`);
      continue;
    }

    if (spec.type === 'Number') {
      if (typeof requested !== 'number' || !Number.isFinite(requested)) {
        fail(rt, `值必須為有限數字，收到 ${String(requested)}`);
        continue;
      }
      const prop = vmInstance.number(spec.name);
      if (!prop) {
        fail(rt, 'viewModelInstance.number() 取不到此屬性');
        continue;
      }
      prop.value = requested;
      const back = prop.value;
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
      const prop = vmInstance.boolean(spec.name);
      if (!prop) {
        fail(rt, 'viewModelInstance.boolean() 取不到此屬性');
        continue;
      }
      prop.value = requested;
      const back = prop.value;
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
      const prop = vmInstance.trigger(spec.name);
      if (!prop) {
        fail(rt, 'viewModelInstance.trigger() 取不到此屬性');
        continue;
      }
      if (requested) prop.trigger();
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
  const result: VmWriteResult = { ok: errors.length === 0, entries, errors };
  if (!result.ok && options.strict !== false) throw new CatVmContractError(result);
  return result;
}

/** 讀回全部 Number／Boolean 屬性目前值（Trigger 為 `null`），供診斷與 E2E 讀值。 */
export function readCatMainVMProperties(vmInstance: ViewModelInstanceLike | null): Record<string, number | boolean | null> {
  const out: Record<string, number | boolean | null> = {};
  for (const spec of CAT_MAIN_VM_PROPERTIES) {
    if (!vmInstance || spec.type === 'Trigger') {
      out[spec.name] = null;
      continue;
    }
    const prop = spec.type === 'Number' ? vmInstance.number(spec.name) : vmInstance.boolean(spec.name);
    out[spec.name] = prop ? prop.value : null;
  }
  return out;
}
