// SHINUAN-B2-01b｜`shinuan_cat_core.riv` 白箱契約測試（AC-1～AC-5）。
// 離線執行本機 Rive CLI：`rive <project> --verify` 與 `rive inspect <project> --json --all`，
// 並直接讀取 assets/rive/shinuan_cat_core.riv 檢核檔頭與嵌入內容。
// 規格依據：docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §3.1、§3.2、§4、§5（TC-B2-01～TC-B2-03）；
//           docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md §1、§4.1、§4.3。
// Rive CLI 解析順序：RIVE_CLI_PATH → PATH → %USERPROFILE%\.rive\bin\rive.exe；找不到即判定失敗（不略過）。

import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  OFFICIAL_RIV,
  REPO_ROOT,
  RIV_MAGIC,
  RML_PROJECT_DIR,
  RiveLaunchError,
  buildSpawnPlan,
  checkRivFile,
  isWindowsBatchScript,
  judgeVerify,
  parseVerifySummary,
  quoteCmdArg,
  resolveRiveCli,
  riveInspect,
  riveVerify,
  runRive,
} from '../../scripts/rive-build.mjs';

// ---------------------------------------------------------------------------
// 契約常數（逐字鎖定）
// ---------------------------------------------------------------------------

const ARTBOARD = 'ShinuanCatRoot';
const STATE_MACHINE = 'CatMainSM';
const ASSET_DIR = join(REPO_ROOT, 'assets', 'cats', 'exotic_flat_face');

const INPUTS: ReadonlyArray<readonly [string, 'Number' | 'Boolean' | 'Trigger', number | boolean | null]> = [
  ['coreAnimIndex', 'Number', 0],
  ['isSleeping', 'Boolean', false],
  ['isHealthCritical', 'Boolean', false],
  ['tailStateIndex', 'Number', 0],
  ['eyelidExprIndex', 'Number', 0],
  ['mouthExprIndex', 'Number', 0],
  ['blinkTrigger', 'Trigger', null],
  ['lookX', 'Number', 0],
  ['lookY', 'Number', 0],
  ['turnDir', 'Number', 0],
  ['petTilt', 'Number', 0],
  ['localMotionIndex', 'Number', 0],
  ['bodyShapeIndex', 'Number', 0],
  ['sideWalkSpeed', 'Number', 1],
];

/** 17 動態槽位 → 本機預覽佔位母片與掛載節點（祖先鏈須包含 mountNode）。 */
const DYNAMIC_SLOTS: ReadonlyArray<readonly [string, string, string]> = [
  ['slot_head', 'head__flat_face__fur_base.png', 'head'],
  ['slot_ear_L', 'ear_L__small_round__fur_base.png', 'ear_L'],
  ['slot_ear_R', 'ear_R__small_round__fur_base.png', 'ear_R'],
  ['slot_eye_socket_L', 'eye_socket_L__big_round__linework.png', 'eye_L_group'],
  ['slot_eye_socket_R', 'eye_socket_R__big_round__linework.png', 'eye_R_group'],
  ['slot_eye_iris_L', 'eye_iris__standard__base.png', 'eye_L_pupil'],
  ['slot_eye_iris_R', 'eye_iris__standard__base.png', 'eye_R_pupil'],
  ['slot_nose', 'nose__standard__base.png', 'muzzle_group'],
  ['slot_body_torso', 'body_torso__chubby__fur_base.png', 'torso'],
  ['slot_chest_ruff', 'chest_ruff__fluffy__fur_base.png', 'torso'],
  ['slot_arm_L', 'arm_L__standard__fur_base.png', 'arm_L'],
  ['slot_arm_R', 'arm_R__standard__fur_base.png', 'arm_R'],
  ['slot_paw_pad_L', 'paw_pad__standard__base.png', 'arm_L'],
  ['slot_paw_pad_R', 'paw_pad__standard__base.png', 'arm_R'],
  ['slot_leg_L', 'leg_L__standard__fur_base.png', 'leg_L'],
  ['slot_leg_R', 'leg_R__standard__fur_base.png', 'leg_R'],
  ['slot_tail', 'tail__short_bobtail__fur_base.png', 'tail_1'],
];
/** 姿勢槽位（PIT-015 命名；含 3 個理毛）→ cats/poses 母片。 */
const POSE_SLOTS: ReadonlyArray<readonly [string, string]> = [
  ['slot_pose_sleep_curl', 'body_torso__pose_sleep_curl__fur_base.png'],
  ['slot_pose_jump_leap', 'body_torso__pose_jump_leap__fur_base.png'],
  ['slot_pose_belly_roll', 'body_torso__pose_belly_roll__fur_base.png'],
  ['slot_pose_loaf', 'body_torso__pose_loaf__fur_base.png'],
  ['slot_pose_play', 'body_torso__pose_play__fur_base.png'],
  ['slot_pose_side_sleep', 'body_torso__pose_side_sleep__fur_base.png'],
  ['slot_pose_stretch', 'body_torso__pose_stretch__fur_base.png'],
  ['slot_pose_groom_face', 'body_torso__pose_groom_face__fur_base.png'],
  ['slot_pose_groom_chest', 'body_torso__pose_groom_chest__fur_base.png'],
  ['slot_pose_groom_leg', 'body_torso__pose_groom_leg__fur_base.png'],
];
const EYELIDS = ['neutral', 'happy_squint', 'sleep_closed', 'angry_brow', 'sad_droopy', 'sleepy_half'] as const;
const MOUTHS = ['smile', 'blep_tongue', 'eat_open', 'grumpy_frown', 'hiss_angry', 'yawn'] as const;
/** #262 PR-A：Phase C 三款母片位於 shared_variants（不在 exotic_flat_face manifest）。 */
const SHARED_VARIANT_STATIC = new Set(['eyelid_expr__sleepy_half__linework', 'mouth_expr__hiss_angry__linework', 'mouth_expr__yawn__linework']);
const staticAssetPath = (n: string): string =>
  join(REPO_ROOT, 'assets', 'cats', SHARED_VARIANT_STATIC.has(n) ? 'shared_variants' : 'exotic_flat_face', `${n}.png`);
const STATIC_ASSETS = [
  ...EYELIDS.map((v) => `eyelid_expr__${v}__linework`),
  ...MOUTHS.map((v) => `mouth_expr__${v}__linework`),
  'whiskers__standard__linework',
];
/** 改為外部圖片的嘴線與閉眼線（#395），順序即 assetId 45..53；其餘線稿仍內嵌。 */
const FACE_LINES = [
  'mouth_expr__smile__linework',
  'mouth_expr__blep_tongue__linework',
  'mouth_expr__eat_open__linework',
  'mouth_expr__grumpy_frown__linework',
  'mouth_expr__hiss_angry__linework',
  'mouth_expr__yawn__linework',
  'eyelid_expr__happy_squint__linework',
  'eyelid_expr__sleep_closed__linework',
  'eyelid_expr__sleepy_half__linework',
];
const EMBEDDED_ASSETS = STATIC_ASSETS.filter((n) => !FACE_LINES.includes(n));

/** 骨架樹：節點 → [型別, 直接父節點]（§4.1；`null` 代表掛於 Artboard）。 */
const SKELETON: ReadonlyArray<readonly [string, string, string | null]> = [
  ['root', 'RootBone', null],
  ['pelvis', 'RootBone', 'root'],
  ['tail_1', 'RootBone', 'pelvis'],
  ['tail_2', 'Bone', 'tail_1'],
  ['tail_3', 'Bone', 'tail_2'],
  ['leg_L', 'RootBone', 'pelvis'],
  ['leg_R', 'RootBone', 'pelvis'],
  ['torso', 'RootBone', 'pelvis'],
  ['arm_L', 'RootBone', 'torso'],
  ['arm_R', 'RootBone', 'torso'],
  ['neck', 'RootBone', 'torso'],
  ['head', 'RootBone', 'neck'],
  ['ear_L', 'RootBone', 'head'],
  ['ear_R', 'RootBone', 'head'],
  ['status_icon_anchor', 'Node', 'head'],
  ['face_parallax_group', 'Node', 'head'],
  ['eye_L_group', 'Node', 'face_parallax_group'],
  ['eye_R_group', 'Node', 'face_parallax_group'],
  ['eye_clip_L', 'Shape', 'eye_L_group'],
  ['eye_clip_R', 'Shape', 'eye_R_group'],
  ['eye_L_pupil', 'Node', 'eye_L_group'],
  ['eye_R_pupil', 'Node', 'eye_R_group'],
  ['eyelid_expr', 'Node', 'face_parallax_group'],
  ['muzzle_group', 'Node', 'face_parallax_group'],
  ['nose', 'Node', 'muzzle_group'],
  ['mouth_expr', 'Node', 'muzzle_group'],
  ['whiskers', 'Node', 'muzzle_group'],
];

/** §1 舞台錨點（Artboard 座標）。 */
const STAGE_ANCHORS: ReadonlyArray<readonly [string, number, number]> = [
  ['root', 512, 920],
  ['pelvis', 512, 690],
  ['torso', 512, 690],
  ['neck', 512, 520],
  ['ear_L', 340, 225],
  ['ear_R', 684, 225],
  ['eye_L_group', 418, 395],
  ['eye_R_group', 606, 395],
  ['muzzle_group', 512, 445],
  ['tail_1', 675, 765],
  ['status_icon_anchor', 512, 110],
];

