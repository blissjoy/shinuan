# GitHub Copilot 改善提案回覆

## 文件狀態

- **回覆角色：** GitHub Copilot｜獨立 QA
- **檢討對象：** `audits/ai-collaboration-tobe/03-copilot.md`
- **基準分支：** `ai-collaboration`
- **規格狀態：** 已核對目前 `AGENTS.md` 與 Master PRD 標題為 `v2.1.33`
- **本文件性質：** 只做獨立、批判性檢討；**不修改**正式治理規則、角色指令、派工範本或程式。
- **總判定：** 建議 1 `MODIFY`、建議 2 `ACCEPT`、建議 3 `MODIFY`、建議 4 `MODIFY`、建議 5 `MODIFY`、建議 6 `UNKNOWN`。

## 核心判讀

降低 Token、額度與 PO 協調成本不應靠縮短 QA、取消實測或以 CI／Developer 結果取代獨立判定。優先順位應是：

1. 減少重複載入與重複生成；
2. 把 SHA、命令、環境及退出碼資料化；
3. 只在需要重新驗證的風險面重跑；
4. 保留獨立 QA 必要的破壞性測試、異常路徑、回歸判讀與實測證據。

以下建議只涉及文件與工具的未來調整。實際修改前仍須 PO 核可，且所有新增自動化欄位都要證明可節省重讀或返工。

---

## 建議 1：CI 承接確定性測試，QA 核對同 Head CI 證據並獨立補測

**判定：`MODIFY`**

### 現行規則與證據

- `AGENTS.md` §5：Developer 自測不能取代獨立 QA；QA 不得只引用 Developer 測試結果作為通過證據。
- `AGENTS.md` §6：程式碼任務必須依 `Dev → Code Review(APPROVED) → QA PASS → PO R3-A`，且 Review／QA 對同一最終 Head SHA。
- `.github/copilot-instructions.md`：Copilot 的主要角色是獨立 QA，須在 detached worktree 實測，不能修改正式程式碼或 PRD 預期值。
- PR #178 R1 證明獨立 QA 可發現 Developer／Review 自測未涵蓋的阻擋：`INPUT_TYPE` 未使用造成 `typecheck` 退出碼 1；修正後 R2 才對新 Head PASS。
- PR #148 R2 證明 QA 必須判讀環境與產品結果的差異：TC-B1-04 雖涉及未由 PR 修改的模組，但全套命令仍退出 1，Copilot 判為 FAIL；R3 又把一個退出碼 0、但環境時效不成立的輪次判為 INCOMPLETE，而不是誤報 PASS。
- `PR #157` 證明有「環境無法執行」與「換執行者 Fallback」兩種不同狀態，不可由 CI 綠燈自動推導 QA PASS。
- 本次 `ai-collaboration` 分支目前未見 `.github/workflows/*`；因此「CI 負責確定性重複測試」目前是新設計，不能寫成已存在機制。

### 批判性檢討

建議方向正確，但「QA 核對 CI 原始證據、環境及覆蓋，再執行必要獨立測試」中的「必要」過於模糊。若可由 QA 派工逐案自行判斷，兩位 QA 可能對同類任務採不同最低實測量，反而增加 PO 仲裁與返工。

CI 證據也不會自動等於獨立 QA：

1. CI 與 PR code 可來自同一 pipeline／artifact；必須驗證 workflow 與產物的完整性。
2. CI 的 runner、timezone、OS、GPU、瀏覽器、電源或 CPU 與本機／產品情境可能不同。
3. 綠色 CI 不代表 AC 的語意、跨模組契約、錯誤路徑或破壞性輸入已被覆蓋。
4. CI 若在 Head 未變時補發 artifact，仍須區分 build provenance，不可把舊 artifact 套到新 SHA。

### 具體最小修改

**Before**

- QA 派工重複要求 Copilot 在每輪重新跑 typecheck、全測試、Integrity、E2E 或資產檢查。
- 報告分散命令輸出，人和 AI 都需重讀長日誌。

**After（待 PO 核可）**

