署名：WP-D 補驗證｜Claude Code 子代理｜claude-sonnet-5-5｜2026-12-17 10:34

# WP-D 補驗證報告（SHINUAN-ART-01 / GitHub #258，R2）

- 基準 SHA：`89afca04480d44e692fc65b365bea267e19e5703`（detached worktree `D:\temp_claude\art01-wt-r2`，主目錄唯讀）
- 依賴：`corepack pnpm install --frozen-lockfile` exit 0，lockfile 未變。
- 日誌：`D:\temp_claude\art01-r2-logs\`；暫存輸出：`D:\temp_claude\art01-r2-out\`；手動破壞副本：`D:\temp_claude\art01-r2-manual\`；腳本：`D:\temp_claude\art01-r2-scripts\`。
- 聲明：本報告為 Developer 補驗證，**不等於獨立 QA PASS**。所有破壞性實測皆在暫存副本進行，未動 Repo 與 Dropbox 正式素材。
- 狀態詞彙：VERIFIED / EXISTING / PARTIAL / GAP / UNKNOWN / N/A / DEFERRED。

---

## 1. S10-a：shared_variants 重建比對 — VERIFIED

- 指令：`node scripts/art-pipeline/intake.mjs build --source D:/Dropbox/ai-bridge/shinuan --out D:/temp_claude/art01-r2-out/shared`，exit 0，「build 完成：85 張輸出與 manifest.json」。
- 比對：85 張 PNG 的 SHA-256 與 `assets/cats/shared_variants` 全數相同；`manifest.json` `cmp` 位元組相同；差異 0 筆。
- 指令：`node scripts/art-pipeline/intake.mjs verify --source D:/Dropbox/ai-bridge/shinuan --out assets/cats/shared_variants`，exit 0，「verify 通過：73 張來源、85 張輸出與 manifest 一致」。
- 日誌：`s10a-build.log`、`s10a-verify-repo.log`。

## 2. S10-b：exotic_flat_face 重跑（使用正確腿部原圖）— VERIFIED

- 原圖組成：phase-b-exotic-flat-face\raw 的 41 檔，其中 `leg_pair__standard__fur_base.jpg`、`leg_pair__standard__linework.jpg` 以 `tasks\SHINUAN-B1-01c\raw\` 版本覆蓋（SHA 6754e94b…、6498c014…，與 manifest `rawSha256` 相符；舊 phase-b 版為 a59d8383…、fb4ba1bc…，屬 PR #108 前版本）。
- 指令：`node scripts/art-pipeline/cli.mjs process --raw-dir D:/temp_claude/art01-r2-out/raw --out-dir D:/temp_claude/art01-r2-out/exotic`，exit 0；腿部對齊通過（leg_L 閉側誤差 0.293%、涵蓋 99.622%；leg_R 0.293% / 99.855%）。
- 比對：50 張 PNG SHA-256 全部與 Repo 相同，manifest 相同，差異 0。
- 結論：WP-C 發現 1（雜湊不符）的原因確認為當時使用舊版腿部原圖，非管線不確定性。日誌：`s10b-process.log`。
- 可追溯性缺口（EXISTING/GAP）：manifest `source` 只記 rawFile 檔名、不記目錄；`art:verify` 不檢查 `rawSha256`；同名腿部原圖在兩個目錄有不同版本，僅靠人工註記區分。

## 3. S10-c：WP-08 三十案例

### 3.1 手動破壞實測（暫存副本）

art-pipeline `verify`（對 exotic 副本）：

| 案例 | exit | 結果 |
|---|---|---|
| M0 基準 | 0 | 50 張通過 |
| M1 刪除 head linework | 1 | 檔案不存在 |
| M2 翻轉一個位元組 | 1 | decoder 例外「unrecognised content at end of stream」（非乾淨訊息） |
| M3 截斷 PNG | 1 | decoder 例外「read requests waiting on finished stream」 |
| M4 亂碼內容 | 1 | Magic Bytes 訊息 |
| M5 JPEG 改副檔名 .png | 1 | SHA 不符、非 32-bit RGBA PNG、角落 alpha、殘留綠 |
| M6 多餘檔案 | 1 | 未列於 manifest 之多餘檔案 |
| M7 重複 id | 1 | manifest 重複條目 |
| M8 竄改 contentBBox | 1 | 與重新量測不符 |
| M9 竄改 targetAnchor | 1 | 與 §1 錨點對照不符 |
| M10 `file` 欄位 `../../outside.png` | 1 | file 欄位不符（未讀取外部檔案） |
| M11 刪除 manifest 條目 | 1 | 多餘檔案、完整性不符 |
| M12 manifest 雜湊錯誤 | 1 | SHA-256 與 manifest 不符 |

intake（來源副本僅含 batch-03..06 cutouts）：

| 案例 | 結果 |
|---|---|
| I0 build | exit 0 |
| I1 同目錄重建 | exit 0，冪等，輸出與 Repo 相同 |
| I2 缺來源 | exit 1，列出缺檔，未寫入任何檔 |
| I3 截斷來源 | exit 1「解碼失敗」，未寫入 |
| I4 非 PNG 來源 | exit 1「不是有效的 PNG」 |
| I5 竄改輸出後 verify | exit 1 |
| I6 輸出目錄有多餘檔 | exit 1「拒絕覆寫」 |
| I7 竄改 manifest source.sha | exit 1 |
| I8 symlink 來源 | **UNVERIFIED**（Git Bash `ln -s` 實為複製，無法建立真 symlink） |
| I9 輸出目錄內有同名「目錄」 | exit 1，未捕捉 EISDIR 例外崩潰，未寫入（輕微健壯性缺口） |

其他：`preview --out-dir <tmp> --assets-dir exotic` exit 0（4 張 sheet、每張 20 格）；未給 `--out-dir` exit 2。m13：以舊 phase-b 腿部原圖執行 `process --only leg_L`，4 個輸出檔改變、manifest `rawSha256` 改為 a59d8383/fb4ba1bc，**`verify` 仍通過 exit 0** ——原圖替換無任何閘門、核准或下游失效機制。

### 3.2 三十案例判定（SHA 89afca0）

| # | 案例 | 判定 | 證據 |
|---|---|---|---|
| 1 | 合法素材 | VERIFIED | `tests/unit/art-intake.test.ts:104,231`；`art-pipeline.test.ts:836`；`shared-variants-assets.test.ts:191-215`；`cat-compositor-assets.test.ts:193-215` |
| 2 | 缺檔 | VERIFIED | `art-intake.test.ts:338-347`；`art-pipeline.test.ts:830`；M1、I2 |
| 3 | 雜湊 | VERIFIED | `art-pipeline.test.ts:898-910`；`art-intake.test.ts:210`；M12、I5、I7 |
| 4 | 尺寸 | VERIFIED | `art-intake.test.ts:171,278`；`art-pipeline.test.ts:996` |
| 5 | 格式 | VERIFIED | `art-intake.test.ts:179-193`；`art-pipeline.test.ts:944-962`；M4、M5、I4 |
| 6 | Alpha | VERIFIED | `art-pipeline.test.ts:778-788`；`art-intake.test.ts:246-257,283,288` |
| 7 | 損壞 | PARTIAL | 無自動測試；M2、M3、I3 手動皆 exit 1 但 M2/M3 為原始 decoder 例外訊息（GAP：缺測試與友善訊息） |
| 8 | Anchor/BBox | VERIFIED | `art-pipeline.test.ts:1188-1202`；`art-intake.test.ts:146`；M8、M9 |
| 9 | 重複 ID | VERIFIED | `art-intake.test.ts:67,203`；`cat-compositor-shared-variants.test.ts:61`；M7 |
| 10 | 缺引用 | PARTIAL | `cat-rive-bridge.test.ts:954-967,1062-1070`（槽位涵蓋、manifest 缺漏）；素材間引用完整性屬生命週期功能，尚未實作 → 移交 Gate B/C |
| 11 | 循環 | PARTIAL | `cat-rive-bridge.test.ts:310,1317`（骨架樹無環、symlink 迴圈）；無素材相依圖 → 移交 Gate B/C |
| 12 | 原圖替換 | GAP | m13：無閘門；`rawSha256` 在 `pipeline.mjs:84,489` 寫入但 verify 不檢查 → 移交 Gate B |
| 13 | 下游失效 | GAP | 無相依圖／失效機制 → 移交 Gate B |
| 14 | Legacy 缺 Prompt | GAP | `scripts/art-pipeline/*.mjs` 無 prompt 欄位 → 移交 Gate B/C |
| 15 | 新素材缺來源 | GAP | 無來源／授權欄位強制 → 移交 Gate B/C |
| 16 | 非法狀態跳轉 | GAP | 無狀態機 → 移交 Gate B/C |
| 17 | QA 失敗進版 | GAP | 無核准／QA 閘門 → 移交 Gate B/C |
| 18 | 核准後修改 | GAP | 無核准機制；m13 顯示可直接改 → 移交 Gate B/C |
| 19 | 回退 | GAP | 無回退機制 → 移交 Gate B/C |
| 20 | 非法路徑 | PARTIAL | `cat-rive-bridge.test.ts:1071-1317`（rive:pack 拒絕 Repo 內目錄、`..`、symlink/junction）；M10 手動通過；art-pipeline 對 manifest `file` 的路徑限制無自動測試（ART-01-54，留 Gate B） |
| 21 | 重複遷移 | GAP | 無遷移工具；僅 I1（intake 重建冪等）為部分佐證 → 移交 |
| 22 | 中斷一致性 | PARTIAL | 寫入前檢查原子（I2、I3 未寫入任何檔）；intake 寫入中途失敗清理分支（`written`／`rmSync`）與「來源雜湊不穩定」分支無測試 → GAP（既有能力缺測試） |
| 23 | process | VERIFIED | `art-pipeline.test.ts:806-937`（partial/strict、`--only`、決定性 :890）；S10-b |
| 24 | verify | VERIFIED | `art-pipeline.test.ts:856,898,923`；`art:verify` 通過 |
| 25 | preview | VERIFIED | `art-pipeline.test.ts:1305-1325`；`cat-compositor-assets.test.ts:929-947`；手動 preview exit 0 |
| 26 | Compositor | VERIFIED | `cat-compositor.test.ts`；`cat-compositor-shared-variants.test.ts:105-163`；`cat-compositor-pose-slots.test.ts:43-109`；S11 |
| 27 | 三層 PNG | VERIFIED | `cat-compositor.test.ts:376-465`；`cat-compositor-assets.test.ts:280-`（linework 不染色） |
| 28 | Rive | VERIFIED | `packages/cat-rive-web/test/manifest.test.ts:131-163`；`cat-rive-bridge.test.ts`；`rive:verify` 通過 |
| 29 | Android | PARTIAL | `apps/android-vertical-slice/test/codec-verify.test.ts`、`compose-native.test.ts`，vitest 339 通過；無實機 → Gate C |
| 30 | Web | VERIFIED | `apps/web-vertical-slice/test/compositing.test.ts:61-105`、`source-guard.test.ts`；vitest 153 通過；e2e 33 通過（見 §5） |

彙總：VERIFIED 17、PARTIAL 6、GAP（含移交）9 項為未實作的治理功能或缺測試。其中 12–19、21 為「依賴尚未實作之新功能」，不可視為通過。

### 3.3 發現（供 Gate B 參考）
1. 損壞 PNG 時 `verify` 回傳原始 decoder 例外訊息（M2、M3），無自動測試。
2. intake 輸出目錄含同名目錄時未捕捉 EISDIR（I9）。
3. intake 寫入中途失敗清理與來源不穩定分支無測試。
4. `verify` 不檢查 `rawSha256`，原圖被替換後仍通過（m13）。

## 4. S11 前後對照（整隻貓合成）— VERIFIED（限已合成圖層與 slot 像素）

- 指令：`node_modules/.bin/tsx D:/temp_claude/art01-r2-scripts/s11.mts "D:/Dropbox/ai-bridge/shinuan/tasks/SHINUAN-ART-01/inventory/WP-D-baseline"`，exit 0。
- 對照組：Repo 素材池 [exotic, shared, poses] vs 重跑素材池 [r2 exotic, r2 shared, Repo poses]，1024 解析度。
- 三案例皆 slot 像素差 0、合成像素差 0（最大 delta 0）、警告 0：
  - C1_exotic_flat_face_solid：PNG sha 前綴 `af626f9c8a42`，不透明像素 673217。
  - C2_shared_standard_round_tabby：`48af0be88dd6`，不透明 669626。
  - C3_exotic_pose_belly_roll_tabby（`includePoseSlots:true`，20 槽）：`57932c52c194`，不透明 651761。
- 基準輸出（供 Gate B 前後比對）：`inventory\WP-D-baseline\` 含三張 PNG 與 `baseline.json`（完整 PNG SHA256、RGBA SHA256、各 slot RGBA SHA256、cacheKey、圖層順序）。
- 限制：視覺合成僅含 12 層（尾、身體或姿勢槽、胸毛、腿、手臂、頭、耳、眼窩）；未含特寫件（eye_iris、nose、paw_pad，因 Rive 會縮放）與 10 個靜態 Rive 疊層（眼瞼、嘴、鬍鬚）。所有 17／20 槽的像素相等已證明，但圖不是 Rive 舞台實際渲染，**不可作為視覺通過依據**。

## 5. S11 相容性（逐項循序執行）

| 項 | 指令 | exit | 摘要 |
|---|---|---|---|
| c1 | `corepack pnpm test` | 0 | 140 檔、3485 測試全過；第二段（效能／bomb）2 檔 5 測試過 |
| c2 | `corepack pnpm typecheck` | 0 | 16 個 tsc 專案無錯 |
| c3 | `node scripts/check-shinuan-integrity.mjs` | 0 | ALL PASS |
| c4 | `corepack pnpm art:verify` | 0 | 嚴格完整模式 50 張 complete=true；chest_ruff linework 墨線檢查為非阻擋 FAIL 報告（ΔRGB p50 14 > 10），先前即存在 |
| c5 | `corepack pnpm rive:verify` | 0 | manifest 與 `.riv` SHA/大小相符（db041199…e067） |
| c6 | web vite build（`--outDir D:/temp_claude/art01-r2-out/web-dist`） | 0 | 345 modules |
| c7 | `vitest run apps/web-vertical-slice` | 0 | 9 檔 153 測試 |
| c8 | `vitest run apps/android-vertical-slice` | 0 | 25 檔 339 測試 |
| c9 | `tsc -p apps/android-vertical-slice` | 0 | 無輸出 |
| c10 | `corepack pnpm vs:web:e2e` | 0 | 33 passed（2.4m），含 `ac2-stage-pixels.spec.ts`（20 槽 loaded、非透明像素比例）通過；日誌有一則 vite console.error「The file failed to load」，未使 e2e 失敗，來源未追查（UNKNOWN） |

註：先前舊版 ac2 失敗原因（reducedMotion、槽數 17 vs 20）已由 #267／PR #268 修正，本基準 e2e 全過。

## 6. Gate C 移交清單（N3）— 均未標為通過

| # | 項目 | 負責角色 | 前置條件 |
|---|---|---|---|
| 1 | Android 實機／Gradle 建置（`android-spike:build`、`build:debug`） | QA／PO（具實機者） | 實機或模擬器、SDK、Gate B 完成 |
| 2 | 整隻貓人工視覺判定（含特寫件、靜態疊層、Rive 舞台實際渲染） | PO／獨立 QA | Rive 舞台可渲染環境；以 `WP-D-baseline` 為前基準 |
| 3 | 新治理功能破壞性測試：核准流程、狀態機、原圖替換、下游失效、回退、Legacy 缺 Prompt、新素材缺來源、重複遷移、路徑限制（ART-01-54）、授權政策 | 獨立 QA | Gate B 實作並通過 Code Review |
| 4 | intake 讀取 symlink／junction 行為（本次 I8 UNVERIFIED） | 獨立 QA | 可建立真 symlink 的環境（開發者模式／系統管理員） |
| 5 | Gate B 變更後以 `WP-D-baseline\baseline.json` 重跑 S11 比對 | Developer／獨立 QA | Gate B 合併候選 head |
| 6 | 獨立 QA 複驗本報告各項 | 非本人之 QA | Code Review APPROVED 的最終 head |
| 7 | 缺測試既有能力補測（損壞 PNG、intake 中斷清理、EISDIR、`rawSha256` 於 verify） | Developer（Gate B） | PO 授權範圍 |

## 7. 收尾檢查

- `git -C D:/temp_claude/art01-wt-r2 status --porcelain`：**輸出為空**（exit 0）；HEAD = `89afca04480d44e692fc65b365bea267e19e5703`。worktree 保留未刪。
- 未執行任何被禁指令（checkout/switch/restore/stash/reset/clean/rebase/mv/rm/add/commit/push）於 worktree 或主目錄；未存取 `docs/PO-step-by-step/`；未寫入 GitHub。
- 寫入 Dropbox 僅：`inventory\WP-D-report.md`、`inventory\WP-D-baseline\*`。

## 8. 對 ART-01 項目的建議狀態（僅列變動項）

| 項目 | 建議狀態 | 證據 |
|---|---|---|
| S10 shared_variants 可重建 | VERIFIED（原 PARTIAL／待驗） | §1：85 PNG＋manifest 完全相同，intake verify exit 0 |
| S10 exotic_flat_face 可重建 | VERIFIED（原 WP-C 不符） | §2：50 PNG＋manifest 相同；不符肇因為舊版腿部原圖 |
| ART-01-04／-40／-61 腿部原圖追溯 | GAP（維持並具體化） | §2：manifest 不記原圖目錄、verify 不查 rawSha256，同名原圖兩目錄不同版本 |
| ART-01-54 路徑限制 | PARTIAL | §3.2 #20：M10 手動通過，art-pipeline 無自動測試；留 Gate B |
| WP-08 損壞、中斷一致性 | PARTIAL（既有能力缺測試） | §3.2 #7、#22 |
| WP-08 原圖替換／下游失效／核准後修改等 9 項 | GAP，移交 Gate B/C | §3.2 #12–19、#21；m13 |
| S11 整隻貓前後一致 | VERIFIED（限 slot 像素；視覺判定移交 Gate C） | §4：三案例差 0；baseline 已存 |
| S11 相容性（test／typecheck／integrity／art／rive／web／android vitest／e2e） | VERIFIED（開發者自測，非獨立 QA） | §5：c1–c10 全 exit 0 |
| Android 實機、Rive 舞台視覺 | DEFERRED → Gate C | §6 |
