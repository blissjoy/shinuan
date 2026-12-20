> **署名：** TO-BE 改善檢討回覆｜Claude Code（AI Manager，VS Code 擴充套件主視窗）｜模型 claude-opus-5-5｜2026-12-20 23:16（台北時間）

# Claude 對〈拾暖伴伴 AI 協作改善檢討單｜Claude〉的回覆

| 項目 | 內容 |
| --- | --- |
| 檢討對象 | [`audits/ai-collaboration-tobe/02-claude.md`](../02-claude.md)（ChatGPT 網頁版提案，2026-12-20） |
| 基準 | `origin/ai-collaboration` `f121e76`；`origin/master` `fb13788` |
| 性質 | 只檢討、不實施。未修改任何正式規則、角色指令、範本、權限或程式碼 |
| 數據來源 | 本機 Claude Code Session 紀錄（207 主 Session／440 子代理，2026-11-20～12-20 UTC），方法見 [Claude 範本稽核 README](../../ai-collaboration-templates/claude/README.md) §2、§13。本回覆新增的數字都標「實測」或「估算」 |

## 0. 結論摘要

| # | ChatGPT 提案 | 回覆 | 一句話理由 |
| --- | --- | --- | --- |
| 1 | 長 Session 分段 | **MODIFY** | 方向正確，且是最大槓桿；但要改成「一輪一 Session＋主視窗也設壓縮門檻＋重工作交子代理」，否則只把負擔轉給 PO |
| 2 | Manager 派 DEV 前親自核對 | **MODIFY** | 接受開工 Gate；但「親自核對 PRD/SPEC/Design」與 READ-RULES 衝突。改為只核派工包引用的項目，並加跑基準測試；同時承認有一類問題 preflight 抓不到 |
| 3 | DEV 可再質疑、Manager 驗證交付 | **MODIFY** | 接受；但 Manager 不重跑子代理已跑過的全量測試，只核 diff 對 AC 與測試日誌；實際執行者署名要靠腳本，不靠自律 |
| 4 | 精簡 CLAUDE.md 等載入檔 | **ACCEPT（附具體清單）** | 新實測：子代理也載入整份 `CLAUDE.md`＋`AGENTS.md`，Manager 專屬規則每次都送給 developer |
| 5 | 模型分流 | **MODIFY** | 提案只談子代理，漏掉最大項：**互動主視窗 Manager 本身用 Opus，佔主 Session cache 讀取 90%** |
| 6 | 結構化交付、腳本生成 | **MODIFY** | 接受腳本化；「UI/動畫交付 Windows 可執行成果」不採用（Windows 不是產品線），改 Android 錄影／Web 預覽；「每輪只交 Blocking 對照」需與 DECISION-TRACE 調和 |
| 7 | 延用 usage 解析 | **ACCEPT** | 腳本已存在，只需移到 Dropbox `scripts/` 並在結案時執行 |
| 補 | ChatGPT 未考慮到的 6 項 | — | 見 §8 |

---

## 1. 長 Session 處理 —— MODIFY

**提案原文：** 以工作階段為界，完成 preflight、實作、修正或驗證後評估是否接續新 Session；試行警示門檻由實測決定；狀態檔只留必要欄位。

**證據（實測）：**

| 依最大前文分組 | Session 數 | 主 Session cache 讀取佔比 |
| --- | --- | --- |
| < 15 萬 | 159 | 14% |
| 15～30 萬 | 35 | 29% |
| > 30 萬 | **13** | **57%** |

- 互動主視窗（`claude-vscode`）佔主 Session cache 讀取 **90%**；Gemini 以 `claude.exe -p` 分段呼叫的只佔 10%。
- ART-03 R3（Session `8e83e519`）112 次請求，平均每次請求重送前文 **168,841**（實測），一個 Session 裡做了候選圖、修正 ×2、Rive 截圖 4 件事。
- 對照：同任務 R0～R2 由 `claude.exe -p` 各開新 Session，最大前文 9.7 萬～11.7 萬。

**為什麼要修改，而不是照單接受：**

