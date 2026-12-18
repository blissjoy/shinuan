// SHINUAN-ART-DEV4（#273）｜資產生命週期狀態轉換規則、有效核准、下游失效標記與正式發布閘門（D15／D20）。
//
// 對應 #273 主責項目：ART-01-17、21–28、52、53、71、73。
// 設計依據：docs/architecture/ART-ASSET-REGISTRY.md §6、§11.3 與 docs/architecture/ART-ASSET-LIFECYCLE.md。

/** @typedef {'raw' | 'processed' | 'qa' | 'approved' | 'production' | 'reserved' | 'legacy'} LifecycleStatus */
/** @typedef {'dev' | 'internal' | 'production'} ReleaseMode */

export const LIFECYCLE_STATUSES = Object.freeze([
  'raw',
  'processed',
  'qa',
  'approved',
  'production',
  'reserved',
  'legacy',
]);

export const RELEASE_MODES = Object.freeze(['dev', 'internal', 'production']);

/**
 * 允許的狀態轉換有向邊（ART-01-21、22、24、27、71）。
 * 任何不在此表內的轉換（如 raw→qa、raw→approved、raw→production、processed→approved、
 * processed→production、qa→production、reserved→production、legacy→qa/approved/production）
 * 皆屬非法跳轉，必須擋下。
 * @type {Readonly<Record<LifecycleStatus, readonly LifecycleStatus[]>>}
 */
export const ALLOWED_TRANSITIONS = Object.freeze({
  raw: Object.freeze(['processed', 'legacy']),
  processed: Object.freeze(['qa', 'reserved', 'legacy']),
  qa: Object.freeze(['approved', 'processed', 'raw', 'reserved', 'legacy']),
  approved: Object.freeze(['production', 'processed', 'qa', 'reserved', 'legacy']),
  production: Object.freeze(['approved', 'processed', 'legacy']),
  reserved: Object.freeze(['processed', 'qa', 'approved', 'legacy']),
  // legacy 若日後補齊來源／授權證據欲重新啟用，僅能回到 processed 重走完整 QA 與 PO 核准，嚴禁跳級回 approved/production
  legacy: Object.freeze(['processed']),
});

const AI_REQUIRED_EVIDENCE_KINDS = Object.freeze([
  'terms-version',
  'account-plan',
  'generation-date',
  'prompt-record',
]);

/**
 * 檢查是否為合法狀態值。
 * @param {unknown} status
 * @returns {status is LifecycleStatus}
 */
export function isValidLifecycleStatus(status) {
  return typeof status === 'string' && LIFECYCLE_STATUSES.includes(/** @type {LifecycleStatus} */ (status));
}

/**
 * 檢查是否為合法發布模式。
 * @param {unknown} mode
 * @returns {mode is ReleaseMode}
 */
export function isValidReleaseMode(mode) {
  return typeof mode === 'string' && RELEASE_MODES.includes(/** @type {ReleaseMode} */ (mode));
}

/**
 * 檢查單純的狀態邊 `from -> to` 是否在允許轉換表內（同狀態不視為轉換，回傳 false）。
 * @param {string} fromStatus
 * @param {string} toStatus
 * @returns {boolean}
 */
export function isAllowedTransition(fromStatus, toStatus) {
  if (!isValidLifecycleStatus(fromStatus) || !isValidLifecycleStatus(toStatus)) return false;
  if (fromStatus === toStatus) return false;
  return ALLOWED_TRANSITIONS[fromStatus].includes(toStatus);
}

/**
 * 檢查是否為 DEV-1 缺證／不適用標記 `{ state: 'unknown' | 'na', reason }`。
 * @param {unknown} value
 * @returns {boolean}
 */
function isMarker(value) {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    (/** @type {any} */ (value).state === 'unknown' || /** @type {any} */ (value).state === 'na')
  );
}

/**
 * 依 ART-ASSET-REGISTRY.md §5.6 R5／L1 與 §6.1 評估授權合規與 `licenseBasis`。
 * @param {any} asset
 * @returns {{
 *   licenseVerified: boolean,
 *   licenseBasis: 'records-only' | 'includes-after-the-fact-statement' | 'not-verified',
 *   missingEvidence: string[],
 *   reasons: string[],
 * }}
 */
