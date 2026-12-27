// 來源：apps/web-vertical-slice/src/view-model/labels.ts（#124 commit，以 git log 查不到時寫 master 84eb8a9）；Android 副本，內容須與 Web 一致，由 test/view-model-drift.test.ts 守護
/**
 * 畫面文字對照（E8）：只把既有資料的「標籤／列舉值」對照成中文，不解讀基因型、不計算遺傳。
 * 未列於對照表之值一律原樣顯示（不猜測）。
 */

/** `geneticsSummaryTags`（game-core `resolveGeneticsSummaryTags` 輸出）→ 中文遺傳小知識標籤。 */
export const SUMMARY_TAG_LABELS: Readonly<Record<string, string>> = Object.freeze({
  dominant_white_expression: '顯性白',
  inherited_colorpoint: '重點色',
  colorpoint_carrier: '隱性重點色',
  calico_tricolor_expression: '三花',
  tortoiseshell_expression: '玳瑁',
  dilute_blue_expression: '稀釋藍',
  dilute_cream_expression: '稀釋奶油色',
  dilute_carrier: '隱性稀釋色',
  chocolate_expression: '巧克力色',
  chocolate_carrier: '隱性巧克力',
  silver_inhibitor_expression: '銀色',
  golden_shaded_expression: '金漸層',
  white_spotting_expression: '白斑',
  long_coat_expression: '長毛',
  long_coat_carrier: '隱性長毛',
  rare_male_calico_easter_egg: '罕見三花公貓',
  rare_male_tortoiseshell_easter_egg: '罕見玳瑁公貓',
});

/** 會顯示「罕見」緞帶的 `geneticsSummaryTags`（彩蛋標籤）。 */
export const RARE_SUMMARY_TAGS: readonly string[] = Object.freeze(['rare_male_calico_easter_egg', 'rare_male_tortoiseshell_easter_egg']);

/** 會顯示「罕見」緞帶的花色列舉值（`appearance.coatPattern`）。 */
export const RARE_COAT_PATTERNS: readonly string[] = Object.freeze(['starry_rare']);

export const COAT_PATTERN_LABELS: Readonly<Record<string, string>> = Object.freeze({
  solid: '純色',
  colorpoint: '重點色',
  tabby_mackerel: '虎斑',
  bicolor_tuxedo: '賓士',
  calico: '三花',
  tortoiseshell: '玳瑁',
  starry_rare: '星空',
});

export const COAT_LENGTH_LABELS: Readonly<Record<string, string>> = Object.freeze({ short: '短毛', long: '長毛' });

/** 暫代警告 `field` → 中文部位名稱。 */
export const WARNING_FIELD_LABELS: Readonly<Record<string, string>> = Object.freeze({
  'appearance.head': '頭型',
  'appearance.ears': '耳型',
  'appearance.eyes': '眼型',
  'appearance.body': '體型',
  'appearance.tail': '尾型',
  'appearance.coatPattern': '花色',
  'appearance.pupilColor': '瞳色',
  'options.coatLength': '毛長',
});

export function summaryTagLabel(tag: string): string {
  return SUMMARY_TAG_LABELS[tag] ?? tag;
}

export function coatPatternLabel(pattern: string): string {
  return COAT_PATTERN_LABELS[pattern] ?? pattern;
}

export function coatLengthLabel(length: string): string {
  return COAT_LENGTH_LABELS[length] ?? length;
}

export function warningFieldLabel(field: string): string {
  return WARNING_FIELD_LABELS[field] ?? field;
}

export type Gender = 'male' | 'female';

/** 只給文字；♂／♀ 由旁邊的性別圖示（ICO-04a／04b）呈現，避免符號重複。 */
export function kittenGenderLabel(gender: string): string {
  return gender === 'male' ? '男寶' : gender === 'female' ? '女寶' : '性別未標示';
}

export function parentRoleLabel(gender: string): string {
  return gender === 'male' ? '♂ 爸爸' : gender === 'female' ? '♀ 媽媽' : gender;
}

/** 性別標籤所用之文字＋底色配對（ui-tokens contrast pair id）。 */
export function genderPairId(gender: string): string {
  return gender === 'female' ? 'chip.pink' : 'chip.sky';
}
