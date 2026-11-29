/**
 * 確定性相容性修正（Master PRD v2.1.29 §8.A.3 第 2 點、§8.A.4 步驟 3；S1-03 設計 §4.3 步驟 3）。
 *
 * 規則依 `order` 遞增單次循序套用（不反覆重跑）➔ 最終合法性檢查 ➔ 未通過則規則 4 回退
 * `safeDefaultAppearance`。本步驟零亂數消耗。
 */
import {
  APPEARANCE_LAYER_NAMES,
  APPEARANCE_LAYER_TRAITS,
  type AppearanceCompatibilityConfig,
  type AppearanceLayerName,
  type AppearanceLayers,
  type CompatibilityRule,
} from '@shinuan/contracts';

/** 相容修正輸入：七層值（尚未保證合法，故以字串表示）。 */
export type RawAppearanceLayers = { readonly [K in AppearanceLayerName]: string };

export interface CompatibilityResult {
  readonly appearance: AppearanceLayers;
  readonly appliedRuleIds: readonly string[];
  readonly fallbackTriggered: boolean;
}

function definedEntries(partial: Partial<AppearanceLayers>): [AppearanceLayerName, string][] {
  const entries: [AppearanceLayerName, string][] = [];
  for (const layer of APPEARANCE_LAYER_NAMES) {
    const value = partial[layer];
    if (value !== undefined) entries.push([layer, value]);
  }
  return entries;
}

function ruleMatches(rule: CompatibilityRule, layers: RawAppearanceLayers): boolean {
  return definedEntries(rule.when).every(([layer, value]) => layers[layer] === value);
}

/** 檢查七層皆屬於對應合法枚舉值。 */
export function isLegalAppearanceLayers(layers: RawAppearanceLayers): layers is AppearanceLayers {
  return APPEARANCE_LAYER_NAMES.every((layer) =>
    (APPEARANCE_LAYER_TRAITS[layer] as readonly string[]).includes(layers[layer]),
  );
}

function copyLayers(layers: RawAppearanceLayers): RawAppearanceLayers {
  return {
    head: layers.head,
    ears: layers.ears,
    eyes: layers.eyes,
    pupilColor: layers.pupilColor,
    coatPattern: layers.coatPattern,
    tail: layers.tail,
    body: layers.body,
  };
}

/**
 * 套用相容修正規則 1 ➔ 2 ➔ 3（依 `order` 遞增，單次循序），並執行最終合法性檢查與規則 4 回退。
 */
export function applyCompatibilityRules(
  layers: RawAppearanceLayers,
  compatibilityConfig: AppearanceCompatibilityConfig,
): CompatibilityResult {
  const orderedRules = [...compatibilityConfig.rules].sort((a, b) => a.order - b.order);
  let current = copyLayers(layers);
  const appliedRuleIds: string[] = [];

  for (const rule of orderedRules) {
    if (ruleMatches(rule, current)) {
      const next: { [K in AppearanceLayerName]: string } = copyLayers(current);
      for (const [layer, value] of definedEntries(rule.set)) {
        next[layer] = value;
      }
      current = next;
      appliedRuleIds.push(rule.id);
    }
  }

  const stillViolates = orderedRules.some((rule) => ruleMatches(rule, current));
  if (isLegalAppearanceLayers(current) && !stillViolates) {
    return Object.freeze({
      appearance: Object.freeze(copyLayers(current) as AppearanceLayers),
      appliedRuleIds: Object.freeze(appliedRuleIds),
      fallbackTriggered: false,
    });
  }

  return Object.freeze({
    appearance: Object.freeze(copyLayers(compatibilityConfig.safeDefaultAppearance) as AppearanceLayers),
    appliedRuleIds: Object.freeze(appliedRuleIds),
    fallbackTriggered: true,
  });
}
