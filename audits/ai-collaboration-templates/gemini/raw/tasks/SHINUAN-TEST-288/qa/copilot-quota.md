# SHINUAN-TEST-288｜Copilot 額度紀錄

## 2026-12-18 21:34（台北時間）— 派工前核對（PR #290 Code Review APPROVED 後）
- **查詢指令：** `gh api copilot_internal/user --jq '{copilot_plan, access_type_sku, premium: (.quota_snapshots.premium_interactions | {percent_remaining, quota_remaining, entitlement, overage_permitted})}'`
- **原始輸出：** `{"access_type_sku":"monthly_subscriber_quota","copilot_plan":"individual","premium":{"entitlement":1500,"overage_permitted":false,"percent_remaining":15.5,"quota_remaining":232.5}}`
- **方案判定：** 月費（`monthly_subscriber_quota`，`entitlement: 1500`，`overage_permitted: false`）
- **剩餘額度：** **`15.5%`（`232.5 / 1500` 點）** — 低於 20% 停止門檻，須由 PO 裁定是否豁免或改派 `Claude qa 子代理`。
- **VS Code `settings.json`：** `chat.agent.sandbox.enabled = "on"`，SHA-256 `9EABC021B637D298811CD5F7C6DB9608416E054D639637E29CE21675DC49E0A0`。

## 2026-12-18 21:46（台北時間）— Part A 結束後核對（PR #290 R1）
- **原始輸出：** `{"access_type_sku":"monthly_subscriber_quota","copilot_plan":"individual","premium":{"entitlement":1500,"overage_permitted":false,"percent_remaining":15.3,"quota_remaining":230.3}}`
- **剩餘額度：** **`15.3%`（`230.3 / 1500` 點）**
- **本輪耗用：** **`2.2` 點**（`232.5 → 230.3`，耗時 8 分 28 秒，指定模型 `mai-code-2-flash`）
- **VS Code `settings.json` 還原驗證：** SHA-256 `9EABC021B637D298811CD5F7C6DB9608416E054D639637E29CE21675DC49E0A0`（`match=True`）。
