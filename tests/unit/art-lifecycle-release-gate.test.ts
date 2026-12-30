import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { main as runArtCli } from '../../scripts/art-pipeline/cli.mjs';
import {
  ALLOWED_TRANSITIONS,
  computeDownstreamInvalidations,
  deriveAssetGovernance,
  evaluateEffectiveApproval,
  evaluateReleaseGate,
  isAllowedTransition,
  validateAssetLifecycleState,
  validateStateTransition,
} from '../../scripts/art-pipeline/lifecycle.mjs';
import { buildReverseImpactIndex, verifyAllAssets } from '../../scripts/art-pipeline/verify-all.mjs';

// PIT-023：重負載測試明定時限
const HEAVY_TIMEOUT = 120_000;

const REPO_ROOT = resolve(import.meta.dirname, '..', '..');

const SHA_A = 'a'.repeat(64);
const SHA_B = 'b'.repeat(64);
const SHA_RAW = 'd'.repeat(64);

function makeBaseAsset(overrides: Record<string, any> = {}): any {
  const base = {
    assetId: 'poses:body_torso__pose_test__fur_base',
    version: 1,
    status: 'processed',
    classification: 'formal',
    runtimeRef: {
      manifest: 'assets/cats/poses/manifest.json',
      keyField: 'file',
      key: 'body_torso__pose_test__fur_base.png',
    },
    output: {
      file: 'assets/cats/poses/body_torso__pose_test__fur_base.png',
      sha256: SHA_A,
    },
    source: {
      origin: 'outsourced',
      rawPath: { state: 'na', reason: 'test' },
      rawSha256: { state: 'na', reason: 'test' },
      rawStage: 'delivered',
      prompt: { state: 'na', reason: 'test' },
      generator: { state: 'na', reason: 'test' },
      references: { state: 'na', reason: 'test' },
      retouch: { state: 'na', reason: 'test' },
    },
    processing: [
      {
        stage: 'raw-to-output',
        tool: { name: 'art-pipeline', version: '1.0.0' },
        parameters: { state: 'na', reason: 'test' },
        linkage: { state: 'na', reason: 'test' },
      },
    ],
    dependsOn: { state: 'na', reason: '無上游依賴' },
    license: {
      status: 'verified',
      evidence: [
        {
          kind: 'contract',
          summary: '外包合約',
          ref: { type: 'repo-file', path: 'docs/architecture/ART-ASSET-LIFECYCLE.md' },
          recordedAt: '2026-12-18',
          capturedFrom: 'archived-copy',
        },
      ],
    },
    approvals: {
      qa: [
        {
          result: 'PASS',
          method: 'independent-qa',
          actor: 'Copilot',
          date: '2026-12-18',
          basis: [{ type: 'pr', number: 273 }],
          boundSha256: SHA_A,
          assetVersion: 1,
        },
      ],
      po: [
        {
          decision: 'approved',
          approver: 'PO',
          date: '2026-12-18',
          basis: [{ type: 'pr', number: 273 }],
          boundSha256: SHA_A,
          assetVersion: 1,
        },
      ],
    },
    history: { state: 'na', reason: 'v1 無歷史' },
  };
  return { ...base, ...overrides };
}