const CORE_ANIMS = ['idle', 'walk', 'sit', 'sleep', 'eat', 'pet'];
/** #262 PR-B 啟用之主軌動作（coreAnimIndex → 動畫名）。 */
const CORE_EXTRA: ReadonlyArray<readonly [number, string]> = [[6, 'cat_loaf'], [7, 'play'], [14, 'side_sleep']];
/** 自發行為（21..25）；小憩沿用 sleep、伸懶腰沿用 idle_stretch。 */
const CORE_AUTONOMOUS: ReadonlyArray<readonly [number, string]> = [[21, 'sleep'], [22, 'idle_stretch'], [23, 'groom_face'], [24, 'groom_chest'], [25, 'groom_leg']];
const GROOM_ANIMS = ['groom_face', 'groom_chest', 'groom_leg'];
const TAIL_ANIMS = ['neutral', 'question_mark', 'question_mark_tremble', 'slow_sway', 'fast_whip', 'tucked_drooped', 'curled_sleep', 'puffed_alert'].map((n) => `tail_${n}`);
const LOCAL_ANIMS = ['local_none', 'local_run_chase', 'local_jump_prep', 'local_jump_air', 'local_land_squash', 'local_belly_roll'];
const NO_FLIP_NODES = ['root', 'pelvis', 'torso', 'head'];
const TURN_MIN_SCALE_X = 0.9;
const FAR_EYE_SCALE_X = 0.91;
const SQUASH_PEAK_X = 1.07;
const SQUASH_PEAK_Y = 0.94;

// StateTransition flags（rive schema StateTransition：disabled durationIsPercentage enableExitTime exitTimeIsPercetange pauseOnExit enableEarlyExit）
const TF_ENABLE_EARLY_EXIT = 32;
// LayerState flags（random reset）
const LS_RESET = 2;

// ---------------------------------------------------------------------------
// inspect JSON 工具
// ---------------------------------------------------------------------------

interface RNode {
  type: string;
  id?: string;
  name?: string;
  children?: RNode[];
  [key: string]: unknown;
}

const num = (n: RNode, k: string): number => {
  const v = n[k];
  if (typeof v !== 'number') throw new Error(`${n.type}(${n.name ?? n.id}).${k} 非數值`);
  return v;
};
const str = (n: RNode, k: string): string => {
  const v = n[k];
  if (typeof v !== 'string') throw new Error(`${n.type}(${n.name ?? n.id}).${k} 非字串`);
  return v;
};

let cli: string | null = null;
let verify: ReturnType<typeof riveVerify>;
let inspectJson: { problems: unknown[]; defaultArtboard: { id: string; name: string }; artboards: RNode[]; roots: RNode[] };
let artboard: RNode;
const parentOf = new Map<RNode, RNode | null>();
const byId = new Map<string, RNode>();
const all: RNode[] = [];
let sm: RNode;

function walk(n: RNode, parent: RNode | null): void {
  parentOf.set(n, parent);
  all.push(n);
  if (n.id) byId.set(n.id, n);
  for (const c of n.children ?? []) walk(c, n);
}
const ofType = (t: string, root: RNode = artboard): RNode[] => {
  const out: RNode[] = [];
  const rec = (n: RNode): void => {
    if (n.type === t) out.push(n);
    for (const c of n.children ?? []) rec(c);
  };
  rec(root);
  return out;
};
/** Artboard 場景元件（排除 StateMachine 與 LinearAnimation 子樹）依名稱查找，須唯一。 */
function component(name: string): RNode {
  const hits = all.filter((n) => n.name === name && !isInSmOrAnim(n));
  if (hits.length !== 1) throw new Error(`場景元件 ${name} 應唯一存在，實際 ${hits.length}`);
  return hits[0] as RNode;
}
function isInSmOrAnim(n: RNode): boolean {
  for (let p: RNode | null | undefined = n; p; p = parentOf.get(p)) {
    if (p.type === 'StateMachine' || p.type === 'LinearAnimation') return true;
  }
  return false;
}
const ancestors = (n: RNode): RNode[] => {
  const out: RNode[] = [];
  for (let p = parentOf.get(n); p; p = parentOf.get(p)) out.push(p);
  return out;
};
function worldPos(n: RNode): [number, number] {
  let x = 0;
  let y = 0;
  for (let p: RNode | null | undefined = n; p && p.type !== 'Artboard'; p = parentOf.get(p)) {
    x += typeof p.x === 'number' ? p.x : 0;
    y += typeof p.y === 'number' ? p.y : 0;
  }
  return [x, y];
}
const animByName = (name: string): RNode => {
  const hits = ofType('LinearAnimation').filter((a) => a.name === name);
  if (hits.length !== 1) throw new Error(`LinearAnimation ${name} 應唯一存在，實際 ${hits.length}`);
  return hits[0] as RNode;
};
/** 動畫內某物件某屬性之全部關鍵影格。 */
function keys(anim: RNode, objName: string, prop: string): RNode[] {
  const obj = component(objName);
  const out: RNode[] = [];
  for (const ko of (anim.children ?? []).filter((c) => c.type === 'KeyedObject' && c.objectId === obj.id)) {
    for (const kp of (ko.children ?? []).filter((c) => c.type === 'KeyedProperty' && c.propertyName === prop)) {
      out.push(...(kp.children ?? []).filter((c) => c.type.startsWith('KeyFrame')));
    }
  }
  return out;
}
const keyValues = (anim: RNode, objName: string, prop: string): number[] => keys(anim, objName, prop).map((k) => num(k, 'value'));
/** 單格姿態（blend pose）之屬性值。 */
function poseValue(anim: RNode, objName: string, prop: string): number {
  const v = keyValues(anim, objName, prop);
  if (v.length !== 1) throw new Error(`${anim.name} ${objName}.${prop} 應恰有 1 個關鍵影格，實際 ${v.length}`);
  return v[0] as number;
}
/** 動畫所 key 之「物件名.屬性」集合。 */
function keyedSet(anim: RNode): Set<string> {
  const out = new Set<string>();
  for (const ko of (anim.children ?? []).filter((c) => c.type === 'KeyedObject')) {
    const obj = byId.get(str(ko, 'objectId'));
    for (const kp of (ko.children ?? []).filter((c) => c.type === 'KeyedProperty')) out.add(`${obj?.name}.${String(kp.propertyName)}`);
  }
  return out;
}
const layer = (name: string): RNode => {
  const hits = (sm.children ?? []).filter((c) => c.type === 'StateMachineLayer' && c.name === name);
  if (hits.length !== 1) throw new Error(`Layer ${name} 應唯一存在，實際 ${hits.length}`);
  return hits[0] as RNode;
};
// --- ViewModel 版（DATABIND-MIGRATE-2A）：inspect JSON 不含 sourcePathIds，須由 DataBindContext.line 回查 scene.rml 原文 ---
const SCENE_RML = join(REPO_ROOT, 'assets', 'rive', 'shinuan-cat-rml', 'scene.rml');
let sceneLinesCache: string[] | null = null;
const sceneLines = (): string[] => (sceneLinesCache ??= readFileSync(SCENE_RML, 'utf8').split(/\r?\n/));
/** 取 inspect 全樹（roots + artboards）中指定型別節點。 */
function findAllNodes(pred: (n: RNode) => boolean): RNode[] {
  const out: RNode[] = [];
  const rec = (n: unknown): void => {
    if (!n || typeof n !== 'object') return;
    if (Array.isArray(n)) { n.forEach(rec); return; }
    const r = n as RNode;
    if (typeof r.type === 'string' && pred(r)) out.push(r);
    for (const v of Object.values(r)) if (v && typeof v === 'object') rec(v);
  };
  rec(inspectJson.roots);
  rec(inspectJson.artboards);
  return out;
}
/** CatMainVM 屬性（名稱／型別／id）。 */
const catVmProps = (): { name: string; type: string; id: string }[] => {
  const vm = findAllNodes((n) => n.type === 'ViewModel' && n.name === 'CatMainVM')[0];
  if (!vm) throw new Error('CatMainVM 不存在');
  return (vm.children ?? []).filter((c) => c.type.startsWith('ViewModelProperty')).map((c) => ({ name: String(c.name), type: c.type.replace('ViewModelProperty', ''), id: String(c.id) }));
};
const findDescendant = (n: RNode, type: string): RNode | undefined => {
  for (const c of n.children ?? []) {
    if (c.type === type) return c;
    const d = findDescendant(c, type);
    if (d) return d;
  }
  return undefined;
};
/** 節點（Bindable 容器：條件或 BlendState1DViewModel）所綁定之 CatMainVM 屬性名稱。 */
function vmBindName(n: RNode): string {
  const ctx = findDescendant(n, 'DataBindContext');
  if (!ctx) throw new Error(`${n.type} 缺少 DataBindContext`);
  const text = sceneLines()[num(ctx, 'line') - 1] ?? '';
  const m = /sourcePathIds="([^"]+)"/.exec(text);
  if (!m) throw new Error(`scene.rml 第 ${String(ctx.line)} 行無 sourcePathIds`);
  const propId = (m[1] as string).split('-')[1];
  const p = catVmProps().find((x) => x.id === propId);
  if (!p) throw new Error(`bind 路徑 ${m[1]} 指向未宣告屬性`);
  return p.name;
}
interface VmCond { kind: string; prop: string; op: string; value: unknown }
/** 將 TransitionViewModelCondition 正規化（綁定屬性名、Bindable 型別、運算子與比較值）。 */
function vmCond(c: RNode): VmCond {
  if (c.type !== 'TransitionViewModelCondition') throw new Error(`非 TransitionViewModelCondition：${c.type}`);
  const cmp = (c.children ?? []).find((k) => k.type === 'TransitionPropertyViewModelComparator') as RNode;
  const bind = (cmp.children ?? []).find((k) => k.type.startsWith('BindableProperty')) as RNode;
  const val = (c.children ?? []).find((k) => /^TransitionValue\w+Comparator$/.test(k.type));
  return { kind: bind.type.replace('BindableProperty', ''), prop: vmBindName(c), op: String((c.enums as Record<string, string>).opValue), value: val?.value };
}
// 逐值走訪會重複解析同一批轉移條件，不快取會超過單一測試逾時。
const vmCondsCache = new WeakMap<RNode, VmCond[]>();
const vmConds = (t: RNode): VmCond[] => {
  let conds = vmCondsCache.get(t);
  if (!conds) {
    conds = (t.children ?? []).filter((c) => c.type === 'TransitionViewModelCondition').map(vmCond);
    vmCondsCache.set(t, conds);
  }
  return conds;
};
const states = (l: RNode): RNode[] => (l.children ?? []).filter((c) => c.type === 'AnimationState' || c.type.startsWith('BlendState'));
const transitions = (s: RNode): RNode[] => (s.children ?? []).filter((c) => c.type === 'StateTransition');
const entryTarget = (l: RNode): RNode => {
  const entry = (l.children ?? []).find((c) => c.type === 'EntryState');
  const t = entry ? transitions(entry)[0] : undefined;
  const target = t ? byId.get(str(t, 'stateToId')) : undefined;
  if (!target) throw new Error(`Layer ${l.name} EntryState 無初始轉移`);
  return target;
};
const stateAnimName = (s: RNode): string => String(byId.get(str(s, 'animationId'))?.name);

