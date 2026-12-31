/**
 * 輸入正規化、向下相容回退、未知變體回退與確定性快取鍵
 * （PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §1.1、§2.1、§2.3）。
 */

import {
  COAT_LENGTH_PHENOTYPES,
  COAT_PATTERN_TRAITS,
  PUPIL_COLOR_TRAITS,
} from '../../contracts/src/index';
import type {
  BodyLevel,
  CoatLengthPhenotype,
  CoatPatternTrait,
  PetAppearance,
  PigmentedFeatureColor,
  PupilColorTrait,
} from '../../contracts/src/index';
import { BODY_FIT_TAG, normalizeBodyLevel } from './body-level';
import { canonicalJson } from './canonical-json';
import {
  COMPOSITOR_VERSION,
  DEFAULT_NOSE_PINK,
  DEFAULT_NOSE_SEAL,
  FALLBACK_COAT_PATTERN,
  FALLBACK_PUPIL_COLOR,
} from './constants';
import { faceLineHex, hasBrightHead, liftedNoseHex } from './display-colors';
import { maskEdgeTags } from './mask-edges';
import { sha256Utf8 } from './sha256';

/**
 * 鼻頭／肉球色輸入：與 `PigmentedFeatureColor` 結構相容，另明確容許橋接層傳入之 `secondaryHex: undefined`
 * （§1.1：`undefined` 一律正規化為 `null`）。
 */
export interface FeatureColorInput {
  readonly id: string;
  readonly hex: string;
  readonly secondaryHex?: string | null | undefined;
}

/** `composeCatParts` 第二參數（§1.1：S1-04 選配增量欄位；顯式 `undefined` 視同未提供）。 */
export interface ExtendedVisualOptions {
  readonly coatLength?: CoatLengthPhenotype | undefined;
  readonly noseColor?: PigmentedFeatureColor | FeatureColorInput | undefined;
  readonly pawPadColor?: PigmentedFeatureColor | FeatureColorInput | undefined;
  /** 為 `true` 時額外合成 7 張專用姿勢槽（`assetId` 18..24）與 3 張理毛槽（54..56），共 27 槽；預設 `false`（17 槽）。 */
  readonly includePoseSlots?: boolean | undefined;
  /** 為 `true` 時額外合成 20 張側面槽（`assetId` 25..44）；須提供齊全的側面資產池；預設 `false`。 */
  readonly includeSideSlots?: boolean | undefined;
  /** 體型等級（D-HL-24）：1、2 會加寬身體；省略、0 或其他值與原輸出相同。 */
  readonly bodyLevel?: BodyLevel | undefined;
}

/** 正規化後之鼻頭／肉球色（`secondaryHex` 恆為 `string | null`）。 */
export interface NormalizedFeatureColor {
  readonly id: string;
  readonly hex: string;
  readonly secondaryHex: string | null;
}

export type CompositorWarningCode =
  | 'variant_fallback'
  | 'unknown_coat_pattern'
  | 'unknown_pupil_color'
  | 'invalid_coat_length'
  | 'pattern_mask_missing';

export interface CompositorWarning {
  readonly code: CompositorWarningCode;
  readonly field: string;
  readonly requested: unknown;
  readonly fallback: string;
  readonly message: string;
}

/** 解析完成之視覺參數（快取鍵之 `coatLength`／`noseColor`／`pawPadColor` 取自此處）。 */
export interface ResolvedVisualOptions {
  readonly coatLength: CoatLengthPhenotype;
  readonly noseColor: NormalizedFeatureColor;
  readonly pawPadColor: NormalizedFeatureColor;
  /** 實際用於合成之花色（未知值已回退）。 */
  readonly coatPattern: CoatPatternTrait;
  /** 實際用於合成之虹膜（未知值已回退）。 */
  readonly pupilColor: PupilColorTrait;
  readonly warnings: readonly CompositorWarning[];
  /** 是否額外合成 7 張姿勢槽與 3 張理毛槽（僅 `options.includePoseSlots === true` 時為 `true`）。 */
  readonly includePoseSlots: boolean;
  /** 是否額外合成 20 張側面槽（僅 `options.includeSideSlots === true` 時為 `true`）。 */
  readonly includeSideSlots: boolean;
  /** 實際套用的體型等級。 */
  readonly bodyLevel: BodyLevel;
}

function includes<T extends string>(list: readonly T[], value: unknown): value is T {
  return typeof value === 'string' && (list as readonly string[]).includes(value);
}

function normalizeFeatureColor(color: FeatureColorInput): NormalizedFeatureColor {
  return { id: color.id, hex: color.hex, secondaryHex: color.secondaryHex ?? null };
}

/** §1.1：`coatLength` 未提供時依 `body`／`tail` 推導。 */
export function deriveDefaultCoatLength(appearance: PetAppearance): CoatLengthPhenotype {
  const longBody = appearance.body === 'large_fluffy' || appearance.body === 'giant_fluffy';
  return longBody || appearance.tail === 'fluffy_plume' ? 'long' : 'short';
}

/** §1.1：`noseColor` 未提供時之預設。 */
export function deriveDefaultNoseColor(appearance: PetAppearance): NormalizedFeatureColor {
  return appearance.coatPattern === 'colorpoint' ? { ...DEFAULT_NOSE_SEAL } : { ...DEFAULT_NOSE_PINK };
}

/**
 * 解析 §1.1 向下相容回退與未知枚舉之確定性回退（記錄警告、不拋例外）。
 * 色碼格式之檢查由合成階段負責。
 */