export function evaluateLicenseCompliance(asset) {
  const status = asset?.license?.status;
  const evidence = asset?.license?.evidence;
  const origin = asset?.source?.origin;
  /** @type {string[]} */
  const missingEvidence = [];
  /** @type {string[]} */
  const reasons = [];

  if (status !== 'verified') {
    reasons.push(`授權狀態為 ${status ?? 'missing'}（須為 verified，依 ART-01 D15 暫用或未知授權不得進正式發布）`);
    return { licenseVerified: false, licenseBasis: 'not-verified', missingEvidence, reasons };
  }

  if (!Array.isArray(evidence) || evidence.length === 0) {
    reasons.push('license.status=verified 但缺少 license.evidence 證據陣列');
    return { licenseVerified: false, licenseBasis: 'not-verified', missingEvidence: ['evidence'], reasons };
  }

  if (typeof origin !== 'string' || !['ai-generated', 'outsourced', 'human-made', 'third-party'].includes(origin)) {
    reasons.push('license.status=verified 但 source.origin 未知或無效');
    return { licenseVerified: false, licenseBasis: 'not-verified', missingEvidence: ['source.origin'], reasons };
  }

  // L1 事後聲明標示檢核
  let hasAfterTheFact = false;
  for (const ev of evidence) {
    if (ev?.capturedFrom === 'after-the-fact-statement') {
      hasAfterTheFact = true;
      if (ev.statedBy !== 'PO') {
        reasons.push('事後聲明證據缺少 statedBy="PO"（L1）');
      }
      if (!['po-decision', 'issue-comment', 'evidence'].includes(ev?.ref?.type)) {
        reasons.push('事後聲明證據 ref.type 須為 po-decision、issue-comment 或 evidence（L1）');
      }
    } else if (ev?.statedBy !== undefined) {
      reasons.push('非事後聲明證據不得攜帶 statedBy（L1）');
    }
  }

  if (origin === 'ai-generated') {
    for (const reqKind of AI_REQUIRED_EVIDENCE_KINDS) {
      if (!evidence.some((/** @type {any} */ e) => e?.kind === reqKind)) {
        missingEvidence.push(reqKind);
      }
    }
    if (missingEvidence.length > 0) {
      reasons.push(`AI 素材缺少必要授權證據（R5）：${missingEvidence.join('、')}`);
    }
  } else if (origin === 'third-party') {
    const ok = evidence.some(
      (/** @type {any} */ e) =>
        (e?.kind === 'license-text' || e?.kind === 'contract') &&
        (e?.capturedFrom === 'original-record' || e?.capturedFrom === 'archived-copy'),
    );
    if (!ok) {
      missingEvidence.push('license-text|contract (non-after-the-fact)');
      reasons.push('第三方授權素材須附原始或存檔副本之 license-text 或 contract（R5）');
    }
  } else if (origin === 'outsourced' || origin === 'human-made') {
    const ok = evidence.some((/** @type {any} */ e) => e?.kind === 'contract');
    if (!ok) {
      missingEvidence.push('contract');
      reasons.push('外包或人工素材須附 contract 證據（R5）');
    }
  }

  if (reasons.length > 0) {
    return { licenseVerified: false, licenseBasis: 'not-verified', missingEvidence, reasons };
  }

  return {
    licenseVerified: true,
    licenseBasis: hasAfterTheFact ? 'includes-after-the-fact-statement' : 'records-only',
    missingEvidence: [],
    reasons: [],
  };
}

/**
 * 評估單一資產之有效核准（ART-01-73：資產 ID + output.sha256 + version 粒度）。
 * 若提供 `actualOutputSha256` 且與 `asset.output.sha256` 不同，視為核准已因改檔而自動失效。
 * @param {any} asset
 * @param {{ actualOutputSha256?: string }} [opts]
 * @returns {{
 *   poApprovalValid: boolean,
 *   qaApprovalValid: boolean,
 *   fileTampered: boolean,
 *   stalePoRecords: number,
 *   staleQaRecords: number,
 *   reasons: string[],
 * }}
 */
