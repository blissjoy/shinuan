// SHINUAN-B2-01a｜Rive 橋接契約套件單元測試（TC-B2-01～TC-B2-03 契約層、AC-1～AC-5）。
// 規格依據：docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md §1.2、§2.1.1、§3.1、§3.2、§4、§5；
// docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md §1、§4.1、§4.3。

import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  realpathSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  type Stats,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, describe, expect, it, vi } from 'vitest';
import {
  ANIMATION_IDS,
  ICON_IDS,
  P0_B_ANIMATION_IDS,
  P0_C_ANIMATION_IDS,
  P1_ANIMATION_IDS,
  TAIL_STATES,
  type AnimationId,
  type CoatPatternTrait,
  type IconId,
  type PetViewModel,
  type TailState,
} from '../../packages/contracts/src/index';
import { IRIS_COLOR_TABLE, LINE_COLOR_HEX, SLOT_ASSET_IDS, SLOT_NAMES, slotUniqueName } from '../../packages/cat-compositor/src/index';
import {
  CAT_MAIN_VM_PROPERTIES,
  CAT_MAIN_VM_PROPERTY_NAMES,
  RIVE_VIEW_MODEL_NAME,
  CAT_MAIN_SM_INPUTS,
  CAT_MAIN_SM_INPUT_NAMES,
  CORE_ANIM_INDEX_MAP,
  DYNAMIC_SLOT_SPECS,
  EYELID_EXPR_INDEX_MAP,
  EYELID_EXPR_VARIANTS,
  EYELID_LINE_COLOR_HEX,
  EYELID_REFERENCE_OPENNESS,
  LOCAL_MOTION_INDEX_MAP,
  MOUTH_EXPR_INDEX_MAP,
  MOUTH_EXPR_VARIANTS,
  PHASE_B_IMPLEMENTED_ANIM_INDICES,
  PHASE_C_RESERVED_ANIM_INDICES,
  RIVE_ARTBOARD_NAME,
  RIVE_ARTBOARD_SIZE,
  RIVE_DYNAMIC_SLOTS,
  RIVE_FILE_NAME,
  RIVE_IMPORT_PLAN_FILE_NAME,
  RIVE_STATE_MACHINE_NAME,
  SKELETON_NODES,
  SKELETON_NODE_NAMES,
  STAGE_ANCHORS,
  STATIC_LINEWORK_PIECES,
  STATIC_LINEWORK_SPEC,
  STATUS_ICON_ANCHOR,
  TAIL_STATE_INDEX_MAP,
  TURN_FAR_EYE_SCALE_X,
  TURN_MIN_SCALE_X,
  TURN_REFERENCE_AMPLITUDES,
  TURN_SQUASH_SCALE_X,
  TURN_SQUASH_SCALE_Y,
  buildRiveImportPlan,
  clampUnit,
  computeEyelidClipState,
  computeTurn25DParallax,
  countTurnSquashTriggers,
  deriveExpressionIndices,
  isTurnSquashTriggered,
  mapViewModelToRiveInputs,
  parseManifest,
  resolveCoreAnimIndex,
  resolveTurnEffectiveSign,
  sanitizeCoreAnimIndex,
  sanitizeLocalMotionIndex,
  sanitizeTailStateIndex,
  sweepTurn25DParallax,
  toCatMainSMInputs,
  type LocalInteractionInput,
} from '../../packages/cat-rive-bridge/src/index';
import {
  buildRiveImportPlanFromDirectory,
  readCatManifest,
  serializeRiveImportPlan,
} from '../../packages/cat-rive-bridge/src/node';
import {
  MAX_LINK_DEPTH,
  canonicalizePath,
  isInsideRepo,
  runRivePackCli,
} from '../../packages/cat-rive-bridge/src/rive-pack-cli';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const BRIDGE_SRC = join(REPO_ROOT, 'packages', 'cat-rive-bridge', 'src');
const ASSET_DIR = join(REPO_ROOT, 'assets', 'cats', 'exotic_flat_face');

// ---------------------------------------------------------------------------
// 夾具
// ---------------------------------------------------------------------------

interface VmOverrides {
  animationId?: unknown;
  tailState?: unknown;
  iconIds?: readonly IconId[];
  isSleeping?: boolean;
  isHealthCritical?: boolean;
}

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === 'object') {
    for (const v of Object.values(obj as Record<string, unknown>)) deepFreeze(v);
    Object.freeze(obj);
  }
  return obj;
}

function makeViewModel(o: VmOverrides = {}): PetViewModel {
  const animationId = ('animationId' in o ? o.animationId : 'idle') as AnimationId;
  const vm: PetViewModel = {
    petId: 'pet-001',
    name: '測試貓',
    microchipId: null,
    appearance: {
      head: 'flat_face',
      ears: 'small_round',
      eyes: 'big_round',
      pupilColor: 'heterochromia_blue_gold',
      coatPattern: 'calico',
      tail: 'short_bobtail',
      body: 'chubby',
      colorParams: { primaryHex: '#E8A25A', secondaryHex: '#2E2E2E', lightnessDelta: 0, saturationDelta: 0 },
    },
    needs: { hunger: 70, hydration: 70, mood: 70, health: 90 },
    behavior: {
      animationId,
      tailState: ('tailState' in o ? o.tailState : 'neutral') as TailState,
      iconIds: o.iconIds ?? [],
      soundId: null,
      durationMs: 3000,
    },
    display: {
      isSleeping: o.isSleeping ?? animationId === 'sleep',
      isHealthCritical: o.isHealthCritical ?? false,
      recoveryState: 'NORMAL',
      isCarePaused: false,
    },
    updatedAt: 1_700_000_000_000,
  };
  return deepFreeze(vm);
}

const NON_FINITE = [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY] as const;

function linspace(from: number, to: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? to : from + ((to - from) * i) / (n - 1)));
}

function lstatOrNull(p: string): Stats | null {
  try {
    return lstatSync(p);
  } catch {
    return null;
  }
}

/**
 * B-01 R3：建立目錄連結（允許懸空目標）。優先 'dir' symlink；Windows 未開啟開發人員模式時
 * 'dir' 需系統管理員權限（EPERM），改用真實 Windows junction（不需特權、可指向尚不存在之目標）。
 * 兩者皆失敗時直接拋錯使測試失敗（不得 skip、不得假通過）。
 */
function makeDirLink(target: string, link: string): 'dir' | 'junction' {
  const errors: string[] = [];
  for (const type of ['dir', 'junction'] as const) {
    try {
      symlinkSync(target, link, type);
      return type;
    } catch (e) {
      errors.push(`${type}: ${(e as NodeJS.ErrnoException).code ?? String(e)}`);
    }
  }
  throw new Error(`無法建立 symlink／junction（B-01 R3 測試禁止 skip）：${errors.join('; ')}`);
}

/** 只移除連結本身（不跟隨、不刪除目標），並確認已移除。 */
function unlinkLinks(links: readonly string[]): void {
  for (const l of links) {
    if (lstatOrNull(l)?.isSymbolicLink()) unlinkSync(l);
    expect(lstatOrNull(l)).toBeNull();
  }
}

function stripComments(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
}

// ---------------------------------------------------------------------------
// AC-1 套件結構與純淨度
// ---------------------------------------------------------------------------

describe('ADR-004 CatMainVM 屬性契約與 #120 R-1 槽位 assetId／uniqueName 鎖定', () => {
  it('RIVE_VIEW_MODEL_NAME 為 CatMainVM', () => {
    expect(RIVE_VIEW_MODEL_NAME).toBe('CatMainVM');
  });

  it('CAT_MAIN_VM_PROPERTIES 恰 14 個，名稱／型別／順序鎖定且已凍結', () => {
    expect(CAT_MAIN_VM_PROPERTIES.map((p) => `${p.name}:${p.type}`)).toEqual([
      'coreAnimIndex:Number',
      'isSleeping:Boolean',
      'isHealthCritical:Boolean',
      'tailStateIndex:Number',
      'eyelidExprIndex:Number',
      'mouthExprIndex:Number',
      'blinkTrigger:Trigger',
      'lookX:Number',
      'lookY:Number',
      'turnDir:Number',
      'petTilt:Number',
      'localMotionIndex:Number',
      'bodyShapeIndex:Number',
      'sideWalkSpeed:Number',
    ]);
    expect(CAT_MAIN_VM_PROPERTY_NAMES).toEqual(CAT_MAIN_VM_PROPERTIES.map((p) => p.name));
    expect(Object.isFrozen(CAT_MAIN_VM_PROPERTIES)).toBe(true);
    expect(new Set(CAT_MAIN_VM_PROPERTY_NAMES).size).toBe(14);
  });

  it('deprecated 相容別名（android-rive-spike 沿用）與 VM 屬性清單一致', () => {
    expect(CAT_MAIN_SM_INPUTS).toEqual(CAT_MAIN_VM_PROPERTIES);
    expect(CAT_MAIN_SM_INPUT_NAMES).toEqual(CAT_MAIN_VM_PROPERTY_NAMES);
  });

  it('SLOT_ASSET_IDS：17 槽依 SLOT_NAMES 順序對應 1..17，已凍結', () => {
    expect(SLOT_NAMES).toHaveLength(17);
    expect(Object.keys(SLOT_ASSET_IDS)).toHaveLength(17);
    SLOT_NAMES.forEach((name, i) => {
      expect(SLOT_ASSET_IDS[name]).toBe(i + 1);
    });
    expect(SLOT_ASSET_IDS['slot_head']).toBe(1);
    expect(SLOT_ASSET_IDS['slot_tail']).toBe(17);
    expect(Object.isFrozen(SLOT_ASSET_IDS)).toBe(true);
    expect(new Set(Object.values(SLOT_ASSET_IDS)).size).toBe(17);
  });

  it('slotUniqueName：<name>-<assetId>（slot_head-1 … slot_tail-17）且全數唯一', () => {
    expect(slotUniqueName('slot_head')).toBe('slot_head-1');
    expect(slotUniqueName('slot_tail')).toBe('slot_tail-17');
    const all = SLOT_NAMES.map((n) => slotUniqueName(n));
    all.forEach((u, i) => expect(u).toBe(`${SLOT_NAMES[i]}-${i + 1}`));
    expect(new Set(all).size).toBe(17);
  });
});

