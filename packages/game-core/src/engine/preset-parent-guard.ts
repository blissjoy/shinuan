/**
 * 個體父母輸入 fail-closed 檢查（S1-04 設計 §2.2：給定已驗證之爸爸 `male` 與媽媽 `female`）。
 *
 * config-loader 已完成完整 Schema 驗證；此處僅為引擎邊界之防禦性檢查，不合法一律拋出 `INVALID_PRESET_PARENT`。
 */
import { BREED_IDS, type PetGender, type PresetParentCat } from '@shinuan/contracts';
import { GeneticsError } from '../domain/genetics-types';
import { assertValidCoatGenotype } from './coat-phenotype';

export function assertPresetParent(
  value: unknown,
  label: string,
  expectedGender: PetGender,
): asserts value is PresetParentCat {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new GeneticsError('INVALID_PRESET_PARENT', `${label} must be a preset parent object.`);
  }
  const parent = value as Record<string, unknown>;
  const parentId = parent['parentId'];
  if (typeof parentId !== 'string' || parentId.length === 0) {
    throw new GeneticsError('INVALID_PRESET_PARENT', `${label}.parentId must be a non-empty string.`);
  }
  const breedId = parent['breedId'];
  if (typeof breedId !== 'string' || !(BREED_IDS as readonly string[]).includes(breedId)) {
    throw new GeneticsError('INVALID_PRESET_PARENT', `${label}.breedId must be one of ${BREED_IDS.join(', ')}.`);
  }
  if (parent['gender'] !== expectedGender) {
    throw new GeneticsError('INVALID_PRESET_PARENT', `${label}.gender must be "${expectedGender}".`);
  }
  assertValidCoatGenotype(parent['coatGenotype'], label, expectedGender);
}