- 為每個 AC 建立三欄：`evidence_owner`（CI／QA）、`minimum_independent_check`、`reuse_condition`。
- CI 可承接「與產品風險無關的確定性、可重現項目」，例如 lockfile 無異動、changed-file manifest、typecheck、非效能單元／整合測試、Integrity Guard、靜態 manifest 一致性。
- QA 不得省略：
  - 同 Head／Base／workflow provenance 核對；
  - 至少一項受變更風險驅動的獨立 probe 或定向回歸；
  - 本機／目標平台環境差異判讀；
  - 破壞性或錯誤路徑測試；
  - UI／動畫必需的可操作證據；
  - 最終 PASS／FAIL／INCOMPLETE 判定。
- CI 只能重用到「QA 可驗證該 artifact 的 Head SHA、workflow version、命令、退出碼與時間戳」為止。
- 如果 CI artifact 不可驗證或與 QA 可用環境不相容，QA 不得因額度壓力直接 PASS；改標 `BLOCKED` 或依正式程序執行 Fallback。

### 預計修改檔案

- `.github/copilot-instructions.md`
- `TEMPLATE-prompt-copilot-qa.md`
- `GUIDE-copilot-qa-runbook.md`
- 未來如建立：CI evidence collector／workflow（名稱待 PO 核可）

### 風險與驗證

- **風險：** CI 綠燈被誤當成獨立 QA；artifact provenance 不完整；只跑 Happy Path。
- **驗證：** 三案試行時比較 QA 是否仍能找到至少一項 CI 未涵蓋的風險；檢查 100% 的 PASS 報告都包含 Review／QA Head 與 artifact Head；刻意提供錯 SHA artifact，應被拒絕。
- **依賴角色：** CI／Repo Developer、Copilot QA、Reviewer、PO。

---

## 建議 2：精簡 Copilot 指令與 QA 文件，舊指南標歷史，驗證載入與 sandbox 可見性

**判定：`ACCEPT`**

### 現行規則與證據

- `.github/copilot-instructions.md` 是 Copilot 專用入口，指向 `AGENTS.md`。
- Copilot REPORT §3 指出 `GUIDE-auto-dispatch-copilot-qa.md` 與 `GUIDE-two-part-copilot-qa.md` 並存，兩者須區分版本與適用情境。
- `FIXED-BLOCKS.md` 同時包含多角色固定區塊；Copilot 任務只需要其中 `READ-RULES`、QA 必要固定區塊、角色／簽名及環境規則。
- Copilot REPORT 已把 63 份、255,235 字元視為**快照 corpus**，不是單次載入。歷史實際模型 ID、Token 與讀檔次數為 `UNKNOWN`／`UNAVAILABLE`。
- PR #157 顯示 sandbox 不只影響執行，也可能讓依賴安裝出現 symlink `EPERM`；這不是刪減文字即可解決的問題。

### 批判性檢討

精簡可以降低每輪上下文，但只有在下列兩件事成立時才能刪除文字：

1. 新入口能證明在 Copilot 主視窗與任務 sandbox 中可見；
2. 實際任務仍包含必要紅線，不因「參照另一份長檔」而恢復相同甚至更高的載入量。

在自動載入未驗證前，刪除 Protected PO Notes、禁止修改 PRD／正式程式、Git 權限、Developer 自測不等於 QA、固定 Head 等紅線，風險高於節省。歷史文件可移出現役索引，但不可刪除原始證據。

### 具體最小修改

**可刪：**

- Copilot 專用檔中重複複製的完整 AGENTS 條文。
- QA Part A／B 已由 `FIXED-BLOCKS.md` 生成的完全相同固定段落。
- 舊流程的操作敘述，但只在舊版明確標 `HISTORICAL` 後移出現役入口。

**可合併：**

- `.github/copilot-instructions.md` 保留一頁式「角色、禁區、門檻、載入與回報」。
- 兩部分 QA 的共用前置與完成訊號合併成單一來源；Part A／B 只保留差異。
- Copilot sandbox／symlink／CPU／tooling 預檢合併到單一 runbook，其他文件只引用穩定段落 ID。

**必須保留在最小入口：**