describe('ART-01 DEV-4｜生命週期狀態轉換規則（ART-01-21、22、23、24、71）', () => {
  it('應允許主線、退回、待用與淘汰之合法轉換邊', () => {
    expect(isAllowedTransition('raw', 'processed')).toBe(true);
    expect(isAllowedTransition('processed', 'qa')).toBe(true);
    expect(isAllowedTransition('qa', 'approved')).toBe(true);
    expect(isAllowedTransition('approved', 'production')).toBe(true);
    // 退回重提
    expect(isAllowedTransition('qa', 'processed')).toBe(true);
    expect(isAllowedTransition('qa', 'raw')).toBe(true);
    expect(isAllowedTransition('approved', 'processed')).toBe(true);
    expect(isAllowedTransition('production', 'approved')).toBe(true);
    expect(isAllowedTransition('production', 'processed')).toBe(true);
    // 待用與淘汰
    expect(isAllowedTransition('processed', 'reserved')).toBe(true);
    expect(isAllowedTransition('reserved', 'approved')).toBe(true);
    expect(isAllowedTransition('production', 'legacy')).toBe(true);
    expect(isAllowedTransition('legacy', 'processed')).toBe(true);
  });

  it('應擋下所有非法跳轉（驗收條件 1）', () => {
    const illegalPairs: Array<[string, string]> = [
      ['raw', 'qa'],
      ['raw', 'approved'],
      ['raw', 'production'],
      ['raw', 'reserved'],
      ['processed', 'approved'],
      ['processed', 'production'],
      ['qa', 'production'],
      ['reserved', 'production'],
      ['legacy', 'qa'],
      ['legacy', 'approved'],
      ['legacy', 'production'],
      ['unknown_state', 'processed'],
      ['processed', 'unknown_state'],
    ];
    for (const [from, to] of illegalPairs) {
      expect(isAllowedTransition(from, to), `${from} -> ${to} 必須被拒絕`).toBe(false);
    }

    // 完整物件層級轉換驗證：processed -> production 應失敗
    const prev = makeBaseAsset({ status: 'processed' });
    const next = makeBaseAsset({ status: 'production' });
    const res = validateStateTransition(prev, next);
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.includes('非法狀態跳轉'))).toBe(true);
    expect(ALLOWED_TRANSITIONS.processed).not.toContain('production');
  });

  it('raw -> processed 須具 output.sha256 與 processing 步驟紀錄（ART-01-71）', () => {
    const prev = makeBaseAsset({
      status: 'raw',
      processing: { state: 'na', reason: '尚未後製' },
    });
    const badNext = makeBaseAsset({
      status: 'processed',
      processing: { state: 'na', reason: '漏記步驟' },
    });
    const badRes = validateStateTransition(prev, badNext);
    expect(badRes.ok).toBe(false);
    expect(badRes.errors.some((e) => e.includes('processing[]'))).toBe(true);

    const goodNext = makeBaseAsset({ status: 'processed' });
    const goodRes = validateStateTransition(prev, goodNext);
    expect(goodRes.ok).toBe(true);
  });

  it('版本升級與替換回退須單調遞增且寫入 history，嚴禁版本倒退（ART-01-23、24）', () => {
    const v1 = makeBaseAsset({ status: 'approved', version: 1 });
    // 改檔但未升版
    const badNoBump = makeBaseAsset({
      status: 'processed',
      version: 1,
      output: { file: v1.output.file, sha256: SHA_B },
    });
    expect(validateStateTransition(v1, badNoBump).ok).toBe(false);

    // 合法升級至 v2（退回 processed 重審）
    const v2 = makeBaseAsset({
      status: 'processed',
      version: 2,
      output: { file: v1.output.file, sha256: SHA_B },
      history: [
        {
          version: 1,
          sha256: SHA_A,
          retiredAt: '2026-12-18',
          reason: '重繪修正',
          basis: [{ type: 'pr', number: 273 }],
        },
      ],
    });
    const upRes = validateStateTransition(v1, v2);
    expect(upRes.ok).toBe(true);
    expect(upRes.approvalInvalidated).toBe(true);

    // 嘗試回退並倒退版本號 v2 -> v1：必須拒絕
    const badRollback = makeBaseAsset({
      status: 'processed',
      version: 1,
      output: { file: v1.output.file, sha256: SHA_A },
    });
    const rbBadRes = validateStateTransition(v2, badRollback);
    expect(rbBadRes.ok).toBe(false);
    expect(rbBadRes.errors.some((e) => e.includes('version 不得倒退'))).toBe(true);

    // 合法回退至 v1 內容：版本遞增為 v3 並把 v2 記進 history
    const v3Rollback = makeBaseAsset({
      status: 'processed',
      version: 3,
      output: { file: v1.output.file, sha256: SHA_A },
      history: [
        ...v2.history,
        {
          version: 2,
          sha256: SHA_B,
          retiredAt: '2026-12-18',
          reason: '回退至 v1 位元組',
          basis: [{ type: 'pr', number: 273 }],
        },
      ],
    });
    expect(validateStateTransition(v2, v3Rollback).ok).toBe(true);
  });
});