1. 「完成一段後**評估**是否接續」仍是自律規則。實務上，PO 在同一視窗接著說下一件事，我就會接著做。#212、ART-03 R3 都是這樣變長的。規則需要**可觀察的觸發點**，不能只靠「評估」。
2. 每次開新 Session 的冷啟動成本是 4.1 萬～5.6 萬（實測第一次請求前文中位數），**不是零**。所以每次工具呼叫都重開也是錯的，這點 ChatGPT 判斷正確。
3. 互動主視窗目前**沒有設壓縮門檻**：`settings-fix.json` 的 `CLAUDE_CODE_AUTO_COMPACT_WINDOW=150000` 只對 `claude.exe -p` 生效，`developer.md` 的 `autoCompactWindow: 150000` 只對子代理生效。這就是 `f7f441e6` 能長到 964,516 的原因。這個技術缺口不需要靠 PO 或 Manager 自律來補。

**具體方案（before → after）：**

| 檔案 | before | after |
| --- | --- | --- |
| 新增 Repo `.claude/settings.json` 的 `env`（或寫入本機 `settings.local.json`） | 互動主視窗無壓縮門檻（預設約 40 萬才壓縮，`GUIDE-gemini-orchestrator.md` §3.1） | `CLAUDE_CODE_AUTO_COMPACT_WINDOW=200000`。值由試行決定，先取 20 萬：涵蓋 > 15 萬組的大部分情況，又不會一般任務就壓縮 |
| `CLAUDE.md` §7（向 PO 回報）追加一條 | 無 | 「一個 Session 只處理一個任務的一輪（開發、某輪修正、某次驗證）。該輪結束時，Manager 在 3 行回報第 3 行寫『建議開新對話接續：讀 `tasks/<ID>/dev/PROGRESS.md`』」 |
| `PROGRESS.md`（沿用既有檔，不新增檔） | 逐行流水帳 | 檔頭固定 6 行：Task/Head、已完成、未完成、裁定（D 編號）、證據路徑、下一步／阻塞（照 ChatGPT 欄位） |
| 讀圖、跑長流程 | 在主視窗 Read 圖片與長輸出 | 交給子代理，子代理只回報結論與檔案路徑（見 §8-3） |

**風險：** 壓縮會遺失細節（我在壓縮後只剩摘要）。對策是把狀態寫在 `PROGRESS.md`，不依賴前文。開新對話需要 PO 多貼一句話，這是 PO 的額外負擔，但很小。

**驗證：** 試行 3 案後，比較 > 30 萬前文的 Session 數與其 cache 讀取佔比（目前 13 個、57%）。

**依賴角色：** PO（決定門檻值、同意「一輪一 Session」的操作習慣；改 `.claude/` 屬 Claude 互動主視窗工作，需 PO 指示）。

## 2. 派 DEV 前的 Manager 核對（開工 Gate）—— MODIFY

**提案原文：** Manager 在派 DEV 前親自核對 PRD/SPEC/Design、Repo Base、實際技術棧、依賴、素材、測試基準、AC 與授權範圍；沿用 `blocked-questions.md`；精簡記錄 READY/BLOCKED。

**接受的部分：** 開工 Gate、沿用 `blocked-questions.md`、READY／BLOCKED 一行紀錄。這與我在 ASIS-02 §12.1 第 1 點的提案一致。

**要修改的地方：**

1. **「親自核對 PRD」與現行 READ-RULES v3 衝突**（`templates/FIXED-BLOCKS.md` READ-RULES 第 1 點：「Master PRD 只核對版本……不得整份讀入 PRD」）。改為：**只核對派工包引用到的檔案、函式、機制、素材是否存在於 Base**（用 grep，附行號），規格只讀定位表段落。
2. **ChatGPT 列的三個回歸案例，preflight 並不是都抓得到**，要誠實分類：

| 案例 | 問題 | preflight 抓得到嗎 | 需要的檢查 |
| --- | --- | --- | --- |
| UX-ADOPT-REVAMP Stage 1 | Android 靜態卡片走原生 Kotlin，不是 TS | **能**：grep 派工包點名的元件，看實際語言與檔案 | 存在性／技術棧 |
| ART-03 Q1、Q2 | 肉球特寫機制不存在；基準 SHA 不一致 | **能**（ART-03 R0 實際就在 7 次請求內停工，cache 讀取僅 374,503，實測） | 存在性／SHA |
| TEST-288 | 全量測試有超出授權的既有失敗 | **只有在 Base 上先跑測試才能** | 基準測試 |
| ART-DEV1 Q1 | schema 在 ajv strict 下無法編譯 | **不能**：要實際寫出 schema 並編譯才會發現 | 屬實作期可行性，只能靠早期 probe |

   因此 Gate 要分兩層：靜態核對（必做、便宜）＋**基準測試**（Base 上跑 `typecheck` 與派工包指定的相關測試，不跑全量，避免與「不得並行重負載」衝突）。設計型任務另加「最小 probe」（例如先編譯 schema 骨架），做法由派工包明列。
