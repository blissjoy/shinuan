> **署名：** Dev 交付摘要｜Claude Code（AI Manager；實作由 developer 子代理 sonnet 執行）｜模型 claude-sonnet-5-5｜2026-12-20 12:30（台北時間）

# SHINUAN-ART-03-REDRAW（`#260`）交付摘要

`Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO`

- **Base SHA：** `fb137888956c002e099f4a75f31e758de40e451e`（D07 確認）
- **Head SHA：** `547ab60d0470670785fb812ee0827908bab8c407`
- **分支：** `art/issue-260-pose-redraw-pawpad`（獨立 worktree，主工作區零接觸）
- **子代理模型：** 入庫、隱藏肉球、預覽圖集三個 developer 子代理皆 `sonnet`
- **聲明：開發自測不等於獨立 QA 驗收。**

## 1. 異動檔案（42 檔，明列 git add）
- `assets/cats/poses/` 21 張 PNG（1024×1024 RGBA）＋ `manifest.json`；`assets/registry/poses.registry.json`、`assets/registry/rive.registry.json`
- `assets/rive/shinuan-cat-rml/scene.rml`、`assets/rive/shinuan_cat_core.riv`／`.manifest.json`、`shinuan_cat_core.c0cbeb2f3ea0.riv`（取代 `e75b16a85215`）
- `apps/android-rive-spike/src/rivManifest.generated.ts`、`apps/android-vertical-slice/src/rive-stage/{rivManifest.generated.ts,rive-assets.ts}`
- `apps/{web,android}-vertical-slice/src/view-model/snapshot-layout.ts`、`WidgetSnapshot.kt`、`CatCompositorCore.kt`（`posePaws`）
- `packages/cat-compositor/src/compositor.ts`（`POSE_PAWS`）
- 測試：`tests/unit/cat-compositor-pose-slots.test.ts`、`tests/unit/asset-registry-data.test.ts`、`apps/android-vertical-slice/test/snapshot-layout.test.ts`、`apps/web-vertical-slice/test/view-model.test.ts`、`PosePointTest.kt`
- `docs/specs/PHASE-B-RIVE-COMPOSITOR-CONTRACT.md`（§3.1 `slot_paw_pad_L/R` 備註，D07 Q3 一次性豁免）

## 2. 實際執行指令與結果
| 指令 | 結果 |
| --- | --- |
| `corepack pnpm install --frozen-lockfile` | 成功，lockfile 未變 |
| `corepack pnpm rive:build` → `rive:verify` | 0 errors／0 warnings；17 槽、CatMainVM 12 屬性、manifest SHA 一致；退出碼 0 |
| `corepack pnpm art:verify` | 退出碼 0（正式 PNG 272/272、登錄冊 286 筆；poses 21/21 錯誤 0） |
| `corepack pnpm exec tsx scripts/check-pattern-coverage.ts` | 退出碼 0（`check-shinuan-integrity` 亦報 pattern coverage 231 combinations PASS） |
| `node scripts/check-shinuan-integrity.mjs` | ALL PASS |
| `corepack pnpm typecheck` | 退出碼 0 |
| `corepack pnpm test`（第 1 次） | 3702 通過／4 失敗：3 項為 20～120 秒逾時（`art-pipeline`、`art-lifecycle-release-gate`、`art-verify-security`，同批並行跑全量資產驗證所致）；1 項為真實預期值問題（`asset-registry-data.test.ts` 在 0 筆 approved 時 `status.approved` 為 undefined） |
| 修正後單獨重跑上述 4 檔（`--no-file-parallelism`） | 155 通過／1 skipped／0 失敗 |
| `cat-compositor-perf`＋`cat-rive-web-bomb`（`--maxWorkers=1`，第 2 階段） | 5/5 通過（因第 1 階段失敗未被 `pnpm test` 串到，改為單獨執行） |
| Kotlin `PosePointTest.kt` | **未執行**（Gradle／JVM 未跑）；座標與 TS 逐值同步，UNVERIFIED |

> 注意：修正 `asset-registry-data` 後，**未再重跑一次完整 `corepack pnpm test`**，僅分別跑過 4 個失敗檔與第 2 階段；第 1 階段其餘 144 檔為第 1 次全量結果。