- 先讀 `AGENTS.md` 與核對 Master PRD；
- Protected PO Notes 禁止直接／間接存取；
- Code Review APPROVED 與 QA 同 Head；
- Developer 自測不替代 QA；
- 不改正式程式、不 commit／push／merge（QA 角色）；
- `PASS / FAIL / INCOMPLETE / BLOCKED` 誠實判定；
- 完整報告與 PR 上鏈要求。

### 載入驗證方式

建立一份只含非敏感探針的 QA startup check：

- 記錄是否看到 `.github/copilot-instructions.md` 的版本與短 hash；
- 記錄 sandbox 內 `LOCALAPPDATA`、workspace root、是否能看到必要規則；
- 不讀取或探測 Protected PO Notes；
- 若無法證明規則可見，回報 `UNKNOWN` 並保留任務提示中的必要紅線。

### 風險與驗證

- **風險：** 把長文移到另一個必讀檔，實際 Token 不降；sandbox 漏載；Copilot 入口與 AGENTS 版本不一致。
- **驗證：** 在正常主視窗與 sandbox 任務各做一次啟動驗證；記錄入口字元數、實際可見 hash；刪除前後比較三案實際可取得的用量。若平台無用量，節省只能標 `UNVERIFIED`／估算。
- **依賴角色：** Gemini／協調端、Copilot、PO。

---

## 建議 3：最小 QA 派工，Part B 只在觸發時生成

**判定：`MODIFY`**

### 現行規則與證據

- `TEMPLATE-prompt-copilot-qa.md` 目前包含規則、必讀、AC、已知事項、輸出／上鏈及結束訊號。
- `TEMPLATE-prompt-copilot-qa-partB.md` 是另外一份第二部分派工，會包含 Part A 交接與 Part B 的探索／判定責任。
- PR #178 兩部分 QA 都產生了實際完成訊號及完整報告；R1 先因 typecheck／空白問題 FAIL，R2 再對新 SHA PASS。
- Copilot REPORT 指出 63 份快照不代表單次載入，因此不應以 corpus 字元數計算派工縮減效果。

### 批判性檢討

建議第 3 點列出的欄位不足以保證防污染與誤判避免。至少還需要：

- Base SHA；
- Code Review APPROVED 留言及被審 SHA；
- 白名單／禁改路徑；
- 對 `dev/` 的明確讀取邊界；
- Protected PO Notes 的 0 觸及查核方式；
- Part A 完成訊號路徑與驗證格式；
- QA 報告輸出及 PR 上鏈要求；
- 依該任務有效的回歸／環境門檻。

只列 `風險` 也容易讓協調端把主觀文字當完整 AC。QA 必須仍能直接追到正式規格、Task Package 及 PO 決策，不能要求其從短摘要自行補規格。

### Part B 的客觀觸發條件

建議把 Part B 從「預先生成」改為「按風險／結果觸發」，但觸發器需先 PO 核可：

1. **觸發：** Part A 成功建立乾淨 detached worktree，`HEAD` 正確，依賴安裝不動 lockfile，且 Part B 需在 sandbox 內做探索、破壞性測試或產出判定。
2. **不重建：** Part A 已取得足夠 determinism、風險低且派工明確沒有需要 sandbox 補測的項目。
3. **必擋／不強行：** Part A 因環境 blocker 無法產生有效基線，先依規則 `BLOCKED/INCOMPLETE`；不因無 Part B 而把 QA 判為 FAIL 或 PASS。
4. **Head 變更：** 原 Part A／B 全部失效；先重跑 Code Review，再生成新 SHA 的 Part B。不可沿用舊 completion signal。
5. **修正輪：** Part B 派工只含前輪 Blocking ID、增量 diff、受影響 AC、必要 probe；但若 AC、Base、依賴或平台風險改變，回到完整範圍。

### Before / After

- **Before：** 同一 AC、紅線、角色、輸出與已知事項被複製到完整 Part A、Part B 兩份文件。
- **After：** 共用資料只存在於任務主索引或短固定區塊；Part B 僅生成「上一輪信號、增量風險、必要命令、判定／上鏈格式」。
- **不可只靠刪除：** 本任務獨有的正式規格定位、白名單及 PO 裁定仍須可追蹤。

