/**
 * 小怪癖修飾器 `QuirkModifiers`（Master PRD v2.1.31 §3.2 第二層、§8.B.2 第 3 點；SPEC-04 設計 §2.2；PO 決策 S4-01 Q4-A）。
 *
 * - 套用順序鐵律：同一行為命中多個 Quirk 時，先套用全部 `additiveProbabilityModifier`，再套用全部
 *   `multiplicativeWeightModifier`，最後嚴格 Clamp 於 `[0.05, 0.95]`；絕不修改 `BasePersonality`、需求、健康或積分。
 * - Phase A 4 款 MVP 白名單完整數值；`BehaviorEngine` 於 Phase A 僅實際整合 `sun_bather`（Q4-A），
 *   `cursor_hunter`／`shy_observer`／`treat_lover` 保留 API 掛點待 Phase B/C 接入。
 * - 揭露（Q4-A）：持有之 Quirk 參與該次機率擲骰且擲骰結果命中受影響之行為時，加入 `pet.discoveredQuirks`（不重複）。
 *
 * 全部為純函式、不可變。
 */
import { MVP_QUIRK_IDS, QUIRK_MODIFIER_TYPES, type PetState, type QuirkDefinition, type QuirkId } from '@shinuan/contracts';
import { isPlainObject } from '../time/pet-guard';
import { PersonalityEngineError } from './errors';

/** 小怪癖影響之行為目標（PRD §8.B.2 表「影響行為」欄）。 */
export const QUIRK_TARGET_BEHAVIORS = Object.freeze([
  /** 偵測畫面點擊靠近（`cursor_hunter`；Phase A 無觸發源，保留掛點）。 */
  'cursor_approach',
  /** 日間待機選擇母雞蹲／貴妃躺（`sun_bather`；Phase A 已整合）。 */
  'idle_rest_pose',
  /** 餵食零食／主食罐後待機親近互動動作（`treat_lover`；保留掛點）。 */
  'idle_affectionate_action',
  /** 待機主動漫步靠近螢幕中央（`shy_observer`；保留掛點）。 */
  'idle_center_approach',
] as const);
export type QuirkTargetBehavior = (typeof QUIRK_TARGET_BEHAVIORS)[number];

/** 修飾後機率 Clamp 範圍與 PRD 原文基礎機率（嚴禁修改）。 */
export const QUIRK_MODIFIER_CONSTANTS = Object.freeze({
  PROBABILITY_MIN: 0.05,
  PROBABILITY_MAX: 0.95,
  /** `cursor_hunter`：偵測畫面點擊靠近之基礎機率 20%（PRD §8.B.2）。 */
  CURSOR_APPROACH_BASE_PROBABILITY: 0.2,
} as const);

/** Phase A 4 款 MVP 小怪癖定義（PRD §8.B.2 第 3 點表格原文數值）。 */
export const MVP_QUIRK_DEFINITIONS: Readonly<Record<QuirkId, QuirkDefinition & { readonly targetBehavior: QuirkTargetBehavior }>> =
  Object.freeze({
    cursor_hunter: Object.freeze({
      id: 'cursor_hunter',
      name: '追游標獵手',
      modifierType: 'additiveProbabilityModifier',
      value: 0.3,
      targetBehavior: 'cursor_approach',
    }),
    sun_bather: Object.freeze({
      id: 'sun_bather',
      name: '曬太陽愛好者',
      modifierType: 'multiplicativeWeightModifier',
      value: 1.3,
      targetBehavior: 'idle_rest_pose',
    }),
    treat_lover: Object.freeze({
      id: 'treat_lover',
      name: '零食小老饕',
      modifierType: 'multiplicativeWeightModifier',
      value: 1.25,
      targetBehavior: 'idle_affectionate_action',
    }),
    shy_observer: Object.freeze({
      id: 'shy_observer',
      name: '害羞觀察家',
      modifierType: 'additiveProbabilityModifier',
      value: -0.15,
      targetBehavior: 'idle_center_approach',
    }),
  } as const);

export interface QuirkModifierResult {
  readonly baseProbability: number;
  /** 修飾後機率（至少一個 Quirk 參與時已 Clamp `[0.05, 0.95]`；無適用 Quirk 時原樣回傳基礎機率）。 */
  readonly probability: number;
  /** 實際參與本次修飾之 Quirk（依輸入順序）。 */
  readonly appliedQuirks: readonly QuirkId[];
}

function fail(code: ConstructorParameters<typeof PersonalityEngineError>[0], message: string): never {
  throw new PersonalityEngineError(code, message);
}

