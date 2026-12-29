// 來源：apps/web-vertical-slice/src/view-model/kitten-card.ts（#124 commit，以 git log 查不到時寫 master 84eb8a9）；Android 副本，內容須與 Web 一致，由 test/view-model-drift.test.ts 守護
/**
 * 小貓卡片與 F-5 暫代標示之純 TS 檢視層。
 * 只轉述 `@shinuan/adoption-flow` 之 `KittenView`（夾具原樣資料），不過濾、不重抽 seed、不計算遺傳。
 */
import type { KittenView, PlaceholderWarning } from '@shinuan/adoption-flow';
import {
  RARE_COAT_PATTERNS,
  RARE_SUMMARY_TAGS,
  coatLengthLabel,
  coatPatternLabel,
  genderPairId,
  kittenGenderLabel,
  summaryTagLabel,
  warningFieldLabel,
} from './labels';

/** F-5 暫代標示固定前綴（PO 指定文案「🎨 部分部位美術製作中（實際：XX）」）。 */
export const PLACEHOLDER_LABEL_PREFIX = '🎨 部分部位美術製作中';

/** 暫代警告 → 「實際：XX」之 XX（部位中文名＋要求之原始值；未知欄位原樣顯示）。 */
export function describePlaceholderActual(warnings: readonly PlaceholderWarning[]): string {
  return warnings.map((w) => `${warningFieldLabel(w.field)} ${String(w.requested)}`).join('、');
}

/** 有暫代警告時回傳完整標示文字；無警告回傳 `null`。 */
export function placeholderLabel(warnings: readonly PlaceholderWarning[]): string | null {
  if (warnings.length === 0) return null;
  return `${PLACEHOLDER_LABEL_PREFIX}（實際：${describePlaceholderActual(warnings)}）`;
}

export interface KittenCardModel {
  readonly kittenId: string;
  readonly kittenIndex: number;
  readonly genderLabel: string;
  readonly genderPairId: string;
  /** 例「玳瑁・短毛」。 */
  readonly title: string;
  readonly hasHiddenQuirks: boolean;
  readonly quirkLabel: string | null;
  readonly isRare: boolean;
  readonly rareLabel: string | null;
  /** 遺傳小知識（`geneticsSummaryTags` 中文對照，依原順序）。 */
  readonly summaryLabels: readonly string[];
  readonly placeholderLabel: string | null;
  readonly placeholderWarnings: readonly PlaceholderWarning[];
}

export function isRareKitten(view: KittenView): boolean {
  const tags = view.kitten.geneticsSummaryTags;
  return tags.some((t) => RARE_SUMMARY_TAGS.includes(t)) || RARE_COAT_PATTERNS.includes(view.kitten.genetics.appearance.coatPattern);
}

export function buildKittenCard(view: KittenView): KittenCardModel {
  const g = view.kitten.genetics;
  const rare = isRareKitten(view);
  return {
    kittenId: view.kitten.kittenId,
    kittenIndex: view.kitten.kittenIndex,
    genderLabel: kittenGenderLabel(g.gender ?? ''),
    genderPairId: genderPairId(g.gender ?? ''),
    title: g.coatLength === undefined ? coatPatternLabel(g.appearance.coatPattern) : `${coatPatternLabel(g.appearance.coatPattern)}・${coatLengthLabel(g.coatLength)}`,
    hasHiddenQuirks: view.kitten.hasHiddenQuirks,
    quirkLabel: view.kitten.hasHiddenQuirks ? '✧ 有神秘小習慣' : null,
    isRare: rare,
    rareLabel: rare ? '罕見' : null,
    summaryLabels: view.kitten.geneticsSummaryTags.map(summaryTagLabel),
    placeholderLabel: placeholderLabel(view.placeholderWarnings),
    placeholderWarnings: view.placeholderWarnings,
  };
}

/** 性格四項的短詞；順序即同分時的優先序。 */
const PERSONALITY_WORDS = [
  ['affection', '黏人'],
  ['curiosity', '好奇'],
  ['laziness', '慵懶'],
  ['tsundere', '傲嬌'],
] as const;

/** D-UP-05 命名視窗的個性短詞：`basePersonality` 最高的兩項（值為 0 者不列，至少一項）；不含數值與小怪癖。 */
export function personalityWords(p: KittenView['kitten']['basePersonality']): readonly string[] {
  const ranked = PERSONALITY_WORDS.map(([key, word]) => ({ word, value: p[key] })).sort((a, b) => b.value - a.value);
  return ranked.filter((x, i) => i === 0 || (i === 1 && x.value > 0)).map((x) => x.word);
}

/** 比較用之暫代警告正規形（code、field、requested、fallback、message）。 */
function canonicalWarning(w: PlaceholderWarning): string {
  return JSON.stringify([w.code, w.field, w.requested, w.fallback, w.message]);
}

export interface WarningComparison {
  readonly equal: boolean;
  readonly runtimeOnly: readonly string[];
  readonly fixtureOnly: readonly string[];
}

/** 執行期合成警告 vs 夾具 `kittenWarnings`（依序逐筆比較；順序或內容不同皆判不一致）。 */
export function compareWarnings(runtime: readonly PlaceholderWarning[], fixture: readonly PlaceholderWarning[]): WarningComparison {
  const r = runtime.map(canonicalWarning);
  const f = fixture.map(canonicalWarning);
  const equal = r.length === f.length && r.every((x, i) => x === f[i]);
  return { equal, runtimeOnly: r.filter((x) => !f.includes(x)), fixtureOnly: f.filter((x) => !r.includes(x)) };
}