### 預計修改檔案

- `TEMPLATE-prompt-copilot-qa.md`
- `TEMPLATE-prompt-copilot-qa-partB.md`
- `GUIDE-two-part-copilot-qa.md`
- `FIXED-BLOCKS.md`
- `check-dispatch-consistency.mjs`（如需機械檢查）

### 風險與驗證

- **風險：** Part B 省略必要上下文；舊 Part A signal 被誤用到新 SHA；把修正輪縮得過度狹窄。
- **驗證：** 腳本故意餵入不同 SHA、缺 Base／Review 證據、缺禁區欄位時必須 fail-closed；三案比較派工重複率與 QA 漏測數。
- **依賴角色：** Gemini／協調端、Copilot、Code Reviewer、PO。

---

## 建議 4：先驗證環境；無效環境停止重試；Fallback 記錄授權與獨立性

**判定：`MODIFY`**

### 現行規則與證據

- Copilot runbook 已要求檢查 `LOCALAPPDATA` 是否含 `Packages\sandbox.`，且記憶中的 QA 環境 gate 曾據此停止。
- PR #157：Copilot 在 sandbox 內遇 `pnpm` symlink `EPERM`，原生 sandbox 問題重跑仍失敗；其後 PO 以 D2 明確授權 Claude `qa` Fallback。
- PR #148 R3：PO D6 定義環境有效輪與 45 秒條件；CPU 負載高導致 48.89 秒，因此該輪 INCOMPLETE。Copilot 未終止其他工作程序。
- PR #178：worktree cleanup 受 sandbox `Invalid argument`，但不改變測試與 source-state 判定；此案例同時說明「環境清理失敗」與「QA 驗收失敗」要分開記錄。
- `AGENTS.md` §6：Fallback QA 不得自行降低標準，且須在 Code Review 後對相同 Head 執行。

### 批判性檢討

「停止無效重試」正確，但過早單次判 BLOCKED 也可能把短暫資源爭用誤當永久 sandbox blocker。應建立有限的、不可任意重複的重試分類：

- **可確定硬阻擋：** 已知 sandbox 路徑加上 EPERM／worktree 或 symlink policy 拒絕，且工具／規則指定的必要操作仍受影響；不重試相同操作。
- **短暫負載：** 按既定條件等待與最多一次受控重取樣；無法恢復才 INCOMPLETE。
- **瞬時網路／工具失敗：** 可重試一次，但必須記錄不同原因，不得無限重試消耗額度。

Fallback 不能只填模型與角色，還須證明「未讀 Developer 自測、未承接 Copilot 污染結論、執行者與前一 Developer 不同」；Manager 整併報告不會讓 QA 測試結果自動變獨立。

### 具體最小修改

**新增固定 `environment-preflight` 區塊：**

- `HEAD / PR / review approval`；
- runtime 版本與 frozen install；
- sandbox 路徑／symlink probe；
- CPU／電源與效能測試有效性條件；
- UI／裝置／browser availability；
- 最大重試次數與改標狀態；
- Fallback 授權來源、執行者、模型、隔離位置、是否讀過 Developer 自測。

**狀態規則：**

- `BLOCKED`：必要工具或權限完全不可用，未完成實測。
- `INCOMPLETE`：已部分執行，但達不到任務有效性條件。
- `FAIL`：環境有效，產品或檢查實際未達要求。
- `PASS`：不是因為 QA 無法重測某項而將其視為通過。

### 風險與驗證

- **風險：** 一次短暫失敗就過早終止；反之又無限重試；Fallback 繼承 Developer 或前次 QA 結論污染。
- **驗證：** 以 PR #148／#157 資料做規則回放，檢查 sandbox EPERM 必停、CPU 短暫爭用只限一次受控等待、Fallback package 包含 PO 授權與獨立性宣告。
- **依賴角色：** QA 執行者、Fallback Manager、PO。

---

## 建議 5：腳本記錄 SHA、命令、環境與證據；Head 變動後按影響重驗

**判定：`MODIFY`**