export function evaluateEffectiveApproval(asset, opts = {}) {
  const expectedSha = typeof asset?.output?.sha256 === 'string' ? asset.output.sha256 : null;
  const effectiveSha = opts.actualOutputSha256 ?? expectedSha;
  const version = asset?.version;
  const fileTampered = Boolean(opts.actualOutputSha256 && expectedSha && opts.actualOutputSha256 !== expectedSha);

  /** @type {string[]} */
  const reasons = [];
  if (fileTampered) {
    reasons.push(`輸出實檔 SHA-256 已變更（登錄冊 ${expectedSha} ≠ 實檔 ${opts.actualOutputSha256}），既有核准自動失效`);
  }

  const poList = Array.isArray(asset?.approvals?.po) ? asset.approvals.po : [];
  let poApprovalValid = false;
  let stalePoRecords = 0;
  for (const rec of poList) {
    if (rec?.decision !== 'approved') continue;
    const shaMatches = Boolean(effectiveSha && rec.boundSha256 === effectiveSha && rec.boundSha256 === expectedSha);
    const verMatches = rec.assetVersion === version;
    if (shaMatches && verMatches) {
      poApprovalValid = true;
    } else {
      stalePoRecords++;
    }
  }
  if (!poApprovalValid) {
    if (stalePoRecords > 0) {
      reasons.push(`既有 PO 核准紀錄（${stalePoRecords} 筆）之 boundSha256 或 assetVersion 與現行版本（v${version}）不符，核准已失效`);
    } else {
      reasons.push('缺少綁定現行 SHA-256 與版本號之有效 PO 核准紀錄');
    }
  }

  const qaList = Array.isArray(asset?.approvals?.qa) ? asset.approvals.qa : [];
  let qaApprovalValid = false;
  let staleQaRecords = 0;
  for (const rec of qaList) {
    if (rec?.result !== 'PASS' && rec?.result !== 'EXCEPTION') continue;
    const shaMatches = Boolean(effectiveSha && rec.boundSha256 === effectiveSha && rec.boundSha256 === expectedSha);
    const verMatches = rec.assetVersion === version;
    if (shaMatches && verMatches) {
      qaApprovalValid = true;
    } else {
      staleQaRecords++;
    }
  }

  return {
    poApprovalValid,
    qaApprovalValid,
    fileTampered,
    stalePoRecords,
    staleQaRecords,
    reasons,
  };
}

/**
 * 依 ART-ASSET-REGISTRY.md §6.1 推導單一資產的治理屬性（`productionEligible` 與 `licenseBasis`）。
 * @param {any} asset
 * @param {{ actualOutputSha256?: string }} [opts]
 * @returns {{
 *   assetId: string,
 *   version: number,
 *   status: string,
 *   classification: string,
 *   licenseStatus: string,
 *   productionEligible: boolean,
 *   licenseBasis: 'records-only' | 'includes-after-the-fact-statement' | 'not-verified',
 *   poApprovalValid: boolean,
 *   qaApprovalValid: boolean,
 *   reasons: string[],
 * }}
 */
export function deriveAssetGovernance(asset, opts = {}) {
  const assetId = String(asset?.assetId ?? '');
  const version = Number(asset?.version ?? 0);
  const status = String(asset?.status ?? '');
  const classification = String(asset?.classification ?? '');
  const licenseStatus = String(asset?.license?.status ?? 'unknown');

  const lic = evaluateLicenseCompliance(asset);
  const appr = evaluateEffectiveApproval(asset, opts);
  /** @type {string[]} */
  const reasons = [];

  if (!lic.licenseVerified) {
    reasons.push(...lic.reasons);
  }
  if (classification !== 'formal') {
    reasons.push(`classification=${classification}（非 formal 正式素材）`);
  }
  if (status !== 'approved' && status !== 'production') {
    reasons.push(`status=${status}（尚未達 approved 或 production）`);
  }
  if (!appr.poApprovalValid) {
    reasons.push(...appr.reasons);
  }

  const productionEligible =
    lic.licenseVerified &&
    classification === 'formal' &&
    (status === 'approved' || status === 'production') &&
    appr.poApprovalValid;

  return {
    assetId,
    version,
    status,
    classification,
    licenseStatus,
    productionEligible,
    licenseBasis: lic.licenseBasis,
    poApprovalValid: appr.poApprovalValid,
    qaApprovalValid: appr.qaApprovalValid,
    reasons,
  };
}

