> **署名：** AS-IS 盤點｜GitHub Copilot（VS Code Agent）｜模型 UNAVAILABLE｜2026-12-20 21:55（台北時間）

# ASIS-03：拾暖伴伴 GitHub Copilot QA 專屬盤點

## 1. 任務背景與證據範圍

本報告依 [blissjoy/shinuan#297](https://github.com/blissjoy/shinuan/issues/297) 的共用盤點及 Comment 3「ASIS-03：GitHub Copilot 專屬補充盤點」產出。盤點性質為唯讀 AS-IS；本報告未修改產品程式、規格、測試預期、治理流程或既有 Issue。

已核對：

- [AGENTS.md](../../AGENTS.md)；
- [.github/copilot-instructions.md](../../.github/copilot-instructions.md)；
- Master PRD 前述標題核對為 `Master PRD v2.1.33`；
- Dropbox 之 Copilot QA 操作手冊、QA 派工／報告範本；
- GitHub Issue／PR、QA 報告及近期 Repository 記錄；
- 本次實際執行環境及 `git status`／`HEAD`。

本次未存取 `docs/PO-step-by-step/`。起始主工作區位於 `exp/3d-filament-overlay-poc`，HEAD `1c45036f2ab4f8664352fe4b191ddd590347b2fb`，含既有未提交變更；本報告於既有 `ai-collaboration` worktree 補齊，不將上述既有變更納入 commit。

證據界線：許多正式規則可確認，但歷史執行者與模型名稱不一定留存完整可讀資訊。無可驗證證據者標 `UNAVAILABLE`／`U`，不推測。

## 2. 盤點原則

- 區分「文件規定」「實際執行」「具備但未使用」「不具備能力」。
- 只將實際執行過的指令、裝置、畫面或測試視為已具備證據。
- 不用「可以修改檔案」取代實際修改能力證明。
- 不把 Developer 自測、Review 意見或僅閱讀程式碼視為獨立 QA PASS。
- `VERIFIED` 表示有實測或可驗證證據；`PARTIALLY VERIFIED` 表示部分實測；`UNVERIFIED` 表示無充分證據；`UNAVAILABLE` 表示環境、權限或紀錄無法取得；`UNKNOWN` 表示不知也無方法確認。

## 3. AI 身分與執行環境

### 3.1 Copilot 補充盤點（A）

| 項目 | AS-IS |
|---|---|
| AI 服務 | GitHub Copilot；依目前執行介面可確認為 Copilot SDK 在 VS Code 中執行。 |
| 可確認模型名稱 | `UNAVAILABLE`。本系統未提供可查詢的實際 model ID；目前歷史 QA 報告多也未留下確切模型資訊。不得因「Copilot Free」推定模型。 |
| 執行環境 | 本次為 VS Code Agent（Copilot SDK）。目前不是單純 Copilot CLI；已可讀取本機檔案、執行 PowerShell、讀取 Git／GH、建立／修改文字報告及呼叫文件／圖像工具。 |
| Terminal／IDE | VS Code 工作區、Windows PowerShell；可使用 `git`、`gh`、檔案工具及受限終端機。 |
| 本機沙盒 | 本次 `LOCALAPPDATA=C:\Users\Joy\AppData\Local\Packages\sandbox.{...}\AC`，屬 OS 沙盒。依 QA runbook，沙盒開工時不得建立 worktree 或安裝依賴；本輪僅做唯讀盤點與文書交付。 |
| GitHub／Repository | 可唯讀查 `gh issue/pr`、Git history、diff 與分支；可在明確授權下建立／修改任務分支指定檔案並 commit／push，但不得自行 Merge、直推 master、修改保護區或改寫歷史。 |
| Dropbox | 可讀 `/tasks/`、`/templates/` 等已授權交接資料；本輪未寫入 QA Dropbox 報告，因是 Issue #297 指定的 Repo 報告交付。 |
|瀏覽器／App|無已驗證的 Windows App、Android App 或瀏覽器直接控制能力。本輪未啟動實機、無螢幕擷取或畫面操作證據。|
| Playwright／測試工具 | 有歷史實測證據：可執行或曾執行 `pnpm test`、`typecheck`、Vitest、Playwright、Integrity Guard、Node probes、`adb`；但這些能力由具體歷史輪次證明，不是本輪全部實際重跑。 |
|長時間測試|文件允許但無本輪實測。歷史有長 soak／效能輪次，並揭露環境超時與工作負載。|
|修改能力|QA 正式角色不得修改產品程式或預期值。本輪可寫報告但仍受指定分支與明列檔案限制。歷史 QA 曾修改／建立暫存測試與探針於 worktree，測畢清除。|

### 3.2 可存取資源與權限

|資源|讀取|寫入／執行／修改|
|---|---|---|
|Repository|可讀全文件、Git history、PR diff、工作樹，受 Protected PO Notes 排除|需任務授權；本報告只寫指定 audit 檔。不得修改正式產品程式、master 或保護區|
|Dropbox|可讀派工、模板、歷史 QA／開發交接|僅依派工範圍寫交接檔；本輪未寫 QA Dropbox|
|GitHub|可讀 Issue、PR、comment、branch；可使用已授權 CLI 操作|可於任務分支建立／commit／push；無自行 Merge／force push／直推 master 權限|
|Terminal|可執行唯讀及白名單指令|沙盒內受 OS 限制；安裝、worktree、adb、實機、破壞性流程須依 QA runbook 降級或 PO 核准|
|Browser／Windows／Android|未驗證直接操作|無本輪成功案例|
|Subagent|實際本輪未啟動|QA 派工文件規定不得自行切換模型或派遣 Subagent；額度告警需停止並回報|

**多步驟能力：** 可自主執行讀取、分析、編輯、git 查核及文書交付等多步驟流程。

**跨 AI 直接通訊：** 本輪無直接 AI 訊息通道；實際依 GitHub PR／Issue、Dropbox 交接檔及 PO 中介。

**Context／額度／切換：** 無可讀取的實際剩餘額度、Token 帳戶餘額或精確 context 上限。歷史上 QA 額度耗盡會產生 quota 檔／停止；帳號切換是否造成這個工作階段的上下文遺失無法確認。

## 4. 現有角色與責任

### 4.1獨立 QA（正式主要角色）

- **設定來源：** `.github/copilot-instructions.md`、`AGENTS.md` §6–7、`CLAUDE.md` §4、QA runbook、個別 QA 派工模板。
- **工作目標：** 在 Code Review `APPROVED` 後，於針對最終 PR head 的獨立 worktree 實測，判定 `PASS`／`FAIL`／`INCOMPLETE`。
- **負責範圍：** 核對版本、Base/Head、差異、AC、底線回歸、紅線與禁區、自主探索、破壞性測試及完整報告上鏈。
- **不負責範圍：** 不修改產品程式、不修改規格或驗收預期、不引用 Developer 自測作 PASS、不合併 PR、不自行增依賴、不進入 Protected PO Notes。
- **上游：** Gemini／Manager／PO 派工；外部 Reviewer 的 `APPROVED` 是進入 QA 的門檻。
- **下游：** PO 最終 R3-A；QA 報告交 Reviewer／Manager／PO。
- **輸入：** PR/Issue、派工包、Head SHA、規格定位、Code Review 結論、`po-decisions.md`；不得讀取本輪 `dev/` 作為 PASS 證據。
- **輸出：** 完整 QA 報告、逐項 `VERIFIED`／`FAIL`／`UNVERIFIED` 核對、至少兩項自主探索、結果留言及隔離／清理紀錄。
- **決策權限：** 判定 `PASS`／`FAIL`／`INCOMPLETE`；無 Merge 權、無豁免規格權、無新增 AC 權。
- **必須取得 PO 授權：** 任何超出派工範圍的環境、沙盒外操作、例外測試或工作區異常處理。
- **重疊責任：** 與 Reviewer 都核對 diff／AC／風險；與 Developer 都執行測試，但 QA 不能依 Developer 自測作為通過證據。

### 4.2 AS-IS 報告盤點角色（本單）

- **設定來源：** `blissjoy/shinuan#297` 的補充 Comment 3。
- **工作目標：** 對 Copilot 自身能力、角色、流程、治理、實證與額度限制建立可追溯報告。
- **負責範圍：** 唯讀盤點、只補 `ASIS-03-copilot.md`，不能代其他 AI 完成報告。
- **不負責範圍：** 不評定其他模型未提供的未實測能力，不修改既有 Issue／產品／流程，不建立改善任務。
- **決策權限：** 本輪可按專案明列格式產出報告；無角色變更、規格變更或 Merge 權。
- **重疊責任：** 與管理／審查角色都可能核對 Git／PR，但本輪交付物由 Copilot 唯一負責。

## 5. 實際工作流程

典型流程如下；每輪實際是否完整執行需依原始派工與報告逐項確認。

|步驟|觸發與輸入|實際動作／工具|驗證／不符合處理|
|---|---|---|---|
|接收派工|Gemini/Manager/PO 的 QA 模板、PR Head、Review `APPROVED`、規格定位|讀派工、角色規則、模板及目標 PR；核對模型不是 CLI、沙盒狀態|環境與派工隔離等級不一致時停止並回報 PO|
|開工 Gate|待測 PR 已通過 Code Review|核對 PRD 只前 3 行、Head/Base、審查 SHA、變更清冊、禁區不觸及|缺少資料或 Reviewer 未 APPROVED 不進入實測|
|建立隔離環節|沙盒外允許且派工授權|建立 detached worktree、安裝 frozen lockfile、確認 HEAD 與 clean status|沙盒內不得建立 worktree／安裝；失敗標 UNAVAILABLE/INCOMPLETE，不繞過|
|底線回歸|worktree 就緒|執行派工指定 typecheck、test、integrity、diff check|原始指令不可用時不得改等價指令判 PASS|
|範圍與紅線|Base/Head 已鎖定|對照 PR changed-files／diff；不得掃描 Protected PO Notes|清冊不一致或禁區命中必處理／停止|
|逐項 AC|派工包與實際 diff|逐行核對；區分實測、靜態閱讀與不在範圍|無充分證據不得宣稱 PASS|
|自主探索|完成 AC 後|獨立設計至少兩項邊界／破壞測試；沙盒等級限制探測形式|探索未實作或失敗不一定改整體判定，但須如實揭露|
|判定與報告|測試及探索完成|產出完整報告、判定、指令／輸出摘要、隔離狀態與角色分工|原始指令未成功即 UNAVAILABLE；涉及任何必要項未跑完整體 INCOMPLETE|
|上鏈與清理|報告完成|`gh pr comment` 全文上鏈；移除本輪 worktree；確認主工作區未受影響|清理失敗如實記錄，不以清理失敗直接改產品判定，除非派工另定|

重複讀取／重複分析存在於：不同輪次要重核同一 PR、Head 更新後複核、各模型彼此重讀規格與 diff、worktree 困難造成重建環境。已存在 mechanism 但可否用摘要或增量差異節省額度需逐案 PO／派工裁定。

## 6. 現有治理與防錯機制

以下依實際能取得的規範與歷史證據標示。

|機制|級別|說明|
|---|---|---|
|需求澄清|A|派工格式、規格定位表及 PO 裁定存在；Issue #297 明確要求揭露，不自行推測|
|派工前審查|B|QA 範本要求讀派工、Head、審查及規格；實際歷史有多輪完整核對，但少數報告仍暴露派工／環境不一致|
|主動質疑及反駁|A|QA 可在規格衝突、環境不符或證據不足時停止；歷史 #148、PR #133 對效能／環境限制如實退件或限制判定|
|技術可行性|B|runbook 有明確沙盒／安裝限制；本輪確認沙盒可阻擋 worktree，未進行實機可行性重跑|
|規格完整性檢查|B|歷史有逐項 AC；是否每輪讀全份規格不符合額度規則，通常依指定定位表|
|開工 Gate|A|歷史報告會核對 PRD、Code Review、Head、worktree；本輪有環境 Gate|
|依賴關係檢查|B|會核對 manifest／diff；跨任務排程、時間依賴多由派工人／Manager 管|
|RD 自測|A|有 Delivery Summary／Developer 自測資料；規範明定不得取代 QA|
|獨立 QA|A|有多份歷史 detached worktree、完整指令與判定；本輪未執行因不是目標 PR QA|
|自主探索與破壞性測試|A|歷史 #148、#157、#178 有自主 probe／破壞性邊界；本輪不適用|
|內部 Review|C|QA 任務不直接擔任 Reviewer；對歷史是否由內部角色審查本輪未全檔核對|
|外部 Review|A|流程規定 QA 後置於外部 Review；歷史 report 已核對 APPROVED|
|Blocking 管理|A|PASS/FAIL/INCOMPLETE 與 Blocking/Non-blocking 在歷史報告有區分|
|PO 驗收／Merge|A|QA 無 Merge 權；歷史明載最後由 PO／R3-A 決定|
|帳號切換／交接|B|有 quota／交接檔；精確上下文恢復與帳號切換成功證據不足|
|上下文恢復|B|可依 SHA、Dropbox 及 PR 留言重建；無通用自動恢復證明|
|模型選擇／額度管理|B|QA 模板要求揭露模型；歷史多份未取得模型 ID；quota 報告和停止規則存在|

## 7. 實際工作能力矩陣

|工作|模型能力|環境／工具／權限|成功案例|失敗／返工|協作需求|適合主責|額度／協調成本|證據信心|
|---|---|---|---|---|---|---|---|---|
|產品規劃與需求分析|可分析需求、拆 AC|可讀 Repo／Git／Issue；無規格定案權|本輪可執行文件盤點|無成功定案證據|PO／Gemini|協助，不主責|中／高|中|
|Game Design|可讀規則並追檢；可能推理公式|禁止改核心數值|無證明|無證明|Game Designer／PO|不主責|中／中|低|
|UI/UX 設計|可分析文字與截圖|無已證明實機操作／瀏覽器控制|無直接案例|無直接案例|設計／QA／PO|否|高／高|低|
|美術設計／素材生成|可讀圖片與分析規格|無本輪生成、瀏覽器或圖層工具實測|無直接 QA 案例|無直接案例|美術／PO|否|高／高|低|
|動畫與視覺品質評估|可讀報告／動態圖，理論上可描述|無實機或動態畫面證據|無|無|美術／實機 QA|否|高／高|低|
|技術架構設計|可跨模組閱讀與分析|可讀 diff，但無架構定案權|歷史跨模組 QA|無獨立架構成功證據|Architect／PO|協助|高／中|中|
|工程派工／拆解|可對照 AC、工具與依賴|只依明文派工；無 Manager 調度角色|本輪盤點交付|無派工成功證據|Manager／Gemini|否|中／高|中|
|Repository 深度分析|可跨檔搜尋、讀歷史與 diff|本輪已實際執行|多份 QA 差異核對|部分工作樹／sandbox 阻擋|單作可行|適合本輪型工作|高／低|高|
|程式開發／除錯|模型具備能力，但本 QA 角色禁止修改正式程式|歷史曾有暫存探針|無本 QA 正式 Dev 案|無|Developer|不主責|中／中|高|
|跨模組影響分析|可讀程式呼叫與清冊|可進行靜態／動態隔離；沙盒限制實測|歷史 PR #178、#133、#148|無法確認漏掉執行期缺陷|Reviewer／QA|適合協助或獨立檢核|高／中|高|
|測試設計／執行|可設計邊界、探索與破壞測試|歷史有 Vitest/Node/Playwright/adb|多份 PASS/FAIL/INCOMPLETE|環境和 sandbox 失敗案例|Review/Dev|可主責程序化測試|高／中|高|
|自主探索／破壞性測試|具備；歷史有自主 probe|沙盒等級限制；無破壞性 OS 沙盒實測本輪|#148/#157/#178|無新風險或環境阻擋|PO／派工人|適合受控隔離|高／中|高|
|Code Review|具備一般軟體審查推理|正式角色不自訂 Review；無獨立 External Review 權|無本角色成功證據|與 Reviewer 角色重疊風險|Reviewer|不主責|高／中|中|
|PRD/SPEC/Design 稽核|可指定段落逐項核對|只讀派工定位表，無定案權|歷史 AC 核對|規格不足或衝突需 PO 裁決|PO／Gemini|協助|高／中|中|
|實際 App 操作／視覺驗證|部分可透過報告及截圖判讀|無本輪直接 Windows/Android／browser 控制證據|歷史由 Copilot 報告記載實機，但執行者不是本輪可確認|無法確認畫面動態與實機操作|實機 QA/PO|不適合以目前能力主責|高／高|低|
|GitHub Issue/PR 管理|可讀及以授權 CLI 留言／產 PR|可 commit/push 但不合併|本輪 gh 查 Issue/Branch|無開新改善任務|PO/Manager|僅限授權操作|低／中|高|
|專案進度管理|可整理交接與狀態|無全域排程／決策權|可對狀態盤點|無自動化進度證據|Manager/PO|協助|中／高|中|
|文件管理|可讀寫指定 Markdown|依任務明列檔案；本輪只寫 ASIS-03|本報告交付|無文檔實審證據|Gemini/PO|適合指定報告|低／低|高|
|自動化／例行工作|可設計 Script、跑 CI 命令|無持續排程或無人執行權證據|Guard／測試已有管線|清理與依賴容易受 sandbox 影響|CI／Manager|可協助，不主責排程|中／中|中|
|長時間自主執行|可分段長時間執行|受額度、沙盒、裝置／人員介入限制|歷史 soak/report|環境負載／設備阻擋|PO／環境支援|有條件|高／未知|中|
|跨 AI 協調|可讀交接物、貼 PR 留言|無可驗證直接對話；由 PO、GitHub、Dropbox 中介|無本輪直接協調|無快速雙向通道|PO／其他 AI|不主責協調|高／高|低|
|帳號切換後接續|可依 SHA／交接檔重建|無兩帳號模型切換控制證據|無成功 Copilot 案例|UNKNOWN|PO|不適合假設無遺失|高／未知|低|

## 8. 最近及代表性執行證據

依最近可取得且具完整交接的案例選取，至少包含順利、返工／跨 AI 及環境阻擋：

1. **順利完成：PR #178／SHINUAN-RIVE-DATABIND-MIGRATE-2A**
   - 原始需求：Rive Data Binding 全量遷移、17 asset slots、manifest fail-closed、Web/Android 契約。
   - Copilot 工作：兩部分 detached worktree；Part A 底線回歸、Rive 及 Playwright；Part B 獨立 manifest／slot probe。
   - 結果：`PASS`，Blocking 0。
   - 問題／返工：沙盒內 Rive CLI／清理受阻；由實際 Part A 證據與 Node probe 補足，不自動改判。
   - 證據：PR [#178](https://github.com/blissjoy/shinuan/pull/178) 與其 QA 留言／歷史交接紀錄。

2. **失敗／環境不完整：PR #148／SHINUAN-BUG-PETNAME-01**
   - 原始需求：三輪受控全量回歸及 pet-name 失效存檔規則。
   - Copilot 工作：R2 發現全量效能門檻失敗並獨立探針；R3 一輪有效、一輪環境超時、未達三輪有效。
   - 結果：R2 `FAIL`；R3 `INCOMPLETE（環境）`。
   - 發現／返工原因：效能門檻與環境負載；不是直接證明本 PR 功能缺陷；後續需 PO／Developer 決定效能根因。
   - 證據：PR [#148](https://github.com/blissjoy/shinuan/pull/148) 與其 R2 `FAIL`／R3 `INCOMPLETE` 留言及交接紀錄。

3. **跨 AI 協作：PR #157／SHINUAN-BUG-SPIKE-LOGCAT-CLI-01**
   - 原始需求：CLI 參數解析及 log line 變更。
   - Copilot 工作：主視窗在沙盒中建立 worktree／安裝失敗，未完成獨立實測。
   - 障礙／交接：切換至 Claude `qa` 子代理；A 檔負責底線回歸、B 檔負責獨立探針；完整結論 `PASS`。
   - 問題：本例直接證明 Copilot 在沙盒失敗時不能越權繞過，且需靠其它 AI 接手。
   - 證據：PR [#157](https://github.com/blissjoy/shinuan/pull/157) 與沙盒診斷／Claude QA-A、QA-B 執行紀錄。

4. **實機受控驗證：PR #133／SHINUAN-ENV-ANDROID-RIVE**
   - 原始需求：Android Rive spike 的 C0～C8、effectiveness、life cycle、實機 visual evidence。
   - Copilot 工作：S21、兩種效能方案、adb、APK/build、測試、C7/C8、完整性與紅線核對。
   - 結果：`PASS — PARTIALLY VERIFIED`；release manifest 因 Hermesc environment 阻擋標 `UNVERIFIED`。
   - 問題：部分動態項依既定裁定 DEFERRED，沒有假設全部技術路線通過。
   - 證據：PR [#133](https://github.com/blissjoy/shinuan/pull/133) 與 R3 QA 留言／交接紀錄。

5. **Web／資產完整性：PR #88／SHINUAN-B1-01**
   - 原始需求：美術資產完整性、去背、錨點、四色預覽及基線回歸。
   - Copilot 工作：detached worktree、art verify、test、integrity、紅線與工作樹核對。
   - 結果：AC-1～AC-6 全 `VERIFIED`／PASS。
   - 問題：人工目視檢核不是本輪 QA 範圍，明確標示 PO／協調端核對。
   - 證據：PR [#88](https://github.com/blissjoy/shinuan/pull/88) 與其 QA 留言／交接紀錄。

本輪未重跑上述任一歷史測試；只讀原始交接／報告，故可證明歷史存在此類能力，不表示本輪仍能在相同環境立即重現。

## 9. 額度及工作效率

- 最消耗額度的工作：長 diff逐行閱讀、全量測試的長輸出整理、跨輪次重建 worktree／重新安裝、多輪同一 Head 的完整複審、實機 screenshot／影片及自主破壞探針。
- 重複分析：多輪 QA 要重新核對規格、diff、Head、Redlines、同一全量測試；跨 AI 也可能重讀相同派工及交接。
- 因其他角色交付不完整增加成本：需補齡審查版本、Head、不完整派工、漏交 QA file 或多輪澄清；歷史 report 有明示。
- 因自身執行缺陷造成返工：沙盒環境曾讓 Copilot 無法建立 worktree／安裝、導致回退給 Claude；工作樹或環境清理可能失敗並增加交接成本。
- 可由 Script/CI 完成：lockfile diff、PR changed-file 清冊、整體測試、typecheck、integrity、diff check、格式/控制字元掃描、部分 manifest／asset 比對及 Rive/Playwright pipeline。
- 不適合只由 Script 完成：規格衝突裁決、畫面動態／美感判讀、設備環境差異、無法取得證據時的判定、QA 與 Reviewer/Developer 意見衝突處理。
- 帳號切換／context遺失：Copilot 的精確跨會話上下文恢復機制未確認；多依 Git／PR／Dropbox。
- 實際 Token／額度數據：**UNKNOWN**。模型 ID、剩餘額度、成本與帳號切換損失沒有可驗證數據。

## 10. 自我職能評估

- **最適合主責：** 指定 PR 的隔離回歸、可重現的型別／測試／守門、PR 差異紅線核對、受控 Node／Vitest／E2E 自主探索、完整報告及清單化失敗歸因。
- **適合協助但不主責：** 跨模組影響分析、SPEC/Design 一致性稽核、環境診斷、技術可行性檢查、測試覆蓋分析。
- **不適合執行：** 修改正式產品程式、定案規格、核心數值／公式或驗收預期、合併 PR、讀取 Protected PO Notes、未授權依賴安裝、無隔離的破壞性測試、長期專案調度及無證據的實機／視覺結論。
- **角色與能力不匹配：**
  - 文件規定要求獨立 worktree；沙盒環境可能使這項能力不可用，需 fallback 或 PO 說明。
  - 正式角色要求揭露實際模型，但執行環境未必提供模型 ID。
  - 歷史環境曾可操作實機與 adb；本輪不代表持續可用。
  - 自主探索能力存在，但未必能直接操作所有 Windows／Android／browser UI。
- **責任重疊：** QA 與 Developer 都跑測試、與 Reviewer 都核對 diff／AC；流程依靠 Head/SHA、分工與不讀 Developer 自測來保持獨立。
- **責任真空／需補強：**
  - 沙盒外執行失敗時需要快速且可追溯的 fallback；
  - 精確模型／額度／Context 無法量化；
  - 視覺、動態動畫、裝置與 UX 需實機／人員驗證；
  - 長時間實機 soak 若沒有可控環境仍須標 UNAVAILABLE／INCOMPLETE。
- **已存在但未有效執行：** QA 要求的兩項自主探索、沙盒常開紀錄、完整報告上鏈與 cleanup 皆已有規範；實際上可能因額度、環境或派工不完整而缺席。
- **尚需其他角色提供：** 明確 Head/Review/派工、PO 裁定環境例外、Dev 交接之外的原始需求、實機／視覺驗證來源、模型與額度可觀測資訊。

## 11. 交付界線

本報告產出日期：2026-12-20（台北時間）。

- **產出環境：** GitHub Copilot SDK／VS Code Agent；OS 沙盒。
- **Repository SHA：** 報告所在分支目前以既有 `ai-collaboration` worktree 為基礎；主工作區起始 HEAD `1c45036f2ab4f8664352fe4b191ddd590347b2fb`，遠端 master 在盤點前為 `fb137888956c002e099f4a75f31e758de40e451e`。
- **Master PRD：** 已核對標題為 `v2.1.33`。
- **盤點結論：** `PARTIALLY VERIFIED`。文件規定與歷史實測證據充分，但本輪未實際重跑目標產品測試、未操作實機或瀏覽器、未取得精確模型／額度資料。
- **本輪 Git 操作：** 只在既有 `ai-collaboration` 分支新增指定 ASIS 報告，之後 commit/push；不修改既有未提交程式變更。
- **未確認事項：** 精確模型 ID、Copilot 免費額度於 2027 方案後仍可承擔的工作、跨帳號 Context 保留、實機直控是否持續可用。
  
## 12. 改進建議（依本次 AS-IS 證據提出，尚未執行）

1. **把 QA 環境可用性列為正式開工 Gate。** 在建立 worktree 或安裝前，確認執行模式、沙盒狀態、所需指令是否可用，以及是否具備指定裝置。任一必要條件不符即停止並留下明確原因；由 PO 決定改派到可用的獨立 runner 或其他 QA 執行者，不以替代指令或繞過沙盒方式追求表面上的 PASS。
2. **將可重複的底線檢查移交 CI／Script。** 型別檢查、全量測試、Integrity Guard、差異清冊、lockfile 與資產 manifest 核對等適合自動化的項目，應由固定環境產生可追溯結果；Copilot 將主要精力用在 AC 以外的邊界探索、跨模組影響判斷及測試結果解讀，減少重複啟動環境與重讀長輸出。
3. **統一 QA 證據格式並保留判定界線。** 每輪記錄 Base／Head SHA、執行環境、實際命令、退出碼、必要輸出摘要及未執行原因；清楚區分產品 `FAIL`、環境 `INCOMPLETE`、單項 `UNAVAILABLE` 和尚未測試。模型或額度資料無法讀取時明確標示未知，不要求 QA 推測。
4. **把實機與視覺驗收拆成明確的可執行範圍。** 指定裝置、解析度、操作步驟、截圖／錄影證據及由誰執行。沒有可用裝置或畫面證據時，將對應 AC 標為未驗證，而不是以程式碼檢視或 Developer 摘要替代實測。
5. **減少跨輪次重複讀取，但不降低獨立性。** Head 未變時可保存前輪已驗證項目的證據索引，讓複審聚焦於新增差異、前輪 Blocking 和受影響測項；Head 改變時仍須依變更影響重新驗證，且不得將上一輪結論直接沿用為本輪 PASS。

以上是根據目前文件與可查歷史案例提出的改善方向，尚未經 PO 裁定，也不代表現行流程已變更。
**角色分工：** `Dev=UNAVAILABLE / Reviewer=UNAVAILABLE / QA=GitHub Copilot（本報告盤點） / Merge 授權=PO`