### 現行規則與證據

- 現有 QA 報告已手動記錄 Base／Head、Review SHA、命令、退出碼、測試數與環境。
- PR #178 R1 與 R2 是不同 Head；R2 是在 R1 修正後經 Code Review 再 QA，不能沿用 R1 PASS／FAIL。
- PR #148 R3 同一 Head 重新 QA，環境性條件改變但 Code Review 仍有效；這與「Head 改變」是不同情境。
- UI／動畫資料在此 Copilot 三案例中沒有完整獨立驗收標準；PR #178 雖有 Web E2E，但不等於所有主觀視覺／動畫體驗都由 QA 判定。

### 批判性檢討

腳本化是合理的，但以下不能機械化掉：

- 受影響風險的判定；
- 測試綠燈背後是否驗證正確 AC；
- UI 畫面是否符合產品意圖；
- 例外條件是否應由 PO 裁決；
- 某次失敗是否是環境、baseline、PR regression 或正式規格問題。

「Head 改變時依影響重驗」若實作過度保守，會只因小文件改動而重跑長 E2E；若過度放寬，可能漏掉 build script、asset manifest、config 或 shared type 造成跨模組影響。因此只允許影響範圍明確且有可機械判定依賴圖的增量重驗；否則完整重驗。

### 可自動化欄位

- Base、reviewed Head、current Head、QA Head；
- review approval comment ID／HEAD；
- command、cwd、起始／結束時間、退出碼；
- node／pnpm／OS、sandbox／LOCALAPPDATA 摘要；
- artifact SHA／workflow version；
- 測試數、失敗數、效能數值；
- lockfile／worktree 狀態；
- REPORT／PR comment URL；
- 最終狀態與 Blocking ID。

### 不可只靠腳本判定的欄位

- AC 是否真的被測到；
- 破壞性測試是否足夠；
- 主觀畫面、動作、音效與產品體驗；
- CI 證據可信度；
- 失敗歸因及 PO 例外。

### Before / After

- **Before：** Copilot 手打長表格，容易漏 SHA、命令或退出碼，之後 PO 需對照多份報告。
- **After：** collector 先輸出短 machine-readable evidence（例如 JSON／Markdown summary）；QA 在其後只撰寫風險、差異、判定與必要反證。原始 log 保留，不要求 Copilot 重讀整份。
- **但：** collector 出錯時不得產生 success-shaped fallback；缺欄位必須失敗或 `UNKNOWN`。

### UI／動畫

- `EVIDENCE` 至少包含可辨識 build SHA 的實際畫面／錄影、操作步驟、裝置／瀏覽器、預期與觀察。
- 靜態 screenshot 只能證明某一 frame；動畫 loop、transition、遮罩與互動需實際操作或測試錄影／檢查。
- 主觀「好看、自然、符合品牌」由 PO 最終裁定，QA 只報事實與是否符合明文 AC。

### 風險與驗證

- **風險：** 報告器掩蓋原始失敗；collector 欄位完整但測試語意錯；增量重驗漏掉跨模組依賴。
- **驗證：** 注入錯 SHA、缺 exit code、artifact hash 不符、UI 截圖缺 build ID，均 fail-closed；三案驗證增量重驗不低於完整重驗的缺陷發現率，差距未達可接受前仍用完整重驗。
- **依賴角色：** QA 工具維護者、Developer／CI、Reviewer、PO。

---

## 建議 6：依實際免費額度與工具設計；不可猜方案；記錄模型／點數

**判定：`UNKNOWN`**

### 已知證據

- Copilot REPORT 的實際 token 為 `UNKNOWN`；沒有歷史 tokenizer telemetry。
- #178、#148 的 Copilot 報告未提供可查詢的精確 model ID。
- #157 的 Sonnet 5.5 是 Claude Fallback 的模型，不是 Copilot 模型。
- `MANIFEST-SUMMARY.md` 的 63,786–127,631 只是字元 ÷4～÷2 的粗估，不可當作 Copilot 訂閱額度、扣款或單次載入量。
- 本次檢討沒有可用的 Pro 到期日、Free 額度餘量、模型清單、cache／input／output 計價或帳號 entitlement 快照。

