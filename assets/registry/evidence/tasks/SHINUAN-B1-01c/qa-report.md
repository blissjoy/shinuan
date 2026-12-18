# SHINUAN-B1-01c 独立 QA 報告

## 判定與範圍

- **判定：PASS**
- **Issue / PR：** `#107` / `#108`
- **Base SHA：** `233dc8d90b6267d40d6fa2a204c56e9b701c6157`
- **Head SHA：** `28939a17da4c5c708cb60c30d113098b5c145a2c`
- **規格版本：** 已核對 Master PRD 標題為 `v2.1.31`
- **正式規格參照：** `docs/specs/PHASE-B-2D-ART-PIPELINE-SPEC.md`、`docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md`
- **QA 隔離：VERIFIED**。未讀取 `dev/`；未核對 PO-1／PO-2 協調端項目；未存取 `docs/PO-step-by-step/`。
- **角色分工：** `Dev=Claude Code / Reviewer=ChatGPT / QA=GitHub Copilot Free / Merge 授權=PO`

## 全新環境與 Worktree

| 項目 | 實際紀錄 |
| --- | --- |
| Worktree 路徑 | `D:\temp\shinuan-qa-b1-01c-28939a17` |
| 建立前路徑存在性 | 不存在 |
| Worktree 型態 | detached |
| Worktree Head | `28939a17da4c5c708cb60c30d113098b5c145a2c` |
| 建立前狀態 | `git status --porcelain` 為空 |
| 建立前 `node_modules` | 不存在 |
| 凍結安裝 | Exit 0；9 個 workspace；45 個套件；0 下載 |
| 安裝後狀態 | 出現環境性 `pnpm-lock.yaml` 4 行差異；未 commit／push；未納入 PR；隨指定 worktree 清除 |
| 清理結果 | `git worktree remove --force` 因目錄含依賴回報 255；依規定清除指定暫存目錄；最終 worktree 清單僅剩主工作區 |
| 主工作區 | 測前／測後 Head 均為指定 SHA；既有 `?? .qwen/` 未變 |

## 指令實測結果

| 指令／動作 | 實際結果 | 狀態 |
| --- | --- | --- |
| `corepack pnpm typecheck` | Exit 0；全專案 TypeScript 檢核通過。 | VERIFIED / PASS |
| `corepack pnpm test` | Exit 0；66/66 test files、1474/1474 tests，包含既有 TC-B1-01～TC-B1-04 與所有回歸測試。 | VERIFIED / PASS |
| `node scripts/check-shinuan-integrity.mjs` | Exit 0；`gitignore`、`game-core-purity`、`game-core-runtime-deps`、`master-prd` 全 `[PASS]`、`ALL PASS`。 | VERIFIED / PASS |
| `corepack pnpm art:verify` | Exit 0；嚴格完整模式 50 張資產通過、`complete=true`；輪廓對齊 `leg_L`／`leg_R` 均 pass。 | VERIFIED / PASS |
| `gh pr view 108 --json files,changedFiles,headRefOid,url` | Exit 0；`changedFiles=5`；Head SHA 精確吻合指定值。 | VERIFIED / PASS |
| `git diff --name-only <Base>..<Head>` | 精確列出授權的 4 張 PNG 與 `manifest.json`；無其他檔案異動。 | VERIFIED / PASS |

## 四張母片與 manifest 實測一致性

以下 SHA、bytes、`contentBBox` 與 Rec.601 `computeStats()` 結果均經實際 PNG 逐欄比對：

| 檔案 | bytes | SHA-256 | 實測 contentBBox | manifest stats |
| --- | ---: | --- | --- | --- |
| `leg_L__standard__fur_base.png` | 244413 | `a91fd06d7cdf75439ef2a2477ff9c40e320e838158d36c6d32fab7696fa2dfee` | `{x:35,y:190,width:380,height:646}` | 175574 非透明；四角 0；chroma 0；luma [150,240]；殘綠 0 |
| `leg_R__standard__fur_base.png` | 246003 | `41e3c68368acbcc4c621cf5827b6258fec6891c9dd3cc4ec9b0143c84e474b08` | `{x:610,y:192,width:378,height:644}` | 175603 非透明；四角 0；chroma 0；luma [148,240]；殘綠 0 |
| `leg_L__standard__linework.png` | 114299 | `a2f4ef9af2c8385a1988ce54335f7cf0166fc7179562ca78c5792bd65f9bba4b` | `{x:36,y:186,width:382,height:654}` | 27247 非透明；四角 0；chroma 250；luma [0,222]；殘綠 0 |
| `leg_R__standard__linework.png` | 115469 | `297b40a1d730038cd68b93abb8dcf2f15918b50ac29adb2a4df10bf7c40c0351` | `{x:606,y:186,width:382,height:654}` | 27427 非透明；四角 0；chroma 250；luma [0,222]；殘綠 0 |

`manifest.json` 中上述 4 筆 SHA、bytes、`contentBBox` 與 stats 實測逐欄一致。`leg_L`／`leg_R` 的 `alignment[]` 均為 `status: pass`、`openSides: ["top"]`；閉合側誤差為 `0.00293`，無輪廓破口或越界異常。

## AC-1～AC-4 核對表

| 條件 | 判定 | 證據摘要 |
| --- | --- | --- |
| **AC-1 授權邊界零越界** | **PASS — VERIFIED** | PR 只有 5 檔：4 張 leg PNG＋`manifest.json`；不涉及其他 46 張母片、禁改目錄、`GEMINI.md` 或 `pnpm-lock.yaml`。 |
| **AC-2 美術管線與清單一致** | **PASS — VERIFIED** | `art:verify` Exit 0、50/50、`complete=true`；4 張 PNG 的 SHA、bytes、`contentBBox`、stats 與 manifest 實測一致。 |
| **AC-3 全專案回歸與守門** | **PASS — VERIFIED** | typecheck Exit 0；66/66 檔、1474/1474 測試全過；integrity Exit 0、ALL PASS。 |
| **AC-4 單一後腿結構與尺寸門檻（含 D7／D8）** | **PASS — VERIFIED** | 實圖觀察 `leg_L`／`leg_R` 各只有單一後大腿與單一後腳掌，無雙腳掌或殘留內側前腳；fur width 分別為 380／378 px；linework width 分別為 382／382 px，均未超過 396／404 px；底部腳掌區為單一主連通元件。依 D8，原圖兩腿間隔偏差不再列為阻擋項。 |

## 結論

**SHINUAN-B1-01c 独立 QA 判定：PASS。** 最終 Head SHA、授權五檔範圍、50/50 資產管線、全套回歸、守門腳本、manifest 四檔一致性及單一後腿／單一腳掌結構均已實測通過。