/**
 * 檢查單一資產當前登錄狀態是否符合生命週期不變量（靜態驗證＋實檔雜湊驗證）。
 * - `approved`／`production` 必須具備有效 PO 核准（改檔或升版未重核立即判定失效 FAIL）。
 * - `production` 必須 `productionEligible === true`（ART-01-53）。
 * - `version > 1` 時 `history` 必須為陣列、長度等於 `version - 1`、版本號 `1..version-1` 遞增無跳號（ART-01-23）。
 * - `status === 'legacy'` 必須具 `legacy` 區塊；`status === 'reserved'` 必須具 `reserved` 區塊。
 * @param {any} asset
 * @param {{ actualOutputSha256?: string }} [opts]
 * @returns {{
 *   ok: boolean,
 *   derived: ReturnType<typeof deriveAssetGovernance>,
 *   errors: string[],
 *   warnings: string[],
 * }}
 */
export function validateAssetLifecycleState(asset, opts = {}) {
  const id = String(asset?.assetId ?? '<unknown>');
  const status = asset?.status;
  const version = asset?.version;
  /** @type {string[]} */
  const errors = [];
  /** @type {string[]} */
  const warnings = [];

  const derived = deriveAssetGovernance(asset, opts);
  const appr = evaluateEffectiveApproval(asset, opts);

  if (!isValidLifecycleStatus(status)) {
    errors.push(`${id}: 未知的生命週期狀態 "${String(status)}"`);
  }

  // 版本與 history 一致性（ART-01-23）
  if (!Number.isInteger(version) || version < 1) {
    errors.push(`${id}: version 必須為正整數（實際：${String(version)}）`);
  } else if (version === 1) {
    if (Array.isArray(asset?.history)) {
      errors.push(`${id}: version=1 時 history 必須為標記（不得為陣列）`);
    }
  } else {
    if (!Array.isArray(asset?.history)) {
      errors.push(`${id}: version=${version} 時 history 必須為陣列（須包含 ${version - 1} 筆舊版紀錄）`);
    } else {
      if (asset.history.length !== version - 1) {
        errors.push(`${id}: version=${version} 但 history 筆數為 ${asset.history.length}（預期 ${version - 1}）`);
      }
      const histVersions = asset.history.map((/** @type {any} */ h) => h?.version);
      for (let i = 0; i < histVersions.length; i++) {
        if (histVersions[i] !== i + 1) {
          errors.push(`${id}: history[${i}].version=${String(histVersions[i])}（預期嚴格遞增為 ${i + 1}）`);
          break;
        }
      }
    }
  }

  // 核准狀態有效性（ART-01-53、ART-01-73）：approved / production 改檔或升版未重核即自動失效
  if (status === 'approved' || status === 'production') {
    if (!appr.poApprovalValid) {
      errors.push(`${id}: status=${status} 但 PO 核准已失效（${appr.reasons.join('；')}）`);
    }
  }

  // Production 專屬前置條件（ART-01-53）
  if (status === 'production') {
    if (asset?.classification !== 'formal') {
      errors.push(`${id}: status=production 只允許 classification=formal（實際：${String(asset?.classification)}）`);
    }
    if (!derived.productionEligible) {
      errors.push(`${id}: status=production 但 productionEligible=false（${derived.reasons.join('；')}）`);
    }
  }

  // Legacy / Reserved 區塊檢核
  if (status === 'legacy' && (!asset?.legacy || typeof asset.legacy !== 'object')) {
    errors.push(`${id}: status=legacy 缺少 legacy 說明區塊`);
  }
  if (status === 'reserved' && (!asset?.reserved || typeof asset.reserved !== 'object')) {
    errors.push(`${id}: status=reserved 缺少 reserved 說明區塊`);
  }

  // 若處於 processed 且有失效的歷史 PO 核准紀錄，提醒需重送審核（非錯誤，屬合理退回／改版狀態）
  if (status === 'processed' && appr.stalePoRecords > 0) {
    warnings.push(`${id}: 資產已退回／更新為 processed，舊有 ${appr.stalePoRecords} 筆 PO 核准紀錄已失效，重新上架前須重走審核`);
  }

  return {
    ok: errors.length === 0,
    derived,
    errors,
    warnings,
  };
}