### 批判性檢討

「Pro 到期後以實際可用額度為準」本身正確，但目前無法判定 Pro 到期後會有哪些工具、模型或 fallback。也不可假設低成本模型一定可維持 QA 品質，因模型能力、上下文、工具可用性與 sandbox 都可能變動。

### 允許的最小方案

在不改治理前提下，建議只做 capability discovery：

1. 每次 QA 開始記錄：可用工具、可選模型、模型 ID、是否提供用量 telemetry；無法取得填 `UNAVAILABLE`／`UNKNOWN`。
2. 不以「免費／Pro」名稱推導 quota；只記錄本次平台明確回報的可用量與實際消耗。
3. 先用「確定性處理可由腳本／CI 完成」降低模型閱讀量，不以低成本模型取代高風險判讀。
4. 額度不足時依正式 PO 例外改用合格 Fallback QA，不降低 Review→QA 順序、同 Head 與獨立性。
5. 試行期間不預設任何節省比例；以相近複雜度歷史基準比較。

### 替代方案

- 若無 telemetry：只比較檔案／輸出大小、命令次數、審查輪次與首次可用成果時間，並標「成本 proxy」。
- 若平台不提供 model ID：維持 `UNAVAILABLE`，不猜「Copilot 某模型」。
- 若免費工具無法建立 detached worktree 或寫 PR evidence：停止為 `BLOCKED`，依 PO 使用 Fallback，不做成功形 fallback。

### 何時可由 UNKNOWN 改判

需要至少一輪同類任務的 capability snapshot、配額／模型可用資訊及可追溯 telemetry；如仍無資料，就保留 `UNKNOWN`，不能把估算包裝成事實。

---

## 未被原提案充分涵蓋的問題

### A. `CI PASS` 與 `獨立 QA PASS` 的界線尚未產品化

目前建議容易被理解為 CI 取代 QA 的重跑。需要在範本上明列 QA 必須保留的獨立動作，而不只寫「必要獨立測試」。

**建議最小解法：** 每個 Task Package 的 QA 區塊加 `minimum-independent-evidence`；至少包含一項破壞性／邊界／跨層測試，並由 QA 設定 `why this cannot be inferred from CI`。

### B. 增量重驗需要依賴圖，不宜只看 changed files

Head 後的小改動可能影響 shared type、manifest script、build output 或 UI asset URL。只依「修改檔不在測試模組」跳過重驗會漏掉跨模組回歸。

**建議最小解法：** 初版不做 aggressive incremental skip；先收集三案的影響類型與重驗資料。只有現有測試 dependency graph 或 owner-approved contract 可證明風險封閉時，才縮小。

### C. 文件精簡可能增加協調成本

把內容從一份長檔拆到多個短引用可能增加路徑查找、載入順序與版本衝突。省字元不代表省 token。

**建議最小解法：** 只允許「一個主入口＋一個角色入口＋一個任務 prompt＋一個風險範圍」，其他文件以唯一 authority 標識與非自動載入的歷史／參考分類。

### D. UI／動畫證據容易被主觀化

單張畫面或「E2E passed」不足以涵蓋轉場、循環、遮罩、合成層與實機性能。反過來，QA 也不應取代 PO 的產品品味判定。

**建議最小解法：** 分成 objective evidence（操作／frame／FPS／錯誤／裝置）與 PO subjective decision，兩段分開上鏈。

### E. 量測本身可能造成額度與流程污染

如果每輪為了量測 Token 而另外啟動分析 Agent、重讀完整 log 或生成多份統計，可能比節省還高。

**建議最小解法：** 由執行平台／工具在原本一次執行中寫出欄位；不要為量測再啟動獨立 AI 任務。沒有 API telemetry 就直接 `UNKNOWN`。

---

## 條文整理：可刪、可合併、可自動化、必須保留

### 可刪

- 同一固定區塊在 Copilot QA 主模板、Part A、Part B、每次 dispatch 中的完整重複副本；
- 已不再現行但仍混在現役索引的舊單次自動派工說明；
- 由腳本可從 Git／PR 取出的手寫 Head、Base、URL 或檔案清冊副本；
- 不提供執行證據、僅重述規則的長段「如何做 QA」敘述。