function assertQuirkIds(value: unknown, label: string): asserts value is readonly QuirkId[] {
  if (!Array.isArray(value)) fail('INVALID_QUIRK', `${label} must be an array.`);
  value.forEach((id, i) => {
    if (typeof id !== 'string' || !(MVP_QUIRK_IDS as readonly string[]).includes(id)) {
      fail('INVALID_QUIRK', `${label}[${i}] must be one of ${MVP_QUIRK_IDS.join(', ')}.`);
    }
  });
}

/** 是否為合法 Quirk 行為目標。 */
export function isQuirkTargetBehavior(value: unknown): value is QuirkTargetBehavior {
  return typeof value === 'string' && (QUIRK_TARGET_BEHAVIORS as readonly string[]).includes(value);
}

/**
 * 套用小怪癖修飾（先加後乘再 Clamp `[0.05, 0.95]`；PRD §3.2、Design §2.2、Q4-A）。
 *
 * @param baseProbability 基礎機率，須為 `[0, 1]` 有限數。
 * @param quirks 寵物持有之 Quirk（僅 `targetBehavior === target` 者參與）。
 * @param target 受影響之行為目標。
 */
export function applyQuirkModifiers(
  baseProbability: number,
  quirks: readonly QuirkId[],
  target: QuirkTargetBehavior,
): QuirkModifierResult {
  assertProbability(baseProbability);
  assertQuirkIds(quirks, 'quirks');
  if (!isQuirkTargetBehavior(target)) fail('INVALID_QUIRK_TARGET', `target must be one of ${QUIRK_TARGET_BEHAVIORS.join(', ')}.`);

  const applied: QuirkId[] = [];
  for (const id of quirks) {
    if (MVP_QUIRK_DEFINITIONS[id].targetBehavior === target && !applied.includes(id)) applied.push(id);
  }
  if (applied.length === 0) {
    return Object.freeze({ baseProbability, probability: baseProbability, appliedQuirks: Object.freeze([]) });
  }
  const probability = combineQuirkModifiers(
    baseProbability,
    applied.map((id) => MVP_QUIRK_DEFINITIONS[id]),
  );
  return Object.freeze({ baseProbability, probability, appliedQuirks: Object.freeze([...applied]) });
}

function assertProbability(value: unknown): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    fail('INVALID_PROBABILITY', 'baseProbability must be a finite number within [0, 1].');
  }
}

/**
 * 修飾順序鐵律之純計算核心（不檢查目標行為）：先套用全部 `additiveProbabilityModifier`，
 * 再套用全部 `multiplicativeWeightModifier`，最後嚴格 Clamp `[0.05, 0.95]`（PRD §3.2 第二層）。
 * `definitions` 至少須含 1 筆。
 */
export function combineQuirkModifiers(baseProbability: number, definitions: readonly QuirkDefinition[]): number {
  assertProbability(baseProbability);
  if (!Array.isArray(definitions) || definitions.length === 0) fail('INVALID_QUIRK', 'definitions must be a non-empty array.');
  const [additiveType, multiplicativeType] = QUIRK_MODIFIER_TYPES;
  for (const def of definitions) {
    if (!isPlainObject(def) || !(QUIRK_MODIFIER_TYPES as readonly unknown[]).includes(def.modifierType)) {
      fail('INVALID_QUIRK', 'definition.modifierType is invalid.');
    }
    if (typeof def.value !== 'number' || !Number.isFinite(def.value)) fail('INVALID_QUIRK', 'definition.value must be a finite number.');
  }
  let probability = baseProbability;
  // 1. 先套用全部加法百分點修正
  for (const def of definitions) if (def.modifierType === additiveType) probability += def.value;
  // 2. 再套用全部乘法權重修正
  for (const def of definitions) if (def.modifierType === multiplicativeType) probability *= def.value;
  // 3. 最終嚴格 Clamp
  return Math.min(QUIRK_MODIFIER_CONSTANTS.PROBABILITY_MAX, Math.max(QUIRK_MODIFIER_CONSTANTS.PROBABILITY_MIN, probability));
}

/**
 * 揭露小怪癖：將寵物實際持有且尚未揭露之 Quirk 依序附加至 `discoveredQuirks`（不重複；Q4-A）。
 * 無新揭露時回傳原物件參考。
 */
export function discoverQuirks(pet: PetState, quirkIds: readonly QuirkId[]): PetState {
  if (!isPlainObject(pet)) fail('INVALID_PET', 'pet must be an object.');
  assertQuirkIds(quirkIds, 'quirkIds');
  assertQuirkIds(pet.quirks, 'pet.quirks');
  const existing = pet.discoveredQuirks ?? [];
  assertQuirkIds(existing, 'pet.discoveredQuirks');
  const next = [...existing];
  for (const id of quirkIds) {
    if (pet.quirks.includes(id) && !next.includes(id)) next.push(id);
  }
  if (next.length === existing.length) return pet;
  return Object.freeze({ ...pet, discoveredQuirks: Object.freeze(next) });
}