/**
 * 驗證資產從 `prevAsset` 轉換至 `nextAsset` 的生命週期合法性（ART-01-21、22、23、24、53、71、73）。
 * 同時涵蓋：
 * - 非法跳轉擋下（ALLOWED_TRANSITIONS）
 * - 改檔必升版並將前版寫入 history（版本單調遞增，回退亦不得倒退版本號）
 * - 核准後改檔自動失效（不得維持 approved/production 而不附新版本與新 SHA 的 PO 核准）
 * - 退回重提需具退回原因或失敗／退回紀錄
 * - raw → processed 須有後製紀錄（processing 陣列）與輸出雜湊
 * @param {any} prevAsset
 * @param {any} nextAsset
 * @returns {{
 *   ok: boolean,
 *   transition: string,
 *   versionChanged: boolean,
 *   outputChanged: boolean,
 *   approvalInvalidated: boolean,
 *   errors: string[],
 *   warnings: string[],
 * }}
 */
export function validateStateTransition(prevAsset, nextAsset) {
  const id = String(nextAsset?.assetId ?? prevAsset?.assetId ?? '<unknown>');
  const fromStatus = String(prevAsset?.status ?? '');
  const toStatus = String(nextAsset?.status ?? '');
  const transition = `${fromStatus} -> ${toStatus}`;
  /** @type {string[]} */
  const errors = [];
  /** @type {string[]} */
  const warnings = [];

  if (prevAsset?.assetId !== nextAsset?.assetId) {
    errors.push(`assetId 不得於轉換中變更（${String(prevAsset?.assetId)} ≠ ${String(nextAsset?.assetId)}）`);
  }

  const prevSha = String(prevAsset?.output?.sha256 ?? '');
  const nextSha = String(nextAsset?.output?.sha256 ?? '');
  const outputChanged = prevSha !== nextSha;

  const prevVer = Number(prevAsset?.version ?? 0);
  const nextVer = Number(nextAsset?.version ?? 0);
  const versionChanged = prevVer !== nextVer;

  // 1. 狀態邊檢查（若狀態改變）
  if (fromStatus !== toStatus) {
    if (!isAllowedTransition(fromStatus, toStatus)) {
      errors.push(`${id}: 非法狀態跳轉 ${transition}（允許目標：${(ALLOWED_TRANSITIONS[/** @type {LifecycleStatus} */ (fromStatus)] ?? []).join('、') || '無'}）`);
    }
  }

  // 2. 版本單調遞增與改檔升版規則（ART-01-23、ART-01-24 替換回退不倒退版本號）
  if (nextVer < prevVer) {
    errors.push(`${id}: version 不得倒退（v${prevVer} -> v${nextVer}）；回退至舊檔亦須遞增版本並記於 history`);
  } else if (outputChanged) {
    if (nextVer !== prevVer + 1) {
      errors.push(`${id}: output.sha256 變更時 version 必須嚴格遞增 1（預期 v${prevVer + 1}，實際 v${nextVer}）`);
    }
    const hist = Array.isArray(nextAsset?.history) ? nextAsset.history : [];
    const hasPrevInHistory = hist.some((/** @type {any} */ h) => h?.version === prevVer && h?.sha256 === prevSha);
    if (!hasPrevInHistory) {
      errors.push(`${id}: output.sha256 變更時必須將前版（v${prevVer}, ${prevSha.slice(0, 12)}…）寫入 history`);
    }
  } else if (versionChanged && nextVer !== prevVer + 1) {
    errors.push(`${id}: version 遞增不得跳號（v${prevVer} -> v${nextVer}）`);
  }

  // 3. 核准後改檔自動失效檢查（ART-01-73）
  const prevAppr = evaluateEffectiveApproval(prevAsset);
  const nextAppr = evaluateEffectiveApproval(nextAsset);
  const approvalInvalidated = Boolean(
    (fromStatus === 'approved' || fromStatus === 'production') &&
      (outputChanged || versionChanged) &&
      !nextAppr.poApprovalValid,
  );
  if (approvalInvalidated && (toStatus === 'approved' || toStatus === 'production')) {
    errors.push(`${id}: 核准後改檔或升版，既有 PO 核准已自動失效，不得停留在 ${toStatus}（須降回 processed 或補齊對應 v${nextVer} 與新 SHA 的 PO 核准）`);
  }

  // 4. raw -> processed 紀錄要求（ART-01-71）
  if (fromStatus === 'raw' && toStatus === 'processed') {
    if (!nextSha) {
      errors.push(`${id}: raw -> processed 必須具 output.sha256`);
    }
    if (!Array.isArray(nextAsset?.processing) || nextAsset.processing.length === 0) {
      errors.push(`${id}: raw -> processed 必須於 processing[] 記錄後製步驟`);
    }
  }

  // 5. 退回重提檢核（ART-01-22）：qa/approved/production 退回至 processed/raw
  const isRejection =
    (fromStatus === 'qa' && (toStatus === 'processed' || toStatus === 'raw')) ||
    (fromStatus === 'approved' && (toStatus === 'processed' || toStatus === 'qa')) ||
    (fromStatus === 'production' && toStatus === 'processed');
  if (isRejection) {
    const qaList = Array.isArray(nextAsset?.approvals?.qa) ? nextAsset.approvals.qa : [];
    const poList = Array.isArray(nextAsset?.approvals?.po) ? nextAsset.approvals.po : [];
    const hasQaFail = qaList.some((/** @type {any} */ r) => r?.result === 'FAIL');
    const hasPoReject = poList.some((/** @type {any} */ r) => r?.decision === 'rejected');
    const hasNote = typeof nextAsset?.notes === 'string' && nextAsset.notes.trim().length > 0;
    if (!hasQaFail && !hasPoReject && !hasNote && !outputChanged) {
      warnings.push(`${id}: 退回轉換 ${transition} 建議附上 QA FAIL、PO rejected 紀錄或 notes 說明退回原因`);
    }
  }

  // 6. 目標狀態靜態不變量檢查
  const targetStateCheck = validateAssetLifecycleState(nextAsset);
  errors.push(...targetStateCheck.errors);
  warnings.push(...targetStateCheck.warnings);

  // 若原先已核准但新狀態仍為同狀態且沒改檔，確認原核准未遺失
  if (fromStatus === toStatus && (toStatus === 'approved' || toStatus === 'production') && prevAppr.poApprovalValid && !nextAppr.poApprovalValid) {
    errors.push(`${id}: 狀態維持 ${toStatus} 但有效 PO 核准已遺失`);
  }

  return {
    ok: errors.length === 0,
    transition,
    versionChanged,
    outputChanged,
    approvalInvalidated,
    errors,
    warnings,
  };
}

