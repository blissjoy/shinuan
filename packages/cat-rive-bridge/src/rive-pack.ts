/**
 * Rive 匯入計畫（`rive-import-plan.json`）純建構器（SHINUAN-B2-01a）。
 *
 * 規格依據：docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §2.1、§2.1.1、§3.1、§3.2；
 * docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md §1、§4.1。
 *
 * 本檔零平台 I/O：輸入為已解析之 `manifest.json` 物件，輸出為確定性（無時間戳）之計畫物件。
 * 檔案讀寫見 `./node`。座標一律逐字轉錄 manifest（§2.1.1「單一座標真相」），
 * 與 §2.1.1 表格不一致處僅標示 `warnings`，不自行改寫。
 */

import {
  CAT_MAIN_SM_INPUTS,
  RIVE_ARTBOARD_NAME,
  RIVE_ARTBOARD_SIZE,
  RIVE_DYNAMIC_SLOTS,
  RIVE_FILE_NAME,
  RIVE_STATE_MACHINE_NAME,
  SKELETON_NODES,
  STAGE_ANCHORS,
  STAGE_ANCHOR_NAMES,
  STATIC_LINEWORK_PIECES,
  STATUS_ICON_ANCHOR,
  type RiveDynamicSlot,
  type StageAnchorName,
  type StagePoint,
} from './constants';

export const RIVE_IMPORT_PLAN_SCHEMA = 'shinuan-rive-import-plan/v1' as const;
export const RIVE_IMPORT_PLAN_FILE_NAME = 'rive-import-plan.json' as const;

export type PlacementSemantic = 'in_place' | 'closeup' | 'aligned';

// ---------------------------------------------------------------------------
// §2.1.1 / §3.1 槽位對照規格
// ---------------------------------------------------------------------------

export interface DynamicSlotSpec {
  readonly slot: RiveDynamicSlot;
  /** manifest `part` 欄位。 */
  readonly part: string;
  /** 掛載骨骼／節點（§3.1 備註欄、美術規範 §4.1）。 */
  readonly mountNode: string;
  /** §2.1.1 表格之 `targetAnchor.name`。 */
  readonly anchor: StageAnchorName;
  /** §2.1.1 表格之 `placement`。 */
  readonly specPlacement: PlacementSemantic;
  /** 左右共用母片時之鏡像錨點（`eye_iris` 之 `mirror: eye_center_R`）。 */
  readonly useMirrorAnchor: boolean;
}

function slot(
  s: RiveDynamicSlot,
  part: string,
  mountNode: string,
  anchor: StageAnchorName,
  specPlacement: PlacementSemantic,
  useMirrorAnchor = false,
): DynamicSlotSpec {
  return Object.freeze({ slot: s, part, mountNode, anchor, specPlacement, useMirrorAnchor });
}

/** 17 個動態槽位 → 母片零件／掛載骨骼／§2.1.1 錨點（順序同 `RIVE_DYNAMIC_SLOTS`）。 */
export const DYNAMIC_SLOT_SPECS: readonly DynamicSlotSpec[] = Object.freeze([
  slot('slot_head', 'head', 'head', 'neck', 'in_place'),
  slot('slot_ear_L', 'ear_L', 'ear_L', 'ear_root_L', 'in_place'),
  slot('slot_ear_R', 'ear_R', 'ear_R', 'ear_root_R', 'in_place'),
  slot('slot_eye_socket_L', 'eye_socket_L', 'eye_clip_L', 'eye_center_L', 'in_place'),
  slot('slot_eye_socket_R', 'eye_socket_R', 'eye_clip_R', 'eye_center_R', 'in_place'),
  slot('slot_eye_iris_L', 'eye_iris', 'eye_L_pupil', 'eye_center_L', 'closeup'),
  slot('slot_eye_iris_R', 'eye_iris', 'eye_R_pupil', 'eye_center_R', 'closeup', true),
  slot('slot_nose', 'nose', 'nose', 'nose_mouth_center', 'closeup'),
  slot('slot_body_torso', 'body_torso', 'torso', 'pelvis', 'in_place'),
  slot('slot_chest_ruff', 'chest_ruff', 'torso', 'pelvis', 'in_place'),
  slot('slot_arm_L', 'arm_L', 'arm_L', 'pelvis', 'in_place'),
  slot('slot_arm_R', 'arm_R', 'arm_R', 'pelvis', 'in_place'),
  slot('slot_paw_pad_L', 'paw_pad', 'arm_L', 'pelvis', 'closeup'),
  slot('slot_paw_pad_R', 'paw_pad', 'arm_R', 'pelvis', 'closeup'),
  slot('slot_leg_L', 'leg_L', 'leg_L', 'pelvis', 'in_place'),
  slot('slot_leg_R', 'leg_R', 'leg_R', 'pelvis', 'in_place'),
  slot('slot_tail', 'tail', 'tail_1', 'tail_root', 'in_place'),
]);