3. **已有同等機制，不新增檔案：** 結果寫在 `PROGRESS.md` 一行：`HH:mm PREFLIGHT: READY｜證據：<路徑:行號…>`，或寫成 `BLOCKED → blocked-questions.md`。不建立 ASIS-02 原先提議的 `preflight.md`（ChatGPT 的版本較省，採用）。

**修改檔案：** `templates/TEMPLATE-prompt-claude-dev.md` 紅線第 4 點。

- before：「動手寫程式前，必須先對本單派工包與對應 Design／契約提出批判性質疑……」（沒有產出要求）。
- after：在原文後加一句「派 developer 前，Manager 須在 `PROGRESS.md` 寫 `PREFLIGHT: READY|BLOCKED` 一行，附派工包引用項目的 grep 證據與 Base 上相關測試結果；無此行不得派工」。

**風險：** 多一步固定成本（估算 1～3 萬 Token）。對照：ART-03 R0 停工的總成本只有 37 萬 cache 讀取，而一輪退件修正是 270 萬～500 萬（R1、R2 實測）。

**驗證：** 試行中「開工後才發現的需求／存在性問題」件數。

**依賴：** 派工人（Gemini）的派工包需列出引用項目清單，否則 Manager 要自己推。

## 3. DEV 再質疑、Manager 驗證交付 —— MODIFY

**接受：** DEV 可再質疑、不得自行補產品決策；Manager 驗證而不是轉貼；保留角色隔離與實際執行者署名。這些既有規則都已有：`developer.md`「開始前」第 4 點、範本紅線第 4 點、`CLAUDE.md` §4「Subagent 回報是資料，不是結論」。**問題是執行，不是缺規則。**

**修改：**

1. **Manager 驗證的範圍要定義，否則變成重做一遍。** 目前子代理跑一次全量測試、Manager 常再跑一次（ASIS-02 §5 第 6 步）。改為：
   - Manager **不重跑**子代理已跑過、且留下日誌檔與退出碼的測試；只在 Head 變動後跑守門腳本一次。
   - Manager **必做**：逐條把 AC 對到「Head 上的檔案:行號或測試名稱」；檢查錯誤處理路徑有對應測試（G-1）；有不一致才退回。
   - 依據：#212 PR-3 的問題是「交付摘要照子代理報告彙整就寫 VERIFIED」，不是測試沒跑。
2. **「實際執行者署名」靠腳本，不靠自律。** 證據：PR #255 第 2～4 輪 commit 無 Claude 協作者標記，角色字串仍寫 `Dev=Claude Code`；PR #285、#286 同樣狀況（ASIS-02 §8.2、§8.3）。Claude 的 commit 本來就自動帶協作者標記，造成不一致的是其他執行者寫入同一分支。
   - 方案：在 `scripts/check-shinuan-integrity.mjs`（或 Dropbox 的 Codex 審查腳本）加一項——PR 角色字串寫 `Dev=Claude Code` 時，`base..head` 的 commit 至少要有一筆帶 `Co-Authored-By: Claude`；不符時提示必須加「角色變更」行。
   - **依賴 Gemini／Codex** 配合在自己的 commit 標示身分。

**風險：** 改 `scripts/check-shinuan-integrity.mjs` 是程式碼變更，需走完整 Dev→Review→QA；放在 Dropbox 腳本則成本較低，但不在 CI。由 PO 擇一。

## 4. 精簡載入檔 —— ACCEPT（附具體清單與新證據）

**新實測證據（本回覆新增）：** ART-03 R3 的 4 個 developer 子代理紀錄中，都出現 `CLAUDE.md` 標題「AI Manager（Claude Code）工作規範」與 `AGENTS.md` 標題（各 2 次），SessionStart Hook 則 0 次。也就是說：

- **子代理也自動載入整份 `CLAUDE.md`＋`AGENTS.md`**（估算約 6,300 Token），其中包括「你是 AI Manager」「派遣 Subagents」等對 developer **不適用、甚至角色衝突**的規則。這把 README §3「`UNVERIFIED`」更新為 `VERIFIED`（4 個樣本）。
- 這段固定前置內容會在**每一次請求**重送：主 Session 11,893 次＋子代理 10,260 次＝22,153 次請求，× 約 6,300 ≈ **1.4 億 cache 讀取**（估算，約全期 cache 讀取的 5%）。單項不大，但它是固定成本中唯一能直接刪減的部分。