describe('AC-1 套件結構、命名契約與純淨度', () => {
  it('§3.1 檔名／Artboard／State Machine／圖示錨點逐字鎖定', () => {
    expect(RIVE_FILE_NAME).toBe('shinuan_cat_core.riv');
    expect(RIVE_ARTBOARD_NAME).toBe('ShinuanCatRoot');
    expect(RIVE_ARTBOARD_SIZE).toEqual({ width: 1024, height: 1024 });
    expect(RIVE_STATE_MACHINE_NAME).toBe('CatMainSM');
    expect(STATUS_ICON_ANCHOR).toBe('status_icon_anchor');
  });

  it('17 個 RIVE_DYNAMIC_SLOTS 與 cat-compositor SLOT_NAMES 逐項完全一致', () => {
    expect(RIVE_DYNAMIC_SLOTS).toHaveLength(17);
    expect([...RIVE_DYNAMIC_SLOTS]).toEqual([...SLOT_NAMES]);
    RIVE_DYNAMIC_SLOTS.forEach((s, i) => expect(s).toBe(SLOT_NAMES[i]));
    expect(new Set(RIVE_DYNAMIC_SLOTS).size).toBe(17);
    expect(DYNAMIC_SLOT_SPECS.map((s) => s.slot)).toEqual([...SLOT_NAMES]);
  });

  it('10 個內建靜態線稿件（exotic_flat_face）：eyelid_expr×5、mouth_expr×4、whiskers×1（#262 三款走 shared_variants，不計入）', () => {
    expect(STATIC_LINEWORK_PIECES).toHaveLength(10);
    expect(STATIC_LINEWORK_PIECES.filter((p) => p.group === 'eyelid_expr').map((p) => p.variant)).toEqual([
      'neutral',
      'happy_squint',
      'sleep_closed',
      'angry_brow',
      'sad_droopy',
    ]);
    expect(STATIC_LINEWORK_PIECES.filter((p) => p.group === 'mouth_expr').map((p) => p.variant)).toEqual([
      'smile',
      'blep_tongue',
      'eat_open',
      'grumpy_frown',
    ]);
    expect(STATIC_LINEWORK_PIECES.filter((p) => p.group === 'whiskers')).toHaveLength(1);
    for (const p of STATIC_LINEWORK_PIECES) expect(p.assetId).toBe(`${p.group}__${p.variant}__linework`);
  });

  it('§1 舞台錨點座標逐字鎖定（含 eye_center_mid 中點）', () => {
    expect(STAGE_ANCHORS).toEqual({
      pelvis: { x: 512, y: 690 },
      neck: { x: 512, y: 520 },
      ear_root_L: { x: 340, y: 225 },
      ear_root_R: { x: 684, y: 225 },
      eye_center_L: { x: 418, y: 395 },
      eye_center_R: { x: 606, y: 395 },
      eye_center_mid: { x: 512, y: 395 },
      nose_mouth_center: { x: 512, y: 445 },
      tail_root: { x: 675, y: 765 },
    });
  });

  it('§4.1 骨架樹：含 eye_clip_L/R、eye_L/R_pupil、status_icon_anchor，父節點皆存在且無環', () => {
    for (const n of [
      'root',
      'pelvis',
      'tail_1',
      'tail_2',
      'tail_3',
      'leg_L',
      'leg_R',
      'torso',
      'arm_L',
      'arm_R',
      'neck',
      'head',
      'ear_L',
      'ear_R',
      'eye_clip_L',
      'eye_clip_R',
      'eye_L_pupil',
      'eye_R_pupil',
      'eyelid_expr',
      'nose',
      'mouth_expr',
      'whiskers',
      'status_icon_anchor',
    ]) {
      expect(SKELETON_NODE_NAMES).toContain(n);
    }
    expect(new Set(SKELETON_NODE_NAMES).size).toBe(SKELETON_NODE_NAMES.length);
    const byName = new Map(SKELETON_NODES.map((n) => [n.name, n] as const));
    for (const n of SKELETON_NODES) {
      let cur: string | null = n.parent;
      let guard = 0;
      while (cur !== null) {
        expect(byName.has(cur)).toBe(true);
        cur = byName.get(cur)!.parent;
        expect(++guard).toBeLessThan(50);
      }
    }
    expect(byName.get('eye_L_pupil')!.parent).toBe('eye_clip_L');
    expect(byName.get('eye_R_pupil')!.parent).toBe('eye_clip_R');
    expect(byName.get('eye_clip_L')!.kind).toBe('clip_path');
    expect(byName.get('neck')!.parent).toBe('torso');
    expect(byName.get('head')!.parent).toBe('neck');
    for (const spec of DYNAMIC_SLOT_SPECS) expect(SKELETON_NODE_NAMES).toContain(spec.mountNode);
  });

  it('§3.2 CatMainSM 14 Input 名稱、型別與值域對照表 100% 對齊', () => {
    expect(CAT_MAIN_SM_INPUTS).toHaveLength(14);
    expect(CAT_MAIN_SM_INPUTS.map((i) => [i.name, i.type])).toEqual([
      ['coreAnimIndex', 'Number'],
      ['isSleeping', 'Boolean'],
      ['isHealthCritical', 'Boolean'],
      ['tailStateIndex', 'Number'],
      ['eyelidExprIndex', 'Number'],
      ['mouthExprIndex', 'Number'],
      ['blinkTrigger', 'Trigger'],
      ['lookX', 'Number'],
      ['lookY', 'Number'],
      ['turnDir', 'Number'],
      ['petTilt', 'Number'],
      ['localMotionIndex', 'Number'],
      ['bodyShapeIndex', 'Number'],
      ['sideWalkSpeed', 'Number'],
    ]);
    // CORE_ANIM_INDEX_MAP 嚴格對齊 ANIMATION_IDS 順序
    expect(Object.keys(CORE_ANIM_INDEX_MAP)).toHaveLength(24);
    ANIMATION_IDS.forEach((id, i) => expect(CORE_ANIM_INDEX_MAP[id]).toBe(i));
    expect(CORE_ANIM_INDEX_MAP.drag).toBe(8);
    // PRD v2.1.34 新增 6 支接在既有 0..14 之後
    expect(CORE_ANIM_INDEX_MAP).toMatchObject({ side_sleep: 14, belly_roll: 15, play_pose: 16, run_chase: 17, drowsy: 18, yawn: 19, waking: 20, nap: 21, stretch: 22, groom: 23 });
    expect([...PHASE_B_IMPLEMENTED_ANIM_INDICES]).toEqual([0, 1, 2, 3, 4, 5]);
    expect([...PHASE_C_RESERVED_ANIM_INDICES]).toEqual([6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
    P0_B_ANIMATION_IDS.forEach((id, i) => expect(CORE_ANIM_INDEX_MAP[id]).toBe(i));
    // TAIL_STATE_INDEX_MAP 嚴格對齊 TAIL_STATES 順序
    expect(Object.keys(TAIL_STATE_INDEX_MAP)).toHaveLength(8);
    TAIL_STATES.forEach((s, i) => expect(TAIL_STATE_INDEX_MAP[s]).toBe(i));
    expect(EYELID_EXPR_INDEX_MAP).toEqual({ neutral: 0, happy_squint: 1, sleep_closed: 2, angry_brow: 3, sad_droopy: 4, sleepy_half: 5 });
    EYELID_EXPR_VARIANTS.forEach((v, i) => expect(EYELID_EXPR_INDEX_MAP[v]).toBe(i));
    expect(MOUTH_EXPR_INDEX_MAP).toEqual({ smile: 0, blep_tongue: 1, eat_open: 2, grumpy_frown: 3, hiss_angry: 4, yawn: 5 });
    MOUTH_EXPR_VARIANTS.forEach((v, i) => expect(MOUTH_EXPR_INDEX_MAP[v]).toBe(i));
    expect(LOCAL_MOTION_INDEX_MAP).toEqual({ none: 0, run_chase: 1, jump_prep: 2, jump_air: 3, land_squash: 4, belly_roll: 5, turn_to_side: 6, side_crouch: 7, side_stand: 8, side_walk: 9, turn_to_front: 10 });
    // 映射輸出恰為 14 Input 鍵
    expect(Object.keys(toCatMainSMInputs(mapViewModelToRiveInputs(makeViewModel()))).sort()).toEqual(
      [...CAT_MAIN_SM_INPUT_NAMES].sort(),
    );
  });

  it('純核心入口 src/index.ts 及其相依模組零 Node／DOM 依賴與禁用 API', () => {
    const indexSrc = readFileSync(join(BRIDGE_SRC, 'index.ts'), 'utf8');
    const exported = [...indexSrc.matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
    expect(exported.sort()).toEqual(['./constants', './iron-laws', './life-motion', './rive-pack', './side-walk', './smooth-stance', './state-machine', './touch']);
    const allowedImports = new Set([
      './constants',
      './state-machine',
      './iron-laws',
      './rive-pack',
      './touch',
      './life-motion',
      './smooth-stance',
      './side-walk',
      '../../contracts/src/index',
      '../../cat-compositor/src/constants',
    ]);
    for (const f of ['index.ts', 'constants.ts', 'state-machine.ts', 'iron-laws.ts', 'rive-pack.ts', 'touch.ts', 'life-motion.ts', 'smooth-stance.ts', 'side-walk.ts']) {
      const code = stripComments(readFileSync(join(BRIDGE_SRC, f), 'utf8'));
      for (const m of code.matchAll(/(?:from|import)\s*\(?\s*'([^']+)'/g)) {
        expect(allowedImports.has(m[1]!), `${f} 匯入 ${m[1]}`).toBe(true);
      }
      expect(code, f).not.toMatch(/\bnode:/);
      expect(code, f).not.toMatch(/\bprocess\b/);
      expect(code, f).not.toMatch(/\bwindow\b/);
      expect(code, f).not.toMatch(/\bdocument\b/);
      expect(code, f).not.toMatch(/\brequire\s*\(/);
      expect(code, f).not.toMatch(/Date\.now|new Date\(|Math\.random/);
    }
    const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'packages', 'cat-rive-bridge', 'package.json'), 'utf8'));
    expect(pkg.name).toBe('@shinuan/cat-rive-bridge');
    expect(pkg.exports).toEqual({ '.': './src/index.ts', './node': './src/node.ts' });
    expect(pkg.dependencies).toBeUndefined();
    expect(pkg.devDependencies).toBeUndefined();
    expect(pkg.peerDependencies).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// TC-B2-03 Phase B 動作範圍與安全降級（AC-4）
// ---------------------------------------------------------------------------

describe('TC-B2-03 Phase B 動作範圍與安全降級', () => {
  it('ANIMATION_IDS 為 24 支（原順序未變，自主行為 3 支接於最後），本地過渡節點不在正式枚舉內', () => {
    expect([...ANIMATION_IDS]).toEqual([
      'idle',
      'walk',
      'sit',
      'sleep',
      'eat',
      'pet',
      'cat_loaf',
      'play',
      'drag',
      'drop',
      'landing',
      'turn_back_angry',
      'sniff_and_turn_away',
      'crouch_alert',
      'side_sleep',
      'belly_roll',
      'play_pose',
      'run_chase',
      'drowsy',
      'yawn',
      'waking',
      'nap',
      'stretch',
      'groom',
    ]);
    expect(Object.isFrozen(ANIMATION_IDS)).toBe(true);
    expect(P0_B_ANIMATION_IDS).toHaveLength(6);
    expect(P0_C_ANIMATION_IDS.length + P1_ANIMATION_IDS.length).toBe(15);
    for (const local of ['jump_prep', 'jump_air', 'land_squash', 'turn_25d_parallax']) {
      expect((ANIMATION_IDS as readonly string[]).includes(local)).toBe(false);
    }
  });

  it('P0-B 6 支直接映射 0..5，無回退診斷', () => {
    P0_B_ANIMATION_IDS.forEach((id, i) => {
      const s = mapViewModelToRiveInputs(makeViewModel({ animationId: id }));
      expect(s.coreAnimIndex).toBe(i);
      expect(s.diagnostics.coreAnimFallback).toBeNull();
    });
  });

  it('PR-B 放行 cat_loaf(6)／play(7)／side_sleep(14)；其餘 Phase C（含 8=drag）以 AnimationId 傳入時確定性回退 0 (idle) 並記錄原因', () => {
    for (const [id, idx] of [['cat_loaf', 6], ['play', 7], ['side_sleep', 14]] as const) {
      const r = mapViewModelToRiveInputs(makeViewModel({ animationId: id }));
      expect(r.coreAnimIndex).toBe(idx);
      expect(r.diagnostics.coreAnimFallback).toBeNull();
    }
    for (const id of [...P0_C_ANIMATION_IDS, ...P1_ANIMATION_IDS].filter((x) => !['cat_loaf', 'play', 'side_sleep'].includes(x))) {
      const a = mapViewModelToRiveInputs(makeViewModel({ animationId: id }));
      const b = mapViewModelToRiveInputs(makeViewModel({ animationId: id }));
      expect(a.coreAnimIndex).toBe(0);
      expect(a.diagnostics.coreAnimFallback).toEqual({ reason: 'phase_c_reserved', received: id });
      expect(b).toEqual(a);
    }
  });

  it('自主行為：nap 21、stretch 22、理毛依 groomPose 為 23／24／25，缺姿勢用洗臉', () => {
    const map = (animationId: string, groomPose?: unknown, local = {}) => {
      const vm = makeViewModel({ animationId });
      return mapViewModelToRiveInputs({ ...vm, behavior: { ...vm.behavior, groomPose } } as PetViewModel, local);
    };
    const look = (s: ReturnType<typeof map>) => [s.coreAnimIndex, s.eyelidExprIndex, s.mouthExprIndex, s.diagnostics.coreAnimFallback];
    expect(look(map('nap'))).toEqual([21, 2, 0, null]);
    expect(look(map('stretch'))).toEqual([22, 1, 0, null]);
    expect(look(map('groom', 'face'))).toEqual([23, 1, 0, null]);
    expect(look(map('groom', 'chest'))).toEqual([24, 1, 1, null]);
    expect(look(map('groom', 'leg'))).toEqual([25, 1, 1, null]);
    for (const bad of [undefined, 'belly']) expect(map('groom', bad).coreAnimIndex).toBe(23);
    expect(map('idle', 'leg').coreAnimIndex).toBe(0);
    for (const i of [21, 22, 23, 24, 25]) expect(sanitizeCoreAnimIndex(i)).toEqual({ index: i, fallback: null });
    // 打盹時 isSleeping 為 false，仍不眨眼
    const nap = map('nap', undefined, { blinkRequested: true });
    expect([nap.isSleeping, nap.blinkTrigger, nap.diagnostics.blinkSuppressedBySleep]).toEqual([false, false, true]);
    expect(map('groom', 'leg', { blinkRequested: true }).blinkTrigger).toBe(true);
  });

  it('數值輸入：8..13、15..20 回退 0（6、7、14 放行）；負值／超界／非整數／NaN／Infinity／非數字回退 0，零崩潰', () => {
    for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 14]) expect(sanitizeCoreAnimIndex(i)).toEqual({ index: i, fallback: null });
    for (const i of [8, 9, 10, 11, 12, 13, 15, 16, 17, 18, 19, 20]) {
      expect(sanitizeCoreAnimIndex(i)).toEqual({ index: 0, fallback: { reason: 'phase_c_reserved', received: i } });
    }
    expect(sanitizeCoreAnimIndex(8).index).toBe(0);
    const cases: Array<[unknown, string]> = [
      [-1, 'out_of_range'],
      [-100, 'out_of_range'],
      [26, 'out_of_range'],
      [999, 'out_of_range'],
      [Number.NaN, 'non_integer'],
      [Number.POSITIVE_INFINITY, 'non_integer'],
      [Number.NEGATIVE_INFINITY, 'non_integer'],
      [2.5, 'non_integer'],
      ['3', 'unknown_animation_id'],
      [null, 'unknown_animation_id'],
      [undefined, 'unknown_animation_id'],
    ];
    for (const [v, reason] of cases) {
      expect(() => sanitizeCoreAnimIndex(v)).not.toThrow();
      const r = sanitizeCoreAnimIndex(v);
      expect(r.index).toBe(0);
      expect(r.fallback?.reason).toBe(reason);
    }
  });

  it('未知 animationId 字串／非字串回退 0 不拋例外', () => {
    for (const v of ['jump_air', 'IDLE', '', 'turn_25d_parallax', 3, null, undefined, {}]) {
      expect(() => mapViewModelToRiveInputs(makeViewModel({ animationId: v }))).not.toThrow();
      const s = mapViewModelToRiveInputs(makeViewModel({ animationId: v }));
      expect(s.coreAnimIndex).toBe(0);
      expect(s.diagnostics.coreAnimFallback?.reason).toBe('unknown_animation_id');
    }
    expect(resolveCoreAnimIndex('pet')).toEqual({ index: 5, fallback: null });
  });

  it('coreAnimIndex（24 支＋非法值）× tailStateIndex（8 種）獨立平行運作', () => {
    const anims: unknown[] = [...ANIMATION_IDS, 'bogus', null];
    for (const anim of anims) {
      TAIL_STATES.forEach((tail, ti) => {
        const s = mapViewModelToRiveInputs(makeViewModel({ animationId: anim, tailState: tail }));
        expect(s.tailStateIndex).toBe(ti);
        expect(s.diagnostics.tailStateFallback).toBeNull();
        const prB: Record<string, number> = { cat_loaf: 6, play: 7, side_sleep: 14, nap: 21, stretch: 22, groom: 23 };
        const expectedCore = P0_B_ANIMATION_IDS.indexOf(anim as never);
        const expected = expectedCore >= 0 ? expectedCore : (typeof anim === 'string' && anim in prB ? prB[anim]! : 0);
        expect(s.coreAnimIndex).toBe(expected);
      });
    }
  });

  it('非法 tailState／tailStateIndex 安全回退 0 (neutral)，不影響 coreAnimIndex', () => {
    for (const bad of ['wag', '', null, undefined, 7]) {
      const s = mapViewModelToRiveInputs(makeViewModel({ animationId: 'walk', tailState: bad }));
      expect(s.tailStateIndex).toBe(0);
      expect(s.coreAnimIndex).toBe(1);
      expect(s.diagnostics.tailStateFallback?.reason).toBe('unknown_value');
    }
    for (let i = 0; i <= 7; i++) expect(sanitizeTailStateIndex(i)).toEqual({ index: i, fallback: null });
    for (const bad of [-1, 8, 1.5, ...NON_FINITE, '2']) expect(sanitizeTailStateIndex(bad).index).toBe(0);
  });

  it('iconIds 原樣唯讀透傳（同一參照、順序不變、不補塞），空陣列隱藏氣泡', () => {
    const empty = makeViewModel({ iconIds: [] });
    const s0 = mapViewModelToRiveInputs(empty);
    expect(s0.visibleIconIds).toBe(empty.behavior.iconIds);
    expect(s0.visibleIconIds).toEqual([]);
    expect(s0.showStatusBubble).toBe(false);
    // 即使健康危急／睡眠，也不得自判補塞圖示
    const critical = mapViewModelToRiveInputs(makeViewModel({ iconIds: [], isHealthCritical: true, animationId: 'sleep' }));
    expect(critical.visibleIconIds).toEqual([]);
    expect(critical.showStatusBubble).toBe(false);
    const icons: IconId[] = ['hospital', 'fish', 'sleep_zzz'];
    const vm = makeViewModel({ iconIds: icons });
    const s1 = mapViewModelToRiveInputs(vm);
    expect(s1.visibleIconIds).toBe(vm.behavior.iconIds);
    expect(s1.visibleIconIds).toEqual(['hospital', 'fish', 'sleep_zzz']);
    expect(s1.showStatusBubble).toBe(true);
    const all = makeViewModel({ iconIds: [...ICON_IDS] });
    expect(mapViewModelToRiveInputs(all).visibleIconIds).toEqual([...ICON_IDS]);
  });

  it('唯讀：深度凍結之 PetViewModel 不被修改，相同輸入確定性輸出', () => {
    const vm = makeViewModel({ animationId: 'eat', tailState: 'fast_whip', iconIds: ['fish'] });
    const before = JSON.stringify(vm);
    const local: LocalInteractionInput = Object.freeze({ lookX: 2, lookY: -0.5, turnDir: 0.3, petTilt: -3, localMotionIndex: 2 });
    const a = mapViewModelToRiveInputs(vm, local);
    const b = mapViewModelToRiveInputs(vm, local);
    expect(JSON.stringify(vm)).toBe(before);
    expect(b).toEqual(a);
  });
});

// ---------------------------------------------------------------------------
// §3.2 Track 1 旗標、Track 3 表情與 Track 4 本地互動
// ---------------------------------------------------------------------------

describe('§3.2 狀態旗標透傳、表情推導、本地互動 clamp 與眨眼規則', () => {
  it('isSleeping／isHealthCritical 直接唯讀透傳 display 欄位', () => {
    for (const isSleeping of [true, false]) {
      for (const isHealthCritical of [true, false]) {
        const s = mapViewModelToRiveInputs(makeViewModel({ animationId: 'sit', isSleeping, isHealthCritical }));
        expect(s.isSleeping).toBe(isSleeping);
        expect(s.isHealthCritical).toBe(isHealthCritical);
      }
    }
  });

  it('表情推導：眼皮／嘴型分軌獨立優先序（§3.2 Q2 定案）完整組合表', () => {
    const E = EYELID_EXPR_INDEX_MAP;
    const M = MOUTH_EXPR_INDEX_MAP;
    // 規格原文之獨立參考實作（由高至低取首次命中）
    const eyelidOracle = (core: number, sleeping: boolean, critical: boolean): number =>
      sleeping || core === 3 ? 2 : critical ? 4 : core === 5 ? 1 : 0;
    const mouthOracle = (core: number, sleeping: boolean, critical: boolean): number =>
      sleeping || core === 3 ? 0 : core === 4 ? 2 : critical ? 1 : 0;
    // coreAnimIndex 0..5 × isSleeping × isHealthCritical 全 24 組合
    let combos = 0;
    for (const core of [0, 1, 2, 3, 4, 5]) {
      for (const sleeping of [false, true]) {
        for (const critical of [false, true]) {
          expect(deriveExpressionIndices(core, sleeping, critical), `${core}/${sleeping}/${critical}`).toEqual({
            eyelidExprIndex: eyelidOracle(core, sleeping, critical),
            mouthExprIndex: mouthOracle(core, sleeping, critical),
          });
          combos++;
        }
      }
    }
    expect(combos).toBe(24);
    // 逐字鎖定關鍵組合
    // 正常
    for (const core of [0, 1, 2]) expect(deriveExpressionIndices(core, false, false)).toEqual({ eyelidExprIndex: E.neutral, mouthExprIndex: M.smile });
    // 睡眠（旗標或 coreAnimIndex=3）壓過一切
    expect(deriveExpressionIndices(3, false, false)).toEqual({ eyelidExprIndex: E.sleep_closed, mouthExprIndex: M.smile });
    expect(deriveExpressionIndices(0, true, false)).toEqual({ eyelidExprIndex: E.sleep_closed, mouthExprIndex: M.smile });
    expect(deriveExpressionIndices(3, true, true)).toEqual({ eyelidExprIndex: E.sleep_closed, mouthExprIndex: M.smile });
    expect(deriveExpressionIndices(4, true, true)).toEqual({ eyelidExprIndex: E.sleep_closed, mouthExprIndex: M.smile });
    // 健康危急
    expect(deriveExpressionIndices(0, false, true)).toEqual({ eyelidExprIndex: E.sad_droopy, mouthExprIndex: M.blep_tongue });
    // 危急進食：委屈眼 4 ＋ 張嘴吃 2
    expect(deriveExpressionIndices(4, false, true)).toEqual({ eyelidExprIndex: E.sad_droopy, mouthExprIndex: M.eat_open });
    expect([E.sad_droopy, M.eat_open]).toEqual([4, 2]);
    // 危急摸頭：委屈眼壓過瞇眼，嘴型吐舌
    expect(deriveExpressionIndices(5, false, true)).toEqual({ eyelidExprIndex: E.sad_droopy, mouthExprIndex: M.blep_tongue });
    // eat／pet
    expect(deriveExpressionIndices(4, false, false)).toEqual({ eyelidExprIndex: E.neutral, mouthExprIndex: M.eat_open });
    expect(deriveExpressionIndices(5, false, false)).toEqual({ eyelidExprIndex: E.happy_squint, mouthExprIndex: M.smile });
    // Phase B 不產生 3=angry_brow／3=grumpy_frown
    for (const core of [0, 1, 2, 3, 4, 5]) {
      for (const sleeping of [false, true]) {
        for (const critical of [false, true]) {
          const r = deriveExpressionIndices(core, sleeping, critical);
          expect(r.eyelidExprIndex).not.toBe(E.angry_brow);
          expect(r.mouthExprIndex).not.toBe(M.grumpy_frown);
        }
      }
    }
    // 未消毒之 Phase C／非法值視同 idle
    for (const bad of [8, 15, -1, Number.NaN]) {
      expect(deriveExpressionIndices(bad, false, false)).toEqual({ eyelidExprIndex: E.neutral, mouthExprIndex: M.smile });
      expect(deriveExpressionIndices(bad, false, true)).toEqual({ eyelidExprIndex: E.sad_droopy, mouthExprIndex: M.blep_tongue });
    }
    // 側睡（14）比照 sleep：眼皮 sleep_closed、嘴 smile（PO D-262-09），不論健康危急、嘴型訊號為何
    expect(deriveExpressionIndices(14, false, false)).toEqual({ eyelidExprIndex: E.sleep_closed, mouthExprIndex: M.smile });
    expect(deriveExpressionIndices(14, false, true)).toEqual({ eyelidExprIndex: E.sleep_closed, mouthExprIndex: M.smile });
    expect(deriveExpressionIndices(14, true, false)).toEqual({ eyelidExprIndex: E.sleep_closed, mouthExprIndex: M.smile });
    const sideSleep = mapViewModelToRiveInputs(makeViewModel({ animationId: 'side_sleep' }));
    expect([sideSleep.coreAnimIndex, sideSleep.eyelidExprIndex, sideSleep.mouthExprIndex]).toEqual([14, E.sleep_closed, M.smile]);
    // 經 mapViewModel：Phase C drag 回退 idle 後表情為正常；危急進食端到端
    const drag = mapViewModelToRiveInputs(makeViewModel({ animationId: 'drag' }));
    expect([drag.eyelidExprIndex, drag.mouthExprIndex]).toEqual([E.neutral, M.smile]);
    const sleep = mapViewModelToRiveInputs(makeViewModel({ animationId: 'sleep' }));
    expect([sleep.coreAnimIndex, sleep.isSleeping, sleep.eyelidExprIndex, sleep.mouthExprIndex]).toEqual([3, true, 2, 0]);
    const critEat = mapViewModelToRiveInputs(makeViewModel({ animationId: 'eat', isHealthCritical: true }));
    expect([critEat.coreAnimIndex, critEat.eyelidExprIndex, critEat.mouthExprIndex]).toEqual([4, 4, 2]);
  });

  it('#262 Phase C 表情（sleepy_half／hiss_angry／yawn）優先序與消毒', () => {
    const E = EYELID_EXPR_INDEX_MAP;
    const M = MOUTH_EXPR_INDEX_MAP;
    expect([E.sleepy_half, M.hiss_angry, M.yawn]).toEqual([5, 4, 5]);
    // 眼皮：過場 → sleepy_half；睡眠／危急／摸頭優先於過場
    expect(deriveExpressionIndices(0, false, false, { drowsyTransition: true }).eyelidExprIndex).toBe(E.sleepy_half);
    expect(deriveExpressionIndices(0, true, false, { drowsyTransition: true }).eyelidExprIndex).toBe(E.sleep_closed);
    expect(deriveExpressionIndices(0, false, true, { drowsyTransition: true }).eyelidExprIndex).toBe(E.sad_droopy);
    expect(deriveExpressionIndices(5, false, false, { drowsyTransition: true }).eyelidExprIndex).toBe(E.happy_squint);
    // 臥息（coreAnimIndex 6）：以原值判定 → sleepy_half；睡眠／危急／打哈欠仍優先
    expect(deriveExpressionIndices(6, false, false).eyelidExprIndex).toBe(E.sleepy_half);
    expect(deriveExpressionIndices(6, false, true).eyelidExprIndex).toBe(E.sad_droopy);
    expect(deriveExpressionIndices(6, true, false).eyelidExprIndex).toBe(E.sleep_closed);
    expect(deriveExpressionIndices(6, false, false, { yawnRequested: true }).eyelidExprIndex).toBe(E.happy_squint);
    // 嘴型：hiss 僅次於睡眠，高於進食／打哈欠／危急
    expect(deriveExpressionIndices(0, false, false, { hissing: true }).mouthExprIndex).toBe(M.hiss_angry);
    expect(deriveExpressionIndices(4, false, true, { hissing: true }).mouthExprIndex).toBe(M.hiss_angry);
    expect(deriveExpressionIndices(0, true, false, { hissing: true, yawnRequested: true }).mouthExprIndex).toBe(M.smile);
    expect(deriveExpressionIndices(0, false, false, { hissing: true, yawnRequested: true }).mouthExprIndex).toBe(M.hiss_angry);
    // 打哈欠：高於危急吐舌，低於進食
    expect(deriveExpressionIndices(0, false, false, { yawnRequested: true }).mouthExprIndex).toBe(M.yawn);
    expect(deriveExpressionIndices(0, false, true, { yawnRequested: true }).mouthExprIndex).toBe(M.yawn);
    expect(deriveExpressionIndices(4, false, false, { yawnRequested: true }).mouthExprIndex).toBe(M.eat_open);
    // D-262-03：打哈欠連動瞇眼（覆蓋危急、臥息、過場）；未命中 yawn 時眼皮不受影響
    expect(deriveExpressionIndices(0, false, false, { yawnRequested: true }).eyelidExprIndex).toBe(E.happy_squint);
    expect(deriveExpressionIndices(0, false, true, { yawnRequested: true }).eyelidExprIndex).toBe(E.happy_squint);
    expect(deriveExpressionIndices(0, false, false, { yawnRequested: true, drowsyTransition: true }).eyelidExprIndex).toBe(E.happy_squint);
    expect(deriveExpressionIndices(4, false, true, { yawnRequested: true }).eyelidExprIndex).toBe(E.sad_droopy);
    expect(deriveExpressionIndices(0, false, false, { hissing: true, yawnRequested: true }).eyelidExprIndex).toBe(E.neutral);
    // 非 true 值一律視為 false
    expect(
      deriveExpressionIndices(0, false, false, { hissing: 1 as unknown as boolean, yawnRequested: 'yes' as unknown as boolean, drowsyTransition: 1 as unknown as boolean }),
    ).toEqual({ eyelidExprIndex: E.neutral, mouthExprIndex: M.smile });
    // 經 mapViewModel：soundId === 'hiss' 觸發；本地過場／哈欠請求
    const base = makeViewModel({ animationId: 'turn_back_angry' });
    const hiss = mapViewModelToRiveInputs({ ...base, behavior: { ...base.behavior, soundId: 'hiss' } });
    expect(hiss.mouthExprIndex).toBe(M.hiss_angry);
    expect(mapViewModelToRiveInputs(base).mouthExprIndex).toBe(M.smile);
    const idle = makeViewModel({ animationId: 'idle' });
    expect(mapViewModelToRiveInputs(idle, { drowsyTransition: true }).eyelidExprIndex).toBe(E.sleepy_half);
    expect(mapViewModelToRiveInputs(idle, { yawnRequested: true }).mouthExprIndex).toBe(M.yawn);
    // 臥息經 mapViewModel：PR-B 起主軌為 6（cat_loaf），眼皮 sleepy_half
    const loaf = mapViewModelToRiveInputs(makeViewModel({ animationId: 'cat_loaf' }));
    expect(loaf.coreAnimIndex).toBe(6);
    expect(loaf.eyelidExprIndex).toBe(E.sleepy_half);
    expect(mapViewModelToRiveInputs(idle, { yawnRequested: false, drowsyTransition: false })).toMatchObject({ eyelidExprIndex: 0, mouthExprIndex: 0 });
    // 超界值消毒：iron-laws 眼皮 6 起回退 0
    for (const bad of [6, 99, -1, 2.5, Number.NaN]) expect(computeEyelidClipState(bad).eyelidExprIndex).toBe(0);
    expect(computeEyelidClipState(5).left.clipScaleY).toBe(0.35);
    expect(computeEyelidClipState(5).lineworkAsset).toBe('eyelid_expr__sleepy_half__linework');
  });

  it('lookX／lookY／turnDir／petTilt clamp 至 [-1, +1]，NaN／±Infinity 歸 0', () => {
    const cases: Array<[unknown, number]> = [
      [0, 0],
      [0.5, 0.5],
      [-0.25, -0.25],
      [1, 1],
      [-1, -1],
      [1.0001, 1],
      [-7, -1],
      [42, 1],
      [Number.NaN, 0],
      [Number.POSITIVE_INFINITY, 0],
      [Number.NEGATIVE_INFINITY, 0],
      [-0, 0],
      [undefined, 0],
      ['0.5', 0],
    ];
    for (const [v, expected] of cases) {
      expect(Object.is(clampUnit(v), expected)).toBe(true);
      const s = mapViewModelToRiveInputs(makeViewModel(), { lookX: v, lookY: v, turnDir: v, petTilt: v } as LocalInteractionInput);
      for (const k of ['lookX', 'lookY', 'turnDir', 'petTilt'] as const) expect(Object.is(s[k], expected)).toBe(true);
    }
    const s = mapViewModelToRiveInputs(makeViewModel(), { lookX: 5, lookY: -5 });
    expect(s.eyeLookOffsetPx).toEqual({ x: 9, y: -6 });
  });

  it('localMotionIndex 限 0..10，非法值歸 0 且不影響 coreAnimIndex（不回寫 AnimationId）', () => {
    for (let i = 0; i <= 10; i++) {
      const s = mapViewModelToRiveInputs(makeViewModel({ animationId: 'walk' }), { localMotionIndex: i });
      expect(s.localMotionIndex).toBe(i);
      expect(s.coreAnimIndex).toBe(1);
      expect(s.diagnostics.localMotionFallback).toBeNull();
    }
    for (const bad of [-1, 11, 2.5, ...NON_FINITE, '1', null]) {
      expect(sanitizeLocalMotionIndex(bad).index).toBe(0);
      expect(sanitizeLocalMotionIndex(bad).fallback).not.toBeNull();
      const s = mapViewModelToRiveInputs(makeViewModel({ animationId: 'walk' }), { localMotionIndex: bad } as LocalInteractionInput);
      expect(s.localMotionIndex).toBe(0);
      expect(s.coreAnimIndex).toBe(1);
    }
    expect(sanitizeLocalMotionIndex(undefined)).toEqual({ index: 0, fallback: null });
  });

  it('sideWalkSpeed 預設 1；負數歸 0，非有限數字用 1（#292）', () => {
    const speed = (v?: unknown) => toCatMainSMInputs(mapViewModelToRiveInputs(makeViewModel(), { sideWalkSpeed: v } as LocalInteractionInput)).sideWalkSpeed;
    expect(toCatMainSMInputs(mapViewModelToRiveInputs(makeViewModel())).sideWalkSpeed).toBe(1);
    for (const v of [0, 0.35, 1, 2.5]) expect(speed(v)).toBe(v);
    expect(speed(-1)).toBe(0);
    for (const v of [undefined, null, '1', ...NON_FINITE]) expect(speed(v)).toBe(1);
  });

  it('blinkTrigger 僅於清醒（!isSleeping）時允許觸發', () => {
    const awake = mapViewModelToRiveInputs(makeViewModel({ animationId: 'idle' }), { blinkRequested: true });
    expect(awake.blinkTrigger).toBe(true);
    expect(awake.diagnostics.blinkSuppressedBySleep).toBe(false);
    const asleep = mapViewModelToRiveInputs(makeViewModel({ animationId: 'sleep' }), { blinkRequested: true });
    expect(asleep.blinkTrigger).toBe(false);
    expect(asleep.diagnostics.blinkSuppressedBySleep).toBe(true);
    const flagOnly = mapViewModelToRiveInputs(makeViewModel({ animationId: 'sit', isSleeping: true }), { blinkRequested: true });
    expect(flagOnly.blinkTrigger).toBe(false);
    expect(mapViewModelToRiveInputs(makeViewModel(), {}).blinkTrigger).toBe(false);
    expect(mapViewModelToRiveInputs(makeViewModel(), { blinkRequested: false }).blinkTrigger).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// TC-B2-01 鐵律 A（AC-2）
// ---------------------------------------------------------------------------

describe('TC-B2-01 鐵律 A：眼眶 Clipping Path（重點色／虎斑／三花）', () => {
  const PATTERNS: CoatPatternTrait[] = ['colorpoint', 'tabby_mackerel', 'calico'];
  const BLINKS = [0, 0.25, 0.5, 0.75, 1];
  const manifest = readCatManifest(ASSET_DIR) as { assets: Array<{ id: string }> };
  const manifestIds = new Set(manifest.assets.map((a) => a.id));

  it('3 種多色額頭 × eyelidExprIndex 0..5 × 眨眼進度：恆採 Clipping Path、零額頭色塊、線稿 #3A281E', () => {
    expect(EYELID_LINE_COLOR_HEX).toBe('#3A281E');
    expect(LINE_COLOR_HEX).toBe('#3A281E');
    let checked = 0;
    for (const pattern of PATTERNS) {
      for (let expr = 0; expr <= 4; expr++) {
        for (const blink of BLINKS) {
          const st = computeEyelidClipState(expr, blink, pattern);
          expect(st.usesForeheadColorBlock).toBe(false);
          expect(st.foreheadOccluderLayers).toEqual([]);
          expect(st.foreheadSource).toBe('slot_head');
          expect(st.lineColorHex).toBe('#3A281E');
          expect(st.eyelidExprIndex).toBe(expr);
          expect(st.lineworkAsset).toBe(`eyelid_expr__${EYELID_EXPR_VARIANTS[expr]}__linework`);
          expect(manifestIds.has(st.lineworkAsset)).toBe(true);
          expect(st.left.clipPath).toBe('eye_clip_L');
          expect(st.right.clipPath).toBe('eye_clip_R');
          expect(st.left.clippedSlots).toEqual(['slot_eye_socket_L', 'slot_eye_iris_L']);
          expect(st.right.clippedSlots).toEqual(['slot_eye_socket_R', 'slot_eye_iris_R']);
          for (const w of [st.left, st.right]) {
            expect(w.clipScaleY).toBeGreaterThanOrEqual(0);
            expect(w.clipScaleY).toBeLessThanOrEqual(1);
          }
          // 與額頭花色無關：除回顯欄位外輸出完全相同
          const { foreheadCoatPattern, ...rest } = st;
          expect(foreheadCoatPattern).toBe(pattern);
          const { foreheadCoatPattern: _n, ...plain } = computeEyelidClipState(expr, blink);
          expect(rest).toEqual(plain);
          checked++;
        }
      }
    }
    expect(checked).toBe(3 * 5 * BLINKS.length);
  });

  it('眨眼僅收合裁切視窗：clipScaleY 隨 blinkProgress 單調不增，1 時全閉；sleep_closed 恆全閉', () => {
    for (let expr = 0; expr <= 5; expr++) {
      let prev = Number.POSITIVE_INFINITY;
      for (const b of linspace(0, 1, 21)) {
        const v = computeEyelidClipState(expr, b).left.clipScaleY;
        expect(v).toBeLessThanOrEqual(prev);
        prev = v;
      }
      expect(computeEyelidClipState(expr, 1).left.clipScaleY).toBe(0);
    }
    expect(computeEyelidClipState(0, 0).left.clipScaleY).toBe(1);
    for (const b of BLINKS) expect(computeEyelidClipState(2, b).left.clipScaleY).toBe(0);
    // 非法輸入
    for (const bad of [-1, 6, 1.5, Number.NaN]) expect(computeEyelidClipState(bad).eyelidExprIndex).toBe(0);
    for (const bad of [Number.NaN, -3, Number.NEGATIVE_INFINITY]) expect(computeEyelidClipState(0, bad).blinkProgress).toBe(0);
    expect(computeEyelidClipState(0, 9).blinkProgress).toBe(1);
  });

  it('經 CatMainSM 觸發 blinkTrigger 時（清醒、3 種花色），眼皮狀態仍為 Clipping Path 模型', () => {
    for (const pattern of PATTERNS) {
      for (const anim of P0_B_ANIMATION_IDS) {
        const s = mapViewModelToRiveInputs(makeViewModel({ animationId: anim }), { blinkRequested: true });
        const st = computeEyelidClipState(s.eyelidExprIndex, s.blinkTrigger ? 1 : 0, pattern);
        expect(st.usesForeheadColorBlock).toBe(false);
        expect(st.left.clipScaleY).toBe(0);
        expect(st.lineColorHex).toBe('#3A281E');
      }
    }
  });
});

// ---------------------------------------------------------------------------
// TC-B2-02 鐵律 B（AC-3）
// ---------------------------------------------------------------------------

describe('TC-B2-02 鐵律 B：2.5D 球面視差轉身＋異色瞳保護', () => {
  const SAMPLES = linspace(-1, 1, 201); // 步距 0.01，含 -1.0、0.0、+1.0
  const sweep = sweepTurn25DParallax(SAMPLES, 'heterochromia_blue_gold');
  const reverse = sweepTurn25DParallax([...SAMPLES].reverse(), 'heterochromia_blue_gold');

  it('取樣點 >= 21 且涵蓋 -1.0 → 0.0 → +1.0', () => {
    expect(SAMPLES.length).toBeGreaterThanOrEqual(21);
    expect(SAMPLES[0]).toBe(-1);
    expect(SAMPLES[100]).toBeCloseTo(0, 12);
    expect(SAMPLES[200]).toBe(1);
  });

  it('全程 root／pelvis／torso／head scaleX >= 0.90 且 > 0（永不壓扁或翻面）', () => {
    expect(TURN_MIN_SCALE_X).toBe(0.9);
    for (const r of [...sweep, ...reverse]) {
      for (const v of [r.rootScaleX, r.rootSquashPeakScaleX, r.pelvisScaleX, r.torsoScaleX, r.headScaleX, r.leftEyeScaleX, r.rightEyeScaleX]) {
        expect(v).toBeGreaterThanOrEqual(0.9);
        expect(Math.sign(v)).toBe(1);
      }
      expect(r.rootScaleY).toBeGreaterThan(0);
    }
  });

  it('五官前向視差：鼻嘴位移幅度 > 眼眶位移，皆朝 turnDir 同向；遠側眼寬度於完全側轉時縮至 0.91', () => {
    for (const r of sweep) {
      if (r.turnDir === 0) {
        expect(r.eyeOffsetX).toBe(0);
        expect(r.noseMouthOffsetX).toBe(0);
        expect(r.farEyeSide).toBeNull();
        expect(r.leftEyeScaleX).toBe(1);
        expect(r.rightEyeScaleX).toBe(1);
        continue;
      }
      expect(Math.abs(r.noseMouthOffsetX)).toBeGreaterThan(Math.abs(r.eyeOffsetX));
      expect(Math.sign(r.eyeOffsetX)).toBe(Math.sign(r.turnDir));
      expect(Math.sign(r.noseMouthOffsetX)).toBe(Math.sign(r.turnDir));
      expect(r.farEyeSide).toBe(r.turnDir > 0 ? 'L' : 'R');
      const near = r.farEyeSide === 'L' ? r.rightEyeScaleX : r.leftEyeScaleX;
      expect(near).toBe(1);
      expect(r.farEyeScaleX).toBeLessThan(1);
    }
    expect(TURN_FAR_EYE_SCALE_X).toBe(0.91);
    expect(computeTurn25DParallax(1).farEyeScaleX).toBeCloseTo(0.91, 12);
    expect(computeTurn25DParallax(1).leftEyeScaleX).toBeCloseTo(0.91, 12);
    expect(computeTurn25DParallax(-1).rightEyeScaleX).toBeCloseTo(0.91, 12);
  });

  it('雙耳反向視差：earOffsetX 與 turnDir 反號', () => {
    for (const r of sweep) {
      if (r.turnDir === 0) expect(r.earOffsetX).toBe(0);
      else {
        expect(Math.sign(r.earOffsetX)).toBe(-Math.sign(r.turnDir));
        expect(Math.sign(r.earTiltDeg)).toBe(-Math.sign(r.turnDir));
      }
    }
  });

  it('尾巴身後繞移：tailAnchorX 隨 turnDir 單調反向、無突跳，正面時位於 §1 tail_root', () => {
    expect(computeTurn25DParallax(0).tailAnchorX).toBe(STAGE_ANCHORS.tail_root.x);
    const maxStep = (TURN_REFERENCE_AMPLITUDES.tailOrbitPx * Math.PI) / 2 * 0.01 + 1e-9;
    for (let i = 1; i < sweep.length; i++) {
      const d = sweep[i]!.tailAnchorX - sweep[i - 1]!.tailAnchorX;
      expect(d).toBeLessThanOrEqual(0);
      expect(Math.abs(d)).toBeLessThanOrEqual(maxStep);
      expect(sweep[i]!.tailDepth).toBe('behind_torso');
    }
  });

  it('跨中線微蹲（§4 P2 定案）：有效正負號改變始觸發一次，抵達／停留 0 不觸發；鎖定峰值 1.07／0.94', () => {
    expect([TURN_SQUASH_SCALE_X, TURN_SQUASH_SCALE_Y]).toEqual([1.07, 0.94]);
    // 連續掃描 -1.0 → 0.0 → +1.0：恰觸發一次，且觸發點為首個正值樣本
    const fwd = sweep.filter((r) => r.squashTriggered);
    expect(fwd).toHaveLength(1);
    expect(fwd[0]!.turnDir).toBeGreaterThan(0);
    expect(fwd[0]!.effectiveSign).toBe(1);
    expect(reverse.filter((r) => r.squashTriggered)).toHaveLength(1);
    // 有效正負號：0 沿用上一個非零正負號
    for (let i = 0; i < sweep.length; i++) {
      const r = sweep[i]!;
      if (r.turnDir > 0) expect(r.effectiveSign).toBe(1);
      else if (r.turnDir < 0) expect(r.effectiveSign).toBe(-1);
      else expect(r.effectiveSign).toBe(i === 0 ? 0 : sweep[i - 1]!.effectiveSign);
    }
    // 鎖定峰值目標恆輸出；微蹲不以單影格 scale 呈現（rootScaleX／rootScaleY 不含微蹲）
    for (const r of [...sweep, ...reverse]) {
      expect(r.squashPeakScaleX).toBe(1.07);
      expect(r.squashPeakScaleY).toBe(0.94);
      expect(r.rootScaleY).toBe(1);
      expect(r.rootSquashPeakScaleX).toBeCloseTo(Math.max(0.9, r.rootScaleX * 1.07), 12);
      expect(r.rootSquashPeakScaleX).toBeGreaterThanOrEqual(0.9);
    }
    // 情境掃描（觸發次數）
    const scenarios: Array<[string, number[], number]> = [
      ['-1 → +1 單影格大跳', [-1, 1], 1],
      ['-1 → 0 → +1', [-1, 0, 1], 1],
      ['+1 → 0 → -1', [1, 0, -1], 1],
      ['-1 → 0（抵達 0）', [-1, -0.5, 0], 0],
      ['-1 → 0 停留多影格', [-1, 0, 0, 0, 0, 0], 0],
      ['-1 → 0 → -1（折返同側）', [-1, 0, -0.5, -1], 0],
      ['+1 → 0 → +1（折返同側）', [1, 0, 0, 0.5, 1], 0],
      ['自 0 起步 → +1（無非零歷史）', [0, 0.5, 1], 0],
      ['自 0 起步 → +1 → -1', [0, 1, 0, -1], 1],
      ['往返 -1 → +1 → -1', [...linspace(-1, 1, 21), ...linspace(1, -1, 21).slice(1)], 2],
      ['兩次往返 -1 → +1 → -1 → +1 → -1', [-1, 1, -1, 1, -1], 4],
      ['正側內小幅擺動 0.4 ↔ 0.5', [0.4, 0.5, 0.4, 0.5], 0],
      ['越線抖動 +0.01 ↔ -0.01', [0.01, -0.01, 0.01, -0.01], 3],
      ['NaN 視為 0 沿用正負號', [-1, Number.NaN, -1], 0],
      ['NaN 後越線', [-1, Number.NaN, 1], 1],
    ];
    for (const [name, samples, expected] of scenarios) {
      expect(countTurnSquashTriggers(samples), name).toBe(expected);
      expect(sweepTurn25DParallax(samples).filter((r) => r.squashTriggered).length, name).toBe(expected);
    }
    // 單點計算：previousEffectiveSign 串接
    expect(computeTurn25DParallax(1, { previousEffectiveSign: -1 }).squashTriggered).toBe(true);
    expect(computeTurn25DParallax(0, { previousEffectiveSign: -1 })).toMatchObject({ squashTriggered: false, effectiveSign: -1 });
    expect(computeTurn25DParallax(0.5, { previousEffectiveSign: 1 }).squashTriggered).toBe(false);
    expect(computeTurn25DParallax(-0.5, { previousEffectiveSign: 0 })).toMatchObject({ squashTriggered: false, effectiveSign: -1 });
    expect(computeTurn25DParallax(0)).toMatchObject({ squashTriggered: false, effectiveSign: 0 });
    expect(resolveTurnEffectiveSign(0, 1)).toBe(1);
    expect(resolveTurnEffectiveSign(0)).toBe(0);
    expect(isTurnSquashTriggered(1, -1)).toBe(true);
    expect(isTurnSquashTriggered(0, -1)).toBe(false);
    expect(isTurnSquashTriggered(-1, -1)).toBe(false);
    // 掃描起始正負號
    expect(countTurnSquashTriggers([0, 1], -1)).toBe(1);
  });

  it('藍金異色瞳：全程左槽藍 #5C95C9、右槽金 #D89438，槽位永不互換', () => {
    const [blue, gold] = IRIS_COLOR_TABLE.heterochromia_blue_gold;
    expect([blue, gold]).toEqual(['#5C95C9', '#D89438']);
    for (const r of [...sweep, ...reverse]) {
      expect(r.leftIrisSlot).toBe('slot_eye_iris_L');
      expect(r.rightIrisSlot).toBe('slot_eye_iris_R');
      expect(r.swapped).toBe(false);
      expect(r.leftIrisHex).toBe('#5C95C9');
      expect(r.rightIrisHex).toBe('#D89438');
    }
  });

  it('非有限／超界 turnDir 安全 clamp，仍滿足全部不變量', () => {
    for (const v of [...NON_FINITE, 5, -5, 1.5]) {
      for (const prev of [-1, 0, 1] as const) {
        const r = computeTurn25DParallax(v, { previousEffectiveSign: prev, pupilColor: 'heterochromia_blue_gold' });
        expect(r.turnDir).toBe(clampUnit(v));
        expect([-1, 0, 1]).toContain(r.effectiveSign);
        expect(Math.min(r.rootScaleX, r.rootSquashPeakScaleX, r.pelvisScaleX, r.torsoScaleX, r.headScaleX)).toBeGreaterThanOrEqual(0.9);
        expect(Number.isFinite(r.tailAnchorX)).toBe(true);
        expect(r.swapped).toBe(false);
      }
      const r = computeTurn25DParallax(v, { pupilColor: 'heterochromia_blue_gold' });
      expect(r.turnDir).toBe(clampUnit(v));
      expect(Number.isFinite(r.tailAnchorX)).toBe(true);
      expect(r.swapped).toBe(false);
    }
  });
});

// ---------------------------------------------------------------------------
// AC-5 Rive 匯入計畫與真實 manifest 對齊
// ---------------------------------------------------------------------------

describe('AC-5 Rive 匯入計畫（真實 assets/cats/exotic_flat_face/manifest.json）', () => {
  const plan = buildRiveImportPlanFromDirectory(ASSET_DIR);
  const rawManifest = readCatManifest(ASSET_DIR) as { assets: Array<{ id: string; file: string }> };
  const tmpDirs: string[] = [];
  afterAll(() => {
    for (const d of tmpDirs) rmSync(d, { recursive: true, force: true });
  });

  it('17 動態槽位＋10 靜態線稿件＋9 個 §1 錨點 100% 命中，complete === true', () => {
    expect(plan.complete).toBe(true);
    expect(plan.errors).toEqual([]);
    expect(plan.coverage.dynamicSlots).toEqual({ expected: 17, matched: 17, missing: [] });
    expect(plan.coverage.staticLinework).toEqual({ expected: 10, matched: 10, missing: [] });
    expect(plan.coverage.stageAnchors).toEqual({ expected: 9, matched: 9, missing: [] });
    expect(plan.dynamicSlots.map((s) => s.slot)).toEqual([...SLOT_NAMES]);
    expect(plan.riveFile).toBe('shinuan_cat_core.riv');
    expect(plan.artboard).toEqual({ name: 'ShinuanCatRoot', width: 1024, height: 1024 });
    expect(plan.stateMachine.name).toBe('CatMainSM');
    expect(plan.stateMachine.inputs).toHaveLength(14);
    expect(plan.statusIconAnchor).toBe('status_icon_anchor');
  });

  it('每個動態槽位皆對應實際母片檔、contentBBox、targetAnchor 與 Rive 舞台座標', () => {
    for (const s of plan.dynamicSlots) {
      expect(s.files.length, s.slot).toBeGreaterThan(0);
      expect(s.riveStageCoordinate).toEqual(STAGE_ANCHORS[s.anchor]);
      expect(SKELETON_NODE_NAMES).toContain(s.mountNode);
      for (const f of s.files) {
        expect(existsSync(join(ASSET_DIR, f.file)), f.file).toBe(true);
        expect(f.contentBBox.width).toBeGreaterThan(0);
        expect(f.contentBBox.height).toBeGreaterThan(0);
        expect(f.size).toEqual({ width: 1024, height: 1024 });
      }
    }
    const bySlot = new Map(plan.dynamicSlots.map((s) => [s.slot, s] as const));
    expect(bySlot.get('slot_eye_iris_L')!.riveStageCoordinate).toEqual({ x: 418, y: 395 });
    expect(bySlot.get('slot_eye_iris_R')!.riveStageCoordinate).toEqual({ x: 606, y: 395 });
    expect(bySlot.get('slot_eye_iris_L')!.mountNode).toBe('eye_L_pupil');
    expect(bySlot.get('slot_eye_iris_R')!.mountNode).toBe('eye_R_pupil');
    expect(bySlot.get('slot_eye_iris_L')!.files.map((f) => f.layer).sort()).toEqual(['base', 'pupil_highlight']);
    expect(bySlot.get('slot_head')!.riveStageCoordinate).toEqual({ x: 512, y: 520 });
    expect(bySlot.get('slot_tail')!.riveStageCoordinate).toEqual({ x: 675, y: 765 });
    expect(bySlot.get('slot_ear_L')!.riveStageCoordinate).toEqual({ x: 340, y: 225 });
    expect(bySlot.get('slot_ear_R')!.riveStageCoordinate).toEqual({ x: 684, y: 225 });
    expect(bySlot.get('slot_nose')!.manifestPlacement).toBe('closeup');
    expect(bySlot.get('slot_paw_pad_L')!.manifestPlacement).toBe('closeup');
    for (const s of plan.dynamicSlots) expect(s.placementConsistent, s.slot).toBe(true);
  });

  it('10 個靜態線稿件逐件命中母片與 §2.1.1 錨點；placement 與定案規格一致（eyelid_expr = in_place）', () => {
    for (const st of plan.staticLinework) {
      expect(st.matched, st.assetId).toBe(true);
      expect(st.file).not.toBeNull();
      expect(existsSync(join(ASSET_DIR, st.file!.file))).toBe(true);
      expect(st.riveStageCoordinate).toEqual(STAGE_ANCHORS[st.anchor]);
    }
    const eyelid = plan.staticLinework.filter((s) => s.group === 'eyelid_expr');
    expect(eyelid).toHaveLength(5);
    for (const e of eyelid) {
      expect(e.riveStageCoordinate).toEqual({ x: 512, y: 395 });
      // §2.1.1 Q1 定案（PO D4-Q1）：eyelid_expr placement = in_place
      expect(e.specPlacement).toBe('in_place');
      expect(e.manifestPlacement).toBe('in_place');
      expect(e.placementConsistent).toBe(true);
    }
    expect(STATIC_LINEWORK_SPEC.eyelid_expr).toEqual({ anchor: 'eye_center_mid', specPlacement: 'in_place' });
    expect(STATIC_LINEWORK_SPEC.mouth_expr.specPlacement).toBe('aligned');
    expect(STATIC_LINEWORK_SPEC.whiskers.specPlacement).toBe('in_place');
    for (const st of plan.staticLinework) expect(st.placementConsistent, st.assetId).toBe(true);
    // 真實 manifest 與定案規格零差異：errors = 0、warnings = 0
    expect(plan.errors).toEqual([]);
    expect(plan.warnings).toEqual([]);
    const mismatched = plan.staticLinework.filter((s) => !s.placementConsistent).map((s) => s.assetId);
    // 不一致項目一律以 warnings 揭露，不得靜默改寫 manifest 原文
    expect(plan.warnings.filter((w) => w.includes('placement=')).length).toBe(mismatched.length);
    for (const s of plan.staticLinework.filter((x) => !x.placementConsistent)) {
      expect(s.manifestPlacement).toBe(s.file!.targetAnchor.placement);
    }
  });

  it('manifest placement 與規格不一致時仍逐筆以 warnings 揭露，不靜默改寫 manifest 原文', () => {
    const cloned = JSON.parse(JSON.stringify(readCatManifest(ASSET_DIR))) as {
      assets: Array<{ id: string; targetAnchor?: { placement?: string } }>;
    };
    const tampered: string[] = [];
    for (const a of cloned.assets) {
      if (a.id.startsWith('eyelid_expr__') && a.targetAnchor) {
        a.targetAnchor.placement = 'aligned';
        tampered.push(a.id);
      }
    }
    expect(tampered).toHaveLength(5);
    const p = buildRiveImportPlan(cloned);
    const mismatched = p.staticLinework.filter((st) => !st.placementConsistent);
    expect(mismatched.map((st) => st.assetId).sort()).toEqual([...tampered].sort());
    for (const st of mismatched) expect(st.manifestPlacement).toBe('aligned');
    expect(p.warnings.filter((w) => w.includes('placement=')).length).toBe(5);
  });

  it('manifest 全部母片皆被歸類（槽位／靜態件／參考），無遺漏', () => {
    const covered = new Set<string>([
      ...plan.dynamicSlots.flatMap((s) => s.files.map((f) => f.id)),
      ...plan.staticLinework.map((s) => s.assetId),
      ...plan.referenceAssets.map((r) => r.id),
    ]);
    for (const a of rawManifest.assets) expect(covered.has(a.id), a.id).toBe(true);
    expect(plan.referenceAssets.map((r) => r.id)).toEqual(['ANCHOR_01_master_grayscale_cat']);
  });

  it('計畫確定性：重複建構序列化逐位元組相同、無時間戳', () => {
    const a = serializeRiveImportPlan(buildRiveImportPlanFromDirectory(ASSET_DIR));
    const b = serializeRiveImportPlan(buildRiveImportPlanFromDirectory(ASSET_DIR));
    expect(a).toBe(b);
    expect(a).not.toMatch(/generatedAt|timestamp/i);
  });

  it('結構損壞之 manifest 不拋例外，complete === false 並列出缺漏', () => {
    for (const bad of [null, 42, {}, { anchors: {}, assets: [] }, { anchors: STAGE_ANCHORS, assets: [{ id: 'x' }] }]) {
      expect(() => buildRiveImportPlan(bad)).not.toThrow();
      const p = buildRiveImportPlan(bad);
      expect(p.complete).toBe(false);
      expect(p.coverage.dynamicSlots.missing.length).toBe(17);
    }
  });

  it('rive:pack CLI：寫入 Repo 外目錄成功、拒絕寫入 Repo 內目錄（含 `..` 詞法穿越）', () => {
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const out = mkdtempSync(join(tmpdir(), 'shinuan-rive-pack-'));
      tmpDirs.push(out);
      expect(isInsideRepo(out)).toBe(false);
      expect(runRivePackCli(['--', out])).toBe(0);
      const written = readFileSync(join(out, RIVE_IMPORT_PLAN_FILE_NAME), 'utf8');
      expect(written).toBe(serializeRiveImportPlan(plan));
      // Repo 外尚不存在之巢狀目錄亦可寫入
      const nested = join(out, 'a', 'b');
      expect(isInsideRepo(nested)).toBe(false);
      expect(runRivePackCli([nested])).toBe(0);
      expect(existsSync(join(nested, RIVE_IMPORT_PLAN_FILE_NAME))).toBe(true);
      const inside = join(REPO_ROOT, 'packages', 'cat-rive-bridge', '__should_not_exist__');
      expect(isInsideRepo(inside)).toBe(true);
      expect(isInsideRepo(REPO_ROOT)).toBe(true);
      expect(runRivePackCli([inside])).toBe(2);
      expect(existsSync(inside)).toBe(false);
      // `..` 詞法穿越：自 Repo 外（Repo 上層之不存在目錄）以 `..` 段落回到 Repo 內（不建立任何目錄）
      const repoParent = dirname(resolve(REPO_ROOT));
      const dotdot = `${repoParent}${sep}__outside__${sep}..${sep}${relative(repoParent, inside)}`;
      expect(dotdot.includes(`${sep}..${sep}`)).toBe(true);
      expect(isInsideRepo(`${repoParent}${sep}__outside__`)).toBe(false);
      expect(isInsideRepo(dotdot)).toBe(true);
      expect(runRivePackCli([dotdot])).toBe(2);
      expect(existsSync(inside)).toBe(false);
      // Repo 內以「..」開頭之子目錄名稱不得被誤判為 Repo 外
      expect(isInsideRepo(join(REPO_ROOT, 'packages', '..not_parent'))).toBe(true);
      expect(canonicalizePath(`${out}${sep}x${sep}..${sep}y`)).toBe(join(canonicalizePath(out), 'y'));
      expect(runRivePackCli([])).toBe(0);
    } finally {
      log.mockRestore();
      err.mockRestore();
    }
  });

  it('B-01 回歸：Repo 外 symlink／junction 指向 Repo 內時拒絕寫入（既存與尚不存在輸出目錄）', (ctx) => {
    // 連結目標：Repo 內既存目錄（測試不在 Repo 內建立任何檔案或目錄）
    const target = join(REPO_ROOT, 'packages', 'cat-rive-bridge');
    const planFileInTarget = join(target, RIVE_IMPORT_PLAN_FILE_NAME);
    const subInTarget = join(target, '__b01_should_not_exist__');
    expect(existsSync(planFileInTarget)).toBe(false);
    expect(existsSync(subInTarget)).toBe(false);

    const base = mkdtempSync(join(tmpdir(), 'shinuan-rive-pack-b01-'));
    const link = join(base, 'link-into-repo');
    const chained = join(base, 'nested-dir');
    const chainedLink = join(chained, 'inner-link');
    // Windows 未開啟開發人員模式時 'dir' symlink 需系統管理員權限（EPERM），改用 junction。
    let linkType: 'dir' | 'junction' | null = null;
    const linkErrors: string[] = [];
    for (const type of ['dir', 'junction'] as const) {
      try {
        symlinkSync(target, link, type);
        linkType = type;
        break;
      } catch (e) {
        linkErrors.push(`${type}: ${(e as NodeJS.ErrnoException).code ?? String(e)}`);
      }
    }
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      if (linkType === null) {
        // 明確 skip（不得假通過）：本機無法建立任何目錄連結
        ctx.skip(`無法建立 symlink／junction：${linkErrors.join('; ')}`);
        return;
      }
      expect(lstatSync(link).isSymbolicLink()).toBe(true);
      // 詞法上位於 Repo 外（舊實作 resolve()+relative() 會判定為 Repo 外）
      const lexicalRel = relative(REPO_ROOT, link);
      expect(lexicalRel.startsWith('..') || isAbsolute(lexicalRel)).toBe(true);
      expect(canonicalizePath(link)).toBe(canonicalizePath(target));

      // 1. 既存輸出目錄＝連結本身
      expect(isInsideRepo(link)).toBe(true);
      expect(runRivePackCli(['--', link])).toBe(2);
      expect(existsSync(planFileInTarget)).toBe(false);

      // 2. 尚不存在之輸出目錄（最近既存父目錄為連結）
      const notYet = join(link, '__b01_should_not_exist__', 'deeper');
      expect(isInsideRepo(notYet)).toBe(true);
      expect(runRivePackCli([notYet])).toBe(2);
      expect(existsSync(subInTarget)).toBe(false);

      // 3. 經連結後含 `..` 段落仍落於 Repo 內
      const viaDotDot = `${link}${sep}src${sep}..${sep}__b01_should_not_exist__`;
      expect(isInsideRepo(viaDotDot)).toBe(true);
      expect(runRivePackCli([viaDotDot])).toBe(2);
      expect(existsSync(subInTarget)).toBe(false);

      // 4. 連結位於多層 Repo 外目錄之下（中間段為一般目錄）
      mkdirSync(chained);
      symlinkSync(target, chainedLink, linkType);
      expect(isInsideRepo(join(chainedLink, 'x', 'y'))).toBe(true);
      expect(runRivePackCli([join(chainedLink, 'x', 'y')])).toBe(2);
      expect(existsSync(join(target, 'x'))).toBe(false);

      // 對照：同一暫存區內之一般 Repo 外目錄仍可寫入
      const plain = join(base, 'plain-out');
      expect(isInsideRepo(plain)).toBe(false);
      expect(runRivePackCli([plain])).toBe(0);
      expect(existsSync(join(plain, RIVE_IMPORT_PLAN_FILE_NAME))).toBe(true);
    } finally {
      log.mockRestore();
      err.mockRestore();
      // 先移除連結本身（不跟隨、不刪除 Repo 內目標），再清除暫存目錄
      for (const l of [chainedLink, link]) {
        if (lstatOrNull(l)?.isSymbolicLink()) unlinkSync(l);
        expect(lstatOrNull(l)).toBeNull();
      }
      rmSync(base, { recursive: true, force: true });
      expect(existsSync(base)).toBe(false);
      // Repo 內目標完好且未被寫入
      expect(existsSync(join(target, 'src', 'index.ts'))).toBe(true);
      expect(existsSync(planFileInTarget)).toBe(false);
      expect(existsSync(subInTarget)).toBe(false);
    }
  });

  // -------------------------------------------------------------------------
  // B-01 R3：懸空連結與連結解析深度上限（ChatGPT R2 #issuecomment-7370860533）
  // Repo 內懸空目標僅為「路徑字串」，測試全程不在 Repo 內建立任何檔案或目錄；
  // 連結一律建立於系統暫存目錄，測試結束後只移除連結本身並清除暫存目錄。
  // -------------------------------------------------------------------------

  /** Repo 內尚不存在之懸空目標（頂層目錄名唯一，便於斷言未被建立）。 */
  const DANGLING_IN_REPO_TOP = '__b01_r3_dangling_target__';
  const danglingInRepo = join(REPO_ROOT, DANGLING_IN_REPO_TOP, 'missing-out');
  // test-results 由其他並行的測試檔建立，不在比對範圍。
  const repoTopSnapshot = (): string[] => readdirSync(REPO_ROOT).filter((n) => n !== 'test-results').sort();
  const bridgeSnapshot = (): string[] => readdirSync(join(REPO_ROOT, 'packages', 'cat-rive-bridge')).sort();

  it('B-01 R3 情境 1：懸空連結指向 Repo 內尚不存在目標（連結本身與其下不存在子路徑）→ canonical 落於 Repo 內、CLI 退出碼 2 拒寫、Repo 零寫入', () => {
    expect(existsSync(join(REPO_ROOT, DANGLING_IN_REPO_TOP))).toBe(false);
    const topBefore = repoTopSnapshot();
    const bridgeBefore = bridgeSnapshot();
    const base = mkdtempSync(join(tmpdir(), 'shinuan-rive-pack-b01r3-in-'));
    const link = join(base, 'dangling-into-repo');
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const linkType = makeDirLink(danglingInRepo, link);
      expect(['dir', 'junction']).toContain(linkType);
      // 連結存在（lstat）但為懸空（目標不存在）
      expect(lstatSync(link).isSymbolicLink()).toBe(true);
      expect(existsSync(link)).toBe(false);
      expect(resolve(readlinkSync(link))).toBe(resolve(danglingInRepo));
      // 詞法上位於 Repo 外
      const lexicalRel = relative(REPO_ROOT, link);
      expect(lexicalRel.startsWith('..') || isAbsolute(lexicalRel)).toBe(true);

      const expectedCanonical = join(canonicalizePath(REPO_ROOT), DANGLING_IN_REPO_TOP, 'missing-out');
      // (a) 連結本身
      expect(canonicalizePath(link)).toBe(expectedCanonical);
      expect(isInsideRepo(link)).toBe(true);
      err.mockClear();
      expect(runRivePackCli(['--', link])).toBe(2);
      expect(err).toHaveBeenCalledTimes(1);
      expect(String(err.mock.calls[0]?.[0])).toContain('拒絕寫入 Repo 內目錄');
      expect(existsSync(join(REPO_ROOT, DANGLING_IN_REPO_TOP))).toBe(false);

      // (b) 連結下尚不存在之子路徑
      const sub = join(link, 'sub', 'deeper');
      expect(canonicalizePath(sub)).toBe(join(expectedCanonical, 'sub', 'deeper'));
      expect(isInsideRepo(sub)).toBe(true);
      err.mockClear();
      expect(runRivePackCli([sub])).toBe(2);
      expect(err).toHaveBeenCalledTimes(1);
      expect(String(err.mock.calls[0]?.[0])).toContain('拒絕寫入 Repo 內目錄');
      expect(existsSync(join(REPO_ROOT, DANGLING_IN_REPO_TOP))).toBe(false);

      // 連結仍為懸空（CLI 未建立目標）；全程無「已寫入」
      expect(existsSync(link)).toBe(false);
      expect(log.mock.calls.some((c) => String(c[0]).startsWith('已寫入'))).toBe(false);
    } finally {
      log.mockRestore();
      err.mockRestore();
      unlinkLinks([link]);
      rmSync(base, { recursive: true, force: true });
      expect(existsSync(base)).toBe(false);
      expect(existsSync(join(REPO_ROOT, DANGLING_IN_REPO_TOP))).toBe(false);
      expect(repoTopSnapshot()).toEqual(topBefore);
      expect(bridgeSnapshot()).toEqual(bridgeBefore);
    }
  });

  it('B-01 R3 情境 2：懸空連結指向 Repo 外尚不存在目標 → canonical 為 Repo 外實體路徑、CLI 退出碼 0 安全寫入該目標、Repo 零寫入', () => {
    const topBefore = repoTopSnapshot();
    const bridgeBefore = bridgeSnapshot();
    const base = mkdtempSync(join(tmpdir(), 'shinuan-rive-pack-b01r3-out-'));
    const realBase = realpathSync.native(base);
    const outTarget = join(base, 'outside-target', 'missing-out');
    const outTargetSub = join(base, 'outside-target-2', 'missing-out');
    const link = join(base, 'dangling-outside');
    const linkSub = join(base, 'dangling-outside-2');
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      makeDirLink(outTarget, link);
      makeDirLink(outTargetSub, linkSub);
      for (const l of [link, linkSub]) {
        expect(lstatSync(l).isSymbolicLink()).toBe(true);
        expect(existsSync(l)).toBe(false);
      }
      expect(existsSync(join(base, 'outside-target'))).toBe(false);
      expect(existsSync(join(base, 'outside-target-2'))).toBe(false);

      // (a) 連結本身：canonical = 暫存區實體路徑 + 尚不存在之目標段
      const expected = join(realBase, 'outside-target', 'missing-out');
      expect(canonicalizePath(link)).toBe(expected);
      expect(isInsideRepo(link)).toBe(false);
      err.mockClear();
      expect(runRivePackCli(['--', link])).toBe(0);
      expect(err).not.toHaveBeenCalled();
      // 寫入已驗證之 canonical 目標；內容與計畫序列化逐位元組相同；連結因目標建立而不再懸空
      expect(readFileSync(join(outTarget, RIVE_IMPORT_PLAN_FILE_NAME), 'utf8')).toBe(serializeRiveImportPlan(plan));
      expect(existsSync(link)).toBe(true);
      expect(readFileSync(join(link, RIVE_IMPORT_PLAN_FILE_NAME), 'utf8')).toBe(serializeRiveImportPlan(plan));
      expect(log.mock.calls.some((c) => String(c[0]) === `已寫入：${join(expected, RIVE_IMPORT_PLAN_FILE_NAME)}`)).toBe(
        true,
      );

      // (b) 另一懸空連結下尚不存在之子路徑
      const sub = join(linkSub, 'a', 'b');
      const expectedSub = join(realBase, 'outside-target-2', 'missing-out', 'a', 'b');
      expect(canonicalizePath(sub)).toBe(expectedSub);
      expect(isInsideRepo(sub)).toBe(false);
      err.mockClear();
      expect(runRivePackCli([sub])).toBe(0);
      expect(err).not.toHaveBeenCalled();
      expect(readFileSync(join(outTargetSub, 'a', 'b', RIVE_IMPORT_PLAN_FILE_NAME), 'utf8')).toBe(
        serializeRiveImportPlan(plan),
      );
    } finally {
      log.mockRestore();
      err.mockRestore();
      unlinkLinks([link, linkSub]);
      rmSync(base, { recursive: true, force: true });
      expect(existsSync(base)).toBe(false);
      expect(repoTopSnapshot()).toEqual(topBefore);
      expect(bridgeSnapshot()).toEqual(bridgeBefore);
    }
  });

  it(`B-01 R3 情境 3：懸空連結鏈超過 MAX_LINK_DEPTH（${MAX_LINK_DEPTH}）與循環連結（A → B → A）→ 解析安全終止、CLI 退出碼 3 拒寫、零寫入`, () => {
    expect(MAX_LINK_DEPTH).toBe(40);
    expect(existsSync(join(REPO_ROOT, DANGLING_IN_REPO_TOP))).toBe(false);
    const topBefore = repoTopSnapshot();
    const bridgeBefore = bridgeSnapshot();
    const base = mkdtempSync(join(tmpdir(), 'shinuan-rive-pack-b01r3-depth-'));
    const links: string[] = [];
    const log = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const expectRefusedUnresolvable = (p: string): void => {
      err.mockClear();
      expect(runRivePackCli(['--', p])).toBe(3);
      expect(err).toHaveBeenCalledTimes(1);
      expect(String(err.mock.calls[0]?.[0])).toContain('拒絕寫入無法安全解析之輸出路徑');
    };
    try {
      // (a) 懸空連結鏈：chain[i] → chain[i+1]，末端 → Repo 內尚不存在目標；共 MAX_LINK_DEPTH + 1 層
      const chainLen = MAX_LINK_DEPTH + 1;
      const chain = Array.from({ length: chainLen }, (_, i) => join(base, `chain-${String(i).padStart(2, '0')}`));
      for (let i = chainLen - 1; i >= 0; i--) {
        makeDirLink(i === chainLen - 1 ? danglingInRepo : chain[i + 1]!, chain[i]!);
        links.push(chain[i]!);
      }
      for (const l of chain) {
        expect(lstatSync(l).isSymbolicLink()).toBe(true);
        expect(existsSync(l)).toBe(false);
      }
      // 邊界對照：恰 MAX_LINK_DEPTH 層（自 chain[1] 起）仍可解析並落於 Repo 內 → 退出碼 2
      const expectedInRepo = join(canonicalizePath(REPO_ROOT), DANGLING_IN_REPO_TOP, 'missing-out');
      expect(canonicalizePath(chain[1]!)).toBe(expectedInRepo);
      err.mockClear();
      expect(runRivePackCli([chain[1]!])).toBe(2);
      expect(String(err.mock.calls[0]?.[0])).toContain('拒絕寫入 Repo 內目錄');
      // 超過上限（MAX_LINK_DEPTH + 1 層）：解析明確拋錯終止（不無窮遞迴），CLI 以退出碼 3 拒寫
      expect(() => canonicalizePath(chain[0]!)).toThrow();
      expect(() => isInsideRepo(chain[0]!)).toThrow();
      expectRefusedUnresolvable(chain[0]!);
      expectRefusedUnresolvable(join(chain[0]!, 'sub', 'deeper'));
      expect(existsSync(join(REPO_ROOT, DANGLING_IN_REPO_TOP))).toBe(false);

      // (b) 超深鏈末端指向 Repo 外尚不存在目標亦 fail-closed：拒寫且不建立該目標
      const outsideTarget = join(base, 'outside-never-created');
      const outChain = Array.from({ length: chainLen }, (_, i) => join(base, `ochain-${String(i).padStart(2, '0')}`));
      for (let i = chainLen - 1; i >= 0; i--) {
        makeDirLink(i === chainLen - 1 ? outsideTarget : outChain[i + 1]!, outChain[i]!);
        links.push(outChain[i]!);
      }
      expect(() => canonicalizePath(outChain[0]!)).toThrow();
      expectRefusedUnresolvable(outChain[0]!);
      expect(existsSync(outsideTarget)).toBe(false);

      // (c) 循環連結 A → B → A
      const a = join(base, 'cycle-A');
      const b = join(base, 'cycle-B');
      makeDirLink(b, a);
      makeDirLink(a, b);
      links.push(a, b);
      expect(resolve(readlinkSync(a))).toBe(resolve(b));
      expect(resolve(readlinkSync(b))).toBe(resolve(a));
      expect(() => canonicalizePath(a)).toThrow();
      expect(() => canonicalizePath(join(b, 'x'))).toThrow();
      expectRefusedUnresolvable(a);
      expectRefusedUnresolvable(join(a, 'sub', 'deeper'));
      expectRefusedUnresolvable(b);

      // 暫存區內除測試建立之連結外未新增任何項目；全程無「已寫入」
      const expectedEntries = links.map((l) => relative(base, l)).sort();
      expect(readdirSync(base).sort()).toEqual(expectedEntries);
      expect(log.mock.calls.some((c) => String(c[0]).startsWith('已寫入'))).toBe(false);
    } finally {
      log.mockRestore();
      err.mockRestore();
      unlinkLinks(links);
      rmSync(base, { recursive: true, force: true });
      expect(existsSync(base)).toBe(false);
      expect(existsSync(join(REPO_ROOT, DANGLING_IN_REPO_TOP))).toBe(false);
      expect(repoTopSnapshot()).toEqual(topBefore);
      expect(bridgeSnapshot()).toEqual(bridgeBefore);
    }
  });
});

// ---------------------------------------------------------------------------
// SHINUAN-B2-01c D4-P3 實測常數回寫保護
// ---------------------------------------------------------------------------

describe('SHINUAN-B2-01c D4-P3 實測視差與眼皮開合常數', () => {
  const rml = readFileSync(join(REPO_ROOT, 'assets', 'rive', 'shinuan-cat-rml', 'scene.rml'), 'utf8');
  const m = /D4-P3 實測值[^{]*(\{.*\})\s*-->/.exec(rml);
  it('scene.rml 含可解析之 D4-P3 實測值註記', () => {
    expect(m, 'scene.rml 缺少 "D4-P3 實測值 ... {JSON} -->" 註記').not.toBeNull();
  });
  const measured = JSON.parse(m?.[1] ?? '{"TURN":{},"EYELID_OPEN":{}}') as {
    TURN: Record<string, number>;
    EYELID_OPEN: Record<string, number>;
  };

  it('TURN_REFERENCE_AMPLITUDES 精確回寫定案值', () => {
    expect({ ...TURN_REFERENCE_AMPLITUDES }).toEqual({
      rootForeshorten: 0,
      pelvisForeshorten: 0.03,
      torsoForeshorten: 0.04,
      headForeshorten: 0.06,
      eyeOffsetPx: 16,
      noseMouthOffsetPx: 24,
      earOffsetPx: 8,
      earTiltDeg: 4,
      tailOrbitPx: 60,
    });
    expect(TURN_REFERENCE_AMPLITUDES.noseMouthOffsetPx).toBeGreaterThan(TURN_REFERENCE_AMPLITUDES.eyeOffsetPx);
    expect(TURN_REFERENCE_AMPLITUDES.tailOrbitPx).toBeLessThan(RIVE_ARTBOARD_SIZE.width / 2);
  });

  it('EYELID_REFERENCE_OPENNESS 精確回寫定案值（happy_squint = 0、sleep_closed = 0）', () => {
    expect({ ...EYELID_REFERENCE_OPENNESS }).toEqual({
      neutral: 1,
      happy_squint: 0,
      sleep_closed: 0,
      angry_brow: 0.7,
      sad_droopy: 0.6,
      sleepy_half: 0.35,
    });
    expect(computeEyelidClipState(EYELID_EXPR_INDEX_MAP.happy_squint, 0).left.clipScaleY).toBe(0);
    expect(computeEyelidClipState(EYELID_EXPR_INDEX_MAP.sleep_closed, 0).left.clipScaleY).toBe(0);
  });

  it('與 assets/rive/shinuan-cat-rml/scene.rml 實測值一致', () => {
    expect(TURN_REFERENCE_AMPLITUDES.eyeOffsetPx).toBe(measured.TURN.eyeOffsetPx);
    expect(TURN_REFERENCE_AMPLITUDES.noseMouthOffsetPx).toBe(measured.TURN.eyeOffsetPx! + measured.TURN.noseMouthExtraPx!);
    expect(TURN_REFERENCE_AMPLITUDES.earOffsetPx).toBe(measured.TURN.earOffsetPx);
    expect(TURN_REFERENCE_AMPLITUDES.tailOrbitPx).toBe(measured.TURN.tailOrbitPx);
    expect({ ...EYELID_REFERENCE_OPENNESS }).toEqual(measured.EYELID_OPEN);
  });

  it('新幅度下位移於 turnDir = ±1 之端點值與邊界成立', () => {
    const p = computeTurn25DParallax(1);
    const n = computeTurn25DParallax(-1);
    expect(p.eyeOffsetX).toBe(16);
    expect(p.noseMouthOffsetX).toBe(24);
    expect(n.eyeOffsetX).toBe(-16);
    expect(p.tailAnchorX).toBeCloseTo(STAGE_ANCHORS.tail_root.x - 60, 9);
    expect(p.tailAnchorX).toBeGreaterThan(0);
    expect(n.noseMouthOffsetX).toBe(-24);
    expect(n.tailAnchorX).toBeCloseTo(STAGE_ANCHORS.tail_root.x + 60, 9);
    expect(n.tailAnchorX).toBeLessThan(RIVE_ARTBOARD_SIZE.width);
    expect(p.earOffsetX).toBe(-8);
    expect(n.earOffsetX).toBe(8);
    expect(p.earOffsetX).toBe(-n.earOffsetX);
    expect(Math.abs(p.earOffsetX)).toBe(TURN_REFERENCE_AMPLITUDES.earOffsetPx);
  });
});

// ---------------------------------------------------------------------------
// SHINUAN-BUG-RIVE-BRIDGE-ACCESSOR（Issue #154）：D-03 accessor 單次安全讀取、D-04 manifest own-data 快照
// ---------------------------------------------------------------------------

describe('D-03 mapViewModelToRiveInputs accessor 單次安全讀取與確定性回退', () => {
  const boom = (name: string) => () => {
    throw new Error(name);
  };

  /** 建立「每次讀取計數」的物件；`values` 為各鍵第 n 次讀取之回傳（超出取最後一個）。 */
  function counted(values: Record<string, unknown[]>, thrower: readonly string[] = []) {
    const reads: Record<string, number> = {};
    const o: Record<string, unknown> = {};
    for (const key of [...Object.keys(values), ...thrower]) {
      reads[key] = 0;
      Object.defineProperty(o, key, {
        enumerable: true,
        get() {
          reads[key]! += 1;
          if (thrower.includes(key)) throw new Error(`accessor-${key}`);
          const seq = values[key]!;
          return seq[Math.min(reads[key]! - 1, seq.length - 1)];
        },
      });
    }
    return { o, reads };
  }

  it('探針情境：animationId 變異 getter 與 display.isSleeping 拋錯，不拋例外且每屬性僅讀 1 次', () => {
    const behavior = counted({ animationId: ['idle', 'sleep'], tailState: ['curled_high', 'neutral'], iconIds: [['health_critical']] });
    const display = counted({ isHealthCritical: [false, true] }, ['isSleeping']);
    const vm = { behavior: behavior.o, display: display.o } as unknown as PetViewModel;
    let s!: ReturnType<typeof mapViewModelToRiveInputs>;
    expect(() => {
      s = mapViewModelToRiveInputs(vm);
    }).not.toThrow();
    expect(s.coreAnimIndex).toBe(CORE_ANIM_INDEX_MAP.idle);
    expect(s.isSleeping).toBe(false);
    expect(s.isHealthCritical).toBe(false);
    expect(s.tailStateIndex).toBe(0);
    expect(s.diagnostics.tailStateFallback?.received).toBe('curled_high');
    expect(s.showStatusBubble).toBe(true);
    expect(behavior.reads).toEqual({ animationId: 1, tailState: 1, iconIds: 1 });
    expect(display.reads).toEqual({ isHealthCritical: 1, isSleeping: 1 });
  });

  it('viewModel／behavior／display／local 為 null、非物件或 getter 拋錯時回退預設且不拋例外', () => {
    const throwingVm = {
      get behavior() {
        throw new Error('b');
      },
      get display() {
        throw new Error('d');
      },
    };
    const bads: unknown[] = [null, undefined, 42, 'x', true, throwingVm, new Proxy({}, { get: boom('proxy') })];
    for (const bad of bads) {
      let s!: ReturnType<typeof mapViewModelToRiveInputs>;
      expect(() => {
        s = mapViewModelToRiveInputs(bad as PetViewModel, bad as LocalInteractionInput);
      }).not.toThrow();
      expect(toCatMainSMInputs(s)).toEqual({
        coreAnimIndex: 0,
        isSleeping: false,
        isHealthCritical: false,
        tailStateIndex: 0,
        eyelidExprIndex: 0,
        mouthExprIndex: 0,
        blinkTrigger: false,
        lookX: 0,
        lookY: 0,
        turnDir: 0,
        petTilt: 0,
        localMotionIndex: 0,
        bodyShapeIndex: 0,
        sideWalkSpeed: 1,
      });
      expect(s.diagnostics.coreAnimFallback?.reason).toBe('unknown_animation_id');
      expect(s.diagnostics.tailStateFallback?.reason).toBe('unknown_value');
      expect(s.showStatusBubble).toBe(false);
      expect(s.visibleIconIds).toEqual([]);
      expect(Object.isFrozen(s.visibleIconIds)).toBe(true);
    }
    const vmNullParts = { behavior: null, display: 7 } as unknown as PetViewModel;
    expect(() => mapViewModelToRiveInputs(vmNullParts)).not.toThrow();
    expect(mapViewModelToRiveInputs(vmNullParts).coreAnimIndex).toBe(0);
  });

  it('各欄位 throwing getter 逐一隔離：僅該欄位回退，其餘欄位照常，且各 getter 僅讀 1 次', () => {
    const behavior = counted({ tailState: ['fast_whip'], iconIds: [['fish']] }, ['animationId']);
    const display = counted({ isSleeping: [true] }, ['isHealthCritical']);
    const local = counted({ lookX: [0.5], lookY: [-0.5], turnDir: [1], blinkRequested: [true] }, ['petTilt', 'localMotionIndex']);
    const vm = { behavior: behavior.o, display: display.o } as unknown as PetViewModel;
    const s = mapViewModelToRiveInputs(vm, local.o as LocalInteractionInput);
    expect(s.coreAnimIndex).toBe(0);
    expect(s.diagnostics.coreAnimFallback?.reason).toBe('unknown_animation_id');
    expect(s.tailStateIndex).toBe(TAIL_STATE_INDEX_MAP.fast_whip);
    expect(s.isSleeping).toBe(true);
    expect(s.isHealthCritical).toBe(false);
    expect(s.lookX).toBe(0.5);
    expect(s.lookY).toBe(-0.5);
    expect(s.turnDir).toBe(1);
    expect(s.petTilt).toBe(0);
    expect(s.localMotionIndex).toBe(0);
    expect(s.blinkTrigger).toBe(false);
    expect(s.diagnostics.blinkSuppressedBySleep).toBe(true);
    for (const r of [behavior.reads, display.reads, local.reads]) for (const n of Object.values(r)) expect(n).toBe(1);
    expect(s.visibleIconIds).toEqual(['fish']);
  });

  it('tailState／變異 getter 僅取首次讀取值；local 布林與數值欄位 throwing 時回退 false／0', () => {
    const display = counted({ isSleeping: [false, true], isHealthCritical: [true, false] });
    const local = counted({ lookX: [1, -1], blinkRequested: [true, false], localMotionIndex: [3, 0] });
    const behavior2 = counted({ animationId: ['eat', 'sleep'], iconIds: [[]] }, ['tailState']);
    const s = mapViewModelToRiveInputs({ behavior: behavior2.o, display: display.o } as unknown as PetViewModel, local.o);
    expect(s.coreAnimIndex).toBe(CORE_ANIM_INDEX_MAP.eat);
    expect(s.tailStateIndex).toBe(0);
    expect(s.diagnostics.tailStateFallback?.reason).toBe('unknown_value');
    expect(s.isSleeping).toBe(false);
    expect(s.isHealthCritical).toBe(true);
    expect(s.lookX).toBe(1);
    expect(s.blinkTrigger).toBe(true);
    expect(s.localMotionIndex).toBe(3);
    for (const r of [behavior2.reads, display.reads, local.reads]) for (const n of Object.values(r)) expect(n).toBe(1);
  });

  it('iconIds：合法陣列維持同一參照；getter 拋錯、非陣列、length 拋錯皆回退凍結空陣列且隱藏氣泡', () => {
    const icons: IconId[] = ['fish'];
    const ok = mapViewModelToRiveInputs({ behavior: { iconIds: icons }, display: {} } as unknown as PetViewModel);
    expect(ok.visibleIconIds).toBe(icons);
    expect(ok.showStatusBubble).toBe(true);

    const emptyIcons: IconId[] = [];
    const empty = mapViewModelToRiveInputs({ behavior: { iconIds: emptyIcons }, display: {} } as unknown as PetViewModel);
    expect(empty.visibleIconIds).toBe(emptyIcons);
    expect(empty.showStatusBubble).toBe(false);

    const lengthThrows = new Proxy([], { get: boom('length') });
    const getterThrows = { get iconIds() { throw new Error('iconIds'); } };
    const cases: unknown[] = [getterThrows, { iconIds: 'fish' }, { iconIds: { length: 3 } }, { iconIds: null }, { iconIds: lengthThrows }];
    for (const behavior of cases) {
      let s!: ReturnType<typeof mapViewModelToRiveInputs>;
      expect(() => {
        s = mapViewModelToRiveInputs({ behavior, display: {} } as unknown as PetViewModel);
      }).not.toThrow();
      expect(s.visibleIconIds).toEqual([]);
      expect(Object.isFrozen(s.visibleIconIds)).toBe(true);
      expect(s.showStatusBubble).toBe(false);
    }

    // iconIds.length 變異 getter：僅讀 1 次
    let lengthReads = 0;
    const spyArr = new Proxy(['fish'] as IconId[], {
      get(t, p, r) {
        if (p === 'length') lengthReads += 1;
        return Reflect.get(t, p, r);
      },
    });
    const sp = mapViewModelToRiveInputs({ behavior: { iconIds: spyArr }, display: {} } as unknown as PetViewModel);
    expect(sp.visibleIconIds).toBe(spyArr);
    expect(lengthReads).toBe(1);
  });
});

describe('D-04 parseManifest／buildRiveImportPlan 單次 own-data 快照與 fail-closed', () => {
  const validAsset = () => ({
    id: 'head__a',
    file: 'head.png',
    sha256: 'abc',
    width: 1024,
    height: 1024,
    part: 'head',
    variant: 'a',
    layer: 'base',
    contentBBox: { x: 1, y: 2, width: 3, height: 4 },
    targetAnchor: { name: 'neck', x: 512, y: 520, basis: 'b', placement: 'in_place' },
  });

  it('探針情境：assets getter 首次回 []、之後回資產，只讀 1 次，不產生快照分裂', () => {
    let assetReads = 0;
    const manifest = {
      get assets() {
        assetReads += 1;
        return assetReads === 1 ? [] : [{ id: 'x', file: 'x.png', part: 'head' }];
      },
      anchors: {},
    };
    let plan!: ReturnType<typeof buildRiveImportPlan>;
    expect(() => {
      plan = buildRiveImportPlan(manifest);
    }).not.toThrow();
    expect(assetReads).toBe(1);
    expect(plan.errors).toEqual([]);
    expect(plan.referenceAssets.length + plan.dynamicSlots.flatMap((s) => s.files).length).toBe(0);
    expect(plan.complete).toBe(false);
  });

  it('頂層與 anchors／assets 容器欄位皆單次讀取', () => {
    const reads: Record<string, number> = {};
    const mk = (key: string, v: unknown) => ({
      configurable: true,
      enumerable: true,
      get() {
        reads[key] = (reads[key] ?? 0) + 1;
        return reads[key] === 1 ? v : undefined;
      },
    });
    const manifest = {};
    Object.defineProperties(manifest, {
      schemaVersion: mk('schemaVersion', 'v1'),
      task: mk('task', 'T'),
      pipelineVersion: mk('pipelineVersion', 'P'),
      anchors: mk('anchors', { neck: { x: 512, y: 520 } }),
      assets: mk('assets', [validAsset()]),
    });
    const { manifest: m, errors } = parseManifest(manifest);
    expect(errors).toEqual([]);
    expect(reads).toEqual({ schemaVersion: 1, task: 1, pipelineVersion: 1, anchors: 1, assets: 1 });
    expect(m.schemaVersion).toBe('v1');
    expect(m.task).toBe('T');
    expect(m.pipelineVersion).toBe('P');
    expect(m.anchors).toEqual({ neck: { x: 512, y: 520 } });
    expect(m.assets).toHaveLength(1);
  });

  it('anchor 點位與資產巢狀欄位（contentBBox、targetAnchor、mirror、placement）皆單次讀取並為 own-data 快照', () => {
    const reads: Record<string, number> = {};
    const once = <T>(key: string, v: T, after: unknown) => ({
      configurable: true,
      enumerable: true,
      get() {
        reads[key] = (reads[key] ?? 0) + 1;
        return reads[key] === 1 ? v : after;
      },
    });
    const anchorObj = {};
    Object.defineProperties(anchorObj, { x: once('anchor.x', 10, 'bad'), y: once('anchor.y', 20, 'bad') });
    const bbox = {};
    Object.defineProperties(bbox, {
      x: once('bbox.x', 1, 'bad'),
      y: once('bbox.y', 2, 'bad'),
      width: once('bbox.width', 3, 'bad'),
      height: once('bbox.height', 4, 'bad'),
    });
    const mirror = {};
    Object.defineProperties(mirror, { name: once('mirror.name', 'eye_center_R', 0), x: once('mirror.x', 606, 0), y: once('mirror.y', 395, 0) });
    const ta = {};
    Object.defineProperties(ta, {
      name: once('ta.name', 'eye_center_L', 0),
      x: once('ta.x', 418, 'bad'),
      y: once('ta.y', 395, 'bad'),
      placement: once('ta.placement', 'closeup', 'bad'),
      mirror: once('ta.mirror', mirror, null),
    });
    const placement = {};
    Object.defineProperties(placement, { rule: once('pl.rule', 'r', 'bad'), offset: once('pl.offset', { dx: 1, dy: 2 }, null) });
    const asset = { ...validAsset() };
    Object.defineProperties(asset, {
      contentBBox: once('asset.contentBBox', bbox, null),
      targetAnchor: once('asset.targetAnchor', ta, null),
      placement: once('asset.placement', placement, null),
      id: once('asset.id', 'head__a', 'bad'),
    });
    const { manifest, errors } = parseManifest({ anchors: { p: anchorObj }, assets: [asset] });
    expect(errors).toEqual([]);
    for (const [k, n] of Object.entries(reads)) expect(n, k).toBe(1);
    expect(manifest.anchors).toEqual({ p: { x: 10, y: 20 } });
    const a = manifest.assets[0]!;
    expect(a.id).toBe('head__a');
    expect(a.contentBBox).toEqual({ x: 1, y: 2, width: 3, height: 4 });
    expect(a.targetAnchor).toEqual({
      name: 'eye_center_L',
      x: 418,
      y: 395,
      placement: 'closeup',
      mirror: { name: 'eye_center_R', x: 606, y: 395 },
    });
    expect(a.placement).toEqual({ rule: 'r', offset: { dx: 1, dy: 2 } });
    // 快照不含原始 getter：所有巢狀物件之屬性皆為資料屬性
    for (const o of [a, a.contentBBox, a.targetAnchor, a.targetAnchor.mirror, a.placement, manifest.anchors.p]) {
      for (const d of Object.values(Object.getOwnPropertyDescriptors(o!))) expect('get' in d).toBe(false);
    }
    expect(a.targetAnchor).not.toBe(ta);
    expect(a.contentBBox).not.toBe(bbox);

    // 建構計畫後再度存取原物件不影響結果（快照獨立）
    Object.defineProperty(ta, 'name', { value: 'mutated', configurable: true });
    expect(a.targetAnchor.name).toBe('eye_center_L');
  });

  it('buildRiveImportPlan 全程僅消費快照：真實 manifest 之計畫與原始資料各屬性僅讀 1 次仍 complete', () => {
    const real = JSON.parse(JSON.stringify(readCatManifest(ASSET_DIR))) as { assets: Array<Record<string, unknown>> };
    let reads = 0;
    const wrapAsset = (a: Record<string, unknown>) => {
      const w: Record<string, unknown> = {};
      for (const k of Object.keys(a)) {
        let n = 0;
        Object.defineProperty(w, k, {
          enumerable: true,
          get() {
            n += 1;
            reads += 1;
            if (n > 1) throw new Error(`reread-${k}`);
            return a[k];
          },
        });
      }
      return w;
    };
    const wrapped = { ...real, assets: real.assets.map(wrapAsset) };
    const plan = buildRiveImportPlan(wrapped);
    expect(reads).toBeGreaterThan(0);
    expect(plan.errors).toEqual([]);
    expect(plan.complete).toBe(true);
    expect(serializeRiveImportPlan(plan)).toBe(serializeRiveImportPlan(buildRiveImportPlan(real)));
  });

  it('throwing getter（頂層、anchors、assets、元素、巢狀欄位）捕獲並記入 errors[]，complete === false 且不拋例外', () => {
    const t = (name: string) => ({ configurable: true, enumerable: true, get: () => { throw new Error(name); } });
    const asset = (key: string, nested?: 'bbox' | 'ta' | 'mirror' | 'placement') => {
      const a: Record<string, unknown> = validAsset();
      if (nested === 'bbox') a.contentBBox = Object.defineProperty({}, 'x', t('bbox-x'));
      else if (nested === 'ta') a.targetAnchor = Object.defineProperty({ name: 'neck', y: 1 }, 'x', t('ta-x'));
      else if (nested === 'mirror') a.targetAnchor = { name: 'n', x: 1, y: 2, mirror: Object.defineProperty({}, 'name', t('mirror-name')) };
      else if (nested === 'placement') a.placement = Object.defineProperty({}, 'rule', t('placement-rule'));
      else Object.defineProperty(a, key, t(`asset-${key}`));
      return a;
    };
    const base = (extra: Record<string, unknown>): Record<string, unknown> => ({ anchors: {}, assets: [], ...extra });
    const withGetter = (key: string) => Object.defineProperty(base({}), key, t(`top-${key}`));
    const cases: Array<[string, unknown, string]> = [
      ['schemaVersion', withGetter('schemaVersion'), 'top-schemaVersion'],
      ['task', withGetter('task'), 'top-task'],
      ['pipelineVersion', withGetter('pipelineVersion'), 'top-pipelineVersion'],
      ['anchors', withGetter('anchors'), 'top-anchors'],
      ['assets', withGetter('assets'), 'top-assets'],
      ['anchors.p', base({ anchors: Object.defineProperty({}, 'p', t('anchor-p')) }), 'anchor-p'],
      ['anchors.p.x', base({ anchors: { p: Object.defineProperty({ y: 1 }, 'x', t('anchor-x')) } }), 'anchor-x'],
      ['assets[0]', base({ assets: Object.defineProperty([1], '0', t('elem-0')) }), 'elem-0'],
      ['asset.id', base({ assets: [asset('id')] }), 'asset-id'],
      ['asset.sha256', base({ assets: [asset('sha256')] }), 'asset-sha256'],
      ['asset.contentBBox', base({ assets: [asset('contentBBox')] }), 'asset-contentBBox'],
      ['asset.targetAnchor', base({ assets: [asset('targetAnchor')] }), 'asset-targetAnchor'],
      ['asset.placement', base({ assets: [asset('placement')] }), 'asset-placement'],
      ['bbox.x', base({ assets: [asset('', 'bbox')] }), 'bbox-x'],
      ['ta.x', base({ assets: [asset('', 'ta')] }), 'ta-x'],
      ['mirror.name', base({ assets: [asset('', 'mirror')] }), 'mirror-name'],
      ['placement.rule', base({ assets: [asset('', 'placement')] }), 'placement-rule'],
      ['revoked proxy root', (() => { const r = Proxy.revocable({}, {}); r.revoke(); return r.proxy; })(), '不是 JSON 物件'],
    ];
    for (const [name, m, needle] of cases) {
      expect(() => parseManifest(m), name).not.toThrow();
      expect(() => buildRiveImportPlan(m), name).not.toThrow();
      const { errors } = parseManifest(m);
      expect(errors.length, name).toBeGreaterThan(0);
      expect(errors.some((e) => e.includes(needle)) || name === 'revoked proxy root', name).toBe(true);
      const plan = buildRiveImportPlan(m);
      expect(plan.complete, name).toBe(false);
      expect(plan.errors.length, name).toBeGreaterThan(0);
    }
  });

  it('例外物件本身的 message／toString 拋錯時亦不外溢', () => {
    const evilError = {
      get message(): string {
        throw new Error('message-boom');
      },
      toString() {
        throw new Error('toString-boom');
      },
    };
    const m = {
      anchors: {},
      assets: [],
      get task(): string {
        throw evilError;
      },
      get pipelineVersion(): string {
        throw Object.assign(new Error('x'), {
          get message(): string {
            throw new Error('inner');
          },
        });
      },
      get schemaVersion(): string {
        throw undefined;
      },
    };
    expect(() => parseManifest(m)).not.toThrow();
    const { errors } = parseManifest(m);
    expect(errors).toHaveLength(3);
    expect(buildRiveImportPlan(m).complete).toBe(false);
  });

  it('既有輸入行為不變：非物件 manifest 與缺漏結構之錯誤訊息', () => {
    expect(parseManifest(null).errors).toEqual(['manifest 不是 JSON 物件', 'manifest 缺少 anchors', 'manifest 缺少 assets 陣列']);
    expect(parseManifest({ anchors: {}, assets: [{ id: 'x' }] }).errors).toEqual(['manifest.assets[0] 結構不完整']);
  });
});