describe('ART-01 DEV-4｜核准後改檔自動失效（驗收條件 2；ART-01-53、73）', () => {
  it('approved 資產於磁碟實檔被竄改時，核准應自動失效並判定 FAIL', () => {
    const approved = makeBaseAsset({ status: 'approved' });
    const apprBefore = evaluateEffectiveApproval(approved, { actualOutputSha256: SHA_A });
    expect(apprBefore.poApprovalValid).toBe(true);

    const apprAfter = evaluateEffectiveApproval(approved, { actualOutputSha256: SHA_B });
    expect(apprAfter.poApprovalValid).toBe(false);
    expect(apprAfter.fileTampered).toBe(true);

    const check = validateAssetLifecycleState(approved, { actualOutputSha256: SHA_B });
    expect(check.ok).toBe(false);
    expect(check.derived.productionEligible).toBe(false);
    expect(check.errors.some((e) => e.includes('核准已失效'))).toBe(true);
  });

  it('核准後改檔升版但未補新 PO 核准，停留在 approved 或 production 必須失敗', () => {
    const prev = makeBaseAsset({ status: 'approved', version: 1 });
    const nextStillApproved = makeBaseAsset({
      status: 'approved',
      version: 2,
      output: { file: prev.output.file, sha256: SHA_B },
      history: [
        {
          version: 1,
          sha256: SHA_A,
          retiredAt: '2026-12-18',
          reason: '修改線稿',
          basis: [{ type: 'pr', number: 273 }],
        },
      ],
    });
    const res = validateStateTransition(prev, nextStillApproved);
    expect(res.ok).toBe(false);
    expect(res.approvalInvalidated).toBe(true);
    expect(res.errors.some((e) => e.includes('自動失效'))).toBe(true);
  });

  it('status=production 但 license=provisional 時，validateAssetLifecycleState 必須判 FAIL（ART-01-53）', () => {
    const badProd = makeBaseAsset({
      status: 'production',
      license: { status: 'provisional', evidence: { state: 'unknown', reason: 'AI 暫用' } },
    });
    const res = validateAssetLifecycleState(badProd);
    expect(res.ok).toBe(false);
    expect(res.derived.productionEligible).toBe(false);
    expect(res.errors.some((e) => e.includes('productionEligible=false'))).toBe(true);
  });
});

describe('ART-01 DEV-4｜全集合下游失效標記（ART-01-52）', () => {
  it('上游改檔或核准失效時，應標記直接與遞移下游資產（含 poses、limb_masks、scene、rive）', () => {
    const baseFur = makeBaseAsset({
      assetId: 'poses:body_torso__pose_sleep__fur_base',
      output: { file: 'assets/cats/poses/body_torso__pose_sleep__fur_base.png', sha256: SHA_B },
    });
    const mask = makeBaseAsset({
      assetId: 'limb_masks:arm_L__short__mask_tabby',
      dependsOn: [{ assetId: baseFur.assetId, relation: 'reference-fur-base', boundSha256: SHA_A }],
    });
    const riv = makeBaseAsset({
      assetId: 'rive:shinuan_cat_core',
      dependsOn: [{ assetId: mask.assetId, relation: 'base-layer', boundSha256: SHA_A }],
    });
    const sceneBg = makeBaseAsset({
      assetId: 'scene:room_bg__cozy_night',
      status: 'legacy',
      legacy: {
        reason: '舊背景淘汰',
        since: '2026-12-18',
        basis: [{ type: 'po-decision', task: 'SHINUAN-ART-DEV4', decision: 'D1' }],
        replacedBy: { state: 'unknown', reason: '待替換' },
      },
    });
    const sceneOverlay = makeBaseAsset({
      assetId: 'scene:room_overlay__lamp',
      dependsOn: [{ assetId: sceneBg.assetId, relation: 'base-layer', boundSha256: SHA_A }],
    });

    const all = [baseFur, mask, riv, sceneBg, sceneOverlay];
    const graph = new Map<string, string[]>();
    for (const a of all) {
      graph.set(a.assetId, Array.isArray(a.dependsOn) ? a.dependsOn.map((d: any) => d.assetId) : []);
    }
    const rev = buildReverseImpactIndex(graph);
    const inv = computeDownstreamInvalidations(all, rev, { invalidAssetIds: [baseFur.assetId] });

    const byId = new Map(inv.invalidatedAssets.map((x) => [x.assetId, x]));
    expect(byId.get(mask.assetId)?.depth).toBe('direct');
    expect(byId.get(mask.assetId)?.reasons).toContain('bound-sha-mismatch');
    expect(byId.get(mask.assetId)?.reasons).toContain('upstream-approval-invalid');
    expect(byId.get(riv.assetId)?.depth).toBe('transitive');
    expect(byId.get(sceneOverlay.assetId)?.reasons).toContain('upstream-legacy');
  });
});