## 3. 目視檢查（預覽圖集，存於 Dropbox，未入 Repo）
目錄：`D:\Dropbox\ai-bridge\shinuan\tasks\SHINUAN-ART-03-REDRAW\dev\previews\`
- 聯絡表：`sheet_sleep_curl.png`、`sheet_jump_leap.png`、`sheet_jump_leap_mirror.png`、`sheet_belly_roll.png`、`sheet_rest_sit.png`、`sheet_jump_leap_mirror_tailfix_SUGGEST.png`（模擬建議，未套用）；單張 `pose_<pose>__<pattern>.png`、`rest_sit__<pattern>.png`；Rive 截圖 `rive-screenshots\shinuan_cat_core_base.png`、`..._idle_f000.png`
- 花色：solid／colorpoint／tabby_mackerel／bicolor_tuxedo／calico／starry_rare。
- sleep_curl、jump_leap 正向、belly_roll：頭耳尾接合自然、無白邊殘底、肚子下方無 `paw_pad`、colorpoint 腳部著色命中；belly_roll 四個小肉球屬原稿本身。
- 標準坐姿（靜態快照與 Rive 基準截圖）：肚子下方無肉球。
- **jump_leap 水平鏡像**：預覽模擬中尾巴仍在頭側。預覽為依 `scene.rml` 手算的近似，非 Rive 實機播放；`pose_adjust_jump_flip` 已含尾巴 x=150、rotation=0.34，尚無法確認是否為模擬誤差。**未修改 scene.rml 錨點**（見待 PO 裁定）。

## 4. D 對照表
| D 編號 | 要求摘要 | 落實位置 | 狀態 |
| --- | --- | --- | --- |
| D01 | 重繪 3 姿勢毛底／線稿／15 遮罩 | `assets/cats/poses/*`（21 檔） | 已做（原稿由 PO 提供，入庫完成） |
| D02 | 21 張經管線去背降採樣至 1024 RGBA，更新 manifest／registry | `assets/cats/poses/manifest.json`、`assets/registry/poses.registry.json` | 已做；`art:verify` 0。registry 的 `processing` 標 `unknown`（無逐資產加工證據），15 筆 `approved` 降為 `processed`（雜湊變更使舊核准失效） |
| D03 | 一般姿勢與靜態快照隱藏 `slot_paw_pad_L/R` | `assets/rive/shinuan-cat-rml/scene.rml`、兩端 `snapshot-layout.ts`、`WidgetSnapshot.kt` | 已做（依 D07 方案 A） |
| D04 | 併單、獨立 worktree、紅線 | worktree `D:\Temp\shinuan-art-03-redraw` | 已做；僅增 `rive.registry.json`（見待 PO 裁定） |
| D05 | 角色分工與修正循環 | 本文件、commit、PR 內文 | 已做 |
| D06 | 錨點微調＋預覽圖集（不入 Repo），PO 目視 | 預覽目錄（Dropbox） | 部分：圖集已產；錨點未改 `scene.rml`；`POSE_PAWS`／`posePaws` 已重量測（`compositor.ts` `POSE_PAWS`、`CatCompositorCore.kt` `posePaws`）；PO 目視待做 |
| D07 | Q1 方案 A、Q2 基準 fb137888、Q3 測試與規格豁免 | `scene.rml`、`snapshot-layout.ts`、`WidgetSnapshot.kt`、`PHASE-B-RIVE-COMPOSITOR-CONTRACT.md` §3.1、各測試 | 已做；17/20 槽、`DYNAMIC_SLOT_SPECS`、`closeup` 未動，未新增 VM 屬性 |

## 5. POSE_PAWS 新舊座標（300 單位 `[cx,cy,rx,ry]`，目視量測，近似值）
- sleep_curl：`[75,209,28,21] [120,213,29,19] [190,215,34,19]` → `[60,214,22,18] [92,224,26,16] [192,217,36,18]`
- jump_leap：`[32,225,26,30] [78,237,24,27] [231,171,31,20] [266,132,28,22]` → `[33,228,22,30] [77,237,24,28] [228,176,27,20] [265,153,22,19]`
- belly_roll：`[114,131,23,30] [186,131,23,30] [96,238,35,49] [204,238,35,49]` → `[113,134,24,28] [157,112,22,24] [251,176,26,32] [183,212,22,33]`

## 6. 額外展開與零異動聲明
- 額外展開：`tests/unit/asset-registry-data.test.ts`（預期值邊界）、`assets/registry/rive.registry.json`（`.riv` 重編後 `art:verify` 要求同步）。
- 零異動：`docs/PO-step-by-step/`、`docs/PRD/`、`packages/game-core/`、`GEMINI.md`、`pnpm-lock.yaml`、`package.json`、`assets/cats/{exotic_flat_face,shared_variants,limb_masks,pattern_masks}/`；預覽圖集與臨時腳本（`D:\temp_claude\`）未入 Repo。
- 未做驗證：Kotlin 單元測試；未逐張檢視 fur_base／linework 對齊誤差報告；Android 實機。

## 待 PO 裁定
1. **jump_leap 水平鏡像尾巴：** 預覽模擬顯示尾巴在頭側（疑似朝向錯誤）。選項 A：維持現狀、由 PO 以 Rive 實機確認；B：於 `pose_adjust_jump_flip`（`0:647`）為 `tail_1`（`0:68`）加 y／rotation／scaleX 並以 Rive 實機驗證（建議值 x=150、y=-28、rotation=-2.7、scaleX=-1，來自模擬）。建議 A，先由 PO 目視預覽／實機後決定，必要時另開小單。
2. **`assets/registry/rive.registry.json` 超出派工包列舉範圍：** `.riv` 重編後 `art:verify` 要求同步 SHA 與檔名，已最小更新。請確認接受。
3. **`poses.registry.json` 的 `processing` 標 `unknown`、15 筆 `approved` 降為 `processed`：** 因新原稿雜湊使舊核准失效。是否需要 PO 重新核准這 15 筆（D13 綁定雜湊）。
4. **`POSE_PAWS` 為目視近似：** 建議獨立 QA 以 colorpoint 再目視確認腳部著色。
5. **特寫／舉掌觸發顯示 `slot_paw_pad`：** 依 D07 留待後續獨立 Issue 立案。

---

## R1 目視退件修正交付

> **署名：** Dev 交付摘要｜Claude Code（AI Manager）｜模型 Sonnet 5.5｜2026-12-20 18:20（台北時間）

- 基準 SHA：547ab60d0470670785fb812ee0827908bab8c407；新 head SHA：003ffe2b21c109642803eb05d9c334c80afaf5e5
- PR 留言：https://github.com/blissjoy/shinuan/pull/296#issuecomment-7884817948（內容為完整 R1 摘要：異動檔案、前後座標、驗證輸出、D01–D08 對照）
- 實作方式：預算有限，未派 developer 子代理，由 Manager 親自修改。
- 異動檔案：scene.rml、web／android snapshot-layout.ts、WidgetSnapshot.kt、.riv（c0cbeb2f3ea0→e6ec43319dd0）、manifest、rive.registry.json、兩份 rivManifest.generated.ts、rive-assets.ts（後三者為額外展開：.riv 重編後同步舊 hash 引用）。
- 前後座標：站姿 torso／chest_ruff y -22→-66（snapshot cy 668→624）；belly_roll 頭 (-2,-290)→(-8,-258)、尾 (67,116)→(82,96) 旋轉 0.95/1.25/0.95→0.45/0.65/0.45；鏡像尾巴 x=150、rot 0.34 不變並補 y=-28（舊預覽腳本參數過期是誤判根因）。
- 驗證：rive:build／rive:verify／art:verify／check-pattern-coverage／typecheck／integrity 皆通過；pnpm test 首次全跑因機器負載 6 檔逾時，單工重跑該 6 檔 209 passed、perf＋bomb 5 passed，其餘 142 檔通過。
- 目視：Manager 已親自 Read 5 張聯絡表與 Rive 截圖，三項皆自然。
- 注意：舊 `*_tailfix_SUGGEST*` 預覽檔（1 張 sheet＋6 張單圖）Agent 無刪除權限，請 PO 手動刪除。

### 待 PO 裁定
無

Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO

## R2 目視退件修正交付

> **署名：** Dev 交付摘要｜Claude Code（AI Manager）｜模型 claude-sonnet-5-5｜2026-12-20 20:05（台北時間）

- 基準 Head `003ffe2`；**新 Head `226d8e096cba4f2fffb8437779be81e00bb6e01a`**（PR #296）。完整摘要（含 D01～D09 對照表）見 PR 留言 https://github.com/blissjoy/shinuan/pull/296#issuecomment-7886287568
- `local_belly_roll` 頭（0:13）：x -8→-40；y -258→-252；rotation 0.12／0.04／0.12 → -0.45／-0.40／-0.45。
- `.riv` e6ec43319dd0→cdc7cc25c528；額外展開：manifest、`rive.registry.json`、兩份 `rivManifest.generated.ts`、`rive-assets.ts` 同步新 hash。
- 預覽已重產並由 Manager 親自 Read：頭左傾、脖子口完全覆蓋、6 花色自然。
- 驗證：rive:build／rive:verify／art:verify／typecheck／integrity 通過；pnpm test 5 檔因負載逾時，單工重跑 182 passed。
- 未動 sleep_curl、jump_leap（正／鏡）、rest_sit、paw_pad 隱藏、snapshot-layout.ts、WidgetSnapshot.kt。

### 待 PO 裁定
無

Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO
> **署名：** Dev 交付摘要｜Claude Code（AI Manager）｜模型 claude-sonnet-5-5｜2026-12-20 21:40（台北時間）

## R3 目視退件修正交付

- 基準 Head `226d8e0`；**新 Head `47c70a951984ec8a3ac16b77d5272384d34d7c79`**（PR #296）。
- 調整數值（`assets/rive/shinuan-cat-rml/scene.rml` `local_belly_roll`）：
  - `neck`（0:13）：x -40→-173；y -252→-215；rotation -0.45／-0.40／-0.45 → -0.632／-0.582／-0.632（frame 0／60／120，插值不變）。
  - `pelvis`（0:11）：新增 x=75 hold（frame 0）。
  - D11：`idle`／`walk`／`sit`／`sleep`／`eat`／`pet` 的 0:11 各新增 x=0 hold（frame 0）。
- 異動檔案：`scene.rml`、`.riv`（cdc7cc25c528→358715983855，舊檔刪除、新檔新增）、`shinuan_cat_core.riv`、`shinuan_cat_core.manifest.json`、`assets/registry/rive.registry.json`、兩份 `rivManifest.generated.ts`（android-rive-spike、android-vertical-slice）、`rive-assets.ts`（同步 hash，比照 R1／R2）。
- 指令與結果：`corepack pnpm rive:build` 0；`rive:verify` 0；`art:verify` 0（272/272）；`typecheck` 0；`node scripts/check-shinuan-integrity.mjs` 0；`corepack pnpm test` 退出碼 0（Tests 3706 passed、1 skipped；perf／bomb 5 passed），無逾時項目；預覽腳本以指定參數 `-173 -215 -0.632 75` 重產。
- 目視：已親自 Read `sheet_belly_roll.png`，6 花色頭順左傾、接在身體左上方、前爪露出、脖子切面無外露、耳尖與尾巴在畫布內。其餘 4 張 sheet 已由同腳本重產（未修改其他姿勢設定），未逐張比對舊圖；`rive-screenshots\` 無對應 belly_roll 產生流程，未重產。
- 測試環境差異：本輪與前輪相同（同機器、同腳本；僅 `.riv` 與預覽參數不同）；無截圖判定區驗收項目。
- 額外展開：`rive.registry.json`、兩份 `rivManifest.generated.ts`、`rive-assets.ts`（hash 同步）。
- 零異動：`sleep_curl`、`jump_leap` 正向／鏡像、`rest_sit`、`paw_pad` 隱藏、尾巴 0:68、`snapshot-layout.ts`、`WidgetSnapshot.kt`、`packages/game-core/`、`docs/PRD/`、`package.json`、`pnpm-lock.yaml`。

### D 對照表（D01～D11）
| D 編號 | 要求摘要 | 落實位置 | 狀態 |
| --- | --- | --- | --- |
| D01 | 重繪 3 姿勢毛底／線稿／15 遮罩 | `assets/cats/poses/*` | 已做（先前輪次，本輪未動） |
| D02 | 21 張入庫並更新 manifest／registry | `assets/cats/poses/manifest.json`、`assets/registry/poses.registry.json` | 已做（本輪未動） |
| D03 | 一般姿勢與靜態快照隱藏 paw_pad | `scene.rml`、`snapshot-layout.ts`、`WidgetSnapshot.kt` | 已做（本輪未動） |
| D04 | 併單、獨立 worktree、紅線 | worktree `D:\Temp\shinuan-art-03-redraw` | 已做 |
| D05 | 角色分工與修正循環 | commit、本文件 | 已做 |
| D06 | 預覽圖集（不入 Repo）與 PO 目視 | Dropbox `dev\previews\` | 部分：圖集已重產；PO 目視待做 |
| D07 | 方案 A、基準 fb137888、測試與規格豁免 | `scene.rml`、兩端 snapshot、契約文件 | 已做（本輪未動） |
| D08 | R1 修正 | `scene.rml` 鏡像尾巴、belly_roll 尾巴、坐姿 | 已做（本輪未動；尾巴 0:68 維持） |
| D09 | R2 belly_roll 頭左傾 | `scene.rml` `local_belly_roll` 0:13 | 已被 D10 取代（以 B6 數值） |
| D10 | 頭部採 B6、pelvis x=75 | `scene.rml` `local_belly_roll`（0:13、0:11） | 已做 |
| D11 | 6 基礎動畫 0:11 補 x=0 hold | `scene.rml` idle／walk／sit／sleep／eat／pet | 已做 |

### 待 PO 裁定
無

開發自測不等於獨立 QA 驗收。

Dev=Claude Code / Reviewer=Codex CLI / QA=GitHub Copilot（Code Review APPROVED 後執行） / Merge 授權=PO

> **署名：** Dev 交付摘要｜Claude Code（AI Manager；截圖由 developer 子代理 sonnet 產生）｜模型 claude-opus-5-5｜2026-12-20 21:27（台北時間）

## R3 補證據：belly_roll Rive 執行截圖（回應 Codex 首輪 Non-blocking 1）

- Head：`47c70a951984ec8a3ac16b77d5272384d34d7c79`（**本次未改程式，Head 不變**；PO 2026-12-20 核准補證據）
- 工具：Rive CLI，以 Head 上的 RML 專案 `assets/rive/shinuan-cat-rml` 即時建置後無頭渲染（0 errors、0 warnings）；用 `--data=localMotionIndex=5` 進入 `local_belly_roll`，`--data=localMotionIndex=0` 切回 idle。**限制：** CLI 只接受專案目錄，不是直接載入 `shinuan_cat_core.riv`；非 App 實機。
- 截圖（全部 1024×1024，存於 Dropbox 任務資料夾 `dev/previews/rive-screenshots-r3/`，不入 Repo）：`belly_f000`、`belly_f001`、`belly_f060`、`idle_after_belly_f030／f060／f090`、對照組 `idle_control_f060／f090`。
- 觀察：
  - 翻肚：頭在左上並左傾、接在身體左上方，兩隻前爪露出，脖子切面無外露；非背景邊界 f000 = (46,165,917,915)、f060 = (88,135,891,963)，耳朵與尾巴皆在畫布內。
  - 切回 idle（D11 `pelvis.x` 復原）：after_f030 邊界 (191,146,945,907)、中心 x=568.0，與對照組完全相同；after_f060 與對照 f060 邊界相同（差異像素 0.16%，呼吸／眨眼相位）；after_f090 邊界差 ≤3 px（idle 呼吸擺動）。**切回 idle 後無水平殘留。**
- Manager 親自以 Read 檢視 `belly_f060`、`idle_after_belly_f090`、`idle_control_f090`，與上述一致。
- 分級：`PARTIALLY VERIFIED`（執行來源為 RML 專案而非 `.riv` 本體）。**開發自測不等於獨立 QA 驗收。**
- D06 狀態：預覽圖集、Rive 執行截圖皆已提供，PO 已於 2026-12-20 目視同意 B6 暫定版並指示送審 → 改為「已做（PO 目視通過；QA 仍需實測）」。

### 待 PO 裁定
無
