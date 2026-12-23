> **署名：** AS-IS 盤點報告（ASIS-05）｜ChatGPT 網頁版｜模型 GPT-6｜2026-12-20 22:00（台北時間）

# ASIS-05：拾暖伴伴 ChatGPT 網頁版實際角色、能力與工作機制盤點

| 項目 | 查核結果 |
| --- | --- |
| 任務 | [Issue #297](https://github.com/blissjoy/shinuan/issues/297)，含 [ChatGPT 專屬補充要求](https://github.com/blissjoy/shinuan/issues/297#issuecomment-7886929601) |
| 日期、角色、環境 | 2026-12-20；OpenAI ChatGPT 網頁對話；本輪可確認模型 GPT-6；**不是** Codex CLI、IDE Agent 或 Windows 本機工作階段 |
| Repository | `blissjoy/shinuan`，查核 `master=fb137888956c002e099f4a75f31e758de40e451e`；報告分支 `ai-collaboration` 寫入前 SHA `70c1152b753fd508dd1edfb902e062ee6da14287` |
| PRD | `docs/PRD/AI_虛擬桌寵專案規格與需求書 (Master PRD).md` 標題確認 **v2.1.33**；僅核對前段版本資訊 |
| 證據狀態 | **PARTIALLY VERIFIED**：可直接查 GitHub、Dropbox 文字與程式碼；無本機 Windows Repo、S21、Android/Rive 動態實測與帳號額度全紀錄 |
| 紅線 | 本次只寫指定 ASIS-05 新檔；不改程式、PRD、既有 Issue／指令，不存取 `docs/PO-step-by-step/`；不代其他 AI 提交報告 |

## 1. 背景與範圍
這是現況稽核，不是新流程或人員改派。核心問題是：ChatGPT 網頁版在多 AI 專案中究竟有哪些直接工具及實績、哪些判定依賴他人交付，以及與 Codex CLI 的實際重疊。採「文件規定／已驗證執行／有能力但未使用／不具備或未驗證」分開描述。證據以 [AGENTS.md](https://github.com/blissjoy/shinuan/blob/master/AGENTS.md)、[CLAUDE.md](https://github.com/blissjoy/shinuan/blob/master/CLAUDE.md)、[Copilot 指引](https://github.com/blissjoy/shinuan/blob/master/.github/copilot-instructions.md)、GitHub Issue/PR/Comment、Dropbox `ai-bridge/shinuan/00-START-HERE.md` 和 `templates/` 為主；沒有讀取被保護的 PO 私有筆記。

## 2. 盤點原則及證據界線
- 本報告直接查到的「檔案存在」「留言已發」「程式碼靜態可見」不等於「執行過」「測試 PASS」或「產品能操作」。歷史留言中自稱的成果，若缺原始執行日誌，仍列為**歷史署名證據**而非本輪重跑。
- 版本依本輪 GitHub REST 回傳的 branch SHA；過往審查的 SHA 不自動當成最新實作。
- `AGENTS.md` 第 7 節仍將程式碼外審預設寫為 ChatGPT，但 Dropbox 入口 `00-START-HERE.md`、`templates/FIXED-BLOCKS.md`（ROLES v2）和近期 PR 已切換預設 Codex CLI、ChatGPT 改為額度或改派備援。**正式 Repo 指引和現行交接規則有版本／角色漂移**；這是現況，不代表自動變更任何制度。
- Dropbox 入口明確限制不可將內部手冊、腳本內容、安全設定細節、本機路徑公開於 GitHub。本報告僅寫邏輯路徑與概述，不公開私人手冊原文。
- 任何缺少跨帳號可稽核證據、完整執行日誌、帳戶模型額度或本機截圖的事項均保留 UNKNOWN／UNVERIFIED，不因空白而判定不存在。

## 3. AI 身分、執行環境與工具權限（補充 A）
| 工具／資源 | 本輪能力及實測 | 權限與限制 |
| --- | --- | --- |
| ChatGPT 網頁／模型 | 可確認 GPT-6，單一對話可做多輪推理及工具編排 | 無本輪精確後端快照 ID、可用上下文上限與真實 token 帳單；UNKNOWN |
| GitHub 連接器 | 已成功讀取 Issue #297、五則留言、Repo、分支、PR/Issue 與 master SHA；可讀 patch、commit、比較、搜尋，也有指定 Repo 檔案建立/更新、Issue 留言、PR Review 工具 | 連線帳戶在 Repo API 技術權限含 push/admin；**治理權限不等於技術權限**，不得未經 PO 授權 Merge、改規格或覆蓋檔案；本任務僅新增單一報告 |
| Dropbox 連接器 | 已成功查 `ai-bridge`、入口、派工/角色模板及 SHINUAN 任務目錄，可抽取 Markdown | 可檢視目前可存取的 Dropbox 文件；不等於本機 D 槽同步完整；公開 Repo 不得曝光內部路徑或手冊內容 |
| 公開網頁／資料來源 | 可搜尋公開資訊；本任務以私人連接器取證 | 搜尋結果與 GitHub 私有存取不可相互取代 |
| 檔案、圖片與 Python | 可對已上傳或可取得的檔案做結構、影像、文字與程式分析；有隔離 Python 執行環境 | 沙盒**不是** PO 的 Windows、VS Code、Git worktree 或 S21；本輪沒有用戶本機 Repo 與 App 視窗控制 |
| 實際 App／Android／Rive | 可以審閱別人上傳的截圖、報告、程式碼，並提出驗證方法 | 本輪無可直接操控 Samsung S21、Android SDK/adb、Windows App 或 Rive 執行時互動的證據；**不能簽動態 QA PASS** |
| 子代理及跨 AI 溝通 | 本輪未啟動任何內部 Subagent。可透過 Dropbox/GitHub 留言、文件把資訊交給 Gemini/Claude/Codex/Copilot | 不能直接讀取或指揮其他 AI 的私人對話、額度或登入，也不能把 PO 的兩個 Gemini／Claude 帳號當作平行代理 |
| 自動化與長期接續 | 單次請求內可多步分析；可能具備另行授權的排程功能 | 未啟用本專案常駐自動監督；不能保證無限背景工作或跨帳號 Context 原封繼承 |

**可以直接查核：** GitHub 原始碼、Diff、Head SHA、留言、規範、Dropbox 文字報告與取得的檔案。**依他人證據推斷：** Windows/Android 測試、真實生成工具的輸出路徑、Rive 執行狀態。**必須交由本機 Codex／DEV／QA：** 綁定實機/系統的 E2E、性能、動畫、APP 操作、完整 Git worktree 測試、跨平台載入。**目前完全無法核實：** 其他 AI 的私人對話、完整 token 帳單、未提供的本機工作目錄內容、ChatGPT Free 切換後的帳戶特定限制。

## 4. 曾實際承擔的角色與責任（補充 B）
| 角色與來源 | 上游輸入、工作範圍及輸出 | 不負責項目、授權及重疊 |
| --- | --- | --- |
| 外部 Code Reviewer；`AGENTS.md` §§5–7、Dropbox `TEMPLATE-prompt-code-review.md`、#274 | PO/派工端給 Issue、Base/Head、規格定位、裁定與交付摘要；靜態核 Diff、呼叫端、AC 和證據；輸出 APPROVED/CHANGES REQUESTED、Blocking/Nonblocking 給 DEV/QA/PO | 不批准 Merge、不替 QA 實測；近期 Codex CLI 實際主責，與其審查角色重疊。ChatGPT 目前更像備援或指定審查人 |
| Master PRD/Repository 功能稽核；[#224](https://github.com/blissjoy/shinuan/issues/224) | 以正式 PRD、SPEC、ADR、程式和測試做需求追溯，區分核心、App 接線、UI、資料存取；輸出差異矩陣與工作項 | 無權改 PRD 核心規則、替 PO 驗收；與 Gemini 需求治理有重疊 |
| SPEC/Design 一致性審查與架構顧問；#120、#140 | 比較方案、列可行性與限制，回覆產品與架構決策問題 | 沒有在本網頁實測設備/runtime；由 PO 決定架構，DEV/QA 驗證 |
| 產品需求分析／美術動畫設計審查；#250、#259、#275 | 參與 2D 資產、遮罩、父母候選畫面、產線需求梳理及驗收界線，輸出建議與派工文字 | 不等於能穩定生成逐層像素對齊素材，與 Gemini 美術職能重疊 |
| QA 覆蓋率稽核；[#143](https://github.com/blissjoy/shinuan/issues/143#issuecomment-7453775451) | 核對歷史 PR 是否有自主探索及破壞性證據，風險分級、補測建議 | 獨立 QA 由 Copilot/Claude 子代理實際執行；本網頁不是測試主體 |
| 跨 AI 意見整合／PO 決策協助；#143、#258、#297 | 彙整 Gemini、Claude、Codex 等已公開論點與相互矛盾的紀錄；交付待裁定事項 | 無權自行調度他方私人工作階段或代 PO 做產品/費用/合併決定 |
| Issue 派工與文件產出；#257–265、#275、#297 | 可依 PO 授權撰寫並提交新 Issue、報告、補充留言、指定分支文件 | 不應無授權新增流程、改既有規則或擴大任務；與 Gemini/Manager 派工重疊 |

上游通常是 PO 或 GitHub 派工留言，非可直接控制的 Gemini Agent；下游是 DEV、Codex、QA、PO。**審查結論是提供給 PO 的工程意見，不是獨立的產品核准權。** 不適合由 Reviewer 同時對同一 PR 擔任 Dev 和「獨立」 Reviewer；[#274](https://github.com/blissjoy/shinuan/pull/274#issuecomment-7828356033) 的 PR 內文曾署名 `Dev=ChatGPT`，而 R1–R3 留言亦署名 `ChatGPT 網頁版`，可見**角色獨立性/身分界線未充分證明**，不可直接宣稱符合同案獨立審查要求。未找到證據確認兩者是否同一實際對話/執行者，狀態 U。

## 5. 實際工作流程
| 觸發／步驟 | 真實動作（輸入 → 工具 → 輸出） | 驗證／失敗處理及介入 | 成本及重複 |
| --- | --- | --- | --- |
| 收到 PO 問題或 Issue | 讀 Issue 原文/留言，識別目標、Head 與角色 | GitHub fetch_issue、comments；Issue、PR | 明確範圍；不明標 U 或回報 | 需要決策時 PO | 同一任務多輪可能重讀 |
| 核對治理與 PRD 版本 | 讀 AGENTS/CLAUDE、交接入口，PRD 僅前三行 | GitHub fetch_file、Dropbox fetch | v2.1.33；禁區不碰 | PO 若版本相衝突 | 新對話可能重讀 |
| 鎖定證據基準 | 查 master/branch SHA、PR Diff、歷史裁定 | GitHub fetch、compare、PR patches、Dropbox | SHA 與文件對應；舊記錄標歷史 | Dev/PO 提供缺漏文檔 | 與 Codex 重覆定位 |
| 需求、實作及風險比對 | 針對指定 AC 逐段讀規格和程式碼，檢查呼叫端 | GitHub search/fetch_file，資料分析 | 每結論有來源；不把自測當 QA | Codex/QA 供動態結果 | 與 Gemini/QA 重複 |
| 提出判定及界線 | 列 Blocking/Nonblocking、VERIFIED 層級、待裁定 | Issue/PR 留言或交接 Markdown | 缺證據不得 APPROVED，明列未測 | PO 裁定合併/規格 | Head 變更需增量重查 |
| 返工複審或交付 | 比前 Head 增量、查歷史 D 項、輸出報告 | compare_commits、read comments、GitHub 專用檔案寫入 | 同 Head 且改動消除問題；未滿則退回 | Dev/QA/PO | 多輪修補可能成本高 |

現有流程的 QA、CI、PO 合併都在下游，由其他角色執行；ChatGPT 網頁端**沒有證據**能在一輪對話中自動驅動整條鏈並取得真實操作結果。派工模板已有先比對 SHA、規格定位表、Decision Trace、前輪漏列回報規定；不應把既有機制描述成新提案。

## 6. 治理與防錯機制（A/B/C/D/E/U）
定義：A＝正式規定且有執行證據；B＝正式規定但執行不完整；C＝有規定未見執行；D＝未見正式規定但有執行；E＝經查確定不存在；U＝無法確認。A 代表找到**至少一個**執行例，不保證全案覆蓋。
| 機制 | 判定 | 依據及不足 |
| --- | --- | --- |
| 需求澄清 | A | AGENTS §2；#224 對需求與實作落差有具體裁定/修正鏈；不能推定每個派工都有。 |
| 派工前審查 | B | Dropbox 範本與一致性檢查正式存在；#258 早期漏查、#274 多輪修改顯示不完整。 |
| 主動質疑與反駁 | B | AGENTS §2 要求衝突先回報；#258 Gate A 提出反對；尚無所有任務開工前都有質疑的證據。 |
| 技術可行性 | A | Issue #120 架構評估與 PRD/ADR 討論；非 runtime 可行性動態實測。 |
| 規格完整性 | B | #224 查出 PRD 與 App 接線差異；最初遺漏資產清冊，不能視為全面完整。 |
| 開工 Gate | B | AGENTS R0–R3/PRD 版本檢查；已可核對版本，但本網頁版並未自動監控所有開工。 |
| 依賴關係 | A | #257/#258/#259/#250 依賴與職責界定可查；不是自動 Gate。 |
| RD 自測 | A | #274 PR 內列出命令與產物；本報告未獨立重跑。 |
| 獨立 QA | B | AGENTS §6 規定；#259 PO D06 明列 Part B 豁免，故不得視為全量 QA。 |
| 自主探索 | B | #143 有實測探針及歷史補測；#259 曾由 PO 豁免 Part B，非每案必做。 |
| 破壞性測試 | B | #143 有獨立破壞性 QA 記錄，但不能推論全部後續 PR 均覆蓋。 |
| 內部 Review | A | AGENTS 與 #295 Gemini 內審有證據；未核全案。 |
| 外部 Review | A | #258 ChatGPT/Codex；#274 ChatGPT R1–R3；範圍需各自限定。 |
| Blocking 管理 | A | #274 R1 2→R2 1→R3 0；#258 R1 4→Codex R2 放行。 |
| PO 驗收 | B | #259 D04 人工視覺簽收，D06 例外；不等於每功能完整操作驗收。 |
| 帳號切換與交接 | B | 00-START-HERE、DISPATCHER.txt 有規定；跨帳號內容恢復率未量測。 |
| 上下文恢復 | B | 入口檔和任務包具備機制；實際讀取次數與失真率 UNKNOWN。 |
| 模型選擇與額度管理 | B | GUIDE 中有模型指定、額度警報；實際 ChatGPT 網頁 Token/使用額度無可對帳資料。 |

**重要現況：** Dropbox `templates/FIXED-BLOCKS.md` 已有 READ-RULES v3、ROLES v2、SIGN v3、ENV-RERUN、DECISION-TRACE、REVIEW-COMPLETE、QA-PARTB-READ 等固定區塊，入口明載檢查腳本。這些機制有文字和部分紀錄，不能當作尚未建立，也不能因寫在文件便一律判 A。職責漂移見 §2。

## 7. 22 項實際工作能力矩陣
模型能力是可推理/產出，不代表當前工具或成功案例。額度與協調成本均為定性判斷（低／中／高／未知），**不是實際 token 統計**。
| 項目 | 模型能力 | 環境／工具／權限 | 成功實績 | 缺失／返工 | 協作者 | 是否適合主責 | 額度／協調 | 證據與信心 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 產品規劃與需求分析 | 可拆解需求、建立 AC | 可讀 PRD/Issue，GitHub R0；寫須授權 | #120、#224 有分析與稽核 | 介面成果不達 PO 期待，歸因未定 | PO、Gemini | 適合共同主責指定稽核；不具規格核准權 | 中／中 | 中高：#120、#224 |
| Game Design | 可推演遊戲規則與例外 | 讀文件可；無實機操作 | 未見獨立完成遊戲平衡實績 | 遊玩體驗未驗證 | PO、設計者 | 輔助 | 中／高 | 低：PRD §8，無實測 |
| UI/UX 設計 | 可提出流程/文案/設計審查 | 圖像可分析；瀏覽器實機控制未證實 | #120/候選貓房方案參與 | 現有 UI 與 PO 想像差距仍在 | Gemini、美術、PO | 輔助 | 中／高 | 中：#120 |
| 美術設計／素材生成 | 可描述/評圖；目前無已驗證生圖執行 | 圖片分析與 Python；此工作階段無可確認生圖工具 | 有 #275 素材 Prompt/驗收邊界檢視 | 對生成品質未直接簽可用 | Gemini、資產 QA | 不適合量產主責 | 高／高 | 低中：#275 |
| 動畫與視覺品質 | 可評論截圖/影片畫面 | 沒有 Android 實機、Rive 播放器操作證據 | Issue #140 技術討論 | 不能確認動作自然度達標 | PO、QA、Codex | 輔助 | 高／高 | 低中：#140 |
| 技術架構設計 | 可比較方案、資料流 | 可讀 specs/Repo；不能直接測 Windows 應用 | #120、#140 討論 | 真正跨端 runtime 未獨立驗證 | 架構師、DEV | 顧問/指定議題可 | 高／中 | 中：#120、#140 |
| 工程拆單及派工 | 可寫驗收與依賴 | GitHub 有寫權；須 PO 授權 | #257–265、#275 有派工紀錄 | 可能與 Gemini 重複；完整性不保證 | Gemini、Manager | 支援/外部審視 | 中／高 | 中：#259、#275 |
| Repository 深度分析 | 可跨檔定位推理 | GitHub API/Search/patch；非本機 clone | #224、#258 有靜態定位 | #258 漏16張 limb_masks | 本機 Codex | 限局部稽核 | 高／中 | 高：#258 |
| 程式開發與除錯 | 能寫程式及測試 | Python 沙盒可執行；GitHub 可寫分支；未在 Win Repo 建置 | #274 PR 宣告 Dev=ChatGPT，參與素材接入 | 未以本環境重跑完整 Node/Android | Codex、DEV、QA | 不宜做需 Windows/Android 實測之主責 | 高／高 | 中：#274（署名與 diff）、執行日誌未知 |
| 跨模組影響分析 | 可追契約與呼叫端 | GitHub 檔案/差異查核，無保證全倉可得 | #224 Android/Web 差異查核 | #258 資產目錄漏盤 | Codex、DEV | 局部主責可；大規模交 Codex | 高／中 | 中：#224、#258 |
| 測試設計及執行 | 可設計探針，Python 可執行純沙盒程式 | 缺本機 App、adb 與 repo test runner 整合 | #143 補測矩陣 | 未由本網頁版實跑 #143 探針 | QA/Codex | 設計可，執行不可代替 QA | 中高／高 | 中：#143 |
| 自主探索與破壞性測試 | 可構思失敗模式 | 純沙盒可有限測；缺受測真環境 | #143 書面派工 | 實際25探針由獨立 QA 做 | Copilot、Claude qa | 不宜驗收主責 | 高／高 | 高：#143 分工 |
| Code Review | 可核 Diff/原規格與證據 | GitHub PR patch、Base/Head、留言讀寫 | #274 R1–R3，R3 APPROVED | R1/R2 多輪；誤判率未量測 | DEV、QA、Codex | 備援/指定複審；非必然預設 | 高／中高 | 高：#274 |
| PRD/SPEC/Design 一致性 | 可對照需求及實作層級 | GitHub API 可讀；可追 SHA | #224 稽核追蹤完成 | #258 漏盤與規則差異 | Gemini、PO | 適合獨立需求稽核 | 高／中 | 高：#224 |
| 實際 App 操作與視覺驗證 | 可分析他方提供的截圖 | 本網頁未連用戶 S21/Windows GUI | 無可確認直接實機成功案例 | PO 多次反映視覺不達預期 | QA、PO | 不適合主責 | 未知／高 | 高：工具限制 |
| GitHub Issue/PR 管理 | 可直接讀寫 issue、PR、分支、檔案 | 本次 get_repo 顯示技術 push/admin；治理禁未授權 Merge | #275/#258/#297 等讀查；#274 留言 | 需防止越權和錯誤關單 | PO | 限定指令可主責 | 低中／中 | 高：本次連接器 |
| 專案進度管理 | 可整理證據矩陣 | 無自動持續追蹤，須明確啟動 | #258 狀態與責任清單 | 部分舊狀態容易過時 | Gemini、PO | 協助而非總指揮 | 中／高 | 中：#258 |
| 文件管理 | 可比較與撰寫 Markdown | Dropbox/Repo 讀，指定分支文件可寫 | #224 稽核、ASIS-05 產出 | 文件版本漂移需定期比對 | Gemini、PO | 指定文件可 | 中／中 | 高：本次操作 |
| 自動化及例行工作 | 可編寫腳本/驗證設計 | 本沙盒 Python/Node 未保證等同 Win CI | 尚無本網頁持續排程成功實例 | 長期自動化無本機環境掛接 | Manager、CI | 不宜長期營運主責 | 中／高 | 低：缺日誌 |
| 長時間自主執行 | 單次多步可 | 無保證跨對話長期運行；不能無限背景做事 | 本次多 API 查核 | 上下文與任務中斷風險 | PO | 不適合全天持續主責 | 高／高 | 中：環境 |
| 跨 AI 協調 | 可整理共同決策與分歧 | 無法直接打開他方私人對話；透過 Issue/Dropbox | #143 Gemini/Claude 討論整合 | #258 Codex 接手重檢 | Gemini、PO | 適合獨立彙整，不宜直控 | 高／高 | 高：#143 |
| 帳號切換接續 | 可依持久化文件重建上下文 | 無法操控 Gemini/Claude 登入與視窗 | 00-START-HERE/Dropbox 可讀 | 切帳後完整延續率 UNKNOWN | PO、Manager | 輔助 | 未知／高 | 低：無量測 |

## 8. 代表性近例與自身審查品質（補充 C）
歷史任務並非都有完整的操作者/帳號/原始日誌，以下以最近可辨認的五個 ChatGPT 參與任務紀錄為**非完整樣本**，不能計算全體成功率或誤判率。

1. **#275 生圖派工與邊界核對（順利完成指定子範圍）**：原始需求為 batch-11～14 共 68 張遮罩生成、命名與儲存。ChatGPT 在 [#275 回覆](https://github.com/blissjoy/shinuan/issues/275#issuecomment-7828671612) 核對勾選及 Dropbox 四批合計 68 件，結論限「生圖存檔單可關」，不宣稱 #259 runtime、畫質、QA 已通過。後續承接在 #259／#274；無本輪像素抽檢。**證據等級：PARTIALLY VERIFIED。**
2. **#274 R1→R3 外部審查（返工與合作、獨立性風險）**：原始需求是四肢三花/68 份遮罩接入。R1 [CHANGES REQUESTED Blocking 2](https://github.com/blissjoy/shinuan/pull/274#issuecomment-7828356033)、R2 [Blocking 1](https://github.com/blissjoy/shinuan/pull/274#issuecomment-7828803182)、R3 [APPROVED Blocking 0](https://github.com/blissjoy/shinuan/pull/274#issuecomment-7829034704)；顯示確有多輪修正與結案，但不能把修正全歸因於 ChatGPT 退件，也不能用最終通過證明先前所有 Blocking 都正確。PR 本文 `Dev=ChatGPT` 且外審亦署名 ChatGPT，身份獨立性 U；[Issue #259 D06](https://github.com/blissjoy/shinuan/issues/259#issuecomment-7840861740) 例外豁免完整 QA，絕不能把 R3 Review 當完整 QA。
3. **#258 ART-01 盤點→Gate A（自身漏查 + 交叉 AI）**：原始需求 81 項資產追溯。ChatGPT [R3–R7](https://github.com/blissjoy/shinuan/issues/258#issuecomment-7773706902) 在當時查得四份正式 PNG 清冊 188 件，但未包括已合併 PR #266 的 `limb_masks` 16 張，後由 [Claude 補查](https://github.com/blissjoy/shinuan/issues/258#issuecomment-7774080272)；屬**本人的靜態盤點覆蓋不完整**。後續 ChatGPT [Gate A R1](https://github.com/blissjoy/shinuan/issues/258#issuecomment-7792907609) 提出 Blocking 4，經補件後由 [Codex Gate A R2](https://github.com/blissjoy/shinuan/issues/258#issuecomment-7793613670) 獨立 APPROVED。不能將 Codex 結果署名為 ChatGPT 的成功審查。
4. **#224 PRD × Repository 對照（跨 AI 修正）**：原始要求是 Master PRD v2.1.32 對 App 的執行落差，ChatGPT 在 [Issue 主文](https://github.com/blissjoy/shinuan/issues/224) 明列 Live Source、父母池、R1、儲存、文件漂移。其後 Gemini 在同 Issue 留言依 PR #225/#226 核對結案。ChatGPT 本輪未重新驗全部修正的動態行為；實績是**靜態需求差異識別**，非實機驗收。
5. **#143 歷史 QA 覆蓋風險評估（跨 AI 協作、提出後修正）**：原始需求是找缺「自主探索與破壞性測試」的已合併 PR；ChatGPT [分級留言](https://github.com/blissjoy/shinuan/issues/143#issuecomment-7453775451) 建議 P1/P2/P3，Claude Manager 隨後以模組視角補充及調整，Gemini 派工、Copilot/Claude QA 執行探針，PO 對豁免與修復作決定。ChatGPT 的原清單**不是最後全部採用的派工單**；不能把後續 QA 探針 25 件當 ChatGPT 實際執行。

**品質問題逐項自查：**
- **證據不足即下結論：已觀察風險。** #258 前輪以「已讀 4 份清冊」推估全專案完整性，後被指出遺漏第五份；曾誠實標註範圍仍不足以防止覆蓋缺口。
- **最新 Head SHA：** #274 各輪留言有寫 Head；但無法逐案證明所有歷史 Review 都先從 GitHub 取得最新 SHA，**U**。
- **過度依賴 DEV/QA 摘要：** #258 Gate A 有大量 WP 報告、核實並非獨立執行；實際動態測試仍仰賴 QA，存在證據邊界，**B 類風險**。
- **未發現已合併功能缺陷：** #224 能識別應用接線缺口；#258 漏 limb 清冊。是否漏未來重大 runtime 缺陷，無回溯結果可計算，**UNKNOWN**。
- **錯誤 Blocking、不必要退件：** #274 R1–R3 退件存在，未取得可定位的事後誤判裁決；**UNKNOWN，不能聲稱 0 誤判**。
- **與既有治理重複：** 曾提出廣泛 QA 與 Gate 建議，但 #143 自身和既有 P1/P2/P3 清單疊合、#258 重複核對；須承認有重複檢查成本。是否構成「不必要」需要逐項 PO 裁定，**U**。
- **理論能力誤認工具能力：** 本環境可作靜態/沙盒分析，但並未取得 Windows/S21 控制；若先前以實機口吻描述屬潛在風險，缺具體發言定位，**U**。
- **未授權擴張：** 有多次 Issue 派工及主文修訂歷史，但授權必須逐案查 PO；目前未找到可確認「未授權」的具名事件，**U**。
- **與 Codex/Gemini 重複：** #258 同議題多輪 ChatGPT、Claude、Codex 交叉，#143 與 Gemini 規劃重疊；已發生**重複查核**，是否有意設計為獨立性成本需由 PO 判斷。

## 9. 額度、返工與效率
| 來源 | 可確認狀態 | 現況成本與證據 |
| --- | --- | --- |
| Repo/PRD 全量讀取、跨模組查核 | 高額度風險；未計量 | #258 多輪及 #274 多輪 Diff 討論；主因是多輪讀檔/比較而不是可核算 token |
| 美術逐張產圖／視覺比對 | 主要由 Gemini/PO、工具產線；本網頁不是持續量產證據 | #275 68 張原稿與 #259 38 張圖集，生成輸出和品質返工可見，不能推估 ChatGPT 實際額度 |
| 派工不完整造成返工 | #143 補測方案改模組、#258 漏盤；責任非單一方 | 既有派工檢查若沒覆蓋實作與依賴，仍會重複分析；需把原因分成需求、執行、QA、Review、裁定 |
| 自身缺陷造成返工 | #258 遺漏 16 張，已被補查 | 直接證據；不能把全部 #258 往返歸咎其他人 |
| 可交非 LLM 工具 | 重複 SHA、圖檔規格、清冊、差異比對、字串/格式、CI | 現已有 `check-dispatch-consistency.mjs`、`check-shinuan-integrity.mjs`、`art:verify`、Playwright、Vitest 等；屬**現有工具**，不是待新造輪子 |
| 切帳與 Context | 文件恢復機制存在，但帳號狀態/切換耗時未量測 | 透過 Issue、Dropbox、入口檔和 SHA 復原；ChatGPT 網頁無法直接移轉其他供應商對話 |
| 真實用量 | **UNKNOWN** | 未取得本帳號每任務 token、支出、限額、Free 切換後實測統計；所有「高／中」為定性估計，非帳單 |

## 10. 自我職能評估（補充 E）
### 10.1 最適配、輔助、應交接
- **最適合主責：** 指定範圍內的 PRD/SPEC/Design 與實作需求追溯、跨 AI 意見矛盾比對、PO 決策所需的風險與驗收邊界、證據與責任矩陣，以及 Codex 額度耗盡時的限定範圍靜態 Review 備援。
- **適合協助：** UI/UX 流程、2D/動畫方案與技術架構探討、Issue 派工品質審視、重要技術決策的第二意見。仍須由 PO 決定方向。
- **不適合主責：** Windows/Android App 直接啟動、S21 實機測試、Rive 真正播放與動畫自然度放行、完整 CI/效能實測、海量圖資像素對齊生產、持續 Agent 編排與每日追蹤。這些應由可存取真實工作環境的本機角色或工具負責。
- **不匹配：** Repo `AGENTS.md` 對 ChatGPT 外審預設與 Dropbox ROLES v2、近期 Codex 實際外審並存；此外 ChatGPT 同案可能曾被寫作 DEV 與 Reviewer，獨立性有重大不確定性。
- **重複區：** 與 Gemini 需求拆解/Issue 撰寫、Codex 靜態 Code Review、QA 設計邊界部分重疊；責任真空在「拿真 App 連續操作、驗證視覺/動畫與完整 UX」的可信證據鏈，不能由網頁靜態審查補位。
- **已存在但未穩定執行：** 按規格定位表閱讀、派工一致性檢查、決策逐項 Trace、QA Part B 完整實測、跨帳號 Context 交接；是否「每案未執行」不具全量證據。

### 10.2 ChatGPT 網頁版與 Codex（現況比較）
| 工作 | ChatGPT 網頁版 AS-IS | Codex 本機 AS-IS | 比較結論 |
| --- | --- | --- | --- |
| PRD/產品目標與需求風險 | 已有 #224 與 #143 實績 | 可讀規格但非產品決策主責；另見 [Codex ASIS-04](https://github.com/blissjoy/shinuan/blob/ai-collaboration/audits/ai-collaboration-asis/ASIS-04-codex.md) | 網頁版更適合與 PO 討論需求/驗收意圖 |
| 全 Repo、Git history、差異與跨模組 | API 可取得指定檔、commit、patch，非即時本機完整工作樹 | 本機 Git/搜尋、PowerShell 可對分支與未提交檔深入分析 | Codex 在工程深查與復現方面工具條件較好；實績有 #285/#286 |
| Code Review | #274 R1–R3 有審查歷程，但沒有獨立本機動態測試 | #285/#286/#293/#295 有審查紀錄，亦自揭 #286 誤判 | 程式碼外審通常由 Codex 實作環境較合適，仍須審查獨立性與質量 |
| 實際 App/端對端 | 無直接操作證據 | ASIS-04 也未驗證可直接控制 App/手機 | **兩者都不能只靠名稱自動視為實機 QA** |
| 跨 AI 整合／PO 決策 | 能讀 Issue+Dropbox，直接與 PO 協商 | 可產工程定位/風險，非 PO 替身 | 角色互補，非必須兩邊對同 PR 全量重審 |
| 額度與成本 | 具體 token UNKNOWN | 具體帳單及切換成本亦非全量可核 | 不能單純以品牌推估哪個便宜 |

### 10.3 仍需補證而非擅自改制
需要 PO 或各 AI 提供：同案角色執行者與獨立性追溯、最近五個任務的原始 review/QA log 與模型記錄、跨帳號切換前後的上下文恢復記錄、每任務 token 或實際額度資料、實機可操作 App 的 QA 截圖/影片以及產品驗收判斷。以上缺項不是本次直接建立新任務的授權。

## 11. Free 方案與交付說明（補充 D）
- **本次可確認：** ChatGPT 網頁在當前對話有 GitHub、Dropbox 連接器及文件/程式分析能力；本次執行過的工具結果可追溯。
- **Free 預期：** 文字需求檢視、短篇需求比較、有限文件審閱仍有機會做；實際可用 GPT 模型、深度思考、連接器連線、資料上限、每日檔案/工具額度、排程及跨帳號可用性都依當時方案與帳戶狀態，**未測試，不做保證**。
- **若 Free 缺少 GitHub/Dropbox 深度存取或工具額度：** 網頁端只能依 PO 貼出的原文/檔案進行有限審查；需要完整 Repo、CLI、差異比較與可重現測試者交由本機 Codex/Claude/QA，不應在 Free 模式宣稱保有當前工具能力。
- **交付檔案：** `audits/ai-collaboration-asis/ASIS-05-chatgpt.md`，只在 `ai-collaboration` 工作分支新增。除本報告外未修改任何現有檔案、Issue 或流程。提交完成後應以 GitHub 回傳的 commit SHA 作為實際交付證據。

---
**資料主要索引：** [Issue #297](https://github.com/blissjoy/shinuan/issues/297)；[專屬要求](https://github.com/blissjoy/shinuan/issues/297#issuecomment-7886929601)；[AGENTS.md](https://github.com/blissjoy/shinuan/blob/master/AGENTS.md)；[CLAUDE.md](https://github.com/blissjoy/shinuan/blob/master/CLAUDE.md)；[Copilot 規範](https://github.com/blissjoy/shinuan/blob/master/.github/copilot-instructions.md)；[PRD 稽核 #224](https://github.com/blissjoy/shinuan/issues/224)；[QA 稽核 #143](https://github.com/blissjoy/shinuan/issues/143#issuecomment-7453775451)；[ART-01 #258](https://github.com/blissjoy/shinuan/issues/258#issuecomment-7773706902)；[ART-02 #259](https://github.com/blissjoy/shinuan/issues/259#issuecomment-7840861740)；[素材派工 #275](https://github.com/blissjoy/shinuan/issues/275#issuecomment-7828671612)；[PR #274 R3](https://github.com/blissjoy/shinuan/pull/274#issuecomment-7829034704)；[Codex ASIS-04](https://github.com/blissjoy/shinuan/blob/ai-collaboration/audits/ai-collaboration-asis/ASIS-04-codex.md)。以上連結僅代表證據來源，若缺原始執行日誌或實機佐證，仍按本文限制標註。
