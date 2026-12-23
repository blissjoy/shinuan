/**
 * Virtual Perch Grid Schema 與 Fail-Closed 驗證
 * 規格：docs/specs/PHASE-B-NATIVE-BRIDGE-UI-CONTRACT.md §1.2；PHASE-B-MOBILE-UIUX-OVERLAY-DESIGN.md §3.3
 * 純 TypeScript、零平台依賴。僅記錄 [0,1] 正規化座標，不含任何 App 名稱或 package name。
 */

export type PerchGridPresetId = '4x5' | '4x6' | '5x6';
export type CatScalePreset = 'small' | 'standard' | 'large';
export type DesktopPerchKind = 'widget' | 'app_tile' | 'dock';

export interface DesktopPerchPlatform {
  readonly id: string;
  readonly kind: DesktopPerchKind;
  /** 0 <= x1Norm < x2Norm <= 1 */
  readonly x1Norm: number;
  readonly x2Norm: number;
  /** 著陸上緣 Y 比率：0 < yNorm <= 1 */
  readonly yNorm: number;
  readonly enabled: boolean;
}

export interface VirtualPerchGridConfig {
  readonly schemaVersion: 1;
  readonly presetId: PerchGridPresetId;
  readonly catScalePreset: CatScalePreset;
  readonly platforms: readonly DesktopPerchPlatform[];
  readonly updatedAt: number;
}

export const PERCH_GRID_PRESET_IDS: readonly PerchGridPresetId[] = ['4x5', '4x6', '5x6'];
export const CAT_SCALE_PRESETS: readonly CatScalePreset[] = ['small', 'standard', 'large'];
export const DESKTOP_PERCH_KINDS: readonly DesktopPerchKind[] = ['widget', 'app_tile', 'dock'];

export const CAT_SCALE_PRESET_RATIOS: Readonly<Record<CatScalePreset, number>> = {
  small: 0.22,
  standard: 0.28,
  large: 0.34,
};

export const PERCH_JUMP_PREP_PARAMS = { durationMs: 130, scaleX: 1.18, scaleY: 0.8 } as const;
export const PERCH_LAND_SQUASH_PARAMS = { scaleX: 1.2, scaleY: 0.8 } as const;
/** 窄方塊禁走比例：改引用 @shinuan/motion-physics（#324，D-263-44），不留重複定義。 */
export { NARROW_TILE_MIN_WIDTH_RATIO } from '@shinuan/motion-physics';

const PRESET_DIMENSIONS: Readonly<Record<PerchGridPresetId, { cols: number; rows: number }>> = {
  '4x5': { cols: 4, rows: 5 },
  '4x6': { cols: 4, rows: 6 },
  '5x6': { cols: 5, rows: 6 },
};

function round4(n: number): number {
  return Math.round(n * 10000) / 10000;
}

/** 內建預設格線（含頂部 widget、app_tile 格線與 enabled dock 保底）。 */
export function createDefaultPerchGridConfig(presetId: PerchGridPresetId): VirtualPerchGridConfig {
  const dims = PRESET_DIMENSIONS[presetId];
  const platforms: DesktopPerchPlatform[] = [
    { id: 'widget_top', kind: 'widget', x1Norm: 0.05, x2Norm: 0.95, yNorm: 0.2, enabled: true },
  ];
  const marginX = 0.05;
  const tileW = (1 - marginX * 2) / dims.cols;
  const rowStep = 0.62 / dims.rows;
  for (let r = 1; r <= dims.rows; r += 1) {
    const yNorm = round4(0.25 + r * rowStep);
    for (let c = 1; c <= dims.cols; c += 1) {
      const x1Norm = round4(marginX + (c - 1) * tileW);
      const x2Norm = round4(marginX + c * tileW);
      platforms.push({ id: `grid_r${r}_c${c}`, kind: 'app_tile', x1Norm, x2Norm, yNorm, enabled: true });
    }
  }
  platforms.push({ id: 'dock', kind: 'dock', x1Norm: 0, x2Norm: 1, yNorm: 0.95, enabled: true });
  return { schemaVersion: 1, presetId, catScalePreset: 'standard', platforms, updatedAt: 0 };
}

export type PerchGridFallbackReason =
  | 'json_syntax_error'
  | 'root_not_plain_object'
  | 'schema_version_invalid'
  | 'preset_id_invalid'
  | 'cat_scale_preset_invalid'
  | 'updated_at_invalid'
  | 'platforms_not_array'
  | 'platform_not_plain_object'
  | 'platform_id_invalid'
  | 'platform_id_duplicate'
  | 'platform_kind_invalid'
  | 'platform_enabled_invalid'
  | 'platform_coord_not_finite'
  | 'platform_x_range_invalid'
  | 'platform_y_range_invalid'
  | 'missing_enabled_dock'
  | 'unexpected_error';