/**
 * 計算下游失效標記（ART-01-52，涵蓋全部 9 個登錄集合）。
 * 觸發條件：
 * 1. 下游資產的 `dependsOn[].boundSha256` 與上游現行 `output.sha256` 不符（`bound-sha-mismatch`）。
 * 2. 上游資產處於 `legacy` 狀態（`upstream-legacy`）。
 * 3. 上游資產列於 `invalidAssetIds`（例如核准失效）或 `changedAssetIds`（版本升級／替換異動）。
 * 沿 `reverseImpact` 展開直接與遞移受影響資產。
 * @param {any[]} assets
 * @param {Record<string, string[]>} reverseImpact
 * @param {{ changedAssetIds?: string[], invalidAssetIds?: string[] }} [opts]
 * @returns {{
 *   invalidatedAssets: Array<{
 *     assetId: string,
 *     collection: string,
 *     triggerUpstreamIds: string[],
 *     reasons: string[],
 *     depth: 'direct' | 'transitive',
 *   }>,
 *   byUpstream: Record<string, string[]>,
 * }}
 */
export function computeDownstreamInvalidations(assets, reverseImpact, opts = {}) {
  /** @type {Map<string, any>} */
  const byId = new Map();
  for (const a of assets) {
    if (a?.assetId) byId.set(String(a.assetId), a);
  }

  const changedSet = new Set(opts.changedAssetIds ?? []);
  const invalidSet = new Set(opts.invalidAssetIds ?? []);

  /** @type {Map<string, { triggers: Set<string>, reasons: Set<string>, direct: boolean }>} */
  const affected = new Map();
  /** @type {Map<string, Set<string>>} */
  const byUpstream = new Map();

  /**
   * @param {string} downstreamId
   * @param {string} upstreamId
   * @param {string} reason
   * @param {boolean} isDirect
   */
  function mark(downstreamId, upstreamId, reason, isDirect) {
    if (!affected.has(downstreamId)) {
      affected.set(downstreamId, { triggers: new Set(), reasons: new Set(), direct: isDirect });
    }
    const rec = affected.get(downstreamId);
    rec.triggers.add(upstreamId);
    rec.reasons.add(reason);
    if (isDirect) rec.direct = true;

    if (!byUpstream.has(upstreamId)) byUpstream.set(upstreamId, new Set());
    byUpstream.get(upstreamId).add(downstreamId);
  }

  /** @param {string} startId @param {string} originUpstream @param {string} reason */
  function propagateTransitive(startId, originUpstream, reason) {
    const queue = [...(reverseImpact[startId] ?? [])];
    /** @type {Set<string>} */
    const visited = new Set([startId, originUpstream]);
    while (queue.length > 0) {
      const next = /** @type {string} */ (queue.shift());
      if (visited.has(next)) continue;
      visited.add(next);
      mark(next, originUpstream, `transitive:${reason}`, false);
      for (const nxt of reverseImpact[next] ?? []) {
        if (!visited.has(nxt)) queue.push(nxt);
      }
    }
  }

  // A. 直接檢查每個資產的 dependsOn
  for (const asset of assets) {
    const id = String(asset?.assetId ?? '');
    const deps = Array.isArray(asset?.dependsOn) ? asset.dependsOn : [];
    for (const dep of deps) {
      const upId = String(dep?.assetId ?? '');
      const upstream = byId.get(upId);
      if (!upstream) continue;
      if (typeof dep.boundSha256 === 'string' && upstream.output?.sha256 && dep.boundSha256 !== upstream.output.sha256) {
        mark(id, upId, 'bound-sha-mismatch', true);
        propagateTransitive(id, upId, 'bound-sha-mismatch');
      }
      if (upstream.status === 'legacy') {
        mark(id, upId, 'upstream-legacy', true);
        propagateTransitive(id, upId, 'upstream-legacy');
      }
    }
  }

  // B. 上游顯式變更或核准失效之展開
  for (const upId of [...changedSet, ...invalidSet]) {
    const reason = invalidSet.has(upId) ? 'upstream-approval-invalid' : 'upstream-changed';
    const directDeps = reverseImpact[upId] ?? [];
    for (const d of directDeps) {
      mark(d, upId, reason, true);
      propagateTransitive(d, upId, reason);
    }
  }

  const invalidatedAssets = [...affected.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([assetId, info]) => ({
      assetId,
      collection: assetId.includes(':') ? assetId.split(':')[0] : 'unknown',
      triggerUpstreamIds: [...info.triggers].sort(),
      reasons: [...info.reasons].sort(),
      depth: /** @type {'direct' | 'transitive'} */ (info.direct ? 'direct' : 'transitive'),
    }));

  /** @type {Record<string, string[]>} */
  const byUpstreamObj = {};
  for (const k of [...byUpstream.keys()].sort()) {
    byUpstreamObj[k] = [...byUpstream.get(k)].sort();
  }

  return { invalidatedAssets, byUpstream: byUpstreamObj };
}