/**
 * §2.1.1 表格：靜態線稿件群組之錨點與 placement。
 * `eyelid_expr` 依 2026-12-03 Q1 定案（PO `D4-Q1`）為 `in_place`（5 款母片與 `eye_socket` `1.0x` 原座標精確重合）。
 */
export const STATIC_LINEWORK_SPEC: Readonly<
  Record<'eyelid_expr' | 'mouth_expr' | 'whiskers', { readonly anchor: StageAnchorName; readonly specPlacement: PlacementSemantic }>
> = Object.freeze({
  eyelid_expr: Object.freeze({ anchor: 'eye_center_mid', specPlacement: 'in_place' }),
  mouth_expr: Object.freeze({ anchor: 'nose_mouth_center', specPlacement: 'aligned' }),
  whiskers: Object.freeze({ anchor: 'nose_mouth_center', specPlacement: 'in_place' }),
});

// ---------------------------------------------------------------------------
// manifest 解析（寬鬆讀取，結構錯誤以 warnings 呈現）
// ---------------------------------------------------------------------------

export interface BBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface ManifestTargetAnchor {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly basis: string;
  readonly placement: string;
  readonly mirror?: { readonly name: string; readonly x: number; readonly y: number };
}

export interface ManifestAsset {
  readonly id: string;
  readonly file: string;
  readonly sha256: string;
  readonly width: number;
  readonly height: number;
  readonly part: string;
  readonly variant: string;
  readonly layer: string;
  readonly contentBBox: BBox;
  readonly targetAnchor: ManifestTargetAnchor;
  readonly placement?: { readonly rule: string; readonly reference: StagePoint | null; readonly offset: { readonly dx: number; readonly dy: number } };
}

export interface ParsedManifest {
  readonly schemaVersion: unknown;
  readonly task: unknown;
  readonly pipelineVersion: unknown;
  readonly anchors: Readonly<Record<string, StagePoint>>;
  readonly assets: readonly ManifestAsset[];
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** 安全擷取例外文字：不呼叫 `String()`／`toString`，且擷取 `message` 本身拋錯時亦不外溢。 */
function errorText(e: unknown): string {
  try {
    if (typeof e === 'string') return e;
    if (e instanceof Error) {
      const m = e.message;
      return typeof m === 'string' ? m : 'Error';
    }
  } catch {
    // 擷取失敗：落入固定文字
  }
  return '未知例外';
}

const SNAPSHOT_MAX_DEPTH = 16;

/**
 * 以「每個屬性單次讀取」建立純 own-data 深層快照（基本值、陣列副本、純物件副本）。
 * 不留存任何原始物件參照；getter／proxy 拋錯時向上拋出，由呼叫端記入 `errors[]`。
 */
function snapshotData(v: unknown, depth = 0): unknown {
  if (v === null || v === undefined) return v;
  const t = typeof v;
  if (t === 'string' || t === 'number' || t === 'boolean') return v;
  if (t !== 'object') return undefined;
  if (depth >= SNAPSHOT_MAX_DEPTH) throw new Error('巢狀層級過深');
  const src = v as Record<string, unknown>;
  if (Array.isArray(v)) {
    const len: unknown = v.length;
    const n = typeof len === 'number' && Number.isInteger(len) && len >= 0 ? len : 0;
    const out: unknown[] = [];
    for (let i = 0; i < n; i += 1) out.push(snapshotData(src[i], depth + 1));
    return out;
  }
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(src)) {
    const value = snapshotData(src[k], depth + 1);
    Object.defineProperty(out, k, { value, enumerable: true, writable: true, configurable: true });
  }
  return out;
}