### 可合併

- `.github/copilot-instructions.md` 與 QA runbook 的啟動／sandbox 前置部分；
- Part A／B 的共用角色、紅線、完成訊號與上鏈格式；
- Review SHA／QA SHA／環境／命令結果的單一 evidence schema；
- 單次自動派工與兩部分 QA 的歷史說明，保留一個現行選擇入口。

### 可自動化

- Base／Head／branch／review approval 提取；
- PR changed-files 與白名單／禁區路徑核對；
- detached worktree 狀態、lockfile diff、command／exit code／duration 取得；
- `MANIFEST.csv` 檔案 SHA、大小、行數；
- CI artifact provenance 與 QA report machine-readable 摘要；
- QA completion signal 與 PR comment URL 的格式檢查。

### 必須保留

- Protected PO Notes 禁區與 `gitignore`／PR 清冊式核對；
- Master PRD 版本與 PRD 數值／公式保護；
- Code Review APPROVED → 同 Head QA → PO R3-A；
- Developer 自測不等於獨立 QA；
- QA 唯讀角色與 Git／正式規則權限邊界；
- 獨立探索、破壞性測試、環境有效性與 honest status；
- UI／動畫、跨模組與錯誤路徑的客觀證據；
- 原始 log／報告及不可重建的歷史證據。

---

## 三案試行建議

建議用下列三類做 Before/After 比較，不預設節省比例：

| 案型 | 比較重點 | 必守門檻 |
|---|---|---|
| 小型工程修正 | 派工字元、首次可測時間、QA 命令數、返工輪次 | 防止因過度精簡而漏掉 Base／Head／禁區 |
| 跨模組功能 | 增量重驗範圍、CI reuse、缺陷發現數、跨層契約 | 必須保留破壞性／跨層 probe |
| 美術／動畫 | 初次可用成果、實際 frame／video、裝置操作、PO 主觀裁定時間 | screenshot／E2E 不得單獨替代主觀驗收 |

每案記錄：

- 開工後需求／路徑問題數；
- 首次派工被阻擋／返工數；
- Code Review 與 QA 輪次；
- 首次可用成果時間；
- QA 是否完整完成；
- PO 協調輪次；
- 可取得的 model／token／cache／quota 事實；
- 無資料欄位標 `UNKNOWN`，估算欄位標 `ESTIMATE`。

---

## 需要 PO 裁定

1. **PO-1：CI 最低重用範圍**
   是否同意先只重用 non-performance deterministic checks，且 QA 每輪仍保留至少一項任務風險導向獨立 probe？

2. **PO-2：Part B 觸發規則**
   是否同意 Part B 只在前置預檢成功、且存在 sandbox 探索／破壞性測試／獨立判定需要時生成？

3. **PO-3：增量重驗條件**
   是否同意先保守執行：只有共享依賴 graph 與 AC risk map 能證明封閉時才縮小範圍；其他 Head 變更仍完整重驗？

4. **PO-4：Evidence Collector**
   是否授權後續另立 Issue／派工實作 machine-readable evidence collector？本階段不執行。

5. **PO-5：Fallback 模型與最低能力**
   是否先定義「角色、隔離與工具能力」，而不是固定特定模型名稱；實際不可用時依 PO 書面裁決。

6. **PO-6：量測口徑**
   是否同意沒有平台 telemetry 時只做 `UNKNOWN`，不得使用 cache read、檔案字元或估算當成實際額度消耗？

---

## 最終建議

原提案的方向可作為成本治理起點，但應避免把 CI、最小派工或低成本模型簡化成「減少 QA」。最有機會降低 Token 與返工的調整，是資料化 SHA／命令／環境證據、刪除固定文字重複、讓 Part B 真的只按客觀條件生成，以及在不確定時 fail-closed。

在上述機制被三案試行並證實不降低缺陷發現與獨立性之前，不建議先刪除現行 QA 紅線、獨立 probe、完整報告或正式 Review→QA→PO 門檻。