**可刪、可合併、可自動化、必須保留的清單：**

| 類別 | 條文（路徑:行） | 處理 |
| --- | --- | --- |
| **可刪（過時）** | `CLAUDE.md:42`「程式碼 PR 預設外部 Code Reviewer 為 ChatGPT」 | 改為引用 FIXED-BLOCKS ROLES v2（Codex CLI） |
| 可刪（過時） | `CLAUDE.md:57`「ChatGPT Code Review 派工單」 | 改為「外部 Code Review 派工單（依 `TEMPLATE-prompt-code-review.md`）」 |
| 可刪（過時） | `AGENTS.md:110` 角色表「ChatGPT」 | 同上（`AGENTS.md:99` 純文件雙段審查仍為 ChatGPT 外審，**保留**，需 PO 確認是否仍有效） |
| 可刪（過時） | `.claude/agents/developer.md:44`「不得修改 `tasks/` 狀態」 | 刪除（`AGENTS.md` §6 已停用 `tasks/` 五狀態） |
| 可刪（過時） | 自動記憶 `chatgpt-review-handoff-md.md`、整個自動記憶目錄 | 併入 D 槽記憶後清空，消除與全域 `CLAUDE.md` 的矛盾 |
| 可刪（已結案） | D 槽 `MEMORY.md` 索引中的 `task-120`、`task-179`、`task-200`、`task-212`、`task-cardload-01`、`pending-perf-a1` 條目 | 從索引移除（檔案保留供查） |
| **可合併** | 「禁止存取 `docs/PO-step-by-step/`」出現在 6 處 | `AGENTS.md` §1.1 為唯一權威；子代理 Prompt 與範本保留**一行**引用，不重述 |
| 可合併 | 防汙染（4 處）、模型分流（4 處）、3 行回報（3 處） | 各留一處權威，其餘改一行引用 |
| **可自動化** | 禁止 `git add .`／force push／stash 等 | `settings-fix.json` 已技術強制（僅 `claude.exe -p`）；互動主視窗尚無 deny 清單 → **文字必須保留**，直到互動模式也有等效 deny |
| **必須保留** | `AGENTS.md` §1.1 全文、§2 規格保護、§4.2 硬性禁止、雙門檻順序、獨立性條文 | 不動（檢討單約束） |
| **載入方式調整** | `CLAUDE.md` 的 Manager 專屬內容 | 方案 A：把 Manager 專屬段落移到 `.claude/agents/` 以外、子代理不會載入的位置，例如只由 Manager 讀的 `docs/` 檔。**但這違反檢討單「不得只把長文移到另一個必讀檔案」**，所以只在能證明子代理不再載入時才做。方案 B（建議）：在 `CLAUDE.md` 開頭加「若你是 developer／qa／reviewer／architect 子代理，§1～§7 不適用，只遵守 `AGENTS.md` 與你的角色檔」——不省 Token，但消除角色衝突。兩案都先在 1 個子代理實測載入內容再決定 |
| 載入方式調整 | SessionStart Hook 輸出 `00-START-HERE.md` 全文（估算 3,400 Token） | 改為只輸出 `MEMORY.md` 索引＋入口檔**路徑**；入口檔按需讀。依據：`claude.exe -p`（112 個 Session）在 worktree 執行時本來就沒有 Hook，任務照常完成 |

**驗證：** 改後抽 1 個互動 Session、1 個 `claude.exe -p`、1 個子代理，從紀錄比對第一次請求前文與載入內容（現值：55,682／41,417，子代理待測）。

**依賴：** PO 核准（`CLAUDE.md`、`AGENTS.md`、`.claude/agents/` 修改屬規則修訂）；Gemini、Codex、Copilot 確認 `AGENTS.md` 修改不影響其入口。

## 5. 模型分流 —— MODIFY

**接受：** sonnet 為一般 DEV 預設、opus 限高難度並記錄覆寫原因、haiku 做機械工作；ChatGPT 正確指出「46 次 opus developer 用量較高」未控制任務難度，不能直接推論模型浪費。

**ChatGPT 漏掉的最大項（實測）：** 主 Session 的 cache 讀取中，**opus 主導的 Session 佔 90%**，sonnet 佔 10%。這幾乎就是「互動主視窗＝opus」與「`claude.exe -p`＝sonnet」的分界。子代理模型怎麼調，影響都小於 Manager 本身。