function snapshotBBox(v: unknown): BBox | null {
  if (!isObj(v)) return null;
  const x = v.x;
  const y = v.y;
  const width = v.width;
  const height = v.height;
  if (typeof x === 'number' && typeof y === 'number' && typeof width === 'number' && typeof height === 'number') {
    return { x, y, width, height };
  }
  return null;
}

/** 單一資產快照：每個欄位至多讀取 1 次；結構不完整回 `null`；getter 拋錯向上拋出。 */
function snapshotAsset(el: unknown): ManifestAsset | null {
  if (!isObj(el)) return null;
  const id = el.id;
  const file = el.file;
  const sha256 = snapshotData(el.sha256);
  const width = snapshotData(el.width);
  const height = snapshotData(el.height);
  const part = el.part;
  const variant = el.variant;
  const layer = el.layer;
  const contentBBox = snapshotBBox(el.contentBBox);
  const rawTa = el.targetAnchor;
  const placement = snapshotData(el.placement);
  if (typeof id !== 'string' || typeof file !== 'string' || typeof part !== 'string') return null;
  if (typeof layer !== 'string' || typeof variant !== 'string' || contentBBox === null) return null;
  if (!isObj(rawTa)) return null;
  const ta = snapshotData(rawTa) as Record<string, unknown>;
  if (typeof ta.name !== 'string' || typeof ta.x !== 'number' || typeof ta.y !== 'number') return null;
  const asset: Record<string, unknown> = {
    id,
    file,
    sha256,
    width,
    height,
    part,
    variant,
    layer,
    contentBBox,
    targetAnchor: ta,
  };
  if (placement !== undefined) asset.placement = placement;
  return asset as unknown as ManifestAsset;
}

/**
 * 解析 manifest 並建立純 own-data 快照（SHINUAN-BUG-RIVE-BRIDGE-ACCESSOR，D-04）。
 * `raw`、頂層欄位、anchors、assets 及各巢狀欄位皆嚴格單次讀取；任一階段 getter 拋錯皆捕獲並記入
 * `errors[]`（fail-closed），不外拋例外。後續 `buildRiveImportPlan()` 僅消費快照，不再重讀原始物件。
 */
export function parseManifest(raw: unknown): { manifest: ParsedManifest; errors: string[] } {
  const errors: string[] = [];
  const anchors: Record<string, StagePoint> = {};
  const assets: ManifestAsset[] = [];
  let root: Record<string, unknown> = {};
  let schemaVersion: unknown;
  let task: unknown;
  let pipelineVersion: unknown;

  let rootOk = true;
  try {
    if (isObj(raw)) root = raw;
    else errors.push('manifest 不是 JSON 物件');
  } catch (e) {
    rootOk = false;
    errors.push(`manifest 讀取失敗：${errorText(e)}`);
  }

  if (rootOk) {
    const readMeta = (key: 'schemaVersion' | 'task' | 'pipelineVersion'): unknown => {
      try {
        return snapshotData(root[key]);
      } catch (e) {
        errors.push(`manifest.${key} 讀取失敗：${errorText(e)}`);
        return undefined;
      }
    };
    schemaVersion = readMeta('schemaVersion');
    task = readMeta('task');
    pipelineVersion = readMeta('pipelineVersion');

    try {
      const rawAnchors = root.anchors;
      if (isObj(rawAnchors)) {
        for (const k of Object.keys(rawAnchors)) {
          try {
            const v = rawAnchors[k];
            if (!isObj(v)) continue;
            const x = v.x;
            const y = v.y;
            if (typeof x === 'number' && typeof y === 'number') {
              Object.defineProperty(anchors, k, { value: { x, y }, enumerable: true, writable: true, configurable: true });
            }
          } catch (e) {
            errors.push(`manifest.anchors.${k} 讀取失敗：${errorText(e)}`);
          }
        }
      } else {
        errors.push('manifest 缺少 anchors');
      }
    } catch (e) {
      errors.push(`manifest.anchors 讀取失敗：${errorText(e)}`);
    }

    try {
      const rawAssets = root.assets;
      if (Array.isArray(rawAssets)) {
        const len: unknown = rawAssets.length;
        const n = typeof len === 'number' && Number.isInteger(len) && len >= 0 ? len : 0;
        for (let i = 0; i < n; i += 1) {
          try {
            const snap = snapshotAsset(rawAssets[i]);
            if (snap) assets.push(snap);
            else errors.push(`manifest.assets[${i}] 結構不完整`);
          } catch (e) {
            errors.push(`manifest.assets[${i}] 讀取失敗：${errorText(e)}`);
          }
        }
      } else {
        errors.push('manifest 缺少 assets 陣列');
      }
    } catch (e) {
      errors.push(`manifest.assets 讀取失敗：${errorText(e)}`);
    }
  }

  return { manifest: { schemaVersion, task, pipelineVersion, anchors, assets }, errors };
}