export interface PerchGridFallbackDiagnostic {
  readonly reason: PerchGridFallbackReason;
  readonly detail: string;
}

export type ParseVirtualPerchGridResult =
  | { readonly ok: true; readonly config: VirtualPerchGridConfig; readonly fallback: null }
  | { readonly ok: false; readonly config: VirtualPerchGridConfig; readonly fallback: PerchGridFallbackDiagnostic };

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return false;
  const proto: unknown = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function fallback(reason: PerchGridFallbackReason, detail: string): ParseVirtualPerchGridResult {
  return { ok: false, config: createDefaultPerchGridConfig('4x6'), fallback: { reason, detail } };
}

/** Fail-Closed：任何異常一律回退內建 '4x6'，不拋錯。 */
export function parseVirtualPerchGridConfig(input: unknown): ParseVirtualPerchGridResult {
  try {
    return parseInner(input);
  } catch (error) {
    return fallback('unexpected_error', error instanceof Error ? error.name : 'unknown');
  }
}

function parseInner(input: unknown): ParseVirtualPerchGridResult {
  let root: unknown = input;
  if (typeof input === 'string') {
    try {
      root = JSON.parse(input);
    } catch {
      return fallback('json_syntax_error', 'JSON.parse failed');
    }
  }
  if (!isPlainObject(root)) return fallback('root_not_plain_object', 'root is not a plain object');

  if (root['schemaVersion'] !== 1) return fallback('schema_version_invalid', 'schemaVersion must be 1');
  const presetId = root['presetId'];
  if (!PERCH_GRID_PRESET_IDS.includes(presetId as PerchGridPresetId)) {
    return fallback('preset_id_invalid', 'unknown presetId');
  }
  const catScalePreset = root['catScalePreset'];
  if (!CAT_SCALE_PRESETS.includes(catScalePreset as CatScalePreset)) {
    return fallback('cat_scale_preset_invalid', 'unknown catScalePreset');
  }
  const updatedAt = root['updatedAt'];
  if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt) || updatedAt < 0) {
    return fallback('updated_at_invalid', 'updatedAt must be finite and >= 0');
  }
  const rawPlatforms = root['platforms'];
  if (!Array.isArray(rawPlatforms)) return fallback('platforms_not_array', 'platforms must be an array');

  const seen = new Set<string>();
  const platforms: DesktopPerchPlatform[] = [];
  for (let i = 0; i < rawPlatforms.length; i += 1) {
    const p: unknown = rawPlatforms[i];
    if (!isPlainObject(p)) return fallback('platform_not_plain_object', `platforms[${i}]`);
    const id = p['id'];
    if (typeof id !== 'string' || id.trim() === '') return fallback('platform_id_invalid', `platforms[${i}].id`);
    if (seen.has(id)) return fallback('platform_id_duplicate', `platforms[${i}].id`);
    seen.add(id);
    const kind = p['kind'];
    if (!DESKTOP_PERCH_KINDS.includes(kind as DesktopPerchKind)) {
      return fallback('platform_kind_invalid', `platforms[${i}].kind`);
    }
    const enabled = p['enabled'];
    if (typeof enabled !== 'boolean') return fallback('platform_enabled_invalid', `platforms[${i}].enabled`);
    const x1Norm = p['x1Norm'];
    const x2Norm = p['x2Norm'];
    const yNorm = p['yNorm'];
    if (
      typeof x1Norm !== 'number' || !Number.isFinite(x1Norm) ||
      typeof x2Norm !== 'number' || !Number.isFinite(x2Norm) ||
      typeof yNorm !== 'number' || !Number.isFinite(yNorm)
    ) {
      return fallback('platform_coord_not_finite', `platforms[${i}]`);
    }
    if (!(x1Norm >= 0 && x1Norm < x2Norm && x2Norm <= 1)) {
      return fallback('platform_x_range_invalid', `platforms[${i}]`);
    }
    if (!(yNorm > 0 && yNorm <= 1)) return fallback('platform_y_range_invalid', `platforms[${i}]`);
    platforms.push({ id, kind: kind as DesktopPerchKind, x1Norm, x2Norm, yNorm, enabled });
  }
  if (!platforms.some((p) => p.kind === 'dock' && p.enabled)) {
    return fallback('missing_enabled_dock', 'no enabled dock platform');
  }
  return {
    ok: true,
    config: {
      schemaVersion: 1,
      presetId: presetId as PerchGridPresetId,
      catScalePreset: catScalePreset as CatScalePreset,
      platforms,
      updatedAt,
    },
    fallback: null,
  };
}
