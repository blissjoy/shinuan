> **署名：** AS-IS 盤點｜Codex（本機 Agent）｜模型 GPT-6（精確部署版本 UNKNOWN）｜2026-12-20 21:38（台北時間）

# ASIS-04　拾暖伴伴 Codex 工作現況

## 1. 任務背景

依 [#297](https://github.com/blissjoy/shinuan/issues/297) 與 [Codex 補充單](https://github.com/blissjoy/shinuan/issues/297#issuecomment-7886927371)，盤點外部工程審查、實際開發及本次自查。整體 **PARTIALLY VERIFIED**。五案十輪都有外審結果，兩案首輪通過。#285、#286 抓到實作缺陷，#286 也有一次可定位的誤判。不能用最後合併推算外審正確率。

## 2. 盤點原則與證據界線

- 本次 Windows PowerShell 工作區起始 HEAD 為 1c45036f2ab4f8664352fe4b191ddd590347b2fb，含未提交實驗變更。報告沿用 ai-collaboration 基準 ccb43a8499d536c43533c5707066af6e1964ef4e，遠端 master 查得 fb137888956c002e099f4a75f31e758de40e451e。兩處核對 [Master PRD](../../docs/PRD/AI_虛擬桌寵專案規格與需求書%20%28Master%20PRD%29.md) 標題 v2.1.33。此單未指定產品段落，未作全規格驗收。
- 規定取自 [AGENTS.md](../../AGENTS.md) §§1–7、全域 AGENTS.md、交接區 00-START-HERE.md、templates 下 GUIDE-codex-cli-review.md §3、GUIDE-codex-dev.md §§1–2 及實際派工單。私有來源只列相對識別，未公開手冊、機器位置或設定。根規範列 ChatGPT 外審，實際執行者按逐案署名認定。
- 已用 gh issue view、gh pr list/view、gh api、git rev-parse/log/show/diff、Get-Content、Select-String 核對原文、歷史與紀錄。依合併時間選最近五案，僅補一案辨識 Dev。歷史署名指 Codex 執行紀錄，無法證明是同一登入、模型或對話。未重跑產品、測試、CI 或觀察實機，未讀保護區。未找到證據均保留 UNKNOWN。

## 3. AI 身分與執行環境（補充 A）

OpenAI Codex，本輪為可多步執行的本機 Agent，前端究竟由 IDE 或 CLI 啟動未核實。歷史五案為 Codex CLI，紀錄有 gpt-6-luna，#293 R3 另有署名解析爭議。兩種環境分開判斷。

|資源|本輪實際或可用能力|寫入、執行及限制|
|---|---|---|
|本機 Git、PowerShell、檔案編輯、診斷|可讀授權原始碼、歷史、Base/Head、跨模組搜尋、比對 PR 差異。#285 兩 Head 間 scripts/tests 實查 6 檔 +269/−49|未取得全庫無限制閱讀權。本單只交付報告，程式寫入限另授權 Dev。例行外審唯讀|
|GitHub|gh 讀 Issue、PR、留言、分支成功。可由 Git 操作任務分支|本單限指定檔 commit/push。開 PR、改 Issue、留言須個別符合任務。外審由外層腳本張貼。無自行合併權|
|Dropbox|本機同步區可讀派工、報告、log，未證實雲端同步完整|本輪未寫。交接檔限指定目錄。連接器列出不代表有遠端寫權|
|測試、建置、App|終端可呼叫現有工具，#283 有 Node 自測紀錄。可設計最小重現|外審不安裝、建置或跑測試。Dev 安裝需明列套件授權。獨立重現產品 Bug、啟動 App、裝置控制本輪 UNVERIFIED|
|圖像、網頁及其他工具|有看圖、生成、網頁查詢、影片分析、排程及文件工具入口，本單未使用|可分析所給畫面，透過程式量測 PNG、透明度、遮罩與圖層定位。未驗證 Rive 編輯、動畫播放、互動瀏覽器及實機操作權。工具入口不證明服務已授權|
|代理及延續|可依授權啟動、傳訊給同一工作階段的子代理，本次未啟動。跨供應商靠 PO、派工檔、PR 或腳本|未證實可直接控制 Gemini、Claude 或 Copilot。可連續執行多步，無跨帳號自動繼承、無限背景執行或固定可用時數保證。上下文上限、剩餘額度及切換損失 UNKNOWN|

## 4. 現有角色與責任

|角色與來源|上游、輸入與目標|責任、輸出與下游|決策、排除及重疊|
|---|---|---|---|
|外部獨立 Reviewer，AGENTS §§5–7、#297 留言、§8 五案|PO／派工人、Dev 提供裁定、規格定位、交付摘要、Base/Head，判斷此版能否通過審查|核對需求、差異、呼叫端與測試覆蓋，交署名判定、位置、影響及兩級清單給派工人、Dev、QA|可退件或批准審查。規格衝突、豁免、合併交 PO。與內審及 QA 重疊於核對 AC，不修同單、不簽 QA|
|改派 Developer，[#283 D13](https://github.com/blissjoy/shinuan/pull/283#issuecomment-7834999306)、Dev 手冊|PO／派工人給核准範圍、既有分支、上游整合要求|實作、修正、自測、交付差異與未驗項，交獨立 Reviewer、QA 或 PO 核准例外|範圍內選實作方式，新增 CI、擴範圍、依賴與例外須 PO。與 QA 共用測項，不能自審。手冊標示未實測與個案已執行並存|
|本次盤點人，#297 §11|PO 給共用問題及補充單|交付本 Markdown 與分支提交給 PO，與 Reviewer 共用追證能力|限盤點自身，無權代其他角色背書、改制度或開改善單|

## 5. 實際工作流程（補充 B）

下列為規定與樣本可見步驟。每輪是否完整執行所有動作無法逐項證明。

|觸發與輸入|讀取、工具、動作與產出|通過條件、失敗處理及介入|重複處|
|---|---|---|---|
|收到派工|讀全域及 Repo 指引、入口、角色單，用 PowerShell 查 PRD 標題、任務與角色|版本吻合、角色不衝突才續行。缺角色只讀，衝突問 PO|每個新工作階段重讀|
|Dev 改派|讀 PO 決策、指定規格、基準與依賴，用 Git、編輯器、Node 實作、自測，列 D 對照、結果、待決、分支與 PR|逐項對 AC，失敗修正重測，越權或不明交 PO。#283 有未驗項及例外|與 CI、QA 部分重跑|
|交付送審|派工人核對模板、摘要、待決與審查版本，CLI 讀派工包、po-decisions.md、delivery-summary.md|資料不足要求補件，Head 不符不核准。#293 追加裁定後再審|重查簽名、D 項|
|首輪|git status/rev-parse/diff、搜尋呼叫端、讀定位表所列 PRD／SPEC／Design、測試與資產引用，逐項對 AC 及禁改範圍|查完整派工需求含未改但受影響處。定位不足按需展開並揭露，不全面審無關舊債。#290 僅核版本|與 Dev、內審重看規格|
|出判定|列全部問題、檔行、影響、依據、Head 與驗證界線，腳本留 log、貼 PR|確定違反 AC、裁定、範圍或有重大回歸列 Blocking，CHANGES REQUESTED。疑點列 Non-blocking，交派工人處理。無阻擋且證據足才 APPROVED，無法核實留 UNVERIFIED|腳本再驗署名與結果|
|修正或補證|讀前輪報告、兩 Head 增量、相關呼叫端及受影響 AC，核舊 D 未退化。同 SHA 查新文件和原阻擋|新發現舊問題標前輪漏列。未解退回，衝突交 PO。#286 R2→R3 同版複核|避免全庫重讀，不能省略影響面|
|審查後|程式單交獨立 QA，按同 Head 工作樹實測，PO 看結果決定合併。文件單內審先行再外審|外審通常早於 QA，未例行核後續 QA 原始證據。換 Head 重走雙門檻，例外看書面裁定。#293 僅 Part A|QA 再驗 Head、AC、測試|

## 6. 治理與防錯機制

A 有規定及執行證據，B 有規定但執行不完整，C 有規定未見執行，D 未見規定但有實作，E 確認不存在，U 無法確認。按機制個別評估，A 不表示每案均完整。

|機制|級別|依據與限制|
|---|---|---|
|需求澄清、主動質疑|A|#293 R1 退回 skip 條件，D09 明定例外|
|派工前審查|B|#290 有送審單，#293 送審後仍補 AC，未證實各輪先檢完|
|技術可行性|A|#283 Windows 測試與 CI，限該環境|
|規格完整性|B|#286 有對照架構文件，R2 讀反條件|
|開工 Gate|A|#295 核版本、Head、檔案範圍|
|依賴關係|A|#285 跨清冊、循環及反向影響，未證所有任務排程依賴|
|RD 自測|A|#283 交付指令及測項，未驗部分明列|
|獨立 QA|B|#290、#293 有 Part A，依裁定略 Part B。#285、#286 未從留言核實完整 QA|
|自主探索|A|#285 追蹤原圖讀取路徑，屬靜態探索|
|破壞性實測|U|未見 Codex 實跑隔離破壞測試的證據|
|內部 Review|A|[#295 內審第二輪](https://github.com/blissjoy/shinuan/pull/295#issuecomment-7867352268)|
|外部 Review|A|五案十輪，見 §8|
|Blocking 管理|B|#285 逐條修正，#286 誤退，#293 D 表後補|
|PO 驗收|A|#293 有具名採認及合併授權，不能推論產品體驗已驗收|
|帳號切換|U|無切換前後同任務紀錄|
|工作交接|A|#293 D10 換人追加具名附錄|
|上下文恢復|A|#293 R3 依前輪及 D08–10 接續，無法證明跨帳號恢復|
|模型選擇|B|CLI 有指定與實際欄，#293 R3 署名格式觸發異常|
|額度管理|B|有 token 紀錄及他方額度中斷交接，無 Codex 帳戶餘額對帳|

## 7. 實際工作能力矩陣

模型欄描述可做的推理或產物。工具欄的「可」指有入口，未驗者不推論操作成功。例證編號連到 §8，— 表示樣本無成功或失敗證據。成本依讀取量、輪次與協調方定性估計，非帳單。信心只及於該列已觀察工作。協作欄列必要協作者，單作代表分析本身可獨立完成。

|工作|模型能力|環境、工具與權限|成功|失敗或返工|協作|適合主責|額度／協調|信心與來源|
|---|---|---|---|---|---|---|---|---|
|產品規劃與需求分析|拆 AC、辨矛盾|可讀需求，無定案權|293 澄清|286 誤讀|PO|分析可，規劃否|中／高|中 293|
|Game Design|推演規則|可讀公式，禁改平衡|—|—|設計、PO|否|中／高|低 AGENTS §2|
|UI/UX|追樣式與狀態|可讀 CSS，無本輪操作證據|293 token 核查|—|設計、QA|限實作檢查|中／中|中 293|
|美術及生成|描述、比圖|有生成入口，未用|—|—|美術|否|未知／高|低 §3|
|動畫與視覺品質|逐幀找異常|有影像工具，未驗播放器|—|—|美術、QA|否|高／高|低 §3|
|技術架構|推演狀態與邊界|可讀架構與程式|286 R1|286 R2|架構負責人|局部可|高／中|高 286|
|工程派工拆解|列依賴和驗收|可草擬，無調度授權|283 送審|—|派工人|協助|中／高|中 283|
|Repo 深度分析|追資料流|Git、搜尋，限授權區|285|283 漏路徑|單作|限界內可|高／低|高 285|
|程式開發除錯|補實作與測試|Dev 授權可寫可跑|283 R3|283 R1|獨立審查|有條件|高／中|高 283|
|跨模組影響|追呼叫與清冊|可讀原始碼與歷史|285、290|283 重建|單作|可|高／低|高 283|
|測試設計執行|設計邊界、跑測項|Dev 可用 Node，外審禁跑|283 自測|283 覆蓋缺口|QA 另驗|限自測|中／中|高 283|
|探索與破壞測試|推演例外|可靜查，破壞實跑未授權|285 靜查|—|隔離 QA|限探索|高／中|中 285|
|Code Review|連結 AC、程式、證據|唯讀 Git|285|286 誤擋|Dev 回修|可，須獨立|高／中|高 §8|
|PRD／SPEC／Design 稽核|逐條對照|定位段落可讀|286 §4.1|286 R2|PO 裁定|限指定段|高／中|中 286|
|實際 App 與視覺|分析截圖|控制端未驗|—|—|實機 QA|否|未知／高|低 §3|
|GitHub 管理|整理差異與送審|gh 可讀，寫限任務|297 查詢、283 送審|—|派工人|限授權操作|低／中|高 §2、283|
|專案進度|整理阻礙|可讀歷程，無全局決策權|283 待決清單|—|派工人|否|中／高|中 283|
|文件管理|比對版本與索引|Git 可讀，限指定檔寫|295|283 數量修正|文件負責人|局部可|中／低|高 295、283|
|自動化例行工作|分析 CI、寫腳本|Shell 可用，排程未授權|283 CI|283 D11 待決|PO|限核准腳本|中／中|中 283|
|長時間自主|分段處理|可多步，跨時段未驗|十輪各自完成|—|中斷需交接|限單輪|高／未知|低 §9|
|跨 AI 協調|整理追證與交接|可讀 PR，未驗直接通訊|293|293 補附錄|Gemini、PO|限交接|中／高|高 293|
|換帳接續|依 SHA、紀錄重建|可讀交接，無帳號控制權|—|—|PO|未證實|未知／高|低 §6|

## 8. 實際執行證據與 Reviewer 品質（補充 C）

五案均已合併，以下短碼為 PR 最終 Head。括號列本機交接區 tasks 下的任務識別，可由各案 review/codex-review-rN.log 的 tokens used、elapsed 及 PR 留言交叉查找。

1. [#295](https://github.com/blissjoy/shinuan/pull/295)（SHINUAN-DOCS-294，87c723b）。整編全批次美術提示目錄。Gemini 兩輪內審後，Codex 比對單檔、索引、來源節與行尾，[R1 通過](https://github.com/blissjoy/shinuan/pull/295#issuecomment-7867391932)。外審未要求返工，不證明圖像成品質量。
2. [#293](https://github.com/blissjoy/shinuan/pull/293)（SHINUAN-TEST-289，9dff0b6）。修復基準測試及重載時限。[R1](https://github.com/blissjoy/shinuan/pull/293#issuecomment-7843128608) 查七檔、skip 與命名，[D08–09](https://github.com/blissjoy/shinuan/pull/293#issuecomment-7843242153) 澄清 Windows 例外。[R2](https://github.com/blissjoy/shinuan/pull/293#issuecomment-7843328853) 缺新增裁定對照，Claude 額度中斷，Gemini [補附錄](https://github.com/blissjoy/shinuan/pull/293#issuecomment-7843474450)，[R3](https://github.com/blissjoy/shinuan/pull/293#issuecomment-7843528593) 原 SHA 通過。[QA](https://github.com/blissjoy/shinuan/pull/293#issuecomment-7846520439) 與 [PO 採認](https://github.com/blissjoy/shinuan/pull/293#issuecomment-7860028876) 有別於外審。兩次返工均未改程式。
3. [#290](https://github.com/blissjoy/shinuan/pull/290)（SHINUAN-TEST-288，c43f577）。補 compositing 目錄、時限及型別錯誤。Codex 查五檔、對照資產 URL 與測試納入範圍，[R1 零問題](https://github.com/blissjoy/shinuan/pull/290#issuecomment-7841906056)。[QA 紀錄](https://github.com/blissjoy/shinuan/pull/290#issuecomment-7842242632) 僅 Part A，未把審查批准當成完整實測。
4. [#286](https://github.com/blissjoy/shinuan/pull/286)（SHINUAN-ART-DEV4，236ddcc）。資產發布閘門。[R1](https://github.com/blissjoy/shinuan/pull/286#issuecomment-7837700404) 發現非 formal 有 runtimeRef 被跳過，Dev [修正並補測試](https://github.com/blissjoy/shinuan/pull/286#issuecomment-7837744601)。[R2](https://github.com/blissjoy/shinuan/pull/286#issuecomment-7837786675) 把 review/prompt-code-review-r2.md「新增測試覆蓋驗證」的非 formal 無引用誤讀為 formal 無引用，錯列矛盾，另記任務包缺件。[R3](https://github.com/blissjoy/shinuan/pull/286#issuecomment-7837849136) 同 SHA 通過。依留存派工版本判斷為自身錯誤 Blocking，造成不必要澄清，無證據因此改碼。
5. [#285](https://github.com/blissjoy/shinuan/pull/285)（SHINUAN-ART-DEV2，381cebe）。擴充 art:verify 與路徑檢查。[R1](https://github.com/blissjoy/shinuan/pull/285#issuecomment-7836297943) 找到候選檔未逐一驗證及大小寫警告缺漏，開發者修改六檔，[R2](https://github.com/blissjoy/shinuan/pull/285#issuecomment-7836437110) 核對讀取順序、呼叫端與測試後通過。未獨立執行重現。

補樣 [#283](https://github.com/blissjoy/shinuan/pull/283) 僅辨認 Dev 能力。Codex 整合第六份 pattern_masks 清冊，[交付](https://github.com/blissjoy/shinuan/pull/283#issuecomment-7834221600) 記載完整性檢核及指定測試 136/136，明列未做全量重建。[Gemini R1](https://github.com/blissjoy/shinuan/pull/283#issuecomment-7834554259) 抓到 s4b 重建漏接，後續 [修正](https://github.com/blissjoy/shinuan/commit/69afb67)、[更正數量](https://github.com/blissjoy/shinuan/commit/3855101)，由 PO D13 採例外。這是 Dev 漏項，不能算成 Codex 外審漏判。

**品質界線。** 五案未找到可證實批准後漏判的產品缺陷或要求無用程式修改的紀錄。#286 R2 缺件後，R3 是否補齊原任務包未確認，不能保證證據完整。#290 的 PARTIALLY VERIFIED 有明列限制，單憑此字樣不足認定錯批。#293 署名格式與 #295 貼文路徑告警顯示自身交付檢查有缺口。#295 與內審重看文件，#290 與 QA 重核範圍，執行深度不同。無對照實驗證明任何工作只有 Codex 能完成。

## 9. 額度與效率

|PR|各輪 CLI tokens used|各輪 elapsed 秒|
|---|---|---|
|295|68,314|97|
|293|73,505／61,477／72,486|134／111／89|
|290|42,655|61|
|286|92,979／65,551／61,187|157／104／115|
|285|89,373／85,989|140／123|

十輪合計 **713,516 tokens**，其中五輪複審 346,690。最高單輪 #286 R1，最高整案 #286 共 219,717。#286 誤判後 R3 記 61,187，這一輪也查了其他項目，不能全算浪費。#293 同 SHA 仍重查版本、範圍與 D 項。交付資料未同步增加追證，#283 自測漏重建增加修正。Git 差異、行尾、署名格式、檔案白名單、測試及清冊重建可由 Script／CI 執行，例外解釋與驗收仍涉及人員判斷。快取、帳單、實扣額度、帳號切換造成的遺失、本輪盤點用量均 UNKNOWN。

## 10. 自我職能評估（補充 D）

|定位|適配與工具條件|獨立性與成本|成功證據或缺口|
|---|---|---|---|
|外部工程 Reviewer|最適合主責，有版本與規格可追|必須排除自身 Dev，成本高|#285，#286 有反例|
|架構顧問|局部狀態推演、文件對照|提供意見，PO 定案，中高|#286 R1，無整體架構交付證明|
|疑難 Bug 分析|適合靜態追因，動態需另有環境|可獨立定位，高|#285，未證獨立重現|
|獨立 QA|目前不主責，需隔離環境、可執行及原始證據|不能沿用自身審查，高|無本人獨立 PASS 案|
|Dev|明確範圍可主責，需可寫分支與測試|另派外審，高|#283 有修正與例外|
|Repo 深度稽核|適合有邊界的跨檔追蹤|可獨立讀取，高|#285、#290，無全庫保證|
|AI Manager|可整理交接，無現行全程調度權|涉及多方，協調高|#293 為參與者，無主責成功案|

角色落差在於本機可實作及執行測試，外審契約只允許靜查。重疊集中在規格、Head 與測項核對。責任缺口在於例外省略的實測、全量重建與最終視覺效果，樣本未必能追到最後驗證人。現有一次列齊、署名與交付追溯機制仍有失誤。需 PO 或派工人提供 #285／#286 最終 QA 或豁免依據、#286 任務包版本、帳號切換紀錄及計費資料，才可縮小未知範圍。本評估未變更角色。

## 11. 交付與待 PO 裁定

#297 僅交付 ai-collaboration 分支的 audits/ai-collaboration-asis/ASIS-04-codex.md。無新增裁定請求。產品測試未執行，理由為唯讀盤點。報告未經獨立複審。
