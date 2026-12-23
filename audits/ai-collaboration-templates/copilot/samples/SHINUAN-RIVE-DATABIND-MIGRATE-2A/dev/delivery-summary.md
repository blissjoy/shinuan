# 交付摘要：SHINUAN-RIVE-DATABIND-MIGRATE-2A（Issue #169）

> **開發自測不等於獨立 QA 驗收。** 本摘要所列結果皆為 Developer 端自測。

- Base SHA（master）：`72b08f81108d0f433ece41eb785907eeaf3eae8b`
- Head SHA：`2eaa6c7ca3bf28adbf0019133c65d449c8cb48c4`
- 分支：`feat/issue-169-rive-databind-migrate-2a`
- 角色分工：Dev=Claude Code（developer 子代理） / Reviewer=Codex CLI（試行） / QA=GitHub Copilot（兩部分） / Merge 授權=PO
- 規格：`docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md`、`PHASE-B-SPEC-MAP.md`、`PHASE-B-2D-ART-PIPELINE-SPEC.md`；ADR-004（P-03～P-05、P-09～P-11、§3.4、§5）

## 各段採用模型
| 段 | 項目 | 模型 |
| --- | --- | --- |
| S1 | 擴充版 probe（RML＋Web） | developer = sonnet |
| S2 | A RML 遷移／rive-build／.riv＋manifest；B、B2、B3 套件與 Web 層；C 規格文件 | 全部 sonnet |
| S3 | 修正 `tests/unit/cat-rive-core.test.ts` 13 項舊 Inputs 斷言 | developer = sonnet；全量驗證與 commit／PR 由 Manager（本主視窗 sonnet）執行 |

## 擴充版 probe 7 項（S1，RML 與 Web 皆 PASS）
Boolean VM 條件、Trigger VM 條件、BlendState1DViewModel、notEqual／lessThan／greaterThanOrEqual、非零 duration（500 ms）、多 Layer 共讀同一 VM 屬性、referenced ImageAsset assetId 1..17＋浮水印保留。RML：CLI Runtime 22/22；Web：`@rive-app/webgl2` 2.52.0 playwright 3 次皆 pass；deprecated 警告 0、pageErrors 0。詳見 `stage-1-status.md`。

## 結構計數斷言（`rive:verify`／`rive:build` 實測）
| 項目 | 結果 |
| --- | --- |
| 舊 Input／Condition／BlendState1DInput | 0 |
| TransitionViewModelCondition | 216（Number 214／Boolean 1／Trigger 1） |
| BlendState1DViewModel | 4 |
| CatMainVM 屬性 | 12 |
| bind 路徑 | 220 筆皆解析且型別相符 |
| referenced 資產 | 17，assetId 1..17 相符；sidecar 17 檔名相符 |
| .riv | 877876 bytes，SHA-256 `de14d503cbc08647b31717349a6b9c8a0b98c4112ec4135ef3b591c5f8c1624c`（版本 `de14d503cbc0`）；unsigned、watermarked |
| rive --verify／inspect | 0 errors／0 warnings；`problems: []` |

## 全量驗證（S3 實跑）
| 指令 | 結果 |
| --- | --- |
| `corepack pnpm rive:verify` | 退出碼 0 |
| `corepack pnpm rive:build` | 退出碼 0 |
| `corepack pnpm typecheck`（含 android-rive-spike、web-vertical-slice） | 退出碼 0 |
| `corepack pnpm test` | 首次 13 項失敗（僅 `tests/unit/cat-rive-core.test.ts`，仍斷言舊 Inputs）→ 修正後 92 檔／2350 測試全過，重壓測 2 檔／5 測試全過 |
| `node scripts/check-shinuan-integrity.mjs` | ALL PASS（含 riv-manifest-sha256） |
| `corepack pnpm spike:rive-web:e2e` | 最終 17 passed（28.9m）。**誠實揭露：** 第一輪完整跑出現 ac1 blinkTrigger 視覺取樣失敗（`visible` false），其後 server 連線中斷致其餘 ERR_CONNECTION_REFUSED（此前一次執行因超時被終止，疑有殘留程序競爭，未能證實）；單獨重跑 ac1 通過，完整重跑 17/17 通過。blink 取樣可能對機器負載敏感，建議 QA 留意 |
| `corepack pnpm vs:web:e2e` | 9 passed（1.6m） |

註：e2e 輸出含 Rive `state-change-events` deprecated 警告（來自既有 e2e 對 statechange 事件之訂閱，非本單新增行為；擴充 probe 與 databind-probe 之 deprecated 斷言為 0）。