describe('ART-01 DEV-4｜正式發布閘門（驗收條件 3；ART-01-17、27、28、D15、D20）', () => {
  it('發布模式下暫用、未知授權與引用中 legacy 素材應使建置失敗並列出清單；dev/internal 模式只發警告', () => {
    const validProd = makeBaseAsset({
      assetId: 'exotic_flat_face:head__ok__fur_base',
      status: 'production',
    });
    const provisionalAsset = makeBaseAsset({
      assetId: 'poses:body_torso__provisional__fur_base',
      status: 'approved',
      license: { status: 'provisional', evidence: { state: 'unknown', reason: 'AI 暫用（D15）' } },
    });
    const legacyReferenced = makeBaseAsset({
      assetId: 'scene:old_room_bg',
      status: 'legacy',
      legacy: {
        reason: '早期舊圖',
        since: '2026-12-18',
        basis: [{ type: 'po-decision', task: 'SHINUAN-ART-DEV4', decision: 'D1' }],
        replacedBy: { state: 'unknown', reason: '待外包替換' },
      },
    });
    const reservedAsset = makeBaseAsset({
      assetId: 'limb_masks:unused__reserved',
      status: 'reserved',
      license: { status: 'provisional', evidence: { state: 'unknown', reason: '待用' } },
      reserved: {
        reason: 'D8 待用未接線',
        basis: [{ type: 'po-decision', task: 'SHINUAN-ART-01', decision: 'D8' }],
        wiring: { state: 'unknown', reason: '待排程' },
      },
    });
    const nonFormalReferenced = makeBaseAsset({
      assetId: 'rive:test_probe_referenced',
      status: 'approved',
      classification: 'test',
      runtimeRef: {
        manifest: 'assets/rive/shinuan_cat_core.manifest.json',
        keyField: 'file',
        key: 'test_probe_referenced.riv',
      },
    });
    const nonFormalUnreferenced = makeBaseAsset({
      assetId: 'art_references:ref_sheet_01',
      status: 'raw',
      classification: 'reference',
      runtimeRef: { state: 'na', reason: '參考圖無 runtime 清冊' },
    });

    const assets = [validProd, provisionalAsset, legacyReferenced, reservedAsset, nonFormalReferenced, nonFormalUnreferenced];

    // dev / internal：只警告不阻擋
    const devGate = evaluateReleaseGate(assets, { mode: 'dev' });
    expect(devGate.ok).toBe(true);
    expect(devGate.evaluatedReferencedCount).toBe(4); // reserved 與無 runtimeRef 的 reference 不計入引用
    expect(devGate.eligibleCount).toBe(1);
    expect(devGate.blockedCount).toBe(3);
    expect(devGate.warnings.length).toBeGreaterThan(0);

    const internalGate = evaluateReleaseGate(assets, { mode: 'internal' });
    expect(internalGate.ok).toBe(true);
    expect(internalGate.blockedCount).toBe(3);

    // production：阻擋並列出清單（含非 formal 但具 runtimeRef 之資產）
    const prodGate = evaluateReleaseGate(assets, { mode: 'production' });
    expect(prodGate.ok).toBe(false);
    expect(prodGate.blockedAssets.map((b) => b.assetId)).toEqual([
      'poses:body_torso__provisional__fur_base',
      'rive:test_probe_referenced',
      'scene:old_room_bg',
    ]);
    expect(prodGate.legacyReferencedAssets).toEqual(['scene:old_room_bg']);
    expect(prodGate.errors.some((e) => e.includes('poses:body_torso__provisional__fur_base'))).toBe(true);
    expect(prodGate.errors.some((e) => e.includes('rive:test_probe_referenced'))).toBe(true);
    expect(prodGate.errors.some((e) => e.includes('scene:old_room_bg'))).toBe(true);
  });

  it('全部引用素材符合條件時 production 閘門應通過，且透明列出 D20 事後聲明素材', () => {
    const aiAfterTheFact = makeBaseAsset({
      assetId: 'exotic_flat_face:head__d20__fur_base',
      status: 'approved',
      source: {
        origin: 'ai-generated',
        rawPath: { state: 'na', reason: 'test' },
        rawSha256: SHA_RAW,
        rawStage: 'generated-raw',
        prompt: { state: 'na', reason: 'test' },
        generator: { state: 'na', reason: 'test' },
        references: { state: 'na', reason: 'test' },
        retouch: { state: 'na', reason: 'test' },
      },
      license: {
        status: 'verified',
        evidence: [
          {
            kind: 'terms-version',
            summary: 'PO 事後聲明條款版本',
            ref: { type: 'po-decision', task: 'SHINUAN-ART-01', decision: 'D20' },
            recordedAt: '2026-12-18',
            capturedFrom: 'after-the-fact-statement',
            statedBy: 'PO',
          },
          {
            kind: 'account-plan',
            summary: 'PO 事後聲明帳號方案',
            ref: { type: 'po-decision', task: 'SHINUAN-ART-01', decision: 'D20' },
            recordedAt: '2026-12-18',
            capturedFrom: 'after-the-fact-statement',
            statedBy: 'PO',
          },
          {
            kind: 'generation-date',
            summary: '生圖日期紀錄',
            ref: { type: 'repo-file', path: 'docs/architecture/ART-ASSET-LIFECYCLE.md' },
            recordedAt: '2026-12-18',
            capturedFrom: 'archived-copy',
          },
          {
            kind: 'prompt-record',
            summary: 'Prompt 紀錄',
            ref: { type: 'repo-file', path: 'docs/architecture/ART-ASSET-LIFECYCLE.md' },
            recordedAt: '2026-12-18',
            capturedFrom: 'archived-copy',
          },
        ],
      },
    });

    const d = deriveAssetGovernance(aiAfterTheFact);
    expect(d.productionEligible).toBe(true);
    expect(d.licenseBasis).toBe('includes-after-the-fact-statement');

    const gate = evaluateReleaseGate([aiAfterTheFact], { mode: 'production' });
    expect(gate.ok).toBe(true);
    expect(gate.afterTheFactAssets).toEqual(['exotic_flat_face:head__d20__fur_base']);
  });
});