export function resolveVisualOptions(
  appearance: PetAppearance,
  options?: ExtendedVisualOptions,
): ResolvedVisualOptions {
  const warnings: CompositorWarning[] = [];

  let coatLength: CoatLengthPhenotype;
  const requestedLength = options?.coatLength;
  if (requestedLength === undefined) {
    coatLength = deriveDefaultCoatLength(appearance);
  } else if (includes(COAT_LENGTH_PHENOTYPES, requestedLength)) {
    coatLength = requestedLength;
  } else {
    coatLength = deriveDefaultCoatLength(appearance);
    warnings.push({
      code: 'invalid_coat_length',
      field: 'options.coatLength',
      requested: requestedLength,
      fallback: coatLength,
      message: `未知 coatLength ${JSON.stringify(requestedLength)}，依 §1.1 回退為 ${coatLength}`,
    });
  }

  const noseColor = options?.noseColor ? normalizeFeatureColor(options.noseColor) : deriveDefaultNoseColor(appearance);
  const pawPadColor = options?.pawPadColor
    ? normalizeFeatureColor(options.pawPadColor)
    : { id: noseColor.id, hex: noseColor.hex, secondaryHex: noseColor.secondaryHex ?? null };

  let coatPattern: CoatPatternTrait;
  if (includes(COAT_PATTERN_TRAITS, appearance.coatPattern)) {
    coatPattern = appearance.coatPattern;
  } else {
    coatPattern = FALLBACK_COAT_PATTERN;
    warnings.push({
      code: 'unknown_coat_pattern',
      field: 'appearance.coatPattern',
      requested: appearance.coatPattern,
      fallback: coatPattern,
      message: `未知 coatPattern ${JSON.stringify(appearance.coatPattern)}，確定性回退為 ${coatPattern}`,
    });
  }

  let pupilColor: PupilColorTrait;
  if (includes(PUPIL_COLOR_TRAITS, appearance.pupilColor)) {
    pupilColor = appearance.pupilColor;
  } else {
    pupilColor = FALLBACK_PUPIL_COLOR;
    warnings.push({
      code: 'unknown_pupil_color',
      field: 'appearance.pupilColor',
      requested: appearance.pupilColor,
      fallback: pupilColor,
      message: `未知 pupilColor ${JSON.stringify(appearance.pupilColor)}，確定性回退為 ${pupilColor}`,
    });
  }

  return {
    coatLength,
    noseColor,
    pawPadColor,
    coatPattern,
    pupilColor,
    warnings,
    includePoseSlots: options?.includePoseSlots === true,
    includeSideSlots: options?.includeSideSlots === true,
    bodyLevel: normalizeBodyLevel(options?.bodyLevel),
  };
}

/** 快取鍵輸入物件（§2.3）：`appearance` 原樣保留，其餘取解析後值。 */
export function buildCacheKeyPayload(appearance: PetAppearance, resolved: ResolvedVisualOptions): unknown {
  const payload = {
    appearance,
    coatLength: resolved.coatLength,
    noseColor: resolved.noseColor,
    pawPadColor: resolved.pawPadColor,
    compositorVersion: COMPOSITOR_VERSION,
  };
  // 鼻頭有提亮時加入顯示色，讓提亮前的快取失效；沒有提亮的貓快取鍵不變（#391）。
  const displayNoseHex = liftedNoseHex(resolved.coatPattern, appearance.colorParams, resolved.noseColor.hex);
  // 嘴線與閉眼線有換色、花色遮罩邊緣有修整的貓同理。
  const displayMouthLineHex = faceLineHex('mouth', resolved.coatPattern, appearance.colorParams);
  const displayEyeLineHex = faceLineHex('eyes', resolved.coatPattern, appearance.colorParams);
  const maskEdges = maskEdgeTags(resolved.coatPattern, appearance.head, resolved.includePoseSlots, resolved.includeSideSlots);
  // 預設（17 槽）快取鍵維持不變；僅要求姿勢槽或側面槽時加入對應旗標以區分快取項目。
  return {
    ...payload,
    ...(displayNoseHex ? { displayNoseHex } : {}),
    ...(displayMouthLineHex ? { displayMouthLineHex } : {}),
    ...(displayEyeLineHex ? { displayEyeLineHex } : {}),
    ...(maskEdges.length > 0 ? { maskEdges } : {}),
    ...(hasBrightHead(resolved.coatPattern, appearance.head, appearance.colorParams) ? { headTone: 'bright' } : {}),
    // 蓬鬆長尾放大後，放大前的快取失效。
    ...(appearance.tail === 'fluffy_plume' ? { tailFit: 'plume-2' } : {}),
    ...(resolved.includePoseSlots ? { includePoseSlots: true } : {}),
    ...(resolved.includeSideSlots ? { includeSideSlots: true } : {}),
    // 等級 0 的快取鍵不變。
    ...(resolved.bodyLevel ? { bodyLevel: resolved.bodyLevel, bodyFit: BODY_FIT_TAG } : {}),
  };
}

/** `cacheKey = sha256(canonicalJson({ appearance, coatLength, noseColor, pawPadColor, compositorVersion: 'v1' }))`；鼻頭有提亮時另含 `displayNoseHex`，嘴線、閉眼線有換色時另含 `displayMouthLineHex`、`displayEyeLineHex`，遮罩邊緣有修整時另含 `maskEdges`；淺色頭部有提亮時另含 `headTone`；蓬鬆長尾另含 `tailFit`；體型等級 1、2 另含 `bodyLevel`、`bodyFit`。 */
export function computeCacheKey(appearance: PetAppearance, options?: ExtendedVisualOptions): string {
  const resolved = resolveVisualOptions(appearance, options);
  return sha256Utf8(canonicalJson(buildCacheKeyPayload(appearance, resolved)));
}