## 異動檔案（45 檔；皆在 D1 白名單內）
- assets/rive：`shinuan-cat-rml/{assets,scene}.rml`、`shinuan_cat_core.riv`、新增 `shinuan_cat_core.de14d503cbc0.riv`、`shinuan_cat_core.manifest.json`、`databind-probe-ext-rml/{rive.yaml,scene.rml}`、`databind_probe_ext.riv`
- scripts：`rive-build.mjs`、`rive-databind-probe.mjs`、`check-shinuan-integrity.mjs`、新增 `rive-migrate-scene.mjs`
- packages：`cat-compositor/src/constants.ts`；`cat-rive-bridge/src/{constants,state-machine}.ts`；`cat-rive-web/src/{index,inputs,runtime-webgl2,types}.ts`、新增 `src/manifest.ts`、`test/manifest.test.ts`，修改 `test/{cat-rive-web,cat-rive-web-harden,helpers}.ts`
- apps：`rive-web-spike`（`src/main.ts`、`e2e/ac1-inputs.spec.ts`、新增 `databind-probe-ext.html`、`src/databind-probe-ext.ts`、`e2e/databind-probe-ext.spec.ts`）；`web-vertical-slice`（`src/components/DiagnosticsPanel.tsx`、`src/compositing/asset-urls.ts`、`src/rive-stage/{RiveStage.tsx,stage-controller.ts}`、`e2e/{ac2-stage-pixels,errors,helpers,main-flow}`、`test/{source-guard,stage-controller}.test.ts`）
- docs/specs：`PHASE-B-RIVE-COMPOSITOR-CONTRACT.md`、`PHASE-B-SPEC-MAP.md`、`PHASE-B-2D-ART-PIPELINE-SPEC.md`
- tests：`unit/cat-rive-bridge.test.ts`、`unit/cat-rive-core.test.ts`
- 根：`package.json`（僅 scripts，未動依賴）

## 零異動聲明與已知事項
- 規格數值、公式、驗收預期值零修改；`docs/PO-step-by-step/`、`docs/PRD/`、`packages/game-core/`、`packages/contracts/`、`apps/android-rive-spike/`、`.claude/`、`.gitignore`、`GEMINI.md`、`pnpm-lock.yaml` 皆 0 異動；未安裝依賴。
- `cat-rive-core.test.ts` 的 BlinkSubLayer 之 isSleeping 條件由舊 Bool notEqual 改為 `equal`＋`false`（語意同「isSleeping == false」）。
- `SLOT_ASSET_IDS`／`slotUniqueName` 經 `cat-compositor/src/index.ts` 之 `export * from './constants'` 匯出（已核對）。
- `apps/web-vertical-slice/README.md` 仍為舊文字（S2 註記，未改，建議審查時評估）。
- `dev\blocked-questions.md` 為前次舊內容，本次未觸發 BLOCKED。
- 擴充版 probe 產物已納入本 PR（`databind_probe_ext.riv`、ext 專案、spec）。
- 開發自測不等於獨立 QA 驗收。

## R1 審查修正交付摘要（Head `ba6036386df9b39ce934639e68188febc86fad15`）
- 依據：`review\codex-review-r1.md`（Blocking 0 / Non-blocking 1）。基準 `2eaa6c7ca3bf28adbf0019133c65d449c8cb48c4`，分支 `feat/issue-169-rive-databind-migrate-2a`。
- 僅修改 `packages/cat-rive-web/README.md`（8 增 8 刪）：`checkInputContract`→`checkViewModelContract`、`InputContractReport.duplicateRuntimeInputs`→`VmContractReport.duplicateRuntimeProperties`、`writeCatMainSMInputs`→`writeCatMainVMProperties`、`CatInputContractError`→`CatVmContractError`、`writeInputs`→`writeProperties`；同檔用法範例註解、失敗清理段（`stateMachineInputs`→`viewModelInstance` 屬性清單）與章節標題一併對齊。名稱已對照 `src/index.ts`、`src/inputs.ts` 實際匯出。
- 檢核：`node scripts/check-shinuan-integrity.mjs` 退出碼 0（ALL PASS）；`git status --short` 僅 README 一檔。
- 開發自測不等於獨立 QA 驗收；未執行建置或測試（本輪僅文件）。

## QA R1 修正交付摘要（Head `960e97670aaa459f5767c9796d47030f5c568e01`）

- 基準 SHA：`ba6036386df9b39ce934639e68188febc86fad15`；分支 `feat/issue-169-rive-databind-migrate-2a`；PR #178。
- Developer 子代理模型：`sonnet`；Manager 以 `git status`／`git diff --stat` 核對實際異動。
- 異動檔案（僅 3 檔）：
  - `tests/unit/cat-rive-core.test.ts`：移除未使用的 `INPUT_TYPE` 常數（Blocking 1，TS6133）。
  - `scripts/rive-build.mjs`：CRLF 轉 LF（851 行），無邏輯變更（Non-blocking 1）。
  - `apps/web-vertical-slice/src/compositing/asset-urls.ts`：移除檔尾多餘空行（Non-blocking 1）。
- 自測（皆退出碼 0）：`corepack pnpm typecheck`；`corepack pnpm test`（92 檔 2350 測試＋perf/bomb 2 檔 5 測試通過）；`node scripts/check-shinuan-integrity.mjs`（ALL PASS）；`git diff --check 72b08f81108d0f433ece41eb785907eeaf3eae8b`（working tree）與 `..HEAD`（commit 後）皆無輸出。
- 備註：Developer 以範圍外暫存腳本 `D:\Temp\fix-eol-r2.mjs` 轉換換行（不在 repo 內）；未另行檢查同檔其他未使用變數，typecheck 通過。
- 開發自測不等於獨立 QA 驗收。
