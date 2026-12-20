---
name: frozen-install-after-base-sync
description: 同步 master 至基準 SHA 後，一律執行 corepack pnpm install --frozen-lockfile（PO 長期授權）
metadata:
  type: feedback
---

每次把本機 master 同步到任務基準 SHA 並切分支後，立即執行 `corepack pnpm install --frozen-lockfile`，並以 SHA-256 確認 `pnpm-lock.yaml` 未變動。

**Why:** 2026-12-06 #134 時，本機 node_modules 早於 PR #133 合併，缺 @rive-app/react-native 與 @shinuan workspace 連結，兩項 typecheck 因環境失敗。PO 選擇以流程固定步驟根治，並給予此長期授權（2026-12-06）。

**How to apply:** 僅限 frozen install（不改 lockfile、不加新套件）；安裝／更新／移除任何套件仍需逐次授權。lockfile 若被改動即停止回報。派 developer/QA 時，派工包的環境步驟也應包含此指令。是否寫入 CLAUDE.md §3 待另開文件任務。

**注意（2026-12-13）：** 這台電腦沒有全域安裝 pnpm（`where pnpm` 找不到），只能用 `corepack pnpm …` 呼叫（Repo `packageManager: pnpm@9.15.9`）。任何 pnpm 指令（含背景、PowerShell、派工單）都要寫 `corepack pnpm`；#212 PR-3 基準建置曾因直接寫 `pnpm` 白跑兩次。