// ---------------------------------------------------------------------------
// 計畫結構
// ---------------------------------------------------------------------------

export interface PlanFileEntry {
  readonly id: string;
  readonly file: string;
  readonly layer: string;
  readonly sha256: string;
  readonly size: { readonly width: number; readonly height: number };
  readonly contentBBox: BBox;
  /** manifest 原文 `targetAnchor`。 */
  readonly targetAnchor: ManifestTargetAnchor;
  /** manifest 原文 `placement`（若有）。 */
  readonly placementRule: ManifestAsset['placement'] | null;
}

export interface PlanSlotEntry {
  readonly slot: RiveDynamicSlot;
  readonly part: string;
  readonly mountNode: string;
  readonly anchor: StageAnchorName;
  /** Rive `ShinuanCatRoot` 舞台座標（§1）。 */
  readonly riveStageCoordinate: StagePoint;
  readonly specPlacement: PlacementSemantic;
  /** manifest `targetAnchor.placement`（多檔一致時之值；不一致為 `null`）。 */
  readonly manifestPlacement: string | null;
  readonly placementConsistent: boolean;
  readonly files: readonly PlanFileEntry[];
  readonly matched: boolean;
}

export interface PlanStaticEntry {
  readonly assetId: string;
  readonly group: string;
  readonly variant: string;
  readonly mountNode: string;
  readonly anchor: StageAnchorName;
  readonly riveStageCoordinate: StagePoint;
  readonly specPlacement: PlacementSemantic;
  readonly manifestPlacement: string | null;
  readonly placementConsistent: boolean;
  readonly file: PlanFileEntry | null;
  readonly matched: boolean;
}

export interface PlanAnchorEntry {
  readonly name: StageAnchorName;
  readonly riveStageCoordinate: StagePoint;
  /** manifest 對應值（`eye_center_mid` 由 manifest 左右眼中心計算中點）。 */
  readonly manifest: StagePoint | null;
  readonly matched: boolean;
}

export interface CoverageCount {
  readonly expected: number;
  readonly matched: number;
  readonly missing: readonly string[];
}

export interface RiveImportPlan {
  readonly schema: typeof RIVE_IMPORT_PLAN_SCHEMA;
  readonly task: 'SHINUAN-B2-01a';
  readonly riveFile: typeof RIVE_FILE_NAME;
  readonly artboard: { readonly name: typeof RIVE_ARTBOARD_NAME; readonly width: number; readonly height: number };
  readonly stateMachine: { readonly name: typeof RIVE_STATE_MACHINE_NAME; readonly inputs: typeof CAT_MAIN_SM_INPUTS };
  readonly statusIconAnchor: typeof STATUS_ICON_ANCHOR;
  readonly skeleton: typeof SKELETON_NODES;
  readonly source: {
    readonly assetDir: string;
    readonly manifestSchemaVersion: unknown;
    readonly manifestTask: unknown;
    readonly pipelineVersion: unknown;
  };
  readonly stageAnchors: readonly PlanAnchorEntry[];
  readonly dynamicSlots: readonly PlanSlotEntry[];
  readonly staticLinework: readonly PlanStaticEntry[];
  readonly referenceAssets: readonly PlanFileEntry[];
  readonly coverage: {
    readonly dynamicSlots: CoverageCount;
    readonly staticLinework: CoverageCount;
    readonly stageAnchors: CoverageCount;
  };
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
  /** 17 槽位＋10 靜態件＋9 錨點皆命中且無結構錯誤。 */
  readonly complete: boolean;
}

