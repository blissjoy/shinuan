# 派工範本與自動化規格
署名：ChatGPT 網頁版｜待實作驗證
## 權威來源
AGENTS.md 管共通治理，角色入口管角色差異，正式 PRD 管需求，PO 裁定管個案授權，FIXED-BLOCKS 管派工必要共通文字。不得將重複文字搬至另一個同樣自動載入檔冒充減量。保留現行 READ-RULES、SIGN、ROLES、DECISION-TRACE、ENV-RERUN、完成訊號的實質要求；條件注入只在確定不適用時省略。
## 最小任務參數
task/issue、角色、輪次、Base/Head、目標、規格版本及章節定位、AC ID 與可驗結果、允許/禁止範圍、PO 決策 ID、依賴/素材、PITFALLS 適用條號、風險、測試要求、完成訊號、待 PO 裁定。修正輪另加前 Head、Blocking ID、變更影響、原報告定位。不得以行數硬限犧牲必要內容。
## 腳本
Claude DEV 擴充 check-dispatch-consistency.mjs：驗引用路徑、指定 SHA 的行號、版本、角色、AC 欄位、授權範圍、完成訊號、缺段；只驗結構，不宣稱語義正確。新增 build-dispatch.mjs 或等效既有工具：讀結構化參數、固定版本範本、依旗標注入，確定性輸出；同輸入同輸出，拒絕缺檔/錯 SHA/錯角色/未知旗標。不得掃描 Protected PO Notes，測試用合成 fixture。先核現有腳本及私有路徑，避免重造。
run-two-part-qa.ps1 與一致性檢查同步調整：A 啟動不要求未生成 B；A 結束依風險產生 B 或記錄不適用理由，缺必要 B 拒絕 PASS。支持 fallback 接手清單；不自動改派。保留既有 review/QA 結果解析，檢查唯一結果、Head、阻擋數、署名、遠端最新 SHA。
## 載入驗證
各角色在實際 IDE/CLI/worktree/subagent 入口核規則版本/雜湊、可讀性、角色與授權；缺檔、舊版、錯角色拒收。未證明可讀則內嵌精簡必要紅線；不得用禁區實讀測試。Manager 專屬規則先標適用範圍，再依實測移出自動載入。停用範本保留歷史，移出現役索引，私有檔不提交公開 repo。
## 交付
每輪唯一簽署權威原件存現行 Dropbox 任務目錄；PR 只放核准公開摘要、必要審查證據與可讀定位，允許公開的內容由 Script 鏡像，不讓 LLM 重寫。保留每輪快照、原始 log、決策及角色署名；不可讀連結由派工人補同版核准副本。從 git、PROGRESS、現有日誌提取 SHA/檔案/命令/exit code/duration；只在缺欄位時增加最小結構化欄位，不強制新增多份報告。
## 驗收
正向 fixture 生成 DEV/Review/QA A/B/修正；負向 fixture 缺檔、錯 SHA、舊版、越權、矛盾結果、必要 B 缺失、私有內容外洩均拒收。實際入口對照新舊規則覆蓋；量測自動載入及實際讀取，不只文件字元。