- 現行規則只規定 `claude.exe -p` 的 Manager 一律 sonnet（`GUIDE-gemini-orchestrator.md` §3.1 模型選擇第 1 點）；**互動主視窗的 Manager 模型沒有任何規定**。
- 互動主視窗的 Manager 主要工作是派工、核對、git／gh 操作、回答 PO——與 `claude.exe -p` Manager 相同，後者用 sonnet 已能完成（R0～R2）。

**方案：**

| 檔案 | before | after |
| --- | --- | --- |
| `CLAUDE.md` §4 子代理模型自主分流後追加 | 無 Manager 本身的規定 | 「互動主視窗 Manager 預設 sonnet；PO 指定或遇高難度設計討論時改 opus，並在 3 行回報註記」 |
| `PROGRESS.md` 模型選擇行 | 手寫（135 個任務夾只有 8 個有） | 改由用量腳本從子代理 `meta.json` 自動產出（§7），手寫只補理由 |

**風險：** sonnet 對複雜跨模組判斷較弱，可能使返工增加，抵銷節省。試行中要比較返工率，不能只看 Token。

**UNKNOWN：** 訂閱額度中 opus 與 sonnet 的消耗權重。

**依賴：** PO（Manager 模型是 PO 對話體驗的一部分，需 PO 決定）。

## 6. 結構化交付、腳本生成 —— MODIFY

**接受：** 交付摘要、PR 內文、外審派工單共用結構化來源；腳本生成 SHA、diff 清單、指令、退出碼、時間、署名；AI 只寫語義分析。證據：Claude 範本稽核 README §9——`code-review-dispatch.md` 與 `prompt-codex-review-r1.md` 91% 相同；Codex R2 派工單與 R1 84% 相同；#212 的 Head 每變一次就整份重寫，每次 15 萬～20 萬 Token（記憶紀錄）。

**修改點：**

1. **「UI/動畫交付 Windows 可執行成果或影片」——Windows 部分 REJECT。** PO 已裁定「Windows 非產品線」（D 槽記憶 `po-platform-intent-2026-12-04.md`），產品是 Android 與 Web vertical slice。改為：
   - Android：`adb shell screenrecord` 錄 MP4（過去任務已有 adb 截圖流程，錄影是同一工具鏈）；
   - Web：`apps/web-vertical-slice` 本機預覽網址或錄影。
   - 「工程完成」與「PO 體驗驗收」分開——**接受**，並應在派工包把兩者列成不同 AC。
2. **「每輪修正只交 Blocking 對照與新證據」與 FIXED-BLOCKS `DECISION-TRACE v1` 衝突**。DECISION-TRACE 要求交付前逐條對照「含先前輪次已落實的」D 項，目的是防止修正改壞前輪（PR #180 9 輪的教訓）。改為：D 對照表由腳本從前一輪**複製**，AI 只更新本輪有動到的列；審查端照舊檢查全表。這樣既省重寫，也不丟掉防退化的保護。
3. **結構化來源放哪裡：** 建議 `tasks/<ID>/dev/delivery.json`（Dropbox），由腳本渲染成交付摘要、PR 內文、外審派工單三份。**這是新增檔案格式**，屬「資料格式變更」，需 PO 核准；替代方案是不新增 JSON，直接讓腳本從 `git` 與 `PROGRESS.md` 擷取。

**依賴：** Codex 審查腳本與 QA 腳本的維護者（現為 Gemini／Claude）；Gemini 的 QA 派工流程要能讀同一來源。

## 7. 延用 usage 解析 —— ACCEPT

**現況：** 解析腳本已由本次盤點寫成（本機暫存區），能分開 cache 讀取／建立、未快取輸入、輸出、主 Session 與子代理、模型、Session 與輪次。

**方案：**

- 把腳本移到 Dropbox `scripts/claude-usage-report.py`（不放公開 Repo：輸入是含完整對話的 Session 紀錄，只輸出數字）。
- 任務結案時由 Manager 執行一次，結果貼進交付摘要的一節「本任務 Claude 用量（Token 實測）」。
- 輸出必須註明：涵蓋本機哪些目錄；**另一帳號、其他電腦：UNKNOWN**；cache 讀取不等於訂閱扣量。

**風險：** Session 紀錄格式是 Claude Code 內部格式，版本更新可能改欄位，腳本要能報錯而不是靜默輸出錯誤數字。

## 8. ChatGPT 未考慮到的問題（主動補充）