/** 依 Rive 轉移語意（依序取第一個條件全成立者）模擬數值索引層，回傳穩定後之動畫名稱。 */
function settleIndexLayer(l: RNode, input: string, value: number, start?: RNode): string {
  let cur = start ?? entryTarget(l);
  for (let step = 0; step < 10; step++) {
    const next = transitions(cur).find((t) => {
      const conds = vmConds(t);
      if (!conds.length) return false;
      return conds.every((c) => {
        if (c.kind !== 'Number' || c.prop !== input) return false;
        const v = c.value as number;
        const op = c.op;
        switch (op) {
          case 'equal': return value === v;
          case 'notEqual': return value !== v;
          case 'lessThan': return value < v;
          case 'lessThanOrEqual': return value <= v;
          case 'greaterThan': return value > v;
          case 'greaterThanOrEqual': return value >= v;
          default: throw new Error(`未知 opValue ${op}`);
        }
      });
    });
    if (!next) return stateAnimName(cur);
    const to = byId.get(str(next, 'stateToId'));
    if (!to) throw new Error('轉移目標不存在');
    cur = to;
  }
  throw new Error(`Layer ${l.name} 於 ${input}=${value} 未收斂`);
}

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...listFiles(p));
    else out.push(p);
  }
  return out;
}

let riveReady = false;
function setupRive(): void {
  if (riveReady) return;
  cli = resolveRiveCli();
  if (!cli) throw new Error('找不到 Rive CLI（RIVE_CLI_PATH → PATH → %USERPROFILE%\\.rive\\bin\\rive.exe）；本測試不略過。');
  verify = riveVerify(cli);
  const ins = riveInspect(cli);
  if (ins.status !== 0 || !ins.json) throw new Error(`rive inspect --json 失敗（exit ${ins.status}）：${ins.stderr}`);
  inspectJson = ins.json;
  const ab = inspectJson.artboards.find((a) => a.name === ARTBOARD);
  if (!ab) throw new Error(`Artboard ${ARTBOARD} 不存在`);
  artboard = ab;
  walk(artboard, null);
  for (const r of inspectJson.roots) if (r.id) byId.set(r.id, r);
  const sms = ofType('StateMachine');
  if (sms.length !== 1 || !sms[0]) throw new Error('應恰有 1 個 StateMachine');
  sm = sms[0];
  riveReady = true;
}

// 僅依賴真實 Rive CLI 的 describe 於其範圍內呼叫；純單元測試（無 CLI）不得呼叫。
const useRiveCli = (): void => beforeAll(setupRive, 180_000);

// ---------------------------------------------------------------------------
// 純單元測試：parseVerifySummary／judgeVerify（不解析、不啟動、不要求安裝 Rive CLI）
// ---------------------------------------------------------------------------