/**
 * 判斷單一資產是否屬於「runtime 引用中的正式／遺留素材」（發布閘門檢查對象）。
 * - `classification === 'formal'` 且 `status !== 'reserved'`：一律屬引用中素材（包含 fonts 等無 JSON 清冊之正式素材）。
 * - `status === 'legacy'` 且仍具非標記之 `runtimeRef`：屬未解除引用之 legacy 素材，必須納入發布閘門擋下（ART-01-27）。
 * - `status === 'reserved'`（D8 待用、未接線）與 `classification ∈ {'reference', 'preview', 'test', 'historical'}`（且無 runtimeRef）：不觸發發布閘門阻擋。
 * @param {any} asset
 * @returns {boolean}
 */
export function isReferencedForRelease(asset) {
  const status = asset?.status;
  const cls = asset?.classification;
  const hasRuntimeRef = Boolean(asset?.runtimeRef && !isMarker(asset.runtimeRef) && typeof asset.runtimeRef.manifest === 'string');

  if (status === 'reserved') return false;
  if (status === 'legacy') return hasRuntimeRef || cls === 'formal';
  return cls === 'formal';
}

/**
 * 執行發布閘門評估（ART-01 D15、D20、ART-01-27、ART-01-28）。
 * - `mode === 'production'`：任何引用中素材 `productionEligible === false`（含暫用 `provisional`、未知授權 `unknown`、`legacy` 或未獲有效 PO 核准）一律阻擋（`ok: false`）並列出完整清單。
 * - `mode === 'dev' | 'internal'`：不阻擋（`ok: true`），只產出警告摘要與清單。
 * - 另依 ART-ASSET-REGISTRY.md §11.3 透明列出所有依賴 PO 事後聲明（`licenseBasis === 'includes-after-the-fact-statement'`）之資產。
 * @param {any[]} assets
 * @param {{ mode?: ReleaseMode, derivedMap?: Map<string, ReturnType<typeof deriveAssetGovernance>> }} [opts]
 * @returns {{
 *   mode: ReleaseMode,
 *   ok: boolean,
 *   evaluatedReferencedCount: number,
 *   eligibleCount: number,
 *   blockedCount: number,
 *   blockedAssets: Array<{ assetId: string, status: string, licenseStatus: string, reasons: string[] }>,
 *   legacyReferencedAssets: string[],
 *   afterTheFactAssets: string[],
 *   warnings: string[],
 *   errors: string[],
 * }}
 */