describe('ART-01 DEV-4｜整合驗證：現行 Repo 與 CLI --mode', () => {
  // 每次驗證都要解碼全部正式 PNG，兩種模式各自計時。
  it('現行 Repo 在 dev 模式應通過且輸出發布警告', () => {
    const devRes = verifyAllAssets({ repoRoot: REPO_ROOT, mode: 'dev' });
    expect(devRes.ok).toBe(true);
    // #423 使用登錄索引獨立計數，新增集合不能被生命週期檢查漏掉。
    const index = JSON.parse(readFileSync(resolve(REPO_ROOT, 'assets/registry/index.json'), 'utf8'));
    const files = index.collections.map((c: { registryFile: string }) => c.registryFile);
    expect(files).toContain('assets/registry/audio.registry.json');
    const count = files.reduce((sum: number, file: string) =>
      sum + JSON.parse(readFileSync(resolve(REPO_ROOT, file), 'utf8')).assets.length, 0);
    // #427 加入八張碗圖後的基準，避免索引漏列時兩側同時少算。
    expect(count).toBeGreaterThanOrEqual(783);
    expect(devRes.lifecycle.checkedCount).toBe(count);
    expect(devRes.lifecycle.failedAssetIds).toEqual([]);
    expect(devRes.releaseGate.ok).toBe(true);
    expect(devRes.releaseGate.blockedCount).toBeGreaterThan(0);
  }, HEAVY_TIMEOUT);

  it('現行 Repo 在 production 模式應因暫用素材阻擋並列出清單', () => {
    const prodRes = verifyAllAssets({ repoRoot: REPO_ROOT, mode: 'production' });
    expect(prodRes.ok).toBe(false);
    expect(prodRes.releaseGate.ok).toBe(false);
    expect(prodRes.releaseGate.blockedAssets.length).toBe(prodRes.releaseGate.blockedCount);
    expect(prodRes.errors.some((e) => e.includes('正式發布閘門阻擋'))).toBe(true);
  }, HEAVY_TIMEOUT);

  it('CLI verify 應支援 --mode 並在非法值回傳退出碼 2', () => {
    const errs: string[] = [];
    const badCode = runArtCli(['verify', '--mode', 'staging'], {
      repoRoot: REPO_ROOT,
      log: () => {},
      error: (m) => errs.push(m),
    });
    expect(badCode).toBe(2);
    expect(errs.some((e) => e.includes('--mode'))).toBe(true);
  });
});