describe('AC-4（#163）｜parseVerifySummary／judgeVerify 純單元（不需 Rive CLI）', () => {
  it('parseVerifySummary／judgeVerify：無摘要 fail-closed', () => {
    expect(parseVerifySummary('nothing')).toEqual([]);
    const j = judgeVerify(0, parseVerifySummary('nothing'));
    expect(j.ok).toBe(false);
    expect(j.reason).toContain('沒有任何');
  });

  it('單筆 0／0 通過；含括號內前置文字', () => {
    const s = parseVerifySummary('rive  verified (0 bytes, 72ms, 0 errors, 0 warnings)');
    expect(s).toEqual([{ errors: 0, warnings: 0 }]);
    expect(judgeVerify(0, s).ok).toBe(true);
  });

  it('單筆有錯未通過；單複數寫法皆可解析', () => {
    const s = parseVerifySummary('rive  verified (0 bytes, 72ms, 2 errors, 1 warning)');
    expect(s).toEqual([{ errors: 2, warnings: 1 }]);
    const j = judgeVerify(0, s);
    expect(j.ok).toBe(false);
    expect(j.reason).toContain('第 1/1 筆');
    expect(parseVerifySummary('verified (1 error, 1 warning)')).toEqual([{ errors: 1, warnings: 1 }]);
    expect(judgeVerify(0, parseVerifySummary('verified (0 errors, 1 warning)')).ok).toBe(false);
  });

  it('多筆皆 0／0 通過', () => {
    const s = parseVerifySummary('verified (0 errors, 0 warnings)\nverified (0 errors, 0 warnings)');
    expect(s).toHaveLength(2);
    expect(judgeVerify(0, s).ok).toBe(true);
  });

  it('先 0／0 再有錯：未通過並指出第 2 筆與不一致', () => {
    const s = parseVerifySummary('verified (0 errors, 0 warnings)\nverified (9 errors, 4 warnings)');
    expect(s).toEqual([{ errors: 0, warnings: 0 }, { errors: 9, warnings: 4 }]);
    const j = judgeVerify(0, s);
    expect(j.ok).toBe(false);
    expect(j.reason).toContain('第 2/2 筆');
    expect(j.reason).toContain('不一致');
  });

  it('先有錯再 0／0：未通過並指出第 1 筆', () => {
    const j = judgeVerify(0, parseVerifySummary('verified (3 errors, 0 warnings)\nverified (0 errors, 0 warnings)'));
    expect(j.ok).toBe(false);
    expect(j.reason).toContain('第 1/2 筆');
  });

  it('多筆數值不同但皆非 0：未通過', () => {
    const s = parseVerifySummary('verified (1 error, 0 warnings)\nverified (0 errors, 5 warnings)\nverified (7 errors, 2 warnings)');
    expect(s).toHaveLength(3);
    const j = judgeVerify(0, s);
    expect(j.ok).toBe(false);
    expect(j.reason).toContain('第 3/3 筆');
  });

  it('CRLF 換行：全部摘要皆被解析並判定', () => {
    const ok = parseVerifySummary('verified (0 errors, 0 warnings)\r\nverified (0 errors, 0 warnings)\r\n');
    expect(ok).toHaveLength(2);
    expect(judgeVerify(0, ok).ok).toBe(true);
    const bad = parseVerifySummary('verified (0 errors, 0 warnings)\r\nverified (9 errors, 4 warnings)\r\n');
    expect(judgeVerify(0, bad).ok).toBe(false);
  });

  it('退出碼非 0 即使摘要皆 0／0 仍未通過', () => {
    expect(judgeVerify(1, [{ errors: 0, warnings: 0 }]).ok).toBe(false);
    expect(judgeVerify(null, [{ errors: 0, warnings: 0 }]).ok).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// AC-1｜編譯與結構零錯誤、.riv 檔頭與體積
// ---------------------------------------------------------------------------

describe('AC-1｜rive --verify／inspect 零錯誤與 .riv 產物', () => {
  useRiveCli();
  it('rive --verify 退出碼 0、0 errors、0 warnings', () => {
    expect(verify.status).toBe(0);
    expect(verify.summaries.length).toBeGreaterThan(0);
    expect(judgeVerify(verify.status, verify.summaries).ok).toBe(true);
  });

  it('rive inspect --json：problems 為空陣列', () => {
    expect(inspectJson.problems).toEqual([]);
  });

  it('assets/rive/shinuan_cat_core.riv 存在且以 RIVE 檔頭開頭', () => {
    const riv = checkRivFile(OFFICIAL_RIV);
    expect(riv.exists).toBe(true);
    expect(riv.magic).toBe(RIV_MAGIC);
    expect(riv.ok).toBe(true);
  });

  it('.riv 體積合理：4 靜態線稿已嵌入，17 動態槽位與 9 嘴線、閉眼線零嵌入', () => {
    const riv = readFileSync(OFFICIAL_RIV);
    const staticBytes = EMBEDDED_ASSETS.map((n) => readFileSync(staticAssetPath(n)));
    const staticTotal = staticBytes.reduce((a, b) => a + b.length, 0);
    // 每個靜態線稿 PNG 之內容（取中段 512 bytes）須原樣出現在 .riv 內
    for (const [i, buf] of staticBytes.entries()) {
      const mid = Math.floor(buf.length / 2);
      expect(riv.includes(buf.subarray(mid, mid + 512)), `${EMBEDDED_ASSETS[i]} 應 embedded`).toBe(true);
    }
    for (const n of FACE_LINES) {
      const buf = readFileSync(staticAssetPath(n));
      const mid = Math.floor(buf.length / 2);
      expect(riv.includes(buf.subarray(mid, mid + 512)), `${n} 應 referenced（零嵌入）`).toBe(false);
    }
    // 任一動態槽位佔位母片之內容皆不得出現在 .riv 內
    for (const [slot, file] of DYNAMIC_SLOTS) {
      const buf = readFileSync(join(ASSET_DIR, file));
      const mid = Math.floor(buf.length / 2);
      expect(riv.includes(buf.subarray(mid, mid + 512)), `${slot} 應 referenced（零嵌入）`).toBe(false);
    }
    expect(riv.length).toBeGreaterThan(staticTotal);
    expect(riv.length).toBeLessThan(staticTotal + 256 * 1024);
  });

  it('assets/rive/ 內無任何 PNG（sidecar 不入 Repo）且 RML 專案無殘留備份 .rml', () => {
    const files = listFiles(join(REPO_ROOT, 'assets', 'rive')).map((f) => relative(join(REPO_ROOT, 'assets', 'rive'), f).replaceAll('\\', '/'));
    expect(files.filter((f) => f.toLowerCase().endsWith('.png'))).toEqual([]);
    const rml = readdirSync(RML_PROJECT_DIR).filter((f) => f.endsWith('.rml')).sort();
    expect(rml).toEqual(['assets.rml', 'scene.rml']);
  });

  it('rive.yaml：name、output.dir 與 logs 導向既有忽略目錄 test-results/_tmp/rive-build', () => {
    const yaml = readFileSync(join(RML_PROJECT_DIR, 'rive.yaml'), 'utf8');
    expect(yaml).toMatch(/^name: shinuan_cat_core$/m);
    expect(yaml).toMatch(/^ {2}dir: \.\.\/\.\.\/\.\.\/test-results\/_tmp\/rive-build$/m);
    expect(yaml).toMatch(/^ {2}file: \.\.\/\.\.\/\.\.\/test-results\/_tmp\/rive-build\/rive\.log$/m);
    expect(yaml).toMatch(/^ {2}problems: \.\.\/\.\.\/\.\.\/test-results\/_tmp\/rive-build\/problems\.log$/m);
    expect(readFileSync(join(REPO_ROOT, '.gitignore'), 'utf8')).toMatch(/^test-results\/_tmp\/$/m);
  });
});

// ---------------------------------------------------------------------------
// AC-2｜契約命名 100% 鎖定
// ---------------------------------------------------------------------------

describe('AC-2｜Artboard、CatMainSM、Image Asset 槽位與骨架樹命名', () => {
  useRiveCli();
  it('預設 Artboard 為 ShinuanCatRoot、1024×1024、無背景 Fill／Stroke', () => {
    expect(inspectJson.defaultArtboard.name).toBe(ARTBOARD);
    // SideRig＝側面骨架元件，由主畫板巢狀引用（#292）
    expect(inspectJson.artboards.map((a) => a.name)).toEqual([ARTBOARD, 'SideRig']);
    expect(num(artboard, 'width')).toBe(1024);
    expect(num(artboard, 'height')).toBe(1024);
    expect((artboard.children ?? []).filter((c) => c.type === 'Fill' || c.type === 'Stroke')).toEqual([]);
  });

  it('預設狀態機為 CatMainSM，且宣告於所有 LinearAnimation 之前', () => {
    expect(sm.name).toBe(STATE_MACHINE);
    expect(artboard.defaultStateMachineId).toBe(sm.id);
    const order = (artboard.children ?? []).map((c) => c.type);
    expect(order.indexOf('StateMachine')).toBeLessThan(order.indexOf('LinearAnimation'));
  });

  it('CatMainSM 已無舊 StateMachine Inputs；CatMainVM 恰含 14 個指定名稱、型別與預設值之屬性', () => {
    expect((sm.children ?? []).filter((c) => /^StateMachine(Number|Bool|Trigger)$/.test(c.type))).toEqual([]);
    const props = catVmProps();
    expect(props.map((p) => p.name)).toEqual(INPUTS.map(([n]) => n));
    const inst = findAllNodes((n) => n.type === 'ViewModelInstance' && n.name === 'Default')[0] as RNode;
    expect(inst).toBeDefined();
    for (const [name, type, def] of INPUTS) {
      const p = props.find((x) => x.name === name) as { name: string; type: string; id: string };
      expect(p.type, name).toBe(type);
      const iv = (inst.children ?? []).find((c) => c.viewModelPropertyId === p.id) as RNode;
      expect(iv.type, name).toBe(`ViewModelInstance${type}`);
      if (def !== null) expect(iv.propertyValue, name).toBe(def);
    }
  });

  it('17 個動態槽位皆為 referenced ImageAsset、相對路徑指向母片目錄，並掛於正確節點', () => {
    const assets = inspectJson.roots.filter((r) => r.type === 'ImageAsset');
    const rml = readFileSync(join(RML_PROJECT_DIR, 'assets.rml'), 'utf8');
    for (const [slot, file, mount] of DYNAMIC_SLOTS) {
      const a = assets.filter((x) => x.name === slot);
      expect(a, slot).toHaveLength(1);
      expect((a[0]?.enums as Record<string, string>).exportTypeValue, slot).toBe('referenced');
      expect(rml).toContain(`file="../../cats/exotic_flat_face/${file}"`);
      expect(existsSync(join(ASSET_DIR, file)), file).toBe(true);
      const imgs = ofType('Image').filter((i) => i.assetId === a[0]?.id);
      expect(imgs, `${slot} 應恰有 1 個 Image 使用`).toHaveLength(1);
      expect(imgs[0]?.name).toBe(slot);
      expect(ancestors(imgs[0] as RNode).map((p) => p.name), slot).toContain(mount);
    }
  });

  it('姿勢槽位為 referenced ImageAsset、指向 cats/poses 母片並掛於 torso（Stage 2）', () => {
    const assets = inspectJson.roots.filter((r) => r.type === 'ImageAsset');
    const rml = readFileSync(join(RML_PROJECT_DIR, 'assets.rml'), 'utf8');
    for (const [slot, file] of POSE_SLOTS) {
      const a = assets.filter((x) => x.name === slot);
      expect(a, slot).toHaveLength(1);
      expect((a[0]?.enums as Record<string, string>).exportTypeValue, slot).toBe('referenced');
      expect(rml).toContain(`file="../../cats/poses/${file}"`);
      const imgs = ofType('Image').filter((i) => i.assetId === a[0]?.id);
      expect(imgs, `${slot} 應恰有 1 個 Image 使用`).toHaveLength(1);
      expect(imgs[0]?.name).toBe(slot);
      expect(ancestors(imgs[0] as RNode).map((p) => p.name), slot).toContain('torso');
    }
  });

  it('4 個線稿 embedded、9 個嘴線與閉眼線 referenced（assetId 45～53），且全部 Asset 恰為 60 個（17 動態＋10 姿勢＋20 側面＋13 線稿）', () => {
    const assets = inspectJson.roots.filter((r) => r.type === 'ImageAsset');
    expect(assets).toHaveLength(DYNAMIC_SLOTS.length + POSE_SLOTS.length + 20 + STATIC_ASSETS.length);
    for (const name of STATIC_ASSETS) {
      const a = assets.filter((x) => x.name === name);
      expect(a, name).toHaveLength(1);
      expect((a[0]?.enums as Record<string, string>).exportTypeValue, name).toBe(FACE_LINES.includes(name) ? 'referenced' : 'embedded');
    }
    const manifest = JSON.parse(readFileSync(join(REPO_ROOT, 'assets', 'rive', 'shinuan_cat_core.manifest.json'), 'utf8')) as { slots: { name: string; assetId: number }[] };
    expect(manifest.slots.slice(44, 53).map((s) => [s.name, s.assetId])).toEqual(FACE_LINES.map((n, i) => [n, 45 + i]));
    const group = (prefix: string, parent: string): void => {
      for (const n of STATIC_ASSETS.filter((s) => s.startsWith(prefix))) expect(parentOf.get(component(n))?.name, n).toBe(parent);
    };
    group('eyelid_expr__', 'eyelid_expr');
    group('mouth_expr__', 'mouth_expr');
    group('whiskers__', 'whiskers');
  });

  it('骨架樹節點、型別與父子階層齊備（含 status_icon_anchor）', () => {
    for (const [name, type, parent] of SKELETON) {
      const n = component(name);
      expect(n.type, name).toBe(type);
      const p = parentOf.get(n);
      if (parent === null) expect(p?.type, name).toBe('Artboard');
      else expect(p?.name, name).toBe(parent);
    }
  });

  it('§1 舞台錨點座標一致（祖先鏈靜止姿態無旋轉／縮放）', () => {
    for (const [name, x, y] of STAGE_ANCHORS) {
      const n = component(name);
      for (const a of ancestors(n).filter((p) => p.type !== 'Artboard')) {
        expect(a.rotation ?? 0, `${a.name}.rotation`).toBe(0);
        expect(a.scaleX ?? 1, `${a.name}.scaleX`).toBe(1);
        expect(a.scaleY ?? 1, `${a.name}.scaleY`).toBe(1);
      }
      const [wx, wy] = worldPos(n);
      expect(wx, `${name}.x`).toBeCloseTo(x, 3);
      expect(wy, `${name}.y`).toBeCloseTo(y, 3);
    }
  });

  it('slot_tail 以 Mesh＋Skin 綁定 tail_1 → tail_2 → tail_3 三節骨骼', () => {
    const img = component('slot_tail');
    const meshes = (img.children ?? []).filter((c) => c.type === 'Mesh');
    expect(meshes).toHaveLength(1);
    const skin = (meshes[0]?.children ?? []).find((c) => c.type === 'Skin') as RNode;
    expect(skin).toBeDefined();
    const tendons = (skin.children ?? []).filter((c) => c.type === 'Tendon').map((t) => byId.get(str(t, 'boneId'))?.name);
    expect(tendons).toEqual(['tail_1', 'tail_2', 'tail_3']);
  });
});

// ---------------------------------------------------------------------------
// AC-3｜TC-B2-01 鐵律 A 結構斷言
// ---------------------------------------------------------------------------

describe('AC-3｜鐵律 A：眼眶 ClippingShape 裁切與眨眼保護', () => {
  useRiveCli();
  for (const side of ['L', 'R'] as const) {
    it(`eye_clip_${side}：ClippingShape 裁切眼眶與瞳孔，裁切 Shape 無 Fill／Stroke 且非 hidden`, () => {
      const group = component(`eye_${side}_group`);
      const clips = (group.children ?? []).filter((c) => c.type === 'ClippingShape');
      expect(clips).toHaveLength(1);
      const clip = clips[0] as RNode;
      expect(clip.isVisible).toBe(true);
      const source = byId.get(str(clip, 'sourceId')) as RNode;
      expect(source.type).toBe('Shape');
      expect(source.name).toBe(`eye_clip_${side}`);
      const paints = all.filter((n) => ['Fill', 'Stroke', 'SolidColor'].includes(n.type) && ancestors(n).includes(source));
      expect(paints).toEqual([]);
      expect((num(source, 'flags') & 1) === 0, 'hidden 位元須為 0').toBe(true);
      expect(num(source, 'opacity')).toBeGreaterThan(0);
      expect((source.children ?? []).filter((c) => c.type === 'Ellipse')).toHaveLength(1);
      // 受裁切之子樹須含眼眶與虹膜槽位
      expect(ancestors(component(`slot_eye_socket_${side}`))).toContain(group);
      expect(ancestors(component(`slot_eye_iris_${side}`))).toContain(group);
    });
  }

  it('場景中無任何填色／描邊塊（嚴禁額頭遮眼色塊）', () => {
    const paints = all.filter((n) => !isInSmOrAnim(n) && ['Fill', 'Stroke', 'SolidColor', 'LinearGradient', 'RadialGradient'].includes(n.type));
    expect(paints).toEqual([]);
  });

  it('BlinkSubLayer：blinkTrigger 僅於 isSleeping == false 且 eyelidExprIndex != 2 時觸發', () => {
    const l = layer('BlinkSubLayer');
    const rest = entryTarget(l);
    const outs = transitions(rest);
    expect(outs).toHaveLength(1);
    const conds = outs[0]?.children ?? [];
    const vc = vmConds(outs[0] as RNode);
    expect(conds.every((c) => c.type === 'TransitionViewModelCondition')).toBe(true);
    expect(vc.some((c) => c.kind === 'Trigger' && c.prop === 'blinkTrigger')).toBe(true);
    expect(vc.some((c) => c.kind === 'Boolean' && c.prop === 'isSleeping' && c.op === 'equal' && c.value === false)).toBe(true);
    expect(vc.some((c) => c.kind === 'Number' && c.prop === 'eyelidExprIndex' && c.op === 'notEqual' && c.value === 2)).toBe(true);
    const blink = byId.get(str(outs[0] as RNode, 'stateToId')) as RNode;
    const anim = byId.get(str(blink, 'animationId')) as RNode;
    for (const side of ['L', 'R']) {
      const v = keyValues(anim, `eye_clip_${side}`, 'scaleY');
      expect(Math.min(...v), side).toBe(0);
      expect(v[0], side).toBe(1);
      expect(v[v.length - 1], side).toBe(1);
    }
    // 眨眼動畫只動 eye_clip，不覆寫表情層之開合度
    expect([...keyedSet(anim)].sort()).toEqual(['eye_clip_L.scaleY', 'eye_clip_R.scaleY']);
  });

  it('EyelidExpr：6 款線稿 one-hot 切換；happy_squint 與 sleep_closed 裁切收至 0', () => {
    const l = layer('EyelidExpr');
    const st = states(l);
    expect(st.map(stateAnimName)).toEqual(EYELIDS.map((e) => `eyelid_${e}`));
    for (const [i, e] of EYELIDS.entries()) {
      const anim = animByName(`eyelid_${e}`);
      for (const [j, x] of EYELIDS.entries()) expect(poseValue(anim, `eyelid_expr__${x}__linework`, 'opacity'), `${e}/${x}`).toBe(i === j ? 1 : 0);
      const open = poseValue(anim, 'eye_clip_L_path', 'scaleY');
      expect(poseValue(anim, 'eye_clip_R_path', 'scaleY')).toBe(open);
      expect(open).toBeGreaterThanOrEqual(0);
      expect(open).toBeLessThanOrEqual(1);
      if (e === 'happy_squint' || e === 'sleep_closed') expect(open, e).toBe(0);
      if (e === 'neutral') expect(open).toBe(1);
    }
    for (const v of [-1, 6, 99, 2.5]) expect(settleIndexLayer(l, 'eyelidExprIndex', v), `eyelid ${v}`).toBe('eyelid_neutral');
    for (const [i, e] of EYELIDS.entries()) expect(settleIndexLayer(l, 'eyelidExprIndex', i)).toBe(`eyelid_${e}`);
  });

  it('MouthExpr：6 款嘴型 one-hot 切換，非法值回退 smile', () => {
    const l = layer('MouthExpr');
    for (const [i, m] of MOUTHS.entries()) {
      expect(settleIndexLayer(l, 'mouthExprIndex', i)).toBe(`mouth_${m}`);
      const anim = animByName(`mouth_${m}`);
      for (const [j, x] of MOUTHS.entries()) expect(poseValue(anim, `mouth_expr__${x}__linework`, 'opacity')).toBe(i === j ? 1 : 0);
    }
    for (const v of [-1, 6, 7]) expect(settleIndexLayer(l, 'mouthExprIndex', v)).toBe('mouth_smile');
  });
});

// ---------------------------------------------------------------------------
// AC-4｜TC-B2-02 鐵律 B 結構斷言
// ---------------------------------------------------------------------------

describe('AC-4｜鐵律 B：2.5D 視差、零翻面、異色瞳不互換與跨中線微蹲', () => {
  useRiveCli();
  it('全部 LinearAnimation 中 root／pelvis／torso／head 之 scaleX 恆 >= 0.90（含彈性回彈下界與靜止值）', () => {
    let scanned = 0;
    for (const name of NO_FLIP_NODES) {
      expect(num(component(name), 'scaleX')).toBeGreaterThanOrEqual(TURN_MIN_SCALE_X);
      for (const anim of ofType('LinearAnimation')) {
        const ks = keys(anim, name, 'scaleX');
        for (const [i, k] of ks.entries()) {
          scanned++;
          expect(num(k, 'value'), `${anim.name} ${name}`).toBeGreaterThanOrEqual(TURN_MIN_SCALE_X);
          const nextK = ks[i + 1];
          const elastic = (k.children ?? []).find((c) => c.type === 'ElasticInterpolator');
          if (elastic && nextK) {
            const lower = num(nextK, 'value') - num(elastic, 'amplitude') * Math.abs(num(k, 'value') - num(nextK, 'value'));
            expect(lower, `${anim.name} ${name} elastic 下界`).toBeGreaterThanOrEqual(TURN_MIN_SCALE_X);
          }
        }
      }
    }
    expect(scanned).toBeGreaterThan(0);
  });

  it('Turn25D：BlendState1DViewModel 綁定 turnDir，BlendAnimation1D 值為 -1、0、1 嚴格遞增且各 pose key 相同屬性集', () => {
    const l = layer('Turn25D');
    const blend = states(l).find((s) => s.type === 'BlendState1DViewModel') as RNode;
    expect(vmBindName(blend)).toBe('turnDir');
    const ba = (blend.children ?? []).filter((c) => c.type === 'BlendAnimation1D');
    expect(ba.map((b) => b.value)).toEqual([-1, 0, 1]);
    const sets = ba.map((b) => [...keyedSet(byId.get(str(b, 'animationId')) as RNode)].sort().join(','));
    expect(new Set(sets).size).toBe(1);
  });

  it('Turn25D：鼻嘴前向位移 > 眼眶位移、遠側眼眶 scaleX ≈ 0.91、雙耳與 turnDir 反向、頭身零翻面', () => {
    const l = layer('Turn25D');
    const blend = states(l).find((s) => s.type === 'BlendState1DViewModel') as RNode;
    const pose = (v: number): RNode => {
      const b = (blend.children ?? []).find((c) => c.type === 'BlendAnimation1D' && c.value === v) as RNode;
      return byId.get(str(b, 'animationId')) as RNode;
    };
    const center = pose(0);
    for (const t of [-1, 1]) {
      const p = pose(t);
      const eye = poseValue(p, 'face_parallax_group', 'x') - poseValue(center, 'face_parallax_group', 'x');
      const noseMouth = eye + poseValue(p, 'muzzle_group', 'x') - poseValue(center, 'muzzle_group', 'x');
      expect(Math.sign(eye), `turn ${t} 眼眶前向`).toBe(t);
      expect(Math.abs(noseMouth), `turn ${t} 鼻嘴 > 眼眶`).toBeGreaterThan(Math.abs(eye));
      const far = t > 0 ? 'L' : 'R';
      const near = t > 0 ? 'R' : 'L';
      expect(poseValue(p, `eye_${far}_group`, 'scaleX')).toBeCloseTo(FAR_EYE_SCALE_X, 3);
      expect(poseValue(p, `eye_${near}_group`, 'scaleX')).toBe(1);
      for (const ear of ['ear_L', 'ear_R']) {
        expect(Math.sign(poseValue(p, ear, 'x') - poseValue(center, ear, 'x')), `${ear} 反向`).toBe(-t);
      }
      for (const n of ['pelvis', 'torso', 'head']) expect(poseValue(p, n, 'scaleX')).toBeGreaterThanOrEqual(TURN_MIN_SCALE_X);
      // 尾巴錨點於身後連續繞移（有位移、無翻面縮放）
      expect(poseValue(p, 'tail_1', 'x')).not.toBe(poseValue(center, 'tail_1', 'x'));
    }
    expect(poseValue(center, 'eye_L_group', 'scaleX')).toBe(1);
    expect(poseValue(center, 'eye_R_group', 'scaleX')).toBe(1);
  });

  it('異色瞳：slot_eye_iris_L／R 各自獨立掛載於左右瞳孔節點，任何動畫皆不得換圖或鏡像', () => {
    expect(ancestors(component('slot_eye_iris_L')).map((a) => a.name)).toEqual(expect.arrayContaining(['eye_L_pupil', 'eye_L_group']));
    expect(ancestors(component('slot_eye_iris_R')).map((a) => a.name)).toEqual(expect.arrayContaining(['eye_R_pupil', 'eye_R_group']));
    expect(ancestors(component('slot_eye_iris_L')).map((a) => a.name)).not.toContain('eye_R_group');
    expect(ofType('KeyedProperty').filter((k) => k.propertyName === 'assetId')).toEqual([]);
    const sensitive = ['eye_L_pupil', 'eye_R_pupil', 'eye_L_group', 'eye_R_group', 'slot_eye_iris_L', 'slot_eye_iris_R', 'face_parallax_group'];
    for (const anim of ofType('LinearAnimation')) {
      for (const n of sensitive) for (const v of keyValues(anim, n, 'scaleX')) expect(v, `${anim.name} ${n}`).toBeGreaterThan(0);
    }
  });

  it('LookX／LookY：BlendState1DViewModel 驅動瞳孔水平 ±9 px、垂直 ±6 px', () => {
    for (const [layerName, input, prop, amp] of [['LookX', 'lookX', 'x', 9], ['LookY', 'lookY', 'y', 6]] as const) {
      const blend = states(layer(layerName)).find((s) => s.type === 'BlendState1DViewModel') as RNode;
      expect(vmBindName(blend)).toBe(input);
      const ba = (blend.children ?? []).filter((c) => c.type === 'BlendAnimation1D');
      expect(ba.map((b) => b.value)).toEqual([-1, 0, 1]);
      for (const b of ba) {
        const anim = byId.get(str(b, 'animationId')) as RNode;
        for (const side of ['L', 'R']) expect(poseValue(anim, `eye_${side}_pupil`, prop)).toBeCloseTo(amp * num(b, 'value'), 6);
      }
    }
  });

  it('PetTilt：BlendState1DViewModel 驅動 head 旋轉 ±15°（±0.2618 rad）', () => {
    const blend = states(layer('PetTilt')).find((s) => s.type === 'BlendState1DViewModel') as RNode;
    expect(vmBindName(blend)).toBe('petTilt');
    const ba = (blend.children ?? []).filter((c) => c.type === 'BlendAnimation1D');
    expect(ba.map((b) => b.value)).toEqual([-1, 0, 1]);
    for (const b of ba) expect(poseValue(byId.get(str(b, 'animationId')) as RNode, 'head', 'rotation')).toBeCloseTo(0.2618 * num(b, 'value'), 4);
  });

  it('TurnSquash：峰值 scaleX ≈ 1.07／scaleY ≈ 0.94 並回彈至 1.0，僅於 turnDir 越過 0 至另一側觸發、停 0 不觸發', () => {
    const l = layer('TurnSquash');
    const squash = animByName('turn_squash');
    const xs = keyValues(squash, 'root', 'scaleX');
    const ys = keyValues(squash, 'root', 'scaleY');
    expect(Math.max(...xs)).toBeCloseTo(SQUASH_PEAK_X, 6);
    expect(Math.min(...ys)).toBeCloseTo(SQUASH_PEAK_Y, 6);
    expect([xs[0], xs[xs.length - 1], ys[0], ys[ys.length - 1]]).toEqual([1, 1, 1, 1]);
    expect([...keyedSet(squash)].sort()).toEqual(['root.scaleX', 'root.scaleY']);

    const squashStates = states(l).filter((s) => stateAnimName(s) === 'turn_squash');
    expect(squashStates).toHaveLength(2);
    for (const s of squashStates) expect(num(s, 'flags') & LS_RESET, '微蹲狀態 reset').toBe(LS_RESET);
    // 所有進入微蹲狀態之轉移皆以 turnDir 嚴格 > 0 或 < 0 為條件（停在 0 不觸發）
    const intoSquash = states(l).flatMap((s) => transitions(s).map((t) => [s, t] as const)).filter(([, t]) => squashStates.some((q) => q.id === t.stateToId));
    expect(intoSquash.length).toBeGreaterThanOrEqual(4);
    for (const [from, t] of intoSquash) {
      const conds = t.children ?? [];
      expect(conds, `from ${from.id}`).toHaveLength(1);
      const c = vmConds(t)[0] as VmCond;
      expect(c.kind).toBe('Number');
      expect(c.prop).toBe('turnDir');
      expect(c.value).toBe(0);
      expect(['lessThan', 'greaterThan']).toContain(c.op);
      expect(num(t, 'flags') & TF_ENABLE_EARLY_EXIT, 'enableEarlyExit').toBe(TF_ENABLE_EARLY_EXIT);
    }
    // 初始狀態（無非零歷史）進入側邊狀態不播微蹲
    const start = entryTarget(l);
    expect(stateAnimName(start)).toBe('turn_squash_rest');
    for (const t of transitions(start)) expect(stateAnimName(byId.get(str(t, 'stateToId')) as RNode)).toBe('turn_squash_rest');
    // 其他動畫不得 key root 縮放（微蹲為 root 縮放唯一來源）
    for (const anim of ofType('LinearAnimation').filter((a) => !String(a.name).startsWith('turn_squash'))) {
      expect(keys(anim, 'root', 'scaleX').length + keys(anim, 'root', 'scaleY').length, String(anim.name)).toBe(0);
    }
  });
});

// ---------------------------------------------------------------------------
// AC-5｜TC-B2-03 動作範圍與安全降級
// ---------------------------------------------------------------------------

describe('AC-5｜CoreMotion 6 支 P0-B、TailTrack 8 態、LocalPhysics 0..4 與安全回退', () => {
  useRiveCli();
  it('CoreMotion：idle／walk／sit／sleep／eat／pet＋待機伸懶腰 idle_stretch、主軌擴充、小憩與 3 支理毛，入口為 idle', () => {
    const l = layer('CoreMotion');
    expect(states(l).map(stateAnimName)).toEqual(['idle', 'idle_stretch', ...CORE_ANIMS.slice(1), ...CORE_EXTRA.map(([, n]) => n), 'sleep', ...GROOM_ANIMS]);
    expect((animByName('idle_stretch').enums as Record<string, string>).loopValue).not.toBe('loop');
    expect(stateAnimName(entryTarget(l))).toBe('idle');
    for (const n of [...CORE_ANIMS, ...CORE_EXTRA.map(([, x]) => x), ...GROOM_ANIMS]) expect((animByName(n).enums as Record<string, string>).loopValue, n).toBe('loop');
  });

  it('CoreMotion：每個非 idle 狀態皆具 coreAnimIndex < 0 回退 idle 之轉移（超界與 8..13 由下一則確定性回退測試涵蓋）', () => {
    const l = layer('CoreMotion');
    for (const s of states(l).filter((x) => stateAnimName(x) !== 'idle')) {
      const toIdle = transitions(s).filter((t) => stateAnimName(byId.get(str(t, 'stateToId')) as RNode) === 'idle');
      const ops = toIdle.flatMap((t) => vmConds(t).filter((c) => c.prop === 'coreAnimIndex').map((c) => `${c.op}:${String(c.value)}`));
      expect(ops, stateAnimName(s)).toEqual(expect.arrayContaining(['lessThan:0']));
    }
  });

  it('CoreMotion：0..5 對應 6 支動作，6／7／14 對應 cat_loaf／play／side_sleep（#262 PR-B）；21..25 對應小憩／伸懶腰／理毛；8..13、負值、超界與非整數一律確定性回退 idle（任一起始狀態）', () => {
    const l = layer('CoreMotion');
    for (const [i, n] of CORE_ANIMS.entries()) expect(settleIndexLayer(l, 'coreAnimIndex', i)).toBe(n);
    for (const start of states(l)) for (const [i, n] of [...CORE_EXTRA, ...CORE_AUTONOMOUS]) expect(settleIndexLayer(l, 'coreAnimIndex', i, start), `${stateAnimName(start)} → ${i}`).toBe(n);
    const invalid = [-1, -5, 8, 9, 10, 11, 12, 13, 15, 20, 26, 99, 2.5];
    for (const start of states(l)) for (const v of invalid) expect(settleIndexLayer(l, 'coreAnimIndex', v, start), `${stateAnimName(start)} → ${v}`).toBe('idle');
  });

  it('TailTrack：8 種獨立尾巴循環態，非法值回退 neutral；與 CoreMotion 動畫屬性互不重疊', () => {
    const l = layer('TailTrack');
    expect(states(l).map(stateAnimName)).toEqual(TAIL_ANIMS);
    for (const [i, n] of TAIL_ANIMS.entries()) {
      expect(settleIndexLayer(l, 'tailStateIndex', i)).toBe(n);
      expect((animByName(n).enums as Record<string, string>).loopValue, n).toBe('loop');
      for (const k of keyedSet(animByName(n))) expect(k, n).toMatch(/^tail_[123]\./);
    }
    for (const v of [-1, 8, 99]) expect(settleIndexLayer(l, 'tailStateIndex', v)).toBe('tail_neutral');
    for (const n of CORE_ANIMS) for (const k of keyedSet(animByName(n))) expect(k, n).not.toMatch(/^tail_/);
    // 尾巴層不讀取 coreAnimIndex（平行不互阻）
    const tailConds = states(l).flatMap(transitions).flatMap(vmConds);
    expect(tailConds.length).toBeGreaterThan(0);
    expect(tailConds.every((c) => c.prop === 'tailStateIndex')).toBe(true);
  });

  it('LocalPhysics：0=none、1=run_chase、2=jump_prep、3=jump_air、4=land_squash、5=belly_roll（C-POSE-01），非法值回退 none', () => {
    const l = layer('LocalPhysics');
    expect(states(l).map(stateAnimName)).toEqual(LOCAL_ANIMS);
    for (const [i, n] of LOCAL_ANIMS.entries()) expect(settleIndexLayer(l, 'localMotionIndex', i)).toBe(n);
    for (const start of states(l)) for (const v of [-1, 6, 9, 1.5]) expect(settleIndexLayer(l, 'localMotionIndex', v, start)).toBe('local_none');
    expect(keyedSet(animByName('local_none')).size).toBe(0);
  });

  it('SideWalk（#292）：6／7／8／10 顯示側面、9 疊加走路；0..5、11 以上、負值與非整數一律回到 side_walk_none（任一起始狀態）', () => {
    const l = layer('SideWalk');
    for (const start of states(l)) {
      for (const v of [6, 7, 8, 10]) expect(settleIndexLayer(l, 'localMotionIndex', v, start)).toBe('side_walk_static');
      expect(settleIndexLayer(l, 'localMotionIndex', 9, start)).toBe('side_walk_walk');
      for (const v of [0, 1, 2, 3, 4, 5, 11, 99, -1, 6.5, 9.5]) expect(settleIndexLayer(l, 'localMotionIndex', v, start), String(v)).toBe('side_walk_none');
    }
  });

  it('狀態機共 14 個平行 Layer（11 + PoseAdjust，C-POSE-01；+ BodyShape，Issue #349；+ SideWalk，Issue #292），每層具 Entry／Any／Exit 且狀態座標互不重疊', () => {
    const layers = (sm.children ?? []).filter((c) => c.type === 'StateMachineLayer');
    expect(layers.map((l) => l.name)).toEqual(['CoreMotion', 'TailTrack', 'EyelidExpr', 'MouthExpr', 'BlinkSubLayer', 'LookX', 'LookY', 'Turn25D', 'TurnSquash', 'PetTilt', 'LocalPhysics', 'PoseAdjust', 'BodyShape', 'SideWalk']);
    for (const l of layers) {
      const kids = l.children ?? [];
      for (const t of ['EntryState', 'AnyState', 'ExitState']) expect(kids.filter((c) => c.type === t), `${l.name} ${t}`).toHaveLength(1);
      const pos = kids.filter((c) => c.type.endsWith('State') || c.type.startsWith('BlendState')).map((c) => `${String(c.x)},${String(c.y)}`);
      expect(new Set(pos).size, String(l.name)).toBe(pos.length);
    }
  });
});

// ---------------------------------------------------------------------------
// B-01｜PR #106 R1 Review：Windows PATH 命中 rive.cmd／rive.bat 時之 CLI 啟動相容性
// ---------------------------------------------------------------------------

describe('B-01｜Windows .cmd／.bat Rive CLI 啟動策略（解析與執行一致）', () => {
  it('buildSpawnPlan（純函式，跨平台）：win32 .cmd／.bat 交由 ComSpec /d /s /c 並安全引用含空白參數', () => {
    const env = { ComSpec: 'C:\\Windows\\System32\\cmd.exe' };
    const plan = buildSpawnPlan('C:\\Program Files\\rive\\rive.cmd', ['inspect', 'D:\\a b\\proj', '--screenshot=D:\\x y\\o.png'], { platform: 'win32', env });
    expect(plan.command).toBe('C:\\Windows\\System32\\cmd.exe');
    expect(plan.verbatim).toBe(true);
    expect(plan.args).toEqual(['/d', '/s', '/c', '""C:\\Program Files\\rive\\rive.cmd" "inspect" "D:\\a b\\proj" "--screenshot=D:\\x y\\o.png""']);
    expect(buildSpawnPlan('C:\\t\\RIVE.BAT', [], { platform: 'win32', env }).verbatim).toBe(true);
  });

  it('buildSpawnPlan：.exe 與非 win32 平台一律直接啟動（不經 shell）', () => {
    expect(buildSpawnPlan('C:\\Users\\x\\.rive\\bin\\rive.exe', ['a b'], { platform: 'win32' })).toEqual({
      command: 'C:\\Users\\x\\.rive\\bin\\rive.exe',
      args: ['a b'],
      verbatim: false,
    });
    expect(buildSpawnPlan('/usr/local/bin/rive.cmd', ['x'], { platform: 'linux' })).toEqual({ command: '/usr/local/bin/rive.cmd', args: ['x'], verbatim: false });
    expect(isWindowsBatchScript('rive.cmd', 'win32')).toBe(true);
    expect(isWindowsBatchScript('rive.exe', 'win32')).toBe(false);
    expect(isWindowsBatchScript('rive.cmd', 'darwin')).toBe(false);
  });

  it('quoteCmdArg：拒絕含雙引號、百分號、換行或 NUL 之無法安全引用參數', () => {
    expect(quoteCmdArg('D:\\a b\\c')).toBe('"D:\\a b\\c"');
    for (const bad of ['a"b', '%PATH%', 'a\nb', 'a\rb', `a${String.fromCharCode(0)}b`]) expect(() => quoteCmdArg(bad)).toThrow(/無法安全引用/);
    expect(() => buildSpawnPlan('x.cmd', ['a"b'], { platform: 'win32', env: {} })).toThrow(/無法安全引用/);
  });

  describe.skipIf(process.platform !== 'win32')('Windows 專用實測（PATH 僅有 rive.cmd）', () => {
    const RIVE_CMD_BODY = ['@echo off', ':loop', 'if "%~1"=="" goto end', 'echo ARG[%~1]', 'shift', 'goto loop', ':end', 'exit /b 3', ''].join('\r\n');
    const rive = join(REPO_ROOT, 'scripts', 'rive-build.mjs');
    let dir = '';
    beforeAll(() => {
      dir = mkdtempSync(join(tmpdir(), 'rive cmd shim '));
      writeFileSync(join(dir, 'rive.cmd'), RIVE_CMD_BODY, 'latin1');
      writeFileSync(join(dir, 'broken.exe'), 'not an executable', 'latin1');
    });
    afterAll(() => rmSync(dir, { recursive: true, force: true }));

    it('resolveRiveCli：PATH 僅含 rive.cmd 時解析成功', () => {
      expect(resolveRiveCli({ PATH: dir, USERPROFILE: join(dir, 'no-profile') })).toBe(join(dir, 'rive.cmd'));
    });

    it('runRive：實際啟動 PATH 解析出之 rive.cmd，含空白參數原樣傳入且退出碼忠實回傳（3）', () => {
      const found = resolveRiveCli({ PATH: dir, USERPROFILE: join(dir, 'no-profile') });
      expect(found).toBeTruthy();
      const r = runRive(found as string, ['inspect', 'D:\\a b\\proj', '--screenshot=D:\\x y\\o.png']);
      expect(r.status).toBe(3);
      expect(r.stdout).toContain('ARG[inspect]');
      expect(r.stdout).toContain('ARG[D:\\a b\\proj]');
      expect(r.stdout).toContain('ARG[--screenshot=D:\\x y\\o.png]');
    });

    it('runRive：無法啟動（非可執行 .exe）拋出可讀之 RiveLaunchError', () => {
      expect(() => runRive(join(dir, 'broken.exe'), ['--verify'])).toThrow(RiveLaunchError);
      expect(() => runRive(join(dir, 'broken.exe'), ['--verify'])).toThrow(/無法啟動 Rive CLI/);
    });

    it('rive-build verify：PATH 僅含 rive.cmd 時經 cmd.exe 啟動，CLI 回傳 3 → 退出碼 1（非啟動錯誤）', () => {
      const r = spawnSync(process.execPath, [rive, 'verify'], { cwd: REPO_ROOT, encoding: 'utf8', env: { ...process.env, PATH: dir, RIVE_CLI_PATH: '' } });
      expect(r.status).toBe(1);
      expect(r.stdout).toContain(`Rive CLI：${join(dir, 'rive.cmd')}`);
      expect(r.stderr).not.toContain('無法啟動 Rive CLI');
      expect(r.stderr).toContain('rive --verify 未通過：CLI 退出碼 3');
    });

    it('rive-build verify：CLI 無法啟動時輸出可讀錯誤並以退出碼 2 結束', () => {
      const r = spawnSync(process.execPath, [rive, 'verify'], { cwd: REPO_ROOT, encoding: 'utf8', env: { ...process.env, RIVE_CLI_PATH: join(dir, 'broken.exe') } });
      expect(r.status).toBe(2);
      expect(r.stderr).toContain('無法啟動 Rive CLI');
    });
  });
});

describe('#260 pose transitions', () => {
  it('covers all four UV corners of the shared tail atlas', () => {
    const mesh = component('slot_tail').children?.find(n => n.type === 'Mesh');
    const corners = mesh?.children?.filter(n => n.type === 'ContourMeshVertex')
      .map(n => [Number(n.u ?? 0), Number(n.v ?? 0)]);
    expect(corners).toEqual(expect.arrayContaining([[0, 0], [0, 1], [1, 0], [1, 1]]));
  });

  it('does not blend mutually exclusive poses or interpolate through scaleX zero', () => {
    const ids = new Set(ofType('LinearAnimation')
      .filter(n => ['sleep', 'local_jump_air', 'local_belly_roll', 'pose_adjust_sleep', 'pose_adjust_jump_flip', 'pose_adjust_play', 'pose_adjust_side_sleep'].includes(String(n.name)))
      .map(n => n.id));
    const states = ofType('AnimationState');
    const cut = new Set(states.filter(n => ids.has(str(n, 'animationId'))).map(n => n.id));
    expect(cut.size).toBe(9);
    let checked = 0;
    for (const state of states) {
      for (const t of state.children ?? []) {
        if (t.type !== 'StateTransition' || !(cut.has(state.id) || cut.has(str(t, 'stateToId')))) continue;
        expect(t.duration ?? 0).toBe(0);
        checked++;
      }
    }
    expect(checked).toBeGreaterThan(0);
  });
});

// #260: skinning in tail-root coordinates. A shared rotation of the root
// preserves winding, so only the two child angles affect this check.
it('preserves every tail triangle through neutral / curled sleep blends', () => {
  const mesh = component('slot_tail_mesh');
  const skin = ofType('Skin', mesh)[0]!;
  const binds = ofType('Tendon', skin);
  const triangles = (mesh.rig as { triangles: [number, number, number][] }).triangles;
  const vertices = mesh.children!.filter(v => v.type.endsWith('MeshVertex'));
  expect(triangles).toHaveLength(108);
  expect(vertices).toHaveLength(84);
  const local = vertices.map(v => {
    const w = ofType('Weight', v)[0]!;
    const x = num(v, 'x'), y = num(v, 'y');
    const px = x * num(skin, 'xx') + y * num(skin, 'yx') + num(skin, 'tx');
    const py = x * num(skin, 'xy') + y * num(skin, 'yy') + num(skin, 'ty');
    let indices = num(w, 'indices'), weights = num(w, 'values');
    const influences = [];
    while (weights) {
      const bone = (indices & 255) - 1;
      const bind = binds[bone]!;
      const dx = px - num(bind, 'tx'), dy = py - num(bind, 'ty');
      const a = num(bind, 'xx'), b = num(bind, 'xy'), c = num(bind, 'yx'), d = num(bind, 'yy');
      const det = a * d - b * c;
      influences.push({ bone, weight: (weights & 255) / 255,
        x: (d * dx - c * dy) / det, y: (a * dy - b * dx) / det });
      weights >>>= 8;
      indices >>>= 8;
    }
    return influences;
  });
  const l1 = num(component('tail_1'), 'length'), l2 = num(component('tail_2'), 'length');
  const angles = (clip: string, bone: string) => keyValues(animByName(clip), bone, 'rotation');
  const sleep = ['tail_2', 'tail_3'].map(b => angles('tail_curled_sleep', b));
  // Constant child tracks cover the entire loop. Sample both extremes
  // of the neutral motion and the interpolation on entry and exit.
  for (const track of sleep) expect(track).toHaveLength(1);
  const mid = angles('tail_neutral', 'tail_2'), tip = angles('tail_neutral', 'tail_3');
  expect(mid.length).toBeGreaterThan(0);
  for (const [i, start] of mid.entries()) {
    for (let step = 0; step <= 24; step++) {
      const t = step / 24;
      const a = start * (1 - t) + sleep[0]![0]! * t;
      const b = tip[i]! * (1 - t) + sleep[1]![0]! * t;
      const joints = [[0, 0, 0], [l1, 0, a], [l1 + l2 * Math.cos(a), l2 * Math.sin(a), a + b]] as const;
      const points = local.map(parts => {
        let x = 0, y = 0;
        for (const p of parts) {
          const [tx, ty, angle] = joints[p.bone]!;
          const cos = Math.cos(angle), sin = Math.sin(angle);
          x += p.weight * (tx + p.x * cos - p.y * sin);
          y += p.weight * (ty + p.x * sin + p.y * cos);
        }
        return { x, y };
      });
      for (const [u, v, w] of triangles) {
        const p = points[u]!, q = points[v]!, r = points[w]!;
        const area2 = (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
        if (!(area2 > 0)) throw new Error(`Folded tail ${u},${v},${w} at neutral key ${i}, blend ${t}`);
      }
    }
  }
});

it('keeps the tested air-pose envelope for the largest tufted ears on both headings', () => {
  const jump = animByName('local_jump_air');
  for (const axis of ['scaleX', 'scaleY']) {
    const scales = keyValues(jump, 'pelvis', axis);
    expect(scales.length).toBeGreaterThan(0);
    expect(Math.max(...scales)).toBeLessThanOrEqual(0.971);
  }
});

it('側躺睡的身體圖、頭、尾巴等比例放大，不再比其他姿勢小（#384）', () => {
  const only = (values: number[]): number => {
    expect(new Set(values).size).toBe(1);
    return values[0]!;
  };
  const body = Number(/scaleX="([\d.]+)" scaleY="\1"[^>]*name="slot_pose_side_sleep"/.exec(sceneLines().join('\n'))?.[1]);
  const pose = animByName('side_sleep');
  const adjust = animByName('pose_adjust_side_sleep');
  expect(body).toBeCloseTo(0.59 * 1.5, 5);
  // 左移讓尾巴留在畫布內；上移讓身體貼地的高度和放大前一樣。
  expect([only(keyValues(pose, 'pelvis', 'x')), only(keyValues(pose, 'pelvis', 'y'))]).toEqual([-16, -146]);
  for (const axis of ['scaleX', 'scaleY']) {
    expect(only(keyValues(pose, 'neck', axis))).toBeCloseTo(0.55 * 1.5, 5);
    expect(only(keyValues(adjust, 'tail_1', axis))).toBeCloseTo(0.8 * 1.5, 5);
  }
});
