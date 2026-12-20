# Task Package: SHINUAN-DOCS-294

- **關聯 Issue：** `#294`（純文件）
- **PR：** `#295`（分支 `docs/issue-294-art-prompts-catalog` → `master`）
- **Base SHA：** `36facb77cbac47464a2a1ad0c2b01b4c8190c53f`
- **Head SHA：** `87c723bd3c6e540c6d507299a96046fe926716e8`
- **角色分工：** `Dev=Gemini / QA=守門與建置檢核 / Reviewer=Gemini 內審 + Codex CLI 外審 / Merge 授權=PO`

## 範圍與驗收條件
1. 僅異動 `docs/specs/PHASE-B-ART-PROMPTS-CATALOG.md`（1 個檔案；0 筆涉及 `docs/PO-step-by-step/`、`docs/PRD/`、`packages/game-core/`）。
2. 整編為涵蓋所有已定稿產圖批次之單一最終確定版（非 append）：
   - 補入 `#260` `batch-08-redraw`（6 張，含 3 張 Step 1→Step 2 完整譜系）＋ `batch-09-redraw`（15 張），取代已廢棄之 `#250` 舊 `batch-08`/`batch-09`。
   - 補入 `#275` `batch-11`～`batch-14`（68 張耳／四肢／尾遮罩）。
   - 補入 `#250` `batch-10`（16 張四肢三花遮罩）。
   - 補入 `#230`/`#231` 領養 UI 清冊與 Prompt（唯一來源 `docs/specs/SPEC-ADOPT-01-adoption-breeding-ux.md` §5）。
   - `#211` `6-38` 原地整併 `v2` 定版並移除原 `3.3` 附錄。
3. 全文清除所有本機絕對路徑（改為公開 Repo／交接相對路徑）與內嵌留言署名行，Markdown 語法與內部錨點無錯誤。
4. 完成純文件雙段審查（Gemini 獨立內審 `APPROVED` → Codex CLI 外審）後呈請 PO R3-A 合併。
