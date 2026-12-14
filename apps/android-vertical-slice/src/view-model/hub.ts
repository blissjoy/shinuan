/**
 * SCR-ADOPT-01「拾起你我緣分」配對中控台之純 TS 檢視層（#232 PR-2）。
 *
 * 只整理既有資料：代表花色補格（`topCoats`）、機率條寬度、換貓動作序列與單一性別挑選清單；
 * 不解讀基因型、不計算遺傳（E2）。Web 與 Android 兩份位元組一致（view-model-drift.test.ts 把關）。
 */
import type { FlowAction, ParentView, PairingPreviewView } from '@shinuan/adoption-flow';
import { probabilitySegments, type ProbabilitySegment } from './flow';
import { summaryTagLabel } from './labels';

export type TopCoat = PairingPreviewView['topCoats'][number];

/** 預覽列總格數：前 3 格為實線柔霧框、後 2 格為問號未解鎖虛線框。 */
export const PREVIEW_SLOT_COUNT = 5;
export const PREVIEW_COAT_SLOT_COUNT = 3;

/**
 * 補滿固定 3 格：1 色→[c0,c0,c0]；2 色→[c0,c1,c0]；3 色→[c0,c1,c2]；空陣列→空陣列（安全後備，不丟例外）。
 * 超過 3 色時只取前 3 色。
 */
export function padTopCoats(topCoats: readonly TopCoat[]): readonly TopCoat[] {
  const c0 = topCoats[0];
  if (c0 === undefined) return Object.freeze([]);
  const c1 = topCoats[1] ?? c0;
  const c2 = topCoats[2] ?? c0;
  return Object.freeze([c0, c1, c2]);
}

export type PreviewSlot =
  | { readonly index: number; readonly kind: 'coat'; readonly coat: TopCoat }
  | { readonly index: number; readonly kind: 'mystery' };

/** 5 格預覽列：前 3 格＝實心（代表花色），第 4、5 格＝問號未解鎖（虛線）；無代表花色（空陣列）時 5 格皆為問號格（安全後備）。 */
export function buildPreviewSlots(topCoats: readonly TopCoat[]): readonly PreviewSlot[] {
  const coats = padTopCoats(topCoats);
  const slots: PreviewSlot[] = [];
  for (let index = 0; index < PREVIEW_SLOT_COUNT; index += 1) {
    const coat = index < PREVIEW_COAT_SLOT_COUNT ? coats[index] : undefined;
    slots.push(coat === undefined ? { index, kind: 'mystery' } : { index, kind: 'coat', coat });
  }
  return Object.freeze(slots);
}

export interface ProbabilityBarSegment extends ProbabilitySegment {
  /** 條上寬度百分比（各段 pct 加總正規化到 100；加總為 0 時平均不顯示，寬度皆 0）。 */
  readonly widthPct: number;
}

/** 機率條三段（同色系為兩段）：標籤與百分比沿用 `probabilitySegments`（SPEC-ADOPT-01 §Step 1：像爸爸色／像媽媽色／驚喜新色）。 */
export function buildProbabilityBar(preview: PairingPreviewView): readonly ProbabilityBarSegment[] {
  const segments = probabilitySegments(preview);
  const total = segments.reduce((sum, s) => sum + s.pct, 0);
  return Object.freeze(segments.map((s) => ({ ...s, widthPct: total > 0 ? (s.pct / total) * 100 : 0 })));
}

/** 父母卡片上的基因標籤膠囊文字（`ParentView.summaryTags` 經 labels 轉譯；無標籤回傳空陣列）。 */
export function parentSummaryTagLabels(view: Pick<ParentView, 'summaryTags'>): readonly string[] {
  return Object.freeze(view.summaryTags.map((tag) => summaryTagLabel(tag)));
}

/** 中控台換貓：先 `BACK` 回選父母步驟，再以新配對 `SELECT_PARENTS`（不改 `LEGAL_ACTIONS`）。 */
export function swapParentsActions(fatherParentId: string, motherParentId: string): readonly FlowAction[] {
  return Object.freeze([{ type: 'BACK' }, { type: 'SELECT_PARENTS', fatherParentId, motherParentId }] as const satisfies readonly FlowAction[]);
}

/** 單一性別挑選清單：由 `ParentView[]` 依性別過濾，保持原順序。 */
export function parentsByGender(views: readonly ParentView[], gender: 'male' | 'female'): readonly ParentView[] {
  return Object.freeze(views.filter((v) => v.parent.gender === gender));
}