1. **固定前置內容的成本與「請求次數」成正比，不只與 Session 數成正比。** 每次工具呼叫都會重送整段前文；22,153 次請求是實測。除了縮短前文，**減少工具呼叫次數**同樣有效：能合併的唯讀查詢一次做完、避免「小步試錯」。這點可寫進 `developer.md` 額度紀律。
2. **互動主視窗缺少技術性護欄。** `settings-fix.json` 的 deny 清單與 15 萬壓縮門檻只對 `claude.exe -p` 生效；互動主視窗（佔 90% 用量）兩者都沒有。這也是第 4 項「禁止指令文字必須保留」的原因。
3. **圖片讀入前文的成本。** ART-03 的 6 個 Session 共有 88 次讀取 `.png` 的工具呼叫（實測）。圖片一旦讀進主視窗前文，之後每次請求都會重送。對策：目視檢查交給子代理（看完即丟），主視窗只收結論；優先讀拼圖總表（`sheet_*.png`），少讀單張。
4. **SessionStart Hook 只在主 Repo 生效**（`.claude/settings.local.json` 未入版控，worktree 沒有）。同一個 Manager 在主 Repo 與 worktree 載入的規則不同。精簡時要決定「Hook 內容是否必要」：若必要，worktree 也應有；若不必要，主 Repo 也可以拿掉。
5. **子代理紀錄中出現主視窗的 PO 訊息。** 440 個子代理紀錄中，有 74 個含主視窗的 `queued_command`（例如 PO 在 R3 期間的口語回饋）。**這些訊息是否真的送進子代理模型前文：`UNVERIFIED`**（也可能只是紀錄檔的副本）。若屬實，會影響 `CLAUDE.md` §4「子代理防汙染」的有效性，也會增加子代理前文。需要專門的小測試確認，不應在未確認前下結論。
6. **額度用盡時的接手規則。** PR #255 由 Gemini 直接修程式，與 `GUIDE-gemini-orchestrator.md` §0「Gemini 不寫程式」衝突（ASIS-02 §8.2）。精簡流程時若不處理，角色字串失真會繼續發生；第 3 項的腳本檢查只能發現，不能預防。

## 9. 需要 PO 裁定的事項

| # | 事項 | 選項 | Claude 建議 |
| --- | --- | --- | --- |
| Q1 | 互動主視窗壓縮門檻 | A 20 萬（試行）／B 15 萬（同 CLI）／C 不設 | A |
| Q2 | 「一個 Session 一輪」的操作習慣（PO 需多開對話） | 採用／不採用 | 採用 |
| Q3 | 互動主視窗 Manager 預設模型 | A sonnet、必要時 opus／B 維持 opus | A，試行期比較返工率 |
| Q4 | `CLAUDE.md` 對子代理的處理 | A 移出 Manager 專屬內容（需先實測）／B 開頭加「子代理不適用」聲明 | B 先做，A 待實測 |
| Q5 | 實際執行者檢查放哪裡 | A `check-shinuan-integrity.mjs`（需完整 PR 流程）／B Dropbox 審查腳本 | B |
| Q6 | 結構化交付來源 | A 新增 `delivery.json`／B 腳本直接從 git 與 PROGRESS.md 擷取 | B（不新增資料格式） |
| Q7 | 視覺交付形式 | Android 錄影＋Web 預覽（取代 Windows 可執行檔） | 採用 |
| Q8 | `AGENTS.md:99` 純文件雙段審查「ChatGPT 外部獨立複審」是否仍有效 | 有效／已改 Codex | 待 PO 確認 |
| Q9 | 是否授權做一次「子代理是否收到主視窗訊息」的小測試（§8-5） | 授權／不授權 | 授權（唯讀，成本低） |

## 10. 試行與驗證建議

採檢討單指定的三案（小型工程修正、跨模組功能、美術動畫）。Claude 側可提供的實測指標：每輪主 Session／子代理的 cache 讀取、cache 建立、輸出，最大前文，請求數，模型，開工前 PREFLIGHT 結果，開工後才發現的問題件數。**不預設節省比例**；cache 讀取不等於訂閱扣量，換算關係 `UNKNOWN`。

## 11. 本回覆未做的事

- 未修改 `CLAUDE.md`、`AGENTS.md`、`.claude/`、Dropbox 範本、腳本或記憶。
- 未執行 §8-5 的測試。
- 上文的 before/after 是提案文字，實施前需 PO 統一裁定。