function toFileEntry(a: ManifestAsset): PlanFileEntry {
  return {
    id: a.id,
    file: a.file,
    layer: a.layer,
    sha256: a.sha256,
    size: { width: a.width, height: a.height },
    contentBBox: { x: a.contentBBox.x, y: a.contentBBox.y, width: a.contentBBox.width, height: a.contentBBox.height },
    targetAnchor: a.targetAnchor,
    placementRule: a.placement ?? null,
  };
}

function samePoint(a: StagePoint | null | undefined, b: StagePoint): boolean {
  return !!a && a.x === b.x && a.y === b.y;
}

function manifestAnchorFor(name: StageAnchorName, anchors: Readonly<Record<string, StagePoint>>): StagePoint | null {
  if (name === 'eye_center_mid') {
    const l = anchors.eye_center_L;
    const r = anchors.eye_center_R;
    return l && r ? { x: (l.x + r.x) / 2, y: (l.y + r.y) / 2 } : null;
  }
  return anchors[name] ?? null;
}

function uniquePlacement(files: readonly PlanFileEntry[]): string | null {
  const set = new Set(files.map((f) => f.targetAnchor.placement));
  return set.size === 1 ? ([...set][0] ?? null) : null;
}

/**
 * 由已解析（或原始）manifest 建立 Rive 匯入計畫。
 * @param assetDir 僅寫入計畫供追溯之資產目錄描述（建議 Repo 相對路徑），不做任何讀取。
 */