export function evaluateReleaseGate(assets, opts = {}) {
  const mode = opts.mode ?? 'dev';
  if (!isValidReleaseMode(mode)) {
    throw new Error(`不支援的發布模式：${String(mode)}（允許值：${RELEASE_MODES.join('、')}）`);
  }

  let evaluatedReferencedCount = 0;
  let eligibleCount = 0;
  /** @type {Array<{ assetId: string, status: string, licenseStatus: string, reasons: string[] }>} */
  const blockedAssets = [];
  /** @type {string[]} */
  const legacyReferencedAssets = [];
  /** @type {string[]} */
  const afterTheFactAssets = [];
  /** @type {string[]} */
  const warnings = [];
  /** @type {string[]} */
  const errors = [];

  const sorted = [...assets].sort((a, b) => String(a?.assetId ?? '').localeCompare(String(b?.assetId ?? '')));

  for (const asset of sorted) {
    if (!isReferencedForRelease(asset)) continue;
    evaluatedReferencedCount++;

    const id = String(asset.assetId ?? '');
    const d = opts.derivedMap?.get(id) ?? deriveAssetGovernance(asset);

    if (asset.status === 'legacy') {
      legacyReferencedAssets.push(id);
    }
    if (d.licenseBasis === 'includes-after-the-fact-statement') {
      afterTheFactAssets.push(id);
    }

    if (d.productionEligible && asset.status !== 'legacy') {
      eligibleCount++;
    } else {
      const reasons = [...d.reasons];
      if (asset.status === 'legacy' && !reasons.some((r) => r.includes('legacy'))) {
        reasons.push('status=legacy（依 ART-01-27 禁止進入正式發布建置）');
      }
      blockedAssets.push({
        assetId: id,
        status: d.status,
        licenseStatus: d.licenseStatus,
        reasons,
      });
    }
  }

  if (afterTheFactAssets.length > 0) {
    warnings.push(
      `[release-gate] 有 ${afterTheFactAssets.length} 筆引用素材依賴 PO 事後聲明（licenseBasis=includes-after-the-fact-statement，ART-01 D20）：${afterTheFactAssets.join(', ')}`,
    );
  }

  if (legacyReferencedAssets.length > 0) {
    const msg = `[release-gate] 有 ${legacyReferencedAssets.length} 筆 legacy 素材仍在引用中：${legacyReferencedAssets.join(', ')}`;
    if (mode === 'production') errors.push(msg);
    else warnings.push(msg);
  }

  if (blockedAssets.length > 0) {
    if (mode === 'production') {
      errors.push(
        `[release-gate] 正式發布閘門阻擋（mode=production）：${blockedAssets.length}/${evaluatedReferencedCount} 筆引用素材 productionEligible=false（依 ART-01 D15 禁止正式發布）`,
      );
      for (const b of blockedAssets) {
        errors.push(`  - ${b.assetId} [status=${b.status}, license=${b.licenseStatus}]：${b.reasons.join('；')}`);
      }
    } else {
      warnings.push(
        `[release-gate] ${mode} 模式警告：${blockedAssets.length}/${evaluatedReferencedCount} 筆引用素材 productionEligible=false（不阻擋開發／內部測試建置；正式發布前須替換外包或補齊證據與核准）`,
      );
    }
  }

  return {
    mode,
    ok: mode !== 'production' || blockedAssets.length === 0,
    evaluatedReferencedCount,
    eligibleCount,
    blockedCount: blockedAssets.length,
    blockedAssets,
    legacyReferencedAssets,
    afterTheFactAssets,
    warnings,
    errors,
  };
}
