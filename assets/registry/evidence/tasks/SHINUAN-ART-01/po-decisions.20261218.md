署名：AI Manager｜Claude Code｜claude-opus-5-5｜2026-12-16 22:25

# SHINUAN-ART-01（GitHub #258）PO 決策紀錄

| # | 日期 | 決策 | 來源 |
| --- | --- | --- | --- |
| D1 | 2026-12-16 | 剩餘盤點 S01～S15 改由 AI Manager 接手並派子代理執行（原主責 ChatGPT 網頁版）；R1–R7 已有證據沿用，基準未變不重做 | PO 對話指示；#258 留言 7774080272 |
| D2 | 2026-12-16 | 漏盤項目（limb_masks 16＋清冊、Rive manifest、Android 圖示 20、docs/art-references 6）納入 S02 | 同上 |
| D3 | 2026-12-16 | Gate A 審查判定（APPROVED／CHANGES REQUESTED）仍由獨立 Reviewer 做，Manager 不自審放行 | AGENTS.md §6、CLAUDE.md §1 |
| D4 | 2026-12-16 | 盤點階段只能唯讀、寫交接檔：不改程式、素材、清冊，不 commit、push、建 PR、merge；GitHub 寫入只由 Manager 執行 | #258「不改程式/素材、不merge」 |
| D5 | 2026-12-16 | 原圖不進 repo，維持放 Dropbox（原圖約 108 MB，repo .git 107 MB）；manifest 補上原圖的完整路徑與 SHA-256。執行面：路徑以 Dropbox `ai-bridge\shinuan\` 為根的相對路徑記錄（例：`tasks/SHINUAN-B1-01c/raw/...`），根目錄由設定指定，避免寫死 `D:\`（ART-01-40 可攜路徑）。此執行解讀待 PO 確認 | PO 對話指示 |
| D6 | 2026-12-17 | 依 S13 最終矩陣更新 #258 主文勾選：原 10 項 EXISTING 取消勾選並改 PARTIAL（S12），只勾 VERIFIED 4 項；送 ChatGPT 網頁版做 Gate A 審查（以中文撰寫） | PO 對話指示 |
| D7 | 2026-12-17 | 取代 D5 的執行解讀：manifest 的原圖路徑寫**本機絕對路徑**（如 `D:\Dropbox\ai-bridge\shinuan\...`）。PO 已知會與 00-START-HERE「本機路徑不得放公開 repo」及可攜性衝突，核准此例外 | PO 選單裁定 |
| D8 | 2026-12-17 | 30 張沒有程式引用的正式圖（limb_masks 16、props 4、status-icons 8、ico_12、room_bg__cozy_night）標「待用」保留，日後由對應功能的 Issue 接線 | PO 選單裁定 |
| D9 | 2026-12-17 | AI 素材來源：目前沒有標示的 AI 圖，都是 PO 手動用 Gemini 網頁版產生。登錄時生成服務記為 Gemini 網頁版（依據：PO 聲明）；商用條款欄位與 unknown 是否放行未另行裁定 | PO 選單回覆 |
| D10 | 2026-12-17 | ART-01-51 循環依賴檢查併入 DEV-2 | PO 選單裁定 |
| D11 | 2026-12-17 | 暫不新增 CI workflow；ART-01-56 標 DEFERRED，DEV-5 取消 | PO 選單裁定 |
| D12 | 2026-12-17 | 兩個 Android app 的啟動圖示 20 張不納入資產治理，標 N/A | PO 選單裁定 |
| D13 | 2026-12-17 | batch-08/09 的 21 張姿勢圖，以 PR #253 合併視為 PO 核准；登錄時綁定該 PR 合併時的 SHA256 | PO 選單裁定 |
| D14 | 2026-12-17 | #267 Web e2e 的槽數驗收預期值由 17 改為 20（對齊 PR #253） | PO 選單裁定 |
| D15 | 2026-12-17 | （回應 Gate A R1 B-03）AI 素材使用權與 unknown 放行政策：目前 Gemini 網頁版產生的素材**一律標為暫用（使用權待確認）**，可留在開發與內部測試用的建置中；**正式上架（Production 發布）前**，必須全部換成外包素材，或逐張補齊使用權證據（生成服務當時的條款版本、帳號方案、生成日期、Prompt 紀錄）。確認不了授權的素材不得進正式發布版。PO 聲明（D9）只能證明來源，不等於授權證明；不得補寫或捏造歷史資料 | PO 對話同意（2026-12-17 10:34，Gate A R1 B-03 建議方案） |
| D16 | 2026-12-17 | Gate A R1 退回（ChatGPT，B4／N3，#258 留言 7792907609）：由 AI Manager 一次修正四項 Blocking，提交 R2 送獨立複審；B-01 補驗證交子代理 WP-D，基準改為目前 master `89afca0`（與 bcc8956 差異僅 Web e2e／測試檔，素材未變） | PO 對話指示「同意，開始修 R2」 |
| D17 | 2026-12-17 | Gate A R2 複審改由 **Codex CLI** 執行（取代 D16 預定的 ChatGPT 網頁版上傳）：以 `run-codex-review.ps1 -NoPost` 在 89afca0 唯讀 worktree 執行；報告由 AI Manager 原文張貼到 #258（不論判定，內容不得修改） | PO 對話指示「你這樣應該可以直接叫 codex review」 |
| D18 | 2026-12-17 | 依 Gate A R2 Codex APPROVED 0/0（#258 留言 7793613670）放行 Gate A；更新 #258 主文並關閉 #258；S14 R2 的 DEV-1～DEV-4 先立案為 GitHub Issue（只立案，不開工、不派工；開工另由 PO 指示） | PO 對話指示「放行 Gate A，更新 #258 主文，關閉 #258，DEV-1~4 先立案」 |
| D19 | 2026-12-17 | ART-01-10（能力差異矩陣）依 Gate A R2 Codex APPROVED（#258 留言 7793613670）由 PARTIAL 改判 **VERIFIED** 並勾選；ART-01-07 依缺口（無實機）歸 Gate C #265。另 #258 未勾 76 項逐項移交 #265／#270～#273 主文「承接 #258 項目」勾選框追蹤，#258 不再回頭勾 | PO 對話指示「10 改判 VERIFIED 勾選，07 歸 #265 可以」（2026-12-17 12:24） |
| D20 | 2026-12-17 | 修改 D15 使用權證據認定：PO 具名的事後聲明可作為使用權證據，但須明確標示為事後聲明，不得偽裝成當時紀錄；D9 修正為依紀錄逐張記錄生成服務（詳 SHINUAN-ART-DEV1 po-decisions D3） | PO 對話選單裁定（2026-12-17 14:02，#270 Q16 衝突確認） |
