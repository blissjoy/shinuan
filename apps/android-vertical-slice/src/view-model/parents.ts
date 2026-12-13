// 來源：apps/web-vertical-slice/src/view-model/parents.ts（#124 commit，以 git log 查不到時寫 master 84eb8a9）；Android 副本，內容須與 Web 一致，由 test/view-model-drift.test.ts 守護
/**
 * 選父母畫面之純 TS 檢視層（E2；父母可選範圍依資料來源動態決定，見 ADR-007）。
 *
 * - 父母名稱、性別唯讀取自 `content/genetics/preset-parents.v1.json`；品種中文名以該檔 `breedId`
 *   對照 `content/genetics/breeds.v1.json` 之 `displayName`（兩檔皆唯讀，不修改）。
 * - 可選與否只取決於 `@shinuan/adoption-flow` 資料來源提供之合法配對（正式執行期為 `CORE-SIM`，
 *   全面開放全部預設父母 42 隻／432 組配對；Fixture 測試模式則依夾具內容提供），UI 不自行寫死可選 ID；
 *   未納入資料來源配對之父母卡片以 `LOCKED_LABEL` 標示為不可選。
 * - 本單不顯示隱性特徵標籤（E2：UI 不得解讀基因型）。
 */
import type { ParentPairView } from '@shinuan/adoption-flow';
import rawBreeds from '../../../../content/genetics/breeds.v1.json';
import rawParents from '../../../../content/genetics/preset-parents.v1.json';
import { parentRoleLabel } from './labels';

export interface PresetParentLite {
  readonly parentId: string;
  readonly name: string;
  readonly breedId: string;
  readonly gender: string;
}

export interface BreedLite {
  readonly id: string;
  readonly displayName: string;
}

export const PRESET_PARENTS: readonly PresetParentLite[] = (rawParents as unknown as { parents: PresetParentLite[] }).parents.map((p) => ({
  parentId: p.parentId,
  name: p.name,
  breedId: p.breedId,
  gender: p.gender,
}));

export const BREEDS: readonly BreedLite[] = (rawBreeds as unknown as { breeds: BreedLite[] }).breeds.map((b) => ({ id: b.id, displayName: b.displayName }));

export const LOCKED_LABEL = '美術製作中';

export interface ParentCardModel {
  readonly parentId: string;
  readonly name: string;
  readonly breedLabel: string;
  readonly gender: string;
  readonly roleLabel: string;
  readonly selectable: boolean;
  /** 不可選時顯示「美術製作中」。 */
  readonly lockedLabel: string | null;
}

export interface ParentListModel {
  readonly fathers: readonly ParentCardModel[];
  readonly mothers: readonly ParentCardModel[];
  readonly selectableCount: number;
}

export function breedLabel(breedId: string, breeds: readonly BreedLite[] = BREEDS): string {
  return breeds.find((b) => b.id === breedId)?.displayName ?? breedId;
}

export function buildParentList(
  pairs: readonly ParentPairView[],
  parents: readonly PresetParentLite[] = PRESET_PARENTS,
  breeds: readonly BreedLite[] = BREEDS,
): ParentListModel {
  const fatherIds = new Set(pairs.map((p) => p.fatherParentId));
  const motherIds = new Set(pairs.map((p) => p.motherParentId));
  const toCard = (p: PresetParentLite): ParentCardModel => {
    const selectable = p.gender === 'male' ? fatherIds.has(p.parentId) : motherIds.has(p.parentId);
    return {
      parentId: p.parentId,
      name: p.name,
      breedLabel: breedLabel(p.breedId, breeds),
      gender: p.gender,
      roleLabel: parentRoleLabel(p.gender),
      selectable,
      lockedLabel: selectable ? null : LOCKED_LABEL,
    };
  };
  const fathers = parents.filter((p) => p.gender === 'male').map(toCard);
  const mothers = parents.filter((p) => p.gender === 'female').map(toCard);
  return { fathers, mothers, selectableCount: [...fathers, ...mothers].filter((c) => c.selectable).length };
}

/** 父母選取是否構成資料來源提供之合法配對（決定「下一步」按鈕是否可用）。 */
export function isOfferedPair(pairs: readonly ParentPairView[], fatherId: string | null, motherId: string | null): boolean {
  if (fatherId === null || motherId === null) return false;
  return pairs.some((p) => p.fatherParentId === fatherId && p.motherParentId === motherId);
}

export function parentName(parentId: string, parents: readonly PresetParentLite[] = PRESET_PARENTS): string {
  return parents.find((p) => p.parentId === parentId)?.name ?? parentId;
}