export function buildRiveImportPlan(rawManifest: unknown, assetDir = 'assets/cats/exotic_flat_face'): RiveImportPlan {
  const { manifest, errors } = parseManifest(rawManifest);
  const warnings: string[] = [];
  const byPart = new Map<string, ManifestAsset[]>();
  for (const a of manifest.assets) {
    const list = byPart.get(a.part) ?? [];
    list.push(a);
    byPart.set(a.part, list);
  }

  // §1 錨點
  const stageAnchors: PlanAnchorEntry[] = STAGE_ANCHOR_NAMES.map((name) => {
    const stage = STAGE_ANCHORS[name];
    const m = manifestAnchorFor(name, manifest.anchors);
    const matched = samePoint(m, stage);
    if (!matched) warnings.push(`錨點 ${name} 與 §1 舞台座標不一致或缺漏`);
    return { name, riveStageCoordinate: { x: stage.x, y: stage.y }, manifest: m, matched };
  });

  // 17 動態槽位
  const dynamicSlots: PlanSlotEntry[] = DYNAMIC_SLOT_SPECS.map((spec) => {
    const files = (byPart.get(spec.part) ?? []).map(toFileEntry);
    const coord = STAGE_ANCHORS[spec.anchor];
    let anchorOk = files.length > 0;
    for (const f of files) {
      const ta = f.targetAnchor;
      const name = spec.useMirrorAnchor ? ta.mirror?.name : ta.name;
      const pt = spec.useMirrorAnchor ? (ta.mirror ?? null) : { x: ta.x, y: ta.y };
      if (name !== spec.anchor || !samePoint(pt, coord)) {
        anchorOk = false;
        warnings.push(`${spec.slot}：母片 ${f.id} 錨點 ${String(name)} 與 §2.1.1 預期 ${spec.anchor} 不一致`);
      }
    }
    if (files.length === 0) warnings.push(`${spec.slot}：manifest 無 part=${spec.part} 之母片`);
    const manifestPlacement = uniquePlacement(files);
    const placementConsistent = manifestPlacement === spec.specPlacement;
    if (files.length > 0 && !placementConsistent) {
      warnings.push(
        `${spec.slot}：manifest placement=${String(manifestPlacement)} 與 §2.1.1 表格 ${spec.specPlacement} 不一致（依 manifest 原文轉錄，待規格持有人裁示）`,
      );
    }
    return {
      slot: spec.slot,
      part: spec.part,
      mountNode: spec.mountNode,
      anchor: spec.anchor,
      riveStageCoordinate: { x: coord.x, y: coord.y },
      specPlacement: spec.specPlacement,
      manifestPlacement,
      placementConsistent,
      files,
      matched: anchorOk,
    };
  });

  // 10 靜態線稿件
  const byId = new Map(manifest.assets.map((a) => [a.id, a] as const));
  const staticLinework: PlanStaticEntry[] = STATIC_LINEWORK_PIECES.map((piece) => {
    const spec = STATIC_LINEWORK_SPEC[piece.group];
    const coord = STAGE_ANCHORS[spec.anchor];
    const asset = byId.get(piece.assetId);
    const file = asset ? toFileEntry(asset) : null;
    const anchorOk = !!file && file.targetAnchor.name === spec.anchor && samePoint(file.targetAnchor, coord);
    if (!asset) warnings.push(`靜態線稿件 ${piece.assetId} 不存在於 manifest`);
    else if (!anchorOk) warnings.push(`靜態線稿件 ${piece.assetId} 錨點與 §2.1.1 預期 ${spec.anchor} 不一致`);
    const manifestPlacement = file ? file.targetAnchor.placement : null;
    const placementConsistent = manifestPlacement === spec.specPlacement;
    if (file && !placementConsistent) {
      warnings.push(
        `${piece.assetId}：manifest placement=${String(manifestPlacement)} 與 §2.1.1 表格 ${spec.specPlacement} 不一致（依 manifest 原文轉錄，待規格持有人裁示）`,
      );
    }
    return {
      assetId: piece.assetId,
      group: piece.group,
      variant: piece.variant,
      mountNode: piece.mountNode,
      anchor: spec.anchor,
      riveStageCoordinate: { x: coord.x, y: coord.y },
      specPlacement: spec.specPlacement,
      manifestPlacement,
      placementConsistent,
      file,
      matched: anchorOk,
    };
  });

  const usedParts = new Set(DYNAMIC_SLOT_SPECS.map((s) => s.part));
  const staticIds = new Set(STATIC_LINEWORK_PIECES.map((p) => p.assetId));
  const referenceAssets = manifest.assets.filter((a) => !usedParts.has(a.part) && !staticIds.has(a.id)).map(toFileEntry);

  const count = <T extends { matched: boolean }>(list: readonly T[], key: (t: T) => string): CoverageCount => ({
    expected: list.length,
    matched: list.filter((x) => x.matched).length,
    missing: list.filter((x) => !x.matched).map(key),
  });

  const coverage = {
    dynamicSlots: count(dynamicSlots, (s) => s.slot),
    staticLinework: count(staticLinework, (s) => s.assetId),
    stageAnchors: count(stageAnchors, (s) => s.name),
  };

  const complete =
    errors.length === 0 &&
    dynamicSlots.length === RIVE_DYNAMIC_SLOTS.length &&
    coverage.dynamicSlots.missing.length === 0 &&
    coverage.staticLinework.missing.length === 0 &&
    coverage.stageAnchors.missing.length === 0;

  return {
    schema: RIVE_IMPORT_PLAN_SCHEMA,
    task: 'SHINUAN-B2-01a',
    riveFile: RIVE_FILE_NAME,
    artboard: { name: RIVE_ARTBOARD_NAME, width: RIVE_ARTBOARD_SIZE.width, height: RIVE_ARTBOARD_SIZE.height },
    stateMachine: { name: RIVE_STATE_MACHINE_NAME, inputs: CAT_MAIN_SM_INPUTS },
    statusIconAnchor: STATUS_ICON_ANCHOR,
    skeleton: SKELETON_NODES,
    source: {
      assetDir,
      manifestSchemaVersion: manifest.schemaVersion,
      manifestTask: manifest.task,
      pipelineVersion: manifest.pipelineVersion,
    },
    stageAnchors,
    dynamicSlots,
    staticLinework,
    referenceAssets,
    coverage,
    errors,
    warnings,
    complete,
  };
}
