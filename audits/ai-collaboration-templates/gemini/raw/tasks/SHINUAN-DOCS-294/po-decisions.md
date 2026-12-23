# PO 決策紀錄（SHINUAN-DOCS-294）

- **Task ID：** `SHINUAN-DOCS-294`
- **關聯 Issue：** `#294`
- **基準 SHA：** `36facb77cbac47464a2a1ad0c2b01b4c8190c53f`（`origin/master`）
- **任務分支：** `docs/issue-294-art-prompts-catalog`（獨立 worktree：`D:\temp\wt-shinuan-docs-294`）
- **角色分工：** `Dev=Gemini / QA=守門與建置檢核 / Reviewer=Gemini 內審 + Codex CLI 外審 / Merge 授權=PO`

## 裁定清單
- **D01（PO 2026-12-19 20:43）：** 授權以獨立 `git worktree` 開立純文件 Issue `#294` 與 PR，將 `docs/specs/PHASE-B-ART-PROMPTS-CATALOG.md` 整編為涵蓋所有後續定稿批次（`#260` `batch-08-redraw`/`batch-09-redraw`、`#250` `batch-10`、`#275` `batch-11`～`batch-14`、`#230`/`#231` 領養 UI）的**單一最終確定版**，禁止 append 疊加舊稿。
- **D02（PO 2026-12-19 20:43）：** 廢棄舊稿（如 `#250` 舊 `batch-08`/`batch-09`）不收錄；`#211` 的 `6-38` v2 直接整合至 `6-38` 定稿位；全文殘留本機絕對路徑統一改寫為公開 Repo 相對路徑。
- **D03（PO 2026-12-19 20:43）：** 授權完成純文件雙段審查（全新獨立 Gemini 內審實測 `APPROVED` → Codex CLI 外審 `run-codex-review.ps1`）後回報 PO；Merge 維持由 PO 親自核准（GOV-003 R3-A）。
